import { addons } from 'storybook/manager-api';
import { STORY_RENDERED, SET_GLOBALS } from 'storybook/internal/core-events';
import {
  CANVAS_ACTIVE_EVENT,
  createCanvasLayoutCustomisations,
  FULLSCREEN_EVENT,
  FULLSCREEN_REQUEST_EVENT,
  FULLSCREEN_STATE_EVENT,
  type LayoutCustomisationFns,
  type ManagerStoryState,
} from './manager-layout.ts';
import { THEME_EVENT, THEME_REQUEST_EVENT, type StorybookThemePayload } from './theme-bridge.ts';
import { VIEWPORTS_EVENT, VIEWPORTS_REQUEST_EVENT } from './viewport-presets.ts';

const ADDON_ID = 'stories-canvas';
const discoveredCanvasIds = new Set<string>();

function applyCanvasLayoutCustomisations() {
  const existingConfig = addons.getConfig() as {
    layoutCustomisations?: LayoutCustomisationFns;
  };
  const customisations = createCanvasLayoutCustomisations(
    discoveredCanvasIds,
    existingConfig?.layoutCustomisations,
  );
  addons.setConfig({
    layoutCustomisations: {
      showPanel: (state, defaultValue) =>
        customisations.showPanel(state as ManagerStoryState, defaultValue),
      showToolbar: (state, defaultValue) =>
        customisations.showToolbar(state as ManagerStoryState, defaultValue),
    },
  });
}

applyCanvasLayoutCustomisations();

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
  const broadcastViewports = () => {
    const withParam = api as unknown as { getCurrentParameter?: <T>(key: string) => T | undefined };
    api.emit(VIEWPORTS_EVENT, withParam.getCurrentParameter?.('viewport'));
  };
  const broadcastFullscreen = () => {
    const withFs = api as unknown as { getIsFullscreen?: () => boolean };
    api.emit(FULLSCREEN_STATE_EVENT, Boolean(withFs.getIsFullscreen?.()));
  };
  api.on(STORY_RENDERED, () => {
    broadcastTheme();
    broadcastViewports();
    broadcastFullscreen();
  });
  api.on(SET_GLOBALS, () => {
    broadcastTheme();
    broadcastViewports();
    broadcastFullscreen();
  });
  api.on(THEME_REQUEST_EVENT, broadcastTheme);
  api.on(VIEWPORTS_REQUEST_EVENT, broadcastViewports);
  api.on(FULLSCREEN_REQUEST_EVENT, broadcastFullscreen);
  api.on(CANVAS_ACTIVE_EVENT, (payload?: { storyId?: string }) => {
    if (payload?.storyId && !discoveredCanvasIds.has(payload.storyId)) {
      discoveredCanvasIds.add(payload.storyId);
      // Force manager layout re-evaluation if the story was not tagged with 'stories-canvas'.
      const withOptions = api as unknown as {
        setOptions?: (options: Record<string, unknown>) => void;
      };
      withOptions.setOptions?.({});
    }
  });
  api.on(FULLSCREEN_EVENT, () => {
    const withFullscreen = api as unknown as { toggleFullscreen?: (toggled?: boolean) => void };
    withFullscreen.toggleFullscreen?.();
    broadcastFullscreen();
  });
});
