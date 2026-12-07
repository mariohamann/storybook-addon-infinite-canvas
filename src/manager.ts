import { addons } from 'storybook/manager-api';
import { STORY_RENDERED, SET_GLOBALS } from 'storybook/internal/core-events';
import {
  CANVAS_ACTIVE_EVENT,
  createCanvasLayoutCustomisations,
  FULLSCREEN_EVENT,
  FULLSCREEN_REQUEST_EVENT,
  FULLSCREEN_STATE_EVENT,
  isCanvasStory,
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

const TOOLBAR_STYLE_ID = 'stories-canvas-hide-toolbar';

function setCanvasToolbarHidden(hidden: boolean) {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(TOOLBAR_STYLE_ID);
  if (hidden) {
    if (!existing) {
      const style = document.createElement('style');
      style.id = TOOLBAR_STYLE_ID;
      style.textContent =
        '[aria-label="Toolbar"], section:has([role="toolbar"]) { display: none !important; }';
      document.head.appendChild(style);
    }
  } else {
    existing?.remove();
  }
}

addons.register(ADDON_ID, (api) => {
  let hidToolbarForCanvas = false;
  let lastFullscreen: boolean | null = null;

  const withLayoutApi = api as unknown as {
    getCurrentParameter?: <T>(key: string) => T | undefined;
    getIsFullscreen?: () => boolean;
    toggleFullscreen?: (toggled?: boolean) => void | Promise<unknown>;
    toggleToolbar?: (toggled?: boolean) => void | Promise<unknown>;
    togglePanel?: (toggled?: boolean) => void | Promise<unknown>;
    getUrlState?: () => { storyId?: string };
  };

  const broadcastTheme = () => {
    api.emit(THEME_EVENT, readActiveManagerTheme());
  };
  const broadcastViewports = () => {
    api.emit(VIEWPORTS_EVENT, withLayoutApi.getCurrentParameter?.('viewport'));
  };
  const broadcastFullscreen = (force = false) => {
    const isFs = Boolean(withLayoutApi.getIsFullscreen?.());
    if (!force && lastFullscreen === isFs) return;
    lastFullscreen = isFs;
    api.emit(FULLSCREEN_STATE_EVENT, isFs);
  };
  const syncCanvasChrome = (storyId?: string) => {
    const activeId = storyId ?? withLayoutApi.getUrlState?.()?.storyId;
    if (activeId && isCanvasStory({ storyId: activeId }, discoveredCanvasIds)) {
      hidToolbarForCanvas = true;
      setCanvasToolbarHidden(true);
      void withLayoutApi.toggleToolbar?.(false);
      void withLayoutApi.togglePanel?.(false);
    } else {
      setCanvasToolbarHidden(false);
      if (hidToolbarForCanvas) {
        hidToolbarForCanvas = false;
        void withLayoutApi.toggleToolbar?.(true);
      }
    }
  };

  if (typeof ResizeObserver !== 'undefined' && typeof document !== 'undefined') {
    const observer = new ResizeObserver(() => broadcastFullscreen());
    const attachObserver = () => {
      const iframe = document.getElementById('storybook-preview-iframe');
      if (iframe) observer.observe(iframe);
    };
    attachObserver();
    window.setTimeout(attachObserver, 500);
  }

  api.on(STORY_RENDERED, (storyId?: string) => {
    syncCanvasChrome(typeof storyId === 'string' ? storyId : undefined);
    broadcastTheme();
    broadcastViewports();
    broadcastFullscreen(true);
  });
  api.on(SET_GLOBALS, () => {
    broadcastTheme();
    broadcastViewports();
    broadcastFullscreen(true);
  });
  api.on(THEME_REQUEST_EVENT, broadcastTheme);
  api.on(VIEWPORTS_REQUEST_EVENT, broadcastViewports);
  api.on(FULLSCREEN_REQUEST_EVENT, () => broadcastFullscreen(true));
  api.on(CANVAS_ACTIVE_EVENT, (payload?: { storyId?: string }) => {
    if (payload?.storyId) {
      discoveredCanvasIds.add(payload.storyId);
      syncCanvasChrome(payload.storyId);
    }
    broadcastFullscreen(true);
  });
  api.on(FULLSCREEN_EVENT, () => {
    void Promise.resolve(withLayoutApi.toggleFullscreen?.()).then(() => {
      broadcastFullscreen(true);
    });
  });
});
