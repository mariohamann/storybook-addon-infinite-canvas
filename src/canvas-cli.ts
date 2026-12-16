#!/usr/bin/env node
import { requestCanvas, resolveCanvasBoardPath } from './agent-client.ts';
import { validateBoardAtPath } from './board-storage.ts';

const [action, ...args] = process.argv.slice(2);

async function main() {
  if (action === '--help' || action === 'help' || !action) {
    console.log(
      'Usage: infinite-canvas validate [board-path] | pages | page <get|create|rename|delete> ... | frames | comments | comment <page-id> <shape-id> <x> <y> <text> | reply <thread-id> <text> | resolve <thread-id> | reopen <thread-id> | delete-thread <thread-id> | insert <page-id> <story-id> <x> <y> [width height] | resize <shape-id> <x> <y> <width> <height> | note <page-id> <x> <y> <text> | update-shape <shape-id> <json> | delete-shape <shape-id> | link <page-id> [shape-id]',
    );
    return;
  }
  if (action === 'validate') {
    const target = args[0] ?? resolveCanvasBoardPath();
    const result = validateBoardAtPath(target);
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
    return;
  }
  let command: Record<string, unknown>;
  if (action === 'comments' && args.length === 0) {
    command = { operation: 'comments.list' };
  } else if (action === 'pages' && args.length === 0) {
    command = { operation: 'pages.list' };
  } else if (action === 'page' && args[0] === 'get' && args.length === 2) {
    command = { operation: 'page.get', pageId: args[1] };
  } else if (action === 'page' && args[0] === 'create' && args.length === 2) {
    command = { operation: 'page.create', name: args[1] };
  } else if (action === 'page' && args[0] === 'rename' && args.length === 3) {
    command = { operation: 'page.rename', pageId: args[1], name: args[2] };
  } else if (action === 'page' && args[0] === 'delete' && args.length === 2) {
    command = { operation: 'page.delete', pageId: args[1] };
  } else if (action === 'frames' && args.length === 0) {
    command = { operation: 'frames.list' };
  } else if (action === 'comment' && args.length === 5) {
    command = {
      operation: 'comment.add',
      pageId: args[0],
      shapeId: args[1],
      x: Number(args[2]),
      y: Number(args[3]),
      text: args[4],
    };
  } else if (action === 'reply' && args.length === 2) {
    command = { operation: 'comment.reply', threadId: args[0], text: args[1] };
  } else if ((action === 'resolve' || action === 'reopen') && args.length === 1) {
    command = { operation: `comment.${action}`, threadId: args[0] };
  } else if (action === 'delete-thread' && args.length === 1) {
    command = { operation: 'comment.delete', threadId: args[0] };
  } else if (action === 'insert' && (args.length === 4 || args.length === 6)) {
    command = {
      operation: 'frame.add',
      pageId: args[0],
      storyId: args[1],
      x: Number(args[2]),
      y: Number(args[3]),
      width: Number(args[4] ?? 1100),
      height: Number(args[5] ?? 760),
    };
  } else if (action === 'resize' && args.length === 5) {
    command = {
      operation: 'frame.update',
      shapeId: args[0],
      x: Number(args[1]),
      y: Number(args[2]),
      width: Number(args[3]),
      height: Number(args[4]),
    };
  } else if (action === 'note' && args.length === 4) {
    command = {
      operation: 'shape.add',
      kind: 'note',
      pageId: args[0],
      x: Number(args[1]),
      y: Number(args[2]),
      text: args[3],
    };
  } else if (action === 'update-shape' && args.length === 2) {
    const patch = JSON.parse(args[1]) as Record<string, unknown>;
    command = {
      operation: 'shape.update',
      shapeId: args[0],
      ...patch,
    };
  } else if (action === 'delete-shape' && args.length === 1) {
    command = {
      operation: 'shape.delete',
      shapeId: args[0],
    };
  } else if (action === 'link' && (args.length === 1 || args.length === 2)) {
    command = {
      operation: 'link.build',
      pageId: args[0],
      ...(args[1] ? { shapeIds: [args[1]] } : {}),
    };
  } else {
    throw new Error('Use infinite-canvas help for available commands.');
  }
  console.log(JSON.stringify(await requestCanvas(command), null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Canvas request failed.');
  process.exitCode = 1;
});
