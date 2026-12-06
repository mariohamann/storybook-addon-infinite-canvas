import assert from 'node:assert/strict';
import test from 'node:test';
import type { Editor } from 'tldraw';
import {
  computeCameraForBounds,
  zoomToBoundsWithInsets,
  zoomToFitWithInsets,
  zoomToSelectionWithInsets,
} from '../src/editor/camera-insets.ts';

test('computeCameraForBounds centers bounds in the unobstructed viewport area', () => {
  const viewport = { width: 1200, height: 800 };
  const bounds = { x: 0, y: 0, w: 400, h: 300 };

  const collapsed = computeCameraForBounds(viewport, bounds, {
    left: 24,
    right: 24,
    top: 64,
    bottom: 76,
  });
  const withLeftSidebar = computeCameraForBounds(viewport, bounds, {
    left: 268,
    right: 24,
    top: 64,
    bottom: 76,
  });

  // With the left sidebar open, the world origin must shift further right so the
  // shape stays centered in the remaining space to the right of the sidebar.
  assert.ok(withLeftSidebar.x > collapsed.x);
  const screenCenterX = (bounds.x + bounds.w / 2 + withLeftSidebar.x) * withLeftSidebar.z;
  const expectedCenterX = 268 + (1200 - 268 - 24) / 2;
  assert.ok(Math.abs(screenCenterX - expectedCenterX) < 0.01);
});

test('computeCameraForBounds respects both sidebars and clamps zoom within min/max bounds', () => {
  const viewport = { width: 1400, height: 900 };
  const bothOpen = { left: 268, right: 296, top: 64, bottom: 76 };

  // Tiny shape should not zoom past maxZoom (1)
  const tiny = computeCameraForBounds(viewport, { x: 100, y: 100, w: 40, h: 40 }, bothOpen);
  assert.equal(tiny.z, 1);

  // Huge board should clamp at minZoom (0.1)
  const huge = computeCameraForBounds(viewport, { x: 0, y: 0, w: 50000, h: 40000 }, bothOpen);
  assert.equal(huge.z, 0.1);

  // Center should still align with the unobstructed horizontal midpoint
  const screenCenterX = (25000 + huge.x) * huge.z;
  const expectedCenterX = bothOpen.left + (viewport.width - bothOpen.left - bothOpen.right) / 2;
  assert.ok(Math.abs(screenCenterX - expectedCenterX) < 0.01);
});

test('zoomToBoundsWithInsets, zoomToFitWithInsets, and zoomToSelectionWithInsets call editor.setCamera', () => {
  const calls: { cam: { x: number; y: number; z: number }; opts: unknown }[] = [];
  const fakeEditor = {
    getViewportScreenBounds: () => ({ x: 0, y: 0, width: 1200, height: 800 }),
    getCurrentPageBounds: () => ({ x: 0, y: 0, w: 600, h: 400 }),
    getSelectionPageBounds: () => ({ x: 100, y: 100, w: 300, h: 200 }),
    setCamera: (cam: { x: number; y: number; z: number }, opts: unknown) => {
      calls.push({ cam, opts });
    },
  } as unknown as Editor;

  const insets = { left: 268, right: 24, top: 64, bottom: 76 };
  zoomToBoundsWithInsets(fakeEditor, null, insets);
  assert.equal(calls.length, 0);

  zoomToFitWithInsets(fakeEditor, insets, { duration: 0 });
  zoomToSelectionWithInsets(fakeEditor, insets, { duration: 180 });
  assert.equal(calls.length, 2);
  assert.equal((calls[0].opts as { animation?: unknown }).animation, undefined);
  assert.deepEqual(calls[1].opts, { animation: { duration: 180 } });
});
