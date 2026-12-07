export interface IframeBounds {
  id: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface ViewportRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type IframeMountState = 'live' | 'warm' | 'unmounted';

export interface IframePoolOptions {
  /** Maximum number of simultaneously visible live iframes. */
  maxLive?: number;
  /** Maximum number of recently viewed off-screen iframes kept mounted (hidden via content-visibility). */
  maxWarm?: number;
  /** Extra page-space margin around the viewport considered "in view". */
  nearMargin?: number;
  /**
   * Minimum rendered screen size (max(width, height) * zoom in CSS px) required to mount an iframe
   * unless the shape is selected or being edited. Prevents mounting dozens of tiny iframes when zoomed way out.
   */
  minScreenSizePx?: number;
  /** Currently selected shape IDs (always prioritized above unselected shapes). */
  selectedIds?: ReadonlySet<string>;
  /** Currently editing shape ID (highest priority). */
  editingId?: string | null;
  /** Map of shapeId -> last-active sequence/timestamp for warm LRU retention. */
  lastActiveAt?: ReadonlyMap<string, number>;
  /**
   * When true (e.g. while actively panning/zooming), already-mounted frames can still be
   * promoted between 'warm' and 'live', but brand-new unmounted frames wait until the
   * camera settles before mounting.
   */
  deferNewMounts?: boolean;
}

const DEFAULT_MAX_LIVE = 16;
const DEFAULT_MAX_WARM = 24;
const DEFAULT_NEAR_MARGIN = 360;
const DEFAULT_MIN_SCREEN_SIZE_PX = 80;

function intersects(a: IframeBounds, b: ViewportRect, margin: number): boolean {
  return (
    a.maxX >= b.minX - margin &&
    a.minX <= b.maxX + margin &&
    a.maxY >= b.minY - margin &&
    a.minY <= b.maxY + margin
  );
}

function distanceSqToCenter(item: IframeBounds, cx: number, cy: number): number {
  const ix = (item.minX + item.maxX) / 2;
  const iy = (item.minY + item.maxY) / 2;
  const dx = ix - cx;
  const dy = iy - cy;
  return dx * dx + dy * dy;
}

/**
 * Computes bounded mount states ('live' | 'warm' | 'unmounted') for all story iframes on a page.
 * Ensures total mounted iframes never exceed `maxLive + maxWarm`, avoids mounting microscopic
 * iframes at overview zoom levels, and keeps recently viewed frames warm in LRU order.
 */
export function computeIframePoolStates(
  items: readonly IframeBounds[],
  viewport: ViewportRect,
  zoom: number,
  options: IframePoolOptions = {},
): Map<string, IframeMountState> {
  const maxLive = Math.max(1, options.maxLive ?? DEFAULT_MAX_LIVE);
  const maxWarm = Math.max(0, options.maxWarm ?? DEFAULT_MAX_WARM);
  const nearMargin = Math.max(0, options.nearMargin ?? DEFAULT_NEAR_MARGIN);
  const minScreenSizePx = Math.max(0, options.minScreenSizePx ?? DEFAULT_MIN_SCREEN_SIZE_PX);
  const selectedIds = options.selectedIds;
  const editingId = options.editingId ?? null;
  const lastActiveAt = options.lastActiveAt;
  const deferNewMounts = Boolean(options.deferNewMounts);

  const result = new Map<string, IframeMountState>();
  if (items.length === 0) return result;

  const vpCenterX = (viewport.minX + viewport.maxX) / 2;
  const vpCenterY = (viewport.minY + viewport.maxY) / 2;
  const safeZoom = Math.max(0.01, zoom);

  const liveCandidates: { id: string; tier: number; distSq: number }[] = [];
  const warmCandidates: { id: string; lastUsed: number; distSq: number }[] = [];

  for (const item of items) {
    const isEditing = editingId === item.id;
    const isSelected = Boolean(selectedIds?.has(item.id));
    const inViewport = intersects(item, viewport, 0);
    const nearViewport = inViewport || intersects(item, viewport, nearMargin);
    const maxScreenDim = Math.max(item.maxX - item.minX, item.maxY - item.minY) * safeZoom;
    const largeEnough = maxScreenDim >= minScreenSizePx;
    const distSq = distanceSqToCenter(item, vpCenterX, vpCenterY);
    const lastUsed = lastActiveAt?.get(item.id);
    const wasMounted = lastUsed !== undefined;

    if (isEditing) {
      liveCandidates.push({ id: item.id, tier: 0, distSq });
    } else if (isSelected && nearViewport) {
      liveCandidates.push({ id: item.id, tier: 1, distSq });
    } else if (inViewport && largeEnough && (!deferNewMounts || wasMounted)) {
      liveCandidates.push({ id: item.id, tier: 2, distSq });
    } else if (nearViewport && largeEnough && (!deferNewMounts || wasMounted)) {
      liveCandidates.push({ id: item.id, tier: 3, distSq });
    } else {
      if (wasMounted) {
        warmCandidates.push({ id: item.id, lastUsed, distSq });
      }
      result.set(item.id, 'unmounted');
    }
  }

  liveCandidates.sort((a, b) => a.tier - b.tier || a.distSq - b.distSq);

  for (let i = 0; i < liveCandidates.length; i += 1) {
    const candidate = liveCandidates[i];
    if (i < maxLive) {
      result.set(candidate.id, 'live');
    } else {
      const lastUsed = lastActiveAt?.get(candidate.id);
      if (lastUsed !== undefined) {
        warmCandidates.push({ id: candidate.id, lastUsed, distSq: candidate.distSq });
      }
      result.set(candidate.id, 'unmounted');
    }
  }

  if (maxWarm > 0 && warmCandidates.length > 0) {
    warmCandidates.sort((a, b) => b.lastUsed - a.lastUsed || a.distSq - b.distSq);
    for (let i = 0; i < Math.min(maxWarm, warmCandidates.length); i += 1) {
      result.set(warmCandidates[i].id, 'warm');
    }
  }

  return result;
}

/**
 * Produces a coarse cache key for the camera viewport so pool recalculations skip
 * sub-pixel pan jitter and only run when the camera shifts meaningfully.
 */
export function quantizeViewportKey(viewport: ViewportRect, zoom: number, bucketPx = 120): string {
  const step = Math.max(16, bucketPx / Math.max(0.1, zoom));
  const qMinX = Math.floor(viewport.minX / step);
  const qMinY = Math.floor(viewport.minY / step);
  const qMaxX = Math.ceil(viewport.maxX / step);
  const qMaxY = Math.ceil(viewport.maxY / step);
  const qZoom = Math.round(zoom * 20);
  return `${qMinX},${qMinY},${qMaxX},${qMaxY}@${qZoom}`;
}
