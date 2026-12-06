const builtInCanvasStoryIds = new Set([
  'workspace-canvas--board',
  'stories-canvas--board',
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
  if (entry.tags?.includes('stories-canvas')) return false;
  if (extraExcludedIds?.has(id)) return false;
  return true;
}
