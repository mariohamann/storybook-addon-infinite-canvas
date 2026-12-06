import type { RoomSnapshot } from '@tldraw/sync-core';
import type { TLStoreSnapshot } from 'tldraw';

export function roomToStoreSnapshot(snapshot: RoomSnapshot): TLStoreSnapshot {
  if (!snapshot.schema) throw new Error('The Canvas room snapshot has no schema.');
  return {
    schema: snapshot.schema,
    store: Object.fromEntries(
      snapshot.documents.map(({ state }) => [state.id, state]),
    ) as TLStoreSnapshot['store'],
  };
}
