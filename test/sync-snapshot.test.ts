import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemorySyncStorage, loadSnapshotIntoStorage } from '@tldraw/sync-core';
import {
  commentSchemaRecords,
  createComment,
  createCommentThread,
  createTLSchema,
  DocumentRecordType,
  PageRecordType,
  TLDOCUMENT_ID,
  toRichText,
  type TLPageId,
  type TLRecord,
  type TLStoreSnapshot,
} from '@tldraw/tlschema';
import { roomToStoreSnapshot } from '../src/sync-snapshot.ts';

test('room snapshots preserve document, pages and comments', () => {
  const schema = createTLSchema({ records: commentSchemaRecords });
  const page = PageRecordType.create({ id: 'page:test' as TLPageId, name: 'Test' });
  const document = DocumentRecordType.create({ id: TLDOCUMENT_ID });
  const thread = createCommentThread({
    pageId: page.id,
    anchor: { type: 'point', x: 10, y: 20 },
    createdBy: 'reviewer',
  });
  const comment = createComment({
    pageId: page.id,
    threadId: thread.id,
    authorId: 'reviewer',
    body: toRichText('Review this state'),
  });
  const records = [document, page, thread, comment];
  const initial = {
    schema: schema.serialize(),
    store: Object.fromEntries(
      records.map((record) => [record.id, record]),
    ) as TLStoreSnapshot['store'],
  };
  const storage = new InMemorySyncStorage<TLRecord>();
  storage.transaction((transaction) => loadSnapshotIntoStorage(transaction, schema, initial));
  const restored = roomToStoreSnapshot(storage.getSnapshot());
  assert.deepEqual(restored.store, initial.store);
  assert.deepEqual(restored.schema, initial.schema);
});

test('a room snapshot without a schema is rejected', () => {
  assert.throws(() => roomToStoreSnapshot({ documents: [] }), /no schema/);
});
