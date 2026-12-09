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

/**
 * Collects allowed origins from explicit Canvas env vars and authenticated
 * cloud-workspace environment variables (Vite/Amp portals, GitHub Codespaces,
 * Gitpod/Ona, Replit, CodeSandbox). Never opens public tunnel wildcards globally.
 */
export function resolveEnvAllowedOrigins(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const entries: string[] = [];
  if (env.CANVAS_ALLOWED_ORIGIN) entries.push(env.CANVAS_ALLOWED_ORIGIN);
  if (env.CANVAS_ALLOWED_ORIGINS) entries.push(env.CANVAS_ALLOWED_ORIGINS);
  if (env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS) {
    entries.push(env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS);
  }
  if (env.CODESPACE_NAME) {
    const domain = (env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || 'app.github.dev').trim();
    if (domain) entries.push(`https://${env.CODESPACE_NAME.trim()}-{port}.${domain}`);
  }
  if (env.GITPOD_WORKSPACE_URL) {
    try {
      const ws = new URL(env.GITPOD_WORKSPACE_URL);
      if (ws.hostname) {
        entries.push(`https://${ws.hostname}`, `https://{port}-${ws.hostname}`);
      }
    } catch {
      // Ignore malformed workspace URLs.
    }
  }
  if (env.REPLIT_DEV_DOMAIN) {
    entries.push(`https://${env.REPLIT_DEV_DOMAIN.trim()}`);
  }
  if (env.CODESANDBOX_HOST) {
    entries.push(`https://${env.CODESANDBOX_HOST.trim().replace(/\$PORT/g, '{port}')}`);
  }
  return [...new Set(parseAllowedOrigins(entries))];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

  let expectedPort: string | null = protocol ? '' : null;
  const portMatch = /^(.+):(\d+)$/.exec(hostPattern);
  if (portMatch) {
    hostPattern = portMatch[1];
    expectedPort = portMatch[2];
  }
  if (expectedPort !== null && origin.port !== expectedPort) return false;

  const normalizedHost = hostPattern.toLowerCase();
  const originHost = origin.hostname.toLowerCase();

  if (normalizedHost.includes('{port}')) {
    if (normalizedHost.includes('*') || !normalizedHost.includes('.')) return false;
    const regex = new RegExp(`^${normalizedHost.split('{port}').map(escapeRegExp).join('\\d+')}$`);
    return regex.test(originHost);
  }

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
    if (withoutPort.includes('{port}')) {
      const dotIdx = withoutPort.indexOf('.');
      const base = dotIdx >= 0 ? withoutPort.slice(dotIdx + 1) : '';
      if (base && !base.includes('*') && !base.includes('{port}') && base.includes('.')) {
        hosts.push(`.${base}`);
      }
      continue;
    }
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
  onRejectedOrigin?: (origin: string) => void,
) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 10 * 1024 * 1024 });
  function onUpgrade(request: IncomingMessage, socket: import('node:stream').Duplex, head: Buffer) {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname === syncPath) {
      const sessionId = url.searchParams.get('sessionId');
      const originAllowed = isAllowedOrigin(request, allowedOrigins);
      if (!originAllowed) onRejectedOrigin?.(request.headers.origin ?? '(missing)');
      if (!originAllowed || !sessionId || !/^[a-zA-Z0-9_-]{1,128}$/.test(sessionId)) {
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
      const originAllowed = isAllowedOrigin(request, allowedOrigins);
      if (!originAllowed) onRejectedOrigin?.(request.headers.origin ?? '(missing)');
      if (!originAllowed || !docId || !/^[a-zA-Z0-9_-]{1,128}$/.test(docId)) {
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
