export const DEEP_LINK_PAGE_PARAM = 'canvasPage';
export const DEEP_LINK_NODE_PARAM = 'canvasNode';
export const DEEP_LINK_THREAD_PARAM = 'canvasThread';

export interface CanvasDeepLink {
  pageId?: string;
  shapeIds?: string[];
  threadId?: string;
}

/**
 * Parses deep-link parameters (`canvasPage`, `canvasNode`, `canvasThread`) from a URL or query string.
 */
export function parseCanvasDeepLink(urlOrSearch: string): CanvasDeepLink | null {
  if (!urlOrSearch) return null;
  let params: URLSearchParams;
  try {
    if (urlOrSearch.includes('://')) {
      params = new URL(urlOrSearch).searchParams;
    } else {
      const idx = urlOrSearch.indexOf('?');
      params = new URLSearchParams(idx >= 0 ? urlOrSearch.slice(idx + 1) : urlOrSearch);
    }
  } catch {
    return null;
  }

  const pageId = params.get(DEEP_LINK_PAGE_PARAM)?.trim() || undefined;
  const rawNodes = params.get(DEEP_LINK_NODE_PARAM)?.trim() || '';
  const shapeIds = rawNodes
    ? rawNodes
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    : undefined;
  const threadId = params.get(DEEP_LINK_THREAD_PARAM)?.trim() || undefined;

  if (!pageId && (!shapeIds || shapeIds.length === 0) && !threadId) {
    return null;
  }

  return {
    ...(pageId ? { pageId } : {}),
    ...(shapeIds && shapeIds.length > 0 ? { shapeIds } : {}),
    ...(threadId ? { threadId } : {}),
  };
}

/**
 * Builds a shareable URL targeting a specific page, shape(s), or comment thread while preserving
 * existing Storybook query parameters (such as `?path=/story/overview--canvas`).
 */
export function buildCanvasDeepLink(baseUrl: string, target: CanvasDeepLink): string {
  const isRelative = !baseUrl.includes('://');
  const url = new URL(baseUrl, 'http://storybook.local');
  url.searchParams.delete(DEEP_LINK_PAGE_PARAM);
  url.searchParams.delete(DEEP_LINK_NODE_PARAM);
  url.searchParams.delete(DEEP_LINK_THREAD_PARAM);

  if (target.pageId) {
    url.searchParams.set(DEEP_LINK_PAGE_PARAM, target.pageId);
  }
  if (target.shapeIds && target.shapeIds.length > 0) {
    url.searchParams.set(DEEP_LINK_NODE_PARAM, target.shapeIds.join(','));
  }
  if (target.threadId) {
    url.searchParams.set(DEEP_LINK_THREAD_PARAM, target.threadId);
  }
  return isRelative ? `${url.pathname}${url.search}${url.hash}` : url.href;
}

/**
 * Returns the best base URL for sharing (prefers Storybook manager top window when same-origin,
 * falling back to the current iframe/standalone URL).
 */
export function resolveShareBaseUrl(): string {
  if (typeof window === 'undefined') return '/';
  try {
    if (window.top && window.top.location.origin === window.location.origin) {
      return window.top.location.href;
    }
  } catch {
    // Cross-origin parent; fall back to current frame URL.
  }
  return window.location.href;
}

/**
 * Reads any active canvas deep-link from the top Storybook manager URL (when same-origin)
 * or the current iframe URL.
 */
export function readCurrentDeepLink(): CanvasDeepLink | null {
  if (typeof window === 'undefined') return null;
  try {
    if (window.top && window.top.location.origin === window.location.origin) {
      const fromTop = parseCanvasDeepLink(window.top.location.search);
      if (fromTop) return fromTop;
    }
  } catch {
    // Cross-origin parent; ignore.
  }
  return parseCanvasDeepLink(window.location.search);
}
