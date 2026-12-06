import type { RoomSnapshot } from '@tldraw/sync-core';
import {
  createUserId,
  type TLComment,
  type TLCommentAnchor,
  type TLCommentThread,
  type TLPage,
  type TLShape,
  type TLUser,
} from '@tldraw/tlschema';

type StoryEntry = { id: string; title: string; name: string };
type Point = { x: number; y: number };

function shapeChain(
  shape: TLShape,
  shapes: Map<string, TLShape>,
  pageId: string,
): TLShape[] | null {
  const chain: TLShape[] = [];
  const seen = new Set<string>();
  let current: TLShape | undefined = shape;
  while (current) {
    if (seen.has(current.id)) return null;
    seen.add(current.id);
    chain.push(current);
    if (current.parentId === pageId) return chain;
    current = shapes.get(current.parentId);
  }
  return null;
}

function toPage(point: Point, chain: TLShape[]): Point {
  return chain.reduce((position, shape) => {
    const cosine = Math.cos(shape.rotation);
    const sine = Math.sin(shape.rotation);
    return {
      x: shape.x + position.x * cosine - position.y * sine,
      y: shape.y + position.x * sine + position.y * cosine,
    };
  }, point);
}

function fromPage(point: Point, chain: TLShape[]): Point {
  return [...chain].reverse().reduce((position, shape) => {
    const cosine = Math.cos(shape.rotation);
    const sine = Math.sin(shape.rotation);
    const offsetX = position.x - shape.x;
    const offsetY = position.y - shape.y;
    return { x: offsetX * cosine + offsetY * sine, y: -offsetX * sine + offsetY * cosine };
  }, point);
}

function anchorPoint(
  anchor: TLCommentAnchor,
  shapes: Map<string, TLShape>,
  pageId: string,
): Point | null {
  if (anchor.type === 'point') return { x: anchor.x, y: anchor.y };
  if (anchor.type === 'region') {
    return {
      x: anchor.x + anchor.w * (anchor.pinX ?? 1),
      y: anchor.y + anchor.h * (anchor.pinY ?? 1),
    };
  }
  if (anchor.type !== 'shape') return null;
  const shape = shapes.get(anchor.shapeId);
  if (!shape || !('w' in shape.props) || !('h' in shape.props)) return null;
  const chain = shapeChain(shape, shapes, pageId);
  if (!chain) return null;
  return toPage(
    {
      x: shape.props.w * (anchor.isPrecise ? anchor.x : 1),
      y: shape.props.h * (anchor.isPrecise ? anchor.y : 0),
    },
    chain,
  );
}

export function listCommentContexts(snapshot: RoomSnapshot, stories: StoryEntry[]) {
  const records = snapshot.documents.map(({ state }) => state);
  const shapes = new Map(
    records
      .filter((record): record is TLShape => record.typeName === 'shape')
      .map((shape) => [shape.id, shape]),
  );
  const pages = new Map(
    records
      .filter((record): record is TLPage => record.typeName === 'page')
      .map((page) => [page.id, page]),
  );
  const users = new Map(
    records
      .filter((record): record is TLUser => record.typeName === 'user')
      .map((user) => [user.id, user]),
  );
  const threads = records.filter(
    (record) => record.typeName === 'comment-thread',
  ) as unknown as TLCommentThread[];
  const comments = records.filter(
    (record) => record.typeName === 'comment',
  ) as unknown as TLComment[];
  return threads
    .filter((thread) => !thread.isDeleted)
    .map((thread) => {
      const point = anchorPoint(thread.anchor, shapes, thread.pageId);
      const candidates = [...shapes.values()].flatMap((shape) => {
        if (shape.type !== 'embed') return [];
        const chain = shapeChain(shape, shapes, thread.pageId);
        if (!chain) return [];
        let storyId: string | null;
        try {
          const url = new URL(shape.props.url);
          if (url.pathname !== '/iframe.html') return [];
          storyId = url.searchParams.get('id');
        } catch {
          return [];
        }
        const story = stories.find((item) => item.id === storyId);
        if (!story) return [];
        const local = point ? fromPage(point, chain) : null;
        const dx = local ? Math.max(0, -local.x, local.x - shape.props.w) : Infinity;
        const dy = local ? Math.max(0, -local.y, local.y - shape.props.h) : Infinity;
        const distance = Math.hypot(dx, dy);
        const anchored = thread.anchor.type === 'shape' && thread.anchor.shapeId === shape.id;
        return [{ shapeId: shape.id, story, distance, anchored }];
      });
      candidates.sort(
        (left, right) =>
          Number(right.anchored) - Number(left.anchored) || left.distance - right.distance,
      );
      const candidate = candidates[0];
      const match =
        candidate && (candidate.anchored || point)
          ? {
              shapeId: candidate.shapeId,
              story: candidate.story,
              relation: candidate.anchored
                ? 'anchored'
                : candidate.distance === 0
                  ? 'containing'
                  : 'nearest',
              distance: candidate.anchored ? 0 : candidate.distance,
            }
          : null;
      return {
        id: thread.id,
        page: pages.get(thread.pageId)?.name ?? null,
        pageId: thread.pageId,
        anchor: thread.anchor,
        point,
        match,
        resolved: thread.resolved,
        createdAt: thread.createdAt,
        comments: comments
          .filter((comment) => comment.threadId === thread.id && !comment.isDeleted)
          .sort((left, right) => left.createdAt - right.createdAt)
          .map((comment) => ({
            id: comment.id,
            authorId: comment.authorId,
            author:
              comment.authorId === 'canvas-agent'
                ? 'Agent'
                : users.get(createUserId(comment.authorId))?.name || null,
            createdAt: comment.createdAt,
            editedAt: comment.editedAt,
            body: comment.body,
          })),
      };
    });
}
