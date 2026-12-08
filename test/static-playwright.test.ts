import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyPlaywrightSvgs,
  exportStaticBoardData,
  renderBoardSvgsWithPlaywright,
  resolveStaticExportMode,
  stripEmbedAndSpecRecords,
} from '../src/static-playwright.ts';
import { boardFileToStaticData } from '../src/static-svg.ts';

test('resolveStaticExportMode defaults to playwright and respects env overrides', () => {
  assert.equal(resolveStaticExportMode(undefined, undefined), 'playwright');
  assert.equal(resolveStaticExportMode('fallback', undefined), 'fallback');
  assert.equal(resolveStaticExportMode('skip', undefined), 'skip');
  assert.equal(resolveStaticExportMode('fallback', 'playwright'), 'playwright');
  assert.equal(resolveStaticExportMode('playwright', 'FALLBACK'), 'fallback');
  assert.equal(resolveStaticExportMode('playwright', 'SKIP'), 'skip');
  assert.equal(resolveStaticExportMode(undefined, 'unknown'), 'playwright');
});

test('stripEmbedAndSpecRecords removes story embeds, spec cards, comments, and dangling bindings', () => {
  const store = {
    'document:document': { id: 'document:document', typeName: 'document' },
    'page:1': { id: 'page:1', typeName: 'page', name: 'P1' },
    'shape:story': {
      id: 'shape:story',
      typeName: 'shape',
      type: 'embed',
      props: { url: 'http://127.0.0.1:6006/iframe.html?id=btn--a&viewMode=story' },
    },
    'shape:external': {
      id: 'shape:external',
      typeName: 'shape',
      type: 'embed',
      props: { url: 'https://example.com' },
    },
    'shape:spec': { id: 'shape:spec', typeName: 'shape', type: 'spec', props: {} },
    'shape:note': { id: 'shape:note', typeName: 'shape', type: 'note', props: {} },
    'shape:arrow': { id: 'shape:arrow', typeName: 'shape', type: 'arrow', props: {} },
    'binding:to-story': {
      id: 'binding:to-story',
      typeName: 'binding',
      fromId: 'shape:arrow',
      toId: 'shape:story',
    },
    'binding:to-note': {
      id: 'binding:to-note',
      typeName: 'binding',
      fromId: 'shape:arrow',
      toId: 'shape:note',
    },
    'comment-thread:1': { id: 'comment-thread:1', typeName: 'comment-thread' },
    'comment:1': { id: 'comment:1', typeName: 'comment' },
  };

  const stripped = stripEmbedAndSpecRecords(store);
  assert.equal(stripped['shape:story'], undefined);
  assert.equal(stripped['shape:spec'], undefined);
  assert.equal(stripped['binding:to-story'], undefined);
  assert.equal(stripped['comment-thread:1'], undefined);
  assert.equal(stripped['comment:1'], undefined);
  assert.ok(stripped['shape:external']);
  assert.ok(stripped['shape:note']);
  assert.ok(stripped['shape:arrow']);
  assert.ok(stripped['binding:to-note']);
});

test('exportStaticBoardData handles skip, fallback, playwright success, and actionable playwright error', async () => {
  // skip mode returns skipped placeholder without touching board or Playwright
  let called = 0;
  const skippedRes = await exportStaticBoardData('demo/board.json', 'demo/specs', 'skip', {
    renderPages: async () => {
      called += 1;
      return {};
    },
  });
  assert.equal(called, 0);
  assert.equal(skippedRes.skipped, true);
  assert.deepEqual(skippedRes.pages, []);

  // fallback mode skips Playwright renderer
  const fallbackRes = await exportStaticBoardData('demo/board.json', 'demo/specs', 'fallback', {
    renderPages: async () => {
      called += 1;
      return {};
    },
  });
  assert.equal(called, 0);
  assert.equal(fallbackRes.pages.length, 3);

  // default playwright mode merges light + dark SVGs
  const merged = await exportStaticBoardData('demo/board.json', 'demo/specs', undefined, {
    renderPages: async () => ({
      'page:start-here': { svg: '<svg data-light="1"/>', svgDark: '<svg data-dark="1"/>' },
    }),
  });
  assert.equal(merged.pages[0].svg, '<svg data-light="1"/>');
  assert.equal(merged.pages[0].svgDark, '<svg data-dark="1"/>');
  assert.ok(merged.pages[1].svg.includes('<svg '));

  // default playwright mode throws actionable error listing install, fallback, and skip options
  await assert.rejects(
    () =>
      exportStaticBoardData('demo/board.json', 'demo/specs', undefined, {
        renderPages: async () => {
          throw new Error('Chromium missing');
        },
      }),
    (err: Error) => {
      assert.match(err.message, /Static SVG export with Playwright failed: Chromium missing/);
      assert.match(err.message, /playwright install chromium/);
      assert.match(err.message, /staticExport: "fallback"/);
      assert.match(err.message, /staticExport: "skip"/);
      return true;
    },
  );

  // applyPlaywrightSvgs leaves unmatched pages untouched
  const unchanged = applyPlaywrightSvgs(fallbackRes, {});
  assert.equal(unchanged.pages.length, 3);
});

test('renderBoardSvgsWithPlaywright exports real light and dark tldraw SVGs for demo/board.json', async () => {
  const data = boardFileToStaticData('demo/board.json', 'demo/specs');
  const rendered = await renderBoardSvgsWithPlaywright('demo/board.json', data);
  assert.ok(rendered['page:start-here']?.svg?.startsWith('<svg '));
  assert.ok(rendered['page:start-here']?.svgDark?.startsWith('<svg '));
  assert.ok(rendered['page:design-system']?.svg?.startsWith('<svg '));
  assert.ok(rendered['page:design-system']?.svgDark?.startsWith('<svg '));
  assert.ok(rendered['page:specs-review']?.svg?.startsWith('<svg '));
  assert.ok(rendered['page:specs-review']?.svgDark?.startsWith('<svg '));
});
