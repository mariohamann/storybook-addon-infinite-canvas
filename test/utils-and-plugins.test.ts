import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import {
  commentSchemaRecords,
  createTLSchema,
  DocumentRecordType,
  PageRecordType,
  TLDOCUMENT_ID,
} from '@tldraw/tlschema';
import type { IndexKey } from '@tldraw/utils';
import { estimateNoteSizeAdjustments } from '../src/agent-commands.ts';
import { resolveCanvasFontFamily, STORYBOOK_FALLBACK_FONT } from '../src/font.ts';
import {
  formatCommentWithQuote,
  markdownToHtml,
  markdownToRichText,
  parseCommentQuote,
  richTextToPlainText,
  sanitizeRichTextUrl,
  slugifySpecFile,
  tiptapJsonToMarkdown,
} from '../src/markdown.ts';
import { preventBrowserPinch } from '../src/pinch.ts';
import { canvasStaticBuild } from '../src/static-plugin.ts';
import { isEmbeddableStory } from '../src/story-catalog.ts';
import { detectPreferredColorMode } from '../src/theme-bridge.ts';

test('markdownToHtml handles headings, lists, quotes, rules, code blocks, links, and escapes HTML', () => {
  const input = [
    '# Title with <script>alert(1)</script>',
    '## Sub **bold** *italic* ~~strike~~ `code` [link](https://example.com)',
    '> Quoted note',
    '---',
    '- Bullet one',
    '- Bullet two',
    '1. First',
    '2. Second',
    '- [ ] Todo item',
    '- [x] Done item',
    '![Wireframe](https://example.com/wireframe.png)',
    'Inline ![icon](data:image/png;base64,AAA) and ![bad](javascript:alert(1))',
    '```',
    'const x = 1 < 2;',
    '```',
  ].join('\n');

  const html = markdownToHtml(input);
  assert.match(html, /<h1>Title with &lt;script&gt;alert\(1\)&lt;\/script&gt;<\/h1>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<em>italic<\/em>/);
  assert.match(html, /<s>strike<\/s>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<a href="https:\/\/example\.com"/);
  assert.match(html, /<img src="https:\/\/example\.com\/wireframe\.png" alt="Wireframe" \/>/);
  assert.match(html, /<img src="data:image\/png;base64,AAA" alt="icon" \/>/);
  assert.doesNotMatch(html, /<img[^>]*javascript:/);
  assert.match(html, /<blockquote><p>Quoted note<\/p><\/blockquote>/);
  assert.match(html, /<hr \/>/);
  assert.match(html, /<ul><li><p>Bullet one<\/p><\/li><li><p>Bullet two<\/p><\/li><\/ul>/);
  assert.match(html, /<ol><li><p>First<\/p><\/li><li><p>Second<\/p><\/li><\/ol>/);
  assert.match(html, /data-checked="false"/);
  assert.match(html, /data-checked="true"/);
  assert.match(html, /<pre><code>const x = 1 &lt; 2;<\/code><\/pre>/);

  // Unclosed code fence still closes cleanly
  assert.match(markdownToHtml('```\nunclosed'), /<pre><code>unclosed<\/code><\/pre>/);
});

