import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { exportStaticBoardData } from './static-playwright.ts';
import type { StaticExportMode } from './static-types.ts';

const VIRTUAL_DATA_ID = 'virtual:infinite-canvas-static-data';
const RESOLVED_VIRTUAL_DATA_ID = `\0${VIRTUAL_DATA_ID}`;

const currentDir = dirname(fileURLToPath(import.meta.url));
const staticCanvasPath = resolve(currentDir, 'StaticCanvas.js');
const devCanvasJsPath = resolve(currentDir, 'Canvas.js');
const devCanvasTsxPath = resolve(currentDir, '../src/Canvas.tsx');

export function canvasStaticBuild(
  boardPath: string,
  specsDir?: string,
  staticExport?: StaticExportMode,
): Plugin {
  return {
    name: 'infinite-canvas-static-build',
    apply: 'build',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === VIRTUAL_DATA_ID) {
        return RESOLVED_VIRTUAL_DATA_ID;
      }
      if (source === 'storybook-addon-infinite-canvas/canvas') {
        return staticCanvasPath;
      }
      if (importer && (source.endsWith('/Canvas.js') || source.endsWith('/Canvas.tsx'))) {
        const resolved = resolve(dirname(importer), source);
        if (resolved === devCanvasJsPath || resolved === devCanvasTsxPath) {
          return staticCanvasPath;
        }
      }
      return null;
    },
    async load(id) {
      if (id === RESOLVED_VIRTUAL_DATA_ID) {
        const data = await exportStaticBoardData(boardPath, specsDir, staticExport);
        return `export default ${JSON.stringify(data)};`;
      }
      return null;
    },
  };
}
