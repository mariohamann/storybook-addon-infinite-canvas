import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCanvasDeepLink,
  parseCanvasDeepLink,
  readCurrentDeepLink,
  resolveShareBaseUrl,
} from '../src/deep-link.ts';

test('buildCanvasDeepLink and parseCanvasDeepLink round-trip page, shapes, and comment threads', () => {
  const base = 'http://localhost:6006/?path=/story/overview--canvas';

  const nodeUrl = buildCanvasDeepLink(base, {
    pageId: 'page:home',
    shapeIds: ['shape:story1', 'shape:spec2'],
  });
  assert.match(nodeUrl, /path=%2Fstory%2Foverview--canvas/);
  assert.deepEqual(parseCanvasDeepLink(nodeUrl), {
    pageId: 'page:home',
    shapeIds: ['shape:story1', 'shape:spec2'],
  });

  const threadUrl = buildCanvasDeepLink(nodeUrl, {
    pageId: 'page:home',
    threadId: 'comment-thread:abc',
  });
  // Replaces previous canvasNode param cleanly
  assert.deepEqual(parseCanvasDeepLink(threadUrl), {
    pageId: 'page:home',
    threadId: 'comment-thread:abc',
  });

  const pageOnlyUrl = buildCanvasDeepLink(base, { pageId: 'page:2' });
  assert.deepEqual(parseCanvasDeepLink(pageOnlyUrl), { pageId: 'page:2' });
});

test('parseCanvasDeepLink handles query strings, empty inputs, and malformed URLs', () => {
  assert.equal(parseCanvasDeepLink(''), null);
  assert.equal(parseCanvasDeepLink('?path=/story/overview--canvas'), null);
  assert.equal(parseCanvasDeepLink('http://[invalid'), null);
  assert.deepEqual(parseCanvasDeepLink('?canvasNode=shape:a'), {
    shapeIds: ['shape:a'],
  });
  assert.deepEqual(parseCanvasDeepLink('canvasThread=thread:1'), {
    threadId: 'thread:1',
  });
});

test('resolveShareBaseUrl and readCurrentDeepLink handle Node (no window) gracefully', () => {
  assert.equal(resolveShareBaseUrl(), '/');
  assert.equal(readCurrentDeepLink(), null);
  assert.equal(
    buildCanvasDeepLink('/?path=/story/demo--board', { pageId: 'page:start-here' }),
    '/?path=%2Fstory%2Fdemo--board&canvasPage=page%3Astart-here',
  );
});
