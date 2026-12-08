import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { b64Vecs } from '@tldraw/tlschema';
import { readSpecMarkdownFile } from './doc-sync.ts';
import type {
  StaticBoardData,
  StaticBoardPage,
  StaticBounds,
  StaticCommentThread,
  StaticOutlineItem,
  StaticSpecCard,
  StaticStoryFrame,
} from './static-types.ts';

type AnyRecord = Record<string, unknown>;

const LIGHT_COLORS: Record<string, { stroke: string; fill: string; note: string }> = {
  black: { stroke: '#1d1d1d', fill: '#e8e8e8', note: '#ffd966' },
  grey: { stroke: '#9fa8b2', fill: '#e8ebee', note: '#dfe3e8' },
  'light-violet': { stroke: '#e085f4', fill: '#f6dffb', note: '#f3d1fa' },
  violet: { stroke: '#ae3ec9', fill: '#ebd0f3', note: '#e2b5ee' },
  blue: { stroke: '#4465e9', fill: '#d6defb', note: '#c7d4fa' },
  'light-blue': { stroke: '#4ba1f1', fill: '#d8ebfc', note: '#c6e2fb' },
  yellow: { stroke: '#f1ac4b', fill: '#fcecd2', note: '#fde396' },
  orange: { stroke: '#e16919', fill: '#fadcc6', note: '#fbc79f' },
  green: { stroke: '#099268', fill: '#cdeee3', note: '#b2e6d4' },
  'light-green': { stroke: '#4cb05e', fill: '#d7f0dc', note: '#c3e9ca' },
  'light-red': { stroke: '#f87777', fill: '#fde0e0', note: '#fcc9c9' },
  red: { stroke: '#e03131', fill: '#f8d0d0', note: '#f6b8b8' },
  white: { stroke: '#ffffff', fill: '#ffffff', note: '#ffffff' },
};

const STROKE_WIDTHS: Record<string, number> = {
  s: 2,
  m: 3.5,
  l: 5,
  xl: 10,
};

const FONT_SIZES: Record<string, number> = {
  s: 18,
  m: 24,
  l: 36,
  xl: 44,
};

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getColor(name: unknown) {
  return LIGHT_COLORS[typeof name === 'string' ? name : 'black'] ?? LIGHT_COLORS.black;
}

function getStrokeWidth(size: unknown): number {
  return STROKE_WIDTHS[typeof size === 'string' ? size : 'm'] ?? 3.5;
}

function getDashArray(dash: unknown, strokeWidth: number): string {
  if (dash === 'dashed') return `${strokeWidth * 3} ${strokeWidth * 2}`;
  if (dash === 'dotted') return `${strokeWidth * 0.5} ${strokeWidth * 2}`;
  return '';
}

function extractRichText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const record = node as AnyRecord;
  if (typeof record.text === 'string') return record.text;
  if (!Array.isArray(record.content)) return '';
  return record.content
    .map((child) => {
      const text = extractRichText(child);
      if (child && typeof child === 'object' && (child as AnyRecord).type === 'paragraph') {
        return `${text}\n`;
      }
      return text;
    })
    .join('')
    .replace(/\n$/, '');
}

function extractShapeText(props: AnyRecord): string {
  if (props.richText) return extractRichText(props.richText);
  if (typeof props.text === 'string') return props.text;
  return '';
}

interface WorldTransform {
  x: number;
  y: number;
  rotation: number;
}

function resolveWorldTransform(
  shape: AnyRecord,
  shapesById: Map<string, AnyRecord>,
  pageId: string,
): WorldTransform | null {
  const chain: AnyRecord[] = [];
  const seen = new Set<string>();
  let current: AnyRecord | undefined = shape;
  while (current) {
    const id = String(current.id ?? '');
    if (seen.has(id)) return null;
    seen.add(id);
    chain.push(current);
    if (current.parentId === pageId) break;
    current = shapesById.get(String(current.parentId ?? ''));
    if (!current) return null;
  }
  let x = 0;
  let y = 0;
  let rotation = 0;
  for (let index = chain.length - 1; index >= 0; index -= 1) {
    const item = chain[index];
    const localX = typeof item.x === 'number' ? item.x : 0;
    const localY = typeof item.y === 'number' ? item.y : 0;
    const localRot = typeof item.rotation === 'number' ? item.rotation : 0;
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    x += localX * cos - localY * sin;
    y += localX * sin + localY * cos;
    rotation += localRot;
  }
  return { x, y, rotation };
}

