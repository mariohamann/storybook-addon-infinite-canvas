import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeIframePoolStates,
  quantizeViewportKey,
  type IframeBounds,
} from '../src/iframe-pool.ts';

function makeGrid(cols: number, rows: number, w = 400, h = 600, gap = 80): IframeBounds[] {
  const items: IframeBounds[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const minX = c * (w + gap);
      const minY = r * (h + gap);
      items.push({
        id: `shape:story-${r}-${c}`,
        minX,
        minY,
        maxX: minX + w,
        maxY: minY + h,
      });
    }
  }
  return items;
}

test('computeIframePoolStates caps mounted iframes on a 100-story board and prioritizes viewport center', () => {
  const items = makeGrid(10, 10);
  const viewport = { minX: 0, minY: 0, maxX: 5000, maxY: 5000 };
  const lastActiveAt = new Map(items.map((item, i) => [item.id, i + 1]));

  const start = performance.now();
  const states = computeIframePoolStates(items, viewport, 0.5, {
    maxLive: 10,
    maxWarm: 4,
    lastActiveAt,
  });
  const elapsedMs = performance.now() - start;

  let liveCount = 0;
  let warmCount = 0;
  let unmountedCount = 0;
  for (const state of states.values()) {
    if (state === 'live') liveCount += 1;
    else if (state === 'warm') warmCount += 1;
    else unmountedCount += 1;
  }

  assert.equal(liveCount, 10);
  assert.equal(warmCount, 4);
  assert.equal(unmountedCount, 86);
  assert.ok(elapsedMs < 50, `Expected fast pool calculation, took ${elapsedMs.toFixed(2)}ms`);

  // Center-most story should be live, far corner should not be live
  assert.equal(states.get('shape:story-4-5'), 'live');
  assert.notEqual(states.get('shape:story-0-0'), 'live');
});

test('computeIframePoolStates culls microscopic iframes at overview zoom unless selected or editing', () => {
  const items = makeGrid(4, 2, 400, 600);
  const viewport = { minX: -200, minY: -200, maxX: 3000, maxY: 2000 };

  // At zoom 0.1, max dimension is 600 * 0.1 = 60px (< 96px default threshold)
  const states = computeIframePoolStates(items, viewport, 0.1, {
    selectedIds: new Set(['shape:story-0-1']),
    editingId: 'shape:story-1-2',
  });

  assert.equal(states.get('shape:story-1-2'), 'live');
  assert.equal(states.get('shape:story-0-1'), 'live');
  assert.equal(states.get('shape:story-0-0'), 'unmounted');
});

test('computeIframePoolStates retains most recently used off-screen frames in warm LRU cache', () => {
  const items: IframeBounds[] = [
    { id: 'shape:visible', minX: 0, minY: 0, maxX: 400, maxY: 600 },
    { id: 'shape:off-old', minX: 5000, minY: 0, maxX: 5400, maxY: 600 },
    { id: 'shape:off-mid', minX: 6000, minY: 0, maxX: 6400, maxY: 600 },
    { id: 'shape:off-new', minX: 7000, minY: 0, maxX: 7400, maxY: 600 },
  ];
  const viewport = { minX: -100, minY: -100, maxX: 600, maxY: 800 };
  const lastActiveAt = new Map([
    ['shape:off-old', 10],
    ['shape:off-mid', 20],
    ['shape:off-new', 30],
  ]);

  const states = computeIframePoolStates(items, viewport, 1, {
    maxLive: 4,
    maxWarm: 2,
    lastActiveAt,
  });

  assert.equal(states.get('shape:visible'), 'live');
  assert.equal(states.get('shape:off-new'), 'warm');
  assert.equal(states.get('shape:off-mid'), 'warm');
  assert.equal(states.get('shape:off-old'), 'unmounted');
});

test('computeIframePoolStates deferNewMounts promotes warm frames without mounting unseen ones mid-pan', () => {
  const items: IframeBounds[] = [
    { id: 'shape:warm-returning', minX: 0, minY: 0, maxX: 400, maxY: 600 },
    { id: 'shape:unseen-passing', minX: 450, minY: 0, maxX: 850, maxY: 600 },
  ];
  const viewport = { minX: -100, minY: -100, maxX: 1000, maxY: 800 };
  const lastActiveAt = new Map([['shape:warm-returning', 5]]);

  const midPan = computeIframePoolStates(items, viewport, 1, {
    lastActiveAt,
    deferNewMounts: true,
  });
  assert.equal(midPan.get('shape:warm-returning'), 'live');
  assert.equal(midPan.get('shape:unseen-passing'), 'unmounted');

  const settled = computeIframePoolStates(items, viewport, 1, {
    lastActiveAt,
    deferNewMounts: false,
  });
  assert.equal(settled.get('shape:warm-returning'), 'live');
  assert.equal(settled.get('shape:unseen-passing'), 'live');
});

test('computeIframePoolStates handles empty input and quantizeViewportKey absorbs small jitter', () => {
  assert.equal(computeIframePoolStates([], { minX: 0, minY: 0, maxX: 100, maxY: 100 }, 1).size, 0);

  const k1 = quantizeViewportKey({ minX: 10, minY: 10, maxX: 1000, maxY: 800 }, 1);
  const k2 = quantizeViewportKey({ minX: 25, minY: 18, maxX: 1015, maxY: 808 }, 1);
  const k3 = quantizeViewportKey({ minX: 300, minY: 10, maxX: 1300, maxY: 800 }, 1);

  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
});
