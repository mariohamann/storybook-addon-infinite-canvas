import { createHash, randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import type { TLRecord, TLStoreSnapshot } from '@tldraw/tlschema';
import { createCanvasTLSchema } from './spec-shape.ts';
import { parseStoryIdFromUrl, storyEmbedUrl } from './story-catalog.ts';

export const LATEST_BOARD_FORMAT_VERSION = 2;

export interface BoardLayout {
  boardPath: string;
  manifestPath: string;
  pagesDir: string;
  specsDir: string;
}

export interface BoardManifestPageRef {
  id: string;
  file: string;
}

export interface BoardManifestV2 {
  formatVersion: 2;
  schema: TLStoreSnapshot['schema'];
  document: Record<string, unknown> | null;
  assets: Record<string, unknown>;
  globals?: Record<string, unknown>;
  pages: BoardManifestPageRef[];
}

export interface BoardPageFileV2 {
  page: Record<string, unknown>;
  records: Record<string, unknown>;
}

export interface LoadedBoard {
  document: TLStoreSnapshot;
  sourceVersion: number;
  migrated: boolean;
  /** Map of absolute file path -> exact serialized content read from disk, for external-edit detection. */
  fileContents: Map<string, string>;
}

export interface BoardValidationResult {
  ok: boolean;
  formatVersion: number;
  migrated: boolean;
  recordCount: number;
  pageCount: number;
  errors: { id: string; message: string }[];
}

type RawBoardEnvelope = {
  formatVersion: number;
  [key: string]: unknown;
};

type BoardMigrationFn = (
  raw: RawBoardEnvelope,
  layout: BoardLayout,
  fileContents: Map<string, string>,
) => RawBoardEnvelope;

/**
 * Deterministic runtime lock path in the user's cache directory (`~/.cache/storybook-addon-infinite-canvas`),
 * keyed by canonical board path. Keeps runtime `.lock` files out of Git repositories AND stays consistent
 * across terminals and IDE MCP subprocesses even when `TMPDIR` differs.
 */
export function boardLockPath(boardPath: string): string {
  const canonical = resolve(boardPath);
  const hash = createHash('sha256').update(canonical).digest('hex').slice(0, 20);
  const lockDir = join(homedir(), '.cache', 'storybook-addon-infinite-canvas');
  mkdirSync(lockDir, { recursive: true });
  return join(lockDir, `infinite-canvas-${hash}.lock`);
}

/**
 * Resolves manifest, pages directory, and default specs directory for either:
 * - a board directory (e.g. `demo/board` -> `demo/board/board.json` + `demo/board/pages/`),
 * - a `board.json` inside a board directory (`demo/board/board.json` -> `demo/board/pages/`), or
 * - a named `.json` file (`boards/infinite-canvas.json` -> `boards/infinite-canvas.pages/`).
 */
export function resolveBoardLayout(boardPath: string, specsDirOverride?: string): BoardLayout {
  const resolved = resolve(boardPath);
  let manifestPath: string;
  let pagesDir: string;
  let defaultSpecsDir: string;

  const isExistingDir = existsSync(resolved) && statSync(resolved).isDirectory();
  if (!isExistingDir && resolved.endsWith('.json')) {
    manifestPath = resolved;
    const base = basename(resolved);
    if (base === 'board.json') {
      pagesDir = join(dirname(resolved), 'pages');
      defaultSpecsDir = join(dirname(resolved), 'specs');
    } else {
      const stem = basename(resolved, '.json');
      pagesDir = join(dirname(resolved), `${stem}.pages`);
      defaultSpecsDir = join(dirname(resolved), 'specs');
    }
  } else {
    manifestPath = join(resolved, 'board.json');
    pagesDir = join(resolved, 'pages');
    defaultSpecsDir = join(resolved, 'specs');
  }

  return {
    boardPath: resolved,
    manifestPath,
    pagesDir,
    specsDir: specsDirOverride ? resolve(specsDirOverride) : defaultSpecsDir,
  };
}

function readOptionalSync(filePath: string): string | null {
  try {
    return readFileSync(filePath, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw error;
  }
}

function slugifyPageName(name: string, pageId: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  if (base) return base;
  const fallback = pageId
    .replace(/^page:/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return fallback || 'page';
}

function sortRecordMap(map: Record<string, unknown>): Record<string, unknown> {
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(map).sort()) {
    sorted[key] = map[key];
  }
  return sorted;
}

/**
 * Splits a `TLStoreSnapshot` into a v2 manifest (`board.json`) and 1 deterministic JSON file per page.
 */
export function snapshotToV2Files(document: TLStoreSnapshot): {
  manifest: BoardManifestV2;
  pages: Map<string, BoardPageFileV2>;
} {
  const store = document.store as unknown as Record<string, Record<string, unknown>>;
  let docRecord: Record<string, unknown> | null = null;
  const assets: Record<string, unknown> = {};
  const globals: Record<string, unknown> = {};
  const pageRecords: Record<string, unknown>[] = [];
  const shapesById = new Map<string, Record<string, unknown>>();

  for (const record of Object.values(store)) {
    if (!record || typeof record !== 'object') continue;
    const typeName = String(record.typeName ?? '');
    if (typeName === 'document') {
      docRecord = record;
    } else if (typeName === 'asset') {
      assets[String(record.id)] = record;
    } else if (typeName === 'page') {
      pageRecords.push(record);
    } else if (typeName === 'shape') {
      shapesById.set(String(record.id), record);
    }
  }

  pageRecords.sort(
    (a, b) =>
      String(a.index ?? '').localeCompare(String(b.index ?? '')) ||
      String(a.id ?? '').localeCompare(String(b.id ?? '')),
  );

  const pageIds = new Set(pageRecords.map((p) => String(p.id)));
  const recordsByPage = new Map<string, Record<string, unknown>>();
  for (const page of pageRecords) {
    recordsByPage.set(String(page.id), {});
  }

  const shapePageCache = new Map<string, string | null>();
  const resolveShapePage = (shapeId: string): string | null => {
    if (shapePageCache.has(shapeId)) return shapePageCache.get(shapeId)!;
    let current = shapesById.get(shapeId);
    const seen = new Set<string>();
    while (current && !seen.has(String(current.id))) {
      seen.add(String(current.id));
      const parentId = String(current.parentId ?? '');
      if (pageIds.has(parentId)) {
        shapePageCache.set(shapeId, parentId);
        return parentId;
      }
      current = shapesById.get(parentId);
    }
    shapePageCache.set(shapeId, null);
    return null;
  };

  for (const [id, record] of Object.entries(store)) {
    if (!record || typeof record !== 'object') continue;
    const typeName = String(record.typeName ?? '');
    if (typeName === 'document' || typeName === 'asset' || typeName === 'page') continue;

    let targetPageId: string | null = null;
    if (typeName === 'shape') {
      targetPageId = resolveShapePage(id);
    } else if (typeName === 'binding') {
      targetPageId =
        resolveShapePage(String(record.fromId ?? '')) ??
        resolveShapePage(String(record.toId ?? ''));
    } else if (typeof record.pageId === 'string' && pageIds.has(record.pageId)) {
      targetPageId = record.pageId;
    }

    if (targetPageId && recordsByPage.has(targetPageId)) {
      recordsByPage.get(targetPageId)![id] = record;
    } else {
      globals[id] = record;
    }
  }

  const usedFiles = new Set<string>();
  const manifestPages: BoardManifestPageRef[] = [];
  const pages = new Map<string, BoardPageFileV2>();

  for (const page of pageRecords) {
    const id = String(page.id);
    const name = typeof page.name === 'string' ? page.name : '';
    const baseSlug = slugifyPageName(name, id);
    let file = `${baseSlug}.json`;
    if (usedFiles.has(file)) {
      const suffix = createHash('sha256').update(id).digest('hex').slice(0, 6);
      file = `${baseSlug}-${suffix}.json`;
    }
    usedFiles.add(file);
    manifestPages.push({ id, file });
    pages.set(file, {
      page,
      records: sortRecordMap(recordsByPage.get(id) ?? {}),
    });
  }

  const sortedGlobals = sortRecordMap(globals);
  const manifest: BoardManifestV2 = {
    formatVersion: 2,
    schema: document.schema,
    document: docRecord,
    assets: sortRecordMap(assets),
    ...(Object.keys(sortedGlobals).length > 0 ? { globals: sortedGlobals } : {}),
    pages: manifestPages,
  };

  return { manifest, pages };
}

/**
 * Forward-only migration registry. Each entry migrates `version -> version + 1`.
 * When `LATEST_BOARD_FORMAT_VERSION` increases, add a pure migration step here.
 */
const BOARD_MIGRATIONS: Record<number, BoardMigrationFn> = {
  1: (raw) => {
    const doc = raw.document as TLStoreSnapshot | undefined;
    if (!doc || typeof doc !== 'object' || !('store' in doc) || !('schema' in doc)) {
      throw new Error('The saved Canvas board is invalid.');
    }
    // Normalize legacy host-bound Storybook embed URLs (`http://127.0.0.1:6006/iframe.html?...`)
    // to host-less relative URLs (`/iframe.html?...`) during v1 -> v2 migration.
    const normalizedStore: Record<string, unknown> = {};
    for (const [id, rec] of Object.entries(doc.store as unknown as Record<string, unknown>)) {
      if (
        rec &&
        typeof rec === 'object' &&
        (rec as { typeName?: string; type?: string }).typeName === 'shape' &&
        (rec as { type?: string }).type === 'embed'
      ) {
        const shape = rec as { props?: { url?: string } };
        const storyId =
          typeof shape.props?.url === 'string' ? parseStoryIdFromUrl(shape.props.url) : null;
        if (storyId && shape.props && !shape.props.url?.startsWith('/')) {
          normalizedStore[id] = {
            ...shape,
            props: { ...shape.props, url: storyEmbedUrl(storyId) },
          };
          continue;
        }
      }
      normalizedStore[id] = rec;
    }
    return {
      formatVersion: 2,
      __inMemoryDocument: { ...doc, store: normalizedStore } as unknown as TLStoreSnapshot,
    };
  },
};

function assembleV2Document(
  raw: RawBoardEnvelope,
  layout: BoardLayout,
  fileContents: Map<string, string>,
): TLStoreSnapshot {
  if (raw.__inMemoryDocument) {
    return raw.__inMemoryDocument as TLStoreSnapshot;
  }
  const manifest = raw as unknown as BoardManifestV2;
  if (!manifest.schema || !Array.isArray(manifest.pages)) {
    throw new Error('The saved Canvas board manifest is invalid.');
  }

  const store: Record<string, unknown> = {};
  if (manifest.document && typeof manifest.document === 'object' && 'id' in manifest.document) {
    store[String(manifest.document.id)] = manifest.document;
  }
  if (manifest.assets && typeof manifest.assets === 'object') {
    for (const [id, rec] of Object.entries(manifest.assets)) {
      store[id] = rec;
    }
  }
  if (manifest.globals && typeof manifest.globals === 'object') {
    for (const [id, rec] of Object.entries(manifest.globals)) {
      store[id] = rec;
    }
  }

  for (const ref of manifest.pages) {
    if (!ref || typeof ref.file !== 'string' || ref.file.includes('/') || ref.file.includes('..')) {
      throw new Error(`Invalid page reference in Canvas board manifest: ${String(ref?.file)}`);
    }
    const pageFilePath = join(layout.pagesDir, ref.file);
    const pageRaw = readOptionalSync(pageFilePath);
    if (pageRaw === null) {
      throw new Error(`Missing Canvas page file: ${ref.file}`);
    }
    fileContents.set(pageFilePath, pageRaw);
    const parsed = JSON.parse(pageRaw) as BoardPageFileV2;
    if (!parsed?.page || typeof parsed.page !== 'object' || !('id' in parsed.page)) {
      throw new Error(`Invalid Canvas page file: ${ref.file}`);
    }
    store[String(parsed.page.id)] = parsed.page;
    if (parsed.records && typeof parsed.records === 'object') {
      for (const [id, rec] of Object.entries(parsed.records)) {
        store[id] = rec;
      }
    }
  }

  return {
    schema: manifest.schema,
    store: store as TLStoreSnapshot['store'],
  };
}

/**
 * Reads a board from disk (supporting both v2 per-page folder format and legacy v1 single-file),
 * running sequential forward-only migrations in memory up to `LATEST_BOARD_FORMAT_VERSION`.
 * Returns `null` if the board does not exist yet.
 */
export function loadBoardFromDisk(boardPath: string): LoadedBoard | null {
  const layout = resolveBoardLayout(boardPath);
  const manifestRaw = readOptionalSync(layout.manifestPath);
  if (manifestRaw === null) return null;

  const fileContents = new Map<string, string>();
  fileContents.set(layout.manifestPath, manifestRaw);

  let raw: unknown;
  try {
    raw = JSON.parse(manifestRaw);
  } catch {
    throw new Error('The saved Canvas board is invalid.');
  }
  if (
    !raw ||
    typeof raw !== 'object' ||
    typeof (raw as RawBoardEnvelope).formatVersion !== 'number'
  ) {
    throw new Error('The saved Canvas board is invalid.');
  }

  let current = raw as RawBoardEnvelope;
  const sourceVersion = current.formatVersion;
  if (sourceVersion < 1 || sourceVersion > LATEST_BOARD_FORMAT_VERSION) {
    throw new Error(`Unsupported Canvas board formatVersion: ${sourceVersion}.`);
  }

  let migrated = false;
  while (current.formatVersion < LATEST_BOARD_FORMAT_VERSION) {
    const migrate = BOARD_MIGRATIONS[current.formatVersion];
    if (!migrate) {
      throw new Error(`No migration registered from board formatVersion ${current.formatVersion}.`);
    }
    current = migrate(current, layout, fileContents);
    migrated = true;
  }

  const document = assembleV2Document(current, layout, fileContents);
  return { document, sourceVersion, migrated, fileContents };
}

/**
 * Validates every record in a store snapshot against `createCanvasTLSchema()`.
 * Returns all errors (empty array when valid).
 */
export function collectStoreValidationErrors(
  store: Record<string, unknown>,
): { id: string; message: string }[] {
  const schema = createCanvasTLSchema();
  const errors: { id: string; message: string }[] = [];
  for (const [id, record] of Object.entries(store)) {
    try {
      schema.validateRecord(null as never, record as TLRecord, 'initialize', null);
    } catch (error) {
      errors.push({
        id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return errors;
}

export function assertValidBoardStore(store: Record<string, unknown>): void {
  const errors = collectStoreValidationErrors(store);
  if (errors.length > 0) {
    const preview = errors
      .slice(0, 5)
      .map((err) => `${err.id}: ${err.message}`)
      .join('; ');
    const suffix = errors.length > 5 ? ` (+${errors.length - 5} more)` : '';
    throw new Error(`Invalid Canvas board record(s): ${preview}${suffix}`);
  }
}

export function validateBoardAtPath(boardPath: string): BoardValidationResult {
  const loaded = loadBoardFromDisk(boardPath);
  if (!loaded) {
    throw new Error(`Canvas board not found at ${resolve(boardPath)}.`);
  }
  const store = loaded.document.store as Record<string, unknown>;
  const errors = collectStoreValidationErrors(store);
  const pageCount = Object.values(store).filter(
    (rec) => rec && typeof rec === 'object' && (rec as { typeName?: unknown }).typeName === 'page',
  ).length;
  return {
    ok: errors.length === 0,
    formatVersion: loaded.sourceVersion,
    migrated: loaded.migrated,
    recordCount: Object.keys(store).length,
    pageCount,
    errors,
  };
}

function writeAtomicSync(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${randomUUID()}.tmp`;
  let created = false;
  try {
    writeFileSync(tmpPath, content, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    created = true;
    renameSync(tmpPath, filePath);
    created = false;
  } finally {
    if (created) {
      try {
        unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup errors.
      }
    }
  }
}

/**
 * Writes a `TLStoreSnapshot` in v2 per-page folder format using incremental atomic writes:
 * only changed page files are rewritten, deleted page files are removed, and `board.json` is updated last.
 */
export function saveBoardV2Sync(
  boardPath: string,
  document: TLStoreSnapshot,
  previousContents?: Map<string, string>,
  maxTotalBytes = 10 * 1024 * 1024,
): Map<string, string> {
  const layout = resolveBoardLayout(boardPath);
  const { manifest, pages } = snapshotToV2Files(document);

  const nextFiles = new Map<string, string>();
  let totalBytes = 0;

  for (const [file, pageData] of pages.entries()) {
    const absPath = join(layout.pagesDir, file);
    const content = `${JSON.stringify(pageData, null, 2)}\n`;
    totalBytes += Buffer.byteLength(content);
    nextFiles.set(absPath, content);
  }

  const manifestContent = `${JSON.stringify(manifest, null, 2)}\n`;
  totalBytes += Buffer.byteLength(manifestContent);
  nextFiles.set(layout.manifestPath, manifestContent);

  if (totalBytes > maxTotalBytes) {
    throw new Error('The Canvas board exceeds 10 MB.');
  }

  // External-change check against all tracked files from the last load/save
  if (previousContents) {
    for (const [filePath, expected] of previousContents.entries()) {
      if (readOptionalSync(filePath) !== expected) {
        throw new Error('The Canvas board changed outside the active room.');
      }
    }
    if (previousContents.size === 0 && readOptionalSync(layout.manifestPath) !== null) {
      throw new Error('The Canvas board changed outside the active room.');
    }
  }

  mkdirSync(layout.pagesDir, { recursive: true });

  // 1. Write only new or changed page files first
  for (const [filePath, content] of nextFiles.entries()) {
    if (filePath === layout.manifestPath) continue;
    if (previousContents?.get(filePath) === content && existsSync(filePath)) continue;
    writeAtomicSync(filePath, content);
  }

  // 2. Atomically update manifest last so it never points to missing page files
  if (
    previousContents?.get(layout.manifestPath) !== manifestContent ||
    !existsSync(layout.manifestPath)
  ) {
    writeAtomicSync(layout.manifestPath, manifestContent);
  }

  // 3. Remove obsolete page files no longer referenced by manifest
  const activePageFiles = new Set(pages.keys());
  if (existsSync(layout.pagesDir)) {
    for (const entry of readdirSync(layout.pagesDir)) {
      if (!entry.endsWith('.json')) continue;
      if (!activePageFiles.has(entry)) {
        try {
          unlinkSync(join(layout.pagesDir, entry));
        } catch {
          // Ignore cleanup race.
        }
      }
    }
  }

  return nextFiles;
}
