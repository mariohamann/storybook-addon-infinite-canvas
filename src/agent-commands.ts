import {
  createComment,
  createCommentThread,
  createShapeId,
  createTLSchema,
  commentSchemaRecords,
  toRichText,
  type TLCommentThread,
  type TLPageId,
  type TLRecord,
  type TLShape,
  type TLShapeId,
} from '@tldraw/tlschema';
import { getIndexAbove, type IndexKey } from '@tldraw/utils';
import { listCommentContexts } from './comment-context.ts';
import type { openCanvasRoom } from './sync-room.ts';

type CanvasRoom = Awaited<ReturnType<typeof openCanvasRoom>>;
type StoryEntry = { id: string; title: string; name: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function executeCanvasCommand(
  room: CanvasRoom,
  stories: StoryEntry[],
  input: unknown,
) {
  if (!isRecord(input) || typeof input.operation !== 'string') {
    throw new Error('A Canvas operation is required.');
  }
  if (input.operation === 'comments.list') {
    return listCommentContexts(room.storage.getSnapshot(), stories);
  }
  const records = room.storage.getSnapshot().documents.map(({ state }) => state);
  const shapeRecords = records.filter((record): record is TLShape => record.typeName === 'shape');
  if (input.operation === 'pages.list') {
    return records.filter((record) => record.typeName === 'page');
  }
  if (input.operation === 'frames.list') {
    return shapeRecords.flatMap((record) => {
      if (record.type !== 'embed') return [];
      try {
        const url = new URL(record.props.url);
        const story = stories.find((entry) => entry.id === url.searchParams.get('id'));
        if (url.pathname !== '/iframe.html' || !story) return [];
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
      } catch {
        return [];
      }
    });
  }
  if (room.getSaveError()) throw new Error('The Canvas room cannot save changes.');
  if (
    input.operation === 'comment.reply' ||
    input.operation === 'comment.resolve' ||
    input.operation === 'comment.reopen'
  ) {
    const thread = records.find(
      (record) => record.id === input.threadId && record.typeName === 'comment-thread',
    ) as unknown as TLCommentThread | undefined;
    if (!thread || thread.isDeleted) throw new Error('The comment thread does not exist.');
    if (input.operation === 'comment.reply') {
      if (typeof input.text !== 'string' || !input.text.trim() || input.text.length > 10_000) {
        throw new Error('Provide a reply of at most 10,000 characters.');
      }
      const comment = createComment({
        pageId: thread.pageId,
        threadId: thread.id,
        authorId: 'canvas-agent',
        body: toRichText(input.text.trim()),
      });
      room.storage.transaction((transaction) =>
        transaction.set(comment.id, comment as unknown as TLRecord),
      );
      await room.flush();
      return { commentId: comment.id, threadId: thread.id };
    }
    const resolved =
      input.operation === 'comment.resolve' ? { at: Date.now(), by: 'canvas-agent' } : null;
    room.storage.transaction((transaction) =>
      transaction.set(thread.id, { ...thread, resolved } as unknown as TLRecord),
    );
    await room.flush();
    return { threadId: thread.id, resolved };
  }
  if (input.operation === 'frame.add') {
    const page = records.find((record) => record.id === input.pageId && record.typeName === 'page');
    const story = stories.find((entry) => entry.id === input.storyId);
    if (
      !page ||
      !story ||
      typeof input.x !== 'number' ||
      typeof input.y !== 'number' ||
      !Number.isFinite(input.x) ||
      !Number.isFinite(input.y) ||
      Math.abs(input.x) > 1_000_000 ||
      Math.abs(input.y) > 1_000_000 ||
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
    const siblings = shapeRecords.filter((record) => record.parentId === page.id);
    const lastIndex = siblings
      .map((shape) => shape.index)
      .sort()
      .at(-1);
    const url = new URL('/iframe.html', 'http://127.0.0.1:6006');
    url.searchParams.set('id', story.id);
    url.searchParams.set('viewMode', 'story');
    const schema = createTLSchema({ records: commentSchemaRecords });
    const frame = schema.types.shape.create({
      id: createShapeId(),
      type: 'embed',
      parentId: page.id as TLPageId,
      index: lastIndex ? getIndexAbove(lastIndex) : ('a1' as IndexKey),
      x: input.x,
      y: input.y,
      props: { url: url.href, w: input.width, h: input.height },
    });
    room.storage.transaction((transaction) => transaction.set(frame.id, frame));
    await room.flush();
    return { shapeId: frame.id, storyId: story.id };
  }
  if (input.operation === 'frame.update') {
    const frame = shapeRecords.find((record) => record.id === input.shapeId);
    if (!frame || frame.type !== 'embed') throw new Error('The story frame does not exist.');
    let storyId: string | null = null;
    try {
      const url = new URL(frame.props.url);
      if (url.pathname === '/iframe.html') storyId = url.searchParams.get('id');
    } catch {
      throw new Error('The shape is not a Storybook frame.');
    }
    if (!stories.some((story) => story.id === storyId))
      throw new Error('The shape is not a registered Storybook frame.');
    if (
      typeof input.x !== 'number' ||
      typeof input.y !== 'number' ||
      !Number.isFinite(input.x) ||
      !Number.isFinite(input.y) ||
      Math.abs(input.x) > 1_000_000 ||
      Math.abs(input.y) > 1_000_000 ||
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
    room.storage.transaction((transaction) =>
      transaction.set(frame.id, {
        ...frame,
        x: input.x as number,
        y: input.y as number,
        props: { ...frame.props, w: input.width as number, h: input.height as number },
      }),
    );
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
  const shapes = new Map(shapeRecords.map((shape) => [shape.id, shape]));
  let shape = shapes.get(input.shapeId as TLShapeId);
  const seen = new Set<string>();
  while (shape && shape.parentId !== input.pageId && !seen.has(shape.id)) {
    seen.add(shape.id);
    shape = shapes.get(shape.parentId as TLShapeId);
  }
  if (!page || !shape || shape.parentId !== input.pageId) {
    throw new Error('The shape must exist on the requested page.');
  }
  const pageId = input.pageId as TLPageId;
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
    body: toRichText(input.text.trim()),
  });
  room.storage.transaction((transaction) => {
    transaction.set(thread.id, thread as unknown as TLRecord);
    transaction.set(comment.id, comment as unknown as TLRecord);
  });
  await room.flush();
  return { threadId: thread.id, commentId: comment.id };
}
