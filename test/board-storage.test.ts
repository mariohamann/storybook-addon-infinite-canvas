import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  createShapeId,
  DocumentRecordType,
  PageRecordType,
  TLDOCUMENT_ID,
  toRichText,
  type TLPageId,
  type TLRecord,
} from '@tldraw/tlschema';
import type { IndexKey } from '@tldraw/utils';
import { executeCanvasCommand } from '../src/agent-commands.ts';
import {
  assertValidBoardStore,
  boardLockPath,
  buildAssetFileName,
  CANVAS_ASSET_URL_PREFIX,
  collectStoreValidationErrors,
  DEFAULT_MAX_ASSET_BYTES,
  externalizeInlineAssets,
  LATEST_BOARD_FORMAT_VERSION,
  loadBoardFromDisk,
  pruneUnusedAssets,
  readAssetFileSync,
  resolveBoardLayout,
  resolveMaxAssetBytes,
  sanitizeAssetFileName,
  saveBoardV2Sync,
  snapshotToV2Files,
  validateBoardAtPath,
  writeAssetFileSync,
} from '../src/board-storage.ts';
import { createCanvasTLSchema } from '../src/spec-shape.ts';
import { parseStoryIdFromUrl, storyEmbedUrl } from '../src/story-catalog.ts';
import { openCanvasRoom } from '../src/sync-room.ts';

function makeV1Board(pageName = 'Overview') {
  const schema = createCanvasTLSchema();
  const doc = DocumentRecordType.create({ id: TLDOCUMENT_ID, name: 'Test' });
  const page = PageRecordType.create({
    id: 'page:overview' as TLPageId,
    name: pageName,
    index: 'a1' as IndexKey,
  });
  const note = schema.types.shape.create({
    id: createShapeId('note1'),
    type: 'note',
    parentId: page.id,
    index: 'a1' as IndexKey,
    x: 40,
    y: 40,
    props: {
      color: 'yellow',
      labelColor: 'black',
      size: 's',
      font: 'draw',
      fontSizeAdjustment: 1,
      align: 'middle',
      verticalAlign: 'middle',
      growY: 0,
      url: '',
      scale: 1,
      textLastEditedBy: '',
      richText: toRichText('Hello v1'),
    },
  });
  const embed = schema.types.shape.create({
    id: createShapeId('embed1'),
    type: 'embed',
    parentId: page.id,
    index: 'a2' as IndexKey,
    x: 200,
    y: 40,
    props: {
      w: 600,
      h: 400,
      url: 'http://127.0.0.1:6006/iframe.html?id=example-button--primary&viewMode=story',
    },
  });
  return {
    formatVersion: 1,
    document: {
      store: {
        [doc.id]: doc,
        [page.id]: page,
        [note.id]: note,
        [embed.id]: embed,
      } as Record<string, TLRecord>,
      schema: schema.serialize(),
    },
  };
}

test('boardLockPath lives in user cache dir and resolveBoardLayout handles folder and file paths', () => {
  const lockA = boardLockPath('/tmp/demo/board');
  const lockB = boardLockPath('/tmp/demo/board');
  assert.equal(lockA, lockB);
  assert.ok(lockA.startsWith(join(homedir(), '.cache', 'storybook-addon-infinite-canvas')));
  assert.ok(lockA.endsWith('.lock'));

  const folder = resolveBoardLayout('/repo/demo/board');
  assert.equal(folder.manifestPath, '/repo/demo/board/board.json');
  assert.equal(folder.pagesDir, '/repo/demo/board/pages');
  assert.equal(folder.specsDir, '/repo/demo/board/specs');

  const namedJson = resolveBoardLayout('/repo/custom/alpha.json', '/repo/specs');
  assert.equal(namedJson.manifestPath, '/repo/custom/alpha.json');
  assert.equal(namedJson.pagesDir, '/repo/custom/alpha.pages');
  assert.equal(namedJson.specsDir, '/repo/specs');

  // Host-less story URLs round-trip cleanly alongside legacy absolute URLs
  assert.equal(storyEmbedUrl('btn--primary'), '/iframe.html?id=btn--primary&viewMode=story');
  assert.equal(parseStoryIdFromUrl('/iframe.html?id=btn--primary&viewMode=story'), 'btn--primary');
  assert.equal(
    parseStoryIdFromUrl('http://127.0.0.1:6006/iframe.html?id=btn--primary&viewMode=story'),
    'btn--primary',
  );
  assert.equal(parseStoryIdFromUrl(''), null);
  assert.equal(parseStoryIdFromUrl('https://example.com/other'), null);
  assert.equal(parseStoryIdFromUrl('http://['), null);
});