test('sanitizeRichTextUrl and markdownToRichText convert links, formatting, lists, and checkboxes', () => {
  assert.equal(sanitizeRichTextUrl(''), '');
  assert.equal(sanitizeRichTextUrl('  /?path=/story/demo--board '), '/?path=/story/demo--board');
  assert.equal(sanitizeRichTextUrl('#section'), '#section');
  assert.equal(sanitizeRichTextUrl('https://storybook.js.org'), 'https://storybook.js.org');
  assert.equal(sanitizeRichTextUrl('mailto:hi@example.com'), 'mailto:hi@example.com');
  assert.equal(sanitizeRichTextUrl('example.com/docs'), 'https://example.com/docs');
  assert.equal(sanitizeRichTextUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeRichTextUrl('not a url'), null);

  assert.deepEqual(markdownToRichText(''), { type: 'doc', content: [{ type: 'paragraph' }] });

  const doc = markdownToRichText(
    [
      'Check **bold**, *italic*, `code`, ==marked==, [Docs](https://example.com), and [bad](javascript:alert(1)).',
      '- [x] Done task',
      '- [ ] Open task',
      '- Bullet one',
      '- Bullet two',
      '1. Step one',
      '2. Step two',
    ].join('\n'),
  );

  assert.equal(doc.type, 'doc');
  assert.equal(doc.content.length, 4);
  assert.equal(doc.content[0].type, 'paragraph');
  const firstInline = doc.content[0].type === 'paragraph' ? (doc.content[0].content ?? []) : [];
  assert.ok(firstInline.some((n) => n.text === 'bold' && n.marks?.[0].type === 'bold'));
  assert.ok(firstInline.some((n) => n.text === 'italic' && n.marks?.[0].type === 'italic'));
  assert.ok(firstInline.some((n) => n.text === 'code' && n.marks?.[0].type === 'code'));
  assert.ok(firstInline.some((n) => n.text === 'marked' && n.marks?.[0].type === 'highlight'));
  assert.ok(
    firstInline.some(
      (n) =>
        n.text === 'Docs' &&
        n.marks?.[0].type === 'link' &&
        n.marks[0].attrs.href === 'https://example.com',
    ),
  );
  // Unsafe javascript: link is stripped to plain text without a link mark
  assert.ok(firstInline.some((n) => n.text === 'bad' && !n.marks));

  assert.equal(doc.content[1].type, 'taskList');
  if (doc.content[1].type === 'taskList') {
    assert.equal(doc.content[1].content[0].attrs.checked, true);
    assert.equal(doc.content[1].content[1].attrs.checked, false);
  }
  assert.equal(doc.content[2].type, 'bulletList');
  assert.equal(doc.content[3].type, 'orderedList');

  const plain = richTextToPlainText(doc);
  assert.match(plain, /Done task/);
  assert.match(plain, /Open task/);
  assert.match(plain, /Bullet one/);
  assert.match(plain, /Step two/);
});

test('estimateNoteSizeAdjustments preserves ratio=1 for short notes, shrinks for long words, and grows tall notes', () => {
  const shortNote = estimateNoteSizeAdjustments('Quick idea', 's');
  assert.equal(shortNote.fontSizeAdjustment, 1);
  assert.equal(shortNote.growY, 0);

  const longWordNote = estimateNoteSizeAdjustments('Supercalifragilisticexpialidocious', 'l');
  assert.ok(longWordNote.fontSizeAdjustment > 0 && longWordNote.fontSizeAdjustment < 1);

  const tallNote = estimateNoteSizeAdjustments(
    'First paragraph with enough words to wrap across multiple lines cleanly.\n\nLine three\nLine four\nLine five\nLine six\nLine seven',
    's',
  );
  assert.ok(tallNote.growY > 0);
});

