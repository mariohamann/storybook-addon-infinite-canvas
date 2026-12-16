import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { WebSocket } from 'ws';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as Y from 'yjs';

const MSG_SYNC = 0;
const MSG_AWARENESS = 1;

interface DocRoom {
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  clients: Map<WebSocket, Set<number>>;
}

export function sanitizeSpecFileName(file: string): string | null {
  const trimmed = file.trim();
  if (!trimmed || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
    return null;
  }
  if (!/^[a-zA-Z0-9._-]{1,120}\.md$/.test(trimmed)) return null;
  return trimmed;
}

export function readSpecMarkdownFile(specsDir: string, file: string): string | null {
  const safe = sanitizeSpecFileName(file);
  if (!safe) return null;
  try {
    return readFileSync(resolve(specsDir, safe), 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw error;
  }
}

export function writeSpecMarkdownFile(specsDir: string, file: string, markdown: string): boolean {
  const safe = sanitizeSpecFileName(file);
  if (!safe) return false;
  const target = resolve(specsDir, safe);
  mkdirSync(dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temp, markdown, 'utf8');
  renameSync(temp, target);
  return true;
}

export function syncSpecShapesFromDisk(
  storage: {
    getSnapshot: () => {
      documents: Array<{
        state: { id: string; typeName?: string; type?: string; props?: Record<string, unknown> };
      }>;
    };
    transaction: (cb: (tx: { set: (id: string, record: never) => void }) => void) => void;
  },
  specsDir: string,
  onlyFile?: string,
): number {
  const filterFile = onlyFile ? sanitizeSpecFileName(onlyFile) : null;
  if (onlyFile && !filterFile) return 0;
  const updates: Array<{ id: string; record: Record<string, unknown> }> = [];
  for (const { state } of storage.getSnapshot().documents) {
    if (state.typeName !== 'shape' || state.type !== 'spec') continue;
    const props = state.props;
    if (!props || typeof props.file !== 'string') continue;
    const safeFile = sanitizeSpecFileName(props.file);
    if (!safeFile) continue;
    if (filterFile && safeFile !== filterFile) continue;
    const fromDisk = readSpecMarkdownFile(specsDir, safeFile);
    if (fromDisk === null || fromDisk === props.markdown) continue;
    updates.push({
      id: state.id,
      record: { ...state, props: { ...props, markdown: fromDisk } },
    });
  }
  if (updates.length === 0) return 0;
  storage.transaction((tx) => {
    for (const { id, record } of updates) {
      tx.set(id, record as never);
    }
  });
  return updates.length;
}

function sendBinary(socket: WebSocket, payload: Uint8Array) {
  if (socket.readyState === socket.OPEN) {
    socket.send(payload);
  }
}

export class DocSyncServer {
  private readonly rooms = new Map<string, DocRoom>();

  private getOrCreateRoom(docId: string): DocRoom {
    const existing = this.rooms.get(docId);
    if (existing) return existing;

    const doc = new Y.Doc();
    const awareness = new awarenessProtocol.Awareness(doc);
    awareness.setLocalState(null);
    const clients = new Map<WebSocket, Set<number>>();
    const room: DocRoom = { doc, awareness, clients };

    doc.on('update', (update: Uint8Array, origin: unknown) => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MSG_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      const message = encoding.toUint8Array(encoder);
      for (const client of clients.keys()) {
        if (client !== origin) sendBinary(client, message);
      }
    });

    awareness.on(
      'update',
      (
        { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
        origin: unknown,
      ) => {
        const changed = [...added, ...updated, ...removed];
        if (origin && clients.has(origin as WebSocket)) {
          const controlled = clients.get(origin as WebSocket)!;
          for (const id of added) controlled.add(id);
          for (const id of removed) controlled.delete(id);
        }
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MSG_AWARENESS);
        encoding.writeVarUint8Array(
          encoder,
          awarenessProtocol.encodeAwarenessUpdate(awareness, changed),
        );
        const message = encoding.toUint8Array(encoder);
        for (const client of clients.keys()) {
          if (client !== origin) sendBinary(client, message);
        }
      },
    );

    this.rooms.set(docId, room);
    return room;
  }

  handleConnection(docId: string, socket: WebSocket) {
    const room = this.getOrCreateRoom(docId);
    room.clients.set(socket, new Set());

    // Send SyncStep1
    const syncEncoder = encoding.createEncoder();
    encoding.writeVarUint(syncEncoder, MSG_SYNC);
    syncProtocol.writeSyncStep1(syncEncoder, room.doc);
    sendBinary(socket, encoding.toUint8Array(syncEncoder));

    // Send current awareness states
    const awarenessStates = room.awareness.getStates();
    if (awarenessStates.size > 0) {
      const awarenessEncoder = encoding.createEncoder();
      encoding.writeVarUint(awarenessEncoder, MSG_AWARENESS);
      encoding.writeVarUint8Array(
        awarenessEncoder,
        awarenessProtocol.encodeAwarenessUpdate(room.awareness, Array.from(awarenessStates.keys())),
      );
      sendBinary(socket, encoding.toUint8Array(awarenessEncoder));
    }

    socket.on('message', (raw: Buffer | ArrayBuffer | Buffer[]) => {
      const data = Array.isArray(raw)
        ? Buffer.concat(raw)
        : raw instanceof ArrayBuffer
          ? new Uint8Array(raw)
          : new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
      try {
        const decoder = decoding.createDecoder(data);
        const messageType = decoding.readVarUint(decoder);
        if (messageType === MSG_SYNC) {
          const encoder = encoding.createEncoder();
          encoding.writeVarUint(encoder, MSG_SYNC);
          syncProtocol.readSyncMessage(decoder, encoder, room.doc, socket);
          if (encoding.length(encoder) > 1) {
            sendBinary(socket, encoding.toUint8Array(encoder));
          }
        } else if (messageType === MSG_AWARENESS) {
          awarenessProtocol.applyAwarenessUpdate(
            room.awareness,
            decoding.readVarUint8Array(decoder),
            socket,
          );
        }
      } catch {
        // Ignore malformed Yjs packets.
      }
    });

    socket.on('close', () => {
      const controlled = room.clients.get(socket);
      room.clients.delete(socket);
      if (controlled && controlled.size > 0) {
        awarenessProtocol.removeAwarenessStates(room.awareness, Array.from(controlled), null);
      }
      if (room.clients.size === 0) {
        room.awareness.destroy();
        room.doc.destroy();
        this.rooms.delete(docId);
      }
    });
  }

  close() {
    for (const room of this.rooms.values()) {
      for (const client of room.clients.keys()) {
        client.close();
      }
      room.awareness.destroy();
      room.doc.destroy();
    }
    this.rooms.clear();
  }
}
