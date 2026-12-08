import { randomUUID } from 'node:crypto';
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { mkdir, open, readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname } from 'node:path';
import { InMemorySyncStorage, loadSnapshotIntoStorage, TLSocketRoom } from '@tldraw/sync-core';
import { createShapeId, PageRecordType, type TLRecord } from '@tldraw/tlschema';
import { getIndexAbove, type IndexKey } from '@tldraw/utils';
import {
  assertValidBoardStore,
  boardLockPath,
  externalizeInlineAssets,
  LATEST_BOARD_FORMAT_VERSION,
  loadBoardFromDisk,
  pruneUnusedAssets,
  resolveBoardLayout,
  saveBoardV2Sync,
} from './board-storage.ts';
import { createCanvasTLSchema } from './spec-shape.ts';
import { storyEmbedUrl } from './story-catalog.ts';
import { roomToStoreSnapshot } from './sync-snapshot.ts';

const maxSnapshotBytes = 10 * 1024 * 1024;

async function readOptional(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw error;
  }
}

function readOptionalSync(filePath: string): string | null {
  try {
    return readFileSync(filePath, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw error;
  }
}

function isProcessRunning(owner: string) {
  const pidText = owner.split(':', 1)[0];
  const pid = Number(pidText);
  if (!Number.isInteger(pid) || pid <= 0) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ESRCH') return false;
    return true;
  }
}

