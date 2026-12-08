#!/usr/bin/env node
import { requestCanvas } from './agent-client.ts';

const [action, ...args] = process.argv.slice(2);

async function main() {
  if (action === '--help' || action === 'help' || !action) {
    console.log(
      'Usage: infinite-canvas pages | frames | comments | comment <page-id> <shape-id> <x> <y> <text> | reply <thread-id> <text> | resolve <thread-id> | reopen <thread-id> | insert <page-id> <story-id> <x> <y> [width height] | resize <shape-id> <x> <y> <width> <height>',
    );
    return;
  }
  let command: Record<string, unknown>;
  if (action === 'comments' && args.length === 0) {
    command = { operation: 'comments.list' };
  } else if (action === 'pages' && args.length === 0) {
    command = { operation: 'pages.list' };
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
  } else {
    throw new Error('Use infinite-canvas help for available commands.');
  }
  console.log(JSON.stringify(await requestCanvas(command), null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Canvas request failed.');
  process.exitCode = 1;
});