test('tiptapJsonToMarkdown serializes all supported block and inline nodes', () => {
  assert.equal(tiptapJsonToMarkdown(null), '');
  const md = tiptapJsonToMarkdown({
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'PRD' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Bold', marks: [{ type: 'bold' }] },
          { type: 'text', text: ' ' },
          { type: 'text', text: 'Italic', marks: [{ type: 'italic' }] },
          { type: 'text', text: ' ' },
          { type: 'text', text: 'Strike', marks: [{ type: 'strike' }] },
          { type: 'text', text: ' ' },
          { type: 'text', text: 'Code', marks: [{ type: 'code' }] },
          { type: 'text', text: ' ' },
          {
            type: 'text',
            text: 'Docs',
            marks: [{ type: 'link', attrs: { href: 'https://storybook.js.org' } }],
          },
        ],
      },
      {
        type: 'blockquote',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Note' }] }],
      },
      { type: 'codeBlock', content: [{ type: 'text', text: 'const a = 1;' }] },
      { type: 'image', attrs: { src: 'https://example.com/a.png', alt: 'Flow' } },
      {
        type: 'paragraph',
        content: [{ type: 'image', attrs: { src: 'data:image/png;base64,BBB', alt: 'Inline' } }],
      },
      { type: 'horizontalRule' },
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A' }] }],
          },
        ],
      },
      {
        type: 'orderedList',
        content: [
          {
            type: 'listItem',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'B' }] }],
          },
        ],
      },
    ],
  });
  assert.match(md, /^# PRD/);
  assert.match(
    md,
    /\*\*Bold\*\* \*Italic\* ~~Strike~~ `Code` \[Docs\]\(https:\/\/storybook\.js\.org\)/,
  );
  assert.match(md, /> Note/);
  assert.match(md, /```\nconst a = 1;\n```/);
  assert.match(md, /!\[Flow\]\(https:\/\/example\.com\/a\.png\)/);
  assert.match(md, /!\[Inline\]\(data:image\/png;base64,BBB\)/);
  assert.match(md, /---/);
  assert.match(md, /- A/);
  assert.match(md, /1\. B/);
});

test('slugifySpecFile produces safe deterministic markdown filenames', () => {
  assert.equal(
    slugifySpecFile('Checkout: Bundled Delivery!', 'shape_12345678'),
    'checkout-bundled-delivery-12345678.md',
  );
  assert.equal(slugifySpecFile('   ', '!!!'), 'spec-doc.md');
});

test('formatCommentWithQuote and parseCommentQuote round-trip quoted spec comments', () => {
  const formatted = formatCommentWithQuote(
    'bundled delivery  at checkout',
    'Should we batch this?',
  );
  assert.equal(formatted, '> "bundled delivery at checkout"\n\nShould we batch this?');
  assert.deepEqual(parseCommentQuote(formatted), {
    quote: 'bundled delivery at checkout',
    body: 'Should we batch this?',
  });
  assert.equal(formatCommentWithQuote('', 'Plain comment'), 'Plain comment');
  assert.deepEqual(parseCommentQuote('Plain comment'), {
    quote: null,
    body: 'Plain comment',
  });
});

test('isEmbeddableStory excludes docs, built-in canvas IDs, infinite-canvas tags, and custom exclusions', () => {
  assert.equal(isEmbeddableStory(['components-btn--primary', { type: 'story' }]), true);
  assert.equal(isEmbeddableStory(['components-btn--docs', { type: 'docs' }]), false);
  assert.equal(isEmbeddableStory(['workspace-canvas--board', { type: 'story' }]), false);
  assert.equal(
    isEmbeddableStory(['overview-canvas--board', { type: 'story', tags: ['infinite-canvas'] }]),
    false,
  );
  assert.equal(
    isEmbeddableStory(['hidden--story', { type: 'story' }], new Set(['hidden--story'])),
    false,
  );
});

