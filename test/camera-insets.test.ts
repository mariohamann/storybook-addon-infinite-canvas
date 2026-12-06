import assert from 'node:assert/strict';
import test from 'node:test';
import { computeCameraForBounds } from '../src/editor/camera-insets.ts';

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
