import type { getDefaultUserPresence, TLStore, TLUser } from 'tldraw';

const cursorIntervalMs = 100;

export function createCursorPresenceController(
  getPresence: typeof getDefaultUserPresence,
  tick: { get(): number; set(value: number): void },
) {
  let published: { x: number; y: number } | null = null;
  let pending: { x: number; y: number } | null = null;
  let pageId: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function dispose() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    pending = null;
  }

  function getUserPresence(store: TLStore, user: TLUser) {
    tick.get();
    const presence = getPresence(store, user);
    if (!presence) {
      dispose();
      published = null;
      pageId = null;
      return null;
    }
    const { cursor, currentPageId } = presence;
    if (!published || pageId !== currentPageId) {
      dispose();
      pageId = currentPageId;
      published = { x: cursor.x, y: cursor.y };
    } else if (cursor.x !== published.x || cursor.y !== published.y) {
      pending = { x: cursor.x, y: cursor.y };
      if (timer === null) {
        timer = setTimeout(() => {
          timer = null;
          if (!pending) return;
          published = pending;
          pending = null;
          tick.set(tick.get() + 1);
        }, cursorIntervalMs);
      }
    } else {
      pending = null;
    }
    return { ...presence, cursor: { ...cursor, ...published } };
  }

  return { getUserPresence, dispose };
}
