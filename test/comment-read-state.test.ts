import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCommentReadState } from '../src/comment-read-state.ts';

test('comment read state baselines existing comments and shares receipts between windows', () => {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
  };
  const first = createCommentReadState(storage, 'board', 'reviewer');
  const second = createCommentReadState(storage, 'board', 'reviewer');
  const existing = { id: 'existing', authorId: 'other' };
  const reply = { id: 'reply', authorId: 'other' };
  first.initialize([existing]);
  second.initialize([existing, reply]);
  assert.equal(first.isUnread(existing), false);
  assert.equal(second.isUnread(reply), true);
  assert.equal(first.isUnread({ id: 'own', authorId: 'reviewer' }), false);
  first.markRead([reply.id]);
  assert.equal(second.isUnread(reply), false);
  assert.equal(createCommentReadState(storage, 'other-board', 'reviewer').isUnread(reply), true);
  assert.equal(createCommentReadState(storage, 'board', 'other-user').isUnread(reply), true);
});

test('comment read state works when browser storage is unavailable', () => {
  const state = createCommentReadState(
    {
      getItem: () => {
        throw new Error('unavailable');
      },
      setItem: () => {
        throw new Error('unavailable');
      },
    },
    'board',
    'reviewer',
  );
  const comment = { id: 'comment', authorId: 'other' };
  state.initialize([]);
  assert.equal(state.isUnread(comment), true);
  state.markRead([comment.id]);
  assert.equal(state.isUnread(comment), false);
});
