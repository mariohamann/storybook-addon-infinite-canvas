export const CANVAS_ACTIVE_EVENT = 'infinite-canvas/active';
export const FULLSCREEN_EVENT = 'infinite-canvas/toggle-fullscreen';
export const FULLSCREEN_STATE_EVENT = 'infinite-canvas/fullscreen-state';
export const FULLSCREEN_REQUEST_EVENT = 'infinite-canvas/fullscreen-request';

export const BUILT_IN_CANVAS_IDS = new Set(['workspace-canvas--board', 'infinite-canvas--board']);

export interface ManagerStoryState {
  storyId?: string;
  index?: Record<string, { tags?: string[] }>;
}

export interface LayoutCustomisationFns {
  showPanel?: (state: ManagerStoryState, defaultValue?: boolean) => boolean | undefined;
  showToolbar?: (state: ManagerStoryState, defaultValue?: boolean) => boolean | undefined;
}

export function isCanvasStory(
  state: ManagerStoryState,
  discoveredIds?: ReadonlySet<string>,
): boolean {
  const storyId = state.storyId;
  if (!storyId) return false;
  if (BUILT_IN_CANVAS_IDS.has(storyId)) return true;
  if (discoveredIds?.has(storyId)) return true;
  const entry = state.index?.[storyId];
  return Boolean(entry?.tags?.includes('infinite-canvas'));
}

export function createCanvasLayoutCustomisations(
  discoveredIds: ReadonlySet<string>,
  existing?: LayoutCustomisationFns,
): Required<LayoutCustomisationFns> {
  return {
    showPanel: (state, defaultValue) => {
      if (isCanvasStory(state, discoveredIds)) return false;
      return existing?.showPanel ? existing.showPanel(state, defaultValue) : defaultValue;
    },
    showToolbar: (state, defaultValue) => {
      if (isCanvasStory(state, discoveredIds)) return false;
      return existing?.showToolbar ? existing.showToolbar(state, defaultValue) : defaultValue;
    },
  };
}
