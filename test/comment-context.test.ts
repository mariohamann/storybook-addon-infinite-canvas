import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  commentSchemaRecords,
  createComment,
  createCommentThread,
  createShapeId,
  createTLSchema,
  createUserId,
  toRichText,
  UserRecordType,
  type TLRecord,
} from '@tldraw/tlschema';
import { listCommentContexts } from '../src/comment-context.ts';
import { executeCanvasCommand } from '../src/agent-commands.ts';
import { openCanvasRoom } from '../src/sync-room.ts';

test('comment context distinguishes anchored, containing and page-only feedback', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'canvas-context-'));
  const room = await openCanvasRoom(join(directory, 'board.json'));
  try {
    await Promise.resolve();
    const stories = [{ id: 'pages-example--default', title: 'Pages/Example', name: 'Default' }];
    room.seed(stories);
    const records = room.storage.getSnapshot().documents.map(({ state }) => state);
    const frame = records.find((record) => record.typeName === 'shape' && record.type === 'embed');
    assert.ok(frame && frame.typeName === 'shape' && frame.type === 'embed');
    const pageId = frame.parentId;
    assert.match(pageId, /^page:/);
    const schema = createTLSchema({ records: commentSchemaRecords });
    const group = schema.types.shape.create({
      id: createShapeId(),
      type: 'group',
      parentId: pageId,
      index: 'a2',
      x: 100,
      y: 50,
      rotation: Math.PI / 2,
      props: {},
    });
    const nestedFrame = { ...frame, parentId: group.id, x: 10, y: 20 };
    const anchored = createCommentThread({
      pageId,
      anchor: { type: 'shape', shapeId: frame.id, x: 0.5, y: 0.5, isPrecise: true },
      createdBy: 'reviewer',
    });
    const inside = createCommentThread({
      pageId,
      anchor: { type: 'point', x: -300, y: 610 },
      createdBy: 'reviewer',
    });
    const pageOnly = createCommentThread({
      pageId,
      anchor: { type: 'page' },
      createdBy: 'reviewer',
    });
    const visible = createComment({
      pageId,
      threadId: anchored.id,
      authorId: 'reviewer',
      body: toRichText('Review'),
    });
    const deleted = {
      ...createComment({
        pageId,
        threadId: anchored.id,
        authorId: 'reviewer',
        body: toRichText('Deleted'),
      }),
      isDeleted: true,
    };
    const user = UserRecordType.create({ id: createUserId('reviewer'), name: 'Reviewer' });
    room.storage.transaction((transaction) => {
      for (const record of [
        group,
        nestedFrame,
        anchored,
        inside,
        pageOnly,
        visible,
        deleted,
        user,
      ]) {
        transaction.set(record.id, record as unknown as TLRecord);
      }
    });
    const results = listCommentContexts(room.storage.getSnapshot(), stories);
    const exact = results.find((result) => result.id === anchored.id);
    assert.equal(exact?.match?.relation, 'anchored');
    assert.equal(exact?.match?.story.id, stories[0].id);
    assert.ok(
      exact?.point &&
        Math.abs(exact.point.x + 300) < 0.001 &&
        Math.abs(exact.point.y - 610) < 0.001,
    );
    assert.equal(exact?.comments.length, 1);
    assert.equal(exact?.comments[0].author, 'Reviewer');
    assert.equal(results.find((result) => result.id === inside.id)?.match?.relation, 'containing');
    assert.equal(results.find((result) => result.id === pageOnly.id)?.match, null);
  } finally {
    await room.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('agent comments are validated and saved through the room', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'canvas-agent-'));
  const room = await openCanvasRoom(join(directory, 'board.json'));
  try {
    const stories = [{ id: 'pages-example--default', title: 'Pages/Example', name: 'Default' }];
    room.seed(stories);
    const frame = room.storage
      .getSnapshot()
      .documents.map(({ state }) => state)
      .find((record) => record.typeName === 'shape' && record.type === 'embed');
    assert.ok(frame && frame.typeName === 'shape' && frame.type === 'embed');
    await assert.rejects(
      () =>
        executeCanvasCommand(room, stories, {
          operation: 'comment.add',
          pageId: frame.parentId,
          shapeId: frame.id,
          x: 2,
          y: 0.5,
          text: 'Invalid',
        }),
      /normalized position/,
    );
    const result = await executeCanvasCommand(room, stories, {
      operation: 'comment.add',
      pageId: frame.parentId,
      shapeId: frame.id,
      x: 0.5,
      y: 0.5,
      text: 'Check the input',
    });
    assert.ok(!Array.isArray(result) && result.threadId);
    const contexts = await executeCanvasCommand(room, stories, { operation: 'comments.list' });
    assert.ok(Array.isArray(contexts));
    assert.equal(contexts[0]?.match?.story.id, stories[0].id);
    assert.equal(contexts[0]?.comments[0]?.authorId, 'canvas-agent');
    assert.equal(contexts[0]?.comments[0]?.author, 'Agent');
    const threadId = contexts[0].id;
    await executeCanvasCommand(room, stories, {
      operation: 'comment.reply',
      threadId,
      text: 'Follow-up',
    });
    await executeCanvasCommand(room, stories, { operation: 'comment.resolve', threadId });
    const resolved = await executeCanvasCommand(room, stories, { operation: 'comments.list' });
    assert.ok(Array.isArray(resolved));
    assert.equal(resolved[0].comments.length, 2);
    assert.equal(resolved[0].resolved?.by, 'canvas-agent');
    await executeCanvasCommand(room, stories, { operation: 'comment.reopen', threadId });
    await assert.rejects(
      () =>
        executeCanvasCommand(room, stories, {
          operation: 'frame.add',
          pageId: frame.parentId,
          storyId: 'missing',
          x: 0,
          y: 0,
          width: 1100,
          height: 760,
        }),
      /existing page and story/,
    );
    const added = await executeCanvasCommand(room, stories, {
      operation: 'frame.add',
      pageId: frame.parentId,
      storyId: stories[0].id,
      x: 1200,
      y: 0,
      width: 1100,
      height: 760,
      allowDuplicate: true,
    });
    assert.ok(!Array.isArray(added) && 'shapeId' in added);
    await executeCanvasCommand(room, stories, {
      operation: 'frame.update',
      shapeId: added.shapeId,
      x: 1400,
      y: 100,
      width: 390,
      height: 844,
    });
    const frames = await executeCanvasCommand(room, stories, { operation: 'frames.list' });
    assert.ok(Array.isArray(frames));
    assert.equal(frames.length, 2);
    assert.equal(frames.find((item) => 'id' in item && item.id === added.shapeId)?.width, 390);
    assert.equal(room.getSaveState().state, 'saved');
  } finally {
    await room.close();
    await rm(directory, { recursive: true, force: true });
  }
});
