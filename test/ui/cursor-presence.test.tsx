import { afterEach, describe, expect, it, vi } from 'vitest';
import { atom, computed } from '@tldraw/state';
import type { TLStore, TLUser } from 'tldraw';
import { createCursorPresenceController } from '../../src/cursor-presence.ts';

const fixture = vi.hoisted(() => ({
  presence: {
    currentPageId: 'page:one',
    cursor: { x: 0, y: 0, type: 'default', rotation: 0 },
    camera: { x: 0, y: 0, z: 1 },
    selectedShapeIds: [] as string[],
  },
}));

afterEach(() => {
  vi.useRealTimers();
});

describe('cursor presence', () => {
  it('coalesces cursor positions and flushes the last position without delaying other fields', () => {
    vi.useFakeTimers();
    fixture.presence = {
      currentPageId: 'page:one',
      cursor: { x: 0, y: 0, type: 'default', rotation: 0 },
      camera: { x: 0, y: 0, z: 1 },
      selectedShapeIds: [],
    };
    const controller = createCursorPresenceController(
      () => fixture.presence as ReturnType<typeof import('tldraw').getDefaultUserPresence>,
      atom('test tick', 0),
    );
    const state = computed('presence test', () =>
      controller.getUserPresence({} as TLStore, {} as TLUser),
    );
    expect(state.get()?.cursor.x).toBe(0);
    fixture.presence.cursor.x = 20;
    fixture.presence.camera.x = 5;
    expect(controller.getUserPresence({} as TLStore, {} as TLUser)?.cursor.x).toBe(0);
    fixture.presence.cursor.x = 40;
    const presence = controller.getUserPresence({} as TLStore, {} as TLUser);
    expect(presence?.camera.x).toBe(5);
    expect(presence?.cursor.x).toBe(0);
    vi.advanceTimersByTime(100);
    expect(state.get()?.cursor.x).toBe(40);
    fixture.presence.currentPageId = 'page:two';
    fixture.presence.cursor.x = 100;
    expect(controller.getUserPresence({} as TLStore, {} as TLUser)?.cursor.x).toBe(100);
    controller.dispose();
  });
});
