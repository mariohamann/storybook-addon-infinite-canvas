import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

const maxSnapshotBytes = 10 * 1024 * 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBoardFile(
  value: unknown,
): value is { formatVersion: 1; document: Record<string, unknown> } {
  if (!isRecord(value) || value.formatVersion !== 1 || !isRecord(value.document)) return false;
  return isRecord(value.document.store) && isRecord(value.document.schema);
}

export function canvasPersistence(
  boardPath = resolve(
    process.cwd(),
    process.env.CANVAS_BOARD_PATH ?? 'boards/infinite-canvas.json',
  ),
): Plugin {
  return {
    name: 'infinite-canvas-persistence',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = new URL(request.url ?? '/', 'http://localhost').pathname;
        if (path !== '/__canvas/board') return next();
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('Content-Type', 'application/json; charset=utf-8');

        if (request.method === 'GET') {
          void readFile(boardPath, 'utf8').then(
            (board) => {
              response.statusCode = 200;
              response.end(board);
            },
            (error: NodeJS.ErrnoException) => {
              if (error.code !== 'ENOENT') {
                response.statusCode = 500;
                response.end(JSON.stringify({ error: 'Could not read the canvas board.' }));
                return;
              }
              response.statusCode = 200;
              response.end(JSON.stringify({ formatVersion: 1, document: null }));
            },
          );
          return;
        }

        if (request.method !== 'PUT') {
          response.statusCode = 405;
          response.setHeader('Allow', 'GET, PUT');
          response.end(JSON.stringify({ error: 'Use GET or PUT for the canvas board.' }));
          return;
        }

        const chunks: Buffer[] = [];
        let bodyBytes = 0;
        request.on('data', (chunk: Buffer) => {
          bodyBytes += chunk.length;
          if (bodyBytes > maxSnapshotBytes) {
            response.statusCode = 413;
            response.end(JSON.stringify({ error: 'The canvas snapshot exceeds 10 MB.' }));
            request.destroy();
            return;
          }
          chunks.push(chunk);
        });
        request.on('end', () => {
          if (response.writableEnded) return;
          let board: unknown;
          try {
            board = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          } catch {
            response.statusCode = 400;
            response.end(JSON.stringify({ error: 'The canvas snapshot must be valid JSON.' }));
            return;
          }
          if (!isBoardFile(board)) {
            response.statusCode = 400;
            response.end(JSON.stringify({ error: 'The canvas snapshot format is invalid.' }));
            return;
          }

          void mkdir(resolve(boardPath, '..'), { recursive: true })
            .then(async () => {
              const temporaryPath = `${boardPath}.${randomUUID()}.tmp`;
              await writeFile(temporaryPath, `${JSON.stringify(board, null, 2)}\n`, {
                encoding: 'utf8',
                flag: 'wx',
              });
              await rename(temporaryPath, boardPath);
            })
            .then(() => {
              response.statusCode = 204;
              response.end();
            })
            .catch(() => {
              response.statusCode = 500;
              response.end(JSON.stringify({ error: 'Could not save the canvas board.' }));
            });
        });
      });
    },
  };
}
