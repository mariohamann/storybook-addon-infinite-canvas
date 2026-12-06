import { once } from 'node:events';
import { Server as HttpServer } from 'node:http';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { startAgentServer } from './agent-server.ts';
import { isEmbeddableStory } from './story-catalog.ts';
import { openCanvasRoom } from './sync-room.ts';
import { roomToStoreSnapshot } from './sync-snapshot.ts';
import { attachCanvasSocket } from './sync-socket.ts';

export interface CanvasCollaborationOptions {
  /** Path to the JSON board file owned by the collaboration room. Overridden by `CANVAS_BOARD_PATH`. */
  boardPath?: string;
  /** Additional story IDs to exclude from catalog seeding and agent listing. */
  excludeStoryIds?: string[];
}

export function canvasCollaboration(options?: string | CanvasCollaborationOptions): Plugin {
  const configuredPath =
    typeof options === 'string'
      ? options
      : (process.env.CANVAS_BOARD_PATH ?? options?.boardPath ?? 'boards/stories-canvas.json');
  const boardPath = resolve(process.cwd(), configuredPath);
  const excludeStoryIds =
    typeof options === 'object' && options?.excludeStoryIds?.length
      ? new Set(options.excludeStoryIds)
      : undefined;

  return {
    name: 'stories-canvas-collaboration',
    apply: 'serve',
    configureServer(server) {
      const hmr = server.config.server.hmr;
      const httpServer = server.httpServer ?? (typeof hmr === 'object' ? hmr.server : undefined);
      let startupError: string | undefined;
      let detach: (() => void) | undefined;
      let detachAgent: (() => void) | undefined;
      const roomPromise = openCanvasRoom(boardPath)
        .then(async (active) => {
          if (!(httpServer instanceof HttpServer)) {
            await active.close();
            throw new Error('Storybook has no supported HTTP server for Canvas collaboration.');
          }
          try {
            if (!httpServer.listening) await once(httpServer, 'listening');
            if (active.needsSeed()) {
              const address = httpServer.address();
              if (!address || typeof address === 'string')
                throw new Error('Storybook has no local port.');
              const response = await fetch(`http://127.0.0.1:${address.port}/index.json`);
              if (!response.ok) throw new Error('Could not load the Storybook catalog.');
              const index = (await response.json()) as {
                entries: Record<string, { type: string; title: string; tags?: string[] }>;
              };
              const stories = Object.entries(index.entries)
                .filter((entry) => isEmbeddableStory(entry, excludeStoryIds))
                .map(([id, entry]) => ({ id, title: entry.title }));
              active.seed(stories);
              await active.flush();
            }
          } catch (error) {
            await active.close();
            throw error;
          }
          const address = httpServer.address();
          if (!address || typeof address === 'string') {
            await active.close();
            throw new Error('Storybook has no local port.');
          }
          try {
            detachAgent = await startAgentServer(
              active,
              boardPath,
              `http://127.0.0.1:${address.port}/index.json`,
              excludeStoryIds,
            );
            detach = attachCanvasSocket(httpServer, active, process.env.CANVAS_ALLOWED_ORIGIN);
          } catch (error) {
            detachAgent?.();
            await active.close();
            throw error;
          }
          const closeRoom = () => {
            try {
              detach?.();
              detach = undefined;
              detachAgent?.();
              detachAgent = undefined;
              active.closeSync();
            } catch (error) {
              server.config.logger.error(
                `Canvas shutdown: ${error instanceof Error ? error.message : 'save failed'}`,
              );
            }
          };
          process.prependOnceListener('SIGINT', closeRoom);
          process.prependOnceListener('SIGTERM', closeRoom);
          process.once('exit', closeRoom);
          httpServer.once('close', () => {
            process.off('SIGINT', closeRoom);
            process.off('SIGTERM', closeRoom);
            process.off('exit', closeRoom);
            closeRoom();
          });
          return active;
        })
        .catch((error: unknown) => {
          startupError =
            error instanceof Error && 'code' in error && error.code === 'EEXIST'
              ? 'Another Storybook server owns this Canvas board.'
              : error instanceof Error
                ? error.message
                : 'Could not open the Canvas board.';
          return null;
        });

      server.middlewares.use((request, response, next) => {
        const path = new URL(request.url ?? '/', 'http://localhost').pathname;
        if (path !== '/__canvas/status' && path !== '/__canvas/board') return next();
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (request.method !== 'GET') {
          response.statusCode = 405;
          response.setHeader('Allow', 'GET');
          response.end(JSON.stringify({ error: 'Use GET for Canvas status.' }));
          return;
        }
        void roomPromise.then((active) => {
          if (!active) {
            response.statusCode = 503;
            response.end(JSON.stringify({ error: startupError }));
            return;
          }
          if (path === '/__canvas/status') {
            response.end(JSON.stringify(active.getSaveState()));
          } else {
            response.end(
              JSON.stringify({
                formatVersion: 1,
                document: roomToStoreSnapshot(active.storage.getSnapshot()),
              }),
            );
          }
        });
      });
    },
  };
}