export async function openCanvasRoom(boardPath: string) {
  const layout = resolveBoardLayout(boardPath);
  await mkdir(dirname(layout.manifestPath), { recursive: true });
  const lockPath = boardLockPath(boardPath);
  const owner = `${process.pid}:${randomUUID()}:${tmpdir()}`;
  let lock;
  try {
    lock = await open(lockPath, 'wx', 0o600);
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error;
    const previousOwner = await readOptional(lockPath);
    if (previousOwner && isProcessRunning(previousOwner)) {
      throw Object.assign(new Error('Another Storybook server owns this Canvas board.'), {
        code: 'EEXIST',
      });
    }
    await unlink(lockPath).catch(() => undefined);
    lock = await open(lockPath, 'wx', 0o600);
  }
  try {
    await lock.writeFile(owner);
  } catch (error) {
    await lock.close();
    await unlink(lockPath);
    throw error;
  } finally {
    await lock.close().catch(() => undefined);
  }

  try {
    const loaded = loadBoardFromDisk(boardPath);
    let savedFiles: Map<string, string> = loaded ? loaded.fileContents : new Map();
    let needsSeed = loaded === null;
    const schema = createCanvasTLSchema();
    const storage = new InMemorySyncStorage<TLRecord>();
    let prunedOnStartup = false;
    if (loaded !== null) {
      assertValidBoardStore(loaded.document.store as Record<string, unknown>);
      const externalized = externalizeInlineAssets(
        loaded.document.store as unknown as Record<string, unknown>,
        layout.assetsDir,
      );
      const pruned = pruneUnusedAssets(externalized.store, layout.assetsDir);
      prunedOnStartup = pruned.prunedRecords > 0 || externalized.extracted > 0;
      const docToLoad = {
        ...loaded.document,
        store: pruned.store as typeof loaded.document.store,
      };
      storage.transaction((transaction) => {
        loadSnapshotIntoStorage(transaction, schema, docToLoad);
        transaction.setSchema(schema.serialize());
      });
    } else {
      storage.transaction((transaction) => transaction.setSchema(schema.serialize()));
    }
    const room = new TLSocketRoom({ schema, storage });
    let saveError: Error | null = null;
    let savedClock = storage.getClock();
    let saveTimer: ReturnType<typeof setTimeout> | undefined;
    let closed = false;

    function saveSync(force = false) {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = undefined;
      if (saveError) throw saveError;
      const currentClock = storage.getClock();
      if (!force && currentClock === savedClock) return;
      const snapshot = roomToStoreSnapshot(storage.getSnapshot());
      try {
        savedFiles = saveBoardV2Sync(boardPath, snapshot, savedFiles, maxSnapshotBytes);
        savedClock = currentClock;
      } catch (error) {
        saveError = error instanceof Error ? error : new Error('Could not save the Canvas board.');
        throw saveError;
      }
    }

    // Forward-only startup migration: if an older manifest version was loaded or orphaned assets
    // were cleaned up on startup, persist immediately in the newest formatVersion.
    if (loaded?.migrated || prunedOnStartup) {
      saveSync(true);
    }

    const unsubscribe = storage.onChange(() => {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        try {
          saveSync();
        } catch {
          return;
        }
      }, 300);
    });

    function closeSync() {
      if (closed) return;
      closed = true;
      room.close();
      unsubscribe();
      if (!saveError) {
        const snapshot = roomToStoreSnapshot(storage.getSnapshot());
        const pruned = pruneUnusedAssets(
          snapshot.store as unknown as Record<string, unknown>,
          layout.assetsDir,
        );
        if (pruned.prunedRecords > 0) {
          savedFiles = saveBoardV2Sync(
            boardPath,
            { ...snapshot, store: pruned.store as typeof snapshot.store },
            savedFiles,
            maxSnapshotBytes,
          );
        }
      }
      try {
        saveSync();
      } catch (error) {
        const recoveryPath = `${layout.manifestPath}.${randomUUID()}.recovery.json`;
        const recoveryPayload = `${JSON.stringify(
          {
            formatVersion: LATEST_BOARD_FORMAT_VERSION,
            document: roomToStoreSnapshot(storage.getSnapshot()),
          },
          null,
          2,
        )}\n`;
        writeFileSync(recoveryPath, recoveryPayload, {
          encoding: 'utf8',
          flag: 'wx',
          mode: 0o600,
        });
        const reason = error instanceof Error ? error.message : 'Unknown save error.';
        throw new Error(`${reason} Recovery snapshot: ${recoveryPath}`, { cause: error });
      } finally {
        if (readOptionalSync(lockPath) === owner) unlinkSync(lockPath);
      }
    }

    return {
      owner,
      room,
      storage,
      needsSeed: () => needsSeed,
      seed(stories: { id: string; title: string }[]) {
        if (!needsSeed) return false;
        if (!stories.length) throw new Error('Storybook has no available stories for the Canvas.');
        const pages = [
          PageRecordType.create({
            id: PageRecordType.createId('page'),
            name: 'Components',
            index: 'a1' as IndexKey,
          }),
          PageRecordType.create({ name: 'Pages', index: 'a2' as IndexKey }),
          PageRecordType.create({ name: 'Flows', index: 'a3' as IndexKey }),
          PageRecordType.create({ name: 'Comparisons', index: 'a4' as IndexKey }),
        ];
        storage.transaction((transaction) => {
          for (const page of pages) transaction.set(page.id, page);
          for (const [pageIndex, page] of pages.slice(0, 2).entries()) {
            let index: IndexKey = 'a1' as IndexKey;
            const pageStories = stories.filter((story) =>
              pageIndex === 0
                ? story.title.startsWith('Components/')
                : !story.title.startsWith('Components/'),
            );
            pageStories.forEach((story, position) => {
              const shape = schema.types.shape.create({
                id: createShapeId(),
                type: 'embed',
                parentId: page.id,
                index,
                x: (position % 3) * 1180,
                y: Math.floor(position / 3) * (pageIndex === 0 ? 880 : 1320),
                props: { url: storyEmbedUrl(story.id), w: 1100, h: pageIndex === 0 ? 320 : 760 },
              });
              transaction.set(shape.id, shape);
              index = getIndexAbove(index);
            });
          }
        });
        needsSeed = false;
        return true;
      },
      getSaveError: () => saveError,
      getSaveState: () => ({
        state: saveError ? 'error' : storage.getClock() === savedClock ? 'saved' : 'saving',
        error: saveError?.message,
      }),
      async flush() {
        await Promise.resolve();
        saveSync();
      },
      async close() {
        await Promise.resolve();
        closeSync();
      },
      closeSync,
    };
  } catch (error) {
    if ((await readOptional(lockPath)) === owner) await unlink(lockPath);
    throw error;
  }
}
