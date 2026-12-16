import { isEmbeddableStory } from './story-catalog.ts';
import { createHash } from 'node:crypto';
import { unlinkSync } from 'node:fs';
import { chmod, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { executeCanvasCommand } from './agent-commands.ts';
import { resolveBoardLayout } from './board-storage.ts';
import type { openCanvasRoom } from './sync-room.ts';

type CanvasRoom = Awaited<ReturnType<typeof openCanvasRoom>>;
const maxRequestBytes = 256 * 1024;

export function agentSocketPath(boardPath: string, owner: string) {
  const hash = createHash('sha256').update(boardPath).update(owner).digest('hex').slice(0, 20);
  const socketDirectory = owner.split(':').slice(2).join(':') || tmpdir();
  return join(socketDirectory, `canvas-${hash}.sock`);
}

export async function startAgentServer(
  room: CanvasRoom,
  boardPath: string,
  catalogUrl: string,
  excludeStoryIds?: ReadonlySet<string>,
  specsDir?: string,
) {
  const effectiveSpecsDir = specsDir ?? resolveBoardLayout(boardPath).specsDir;
  const socketPath = agentSocketPath(boardPath, room.owner);
  const server = createServer((socket) => {
    let data = '';
    let handled = false;
    socket.setEncoding('utf8');
    socket.on('error', () => undefined);
    socket.on('data', (chunk: string) => {
      if (handled) return;
      data += chunk;
      if (Buffer.byteLength(data) > maxRequestBytes) {
        handled = true;
        socket.end(`${JSON.stringify({ ok: false, error: 'Canvas request is too large.' })}\n`);
        return;
      }
      const end = data.indexOf('\n');
      if (end < 0) return;
      handled = true;
      void (async () => {
        try {
          const input: unknown = JSON.parse(data.slice(0, end));
          const response = await fetch(catalogUrl);
          if (!response.ok) throw new Error('Could not load the Storybook catalog.');
          const index = (await response.json()) as {
            entries: Record<string, { type: string; title: string; name: string; tags?: string[] }>;
          };
          const stories = Object.entries(index.entries)
            .filter((entry) => isEmbeddableStory(entry, excludeStoryIds))
            .map(([id, entry]) => ({ id, title: entry.title, name: entry.name }));
          const result = await executeCanvasCommand(room, stories, input, {
            specsDir: effectiveSpecsDir,
          });
          socket.end(`${JSON.stringify({ ok: true, result })}\n`);
        } catch (error) {
          socket.end(
            `${JSON.stringify({ ok: false, error: error instanceof Error ? error.message : 'Canvas request failed.' })}\n`,
          );
        }
      })();
    });
  });
  await new Promise<void>((resolve, reject) => {
    let retried = false;
    const listen = () => {
      const onError = (error: NodeJS.ErrnoException) => {
        server.off('error', onError);
        if (error.code === 'EADDRINUSE' && !retried) {
          retried = true;
          unlink(socketPath)
            .catch(() => undefined)
            .then(() => listen());
          return;
        }
        reject(error);
      };
      server.once('error', onError);
      server.listen(socketPath, () => {
        server.off('error', onError);
        resolve();
      });
    };
    listen();
  });
  try {
    await chmod(socketPath, 0o600);
  } catch (error) {
    server.close();
    await unlink(socketPath).catch(() => undefined);
    throw error;
  }
  return () => {
    server.close();
    try {
      unlinkSync(socketPath);
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
    }
  };
}
