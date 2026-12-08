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
import { validateBoardAtPath } from '../src/board-storage.ts';
import { createCanvasTLSchema } from '../src/spec-shape.ts';
import { boardFileToStaticData, boardStoreToStaticData } from '../src/static-svg.ts';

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

  const specsDir = mkdtempSync(join(tmpdir(), 'infinite-canvas-static-specs-'));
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

test('boardStoreToStaticData renders ellipse, diamond, text, arrow, point/region comments, and handles missing files', () => {
  const schema = createCanvasTLSchema();
  const page = PageRecordType.create({
    id: PageRecordType.createId('shapes'),
    name: 'Diagrams',
    index: 'a1' as IndexKey,
  });
  const ellipse = schema.types.shape.create({
    id: createShapeId(),
    type: 'geo',
    parentId: page.id,
    index: 'a1' as IndexKey,
    x: 0,
    y: 0,
    props: { geo: 'ellipse', w: 120, h: 80, color: 'green', dash: 'dashed', fill: 'solid' },
  });
  const diamond = schema.types.shape.create({
    id: createShapeId(),
    type: 'geo',
    parentId: page.id,
    index: 'a2' as IndexKey,
    x: 200,
    y: 0,
    props: { geo: 'diamond', w: 100, h: 100, color: 'red', dash: 'dotted', fill: 'none' },
  });
  const text = schema.types.shape.create({
    id: createShapeId(),
    type: 'text',
    parentId: page.id,
    index: 'a3' as IndexKey,
    x: 0,
    y: 140,
    props: { w: 200, color: 'black', richText: toRichText('Heading\nSecond line') },
  });
  const arrow = schema.types.shape.create({
    id: createShapeId(),
    type: 'arrow',
    parentId: page.id,
    index: 'a4' as IndexKey,
    x: 120,
    y: 40,
    props: {
      start: { x: 0, y: 0 },
      end: { x: 80, y: 0 },
      color: 'blue',
      arrowheadEnd: 'arrow',
    },
  });
  const pointThread = createCommentThread({
    pageId: page.id,
    anchor: { type: 'point', x: 50, y: 50 },
    createdBy: 'u1',
  });
  const pointComment = createComment({
    pageId: page.id,
    threadId: pointThread.id,
    authorId: 'u1',
    body: toRichText('Point note'),
  });
  const regionThread = createCommentThread({
    pageId: page.id,
    anchor: { type: 'region', x: 100, y: 100, w: 200, h: 100, pinX: 0.5, pinY: 0.5 },
    createdBy: 'u1',
  });
  const regionComment = createComment({
    pageId: page.id,
    threadId: regionThread.id,
    authorId: 'u1',
    body: toRichText('Region note'),
  });

  const store = Object.fromEntries(
    [
      DocumentRecordType.create({ id: TLDOCUMENT_ID }),
      page,
      ellipse,
      diamond,
      text,
      arrow,
      pointThread as unknown as TLRecord,
      pointComment as unknown as TLRecord,
      regionThread as unknown as TLRecord,
      regionComment as unknown as TLRecord,
    ].map((r) => [r.id, r]),
  );

  const result = boardStoreToStaticData(store);
  const [staticPage] = result.pages;
  assert.match(staticPage.svg, /<ellipse /);
  assert.match(staticPage.svg, /<polygon /);
  assert.match(staticPage.svg, /Heading/);
  assert.match(staticPage.svg, /Second line/);
  assert.equal(staticPage.comments.length, 2);
  assert.equal(staticPage.comments[0].x, 50);
  assert.equal(staticPage.comments[1].x, 200);
  assert.equal(staticPage.comments[1].y, 150);

  const missing = boardFileToStaticData('/non-existent-path/board.json');
  assert.equal(missing.missingBoard, true);
  assert.deepEqual(missing.pages, []);
});

test('committed demo/board converts cleanly to multi-page static data with specs and comments', () => {
  // Every record across all per-page files in demo/board must pass strict tldraw schema validation.
  const validation = validateBoardAtPath('demo/board');
  assert.equal(validation.ok, true);
  assert.equal(validation.formatVersion, 3);
  assert.equal(validation.pageCount, 5);
  assert.deepEqual(validation.errors, []);

  const data = boardFileToStaticData('demo/board', 'demo/specs');
  assert.equal(data.missingBoard, undefined);
  assert.equal(data.pages.length, 5);

  const [startHere, compareVariants, mapUserFlows, researchToSpec, designSystem] = data.pages;
  assert.equal(startHere.id, 'page:start-here');
  assert.equal(startHere.frames.length, 1);
  assert.equal(startHere.comments.length, 1);
  assert.ok(startHere.svg.includes('<svg '));

  assert.equal(compareVariants.id, 'page:compare-variants');
  assert.equal(compareVariants.frames.length, 3);
  assert.equal(compareVariants.comments.length, 3);
  assert.ok(compareVariants.svg.includes('<svg '));

  assert.equal(mapUserFlows.id, 'page:map-user-flows');
  assert.equal(mapUserFlows.frames.length, 5);
  assert.equal(mapUserFlows.comments.length, 2);
  assert.ok(mapUserFlows.svg.includes('<svg '));

  assert.equal(researchToSpec.id, 'page:research-to-spec');
  assert.equal(researchToSpec.specs.length, 1);
  assert.match(researchToSpec.specs[0].markdown, /42%/);
  assert.equal(researchToSpec.comments.length, 1);
  assert.ok(researchToSpec.svg.includes('<svg '));

  assert.equal(designSystem.id, 'page:design-system');
  assert.equal(designSystem.frames.length, 3);
  assert.equal(designSystem.comments.length, 2);
  assert.ok(designSystem.svg.includes('<svg '));
});