test('startup migration upgrades legacy v1 single-file board to v2 once on openCanvasRoom', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'canvas-migrate-'));
  const boardPath = join(dir, 'board.json');
  try {
    await writeFile(boardPath, JSON.stringify(makeV1Board('Legacy Page'), null, 2), 'utf8');

    // First load detects v1 -> v2 migration needed
    const preview = loadBoardFromDisk(boardPath);
    assert.ok(preview);
    assert.equal(preview.migrated, true);
    assert.equal(preview.sourceVersion, 1);

    // Opening the room automatically runs the single startup migration and writes v2 files
    const room = await openCanvasRoom(boardPath);
    await room.close();

    const manifest = JSON.parse(await readFile(boardPath, 'utf8'));
    assert.equal(manifest.formatVersion, LATEST_BOARD_FORMAT_VERSION);
    assert.equal(manifest.pages.length, 1);
    assert.equal(manifest.pages[0].file, 'legacy-page.json');
    assert.ok(existsSync(join(dir, 'pages/legacy-page.json')));
    const migratedPage = JSON.parse(await readFile(join(dir, 'pages/legacy-page.json'), 'utf8'));
    assert.equal(
      migratedPage.records['shape:embed1'].props.url,
      '/iframe.html?id=example-button--primary&viewMode=story',
    );

    // Subsequent load sees v2 directly with migrated === false
    const after = loadBoardFromDisk(boardPath);
    assert.ok(after);
    assert.equal(after.migrated, false);
    assert.equal(after.sourceVersion, LATEST_BOARD_FORMAT_VERSION);

    const validation = validateBoardAtPath(boardPath);
    assert.equal(validation.ok, true);
    assert.equal(validation.formatVersion, LATEST_BOARD_FORMAT_VERSION);
    assert.equal(validation.pageCount, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('saveBoardV2Sync performs incremental page writes and deletes removed page files', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'canvas-v2-inc-'));
  const boardPath = join(dir, 'board');
  try {
    const v1 = makeV1Board('Page One');
    const page2 = PageRecordType.create({
      id: 'page:two' as TLPageId,
      name: 'Page Two',
      index: 'a2' as IndexKey,
    });
    v1.document.store[page2.id] = page2;

    const state = saveBoardV2Sync(boardPath, v1.document);
    assert.ok(existsSync(join(boardPath, 'board.json')));
    assert.ok(existsSync(join(boardPath, 'pages/page-one.json')));
    assert.ok(existsSync(join(boardPath, 'pages/page-two.json')));

    const pageOneMtime = statSync(join(boardPath, 'pages/page-one.json')).mtimeMs;

    // Modify only Page Two (rename) — Page One file should remain untouched
    const updatedStore = {
      ...v1.document.store,
      [page2.id]: { ...page2, name: 'Page Two Edited' },
    };
    const state2 = saveBoardV2Sync(
      boardPath,
      { store: updatedStore, schema: v1.document.schema },
      state,
    );
    assert.equal(statSync(join(boardPath, 'pages/page-one.json')).mtimeMs, pageOneMtime);
    assert.ok(existsSync(join(boardPath, 'pages/page-two-edited.json')));
    assert.ok(!existsSync(join(boardPath, 'pages/page-two.json')));

    // Delete Page Two — its page file should be removed
    const reducedStore = { ...updatedStore };
    delete reducedStore[page2.id];
    saveBoardV2Sync(boardPath, { store: reducedStore, schema: v1.document.schema }, state2);
    assert.ok(!existsSync(join(boardPath, 'pages/page-two-edited.json')));
    assert.equal(JSON.parse(readFileSync(join(boardPath, 'board.json'), 'utf8')).pages.length, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('validation catches invalid tldraw records such as comment_thread IDs', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'canvas-invalid-'));
  const boardPath = join(dir, 'board.json');
  try {
    const v1 = makeV1Board();
    v1.document.store['comment_thread:bad'] = {
      id: 'comment_thread:bad',
      typeName: 'comment-thread',
      pageId: 'page:overview',
      anchor: { type: 'point', x: 0, y: 0 },
      createdBy: 'demo',
      createdAt: 1,
      resolved: null,
      isDeleted: false,
      meta: {},
    } as unknown as TLRecord;

    const errors = collectStoreValidationErrors(v1.document.store);
    assert.equal(errors.length, 1);
    assert.equal(errors[0].id, 'comment_thread:bad');
    assert.throws(() => assertValidBoardStore(v1.document.store), /Invalid Canvas board record/);

    writeFileSync(boardPath, JSON.stringify(v1), 'utf8');
    const result = validateBoardAtPath(boardPath);
    assert.equal(result.ok, false);
    assert.equal(result.errors.length, 1);

    // Non-existent board throws cleanly
    assert.throws(() => validateBoardAtPath(join(dir, 'does-not-exist')), /Canvas board not found/);

    // Unsupported future formatVersion throws cleanly
    mkdirSync(join(dir, 'future'), { recursive: true });
    writeFileSync(join(dir, 'future/board.json'), JSON.stringify({ formatVersion: 99 }), 'utf8');
    assert.throws(
      () => validateBoardAtPath(join(dir, 'future')),
      /Unsupported.*formatVersion|newer/,
    );

    // Duplicate page names get unique slugs in snapshotToV2Files
    const dupStore = makeV1Board('Same').document;
    dupStore.store['page:second'] = PageRecordType.create({
      id: 'page:second' as TLPageId,
      name: 'Same',
      index: 'a2' as IndexKey,
    });
    const split = snapshotToV2Files(dupStore);
    assert.equal(split.manifest.pages[0].file, 'same.json');
    assert.match(split.manifest.pages[1].file, /^same-[0-9a-f]{6}\.json$/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('expanded agent commands support page CRUD, annotations, quote comments, duplicate guard, links, and validation', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'canvas-cmds-'));
  const boardPath = join(dir, 'board');
  const stories = [{ id: 'example-button--primary', title: 'Example/Button', name: 'Primary' }];
  const room = await openCanvasRoom(boardPath);
  try {
    // Create, rename, inspect page
    const created = (await executeCanvasCommand(room, stories, {
      operation: 'page.create',
      name: 'Review Flow',
    })) as { pageId: string; name: string };
    assert.equal(created.name, 'Review Flow');

    await executeCanvasCommand(room, stories, {
      operation: 'page.rename',
      pageId: created.pageId,
      name: 'Design Review',
    });

    // Add every annotation shape kind
    const section = (await executeCanvasCommand(room, stories, {
      operation: 'shape.add',
      kind: 'section',
      pageId: created.pageId,
      x: 0,
      y: 0,
      width: 1200,
      height: 800,
      name: 'Buttons',
    })) as { shapeId: string };
    const note = (await executeCanvasCommand(room, stories, {
      operation: 'shape.add',
      kind: 'note',
      pageId: created.pageId,
      x: 40,
      y: 40,
      text: 'Check focus ring',
    })) as { shapeId: string };
    const geo = (await executeCanvasCommand(room, stories, {
      operation: 'shape.add',
      kind: 'geo',
      geo: 'rectangle',
      color: 'blue',
      fill: 'semi',
      pageId: created.pageId,
      x: 260,
      y: 40,
      width: 220,
      height: 120,
      text: 'Callout box',
    })) as { shapeId: string };
    const boundArrow = (await executeCanvasCommand(room, stories, {
      operation: 'shape.add',
      kind: 'arrow',
      pageId: created.pageId,
      x: 240,
      y: 120,
      dx: 180,
      dy: 20,
      fromShapeId: note.shapeId,
      toShapeId: geo.shapeId,
    })) as { shapeId: string; bindingIds?: string[] };
    assert.equal(boundArrow.bindingIds?.length, 2);
    const textShape = (await executeCanvasCommand(room, stories, {
      operation: 'shape.add',
      kind: 'text',
      pageId: created.pageId,
      x: 40,
      y: 300,
      text: 'Section heading',
    })) as { shapeId: string };
    const specsDir = join(dir, 'specs');
    const spec = (await executeCanvasCommand(
      room,
      stories,
      {
        operation: 'shape.add',
        kind: 'spec',
        pageId: created.pageId,
        x: 500,
        y: 40,
        title: 'Button Spec',
        file: 'button-spec.md',
        markdown: '# Button\nUse high contrast.',
      },
      { specsDir },
    )) as { shapeId: string; file: string };
    assert.equal(spec.file, 'button-spec.md');

    // Update each shape type in place + sync spec markdown with disk file
    await executeCanvasCommand(
      room,
      stories,
      {
        operation: 'shape.update',
        shapeId: spec.shapeId,
        x: 520,
        y: 60,
        width: 600,
        height: 620,
        title: 'Button Spec v2',
        markdown: '# Button v2\nUpdated spec.',
      },
      { specsDir },
    );
    assert.equal(
      readFileSync(join(specsDir, 'button-spec.md'), 'utf8'),
      '# Button v2\nUpdated spec.',
    );

    // Sync spec card from an edited disk file by passing `file` without `markdown`
    writeFileSync(join(specsDir, 'button-spec.md'), '# Button v3\nFrom disk.', 'utf8');
    await executeCanvasCommand(
      room,
      stories,
      {
        operation: 'shape.update',
        shapeId: spec.shapeId,
        file: 'button-spec.md',
      },
      { specsDir },
    );
    // Add a spec referencing an existing disk file without passing markdown
    const specFromDisk = (await executeCanvasCommand(
      room,
      stories,
      {
        operation: 'shape.add',
        kind: 'spec',
        pageId: created.pageId,
        x: 1160,
        y: 40,
        title: 'Button Mirror',
        file: 'button-spec.md',
      },
      { specsDir },
    )) as { shapeId: string };

    await executeCanvasCommand(room, stories, {
      operation: 'shape.update',
      shapeId: section.shapeId,
      width: 1300,
      height: 900,
      name: 'Buttons Updated',
      color: 'blue',
    });
    await executeCanvasCommand(room, stories, {
      operation: 'shape.update',
      shapeId: note.shapeId,
      text: 'Updated **focus ring** note',
      color: 'green',
      size: 'm',
      font: 'sans',
    });
    await executeCanvasCommand(room, stories, {
      operation: 'shape.update',
      shapeId: textShape.shapeId,
      text: 'Updated heading',
      color: 'blue',
      size: 'l',
      font: 'serif',
      width: 480,
    });
    await executeCanvasCommand(room, stories, {
      operation: 'shape.update',
      shapeId: geo.shapeId,
      width: 260,
      height: 140,
      color: 'violet',
      size: 'l',
      font: 'mono',
      fill: 'solid',
      dash: 'dashed',
      geo: 'ellipse',
      text: 'Updated callout',
    });
    await executeCanvasCommand(room, stories, {
      operation: 'shape.update',
      shapeId: boundArrow.shapeId,
      color: 'red',
      size: 's',
      font: 'sans',
      fill: 'none',
      dash: 'solid',
      arrowKind: 'elbow',
      arrowheadStart: 'dot',
      arrowheadEnd: 'triangle',
      dx: 220,
      dy: 40,
      bend: 12,
      text: 'flows to',
    });
    await assert.rejects(
      executeCanvasCommand(room, stories, { operation: 'shape.update', shapeId: 'shape:missing' }),
      /does not exist/,
    );
    await assert.rejects(
      executeCanvasCommand(room, stories, {
        operation: 'shape.update',
        shapeId: note.shapeId,
        x: Number.NaN,
      }),
      /valid x/,
    );
    await assert.rejects(
      executeCanvasCommand(room, stories, {
        operation: 'shape.update',
        shapeId: note.shapeId,
        y: Number.POSITIVE_INFINITY,
      }),
      /valid y/,
    );

    // Add a comment anchored to specFromDisk, then delete specFromDisk & note (cleaning bindings + comments)
    await executeCanvasCommand(room, stories, {
      operation: 'comment.add',
      pageId: created.pageId,
      shapeId: specFromDisk.shapeId,
      x: 0.5,
      y: 0.5,
      text: 'Will be deleted with shape',
    });
    const deletedSpec = (await executeCanvasCommand(room, stories, {
      operation: 'shape.delete',
      shapeId: specFromDisk.shapeId,
    })) as { deletedShapeId: string; deletedRecords: number };
    assert.equal(deletedSpec.deletedShapeId, specFromDisk.shapeId);
    assert.ok(deletedSpec.deletedRecords >= 3); // shape + comment-thread + comment
    const deletedNote = (await executeCanvasCommand(room, stories, {
      operation: 'shape.delete',
      shapeId: note.shapeId,
    })) as { deletedShapeId: string; deletedRecords: number };
    assert.equal(deletedNote.deletedShapeId, note.shapeId);
    assert.ok(deletedNote.deletedRecords >= 2); // shape + arrow binding
    await assert.rejects(
      executeCanvasCommand(room, stories, { operation: 'shape.delete', shapeId: 'shape:missing' }),
      /does not exist/,
    );

    // Add story frame + verify duplicate guard + allowDuplicate override
    const frame = (await executeCanvasCommand(room, stories, {
      operation: 'frame.add',
      pageId: created.pageId,
      storyId: 'example-button--primary',
      x: 40,
      y: 400,
      width: 480,
      height: 360,
    })) as { shapeId: string };
    await assert.rejects(
      executeCanvasCommand(room, stories, {
        operation: 'frame.add',
        pageId: created.pageId,
        storyId: 'example-button--primary',
        x: 600,
        y: 400,
        width: 480,
        height: 360,
      }),
      /already exists on this page/,
    );
    await executeCanvasCommand(room, stories, {
      operation: 'frame.add',
      pageId: created.pageId,
      storyId: 'example-button--primary',
      x: 600,
      y: 400,
      width: 480,
      height: 360,
      allowDuplicate: true,
    });

    // Add quoted comment + delete thread
    const addedComment = (await executeCanvasCommand(room, stories, {
      operation: 'comment.add',
      pageId: created.pageId,
      shapeId: spec.shapeId,
      x: 0.5,
      y: 0.5,
      quote: 'Use high contrast',
      text: 'Confirmed 7:1 ratio.',
    })) as { threadId: string };

    // Inspect full page in one call
    const fullPage = (await executeCanvasCommand(room, stories, {
      operation: 'page.get',
      pageId: created.pageId,
    })) as {
      page: { name: string };
      shapes: Array<{ id: string; type: string; storyId?: string }>;
      comments: Array<{ threadId: string }>;
    };
    assert.equal(fullPage.page.name, 'Design Review');
    assert.equal(fullPage.shapes.length, 7);
    assert.ok(
      fullPage.shapes.some(
        (s) => s.id === frame.shapeId && s.storyId === 'example-button--primary',
      ),
    );
    assert.equal(fullPage.comments.length, 1);

    // Build deep link
    const link = (await executeCanvasCommand(room, stories, {
      operation: 'link.build',
      pageId: created.pageId,
      shapeIds: [section.shapeId],
      threadId: addedComment.threadId,
    })) as { url: string };
    assert.match(link.url, /canvasPage=/);
    assert.match(link.url, /canvasNode=/);
    assert.match(link.url, /canvasThread=/);

    // Soft-delete thread
    const deleted = (await executeCanvasCommand(room, stories, {
      operation: 'comment.delete',
      threadId: addedComment.threadId,
    })) as { deleted: boolean };
    assert.equal(deleted.deleted, true);

    // Validate live store
    const valid = (await executeCanvasCommand(room, stories, {
      operation: 'board.validate',
    })) as { ok: boolean; errors: unknown[] };
    assert.equal(valid.ok, true);
    assert.deepEqual(valid.errors, []);

    // Delete page
    const removed = (await executeCanvasCommand(room, stories, {
      operation: 'page.delete',
      pageId: created.pageId,
    })) as { deletedPageId: string; deletedRecords: number };
    assert.equal(removed.deletedPageId, created.pageId);
    assert.ok(removed.deletedRecords >= 8);
  } finally {
    await room.close();
    await rm(dir, { recursive: true, force: true });
  }
});
test('v3 local asset storage externalizes base64 images with clean IDs and prunes unreferenced assets on close', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'canvas-assets-v3-'));
  const boardPath = join(dir, 'board');
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  const dataUri = `data:image/png;base64,${pngBytes.toString('base64')}`;

  try {
    // Clean filename helpers
    assert.equal(sanitizeAssetFileName('../evil.png'), null);
    assert.equal(sanitizeAssetFileName('notes.txt'), null);
    assert.equal(sanitizeAssetFileName('Hero Banner.PNG'), 'Hero-Banner.png');
    assert.equal(
      buildAssetFileName('tldrawFile', 'image', '.png', 'abcdef123456'),
      'img-abcdef12.png',
    );
    assert.equal(
      buildAssetFileName('pages-menu.png', 'image', '.png', 'abcdef123456'),
      'pages-menu-abcdef12.png',
    );
    assert.equal(DEFAULT_MAX_ASSET_BYTES, 10 * 1024 * 1024);
    assert.equal(resolveMaxAssetBytes(undefined, ''), 10 * 1024 * 1024);
    assert.equal(resolveMaxAssetBytes(5 * 1024 * 1024, ''), 5 * 1024 * 1024);
    assert.equal(resolveMaxAssetBytes(5 * 1024 * 1024, '2048'), 2048);
    assert.equal(resolveMaxAssetBytes(5 * 1024 * 1024, 'invalid'), 5 * 1024 * 1024);

    // Direct asset write/read round-trip
    const layout = resolveBoardLayout(boardPath);
    const src = writeAssetFileSync(layout.assetsDir, 'sample.png', pngBytes);
    assert.equal(src, `${CANVAS_ASSET_URL_PREFIX}sample.png`);
    const readBack = readAssetFileSync(layout.assetsDir, 'sample.png');
    assert.ok(readBack);
    assert.equal(readBack.mimeType, 'image/png');
    assert.ok(readBack.buffer.equals(pngBytes));

    // Seed a v2 board with one referenced inline base64 asset (generic name) + one orphaned asset
    const v1 = makeV1Board('Assets Page');
    const schema = createCanvasTLSchema();
    const usedAsset = {
      id: 'asset:used',
      typeName: 'asset',
      type: 'image',
      props: {
        name: 'tldrawFile',
        src: dataUri,
        w: 1,
        h: 1,
        mimeType: 'image/png',
        isAnimated: false,
      },
      meta: {},
    };
    const orphanAsset = {
      id: 'asset:orphan',
      typeName: 'asset',
      type: 'image',
      props: {
        name: 'unused.png',
        src: dataUri,
        w: 1,
        h: 1,
        mimeType: 'image/png',
        isAnimated: false,
      },
      meta: {},
    };
    const imageShape = schema.types.shape.create({
      id: createShapeId('img1'),
      type: 'image',
      parentId: 'page:overview' as TLPageId,
      index: 'a3' as IndexKey,
      x: 10,
      y: 10,
      props: {
        w: 100,
        h: 100,
        assetId: 'asset:used' as never,
        playing: true,
        url: '',
        crop: null,
        flipX: false,
        flipY: false,
        altText: '',
      },
    });
    v1.document.store[usedAsset.id] = usedAsset as unknown as TLRecord;
    v1.document.store[orphanAsset.id] = orphanAsset as unknown as TLRecord;
    v1.document.store[imageShape.id] = imageShape;

    // Externalize + prune helper unit check
    const extResult = externalizeInlineAssets(
      v1.document.store as unknown as Record<string, unknown>,
      layout.assetsDir,
    );
    assert.equal(extResult.extracted, 2);
    const usedSrc = (extResult.store['asset:used'] as { props: { src: string } }).props.src;
    assert.match(usedSrc, /^\/__canvas\/assets\/img-[0-9a-f]{8}\.png$/);

    const pruned = pruneUnusedAssets(extResult.store, layout.assetsDir);
    assert.equal(pruned.prunedRecords, 1);
    assert.ok(pruned.prunedFiles >= 1);
    assert.equal(pruned.store['asset:orphan'], undefined);
    assert.ok(!existsSync(join(layout.assetsDir, 'sample.png')));
    assert.ok(!existsSync(join(layout.assetsDir, 'unused.png')));

    // Full room lifecycle: open v1 board with inline image -> auto-migrates to v3 + externalizes;
    // deleting the image shape prunes the asset file on room.close()
    const v1Path = join(dir, 'v1-with-image.json');
    await writeFile(v1Path, JSON.stringify(v1), 'utf8');
    const room = await openCanvasRoom(v1Path);
    const v1Layout = resolveBoardLayout(v1Path);
    const manifestAfterOpen = JSON.parse(await readFile(v1Path, 'utf8'));
    assert.equal(manifestAfterOpen.formatVersion, 3);
    assert.equal(manifestAfterOpen.assets['asset:orphan'], undefined);
    const migratedSrc = manifestAfterOpen.assets['asset:used'].props.src as string;
    const migratedFile = migratedSrc.slice(CANVAS_ASSET_URL_PREFIX.length);
    assert.ok(existsSync(join(v1Layout.assetsDir, migratedFile)));

    // Delete the image shape while live -> file stays on disk until close (for undo), then is pruned on close
    room.storage.transaction((tx) => {
      tx.delete(imageShape.id);
    });
    await room.flush();
    assert.ok(existsSync(join(v1Layout.assetsDir, migratedFile)));
    await room.close();
    assert.ok(!existsSync(join(v1Layout.assetsDir, migratedFile)));
    const manifestAfterClose = JSON.parse(await readFile(v1Path, 'utf8'));
    assert.deepEqual(manifestAfterClose.assets, {});
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
