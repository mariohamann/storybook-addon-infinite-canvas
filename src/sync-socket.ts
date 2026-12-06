import type { IncomingMessage, Server } from 'node:http';
import { WebSocketServer } from 'ws';
import type { DocSyncServer } from './doc-sync.ts';
import type { openCanvasRoom } from './sync-room.ts';

type CanvasRoom = Awaited<ReturnType<typeof openCanvasRoom>>;
const syncPath = '/__canvas/sync';
const docSyncPath = '/__canvas/doc-sync';

function isAllowedOrigin(request: IncomingMessage, extraOrigin?: string) {
  try {
    const origin = new URL(request.headers.origin ?? '');
    const host = new URL(`http://${request.headers.host ?? ''}`);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(host.hostname);
    return (
      (origin.protocol === 'http:' || origin.protocol === 'https:') &&
      origin.host === host.host &&
      (local || origin.origin === extraOrigin)
    );
  } catch {
    return false;
  }
}

export function attachCanvasSocket(
  server: Server,
  room: CanvasRoom,
  extraOrigin?: string,
  docSync?: DocSyncServer,
) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 10 * 1024 * 1024 });
  function onUpgrade(request: IncomingMessage, socket: import('node:stream').Duplex, head: Buffer) {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname === syncPath) {
      const sessionId = url.searchParams.get('sessionId');
      if (
        !isAllowedOrigin(request, extraOrigin) ||
        !sessionId ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(sessionId)
      ) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      sockets.handleUpgrade(request, socket, head, (client) => {
        room.room.handleSocketConnect({ sessionId, socket: client });
      });
      return;
    }

    if (url.pathname === docSyncPath && docSync) {
      const docId = url.searchParams.get('docId');
      if (
        !isAllowedOrigin(request, extraOrigin) ||
        !docId ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(docId)
      ) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      sockets.handleUpgrade(request, socket, head, (client) => {
        docSync.handleConnection(docId, client);
      });
    }
  }
  server.on('upgrade', onUpgrade);
  return () => {
    server.off('upgrade', onUpgrade);
    for (const client of sockets.clients) client.close();
    sockets.close();
  };
}
