import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  commentSchemaRecords,
  createComment,
  createCommentThread,
  createShapeId,
  createTLSchema,
  DocumentRecordType,
  PageRecordType,
  TLDOCUMENT_ID,
  toRichText,
  type TLRecord,
} from '@tldraw/tlschema';
import type { IndexKey } from '@tldraw/utils';
import { createCanvasTLSchema } from '../src/spec-shape.ts';
import { boardStoreToStaticData } from '../src/static-svg.ts';

test('boardStoreToStaticData renders annotations as SVG and preserves story iframes and comments', () => {
  const schema = createTLSchema({ records: commentSchemaRecords });
  const page = PageRecordType.create({
    id: PageRecordType.createId('page'),
    name: 'Pages',
    index: 'a1' as IndexKey,
  });
  const embed = schema.types.shape.create({
    id: createShapeId(),
    type: 'embed',
    parentId: page.id,
    index: 'a1' as IndexKey,
    x: 100,
    y: 50,
    props: {
      url: 'http://127.0.0.1:6006/iframe.html?id=components-button--primary&viewMode=story',
      w: 800,
      h: 600,
    },
  });
  const rect = schema.types.shape.create({
    id: createShapeId(),
    type: 'geo',
    parentId: page.id,
    index: 'a2' as IndexKey,
    x: 960,
    y: 100,
    props: {
      geo: 'rectangle',
      w: 240,
      h: 120,
      color: 'blue',
      fill: 'semi',
      richText: toRichText('Callout box'),
    },
  });
  const note = schema.types.shape.create({
    id: createShapeId(),
    type: 'note',
    parentId: page.id,
    index: 'a3' as IndexKey,
    x: 960,
    y: 260,
    props: {
      color: 'yellow',
      richText: toRichText('Check spacing'),
    },
  });
  const thread = createCommentThread({
    pageId: page.id,
    anchor: { type: 'shape', shapeId: embed.id, x: 0.5, y: 0.25, isPrecise: true },
    createdBy: 'canvas-agent',
  });
  const comment = createComment({
    pageId: page.id,
    threadId: thread.id,
    authorId: 'canvas-agent',
    body: toRichText('Looks good'),
  });

  const records: TLRecord[] = [
    DocumentRecordType.create({ id: TLDOCUMENT_ID }),
    page,
    embed,
    rect,
    note,
    thread as unknown as TLRecord,
    comment as unknown as TLRecord,
  ];
  const store = Object.fromEntries(records.map((r) => [r.id, r]));

  const result = boardStoreToStaticData(store);
  assert.equal(result.pages.length, 1);
  const [staticPage] = result.pages;
  assert.equal(staticPage.name, 'Pages');
  assert.equal(staticPage.frames.length, 1);
  assert.deepEqual(staticPage.frames[0], {
    id: embed.id,
    storyId: 'components-button--primary',
    x: 100,
    y: 50,
    w: 800,
    h: 600,
    rotation: 0,
  });
  assert.match(staticPage.svg, /<svg /);
  assert.match(staticPage.svg, /Callout box/);
  assert.match(staticPage.svg, /Check spacing/);
  assert.equal(staticPage.comments.length, 1);
  assert.equal(staticPage.comments[0].x, 500);
  assert.equal(staticPage.comments[0].y, 200);
  assert.equal(staticPage.comments[0].anchorShapeId, embed.id);
  assert.equal(staticPage.comments[0].messages[0].author, 'Agent');
  assert.equal(staticPage.comments[0].messages[0].text, 'Looks good');
  assert.equal(staticPage.outline.length, 3);
  assert.equal(staticPage.outline[0].kind, 'story');
  assert.equal(staticPage.outline[0].storyId, 'components-button--primary');
  assert.equal(staticPage.outline[1].kind, 'annotation');
  assert.equal(staticPage.outline[2].kind, 'note');
  assert.equal(staticPage.outline[2].label, 'Check spacing');
});

test('boardStoreToStaticData nests story embeds inside section frames in outline', () => {
  const schema = createTLSchema({ records: commentSchemaRecords });
  const page = PageRecordType.create({
    id: PageRecordType.createId('page'),
    name: 'Flows',
    index: 'a1' as IndexKey,
  });
  const section = schema.types.shape.create({
    id: createShapeId(),
    type: 'frame',
    parentId: page.id,
    index: 'a1' as IndexKey,
    x: 20,
    y: 30,
    props: { name: 'Checkout flow', w: 1200, h: 900 },
  });
  const embed = schema.types.shape.create({
    id: createShapeId(),
    type: 'embed',
    parentId: section.id,
    index: 'a1' as IndexKey,
    x: 40,
    y: 50,
    props: {
      url: 'http://127.0.0.1:6006/iframe.html?id=pages-checkout--default&viewMode=story',
      w: 390,
      h: 844,
    },
  });
  const records: TLRecord[] = [
    DocumentRecordType.create({ id: TLDOCUMENT_ID }),
    page,
    section,
    embed,
  ];
  const store = Object.fromEntries(records.map((r) => [r.id, r]));
  const result = boardStoreToStaticData(store);
  const [staticPage] = result.pages;
  assert.equal(staticPage.outline.length, 1);
  assert.equal(staticPage.outline[0].kind, 'section');
  assert.equal(staticPage.outline[0].label, 'Checkout flow');
  assert.equal(staticPage.outline[0].children?.length, 1);
  assert.equal(staticPage.outline[0].children?.[0].storyId, 'pages-checkout--default');
  assert.equal(staticPage.outline[0].children?.[0].x, 60);
  assert.equal(staticPage.outline[0].children?.[0].y, 80);
});

test('boardStoreToStaticData extracts spec cards and prefers markdown from specsDir', () => {
  const schema = createCanvasTLSchema();
  const page = PageRecordType.create({
    id: PageRecordType.createId('page'),
    name: 'Specs',
    index: 'a1' as IndexKey,
  });
  const specShape = schema.types.shape.create({
    id: createShapeId(),
    type: 'spec',
    parentId: page.id,
    index: 'a1' as IndexKey,
    x: 40,
    y: 60,
    props: {
      w: 560,
      h: 640,
      title: 'Checkout PRD',
      markdown: 'Fallback body',
      docId: 'spec-checkout',
      file: 'checkout-prd.md',
    },
  });
  const store = Object.fromEntries(
    [DocumentRecordType.create({ id: TLDOCUMENT_ID }), page, specShape].map((r) => [r.id, r]),
  );

  const specsDir = mkdtempSync(join(tmpdir(), 'stories-canvas-static-specs-'));
  try {
    writeFileSync(join(specsDir, 'checkout-prd.md'), '## From Repo\n\nUpdated by agent.', 'utf8');
    const result = boardStoreToStaticData(store, specsDir);
    const [staticPage] = result.pages;
    assert.equal(staticPage.specs.length, 1);
    assert.equal(staticPage.specs[0].title, 'Checkout PRD');
    assert.equal(staticPage.specs[0].markdown, '## From Repo\n\nUpdated by agent.');
    assert.equal(staticPage.outline[0].kind, 'spec');
    assert.equal(staticPage.outline[0].label, 'Checkout PRD');
  } finally {
    rmSync(specsDir, { recursive: true, force: true });
  }
});