test('boardStoreToStaticData renders triangle, draw, highlight, curved arrow, line, image, and rotated shapes', () => {
  const schema = createCanvasTLSchema();
  const page = PageRecordType.create({
    id: PageRecordType.createId('rich'),
    name: 'Rich',
    index: 'a1' as IndexKey,
  });
  const triangle = schema.types.shape.create({
    id: createShapeId(),
    type: 'geo',
    parentId: page.id,
    index: 'a1' as IndexKey,
    x: 10,
    y: 20,
    rotation: 0.3,
    props: {
      geo: 'triangle',
      w: 100,
      h: 90,
      color: 'orange',
      fill: 'semi',
      richText: toRichText('Tri'),
    },
  });
  const drawShape = {
    id: createShapeId(),
    typeName: 'shape',
    type: 'draw',
    parentId: page.id,
    index: 'a2',
    x: 0,
    y: 0,
    rotation: 0,
    opacity: 1,
    isLocked: false,
    meta: {},
    props: {
      color: 'violet',
      size: 'm',
      dash: 'draw',
      segments: [
        {
          type: 'free',
          points: [
            { x: 0, y: 0 },
            { x: 40, y: 20 },
            { x: 80, y: 10 },
          ],
        },
      ],
    },
  };
  const highlightShape = {
    id: createShapeId(),
    typeName: 'shape',
    type: 'highlight',
    parentId: page.id,
    index: 'a3',
    x: 10,
    y: 10,
    rotation: 0,
    opacity: 1,
    isLocked: false,
    meta: {},
    props: {
      color: 'yellow',
      size: 'l',
      segments: [
        {
          type: 'free',
          points: [
            { x: 0, y: 0 },
            { x: 50, y: 0 },
          ],
        },
      ],
    },
  };
  const curvedArrow = schema.types.shape.create({
    id: createShapeId(),
    type: 'arrow',
    parentId: page.id,
    index: 'a4' as IndexKey,
    x: 0,
    y: 200,
    props: {
      start: { x: 0, y: 0 },
      end: { x: 160, y: 40 },
      bend: 35,
      color: 'blue',
      arrowheadEnd: 'arrow',
      richText: toRichText('Flow'),
    },
  });
  const lineShape = {
    id: createShapeId(),
    typeName: 'shape',
    type: 'line',
    parentId: page.id,
    index: 'a5',
    x: 0,
    y: 300,
    rotation: 0,
    opacity: 1,
    isLocked: false,
    meta: {},
    props: {
      color: 'black',
      size: 's',
      dash: 'solid',
      points: {
        a1: { id: 'a1', index: 'a1', x: 0, y: 0 },
        a2: { id: 'a2', index: 'a2', x: 120, y: 30 },
      },
    },
  };
  const assetId = 'asset:img1';
  const imageAsset = {
    id: assetId,
    typeName: 'asset',
    type: 'image',
    props: { src: 'data:image/png;base64,iVBORw0KGgo=' },
  };
  const imageShape = {
    id: createShapeId(),
    typeName: 'shape',
    type: 'image',
    parentId: page.id,
    index: 'a6',
    x: 200,
    y: 200,
    rotation: 0,
    opacity: 1,
    isLocked: false,
    meta: {},
    props: { w: 180, h: 120, assetId },
  };

  const store = Object.fromEntries(
    [
      DocumentRecordType.create({ id: TLDOCUMENT_ID }),
      page,
      triangle,
      drawShape,
      highlightShape,
      curvedArrow,
      lineShape,
      imageAsset,
      imageShape,
    ].map((r) => [r.id, r]),
  );

  const result = boardStoreToStaticData(store);
  const [staticPage] = result.pages;
  assert.match(staticPage.svg, /rotate\(/);
  assert.match(staticPage.svg, /<polygon /);
  assert.match(staticPage.svg, /Q /);
  assert.match(staticPage.svg, /Flow/);
  assert.match(staticPage.svg, /<image href="data:image\/png;base64,iVBORw0KGgo="/);
  assert.match(staticPage.svg, /M 0 0 L 120 30/);
});