function decodeSegmentPoints(segment: AnyRecord): { x: number; y: number }[] {
  if (typeof segment.path === 'string' && segment.path.length > 0) {
    try {
      return b64Vecs.decodePoints(segment.path).map((pt) => ({ x: pt.x, y: pt.y }));
    } catch {
      return [];
    }
  }
  if (Array.isArray(segment.points)) {
    return segment.points
      .filter((pt): pt is AnyRecord => Boolean(pt && typeof pt === 'object'))
      .map((pt) => ({
        x: typeof pt.x === 'number' ? pt.x : 0,
        y: typeof pt.y === 'number' ? pt.y : 0,
      }));
  }
  return [];
}

function wrapTextLines(text: string, maxCharsPerLine?: number): string[] {
  const rawLines = text.split('\n');
  if (!maxCharsPerLine || maxCharsPerLine <= 0) return rawLines;
  const wrapped: string[] = [];
  for (const rawLine of rawLines) {
    if (rawLine.length <= maxCharsPerLine) {
      wrapped.push(rawLine);
      continue;
    }
    const words = rawLine.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxCharsPerLine) {
        current += ` ${word}`;
      } else {
        wrapped.push(current);
        current = word;
      }
    }
    if (current) wrapped.push(current);
  }
  return wrapped;
}

function renderMultilineText(
  text: string,
  x: number,
  y: number,
  fontSize: number,
  color: string,
  anchor: 'start' | 'middle' = 'start',
  maxCharsPerLine?: number,
): string {
  const lines = wrapTextLines(text, maxCharsPerLine);
  const lineHeight = fontSize * 1.32;
  const startY = anchor === 'middle' ? y - ((lines.length - 1) * lineHeight) / 2 : y;
  return `<text x="${x}" y="${startY}" fill="${color}" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif" font-size="${fontSize}" text-anchor="${anchor}" dominant-baseline="central">${lines
    .map(
      (line, index) =>
        `<tspan x="${x}" dy="${index === 0 ? 0 : lineHeight}">${escapeXml(line || ' ')}</tspan>`,
    )
    .join('')}</text>`;
}

