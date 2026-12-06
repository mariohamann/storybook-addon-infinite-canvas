import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { mkdir, open, readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname } from 'node:path';
import { InMemorySyncStorage, loadSnapshotIntoStorage, TLSocketRoom } from '@tldraw/sync-core';
import {
  createShapeId,
  PageRecordType,
  type TLRecord,
  type TLStoreSnapshot,
} from '@tldraw/tlschema';
import { getIndexAbove, type IndexKey } from '@tldraw/utils';
import { createCanvasTLSchema } from './spec-shape.ts';
import { roomToStoreSnapshot } from './sync-snapshot.ts';

const maxSnapshotBytes = 10 * 1024 * 1024;

type BoardFile = { formatVersion: 1; document: TLStoreSnapshot };

function parseBoard(content: string): BoardFile {
  const value: unknown = JSON.parse(content);
  if (
    !value ||
    typeof value !== 'object' ||
    !('formatVersion' in value) ||
    value.formatVersion !== 1 ||
    !('document' in value) ||
    !value.document ||
    typeof value.document !== 'object' ||
    !('store' in value.document) ||
    !('schema' in value.document)
  ) {
    throw new Error('The saved Canvas board is invalid.');
  }
  return value as BoardFile;
}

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
  await mkdir(dirname(boardPath), { recursive: true });
  const lockPath = `${boardPath}.lock`;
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
    let savedContent = await readOptional(boardPath);
    let needsSeed = savedContent === null;
    const schema = createCanvasTLSchema();
    const storage = new InMemorySyncStorage<TLRecord>();
    if (savedContent !== null) {
      const board = parseBoard(savedContent);
      storage.transaction((transaction) => {
        loadSnapshotIntoStorage(transaction, schema, board.document);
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

    function currentContent() {
      const board: BoardFile = {
        formatVersion: 1,
        document: roomToStoreSnapshot(storage.getSnapshot()),
      };
      return `${JSON.stringify(board, null, 2)}\n`;
    }

    function saveSync() {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = undefined;
      if (saveError) throw saveError;
      const currentClock = storage.getClock();
      if (currentClock === savedClock) return;
      const nextContent = currentContent();
      try {
        if (Buffer.byteLength(nextContent) > maxSnapshotBytes) {
          throw new Error('The Canvas board exceeds 10 MB.');
        }
        if (readOptionalSync(boardPath) !== savedContent) {
          throw new Error('The Canvas board changed outside the active room.');
        }
        const temporaryPath = `${boardPath}.${randomUUID()}.tmp`;
        let created = false;
        try {
          writeFileSync(temporaryPath, nextContent, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
          created = true;
          renameSync(temporaryPath, boardPath);
          created = false;
          savedContent = nextContent;
          savedClock = currentClock;
        } finally {
          if (created) unlinkSync(temporaryPath);
        }
      } catch (error) {
        saveError = error instanceof Error ? error : new Error('Could not save the Canvas board.');
        throw saveError;
      }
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
      try {
        saveSync();
      } catch (error) {
        const recoveryPath = `${boardPath}.${randomUUID()}.recovery.json`;
        writeFileSync(recoveryPath, currentContent(), {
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
              const url = new URL('/iframe.html', 'http://127.0.0.1:6006');
              url.searchParams.set('id', story.id);
              url.searchParams.set('viewMode', 'story');
              const shape = schema.types.shape.create({
                id: createShapeId(),
                type: 'embed',
                parentId: page.id,
                index,
                x: (position % 3) * 1180,
                y: Math.floor(position / 3) * (pageIndex === 0 ? 880 : 1320),
                props: { url: url.href, w: 1100, h: pageIndex === 0 ? 320 : 760 },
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
