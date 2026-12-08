import type { Plugin } from 'vite';
import {
  CANVAS_ASSET_URL_PREFIX,
  loadBoardFromDisk,
  readAssetFileSync,
  resolveBoardLayout,
} from './board-storage.ts';
import { boardFileToStaticData } from './static-svg.ts';
import type { StaticBoardData, StaticBounds, StaticExportMode } from './static-types.ts';

type AnyRecord = Record<string, unknown>;

export interface RenderedPageSvg {
  svg?: string;
  svgDark?: string;
}

export interface PlaywrightExportDeps {
  renderPages?: (
    boardPath: string,
    data: StaticBoardData,
  ) => Promise<Record<string, RenderedPageSvg>>;
}

export function resolveStaticExportMode(
  configured?: StaticExportMode,
  envValue: string | undefined = process.env.CANVAS_STATIC_EXPORT,
): StaticExportMode {
  const raw = (envValue ?? configured ?? 'playwright').trim().toLowerCase();
  if (raw === 'playwright' || raw === 'fallback' || raw === 'skip') {
    return raw;
  }
  return 'playwright';
}

function isStoryEmbedRecord(record: AnyRecord): boolean {
  if (record.typeName !== 'shape' || record.type !== 'embed') return false;
  const props = record.props as AnyRecord | undefined;
  const url = typeof props?.url === 'string' ? props.url : '';
  return url.includes('/iframe.html') && url.includes('id=');
}

/**
 * Strips story embeds, spec cards, comment records, and bindings pointing to stripped shapes
 * so headless tldraw renders only canvas annotations (sections, notes, arrows, shapes, drawings, text, images).
 */
export function stripEmbedAndSpecRecords(store: Record<string, unknown>): Record<string, unknown> {
  const removedShapeIds = new Set<string>();
  for (const [id, raw] of Object.entries(store)) {
    if (!raw || typeof raw !== 'object') continue;
    const record = raw as AnyRecord;
    if (record.typeName === 'shape' && (record.type === 'spec' || isStoryEmbedRecord(record))) {
      removedShapeIds.add(id);
    }
  }

  const filtered: Record<string, unknown> = {};
  for (const [id, raw] of Object.entries(store)) {
    if (!raw || typeof raw !== 'object') continue;
    const record = raw as AnyRecord;
    const typeName = String(record.typeName ?? '');
    if (removedShapeIds.has(id)) continue;
    if (typeName.startsWith('comment')) continue;
    if (typeName === 'binding') {
      const fromId = String(record.fromId ?? '');
      const toId = String(record.toId ?? '');
      if (removedShapeIds.has(fromId) || removedShapeIds.has(toId)) continue;
    }
    filtered[id] = raw;
  }
  return filtered;
}

export function applyPlaywrightSvgs(
  data: StaticBoardData,
  rendered: Record<string, RenderedPageSvg>,
): StaticBoardData {
  return {
    ...data,
    pages: data.pages.map((page) => {
      const match = rendered[page.id];
      if (!match) return page;
      return {
        ...page,
        svg: match.svg ?? page.svg,
        ...(match.svgDark ? { svgDark: match.svgDark } : {}),
      };
    }),
  };
}

interface PlaywrightLike {
  chromium: {
    launch: (options: { headless: boolean }) => Promise<{
      newPage: (options?: { viewport?: { width: number; height: number } }) => Promise<{
        on?: (event: string, listener: (arg: unknown) => void) => void;
        goto: (url: string, options?: { waitUntil?: string }) => Promise<unknown>;
        waitForFunction: (
          fn: string,
          arg?: unknown,
          options?: { timeout?: number },
        ) => Promise<unknown>;
        evaluate: <T, Arg>(fn: (arg: Arg) => Promise<T> | T, arg: Arg) => Promise<T>;
      }>;
      close: () => Promise<void>;
    }>;
  };
}

