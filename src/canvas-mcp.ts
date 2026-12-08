#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { requestCanvas } from './agent-client.ts';

const server = new McpServer({ name: 'infinite-canvas', version: '0.1.0' });
const position = { x: z.number(), y: z.number() };
const size = { width: z.number().positive(), height: z.number().positive() };

server.registerTool(
  'canvas_list',
  {
    description: 'List pages, story frames, or comment threads in the active Infinite Canvas.',
    inputSchema: { view: z.enum(['pages', 'frames', 'comments']) },
    annotations: { readOnlyHint: true },
  },
  ({ view }) => run({ operation: `${view}.list` }),
);

server.registerTool(
  'canvas_comment',
  {
    description: 'Add a shape-anchored comment, reply to a thread, or resolve or reopen a thread.',
    inputSchema: {
      command: z.discriminatedUnion('operation', [
        z.object({
          operation: z.literal('comment.add'),
          pageId: z.string(),
          shapeId: z.string(),
          x: z.number().min(0).max(1),
          y: z.number().min(0).max(1),
          text: z.string().min(1),
        }),
        z.object({
          operation: z.literal('comment.reply'),
          threadId: z.string(),
          text: z.string().min(1),
        }),
        z.object({
          operation: z.enum(['comment.resolve', 'comment.reopen']),
          threadId: z.string(),
        }),
      ]),
    },
    annotations: { destructiveHint: false },
  },
  ({ command }) => run(command),
);

server.registerTool(
  'canvas_frame',
  {
    description: 'Insert a registered story or move and resize an existing story frame.',
    inputSchema: {
      command: z.discriminatedUnion('operation', [
        z.object({
          operation: z.literal('frame.add'),
          pageId: z.string(),
          storyId: z.string(),
          ...position,
          width: size.width.default(1100),
          height: size.height.default(760),
        }),
        z.object({
          operation: z.literal('frame.update'),
          shapeId: z.string(),
          ...position,
          ...size,
        }),
      ]),
    },
    annotations: { destructiveHint: false },
  },
  ({ command }) => run(command),
);

async function run(command: Record<string, unknown>) {
  try {
    const result = await requestCanvas(command);
    return { content: [{ type: 'text' as const, text: JSON.stringify(result) }] };
  } catch (error) {
    return {
      isError: true,
      content: [
        { type: 'text' as const, text: error instanceof Error ? error.message : String(error) },
      ],
    };
  }
}

await server.connect(new StdioServerTransport());
