import { readFile } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { resolve } from 'node:path';
import { agentSocketPath } from './agent-server.ts';
import { boardLockPath } from './board-storage.ts';

export function resolveCanvasBoardPath() {
  return resolve(process.env.CANVAS_BOARD_PATH ?? 'boards/infinite-canvas.json');
}

export async function requestCanvas(command: Record<string, unknown>) {
  const boardPath = resolveCanvasBoardPath();
  let owner: string;
  try {
    owner = await readFile(boardLockPath(boardPath), 'utf8');
  } catch {
    throw new Error('Canvas is not running. Start Storybook and open Canvas.');
  }
  const result = await new Promise<string>((resolveResult, reject) => {
    const socket = createConnection(agentSocketPath(boardPath, owner));
    let response = '';
    socket.setEncoding('utf8');
    socket.setTimeout(10_000, () => socket.destroy(new Error('Canvas did not respond.')));
    socket.on('connect', () => socket.write(`${JSON.stringify(command)}\n`));
    socket.on('data', (chunk: string) => {
      response += chunk;
      if (Buffer.byteLength(response) > 10 * 1024 * 1024)
        socket.destroy(new Error('Canvas response is too large.'));
    });
    socket.on('end', () => resolveResult(response));
    socket.on('error', reject);
  });
  const reply: unknown = JSON.parse(result);
  if (!reply || typeof reply !== 'object' || !('ok' in reply) || reply.ok !== true) {
    const error = reply && typeof reply === 'object' && 'error' in reply ? reply.error : undefined;
    throw new Error(typeof error === 'string' ? error : 'Canvas request failed.');
  }
  return 'result' in reply ? reply.result : null;
}