async function loadPlaywright(): Promise<PlaywrightLike> {
  try {
    return (await import('playwright' as string)) as PlaywrightLike;
  } catch {
    try {
      return (await import('playwright-core' as string)) as PlaywrightLike;
    } catch {
      throw new Error(
        'Playwright is not installed. Install `playwright` (or `playwright-core`) as a devDependency, or set `staticExport: "fallback"`.',
      );
    }
  }
}

function createExportHarnessPlugin(recordsJson: string, assetsDir: string): Plugin {
  const htmlPath = '/__infinite_canvas_export__.html';
  const entryVirtualId = 'virtual:infinite-canvas-export-harness';
  const resolvedEntryId = `\0${entryVirtualId}`;

  return {
    name: 'infinite-canvas-playwright-export-harness',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url && req.url.startsWith(CANVAS_ASSET_URL_PREFIX)) {
          const rawFile = decodeURIComponent(
            req.url.split('?')[0].slice(CANVAS_ASSET_URL_PREFIX.length),
          );
          const asset = readAssetFileSync(assetsDir, rawFile);
          if (asset) {
            res.statusCode = 200;
            res.setHeader('Content-Type', asset.mimeType);
            res.end(asset.buffer);
            return;
          }
        }
        if (req.url === htmlPath) {
          const html = `<!doctype html>
<html>
  <head><meta charset="utf-8" /></head>
  <body style="margin:0;overflow:hidden;">
    <div id="root" style="width:1280px;height:800px;"></div>
    <script type="module" src="/@id/__x00__${entryVirtualId}"></script>
  </body>
</html>`;
          void server.transformIndexHtml(htmlPath, html).then((transformed) => {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(transformed);
          }, next);
          return;
        }
        next();
      });
    },
    resolveId(id) {
      if (id === entryVirtualId || id === resolvedEntryId) return resolvedEntryId;
      return null;
    },
    load(id) {
      if (id !== resolvedEntryId) return null;
      return `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Box, Tldraw } from 'tldraw';
import 'tldraw/tldraw.css';

const records = ${recordsJson};

function Harness() {
  return React.createElement(Tldraw, {
    onMount(editor) {
      try {
        editor.store.mergeRemoteChanges(() => {
          const existingDocIds = editor.store
            .allRecords()
            .filter(
              (r) =>
                r.typeName === 'page' ||
                r.typeName === 'shape' ||
                r.typeName === 'binding' ||
                r.typeName === 'asset',
            )
            .map((r) => r.id);
          if (existingDocIds.length > 0) {
            editor.store.remove(existingDocIds);
          }
          editor.store.put(records);
        });
        window.__IC_EXPORT_PAGES__ = async (pagesSpec) => {
          if (document.fonts && document.fonts.ready) {
            await document.fonts.ready;
          }
          const out = {};
          for (const pageSpec of pagesSpec) {
            editor.setCurrentPage(pageSpec.id);
            const shapeIds = [...editor.getCurrentPageShapeIds()];
            if (shapeIds.length === 0) {
              out[pageSpec.id] = { svg: '', svgDark: '' };
              continue;
            }
            const b = pageSpec.bounds;
            const box = new Box(b.minX, b.minY, b.width, b.height);
            const light = await editor.getSvgString(shapeIds, {
              bounds: box,
              padding: 0,
              background: false,
              darkMode: false,
            });
            const dark = await editor.getSvgString(shapeIds, {
              bounds: box,
              padding: 0,
              background: false,
              darkMode: true,
            });
            out[pageSpec.id] = {
              svg: light?.svg ?? '',
              svgDark: dark?.svg ?? '',
            };
          }
          return out;
        };
        window.__IC_EXPORT_READY__ = true;
      } catch (err) {
        window.__IC_EXPORT_ERROR__ = err instanceof Error ? err.message : String(err);
      }
    },
  });
}

createRoot(document.getElementById('root')).render(React.createElement(Harness));
`;
    },
  };
}

