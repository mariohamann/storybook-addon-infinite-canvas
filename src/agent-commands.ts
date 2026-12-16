import {
  createBindingId,
  createComment,
  createCommentThread,
  createShapeId,
  PageRecordType,
  type TLCommentThread,
  type TLPageId,
  type TLRecord,
  type TLRichText,
  type TLShape,
  type TLShapeId,
} from '@tldraw/tlschema';
import { getIndexAbove, type IndexKey } from '@tldraw/utils';
import { collectStoreValidationErrors } from './board-storage.ts';
import { listCommentContexts } from './comment-context.ts';
import { buildCanvasDeepLink } from './deep-link.ts';
import { readSpecMarkdownFile, writeSpecMarkdownFile } from './doc-sync.ts';
import {
  formatCommentWithQuote,
  markdownToRichText,
  richTextToPlainText,
  slugifySpecFile,
} from './markdown.ts';
import { createCanvasTLSchema } from './spec-shape.ts';
import { parseStoryIdFromUrl, storyEmbedUrl } from './story-catalog.ts';
import { roomToStoreSnapshot } from './sync-snapshot.ts';
import type { openCanvasRoom } from './sync-room.ts';

type CanvasRoom = Awaited<ReturnType<typeof openCanvasRoom>>;
type StoryEntry = { id: string; title: string; name: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteCoord(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1_000_000;
}

function extractPlainText(props: Record<string, unknown>): string {
  if (typeof props.text === 'string') return props.text;
  if (props.richText && typeof props.richText === 'object') {
    return richTextToPlainText(props.richText);
  }
  return '';
}

const NOTE_LABEL_FONT_SIZES: Record<string, number> = {
  s: 18,
  m: 22,
  l: 26,
  xl: 32,
};

/**
 * Mirrors tldraw's NoteShapeUtil.measureNoteLabelSize in headless Node:
 * shrinks `fontSizeAdjustment` toward 14px if a word would overflow the 168px
 * inner width, and computes `growY` so multi-line sticky notes expand vertically.
 */
export function estimateNoteSizeAdjustments(
  plainText: string,
  size: string,
): { fontSizeAdjustment: number; growY: number } {
  const baseFontSize = NOTE_LABEL_FONT_SIZES[size] ?? NOTE_LABEL_FONT_SIZES.s;
  const innerWidth = 168; // 200px note width - 2 * 16px label padding
  const noteHeight = 200;
  const paddingY = 32;
  const lineHeight = 1.35;
  const charWidthRatio = 0.56;

  const words = plainText.split(/\s+/).filter(Boolean);
  const longestWord = words.reduce((max, w) => Math.max(max, w.length), 0);

  let fontSize = baseFontSize;
  while (fontSize > 14 && longestWord * fontSize * charWidthRatio > innerWidth) {
    fontSize -= 1;
  }
  const fontSizeAdjustment = fontSize === baseFontSize ? 1 : fontSize / baseFontSize;

  const charsPerLine = Math.max(8, Math.floor(innerWidth / (fontSize * charWidthRatio)));
  const paragraphs = plainText.split('\n');
  let totalLines = 0;
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      totalLines += 1;
      continue;
    }
    let lineLen = 0;
    let lines = 1;
    for (const word of trimmed.split(/\s+/)) {
      if (lineLen === 0) {
        lineLen = word.length;
      } else if (lineLen + 1 + word.length <= charsPerLine) {
        lineLen += 1 + word.length;
      } else {
        lines += 1;
        lineLen = word.length;
      }
    }
    totalLines += lines;
  }

  const labelHeight = totalLines * fontSize * lineHeight + paddingY;
  const growY = Math.max(0, Math.ceil(labelHeight - noteHeight));
  return { fontSizeAdjustment, growY };
}

function shapeBelongsToPage(
  shapeId: string,
  pageId: string,
  shapesById: Map<string, TLShape>,
): boolean {
  let current = shapesById.get(shapeId);
  const seen = new Set<string>();
  while (current && current.parentId !== pageId && !seen.has(current.id)) {
    seen.add(current.id);
    current = shapesById.get(current.parentId);
  }
  return Boolean(current && current.parentId === pageId);
}

