import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { ViteDevServer } from 'vite';
import { canvasCollaboration } from '../src/sync-plugin.ts';
import { agentSocketPath } from '../src/agent-server.ts';
import { boardLockPath } from '../src/board-storage.ts';

test('only one Storybook server owns a board and snapshots are read-only', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'canvas-plugin-'));
  const boardPath = join(directory, 'board.json');
  const servers: ReturnType<typeof createServer>[] = [];
  const watcher = Object.assign(new EventEmitter(), { add: () => {} });

  async function start() {
    let middleware: (
      request: IncomingMessage,
      response: ServerResponse,
      next: () => void,
    ) => void = () => {};
    const http = createServer((request, response) => {
      if (request.url === '/index.json') {
        response.end(
          JSON.stringify({
            entries: {
              'pages-example--default': { type: 'story', title: 'Pages/Example', name: 'Default' },
            },
          }),
        );
        return;
      }
      middleware(request, response, () => response.end('other'));
    });
    servers.push(http);
    const plugin = canvasCollaboration(boardPath);
    assert.equal(typeof plugin.configureServer, 'function');
    plugin.configureServer({
      httpServer: null,
      config: { server: { hmr: { server: http } }, logger: { error: () => {} } },
      watcher,
      middlewares: {
        use: (handler: typeof middleware) => {
          middleware = handler;
        },
      },
    } as unknown as ViteDevServer);
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
    const address = http.address();
    assert.ok(address && typeof address !== 'string');
    return `http://127.0.0.1:${address.port}`;
  }

  try {
    const owner = await start();
    const status = await fetch(`${owner}/__canvas/status`);
    assert.equal(status.status, 200);
    const statusBody = await status.json();
    assert.equal(statusBody.state, 'saved');
    assert.match(statusBody.boardId, /^[a-f0-9]{64}$/);

    // Exercise /__canvas/specs/:file endpoints (400 invalid, 404 missing, PUT + GET, 405 method)
    assert.equal((await fetch(`${owner}/__canvas/specs/..%2Fescape.md`)).status, 400);
    assert.equal((await fetch(`${owner}/__canvas/specs/missing.md`)).status, 404);
    assert.equal(
      (
        await fetch(`${owner}/__canvas/specs/checkout-prd.md`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ markdown: '# Checkout\n\n- [x] Verified' }),
        })
      ).status,
      200,
    );
    const specGet = await fetch(`${owner}/__canvas/specs/checkout-prd.md`);
    assert.equal(specGet.status, 200);
    assert.deepEqual(await specGet.json(), {
      file: 'checkout-prd.md',
      markdown: '# Checkout\n\n- [x] Verified',
    });
    assert.equal(
      (await fetch(`${owner}/__canvas/specs/checkout-prd.md`, { method: 'DELETE' })).status,
      405,
    );
    assert.equal(
      (
        await fetch(`${owner}/__canvas/specs/checkout-prd.md`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ markdown: 123 }),
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await fetch(`${owner}/__canvas/specs/checkout-prd.md`, {
          method: 'PUT',
          body: '{invalid-json',
        })
      ).status,
      400,
    );
    assert.equal((await fetch(`${owner}/__canvas/status`, { method: 'POST' })).status, 405);
    const lockOwner = await readFile(boardLockPath(boardPath), 'utf8');
    const agent = createConnection(agentSocketPath(boardPath, lockOwner));
    const response = await new Promise<string>((resolve, reject) => {
      let data = '';
      agent.setEncoding('utf8');
      agent.on('connect', () => agent.write(`${JSON.stringify({ operation: 'comments.list' })}\n`));
      agent.on('data', (chunk) => {
        data += chunk;
      });
      agent.on('end', () => resolve(data));
      agent.on('error', reject);
    });
    assert.deepEqual(JSON.parse(response), { ok: true, result: [] });

    // Agent socket rejects invalid JSON and oversized payloads gracefully
    const badAgentResponse = await new Promise<string>((resolve, reject) => {
      const sock = createConnection(agentSocketPath(boardPath, lockOwner));
      let data = '';
      sock.setEncoding('utf8');
      sock.on('connect', () => sock.write('{invalid-json\n'));
      sock.on('data', (chunk) => {
        data += chunk;
      });
      sock.on('end', () => resolve(data));
      sock.on('error', reject);
    });
    assert.equal(JSON.parse(badAgentResponse).ok, false);

    const largeAgentResponse = await new Promise<string>((resolve, reject) => {
      const sock = createConnection(agentSocketPath(boardPath, lockOwner));
      let data = '';
      sock.setEncoding('utf8');
      sock.on('connect', () => sock.write(`${'x'.repeat(270 * 1024)}\n`));
      sock.on('data', (chunk) => {
        data += chunk;
      });
      sock.on('end', () => resolve(data));
      sock.on('error', reject);
    });
    assert.equal(JSON.parse(largeAgentResponse).ok, false);
    assert.match(JSON.parse(largeAgentResponse).error, /too large/i);
    const board = await fetch(`${owner}/__canvas/board`).then((result) => result.json());
    const frame = Object.values(board.document.store).find(
      (record: unknown) =>
        typeof record === 'object' &&
        record !== null &&
        'type' in record &&
        record.type === 'embed',
    ) as { id: string; parentId: string };
    assert.ok(frame);
    const run = promisify(execFile);
    const cli = fileURLToPath(new URL('../src/canvas-cli.ts', import.meta.url));
    const env = { ...process.env, CANVAS_BOARD_PATH: boardPath };
    const helpOut = await run(process.execPath, [cli, 'help'], { env });
    assert.match(helpOut.stdout, /Usage: infinite-canvas/);
    await assert.rejects(run(process.execPath, [cli, 'unknown-cmd'], { env }));
    await run(process.execPath, [cli, 'pages'], { env });
    await run(process.execPath, [cli, 'frames'], { env });
    await run(
      process.execPath,
      [cli, 'comment', frame.parentId, frame.id, '0.5', '0.5', 'Review the input'],
      { env },
    );
    const output = await run(process.execPath, [cli, 'comments'], { env });
    const contexts = JSON.parse(output.stdout);
    assert.equal(contexts.length, 1);
    assert.equal(contexts[0].match.story.id, 'pages-example--default');
    const client = new Client({ name: 'canvas-test', version: '1.0.0' });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../src/canvas-mcp.ts', import.meta.url))],
      env: { CANVAS_BOARD_PATH: boardPath, TMPDIR: join(directory, 'other-temp') },
    });
    try {
      await client.connect(transport);
      const { tools } = await client.listTools();
      assert.deepEqual(tools.map((tool) => tool.name).sort(), [
        'canvas_annotate',
        'canvas_comment',
        'canvas_delete_shape',
        'canvas_frame',
        'canvas_link',
        'canvas_list',
        'canvas_page',
        'canvas_update_shape',
        'canvas_validate',
      ]);
      const result = await client.callTool({
        name: 'canvas_list',
        arguments: { view: 'comments' },
      });
      assert.deepEqual(result.content, [{ type: 'text', text: JSON.stringify(contexts) }]);
      const pageView = await client.callTool({
        name: 'canvas_list',
        arguments: { view: 'page', pageId: frame.parentId },
      });
      assert.notEqual(pageView.isError, true);
      const reply = await client.callTool({
        name: 'canvas_comment',
        arguments: {
          command: { operation: 'comment.reply', threadId: contexts[0].id, text: 'Follow-up' },
        },
      });
      assert.notEqual(reply.isError, true);
      const annotated = await client.callTool({
        name: 'canvas_annotate',
        arguments: { kind: 'note', pageId: frame.parentId, x: 50, y: 50, text: 'MCP note' },
      });
      assert.notEqual(annotated.isError, true);
      const annotatedNote = JSON.parse((annotated.content as Array<{ text: string }>)[0].text) as {
        shapeId: string;
      };
      const specCreated = await client.callTool({
        name: 'canvas_annotate',
        arguments: {
          kind: 'spec',
          pageId: frame.parentId,
          x: 200,
          y: 50,
          title: 'Concept Spec',
          file: 'concept-spec.md',
          markdown: '## V1\n\nInitial concept.',
        },
      });
      assert.notEqual(specCreated.isError, true);
      const createdSpec = JSON.parse((specCreated.content as Array<{ text: string }>)[0].text) as {
        shapeId: string;
        file: string;
      };
      const specDiskV1 = await (await fetch(`${owner}/__canvas/specs/concept-spec.md`)).json();
      assert.equal(specDiskV1.markdown, '## V1\n\nInitial concept.');
      const specUpdated = await client.callTool({
        name: 'canvas_update_shape',
        arguments: {
          shapeId: createdSpec.shapeId,
          title: 'Concept Spec v2',
          markdown: '## V2\n\nUpdated in place.',
        },
      });
      assert.notEqual(specUpdated.isError, true);
      const specDiskV2 = await (await fetch(`${owner}/__canvas/specs/concept-spec.md`)).json();
      assert.equal(specDiskV2.markdown, '## V2\n\nUpdated in place.');

      // Updating the spec file via PUT immediately syncs the live spec card preview in the room
      const putSpec = await fetch(`${owner}/__canvas/specs/concept-spec.md`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markdown: '## V3\n\nSynced live to preview.' }),
      });
      assert.equal(putSpec.status, 200);
      const liveBoardAfterPut = await fetch(`${owner}/__canvas/board`).then((r) => r.json());
      const syncedSpec = liveBoardAfterPut.document.store[createdSpec.shapeId];
      assert.equal(syncedSpec.props.markdown, '## V3\n\nSynced live to preview.');

      // Direct disk edits to specs/<file>.md also sync live via the file watcher
      const specFilePath = join(directory, 'specs', 'concept-spec.md');
      await writeFile(specFilePath, '## V4\n\nEdited on disk.', 'utf8');
      watcher.emit('change', specFilePath);
      const liveBoardAfterWatch = await fetch(`${owner}/__canvas/board`).then((r) => r.json());
      assert.equal(
        liveBoardAfterWatch.document.store[createdSpec.shapeId].props.markdown,
        '## V4\n\nEdited on disk.',
      );

      const deletedNote = await client.callTool({
        name: 'canvas_delete_shape',
        arguments: { shapeId: annotatedNote.shapeId },
      });
      assert.notEqual(deletedNote.isError, true);
      const linked = await client.callTool({
        name: 'canvas_link',
        arguments: { pageId: frame.parentId, shapeIds: [frame.id] },
      });
      assert.notEqual(linked.isError, true);
      const validated = await client.callTool({
        name: 'canvas_validate',
        arguments: { boardPath },
      });
      assert.notEqual(validated.isError, true);
      const { resources } = await client.listResources();
      assert.ok(resources.some((r) => r.uri === 'canvas://reference'));
      const refDoc = await client.readResource({ uri: 'canvas://reference' });
      const firstContent = refDoc.contents[0];
      assert.ok(
        firstContent &&
          'text' in firstContent &&
          firstContent.text.includes('tldraw.dev/llms-docs.txt'),
      );
    } finally {
      await transport.close();
    }
    const validatedCli = JSON.parse(
      (await run(process.execPath, [cli, 'validate', boardPath], { env })).stdout,
    );
    assert.equal(validatedCli.ok, true);
    const pages = await run(process.execPath, [cli, 'pages'], { env });
    assert.ok(JSON.parse(pages.stdout).some((page: { id: string }) => page.id === frame.parentId));
    const createdPage = JSON.parse(
      (await run(process.execPath, [cli, 'page', 'create', 'CLI Page'], { env })).stdout,
    );
    await run(process.execPath, [cli, 'page', 'rename', createdPage.pageId, 'CLI Renamed'], {
      env,
    });
    const inspectedPage = JSON.parse(
      (await run(process.execPath, [cli, 'page', 'get', createdPage.pageId], { env })).stdout,
    );
    assert.equal(inspectedPage.page.name, 'CLI Renamed');
    const cliNote = JSON.parse(
      (
        await run(process.execPath, [cli, 'note', createdPage.pageId, '10', '20', 'CLI Note'], {
          env,
        })
      ).stdout,
    ) as { shapeId: string };
    await run(
      process.execPath,
      [
        cli,
        'update-shape',
        cliNote.shapeId,
        JSON.stringify({ text: 'CLI Note Updated', color: 'blue' }),
      ],
      { env },
    );
    await run(process.execPath, [cli, 'delete-shape', cliNote.shapeId], { env });
    const builtLink = JSON.parse(
      (await run(process.execPath, [cli, 'link', createdPage.pageId], { env })).stdout,
    );
    assert.match(builtLink.url, /canvasPage=/);
    await run(process.execPath, [cli, 'resolve', contexts[0].id], { env });
    const updated = JSON.parse((await run(process.execPath, [cli, 'comments'], { env })).stdout);
    assert.equal(updated[0].comments.length, 2);
    assert.ok(updated[0].resolved);
    await run(process.execPath, [cli, 'reopen', contexts[0].id], { env });
    await run(
      process.execPath,
      [cli, 'insert', createdPage.pageId, 'pages-example--default', '1200', '0'],
      { env },
    );
    const frames = JSON.parse((await run(process.execPath, [cli, 'frames'], { env })).stdout);
    assert.equal(frames.length, 2);
    await run(process.execPath, [cli, 'resize', frames[1].id, '1400', '100', '390', '844'], {
      env,
    });
    const resized = JSON.parse((await run(process.execPath, [cli, 'frames'], { env })).stdout);
    assert.equal(resized.find((item: { id: string }) => item.id === frames[1].id).width, 390);
    await run(process.execPath, [cli, 'delete-thread', contexts[0].id], { env });
    await run(process.execPath, [cli, 'page', 'delete', createdPage.pageId], { env });

    // Local asset upload & serving via /__canvas/assets/:file
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );
    const putAsset = await fetch(`${owner}/__canvas/assets/img-deadbeef.png`, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: tinyPng,
    });
    assert.equal(putAsset.status, 200);
    const putJson = (await putAsset.json()) as { ok: boolean; src: string };
    assert.equal(putJson.ok, true);
    assert.equal(putJson.src, '/__canvas/assets/img-deadbeef.png');
    const getAsset = await fetch(`${owner}/__canvas/assets/img-deadbeef.png`);
    assert.equal(getAsset.status, 200);
    assert.equal(getAsset.headers.get('content-type'), 'image/png');
    assert.equal((await fetch(`${owner}/__canvas/assets/missing.png`)).status, 404);
    assert.equal((await fetch(`${owner}/__canvas/assets/bad.exe`)).status, 400);
    assert.equal(
      (await fetch(`${owner}/__canvas/assets/img-deadbeef.png`, { method: 'DELETE' })).status,
      405,
    );

    assert.equal((await fetch(`${owner}/__canvas/board`, { method: 'PUT' })).status, 405);
    const second = await start();
    const denied = await fetch(`${second}/__canvas/status`);
    assert.equal(denied.status, 503);
    assert.match((await denied.json()).error, /Another Storybook server/);
  } finally {
    await Promise.all(
      servers.map((server) => new Promise<void>((resolve) => server.close(() => resolve()))),
    );
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
    await rm(directory, { recursive: true, force: true });
  }
});
