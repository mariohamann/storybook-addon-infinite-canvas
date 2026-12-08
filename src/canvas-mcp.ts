#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { requestCanvas, resolveCanvasBoardPath } from './agent-client.ts';
import { validateBoardAtPath } from './board-storage.ts';

const server = new McpServer({ name: 'infinite-canvas', version: '0.1.0' });
const position = { x: z.number(), y: z.number() };
const size = { width: z.number().positive(), height: z.number().positive() };

server.registerTool(
  'canvas_list',
  {
    description:
      'List pages, story frames, or comment threads — or inspect a full page (shapes + comments) in one call.',
    inputSchema: {
      view: z.enum(['pages', 'frames', 'comments', 'page']),
      pageId: z.string().optional(),
    },
    annotations: { readOnlyHint: true },
  },
  ({ view, pageId }) =>
    view === 'page' ? run({ operation: 'page.get', pageId }) : run({ operation: `${view}.list` }),
);

server.registerTool(
  'canvas_page',
  {
    description: 'Inspect, create, rename, or delete a page on the Infinite Canvas.',
    inputSchema: {
      command: z.discriminatedUnion('operation', [
        z.object({ operation: z.literal('page.get'), pageId: z.string() }),
        z.object({ operation: z.literal('page.create'), name: z.string().min(1) }),
        z.object({
          operation: z.literal('page.rename'),
          pageId: z.string(),
          name: z.string().min(1),
        }),
        z.object({ operation: z.literal('page.delete'), pageId: z.string() }),
      ]),
    },
  },
  ({ command }) => run(command),
);

server.registerTool(
  'canvas_comment',
  {
    description:
      'Add a shape-anchored comment (optionally quoting Spec text), reply, resolve, reopen, or delete a thread.',
    inputSchema: {
      command: z.discriminatedUnion('operation', [
        z.object({
          operation: z.literal('comment.add'),
          pageId: z.string(),
          shapeId: z.string(),
          x: z.number().min(0).max(1),
          y: z.number().min(0).max(1),
          text: z.string().min(1),
          quote: z.string().optional(),
        }),
        z.object({
          operation: z.literal('comment.reply'),
          threadId: z.string(),
          text: z.string().min(1),
        }),
        z.object({
          operation: z.enum(['comment.resolve', 'comment.reopen', 'comment.delete']),
          threadId: z.string(),
        }),
      ]),
    },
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
          allowDuplicate: z.boolean().optional(),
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

server.registerTool(
  'canvas_annotate',
  {
    description:
      'Create a schema-validated section, sticky note, arrow, text block, or Markdown spec card on a page.',
    inputSchema: {
      kind: z.enum(['section', 'note', 'arrow', 'text', 'spec']),
      pageId: z.string(),
      ...position,
      width: z.number().positive().optional(),
      height: z.number().positive().optional(),
      name: z.string().optional(),
      title: z.string().optional(),
      markdown: z.string().optional(),
      file: z.string().optional(),
      text: z.string().optional(),
      color: z.string().optional(),
      size: z.string().optional(),
      dx: z.number().optional(),
      dy: z.number().optional(),
      bend: z.number().optional(),
    },
    annotations: { destructiveHint: false },
  },
  (args) => run({ operation: 'shape.add', ...args }),
);

server.registerTool(
  'canvas_link',
  {
    description: 'Build a shareable deep link URL to a page, shape(s), or comment thread.',
    inputSchema: {
      baseUrl: z.string().optional(),
      pageId: z.string().optional(),
      shapeIds: z.array(z.string()).optional(),
      threadId: z.string().optional(),
    },
    annotations: { readOnlyHint: true },
  },
  (args) => run({ operation: 'link.build', ...args }),
);

server.registerTool(
  'canvas_validate',
  {
    description:
      'Validate every record in the board against tldraw schema (works online or offline).',
    inputSchema: { boardPath: z.string().optional() },
    annotations: { readOnlyHint: true },
  },
  async ({ boardPath }) => {
    try {
      const target = boardPath || resolveCanvasBoardPath();
      const result = validateBoardAtPath(target);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result) }] };
    } catch (error) {
      return {
        isError: true,
        content: [
          { type: 'text' as const, text: error instanceof Error ? error.message : String(error) },
        ],
      };
    }
  },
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