export async function executeCanvasCommand(
  room: CanvasRoom,
  stories: StoryEntry[],
  input: unknown,
  options?: { specsDir?: string },
) {
  if (!isRecord(input) || typeof input.operation !== 'string') {
    throw new Error('A Canvas operation is required.');
  }
  const snapshot = room.storage.getSnapshot();
  if (input.operation === 'comments.list') {
    return listCommentContexts(snapshot, stories);
  }
  if (input.operation === 'board.validate') {
    const store = roomToStoreSnapshot(snapshot).store as Record<string, unknown>;
    const errors = collectStoreValidationErrors(store);
    return { ok: errors.length === 0, recordCount: Object.keys(store).length, errors };
  }
  if (input.operation === 'link.build') {
    const baseUrl =
      typeof input.baseUrl === 'string' && input.baseUrl.trim()
        ? input.baseUrl.trim()
        : '/?path=/story/workspace-canvas--board';
    const shapeIds = Array.isArray(input.shapeIds)
      ? input.shapeIds.filter((id): id is string => typeof id === 'string' && Boolean(id.trim()))
      : typeof input.shapeId === 'string' && input.shapeId.trim()
        ? [input.shapeId.trim()]
        : undefined;
    const url = buildCanvasDeepLink(baseUrl, {
      pageId: typeof input.pageId === 'string' ? input.pageId : undefined,
      shapeIds,
      threadId: typeof input.threadId === 'string' ? input.threadId : undefined,
    });
    return { url };
  }

  const records = snapshot.documents.map(({ state }) => state);
  const shapeRecords = records.filter((record): record is TLShape => record.typeName === 'shape');
  const shapesById = new Map<string, TLShape>(shapeRecords.map((shape) => [shape.id, shape]));

  if (input.operation === 'pages.list') {
    return records.filter((record) => record.typeName === 'page');
  }
  if (input.operation === 'page.get') {
    const page = records.find((record) => record.id === input.pageId && record.typeName === 'page');
    if (!page) throw new Error('The requested page does not exist.');
    const pageShapes = shapeRecords
      .filter((shape) => shapeBelongsToPage(shape.id, page.id, shapesById))
      .map((shape) => {
        const props = shape.props as Record<string, unknown>;
        const storyId =
          shape.type === 'embed' && typeof props.url === 'string'
            ? (parseStoryIdFromUrl(props.url) ?? undefined)
            : undefined;
        return {
          id: shape.id,
          type: shape.type,
          parentId: shape.parentId,
          x: shape.x,
          y: shape.y,
          ...(typeof props.w === 'number' ? { width: props.w } : {}),
          ...(typeof props.h === 'number' ? { height: props.h } : {}),
          ...(typeof props.name === 'string' && props.name ? { name: props.name } : {}),
          ...(typeof props.title === 'string' && props.title ? { title: props.title } : {}),
          ...(typeof props.file === 'string' && props.file ? { file: props.file } : {}),
          ...(storyId ? { storyId } : {}),
          ...(extractPlainText(props) ? { text: extractPlainText(props) } : {}),
        };
      });
    const pageComments = listCommentContexts(snapshot, stories).filter(
      (thread) => thread.pageId === page.id,
    );
    return { page, shapes: pageShapes, comments: pageComments };
  }
  if (input.operation === 'frames.list') {
    return shapeRecords.flatMap((record) => {
      if (record.type !== 'embed') return [];
      const storyId = parseStoryIdFromUrl(record.props.url);
      const story = storyId ? stories.find((entry) => entry.id === storyId) : undefined;
      if (!story) return [];
      return [
        {
          id: record.id,
          parentId: record.parentId,
          x: record.x,
          y: record.y,
          width: record.props.w,
          height: record.props.h,
          story,
        },
      ];
    });
  }

  if (room.getSaveError()) throw new Error('The Canvas room cannot save changes.');
  const schema = createCanvasTLSchema();

  if (input.operation === 'page.create') {
    if (typeof input.name !== 'string' || !input.name.trim() || input.name.length > 120) {
      throw new Error('Provide a page name of at most 120 characters.');
    }
    const pages = records.filter((record) => record.typeName === 'page');
    const lastIndex = pages
      .map((p) => (p as unknown as { index: IndexKey }).index)
      .sort()
      .at(-1);
    const page = PageRecordType.create({
      name: input.name.trim(),
      index: lastIndex ? getIndexAbove(lastIndex) : ('a1' as IndexKey),
    });
    schema.validateRecord(null as never, page, 'initialize', null);
    room.storage.transaction((transaction) => transaction.set(page.id, page));
    await room.flush();
    return { pageId: page.id, name: page.name };
  }

  if (input.operation === 'page.rename') {
    const page = records.find((record) => record.id === input.pageId && record.typeName === 'page');
    if (!page) throw new Error('The requested page does not exist.');
    if (typeof input.name !== 'string' || !input.name.trim() || input.name.length > 120) {
      throw new Error('Provide a page name of at most 120 characters.');
    }
    const updated = { ...page, name: input.name.trim() } as TLRecord;
    schema.validateRecord(null as never, updated, 'initialize', null);
    room.storage.transaction((transaction) => transaction.set(page.id, updated));
    await room.flush();
    return { pageId: page.id, name: input.name.trim() };
  }

  if (input.operation === 'page.delete') {
    const pages = records.filter((record) => record.typeName === 'page');
    const page = pages.find((record) => record.id === input.pageId);
    if (!page) throw new Error('The requested page does not exist.');
    if (pages.length <= 1) throw new Error('Cannot delete the only page on the Canvas.');
    const toDelete = new Set<string>([page.id]);
    for (const shape of shapeRecords) {
      if (shapeBelongsToPage(shape.id, page.id, shapesById)) toDelete.add(shape.id);
    }
    for (const record of records) {
      if (
        (record.typeName === 'comment-thread' || record.typeName === 'comment') &&
        (record as { pageId?: string }).pageId === page.id
      ) {
        toDelete.add(record.id);
      } else if (record.typeName === 'binding') {
        const b = record as { fromId?: string; toId?: string };
        if ((b.fromId && toDelete.has(b.fromId)) || (b.toId && toDelete.has(b.toId))) {
          toDelete.add(record.id);
        }
      }
    }
    room.storage.transaction((transaction) => {
      for (const id of toDelete) transaction.delete(id);
    });
    await room.flush();
    return { deletedPageId: page.id, deletedRecords: toDelete.size };
  }

  if (
    input.operation === 'comment.reply' ||
    input.operation === 'comment.resolve' ||
    input.operation === 'comment.reopen' ||
    input.operation === 'comment.delete'
  ) {
    const thread = records.find(
      (record) => record.id === input.threadId && record.typeName === 'comment-thread',
    ) as unknown as TLCommentThread | undefined;
    if (!thread || thread.isDeleted) throw new Error('The comment thread does not exist.');
    if (input.operation === 'comment.delete') {
      const updated = { ...thread, isDeleted: true } as unknown as TLRecord;
      schema.validateRecord(null as never, updated, 'initialize', null);
      room.storage.transaction((transaction) => transaction.set(thread.id, updated));
      await room.flush();
      return { threadId: thread.id, deleted: true };
    }
    if (input.operation === 'comment.reply') {
      if (typeof input.text !== 'string' || !input.text.trim() || input.text.length > 10_000) {
        throw new Error('Provide a reply of at most 10,000 characters.');
      }
      const comment = createComment({
        pageId: thread.pageId,
        threadId: thread.id,
        authorId: 'canvas-agent',
        body: markdownToRichText(input.text.trim()) as unknown as TLRichText,
      });
      schema.validateRecord(null as never, comment as unknown as TLRecord, 'initialize', null);
      room.storage.transaction((transaction) =>
        transaction.set(comment.id, comment as unknown as TLRecord),
      );
      await room.flush();
      return { commentId: comment.id, threadId: thread.id };
    }
    const resolved =
      input.operation === 'comment.resolve' ? { at: Date.now(), by: 'canvas-agent' } : null;
    const updated = { ...thread, resolved } as unknown as TLRecord;
    schema.validateRecord(null as never, updated, 'initialize', null);
    room.storage.transaction((transaction) => transaction.set(thread.id, updated));
    await room.flush();
    return { threadId: thread.id, resolved };
  }

  if (input.operation === 'shape.add') {
    const page = records.find((record) => record.id === input.pageId && record.typeName === 'page');
    if (!page || !isFiniteCoord(input.x) || !isFiniteCoord(input.y)) {
      throw new Error('Provide an existing page and valid coordinates.');
    }
    const siblings = shapeRecords.filter((record) => record.parentId === page.id);
    const lastIndex = siblings
      .map((shape) => shape.index)
      .sort()
      .at(-1);
    const index = lastIndex ? getIndexAbove(lastIndex) : ('a1' as IndexKey);
    const kind = input.kind;
    let created: TLRecord;
    const extraRecords: TLRecord[] = [];

    if (kind === 'section') {
      const w = typeof input.width === 'number' && input.width >= 100 ? input.width : 800;
      const h = typeof input.height === 'number' && input.height >= 100 ? input.height : 600;
      created = schema.types.shape.create({
        id: createShapeId(),
        type: 'frame',
        parentId: page.id as TLPageId,
        index,
        x: input.x,
        y: input.y,
        props: {
          w,
          h,
          name: typeof input.name === 'string' ? input.name.trim() : 'Section',
          color: typeof input.color === 'string' ? input.color : 'black',
        },
      });
    } else if (kind === 'geo') {
      const w = typeof input.width === 'number' && input.width >= 20 ? input.width : 280;
      const h = typeof input.height === 'number' && input.height >= 20 ? input.height : 136;
      created = schema.types.shape.create({
        id: createShapeId(),
        type: 'geo',
        parentId: page.id as TLPageId,
        index,
        x: input.x,
        y: input.y,
        props: {
          geo: typeof input.geo === 'string' ? input.geo : 'rectangle',
          w,
          h,
          color: typeof input.color === 'string' ? input.color : 'black',
          labelColor: 'black',
          fill: typeof input.fill === 'string' ? input.fill : 'semi',
          dash: typeof input.dash === 'string' ? input.dash : 'draw',
          size: typeof input.size === 'string' ? input.size : 's',
          font: typeof input.font === 'string' ? input.font : 'sans',
          align: 'start',
          verticalAlign: 'middle',
          growY: 0,
          url: '',
          scale: 1,
          flipX: false,
          flipY: false,
          richText: markdownToRichText(
            typeof input.text === 'string' ? input.text.trim() : '',
          ) as unknown as TLRichText,
        },
      });
    } else if (kind === 'note') {
      if (typeof input.text !== 'string' || !input.text.trim()) {
        throw new Error('Provide note text.');
      }
      const noteSize = typeof input.size === 'string' ? input.size : 's';
      const noteRichText = markdownToRichText(input.text.trim()) as unknown as TLRichText;
      const { fontSizeAdjustment, growY } = estimateNoteSizeAdjustments(
        richTextToPlainText(noteRichText),
        noteSize,
      );
      created = schema.types.shape.create({
        id: createShapeId(),
        type: 'note',
        parentId: page.id as TLPageId,
        index,
        x: input.x,
        y: input.y,
        props: {
          color: typeof input.color === 'string' ? input.color : 'yellow',
          labelColor: 'black',
          size: noteSize,
          font: typeof input.font === 'string' ? input.font : 'draw',
          fontSizeAdjustment,
          align: 'middle',
          verticalAlign: 'middle',
          growY,
          url: '',
          scale: 1,
          textLastEditedBy: null,
          richText: noteRichText,
        },
      });
    } else if (kind === 'arrow') {
      const dx = isFiniteCoord(input.dx) ? input.dx : 160;
      const dy = isFiniteCoord(input.dy) ? input.dy : 0;
      const color = typeof input.color === 'string' ? input.color : 'blue';
      const arrowId = createShapeId();
      created = schema.types.shape.create({
        id: arrowId,
        type: 'arrow',
        parentId: page.id as TLPageId,
        index,
        x: input.x,
        y: input.y,
        props: {
          kind: input.arrowKind === 'elbow' ? 'elbow' : 'arc',
          elbowMidPoint: 0.5,
          dash: typeof input.dash === 'string' ? input.dash : 'draw',
          size: typeof input.size === 'string' ? input.size : 'm',
          fill: typeof input.fill === 'string' ? input.fill : 'none',
          color,
          labelColor: color,
          bend: typeof input.bend === 'number' && Number.isFinite(input.bend) ? input.bend : 0,
          start: { x: 0, y: 0 },
          end: { x: dx, y: dy },
          arrowheadStart: typeof input.arrowheadStart === 'string' ? input.arrowheadStart : 'none',
          arrowheadEnd: typeof input.arrowheadEnd === 'string' ? input.arrowheadEnd : 'arrow',
          labelPosition: 0.5,
          font: typeof input.font === 'string' ? input.font : 'draw',
          scale: 1,
          richText: markdownToRichText(
            typeof input.text === 'string' ? input.text.trim() : '',
          ) as unknown as TLRichText,
        },
      });
      const bindEndpoints: Array<{ terminal: 'start' | 'end'; targetId: unknown }> = [
        { terminal: 'start', targetId: input.fromShapeId },
        { terminal: 'end', targetId: input.toShapeId },
      ];
      for (const { terminal, targetId } of bindEndpoints) {
        if (typeof targetId !== 'string' || !targetId.trim()) continue;
        if (!shapeBelongsToPage(targetId, page.id, shapesById)) {
          throw new Error(`Binding target "${targetId}" must exist on the requested page.`);
        }
        const binding = schema.types.binding.create({
          id: createBindingId(),
          type: 'arrow',
          fromId: arrowId,
          toId: targetId as TLShapeId,
          props: {
            terminal,
            normalizedAnchor: { x: 0.5, y: 0.5 },
            isExact: false,
            isPrecise: false,
            snap: 'none',
          },
        });
        extraRecords.push(binding);
      }
    } else if (kind === 'text') {
      if (typeof input.text !== 'string' || !input.text.trim()) {
        throw new Error('Provide text content.');
      }
      created = schema.types.shape.create({
        id: createShapeId(),
        type: 'text',
        parentId: page.id as TLPageId,
        index,
        x: input.x,
        y: input.y,
        props: {
          color: typeof input.color === 'string' ? input.color : 'black',
          size: typeof input.size === 'string' ? input.size : 'm',
          font: typeof input.font === 'string' ? input.font : 'sans',
          textAlign: 'start',
          w: typeof input.width === 'number' && input.width >= 60 ? input.width : 400,
          scale: 1,
          autoSize: typeof input.width !== 'number',
          richText: markdownToRichText(input.text.trim()) as unknown as TLRichText,
        },
      });
    } else if (kind === 'spec') {
      const title =
        typeof input.title === 'string' && input.title.trim()
          ? input.title.trim()
          : 'Untitled Spec';
      const shapeId = createShapeId();
      const file =
        typeof input.file === 'string' && input.file.trim()
          ? input.file.trim()
          : slugifySpecFile(title, shapeId);
      const docId = `spec-${shapeId.replace(/^shape:/, '')}`;
      let markdown = '';
      if (typeof input.markdown === 'string') {
        markdown = input.markdown;
        if (options?.specsDir) {
          writeSpecMarkdownFile(options.specsDir, file, markdown);
        }
      } else if (options?.specsDir) {
        const fromDisk = readSpecMarkdownFile(options.specsDir, file);
        if (fromDisk !== null) markdown = fromDisk;
      }
      created = schema.types.shape.create({
        id: shapeId,
        type: 'spec' as 'embed',
        parentId: page.id as TLPageId,
        index,
        x: input.x,
        y: input.y,
        props: {
          w: typeof input.width === 'number' && input.width >= 240 ? input.width : 520,
          h: typeof input.height === 'number' && input.height >= 200 ? input.height : 560,
          title,
          markdown,
          docId,
          file,
        } as never,
      });
    } else {
      throw new Error('Unsupported shape kind. Use section, geo, note, arrow, text, or spec.');
    }

    schema.validateRecord(null as never, created, 'initialize', null);
    for (const extra of extraRecords) {
      schema.validateRecord(null as never, extra, 'initialize', null);
    }
    room.storage.transaction((transaction) => {
      transaction.set(created.id, created);
      for (const extra of extraRecords) transaction.set(extra.id, extra);
    });
    await room.flush();
    return {
      shapeId: created.id,
      kind,
      ...(kind === 'spec' ? { file: ((created as TLShape).props as { file?: string }).file } : {}),
      ...(extraRecords.length ? { bindingIds: extraRecords.map((r) => r.id) } : {}),
    };
  }

  if (input.operation === 'shape.update') {
    const existing = shapeRecords.find((record) => record.id === input.shapeId);
    if (!existing) throw new Error('The shape does not exist.');
    if (input.x !== undefined && !isFiniteCoord(input.x)) {
      throw new Error('Provide a valid x coordinate.');
    }
    if (input.y !== undefined && !isFiniteCoord(input.y)) {
      throw new Error('Provide a valid y coordinate.');
    }
    const nextX = input.x !== undefined ? input.x : existing.x;
    const nextY = input.y !== undefined ? input.y : existing.y;
    const nextProps: Record<string, unknown> = { ...(existing.props as Record<string, unknown>) };
    const shapeType = existing.type as string;

    if (shapeType === 'spec') {
      if (typeof input.width === 'number' && Number.isFinite(input.width) && input.width >= 240) {
        nextProps.w = input.width;
      }
      if (
        typeof input.height === 'number' &&
        Number.isFinite(input.height) &&
        input.height >= 200
      ) {
        nextProps.h = input.height;
      }
      if (typeof input.title === 'string' && input.title.trim()) {
        nextProps.title = input.title.trim();
      }
      if (typeof input.file === 'string' && input.file.trim()) {
        nextProps.file = input.file.trim();
      }
      const targetFile = typeof nextProps.file === 'string' ? nextProps.file : '';
      if (typeof input.markdown === 'string') {
        nextProps.markdown = input.markdown;
        if (options?.specsDir && targetFile) {
          writeSpecMarkdownFile(options.specsDir, targetFile, input.markdown);
        }
      } else if (typeof input.file === 'string' && options?.specsDir && targetFile) {
        const fromDisk = readSpecMarkdownFile(options.specsDir, targetFile);
        if (fromDisk !== null) nextProps.markdown = fromDisk;
      }
    } else if (shapeType === 'frame') {
      if (typeof input.width === 'number' && Number.isFinite(input.width) && input.width >= 100) {
        nextProps.w = input.width;
      }
      if (
        typeof input.height === 'number' &&
        Number.isFinite(input.height) &&
        input.height >= 100
      ) {
        nextProps.h = input.height;
      }
      if (typeof input.name === 'string' && input.name.trim()) {
        nextProps.name = input.name.trim();
      }
      if (typeof input.color === 'string') nextProps.color = input.color;
    } else if (shapeType === 'note') {
      if (typeof input.color === 'string') nextProps.color = input.color;
      if (typeof input.size === 'string') nextProps.size = input.size;
      if (typeof input.font === 'string') nextProps.font = input.font;
      if (typeof input.text === 'string') {
        const noteRichText = markdownToRichText(input.text.trim()) as unknown as TLRichText;
        nextProps.richText = noteRichText;
      }
      if (typeof input.text === 'string' || typeof input.size === 'string') {
        const noteSize = typeof nextProps.size === 'string' ? nextProps.size : 's';
        const plain = extractPlainText(nextProps);
        const { fontSizeAdjustment, growY } = estimateNoteSizeAdjustments(plain, noteSize);
        nextProps.fontSizeAdjustment = fontSizeAdjustment;
        nextProps.growY = growY;
      }
    } else if (shapeType === 'text') {
      if (typeof input.color === 'string') nextProps.color = input.color;
      if (typeof input.size === 'string') nextProps.size = input.size;
      if (typeof input.font === 'string') nextProps.font = input.font;
      if (typeof input.width === 'number' && Number.isFinite(input.width) && input.width >= 60) {
        nextProps.w = input.width;
        nextProps.autoSize = false;
      }
      if (typeof input.text === 'string') {
        nextProps.richText = markdownToRichText(input.text.trim()) as unknown as TLRichText;
      }
    } else if (shapeType === 'geo') {
      if (typeof input.width === 'number' && Number.isFinite(input.width) && input.width >= 40) {
        nextProps.w = input.width;
      }
      if (typeof input.height === 'number' && Number.isFinite(input.height) && input.height >= 40) {
        nextProps.h = input.height;
      }
      if (typeof input.color === 'string') {
        nextProps.color = input.color;
        nextProps.labelColor = input.color;
      }
      if (typeof input.size === 'string') nextProps.size = input.size;
      if (typeof input.font === 'string') nextProps.font = input.font;
      if (typeof input.fill === 'string') nextProps.fill = input.fill;
      if (typeof input.dash === 'string') nextProps.dash = input.dash;
      if (typeof input.geo === 'string') nextProps.geo = input.geo;
      if (typeof input.text === 'string') {
        nextProps.richText = markdownToRichText(input.text.trim()) as unknown as TLRichText;
      }
    } else if (shapeType === 'arrow') {
      if (typeof input.color === 'string') {
        nextProps.color = input.color;
        nextProps.labelColor = input.color;
      }
      if (typeof input.size === 'string') nextProps.size = input.size;
      if (typeof input.font === 'string') nextProps.font = input.font;
      if (typeof input.fill === 'string') nextProps.fill = input.fill;
      if (typeof input.dash === 'string') nextProps.dash = input.dash;
      if (input.arrowKind === 'elbow' || input.arrowKind === 'arc') {
        nextProps.kind = input.arrowKind;
      }
      if (typeof input.arrowheadStart === 'string') nextProps.arrowheadStart = input.arrowheadStart;
      if (typeof input.arrowheadEnd === 'string') nextProps.arrowheadEnd = input.arrowheadEnd;
      if (typeof input.bend === 'number' && Number.isFinite(input.bend)) {
        nextProps.bend = input.bend;
      }
      if (isFiniteCoord(input.dx) || isFiniteCoord(input.dy)) {
        const prevEnd = (nextProps.end as { x?: number; y?: number } | undefined) ?? { x: 0, y: 0 };
        nextProps.end = {
          x: isFiniteCoord(input.dx) ? input.dx : (prevEnd.x ?? 0),
          y: isFiniteCoord(input.dy) ? input.dy : (prevEnd.y ?? 0),
        };
      }
      if (typeof input.text === 'string') {
        nextProps.richText = markdownToRichText(input.text.trim()) as unknown as TLRichText;
      }
    } else if (shapeType === 'embed') {
      if (typeof input.width === 'number' && Number.isFinite(input.width) && input.width >= 320) {
        nextProps.w = input.width;
      }
      if (
        typeof input.height === 'number' &&
        Number.isFinite(input.height) &&
        input.height >= 320
      ) {
        nextProps.h = input.height;
      }
    }

    const updated = { ...existing, x: nextX, y: nextY, props: nextProps } as TLRecord;
    schema.validateRecord(null as never, updated, 'initialize', null);
    room.storage.transaction((transaction) => transaction.set(existing.id, updated));
    await room.flush();
    return {
      shapeId: existing.id,
      type: existing.type,
      ...(shapeType === 'spec' ? { file: nextProps.file } : {}),
    };
  }

  if (input.operation === 'shape.delete') {
    const existing = shapeRecords.find((record) => record.id === input.shapeId);
    if (!existing) throw new Error('The shape does not exist.');
    const toDelete = new Set<string>([existing.id]);
    for (const candidate of shapeRecords) {
      if (shapeBelongsToPage(candidate.id, existing.id, shapesById)) {
        toDelete.add(candidate.id);
      }
    }
    const deletedThreadIds = new Set<string>();
    for (const record of records) {
      if (record.typeName === 'binding') {
        const b = record as { fromId?: string; toId?: string };
        if ((b.fromId && toDelete.has(b.fromId)) || (b.toId && toDelete.has(b.toId))) {
          toDelete.add(record.id);
        }
      } else if (record.typeName === 'comment-thread') {
        const thread = record as unknown as TLCommentThread;
        if (thread.anchor.type === 'shape' && toDelete.has(thread.anchor.shapeId)) {
          toDelete.add(record.id);
          deletedThreadIds.add(record.id);
        }
      }
    }
    if (deletedThreadIds.size > 0) {
      for (const record of records) {
        if (
          record.typeName === 'comment' &&
          deletedThreadIds.has((record as { threadId?: string }).threadId ?? '')
        ) {
          toDelete.add(record.id);
        }
      }
    }
    room.storage.transaction((transaction) => {
      for (const id of toDelete) transaction.delete(id);
    });
    await room.flush();
    return { deletedShapeId: existing.id, deletedRecords: toDelete.size };
  }

  if (input.operation === 'frame.add') {
    const page = records.find((record) => record.id === input.pageId && record.typeName === 'page');
    const story = stories.find((entry) => entry.id === input.storyId);
    if (
      !page ||
      !story ||
      !isFiniteCoord(input.x) ||
      !isFiniteCoord(input.y) ||
      typeof input.width !== 'number' ||
      typeof input.height !== 'number' ||
      !Number.isFinite(input.width) ||
      !Number.isFinite(input.height) ||
      input.width < 320 ||
      input.height < 320 ||
      input.width > 10_000 ||
      input.height > 10_000
    )
      throw new Error(
        'Provide an existing page and story, valid coordinates and frame dimensions.',
      );
    if (input.allowDuplicate !== true) {
      const duplicate = shapeRecords.find(
        (record) =>
          record.type === 'embed' &&
          shapeBelongsToPage(record.id, page.id, shapesById) &&
          parseStoryIdFromUrl(record.props.url) === story.id,
      );
      if (duplicate) {
        throw new Error(
          `Story "${story.id}" already exists on this page (${duplicate.id}). Pass allowDuplicate: true to insert another frame.`,
        );
      }
    }
    const siblings = shapeRecords.filter((record) => record.parentId === page.id);
    const lastIndex = siblings
      .map((shape) => shape.index)
      .sort()
      .at(-1);
    const frame = schema.types.shape.create({
      id: createShapeId(),
      type: 'embed',
      parentId: page.id as TLPageId,
      index: lastIndex ? getIndexAbove(lastIndex) : ('a1' as IndexKey),
      x: input.x,
      y: input.y,
      props: { url: storyEmbedUrl(story.id), w: input.width, h: input.height },
    });
    schema.validateRecord(null as never, frame, 'initialize', null);
    room.storage.transaction((transaction) => transaction.set(frame.id, frame));
    await room.flush();
    return { shapeId: frame.id, storyId: story.id };
  }
  if (input.operation === 'frame.update') {
    const frame = shapeRecords.find((record) => record.id === input.shapeId);
    if (!frame || frame.type !== 'embed') throw new Error('The story frame does not exist.');
    const storyId = parseStoryIdFromUrl(frame.props.url);
    if (!storyId || !stories.some((story) => story.id === storyId))
      throw new Error('The shape is not a registered Storybook frame.');
    if (
      !isFiniteCoord(input.x) ||
      !isFiniteCoord(input.y) ||
      typeof input.width !== 'number' ||
      typeof input.height !== 'number' ||
      !Number.isFinite(input.width) ||
      !Number.isFinite(input.height) ||
      input.width < 320 ||
      input.height < 320 ||
      input.width > 10_000 ||
      input.height > 10_000
    )
      throw new Error('Provide valid coordinates and frame dimensions.');
    const updated = {
      ...frame,
      x: input.x,
      y: input.y,
      props: { ...frame.props, w: input.width, h: input.height },
    };
    schema.validateRecord(null as never, updated, 'initialize', null);
    room.storage.transaction((transaction) => transaction.set(frame.id, updated));
    await room.flush();
    return { shapeId: frame.id, storyId };
  }
  if (input.operation !== 'comment.add') throw new Error('Unknown Canvas operation.');
  if (
    typeof input.pageId !== 'string' ||
    typeof input.shapeId !== 'string' ||
    typeof input.text !== 'string' ||
    !input.text.trim() ||
    input.text.length > 10_000 ||
    typeof input.x !== 'number' ||
    typeof input.y !== 'number' ||
    !Number.isFinite(input.x) ||
    !Number.isFinite(input.y) ||
    input.x < 0 ||
    input.x > 1 ||
    input.y < 0 ||
    input.y > 1
  ) {
    throw new Error('Provide a page, shape, comment and normalized position.');
  }
  const page = records.find((record) => record.id === input.pageId && record.typeName === 'page');
  if (!page || !shapeBelongsToPage(input.shapeId, input.pageId, shapesById)) {
    throw new Error('The shape must exist on the requested page.');
  }
  const pageId = input.pageId as TLPageId;
  const bodyText = formatCommentWithQuote(
    typeof input.quote === 'string' ? input.quote : null,
    input.text.trim(),
  );
  const thread = createCommentThread({
    pageId,
    anchor: {
      type: 'shape',
      shapeId: input.shapeId as TLShapeId,
      x: input.x,
      y: input.y,
      isPrecise: true,
    },
    createdBy: 'canvas-agent',
  });
  const comment = createComment({
    pageId,
    threadId: thread.id,
    authorId: 'canvas-agent',
    body: markdownToRichText(bodyText) as unknown as TLRichText,
  });
  schema.validateRecord(null as never, thread as unknown as TLRecord, 'initialize', null);
  schema.validateRecord(null as never, comment as unknown as TLRecord, 'initialize', null);
  room.storage.transaction((transaction) => {
    transaction.set(thread.id, thread as unknown as TLRecord);
    transaction.set(comment.id, comment as unknown as TLRecord);
  });
  await room.flush();
  return { threadId: thread.id, commentId: comment.id };
}
