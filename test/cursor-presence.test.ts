import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import type { getDefaultUserPresence, TLStore, TLUser } from 'tldraw';
import { createCursorPresenceController } from '../src/cursor-presence.ts';

test('cursor presence coalesces movement, preserves other fields, and flushes the latest position', async () => {
  let value = 0;
  let present = true;
  const presence = {
    currentPageId: 'page:first',
    cursor: { x: 0, y: 0, rotation: 0, type: 'default' },
    camera: { x: 0, y: 0, z: 1 },
  };
  const controller = createCursorPresenceController(
    () => (present ? (presence as ReturnType<typeof getDefaultUserPresence>) : null),
    {
      get: () => value,
      set: (next) => {
        value = next;
      },
    },
  );
  const store = {} as TLStore;
  const user = {} as TLUser;
  assert.equal(controller.getUserPresence(store, user)?.cursor.x, 0);
  presence.cursor.x = 20;
  presence.camera.x = 15;
  assert.equal(controller.getUserPresence(store, user)?.cursor.x, 0);
  presence.cursor.x = 40;
  assert.equal(controller.getUserPresence(store, user)?.camera.x, 15);
  await delay(120);
  assert.equal(value, 1);
  assert.equal(controller.getUserPresence(store, user)?.cursor.x, 40);
  presence.cursor.x = 45;
  controller.getUserPresence(store, user);
  presence.cursor.x = 40;
  controller.getUserPresence(store, user);
  await delay(120);
  assert.equal(value, 1);
  presence.cursor.x = 50;
  controller.getUserPresence(store, user);
  presence.currentPageId = 'page:second';
  assert.equal(controller.getUserPresence(store, user)?.cursor.x, 50);
  present = false;
  assert.equal(controller.getUserPresence(store, user), null);
  present = true;
  assert.equal(controller.getUserPresence(store, user)?.cursor.x, 50);
  controller.dispose();
});
