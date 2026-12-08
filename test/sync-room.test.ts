import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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
  type TLPageId,
  type TLRecord,
} from '@tldraw/tlschema';
import type { IndexKey } from '@tldraw/utils';
import { boardLockPath, loadBoardFromDisk } from '../src/board-storage.ts';
import { openCanvasRoom } from '../src/sync-room.ts';

test('one owner saves comments and flushes changes on close', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'canvas-room-'));
  const boardPath = join(directory, 'board.json');
  try {
    const active = await openCanvasRoom(boardPath);
    await assert.rejects(openCanvasRoom(boardPath), { code: 'EEXIST' });
    await Promise.resolve();
    const pageId = 'page:page' as TLPageId;
    const thread = createCommentThread({
      pageId,
      anchor: { type: 'point', x: 10, y: 20 },
      createdBy: 'reviewer',
    });
    const comment = createComment({
      pageId,
      threadId: thread.id,
      authorId: 'reviewer',
      body: toRichText('Review this state'),
    });
    active.storage.transaction((transaction) => {
      transaction.set(thread.id, thread as unknown as TLRecord);
      transaction.set(comment.id, comment as unknown as TLRecord);
    });
    await active.close();
    const manifest = JSON.parse(await readFile(boardPath, 'utf8'));
    assert.equal(manifest.formatVersion, 3);
    assert.equal(manifest.pages.length, 1);
    const pageFile = JSON.parse(
      await readFile(join(directory, 'pages', manifest.pages[0].file), 'utf8'),
    );
    assert.deepEqual(pageFile.records[thread.id], thread);
    assert.deepEqual(pageFile.records[comment.id], comment);
    const reopened = await openCanvasRoom(boardPath);
    assert.deepEqual(
      reopened.storage.getSnapshot().documents.find(({ state }) => state.id === comment.id)?.state,
      comment,
    );
    await reopened.close();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('a stale lock is reclaimed after the owner exits', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'canvas-stale-lock-'));
  const boardPath = join(directory, 'board.json');
  try {
    await writeFile(boardLockPath(boardPath), '99999999:old-owner', 'utf8');
    const active = await openCanvasRoom(boardPath);
    await active.close();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('external board changes are not overwritten', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'canvas-room-'));
  const boardPath = join(directory, 'board.json');
  try {
    const active = await openCanvasRoom(boardPath);
    await Promise.resolve();
    await writeFile(boardPath, 'external change');
    active.storage.transaction((transaction) => {
      const document = transaction.get('document:document');
      assert.ok(document && document.typeName === 'document');
      transaction.set(document.id, { ...document, name: 'Updated' });
    });
    await Promise.resolve();
    await assert.rejects(active.flush(), /changed outside/);
    await assert.rejects(active.close(), /changed outside/);
    assert.equal(await readFile(boardPath, 'utf8'), 'external change');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('a missing board is seeded once with catalog stories', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'canvas-room-'));
  const boardPath = join(directory, 'board.json');
  try {
    const active = await openCanvasRoom(boardPath);
    await Promise.resolve();
    const stories = [
      { id: 'components-header--default', title: 'Components/Header' },
      { id: 'pages-example--default', title: 'Pages/Example' },
    ];
    assert.equal(active.seed(stories), true);
    assert.equal(active.seed(stories), false);
    await active.close();
    const loaded = loadBoardFromDisk(boardPath);
    assert.ok(loaded);
    const records = Object.values(loaded.document.store) as { typeName: string; type?: string }[];
    assert.equal(records.filter((record) => record.typeName === 'page').length, 4);
    assert.equal(
      records.filter((record) => record.typeName === 'shape' && record.type === 'embed').length,
      2,
    );
    const reopened = await openCanvasRoom(boardPath);
    assert.equal(reopened.seed(stories), false);
    await reopened.close();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('older boards without spec schema are upgraded on open so spec shapes persist', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'canvas-room-upgrade-'));
  const boardPath = join(directory, 'board.json');
  try {
    const legacySchema = createTLSchema({ records: commentSchemaRecords });
    const pageId = PageRecordType.createId('page');
    const legacyBoard = {
      formatVersion: 1,
      document: {
        schema: legacySchema.serialize(),
        store: {
          [TLDOCUMENT_ID]: DocumentRecordType.create({ id: TLDOCUMENT_ID }),
          [pageId]: PageRecordType.create({ id: pageId, name: 'Pages', index: 'a1' as IndexKey }),
        },
      },
    };
    await writeFile(boardPath, JSON.stringify(legacyBoard), 'utf8');

    const active = await openCanvasRoom(boardPath);
    const snapshot = active.storage.getSnapshot();
    assert.equal(snapshot.schema?.sequences['com.tldraw.shape.spec'], 0);

    const specId = createShapeId();
    active.storage.transaction((tx) => {
      tx.set(specId, {
        id: specId,
        typeName: 'shape',
        type: 'spec',
        x: 10,
        y: 20,
        rotation: 0,
        index: 'a1' as IndexKey,
        parentId: pageId,
        isLocked: false,
        opacity: 1,
        props: {
          w: 560,
          h: 640,
          title: 'Upgraded Spec',
          markdown: '# Hello',
          docId: 'spec-1',
          file: 'upgraded-spec.md',
        },
        meta: {},
      } as unknown as TLRecord);
    });
    await active.flush();
    await active.close();
    const saved = loadBoardFromDisk(boardPath);
    assert.ok(saved);
    assert.equal(saved.document.schema.sequences['com.tldraw.shape.spec'], 0);
    assert.equal(
      (saved.document.store[specId] as unknown as { props: { title: string } }).props.title,
      'Upgraded Spec',
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
