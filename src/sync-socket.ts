import type { IncomingMessage, Server } from 'node:http';
import { WebSocketServer } from 'ws';
import type { DocSyncServer } from './doc-sync.ts';
import type { openCanvasRoom } from './sync-room.ts';

type CanvasRoom = Awaited<ReturnType<typeof openCanvasRoom>>;
const syncPath = '/__canvas/sync';
const docSyncPath = '/__canvas/doc-sync';
const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

export type AllowedOriginInput = string | readonly string[] | undefined;

export function parseAllowedOrigins(input?: AllowedOriginInput): string[] {
  if (!input) return [];
  const raw = Array.isArray(input) ? input : [input];
  return raw
    .flatMap((entry) => entry.split(','))
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function matchesOriginPattern(origin: URL, pattern: string): boolean {
  let protocol: string | null = null;
  let hostPattern = pattern;

  const schemeMatch = /^(https?):\/\/(.+)$/i.exec(hostPattern);
  if (schemeMatch) {
    protocol = `${schemeMatch[1].toLowerCase()}:`;
    hostPattern = schemeMatch[2];
  }
  hostPattern = hostPattern.replace(/\/+$/, '');
  if (!hostPattern) return false;

  if (protocol && origin.protocol !== protocol) return false;

  let expectedPort = '';
  const portMatch = /^(.+):(\d+)$/.exec(hostPattern);
  if (portMatch) {
    hostPattern = portMatch[1];
    expectedPort = portMatch[2];
  }
  if (origin.port !== expectedPort) return false;

  const normalizedHost = hostPattern.toLowerCase();
  const originHost = origin.hostname.toLowerCase();

  if (normalizedHost.startsWith('*.') || normalizedHost.startsWith('.')) {
    const baseDomain = normalizedHost.startsWith('*.')
      ? normalizedHost.slice(2)
      : normalizedHost.slice(1);
    // Require at least two domain labels (e.g. sharedwithexpose.com, ngrok-free.app) and no extra wildcards.
    if (!baseDomain || baseDomain.includes('*') || !baseDomain.includes('.')) return false;
    return originHost.endsWith(`.${baseDomain}`) && originHost.length > baseDomain.length + 1;
  }

  if (normalizedHost.includes('*')) return false;
  return originHost === normalizedHost;
}

export function originPatternsToAllowedHosts(input?: AllowedOriginInput): string[] {
  const hosts: string[] = [];
  for (const pattern of parseAllowedOrigins(input)) {
    const withoutScheme = pattern.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const withoutPort = withoutScheme.replace(/:\d+$/, '').toLowerCase();
    if (!withoutPort) continue;
    if (withoutPort.startsWith('*.')) {
      const base = withoutPort.slice(2);
      if (base && !base.includes('*') && base.includes('.')) hosts.push(`.${base}`);
    } else if (withoutPort.startsWith('.')) {
      const base = withoutPort.slice(1);
      if (base && !base.includes('*') && base.includes('.')) hosts.push(`.${base}`);
    } else if (!withoutPort.includes('*')) {
      hosts.push(withoutPort);
    }
  }
  return [...new Set(hosts)];
}

export function isAllowedOrigin(
  request: IncomingMessage,
  allowedOrigins?: AllowedOriginInput,
): boolean {
  try {
    const origin = new URL(request.headers.origin ?? '');
    if (origin.protocol !== 'http:' && origin.protocol !== 'https:') return false;

    const patterns = parseAllowedOrigins(allowedOrigins);
    if (patterns.some((pattern) => matchesOriginPattern(origin, pattern))) {
      return true;
    }

    const host = new URL(`http://${request.headers.host ?? ''}`);
    return loopbackHosts.has(host.hostname) && origin.host === host.host;
  } catch {
    return false;
  }
}

export function attachCanvasSocket(
  server: Server,
  room: CanvasRoom,
  allowedOrigins?: AllowedOriginInput,
  docSync?: DocSyncServer,
) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 10 * 1024 * 1024 });
  function onUpgrade(request: IncomingMessage, socket: import('node:stream').Duplex, head: Buffer) {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname === syncPath) {
      const sessionId = url.searchParams.get('sessionId');
      if (
        !isAllowedOrigin(request, allowedOrigins) ||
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
        !isAllowedOrigin(request, allowedOrigins) ||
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