export async function renderBoardSvgsWithPlaywright(
  boardPath: string,
  data: StaticBoardData,
): Promise<Record<string, RenderedPageSvg>> {
  const pw = await loadPlaywright();
  const loaded = loadBoardFromDisk(boardPath);
  if (!loaded?.document?.store) {
    return {};
  }

  const strippedRecords = Object.values(
    stripEmbedAndSpecRecords(loaded.document.store as Record<string, unknown>),
  );

  const layout = resolveBoardLayout(boardPath);
  const { createServer } = await import('vite');
  const viteServer = await createServer({
    root: process.cwd(),
    configFile: false,
    logLevel: 'silent',
    server: {
      host: '127.0.0.1',
      port: 0,
      strictPort: false,
    },
    plugins: [createExportHarnessPlugin(JSON.stringify(strippedRecords), layout.assetsDir)],
  });

  let browser: Awaited<ReturnType<PlaywrightLike['chromium']['launch']>> | null = null;
  try {
    await viteServer.listen();
    const address = viteServer.httpServer?.address();
    if (!address || typeof address === 'string') {
      throw new Error('Could not bind ephemeral Vite server for static SVG export.');
    }
    const baseUrl = `http://127.0.0.1:${address.port}/__infinite_canvas_export__.html`;

    browser = await pw.chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const pageErrors: string[] = [];
    page.on?.('pageerror', (err) => {
      pageErrors.push(err instanceof Error ? err.message : String(err));
    });
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    try {
      await page.waitForFunction(
        'Boolean(window.__IC_EXPORT_READY__ || window.__IC_EXPORT_ERROR__)',
        undefined,
        { timeout: 30_000 },
      );
    } catch (waitErr) {
      if (pageErrors.length > 0) {
        throw new Error(`Browser pageerror: ${pageErrors.join('; ')}`);
      }
      throw waitErr;
    }

    const pagesSpec: { id: string; bounds: StaticBounds }[] = data.pages.map((p) => ({
      id: p.id,
      bounds: p.bounds,
    }));

    return await page.evaluate(async (spec: { id: string; bounds: StaticBounds }[]) => {
      const win = window as unknown as {
        __IC_EXPORT_ERROR__?: string;
        __IC_EXPORT_PAGES__?: (
          arg: { id: string; bounds: StaticBounds }[],
        ) => Promise<Record<string, RenderedPageSvg>>;
      };
      if (win.__IC_EXPORT_ERROR__) {
        throw new Error(win.__IC_EXPORT_ERROR__);
      }
      if (!win.__IC_EXPORT_PAGES__) {
        throw new Error('tldraw SVG export harness did not initialize.');
      }
      return win.__IC_EXPORT_PAGES__(spec);
    }, pagesSpec);
  } finally {
    await browser?.close().catch(() => undefined);
    await viteServer.close().catch(() => undefined);
  }
}

export async function exportStaticBoardData(
  boardPath: string,
  specsDir?: string,
  configuredMode?: StaticExportMode,
  deps: PlaywrightExportDeps = {},
): Promise<StaticBoardData> {
  const mode = resolveStaticExportMode(configuredMode);
  if (mode === 'skip') {
    return { pages: [], skipped: true };
  }

  const fallbackData = boardFileToStaticData(boardPath, specsDir);
  if (mode === 'fallback' || fallbackData.missingBoard || fallbackData.pages.length === 0) {
    return fallbackData;
  }

  const renderPages = deps.renderPages ?? renderBoardSvgsWithPlaywright;

  try {
    const rendered = await renderPages(boardPath, fallbackData);
    return applyPlaywrightSvgs(fallbackData, rendered);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      [
        `[infinite-canvas] Static SVG export with Playwright failed: ${reason}`,
        'Choose one of the following options:',
        '  1. Install Playwright & Chromium for exact tldraw SVGs (light & dark): `pnpm add -D playwright && pnpm exec playwright install chromium`',
        '  2. Set `staticExport: "fallback"` (or `CANVAS_STATIC_EXPORT=fallback`) to use the pure-Node SVG renderer (no browser needed, but approximate fonts, strokes, and text wrapping).',
        '  3. Set `staticExport: "skip"` (or `CANVAS_STATIC_EXPORT=skip`) to disable the canvas in static builds and display a placeholder message.',
      ].join('\n'),
    );
  }
}
