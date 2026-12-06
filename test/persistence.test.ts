import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { ViteDevServer } from 'vite';
import { canvasPersistence } from '../src/persistence.ts';

async function startPersistenceServer(boardPath: string) {
  const middlewares: ((
    req: import('node:http').IncomingMessage,
    res: import('node:http').ServerResponse,
    next: () => void,
  ) => void)[] = [];
  const plugin = canvasPersistence(boardPath);
  const configure = plugin.configureServer as (server: ViteDevServer) => void;
  configure({
    middlewares: {
      use: (fn: (req: never, res: never, next: () => void) => void) => {
        middlewares.push(fn as never);
      },
    },
  } as unknown as ViteDevServer);

  const server = createServer((req, res) => {
    let idx = 0;
    const next = () => {
      const fn = middlewares[idx++];
      if (fn) fn(req, res, next);
      else {
        res.statusCode = 404;
        res.end('not found');
      }
    };
    next();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return {
    baseUrl,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

test('canvasPersistence handles GET/PUT/400/405 and atomic writes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'canvas-persist-'));
  const boardPath = join(dir, 'nested', 'board.json');
  const { baseUrl, close } = await startPersistenceServer(boardPath);
  try {
    // Non-canvas path passes through
    assert.equal((await fetch(`${baseUrl}/other`)).status, 404);

    // Missing board returns null document
    const initial = await fetch(`${baseUrl}/__canvas/board`);
    assert.equal(initial.status, 200);
    assert.deepEqual(await initial.json(), { formatVersion: 1, document: null });

    // Unsupported method returns 405
    const del = await fetch(`${baseUrl}/__canvas/board`, { method: 'DELETE' });
    assert.equal(del.status, 405);

    // Invalid JSON returns 400
    const badJson = await fetch(`${baseUrl}/__canvas/board`, { method: 'PUT', body: '{bad' });
    assert.equal(badJson.status, 400);

    // Invalid board structure returns 400
    const badShape = await fetch(`${baseUrl}/__canvas/board`, {
      method: 'PUT',
      body: JSON.stringify({ formatVersion: 2 }),
    });
    assert.equal(badShape.status, 400);

    // Valid board saves atomically (204) and can be read back
    const payload = { formatVersion: 1, document: { store: {}, schema: {} } };
    const put = await fetch(`${baseUrl}/__canvas/board`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    assert.equal(put.status, 204);

    const saved = await fetch(`${baseUrl}/__canvas/board`);
    assert.equal(saved.status, 200);
    assert.deepEqual(await saved.json(), payload);
    assert.deepEqual(JSON.parse(await readFile(boardPath, 'utf8')), payload);
  } finally {
    await close();
    await rm(dir, { recursive: true, force: true });
  }
});
