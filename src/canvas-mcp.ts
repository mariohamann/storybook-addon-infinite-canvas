#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { requestCanvas, resolveCanvasBoardPath } from './agent-client.ts';
import { validateBoardAtPath } from './board-storage.ts';

const currentDir = dirname(fileURLToPath(import.meta.url));
const referenceDocPath = resolve(
  currentDir,
  '../skills/infinite-canvas/references/tldraw-reference.md',
);

const tldrawColor = z.enum([
  'black',
  'grey',
  'light-violet',
  'violet',
  'blue',
  'light-blue',
  'yellow',
  'orange',
  'green',
  'light-green',
  'light-red',
  'red',
  'white',
]);
const tldrawSize = z.enum(['s', 'm', 'l', 'xl']);
const tldrawFont = z.enum(['draw', 'sans', 'serif', 'mono']);
const tldrawFill = z.enum(['none', 'semi', 'solid', 'pattern', 'fill', 'lined-fill']);
const tldrawDash = z.enum(['draw', 'solid', 'dashed', 'dotted', 'none']);
const tldrawGeo = z.enum([
  'rectangle',
  'ellipse',
  'triangle',
  'diamond',
  'pentagon',
  'hexagon',
  'octagon',
  'star',
  'rhombus',
  'rhombus-2',
  'oval',
  'trapezoid',
  'arrow-right',
  'arrow-left',
  'arrow-up',
  'arrow-down',
  'x-box',
  'check-box',
  'cloud',
  'heart',
]);
const tldrawArrowhead = z.enum([
  'none',
  'arrow',
  'triangle',
  'square',
  'dot',
  'pipe',
  'diamond',
  'inverted',
  'bar',
]);

const server = new McpServer(
  { name: 'infinite-canvas', version: '0.1.0' },
  {
    instructions:
      'Storybook Infinite Canvas MCP server. Read the canvas://reference resource for tldraw 5.7 shape types, style enums, arrow bindings, commenting schema, and layout tips (prefer unlabeled arrows bound with fromShapeId/toShapeId + autoSize text over labeled short arrows).',
  },
);
const position = { x: z.number(), y: z.number() };
const size = { width: z.number().positive(), height: z.number().positive() };

server.registerResource(
  'tldraw-reference',
  'canvas://reference',
  {
    title: 'tldraw 5.7 & Infinite Canvas Reference',
    description:
      'Inventory of tldraw default shapes, Infinite Canvas story/spec shapes, style enums, arrow bindings, commenting schema, and official tldraw.dev/llms-docs.txt links.',
    mimeType: 'text/markdown',
  },
  async (uri) => ({
    contents: [
      {
        uri: uri.href,
        mimeType: 'text/markdown',
        text: readFileSync(referenceDocPath, 'utf8'),
      },
    ],
  }),
);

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
      'Create a schema-validated section, geo shape, sticky note, arrow (optionally bound with fromShapeId/toShapeId), text block, or Markdown spec card on a page. The `text` field parses Markdown into tldraw rich text: **bold**, *italic*, `code`, ==highlight==, [links](url), bullet lists (`- item`), numbered lists (`1. item`), and checkboxes (`- [ ]` / `- [x]`).',
    inputSchema: {
      kind: z.enum(['section', 'geo', 'note', 'arrow', 'text', 'spec']),
      pageId: z.string(),
      ...position,
      width: z.number().positive().optional(),
      height: z.number().positive().optional(),
      name: z.string().optional(),
      title: z.string().optional(),
      markdown: z.string().optional(),
      file: z.string().optional(),
      text: z
        .string()
        .describe(
          'Text content for text/note/geo/arrow shapes. Supports Markdown rich text: **bold**, *italic*, `code`, ==highlight==, [label](url), `- item`, `1. item`, and `- [ ]` / `- [x]` checkboxes.',
        )
        .optional(),
      color: tldrawColor.optional(),
      size: tldrawSize.optional(),
      font: tldrawFont.optional(),
      fill: tldrawFill.optional(),
      dash: tldrawDash.optional(),
      geo: tldrawGeo.optional(),
      arrowKind: z.enum(['arc', 'elbow']).optional(),
      arrowheadStart: tldrawArrowhead.optional(),
      arrowheadEnd: tldrawArrowhead.optional(),
      fromShapeId: z.string().optional(),
      toShapeId: z.string().optional(),
      dx: z.number().optional(),
      dy: z.number().optional(),
      bend: z.number().optional(),
    },
    annotations: { destructiveHint: false },
  },
  (args) => run({ operation: 'shape.add', ...args }),
);

server.registerTool(
  'canvas_update_shape',
  {
    description:
      'Update an existing shape (spec card, sticky note, text block, geo shape, section, arrow, or embed) in place. For Markdown spec cards, updating `markdown` also writes `specs/<file>.md` on disk; passing `file` without `markdown` syncs the card preview from that existing spec file.',
    inputSchema: {
      shapeId: z.string(),
      x: z.number().optional(),
      y: z.number().optional(),
      width: z.number().positive().optional(),
      height: z.number().positive().optional(),
      name: z.string().optional(),
      title: z.string().optional(),
      markdown: z.string().optional(),
      file: z.string().optional(),
      text: z
        .string()
        .describe(
          'Updated text content for text/note/geo/arrow shapes. Supports Markdown rich text.',
        )
        .optional(),
      color: tldrawColor.optional(),
      size: tldrawSize.optional(),
      font: tldrawFont.optional(),
      fill: tldrawFill.optional(),
      dash: tldrawDash.optional(),
      geo: tldrawGeo.optional(),
      arrowKind: z.enum(['arc', 'elbow']).optional(),
      arrowheadStart: tldrawArrowhead.optional(),
      arrowheadEnd: tldrawArrowhead.optional(),
      dx: z.number().optional(),
      dy: z.number().optional(),
      bend: z.number().optional(),
    },
    annotations: { destructiveHint: false },
  },
  (args) => run({ operation: 'shape.update', ...args }),
);

server.registerTool(
  'canvas_delete_shape',
  {
    description:
      'Delete an existing shape (along with its descendants, arrow bindings, and shape-anchored comments) from the canvas.',
    inputSchema: {
      shapeId: z.string(),
    },
    annotations: { destructiveHint: true },
  },
  (args) => run({ operation: 'shape.delete', ...args }),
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