test('preventBrowserPinch blocks ctrl+wheel, multi-touch, and Safari gesture events and cleans up', () => {
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  const fakeDoc = {
    addEventListener(type: string, fn: (event: unknown) => void) {
      const set = listeners.get(type) ?? new Set();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener(type: string, fn: (event: unknown) => void) {
      listeners.get(type)?.delete(fn);
    },
  } as unknown as Document;

  const cleanup = preventBrowserPinch(fakeDoc);
  const fire = (type: string, payload: Record<string, unknown>) => {
    let prevented = false;
    const event = { ...payload, preventDefault: () => (prevented = true) };
    for (const fn of listeners.get(type) ?? []) fn(event);
    return prevented;
  };

  assert.equal(fire('wheel', { ctrlKey: true }), true);
  assert.equal(fire('wheel', { ctrlKey: false }), false);
  assert.equal(fire('touchmove', { touches: [{}, {}] }), true);
  assert.equal(fire('touchmove', { touches: [{}] }), false);
  assert.equal(fire('gesturestart', {}), true);
  assert.equal(fire('gesturechange', {}), true);

  cleanup();
  assert.equal(fire('wheel', { ctrlKey: true }), false);
  assert.equal(fire('gesturestart', {}), false);
});

test('canvasStaticBuild resolves virtual module and swaps Canvas imports to StaticCanvas', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'infinite-canvas-plugin-'));
  try {
    const boardPath = join(dir, 'board.json');
    const schema = createTLSchema({ records: commentSchemaRecords });
    const page = PageRecordType.create({
      id: PageRecordType.createId('p1'),
      name: 'Pages',
      index: 'a1' as IndexKey,
    });
    writeFileSync(
      boardPath,
      JSON.stringify({
        formatVersion: 1,
        document: {
          schema: schema.serialize(),
          store: {
            [TLDOCUMENT_ID]: DocumentRecordType.create({ id: TLDOCUMENT_ID }),
            [page.id]: page,
          },
        },
      }),
      'utf8',
    );

    const plugin = canvasStaticBuild(boardPath, undefined, 'fallback');
    const resolveId = plugin.resolveId as (source: string, importer?: string) => string | null;
    const load = plugin.load as (id: string) => Promise<string | null>;

    const virtualId = resolveId('virtual:infinite-canvas-static-data');
    assert.equal(virtualId, '\0virtual:infinite-canvas-static-data');
    assert.match(resolveId('storybook-addon-infinite-canvas/canvas') ?? '', /StaticCanvas\.js$/);
    assert.match(
      resolveId('./Canvas.tsx', resolve(process.cwd(), 'src/default-canvas.stories.tsx')) ?? '',
      /StaticCanvas\.js$/,
    );
    assert.equal(resolveId('./other.ts', '/tmp/foo.ts'), null);

    const loaded = await load(virtualId!);
    assert.ok(loaded);
    assert.match(loaded, /export default /);
    assert.match(loaded, /"name":"Pages"/);
    assert.equal(await load('other-id'), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('resolveCanvasFontFamily and detectPreferredColorMode handle browser/parent fallbacks', () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  try {
    const mockBody = {};
    const mockParentBody = {};
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { body: mockBody },
    });
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        getComputedStyle: (el: unknown) =>
          el === mockBody
            ? { fontFamily: 'Times New Roman' }
            : { fontFamily: '"Inter", sans-serif', backgroundColor: 'rgb(27, 28, 29)' },
        parent: {
          document: { body: mockParentBody },
          getComputedStyle: () => ({
            fontFamily: '"Inter", sans-serif',
            backgroundColor: 'rgb(27, 28, 29)',
          }),
        },
        matchMedia: () => ({ matches: false }),
      },
    });

    assert.equal(resolveCanvasFontFamily(), '"Inter", sans-serif');
    assert.equal(detectPreferredColorMode(), 'dark');

    // When preview defines its own custom font, resolveCanvasFontFamily returns undefined (inherit directly).
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        getComputedStyle: () => ({ fontFamily: '"Geist", sans-serif' }),
        parent: null,
        matchMedia: () => ({ matches: false }),
      },
    });
    assert.equal(resolveCanvasFontFamily(), undefined);
    assert.equal(detectPreferredColorMode(), 'light');

    // When both preview and parent use default serif, fall back to Storybook font stack.
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        getComputedStyle: () => ({ fontFamily: 'serif' }),
        get parent() {
          throw new Error('SecurityError');
        },
        matchMedia: () => ({ matches: true }),
      },
    });
    assert.equal(resolveCanvasFontFamily(), STORYBOOK_FALLBACK_FONT);
    assert.equal(detectPreferredColorMode(), 'dark');
  } finally {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDocument });
  }
});
