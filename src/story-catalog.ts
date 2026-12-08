const builtInCanvasStoryIds = new Set([
  'workspace-canvas--board',
  'infinite-canvas--board',
  'overview--canvas',
]);

export interface StoryCatalogEntry {
  type: string;
  tags?: string[];
}

export function isEmbeddableStory(
  [id, entry]: [string, StoryCatalogEntry],
  extraExcludedIds?: ReadonlySet<string>,
): boolean {
  if (entry.type !== 'story') return false;
  if (builtInCanvasStoryIds.has(id)) return false;
  if (entry.tags?.includes('infinite-canvas')) return false;
  if (extraExcludedIds?.has(id)) return false;
  return true;
}

/**
 * Returns a host-agnostic relative Storybook iframe URL for a story ID so boards
 * stay portable across ports, localhost/127.0.0.1, tunnels, and deployed hosts.
 */
export function storyEmbedUrl(storyId: string): string {
  const params = new URLSearchParams({ id: storyId, viewMode: 'story' });
  return `/iframe.html?${params.toString()}`;
}

/**
 * Extracts a validated Storybook story ID from either a host-less relative URL
 * (`/iframe.html?id=...`) or a legacy absolute URL (`http://127.0.0.1:6006/iframe.html?id=...`).
 */
export function parseStoryIdFromUrl(url: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url, 'http://storybook.local');
    const storyId = parsed.searchParams.get('id');
    if (
      (parsed.pathname === '/iframe.html' || parsed.pathname.endsWith('/iframe.html')) &&
      storyId &&
      /^[a-z0-9-]+$/.test(storyId)
    ) {
      return storyId;
    }
  } catch {
    return null;
  }
  return null;
}
