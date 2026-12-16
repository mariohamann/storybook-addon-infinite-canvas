import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { Server as HttpServer } from 'node:http';
import { basename, dirname, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { startAgentServer } from './agent-server.ts';
import {
  CANVAS_ASSET_URL_PREFIX,
  readAssetFileSync,
  resolveBoardLayout,
  resolveMaxAssetBytes,
  sanitizeAssetFileName,
  writeAssetFileSync,
} from './board-storage.ts';
import {
  DocSyncServer,
  readSpecMarkdownFile,
  sanitizeSpecFileName,
  syncSpecShapesFromDisk,
  writeSpecMarkdownFile,
} from './doc-sync.ts';
import { isEmbeddableStory } from './story-catalog.ts';
import { openCanvasRoom } from './sync-room.ts';
import { roomToStoreSnapshot } from './sync-snapshot.ts';
import {
  attachCanvasSocket,
  parseAllowedOrigins,
  resolveEnvAllowedOrigins,
} from './sync-socket.ts';

export interface CanvasCollaborationOptions {
  /** Path to the JSON board file owned by the collaboration room. Overridden by `CANVAS_BOARD_PATH`. */
  boardPath?: string;
  /** Directory where Markdown spec files are stored in the repo. Defaults to `<boardDir>/specs`. Overridden by `CANVAS_SPECS_DIR`. */
  specsDir?: string;
  /** Additional story IDs to exclude from catalog seeding and agent listing. */
  excludeStoryIds?: string[];
  /**
   * Extra WebSocket origins allowed to connect (e.g. `https://*.sharedwithexpose.com`,
   * `https://*.ngrok-free.app`). Merged with `CANVAS_ALLOWED_ORIGIN` / `CANVAS_ALLOWED_ORIGINS`.
   */
  allowedOrigins?: string[];
  /**
   * Maximum file size in bytes for uploaded/pasted board assets.
   * Defaults to `10 * 1024 * 1024` (10 MB). Overridden by `CANVAS_MAX_ASSET_BYTES`.
   */
  maxAssetBytes?: number;
}

export function canvasCollaboration(options?: string | CanvasCollaborationOptions): Plugin {
  const configuredPath =
    typeof options === 'string'
      ? options
      : (process.env.CANVAS_BOARD_PATH ?? options?.boardPath ?? 'boards/infinite-canvas');
  const boardPath = resolve(process.cwd(), configuredPath);
  const boardId = createHash('sha256').update(boardPath).digest('hex');
  const configuredSpecsDir =
    typeof options === 'object'
      ? (process.env.CANVAS_SPECS_DIR ?? options?.specsDir)
      : process.env.CANVAS_SPECS_DIR;
  const layout = resolveBoardLayout(
    boardPath,
    configuredSpecsDir ? resolve(process.cwd(), configuredSpecsDir) : undefined,
  );
  const specsDir = layout.specsDir;
  const assetsDir = layout.assetsDir;
  const maxAssetBytes = resolveMaxAssetBytes(
    typeof options === 'object' ? options?.maxAssetBytes : undefined,
  );
  const excludeStoryIds =
    typeof options === 'object' && options?.excludeStoryIds?.length
      ? new Set(options.excludeStoryIds)
      : undefined;
  const configuredAllowedOrigins = parseAllowedOrigins([
    ...(typeof options === 'object' ? (options?.allowedOrigins ?? []) : []),
    ...resolveEnvAllowedOrigins(),
  ]);

  return {
    name: 'infinite-canvas-collaboration',
    apply: 'serve',
    configureServer(server) {
      const viteAllowedHosts = Array.isArray(server.config.server.allowedHosts)
        ? server.config.server.allowedHosts
        : [];
      const effectiveAllowedOrigins = [
        ...new Set([...configuredAllowedOrigins, ...parseAllowedOrigins(viteAllowedHosts)]),
      ];
      const hmr = server.config.server.hmr;
      const httpServer = server.httpServer ?? (typeof hmr === 'object' ? hmr.server : undefined);
      let startupError: string | undefined;
      let detach: (() => void) | undefined;
      let detachAgent: (() => void) | undefined;
      const docSync = new DocSyncServer();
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
            if (syncSpecShapesFromDisk(active.storage, specsDir) > 0) {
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
              specsDir,
            );
            const warnedOrigins = new Set<string>();
            detach = attachCanvasSocket(
              httpServer,
              active,
              effectiveAllowedOrigins,
              docSync,
              (origin) => {
                if (warnedOrigins.has(origin)) return;
                warnedOrigins.add(origin);
                server.config.logger.warn(
                  `[infinite-canvas] Blocked live sync from origin "${origin}". To allow this tunnel or portal, set CANVAS_ALLOWED_ORIGIN="${origin}" or add it to allowedOrigins in .storybook/main.ts.`,
                );
              },
            );
          } catch (error) {
            detachAgent?.();
            await active.close();
            throw error;
          }
          const resolvedSpecsDir = resolve(specsDir);
          const onSpecFileChange = (changedPath: string) => {
            if (resolve(dirname(changedPath)) !== resolvedSpecsDir) return;
            const safeFile = sanitizeSpecFileName(basename(changedPath));
            if (!safeFile) return;
            try {
              syncSpecShapesFromDisk(active.storage, specsDir, safeFile);
            } catch {
              // Ignore transient read errors while a file is being replaced.
            }
          };
          server.watcher?.add(specsDir);
          server.watcher?.on('add', onSpecFileChange);
          server.watcher?.on('change', onSpecFileChange);
          const closeRoom = () => {
            try {
              server.watcher?.off('add', onSpecFileChange);
              server.watcher?.off('change', onSpecFileChange);
              detach?.();
              detach = undefined;
              docSync.close();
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
        if (path.startsWith(CANVAS_ASSET_URL_PREFIX)) {
          const rawFile = decodeURIComponent(path.slice(CANVAS_ASSET_URL_PREFIX.length));
          const safeFile = sanitizeAssetFileName(rawFile);
          if (!safeFile) {
            response.statusCode = 400;
            response.setHeader('Content-Type', 'application/json; charset=utf-8');
            response.end(JSON.stringify({ error: 'Invalid asset file name.' }));
            return;
          }
          if (request.method === 'GET') {
            try {
              const asset = readAssetFileSync(assetsDir, safeFile);
              if (!asset) {
                response.statusCode = 404;
                response.setHeader('Content-Type', 'application/json; charset=utf-8');
                response.end(JSON.stringify({ error: 'Asset not found.' }));
                return;
              }
              response.statusCode = 200;
              response.setHeader('Content-Type', asset.mimeType);
              response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
              response.end(asset.buffer);
            } catch (error) {
              response.statusCode = 500;
              response.setHeader('Content-Type', 'application/json; charset=utf-8');
              response.end(
                JSON.stringify({
                  error: error instanceof Error ? error.message : 'Could not read asset.',
                }),
              );
            }
            return;
          }
          if (request.method === 'PUT') {
            const chunks: Buffer[] = [];
            let bytes = 0;
            request.on('data', (chunk: Buffer) => {
              bytes += chunk.length;
              if (bytes <= maxAssetBytes) chunks.push(chunk);
            });
            request.on('end', () => {
              response.setHeader('Content-Type', 'application/json; charset=utf-8');
              if (bytes > maxAssetBytes) {
                const limitLabel =
                  maxAssetBytes >= 1024 * 1024
                    ? `${(maxAssetBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')}MB`
                    : `${maxAssetBytes} bytes`;
                response.statusCode = 413;
                response.end(JSON.stringify({ error: `Asset exceeds ${limitLabel} limit.` }));
                return;
              }
              try {
                const src = writeAssetFileSync(assetsDir, safeFile, Buffer.concat(chunks));
                response.statusCode = 200;
                response.end(JSON.stringify({ ok: true, file: safeFile, src }));
              } catch (error) {
                response.statusCode = 400;
                response.end(
                  JSON.stringify({
                    error: error instanceof Error ? error.message : 'Could not save asset.',
                  }),
                );
              }
            });
            return;
          }
          response.statusCode = 405;
          response.setHeader('Allow', 'GET, PUT');
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          response.end(JSON.stringify({ error: 'Use GET or PUT for Canvas assets.' }));
          return;
        }
        if (path.startsWith('/__canvas/specs/')) {
          const rawFile = decodeURIComponent(path.slice('/__canvas/specs/'.length));
          const safeFile = sanitizeSpecFileName(rawFile);
          response.setHeader('Cache-Control', 'no-store');
          response.setHeader('Content-Type', 'application/json; charset=utf-8');
          if (!safeFile) {
            response.statusCode = 400;
            response.end(JSON.stringify({ error: 'Invalid spec file name.' }));
            return;
          }
          if (request.method === 'GET') {
            try {
              const markdown = readSpecMarkdownFile(specsDir, safeFile);
              if (markdown === null) {
                response.statusCode = 404;
                response.end(JSON.stringify({ error: 'Spec file not found.' }));
                return;
              }
              response.end(JSON.stringify({ file: safeFile, markdown }));
            } catch (error) {
              response.statusCode = 500;
              response.end(
                JSON.stringify({
                  error: error instanceof Error ? error.message : 'Could not read spec file.',
                }),
              );
            }
            return;
          }
          if (request.method === 'PUT') {
            const chunks: Buffer[] = [];
            let bytes = 0;
            const maxBytes = 2 * 1024 * 1024;
            request.on('data', (chunk: Buffer) => {
              bytes += chunk.length;
              if (bytes <= maxBytes) chunks.push(chunk);
            });
            request.on('end', () => {
              if (bytes > maxBytes) {
                response.statusCode = 413;
                response.end(JSON.stringify({ error: 'Spec file exceeds 2MB limit.' }));
                return;
              }
              try {
                const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
                  markdown?: unknown;
                };
                if (typeof body.markdown !== 'string') {
                  response.statusCode = 400;
                  response.end(JSON.stringify({ error: 'Expected string markdown payload.' }));
                  return;
                }
                writeSpecMarkdownFile(specsDir, safeFile, body.markdown);
                void roomPromise.then((active) => {
                  if (active) syncSpecShapesFromDisk(active.storage, specsDir, safeFile);
                });
                response.end(JSON.stringify({ ok: true, file: safeFile }));
              } catch (error) {
                response.statusCode = 400;
                response.end(
                  JSON.stringify({
                    error: error instanceof Error ? error.message : 'Could not save spec file.',
                  }),
                );
              }
            });
            return;
          }
          response.statusCode = 405;
          response.setHeader('Allow', 'GET, PUT');
          response.end(JSON.stringify({ error: 'Use GET or PUT for Canvas specs.' }));
          return;
        }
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
            response.end(JSON.stringify({ ...active.getSaveState(), boardId }));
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
