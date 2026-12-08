import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { Plugin, ViteDevServer } from 'vite';
import { core, managerEntries, stories, viteFinal } from '../src/preset.ts';

test('preset registers collaboration and static-build plugins once, dedupes peers, and registers default story', async () => {
  const first = await viteFinal({ plugins: [] });
  assert.equal(first.plugins?.length, 2);
  assert.ok(first.resolve?.dedupe?.includes('react'));
  assert.ok(first.resolve?.dedupe?.includes('tldraw'));

  const second = await viteFinal(first);
  assert.equal(second.plugins?.length, 2);

  const defaultStories = stories(['../src/**/*.stories.tsx']);
  assert.equal(defaultStories.length, 2);
  assert.match(String(defaultStories[1]), /default-canvas\.stories\.js$/);

  const customOnly = stories(['../src/**/*.stories.tsx'], { defaultStory: false });
  assert.equal(customOnly.length, 1);

  const managers = managerEntries(['./existing-manager.js']);
  assert.equal(managers.length, 2);
  assert.match(managers[1], /manager\.js$/);

  const tunnelOrigins = [
    'https://*.sharedwithexpose.com',
    'https://*.ngrok-free.dev',
    'https://*.ngrok-free.app',
  ];
  const withTunnels = await viteFinal({}, { allowedOrigins: tunnelOrigins });
  assert.deepEqual(withTunnels.server?.allowedHosts, [
    '.sharedwithexpose.com',
    '.ngrok-free.dev',
    '.ngrok-free.app',
  ]);
  const coreWithTunnels = core({ disableTelemetry: true }, { allowedOrigins: tunnelOrigins });
  assert.deepEqual(coreWithTunnels, {
    disableTelemetry: true,
    allowedHosts: ['.sharedwithexpose.com', '.ngrok-free.dev', '.ngrok-free.app'],
  });
});

test('boardPath and CANVAS_BOARD_PATH select the room board', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'infinite-canvas-preset-'));
  const originalPath = process.env.CANVAS_BOARD_PATH;
  try {
    for (const useEnvironment of [false, true]) {
      const optionPath = join(directory, 'option-board');
      const environmentPath = join(directory, 'environment.json');
      if (useEnvironment) process.env.CANVAS_BOARD_PATH = environmentPath;
      else delete process.env.CANVAS_BOARD_PATH;

      const config = await viteFinal({}, { boardPath: optionPath });
      const plugin = config.plugins?.[0] as Plugin;
      let middleware: (
        request: IncomingMessage,
        response: ServerResponse,
        next: () => void,
      ) => void = () => {};
      const server = createServer((request, response) => {
        if (request.url === '/index.json') {
          response.end(
            JSON.stringify({
              entries: { 'example--default': { type: 'story', title: 'Example' } },
            }),
          );
        } else {
          middleware(request, response, () => response.end());
        }
      });
      assert.equal(typeof plugin.configureServer, 'function');
      plugin.configureServer({
        httpServer: server,
        config: { server: {}, logger: { error: () => {} } },
        middlewares: {
          use: (handler: typeof middleware) => {
            middleware = handler;
          },
        },
      } as unknown as ViteDevServer);
      try {
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        const response = await fetch(`http://127.0.0.1:${address.port}/__canvas/status`);
        assert.equal(response.status, 200);
        const manifestFile = useEnvironment ? environmentPath : join(optionPath, 'board.json');
        assert.equal(JSON.parse(await readFile(manifestFile, 'utf8')).formatVersion, 2);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }
  } finally {
    if (originalPath === undefined) delete process.env.CANVAS_BOARD_PATH;
    else process.env.CANVAS_BOARD_PATH = originalPath;
    await rm(directory, { recursive: true, force: true });
  }
});
