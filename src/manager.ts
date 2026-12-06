import { addons } from 'storybook/manager-api';
import { STORY_RENDERED, SET_GLOBALS } from 'storybook/internal/core-events';
import { THEME_EVENT, THEME_REQUEST_EVENT, type StorybookThemePayload } from './theme-bridge.ts';

const ADDON_ID = 'stories-canvas';
const builtInCanvasIds = new Set(['workspace-canvas--board', 'stories-canvas--board']);

addons.setConfig({
  layoutCustomisations: {
    showPanel: (state) => {
      const storyId = state.storyId;
      if (!storyId) return undefined;
      if (builtInCanvasIds.has(storyId)) return false;
      const entry = (state as { index?: Record<string, { tags?: string[] }> }).index?.[storyId];
      if (entry?.tags?.includes('stories-canvas')) return false;
      return undefined;
    },
  },
});

function readActiveManagerTheme(): StorybookThemePayload {
  const config = addons.getConfig() as { theme?: StorybookThemePayload };
  const configured = config?.theme;
  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const base: 'light' | 'dark' =
    configured?.base === 'dark' || configured?.base === 'light'
      ? configured.base
      : prefersDark
        ? 'dark'
        : 'light';
  return {
    ...configured,
    base,
  };
}

addons.register(ADDON_ID, (api) => {
  const broadcastTheme = () => {
    api.emit(THEME_EVENT, readActiveManagerTheme());
  };
  api.on(STORY_RENDERED, broadcastTheme);
  api.on(SET_GLOBALS, broadcastTheme);
  api.on(THEME_REQUEST_EVENT, broadcastTheme);
});
