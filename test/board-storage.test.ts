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
  collectStoreValidationErrors,
  LATEST_BOARD_FORMAT_VERSION,
  loadBoardFromDisk,
  resolveBoardLayout,
  saveBoardV2Sync,
  snapshotToV2Files,
  validateBoardAtPath,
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
    assert.equal(validation.formatVersion, 2);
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
    await executeCanvasCommand(room, stories, {
      operation: 'shape.add',
      kind: 'text',
      pageId: created.pageId,
      x: 40,
      y: 300,
      text: 'Section heading',
    });
    const spec = (await executeCanvasCommand(room, stories, {
      operation: 'shape.add',
      kind: 'spec',
      pageId: created.pageId,
      x: 500,
      y: 40,
      title: 'Button Spec',
      markdown: '# Button\nUse high contrast.',
    })) as { shapeId: string };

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
    assert.equal(fullPage.shapes.length, 8);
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
