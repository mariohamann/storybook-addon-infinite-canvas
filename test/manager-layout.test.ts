import assert from 'node:assert/strict';
import test from 'node:test';
import { createCanvasLayoutCustomisations, isCanvasStory } from '../src/manager-layout.ts';
import { canvasStoryParameters } from '../src/story-config.ts';

test('isCanvasStory matches built-in IDs, infinite-canvas tags, and dynamically discovered IDs', () => {
  assert.equal(isCanvasStory({ storyId: 'workspace-canvas--board' }), true);
  assert.equal(isCanvasStory({ storyId: 'infinite-canvas--board' }), true);
  assert.equal(
    isCanvasStory({
      storyId: 'overview-canvas--board',
      index: { 'overview-canvas--board': { tags: ['infinite-canvas'] } },
    }),
    true,
  );
  assert.equal(
    isCanvasStory({ storyId: 'custom-board--main' }, new Set(['custom-board--main'])),
    true,
  );
  assert.equal(
    isCanvasStory({
      storyId: 'components-button--primary',
      index: { 'components-button--primary': { tags: ['autodocs'] } },
    }),
    false,
  );
});

test('createCanvasLayoutCustomisations hides toolbar & panel on canvas stories and preserves existing handlers', () => {
  const discovered = new Set(['overview-canvas--board']);
  const customisations = createCanvasLayoutCustomisations(discovered, {
    showToolbar: (state, def) => (state.storyId === 'special--no-toolbar' ? false : def),
  });

  assert.equal(customisations.showPanel({ storyId: 'overview-canvas--board' }, true), false);
  assert.equal(customisations.showToolbar({ storyId: 'overview-canvas--board' }, true), false);
  assert.equal(customisations.showPanel({ storyId: 'components-button--primary' }, true), true);
  assert.equal(customisations.showToolbar({ storyId: 'components-button--primary' }, true), true);
  assert.equal(customisations.showToolbar({ storyId: 'special--no-toolbar' }, true), false);
});

test('canvasStoryParameters disables both panel and toolbar by default', () => {
  assert.equal(canvasStoryParameters.options.showPanel, false);
  assert.equal(canvasStoryParameters.options.showToolbar, false);
});