interface RenderedShape {
  svg: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function renderShapeToSvg(
  shape: AnyRecord,
  world: WorldTransform,
  assetsById: Map<string, AnyRecord>,
): RenderedShape | null {
  const type = String(shape.type ?? '');
  const props = (shape.props && typeof shape.props === 'object' ? shape.props : {}) as AnyRecord;
  const opacity = typeof shape.opacity === 'number' ? shape.opacity : 1;
  const deg = (world.rotation * 180) / Math.PI;
  const transform =
    Math.abs(deg) > 0.01
      ? `translate(${world.x}, ${world.y}) rotate(${deg})`
      : `translate(${world.x}, ${world.y})`;
  const palette = getColor(props.color);
  const strokeWidth = getStrokeWidth(props.size);
  const dashArray = getDashArray(props.dash, strokeWidth);
  const dashAttr = dashArray ? ` stroke-dasharray="${dashArray}"` : '';

  if (type === 'geo') {
    const w = typeof props.w === 'number' ? props.w : 100;
    const h = typeof props.h === 'number' ? props.h : 100;
    const geo = String(props.geo ?? 'rectangle');
    const fillMode = String(props.fill ?? 'none');
    const fill =
      fillMode === 'solid' ? palette.stroke : fillMode === 'none' ? 'none' : palette.fill;
    const stroke = palette.stroke;
    let body = '';
    if (geo === 'ellipse' || geo === 'oval') {
      body = `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"${dashAttr} />`;
    } else if (geo === 'diamond') {
      body = `<polygon points="${w / 2},0 ${w},${h / 2} ${w / 2},${h} 0,${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"${dashAttr} />`;
    } else if (geo === 'triangle') {
      body = `<polygon points="${w / 2},0 ${w},${h} 0,${h}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"${dashAttr} />`;
    } else {
      body = `<rect x="0" y="0" width="${w}" height="${h}" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"${dashAttr} />`;
    }
    const label = extractShapeText(props);
    const labelColor = fillMode === 'solid' ? '#ffffff' : palette.stroke;
    const labelSvg = label
      ? renderMultilineText(
          label,
          w / 2,
          h / 2,
          FONT_SIZES[String(props.size ?? 'm')] ?? 20,
          labelColor,
          'middle',
        )
      : '';
    return {
      svg: `<g transform="${transform}" opacity="${opacity}">${body}${labelSvg}</g>`,
      minX: world.x,
      minY: world.y,
      maxX: world.x + w,
      maxY: world.y + h,
    };
  }

  if (type === 'draw' || type === 'highlight') {
    const segments = Array.isArray(props.segments) ? props.segments : [];
    const paths: string[] = [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const seg of segments) {
      if (!seg || typeof seg !== 'object') continue;
      const pts = decodeSegmentPoints(seg as AnyRecord);
      if (!pts.length) continue;
      for (const pt of pts) {
        minX = Math.min(minX, world.x + pt.x);
        minY = Math.min(minY, world.y + pt.y);
        maxX = Math.max(maxX, world.x + pt.x);
        maxY = Math.max(maxY, world.y + pt.y);
      }
      const d = pts
        .map((pt, index) => `${index === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
        .join(' ');
      paths.push(
        `<path d="${d}" fill="none" stroke="${palette.stroke}" stroke-width="${
          type === 'highlight' ? strokeWidth * 4 : strokeWidth
        }" stroke-linecap="round" stroke-linejoin="round"${dashAttr} />`,
      );
    }
    if (!paths.length || !Number.isFinite(minX)) return null;
    const effectiveOpacity = type === 'highlight' ? opacity * 0.45 : opacity;
    return {
      svg: `<g transform="${transform}" opacity="${effectiveOpacity}">${paths.join('')}</g>`,
      minX,
      minY,
      maxX,
      maxY,
    };
  }

  if (type === 'arrow') {
    const start = (props.start as { x?: number; y?: number } | undefined) ?? { x: 0, y: 0 };
    const end = (props.end as { x?: number; y?: number } | undefined) ?? { x: 0, y: 0 };
    const sx = typeof start.x === 'number' ? start.x : 0;
    const sy = typeof start.y === 'number' ? start.y : 0;
    const ex = typeof end.x === 'number' ? end.x : 0;
    const ey = typeof end.y === 'number' ? end.y : 0;
    const bend = typeof props.bend === 'number' ? props.bend : 0;
    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2;
    const dx = ex - sx;
    const dy = ey - sy;
    const len = Math.hypot(dx, dy) || 1;
    const cx = mx - (dy / len) * bend;
    const cy = my + (dx / len) * bend;
    const d =
      Math.abs(bend) > 0.5
        ? `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`
        : `M ${sx} ${sy} L ${ex} ${ey}`;
    const angle = Math.atan2(
      ey - (Math.abs(bend) > 0.5 ? cy : sy),
      ex - (Math.abs(bend) > 0.5 ? cx : sx),
    );
    const headLen = 12 + strokeWidth;
    const arrowHead =
      props.arrowheadEnd !== 'none'
        ? `<path d="M ${ex - headLen * Math.cos(angle - 0.45)} ${ey - headLen * Math.sin(angle - 0.45)} L ${ex} ${ey} L ${ex - headLen * Math.cos(angle + 0.45)} ${ey - headLen * Math.sin(angle + 0.45)}" fill="none" stroke="${palette.stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" />`
        : '';
    const label = extractShapeText(props);
    const labelSvg = label
      ? renderMultilineText(label, mx, my - 12, 16, palette.stroke, 'middle')
      : '';
    return {
      svg: `<g transform="${transform}" opacity="${opacity}"><path d="${d}" fill="none" stroke="${palette.stroke}" stroke-width="${strokeWidth}" stroke-linecap="round"${dashAttr} />${arrowHead}${labelSvg}</g>`,
      minX: world.x + Math.min(sx, ex, cx),
      minY: world.y + Math.min(sy, ey, cy),
      maxX: world.x + Math.max(sx, ex, cx),
      maxY: world.y + Math.max(sy, ey, cy),
    };
  }

