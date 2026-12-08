import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { InlineConfig, PluginOption } from 'vite';
import { canvasStaticBuild } from './static-plugin.ts';
import type { StaticExportMode } from './static-types.ts';
import { canvasCollaboration } from './sync-plugin.ts';
import { originPatternsToAllowedHosts, parseAllowedOrigins } from './sync-socket.ts';

export interface InfiniteCanvasAddonOptions {
  /** Path to the JSON board file owned by the collaboration room. Overridden by `CANVAS_BOARD_PATH`. */
  boardPath?: string;
  /** Directory where Markdown spec files are stored in the repo. Defaults to `<boardDir>/specs`. Overridden by `CANVAS_SPECS_DIR`. */
  specsDir?: string;
  /** Additional story IDs to exclude from the Canvas story catalog and seeding. */
  excludeStoryIds?: string[];
  /**
   * Extra origins allowed for WebSocket sync and Vite `server.allowedHosts`
   * (e.g. `https://*.sharedwithexpose.com`, `https://*.ngrok-free.app`).
   * Merged with `CANVAS_ALLOWED_ORIGIN` / `CANVAS_ALLOWED_ORIGINS`.
   */
  allowedOrigins?: string[];
  /**
   * Register the built-in default Canvas story (`Workspace / Canvas / Board`) automatically.
   * Set to `false` when placing `CanvasRoute` in your own story file.
   * Defaults to `true`.
   */
  defaultStory?: boolean;
  /**
   * Controls how non-embed shapes (sections, notes, arrows, drawings, shapes) are rendered to SVG
   * during `storybook build`:
   * - `'playwright'` (default): render exact light & dark tldraw SVGs via Playwright + Chromium (errors with setup options if Playwright is not installed).
   * - `'fallback'`: use the fast pure-Node SVG renderer without a browser (approximate fonts, strokes, and text wrapping).
   * - `'skip'`: omit the board from static builds and show a placeholder message.
   * Overridden by `CANVAS_STATIC_EXPORT`.
   */
  staticExport?: StaticExportMode;
}

const currentDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(currentDir, '..');
const defaultStoryEntry = resolve(currentDir, 'default-canvas.stories.js');
const managerEntry = resolve(currentDir, 'manager.js');

const dedupePackages = [
  'react',
  'react-dom',
  'tldraw',
  '@tldraw/commenting',
  '@tldraw/sync',
  '@tldraw/sync-core',
  '@tldraw/tlschema',
  '@tldraw/store',
  '@tldraw/state',
  '@tldraw/utils',
  '@tldraw/validate',
  'yjs',
  'y-protocols',
  'lib0',
  '@tiptap/core',
  '@tiptap/react',
  '@tiptap/pm',
  '@tiptap/starter-kit',
  '@tiptap/extensions',
  '@tiptap/y-tiptap',
  '@tiptap/extension-collaboration',
  '@tiptap/extension-collaboration-caret',
  '@tiptap/extension-placeholder',
  '@tiptap/extension-task-list',
  '@tiptap/extension-task-item',
  'prosemirror-model',
  'prosemirror-state',
  'prosemirror-transform',
  'prosemirror-view',
];

function hasPlugin(plugins: PluginOption[] | undefined, name: string): boolean {
  if (!plugins) return false;
  for (const plugin of plugins) {
    if (Array.isArray(plugin)) {
      if (hasPlugin(plugin, name)) return true;
    } else if (plugin && typeof plugin === 'object' && 'name' in plugin && plugin.name === name) {
      return true;
    }
  }
  return false;
}

function resolveConfiguredAllowedOrigins(options: InfiniteCanvasAddonOptions): string[] {
  return parseAllowedOrigins([
    ...(options.allowedOrigins ?? []),
    ...(process.env.CANVAS_ALLOWED_ORIGIN ? [process.env.CANVAS_ALLOWED_ORIGIN] : []),
    ...(process.env.CANVAS_ALLOWED_ORIGINS ? [process.env.CANVAS_ALLOWED_ORIGINS] : []),
  ]);
}

