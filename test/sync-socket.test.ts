import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { atom } from '@tldraw/state';
import { Store } from '@tldraw/store';
import { ClientWebSocketAdapter, TLSyncClient } from '@tldraw/sync-core';
import {
  commentSchemaRecords,
  createComment,
  createCommentThread,
  createTLSchema,
  toRichText,
  type TLPageId,
  type TLRecord,
} from '@tldraw/tlschema';
import WebSocket from 'ws';
import { DocSyncServer } from '../src/doc-sync.ts';
import { openCanvasRoom } from '../src/sync-room.ts';
import {
  attachCanvasSocket,
  isAllowedOrigin,
  originPatternsToAllowedHosts,
} from '../src/sync-socket.ts';

test('two clients exchange comments through the local room', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'canvas-socket-'));
  const room = await openCanvasRoom(join(directory, 'board.json'));
  const server = createServer();
  const detach = attachCanvasSocket(server, room);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = `http://127.0.0.1:${address.port}`;
  const OriginalWebSocket = globalThis.WebSocket;
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const originalEnvironment = process.env.NODE_ENV;
  process.env.NODE_ENV = 'test';
  globalThis.window = Object.assign(new EventTarget(), { devicePixelRatio: 1 }) as Window &
    typeof globalThis;
  globalThis.document = Object.assign(new EventTarget(), { hidden: false }) as Document;
  globalThis.WebSocket = class extends WebSocket {
    constructor(url: string | URL) {
      super(url, { origin });
    }
  } as unknown as typeof globalThis.WebSocket;
  const clients: { client: TLSyncClient<TLRecord>; socket: ClientWebSocketAdapter }[] = [];

  try {
    const rejectedStatus = await new Promise<number | undefined>((resolve, reject) => {
      const untrusted = new WebSocket(`${origin}/__canvas/sync?sessionId=untrusted`, {
        origin: 'https://untrusted.example',
      });
      untrusted.on('unexpected-response', (_request, response) => {
        response.resume();
        resolve(response.statusCode);
      });
      untrusted.on('error', reject);
    });
    assert.equal(rejectedStatus, 403);
    async function connect(sessionId: string) {
      const store = new Store({
        schema: createTLSchema({ records: commentSchemaRecords }),
        props: {},
      });
      const socket = new ClientWebSocketAdapter(
        () => `${origin}/__canvas/sync?sessionId=${sessionId}`,
      );
      let resolveConnection: () => void = () => {};
      let rejectConnection: (error: unknown) => void = () => {};
      const connected = new Promise<void>((resolve, reject) => {
        resolveConnection = resolve;
        rejectConnection = reject;
      });
      const client = new TLSyncClient({
        store,
        socket,
        presence: atom('presence', null),
        onLoad: resolveConnection,
        onSyncError: rejectConnection,
      });
      clients.push({ client, socket });
      await connected;
      return store;
    }
    const first = await connect('first');
    const second = await connect('second');
    const pageId = 'page:page' as TLPageId;
    const thread = createCommentThread({
      pageId,
      anchor: { type: 'point', x: 10, y: 20 },
      createdBy: 'reviewer',
    });
    const comment = createComment({
      pageId,
      threadId: thread.id,
      authorId: 'reviewer',
      body: toRichText('Shared comment'),
    });
    const received = new Promise<void>((resolve) => {
      const unsubscribe = second.listen(
        () => {
          if (second.get(comment.id)) {
            unsubscribe();
            resolve();
          }
        },
        { source: 'remote', scope: 'document' },
      );
    });
    first.put([thread as unknown as TLRecord, comment as unknown as TLRecord]);
    await received;
    assert.deepEqual(second.get(comment.id), comment);
    const reply = createComment({
      pageId,
      threadId: thread.id,
      authorId: 'second reviewer',
      body: toRichText('Reply from the second client'),
    });
    const replyReceived = new Promise<void>((resolve) => {
      const unsubscribe = first.listen(
        () => {
          if (first.get(reply.id)) {
            unsubscribe();
            resolve();
          }
        },
        { source: 'remote', scope: 'document' },
      );
    });
    second.put([reply as unknown as TLRecord]);
    await replyReceived;
    assert.deepEqual(first.get(reply.id), reply);
    const agentComment = createComment({
      pageId,
      threadId: thread.id,
      authorId: 'local agent',
      body: toRichText('Agent reply'),
    });
    const agentReceived = new Promise<void>((resolve) => {
      const unsubscribe = second.listen(
        () => {
          if (second.get(agentComment.id)) {
            unsubscribe();
            resolve();
          }
        },
        { source: 'remote', scope: 'document' },
      );
    });
    room.storage.transaction((transaction) => {
      transaction.set(agentComment.id, agentComment as unknown as TLRecord);
    });
    await agentReceived;
    assert.deepEqual(second.get(agentComment.id), agentComment);
    await room.flush();
  } finally {
    for (const { client, socket } of clients) {
      if (socket._ws) socket._ws.onmessage = null;
      client.close();
      socket.close();
    }
    globalThis.WebSocket = OriginalWebSocket;
    globalThis.window = originalWindow;
    globalThis.document = originalDocument;
    if (originalEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnvironment;
    detach();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await room.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('attachCanvasSocket routes /__canvas/doc-sync and rejects invalid origins or docIds', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'canvas-doc-socket-'));
  const boardPath = join(directory, 'board.json');
  const room = await openCanvasRoom(boardPath);
  const docSync = new DocSyncServer();
  const server = createServer();
  const detach = attachCanvasSocket(server, room, undefined, docSync);
  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const origin = `http://127.0.0.1:${address.port}`;

    // Disallowed origin is rejected with 403
    await assert.rejects(
      new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${address.port}/__canvas/doc-sync?docId=spec-1`, {
          headers: { origin: 'http://evil.example' },
        });
        ws.once('open', () => {
          ws.close();
          resolve();
        });
        ws.once('error', reject);
      }),
    );

    // Invalid docId is rejected with 403
    await assert.rejects(
      new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${address.port}/__canvas/doc-sync?docId=../bad`, {
          headers: { origin },
        });
        ws.once('open', () => {
          ws.close();
          resolve();
        });
        ws.once('error', reject);
      }),
    );

    // Valid origin + docId connects cleanly
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(
        `ws://127.0.0.1:${address.port}/__canvas/doc-sync?docId=spec-valid-1`,
        { headers: { origin } },
      );
      ws.once('open', () => {
        ws.close();
        resolve();
      });
      ws.once('error', reject);
    });
  } finally {
    detach();
    docSync.close();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await room.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('isAllowedOrigin supports exact and wildcard tunnel origins behind reverse proxies', () => {
  const req = (origin: string, host: string) =>
    ({ headers: { origin, host } }) as unknown as import('node:http').IncomingMessage;

  const patterns =
    'https://*.sharedwithexpose.com, https://*.ngrok-free.app, .ngrok.io, https://exact.example.com';

  // Wildcard expose.dev & ngrok origins work both with forwarded host and loopback host
  assert.equal(
    isAllowedOrigin(
      req('https://otxcaehvsx.sharedwithexpose.com', 'otxcaehvsx.sharedwithexpose.com'),
      patterns,
    ),
    true,
  );
  assert.equal(
    isAllowedOrigin(req('https://otxcaehvsx.sharedwithexpose.com', '127.0.0.1:6006'), patterns),
    true,
  );
  assert.equal(
    isAllowedOrigin(req('https://abcd-1234.ngrok-free.app', '127.0.0.1:6006'), patterns),
    true,
  );
  assert.equal(isAllowedOrigin(req('https://demo.ngrok.io', '127.0.0.1:6006'), patterns), true);
  assert.equal(isAllowedOrigin(req('https://exact.example.com', '127.0.0.1:6006'), patterns), true);

  // Protocol mismatch, lookalike domain, apex domain, and overly broad wildcards are rejected
  assert.equal(
    isAllowedOrigin(req('http://otxcaehvsx.sharedwithexpose.com', '127.0.0.1:6006'), patterns),
    false,
  );
  assert.equal(
    isAllowedOrigin(req('https://evil-sharedwithexpose.com', '127.0.0.1:6006'), patterns),
    false,
  );
  assert.equal(
    isAllowedOrigin(req('https://sharedwithexpose.com', '127.0.0.1:6006'), patterns),
    false,
  );
  assert.equal(isAllowedOrigin(req('https://anything.example', '127.0.0.1:6006'), '*'), false);
  assert.equal(
    isAllowedOrigin(req('https://anything.example', '127.0.0.1:6006'), 'https://*'),
    false,
  );
  assert.equal(
    isAllowedOrigin(req('https://anything.com', '127.0.0.1:6006'), 'https://*.com'),
    false,
  );

  assert.deepEqual(originPatternsToAllowedHosts(patterns), [
    '.sharedwithexpose.com',
    '.ngrok-free.app',
    '.ngrok.io',
    'exact.example.com',
  ]);
});