  if (type === 'line') {
    const pointsObj = (
      props.points && typeof props.points === 'object' ? props.points : {}
    ) as Record<string, { x?: number; y?: number; index?: string }>;
    const pts = Object.values(pointsObj)
      .sort((a, b) => String(a.index ?? '').localeCompare(String(b.index ?? '')))
      .map((pt) => ({
        x: typeof pt.x === 'number' ? pt.x : 0,
        y: typeof pt.y === 'number' ? pt.y : 0,
      }));
    if (pts.length < 2) return null;
    const d = pts.map((pt, index) => `${index === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');
    return {
      svg: `<g transform="${transform}" opacity="${opacity}"><path d="${d}" fill="none" stroke="${palette.stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${dashAttr} /></g>`,
      minX: world.x + Math.min(...pts.map((p) => p.x)),
      minY: world.y + Math.min(...pts.map((p) => p.y)),
      maxX: world.x + Math.max(...pts.map((p) => p.x)),
      maxY: world.y + Math.max(...pts.map((p) => p.y)),
    };
  }

  if (type === 'text') {
    const text = extractShapeText(props);
    if (!text) return null;
    const fontSize = FONT_SIZES[String(props.size ?? 'm')] ?? 24;
    const w = typeof props.w === 'number' ? props.w : Math.max(120, text.length * fontSize * 0.6);
    const lines = text.split('\n').length;
    return {
      svg: `<g transform="${transform}" opacity="${opacity}">${renderMultilineText(text, 0, fontSize / 2, fontSize, palette.stroke, 'start')}</g>`,
      minX: world.x,
      minY: world.y,
      maxX: world.x + w,
      maxY: world.y + lines * fontSize * 1.35,
    };
  }

  if (type === 'note') {
    const size = 200;
    const growY = typeof props.growY === 'number' ? props.growY : 0;
    const h = size + growY;
    const text = extractShapeText(props);
    return {
      svg: `<g transform="${transform}" opacity="${opacity}"><rect x="0" y="0" width="${size}" height="${h}" rx="6" fill="${palette.note}" stroke="rgba(0,0,0,0.12)" stroke-width="1" />${
        text ? renderMultilineText(text, size / 2, h / 2, 15, '#1d1d1d', 'middle', 20) : ''
      }</g>`,
      minX: world.x,
      minY: world.y,
      maxX: world.x + size,
      maxY: world.y + h,
    };
  }

  if (type === 'frame') {
    const w = typeof props.w === 'number' ? props.w : 400;
    const h = typeof props.h === 'number' ? props.h : 300;
    const name = typeof props.name === 'string' && props.name ? props.name : 'Frame';
    return {
      svg: `<g transform="${transform}" opacity="${opacity}"><text x="4" y="-10" fill="var(--ic-text-muted, #52525b)" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif" font-size="13" font-weight="600">${escapeXml(name)}</text><rect x="0" y="0" width="${w}" height="${h}" rx="10" fill="var(--ic-surface, rgba(128,128,128,0.08))" fill-opacity="0.55" stroke="var(--ic-border-strong, #a1a1aa)" stroke-width="1.5" /></g>`,
      minX: world.x,
      minY: world.y - 24,
      maxX: world.x + w,
      maxY: world.y + h,
    };
  }

  if (type === 'image') {
    const w = typeof props.w === 'number' ? props.w : 200;
    const h = typeof props.h === 'number' ? props.h : 200;
    const asset = assetsById.get(String(props.assetId ?? ''));
    const assetProps =
      asset && typeof asset.props === 'object' ? (asset.props as AnyRecord) : undefined;
    const src = typeof assetProps?.src === 'string' ? assetProps.src : '';
    if (!src) return null;
    return {
      svg: `<g transform="${transform}" opacity="${opacity}"><image href="${escapeXml(src)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" /></g>`,
      minX: world.x,
      minY: world.y,
      maxX: world.x + w,
      maxY: world.y + h,
    };
  }