export function core(
  baseCore: Record<string, unknown> = {},
  options: InfiniteCanvasAddonOptions = {},
): Record<string, unknown> {
  const derivedAllowedHosts = originPatternsToAllowedHosts(
    resolveConfiguredAllowedOrigins(options),
  );
  if (!derivedAllowedHosts.length) return baseCore;
  const existing = baseCore.allowedHosts;
  if (existing === true) return baseCore;
  return {
    ...baseCore,
    allowedHosts: [
      ...new Set([...(Array.isArray(existing) ? existing : []), ...derivedAllowedHosts]),
    ],
  };
}

export function managerEntries(entries: string[] = []): string[] {
  return [...entries, managerEntry];
}

export function stories(
  entries: unknown[] = [],
  options: InfiniteCanvasAddonOptions = {},
): unknown[] {
  if (options.defaultStory === false) return entries;
  return [...entries, defaultStoryEntry];
}

export async function viteFinal(
  config: InlineConfig,
  options: InfiniteCanvasAddonOptions = {},
): Promise<InlineConfig> {
  const configuredPath =
    process.env.CANVAS_BOARD_PATH ?? options.boardPath ?? 'boards/infinite-canvas.json';
  const resolvedBoardPath = resolve(process.cwd(), configuredPath);
  const configuredSpecsDir = process.env.CANVAS_SPECS_DIR ?? options.specsDir;
  const resolvedSpecsDir = configuredSpecsDir
    ? resolve(process.cwd(), configuredSpecsDir)
    : resolve(dirname(resolvedBoardPath), 'specs');
  const configuredAllowedOrigins = resolveConfiguredAllowedOrigins(options);
  const derivedAllowedHosts = originPatternsToAllowedHosts(configuredAllowedOrigins);
  const existingAllowedHosts = config.server?.allowedHosts;
  const allowedHosts =
    existingAllowedHosts === true
      ? true
      : derivedAllowedHosts.length
        ? [
            ...new Set([
              ...(Array.isArray(existingAllowedHosts) ? existingAllowedHosts : []),
              ...derivedAllowedHosts,
            ]),
          ]
        : existingAllowedHosts;
  const existingDedupe = config.resolve?.dedupe ?? [];
  const existingOptimizeInclude = config.optimizeDeps?.include ?? [];
  const existingAllow = config.server?.fs?.allow ?? [process.cwd()];
  const plugins: PluginOption[] = [...(config.plugins ?? [])];
  if (!hasPlugin(plugins, 'infinite-canvas-collaboration')) {
    plugins.push(
      canvasCollaboration({
        boardPath: resolvedBoardPath,
        specsDir: resolvedSpecsDir,
        excludeStoryIds: options.excludeStoryIds,
        allowedOrigins: configuredAllowedOrigins,
      }),
    );
  }
  if (!hasPlugin(plugins, 'infinite-canvas-static-build')) {
    plugins.push(canvasStaticBuild(resolvedBoardPath, resolvedSpecsDir, options.staticExport));
  }
  return {
    ...config,
    resolve: {
      ...config.resolve,
      dedupe: [...new Set([...existingDedupe, ...dedupePackages])],
    },
    optimizeDeps: {
      ...config.optimizeDeps,
      include: [
        ...new Set([
          ...existingOptimizeInclude,
          'prosemirror-model',
          'prosemirror-state',
          'prosemirror-transform',
          'prosemirror-view',
          '@tiptap/pm/view',
          '@tiptap/pm/state',
          '@tiptap/pm/model',
          '@tiptap/y-tiptap',
        ]),
      ],
    },
    server: {
      ...config.server,
      ...(allowedHosts !== undefined ? { allowedHosts } : {}),
      fs: {
        ...config.server?.fs,
        allow: [...new Set([...existingAllow, packageRoot])],
      },
    },
    plugins,
  };
}
