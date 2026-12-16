import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { WebSocket, WebSocketServer } from 'ws';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as syncProtocol from 'y-protocols/sync';
import * as Y from 'yjs';
import {
  DocSyncServer,
  readSpecMarkdownFile,
  sanitizeSpecFileName,
  syncSpecShapesFromDisk,
  writeSpecMarkdownFile,
} from '../src/doc-sync.ts';
import { markdownToHtml, tiptapJsonToMarkdown } from '../src/markdown.ts';

test('spec file helpers sanitize paths and persist markdown to specsDir', () => {
  assert.equal(sanitizeSpecFileName('../escape.md'), null);
  assert.equal(sanitizeSpecFileName('nested/file.md'), null);
  assert.equal(sanitizeSpecFileName('notes.txt'), null);
  assert.equal(sanitizeSpecFileName('checkout-prd-a1b2.md'), 'checkout-prd-a1b2.md');

  const dir = mkdtempSync(join(tmpdir(), 'infinite-canvas-specs-'));
  try {
    assert.equal(readSpecMarkdownFile(dir, 'checkout-prd-a1b2.md'), null);
    assert.equal(writeSpecMarkdownFile(dir, 'checkout-prd-a1b2.md', '# PRD\n\n- [x] Ready'), true);
    assert.equal(readSpecMarkdownFile(dir, 'checkout-prd-a1b2.md'), '# PRD\n\n- [x] Ready');

    // syncSpecShapesFromDisk updates matching spec shapes and skips unchanged/non-spec records
    const records = new Map<string, Record<string, unknown>>([
      [
        'shape:spec-1',
        {
          id: 'shape:spec-1',
          typeName: 'shape',
          type: 'spec',
          props: { file: 'checkout-prd-a1b2.md', markdown: '# Old' },
        },
      ],
      [
        'shape:spec-2',
        {
          id: 'shape:spec-2',
          typeName: 'shape',
          type: 'spec',
          props: { file: 'missing.md', markdown: '# Missing' },
        },
      ],
      [
        'shape:note-1',
        { id: 'shape:note-1', typeName: 'shape', type: 'note', props: { text: 'hi' } },
      ],
    ]);
    const storage = {
      getSnapshot: () => ({
        documents: [...records.values()].map((state) => ({
          state: state as {
            id: string;
            typeName?: string;
            type?: string;
            props?: Record<string, unknown>;
          },
        })),
      }),
      transaction: (cb: (tx: { set: (id: string, record: never) => void }) => void) =>
        cb({ set: (id, record) => records.set(id, record as unknown as Record<string, unknown>) }),
    };

    assert.equal(syncSpecShapesFromDisk(storage, dir, '../bad.md'), 0);
    assert.equal(syncSpecShapesFromDisk(storage, dir, 'other.md'), 0);
    assert.equal(syncSpecShapesFromDisk(storage, dir, 'checkout-prd-a1b2.md'), 1);
    assert.equal(
      (records.get('shape:spec-1')?.props as { markdown: string }).markdown,
      '# PRD\n\n- [x] Ready',
    );
    // Second call is a no-op because markdown already matches disk
    assert.equal(syncSpecShapesFromDisk(storage, dir), 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('markdownToHtml and tiptapJsonToMarkdown round-trip core blocks', () => {
  const html = markdownToHtml('## Goal\n\n- [x] Ship **specs**');
  assert.match(html, /<h2>Goal<\/h2>/);
  assert.match(html, /data-type="taskList"/);
  assert.match(html, /<strong>specs<\/strong>/);

  const md = tiptapJsonToMarkdown({
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Goal' }] },
      {
        type: 'taskList',
        content: [
          {
            type: 'taskItem',
            attrs: { checked: true },
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Ship specs' }] }],
          },
        ],
      },
    ],
  });
  assert.equal(md, '## Goal\n\n- [x] Ship specs');
});

test('DocSyncServer syncs Yjs document updates between two WebSocket clients', async () => {
  const docSync = new DocSyncServer();
  const wss = new WebSocketServer({ noServer: true });
  const server = createServer();
  server.on('upgrade', (req, socket, head) => {
    wss.handleUpgrade(req, socket, head, (ws) => {
      docSync.handleConnection('spec-test', ws);
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const url = `ws://127.0.0.1:${address.port}/__canvas/doc-sync?docId=spec-test`;

  const docA = new Y.Doc();
  const docB = new Y.Doc();
  const wsA = new WebSocket(url);
  const wsB = new WebSocket(url);

  const wireClient = (ws: WebSocket, doc: Y.Doc) => {
    ws.on('message', (raw: Buffer) => {
      const decoder = decoding.createDecoder(new Uint8Array(raw));
      const msgType = decoding.readVarUint(decoder);
      if (msgType === 0) {
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, 0);
        syncProtocol.readSyncMessage(decoder, encoder, doc, ws);
        if (encoding.length(encoder) > 1 && ws.readyState === ws.OPEN) {
          ws.send(encoding.toUint8Array(encoder));
        }
      }
    });
    doc.on('update', (update: Uint8Array, origin: unknown) => {
      if (origin === ws) return;
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 0);
      syncProtocol.writeUpdate(encoder, update);
      if (ws.readyState === ws.OPEN) ws.send(encoding.toUint8Array(encoder));
    });
  };

  wireClient(wsA, docA);
  wireClient(wsB, docB);

  await Promise.all([
    new Promise<void>((resolve) => wsA.once('open', () => resolve())),
    new Promise<void>((resolve) => wsB.once('open', () => resolve())),
  ]);

  const synced = new Promise<void>((resolve) => {
    docB.on('update', () => {
      if (docB.getText('body').toString() === 'Collaborative PRD') resolve();
    });
  });

  docA.getText('body').insert(0, 'Collaborative PRD');
  await synced;

  assert.equal(docB.getText('body').toString(), 'Collaborative PRD');

  wsA.close();
  wsB.close();
  docSync.close();
  wss.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('DocSyncServer broadcasts awareness states and cleans up on disconnect', async () => {
  const docSync = new DocSyncServer();
  const wss = new WebSocketServer({ noServer: true });
  const server = createServer();
  server.on('upgrade', (req, socket, head) => {
    wss.handleUpgrade(req, socket, head, (ws) => {
      docSync.handleConnection('spec-awareness', ws);
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const url = `ws://127.0.0.1:${address.port}/__canvas/doc-sync?docId=spec-awareness`;

  const docA = new Y.Doc();
  const docB = new Y.Doc();
  const awarenessA = new awarenessProtocol.Awareness(docA);
  const awarenessB = new awarenessProtocol.Awareness(docB);
  const wsA = new WebSocket(url);
  const wsB = new WebSocket(url);

  wsB.on('message', (raw: Buffer) => {
    const decoder = decoding.createDecoder(new Uint8Array(raw));
    if (decoding.readVarUint(decoder) === 1) {
      awarenessProtocol.applyAwarenessUpdate(awarenessB, decoding.readVarUint8Array(decoder), wsB);
    }
  });

  await Promise.all([
    new Promise<void>((resolve) => wsA.once('open', () => resolve())),
    new Promise<void>((resolve) => wsB.once('open', () => resolve())),
  ]);

  const received = new Promise<void>((resolve) => {
    awarenessB.on('change', () => {
      const states = [...awarenessB.getStates().values()] as { user?: { name?: string } }[];
      if (states.some((s) => s.user?.name === 'Alice')) resolve();
    });
  });

  awarenessA.setLocalStateField('user', { name: 'Alice', color: '#006DEB' });
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, 1);
  encoding.writeVarUint8Array(
    enc,
    awarenessProtocol.encodeAwarenessUpdate(awarenessA, [docA.clientID]),
  );
  wsA.send(encoding.toUint8Array(enc));
  await received;

  // Send a malformed packet to confirm server ignores it without crashing
  wsA.send(new Uint8Array([0, 255, 255, 255]));

  // A third client joining while awareness is populated receives initial awareness state
  const docC = new Y.Doc();
  const awarenessC = new awarenessProtocol.Awareness(docC);
  const wsC = new WebSocket(url);
  const initialAwareness = new Promise<void>((resolve) => {
    wsC.on('message', (raw: Buffer) => {
      const decoder = decoding.createDecoder(new Uint8Array(raw));
      if (decoding.readVarUint(decoder) === 1) {
        awarenessProtocol.applyAwarenessUpdate(
          awarenessC,
          decoding.readVarUint8Array(decoder),
          wsC,
        );
        const states = [...awarenessC.getStates().values()] as { user?: { name?: string } }[];
        if (states.some((s) => s.user?.name === 'Alice')) resolve();
      }
    });
  });
  await initialAwareness;
  wsC.close();
  awarenessC.destroy();
  docC.destroy();

  const removed = new Promise<void>((resolve) => {
    awarenessB.on('change', () => {
      const states = [...awarenessB.getStates().values()] as { user?: { name?: string } }[];
      if (!states.some((s) => s.user?.name === 'Alice')) resolve();
    });
  });
  wsA.close();
  await removed;

  wsB.close();
  awarenessA.destroy();
  awarenessB.destroy();
  docSync.close();
  wss.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