  return null;
}

function resolveCommentPoint(
  anchor: AnyRecord | undefined,
  shapesById: Map<string, AnyRecord>,
  pageId: string,
): { x: number; y: number } | null {
  if (!anchor) return null;
  if (anchor.type === 'point' && typeof anchor.x === 'number' && typeof anchor.y === 'number') {
    return { x: anchor.x, y: anchor.y };
  }
  if (
    anchor.type === 'region' &&
    typeof anchor.x === 'number' &&
    typeof anchor.y === 'number' &&
    typeof anchor.w === 'number' &&
    typeof anchor.h === 'number'
  ) {
    const pinX = typeof anchor.pinX === 'number' ? anchor.pinX : 1;
    const pinY = typeof anchor.pinY === 'number' ? anchor.pinY : 1;
    return { x: anchor.x + anchor.w * pinX, y: anchor.y + anchor.h * pinY };
  }
  if (anchor.type === 'shape' && typeof anchor.shapeId === 'string') {
    const shape = shapesById.get(anchor.shapeId);
    if (!shape) return null;
    const world = resolveWorldTransform(shape, shapesById, pageId);
    if (!world) return null;
    const props = (shape.props && typeof shape.props === 'object' ? shape.props : {}) as AnyRecord;
    const w = typeof props.w === 'number' ? props.w : 0;
    const h = typeof props.h === 'number' ? props.h : 0;
    const rx = anchor.isPrecise && typeof anchor.x === 'number' ? anchor.x : 1;
    const ry = anchor.isPrecise && typeof anchor.y === 'number' ? anchor.y : 0;
    const cos = Math.cos(world.rotation);
    const sin = Math.sin(world.rotation);
    const lx = w * rx;
    const ly = h * ry;
    return { x: world.x + lx * cos - ly * sin, y: world.y + lx * sin + ly * cos };
  }
  return null;
}

export function boardStoreToStaticData(
  store: Record<string, unknown>,
  specsDir?: string,
): StaticBoardData {
  const records = Object.values(store).filter((r): r is AnyRecord =>
    Boolean(r && typeof r === 'object'),
  );
  const pages = records
    .filter((r) => r.typeName === 'page')
    .sort((a, b) => String(a.index ?? '').localeCompare(String(b.index ?? '')));

  const shapes = records.filter((r) => r.typeName === 'shape');
  const shapesById = new Map(shapes.map((s) => [String(s.id), s]));
  const assetsById = new Map(
    records.filter((r) => r.typeName === 'asset').map((a) => [String(a.id), a]),
  );
  const usersById = new Map(
    records.filter((r) => r.typeName === 'user').map((u) => [String(u.id), u]),
  );
  const threads = records.filter((r) => r.typeName === 'comment-thread' && !r.isDeleted);
  const comments = records.filter((r) => r.typeName === 'comment' && !r.isDeleted);

  const staticPages: StaticBoardPage[] = pages.map((page) => {
    const pageId = String(page.id);
    const pageName = typeof page.name === 'string' && page.name ? page.name : 'Page';
    const pageIndex = String(page.index ?? 'a1');

    const frames: StaticStoryFrame[] = [];
    const specs: StaticSpecCard[] = [];
    const svgParts: string[] = [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    const includeBounds = (x1: number, y1: number, x2: number, y2: number) => {
      minX = Math.min(minX, x1);
      minY = Math.min(minY, y1);
      maxX = Math.max(maxX, x2);
      maxY = Math.max(maxY, y2);
    };

    const pageShapes = shapes
      .map((shape) => ({ shape, world: resolveWorldTransform(shape, shapesById, pageId) }))
      .filter((entry): entry is { shape: AnyRecord; world: WorldTransform } => entry.world !== null)
      .sort((a, b) => String(a.shape.index ?? '').localeCompare(String(b.shape.index ?? '')));

    for (const { shape, world } of pageShapes) {
      if (shape.type === 'spec') {
        const props = (
          shape.props && typeof shape.props === 'object' ? shape.props : {}
        ) as AnyRecord;
        const w = typeof props.w === 'number' ? props.w : 560;
        const h = typeof props.h === 'number' ? props.h : 640;
        const title =
          typeof props.title === 'string' && props.title.trim()
            ? props.title.trim()
            : 'Untitled Spec';
        const file = typeof props.file === 'string' ? props.file : '';
        const docId = typeof props.docId === 'string' ? props.docId : String(shape.id);
        let markdown = typeof props.markdown === 'string' ? props.markdown : '';
        if (specsDir && file) {
          const fromDisk = readSpecMarkdownFile(specsDir, file);
          if (fromDisk !== null) markdown = fromDisk;
        }
        specs.push({
          id: String(shape.id),
          title,
          file,
          markdown,
          docId,
          x: world.x,
          y: world.y,
          w,
          h,
          rotation: world.rotation,
        });
        includeBounds(world.x, world.y - 28, world.x + w, world.y + h);
        continue;
      }
      if (shape.type === 'embed') {
        const props = (
          shape.props && typeof shape.props === 'object' ? shape.props : {}
        ) as AnyRecord;
        const urlText = typeof props.url === 'string' ? props.url : '';
        try {
          const parsed = new URL(urlText);
          const storyId = parsed.searchParams.get('id');
          if (parsed.pathname === '/iframe.html' && storyId && /^[a-z0-9-]+$/.test(storyId)) {
            const w = typeof props.w === 'number' ? props.w : 1100;
            const h = typeof props.h === 'number' ? props.h : 760;
            frames.push({
              id: String(shape.id),
              storyId,
              x: world.x,
              y: world.y,
              w,
              h,
              rotation: world.rotation,
            });
            includeBounds(world.x, world.y - 28, world.x + w, world.y + h);
            continue;
          }
        } catch {
          // Non-Storybook embed: skip in static build.
        }
        continue;
      }

      const rendered = renderShapeToSvg(shape, world, assetsById);
      if (rendered) {
        svgParts.push(rendered.svg);
        includeBounds(rendered.minX, rendered.minY, rendered.maxX, rendered.maxY);
      }
    }

    const pageComments: StaticCommentThread[] = [];
    for (const thread of threads) {
      if (thread.pageId !== pageId) continue;
      const point = resolveCommentPoint(thread.anchor as AnyRecord | undefined, shapesById, pageId);
      if (!point) continue;
      const messages = comments
        .filter((comment) => comment.threadId === thread.id)
        .sort(
          (a, b) =>
            (typeof a.createdAt === 'number' ? a.createdAt : 0) -
            (typeof b.createdAt === 'number' ? b.createdAt : 0),
        )
        .map((comment) => {
          const authorId = String(comment.authorId ?? '');
          const user = usersById.get(`user:${authorId}`);
          const userName = user && typeof user.name === 'string' ? user.name : '';
          return {
            id: String(comment.id),
            author: authorId === 'canvas-agent' ? 'Agent' : userName || 'Reviewer',
            text: extractRichText(comment.body),
            createdAt: typeof comment.createdAt === 'number' ? comment.createdAt : 0,
          };
        })
        .filter((msg) => msg.text.trim().length > 0);
      if (!messages.length) continue;
      const anchor = thread.anchor as AnyRecord | undefined;
      const anchorShapeId =
        anchor?.type === 'shape' && typeof anchor.shapeId === 'string' ? anchor.shapeId : undefined;
      pageComments.push({
        id: String(thread.id),
        x: point.x,
        y: point.y,
        resolved: Boolean(thread.resolved || thread.resolvedAt),
        anchorShapeId,
        messages,
      });
      includeBounds(point.x - 20, point.y - 20, point.x + 20, point.y + 20);
    }

    const worldByShapeId = new Map(
      pageShapes.map((entry) => [String(entry.shape.id), entry.world]),
    );
    const childrenByParent = new Map<string, AnyRecord[]>();
    for (const { shape } of pageShapes) {
      const parentId = String(shape.parentId ?? pageId);
      const list = childrenByParent.get(parentId) ?? [];
      list.push(shape);
      childrenByParent.set(parentId, list);
    }

    const buildOutline = (parentId: string): StaticOutlineItem[] => {
      const list = childrenByParent.get(parentId) ?? [];
      const items: StaticOutlineItem[] = [];
      for (const shape of list) {
        const id = String(shape.id);
        const world = worldByShapeId.get(id);
        if (!world) continue;
        const props = (
          shape.props && typeof shape.props === 'object' ? shape.props : {}
        ) as AnyRecord;
        if (shape.type === 'frame') {
          const w = typeof props.w === 'number' ? props.w : 400;
          const h = typeof props.h === 'number' ? props.h : 300;
          const label =
            typeof props.name === 'string' && props.name.trim() ? props.name.trim() : 'Section';
          items.push({
            id,
            kind: 'section',
            label,
            x: world.x,
            y: world.y,
            w,
            h,
            children: buildOutline(id),
          });
        } else if (shape.type === 'embed') {
          const urlText = typeof props.url === 'string' ? props.url : '';
          try {
            const parsed = new URL(urlText);
            const storyId = parsed.searchParams.get('id');
            if (parsed.pathname === '/iframe.html' && storyId && /^[a-z0-9-]+$/.test(storyId)) {
              const w = typeof props.w === 'number' ? props.w : 1100;
              const h = typeof props.h === 'number' ? props.h : 760;
              items.push({
                id,
                kind: 'story',
                label: storyId,
                storyId,
                x: world.x,
                y: world.y,
                w,
                h,
              });
            }
          } catch {
            // Skip non-Storybook embeds.
          }
        } else if (shape.type === 'spec') {
          const w = typeof props.w === 'number' ? props.w : 560;
          const h = typeof props.h === 'number' ? props.h : 640;
          const title =
            typeof props.title === 'string' && props.title.trim()
              ? props.title.trim()
              : 'Untitled Spec';
          items.push({
            id,
            kind: 'spec',
            label: title,
            x: world.x,
            y: world.y,
            w,
            h,
          });
        } else {
          const text = extractShapeText(props).replace(/\s+/g, ' ').trim();
          const w = typeof props.w === 'number' ? props.w : 200;
          const h =
            typeof props.h === 'number'
              ? props.h
              : shape.type === 'note'
                ? 200 + (typeof props.growY === 'number' ? props.growY : 0)
                : 120;
          items.push({
            id,
            kind: shape.type === 'note' ? 'note' : 'annotation',
            label:
              text.slice(0, 48) ||
              String(shape.type ?? 'Shape')
                .charAt(0)
                .toUpperCase() + String(shape.type ?? 'Shape').slice(1),
            x: world.x,
            y: world.y,
            w,
            h,
            children: shape.type === 'group' ? buildOutline(id) : undefined,
          });
        }
      }
      return items;
    };

    const outline = buildOutline(pageId);

    const bounds: StaticBounds = Number.isFinite(minX)
      ? {
          minX: minX - 80,
          minY: minY - 80,
          width: Math.max(400, maxX - minX + 160),
          height: Math.max(300, maxY - minY + 160),
        }
      : { minX: 0, minY: 0, width: 1200, height: 800 };

    const svg = svgParts.length
      ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}" width="${bounds.width}" height="${bounds.height}">${svgParts.join('')}</svg>`
      : '';

    return {
      id: pageId,
      name: pageName,
      index: pageIndex,
      bounds,
      svg,
      frames,
      specs,
      outline,
      comments: pageComments,
    };
  });

  return { pages: staticPages };
}

export function boardFileToStaticData(boardPath: string, specsDir?: string): StaticBoardData {
  try {
    const raw = readFileSync(boardPath, 'utf8');
    const parsed = JSON.parse(raw) as {
      formatVersion?: number;
      document?: { store?: Record<string, unknown> };
    };
    if (parsed?.formatVersion === 1 && parsed.document?.store) {
      const resolvedSpecsDir = specsDir ?? resolve(dirname(boardPath), 'specs');
      return boardStoreToStaticData(parsed.document.store, resolvedSpecsDir);
    }
  } catch {
    // Missing or unreadable board file at build time: return empty static data.
  }
  return { pages: [], missingBoard: true };
}
