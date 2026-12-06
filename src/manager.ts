import { addons } from 'storybook/manager-api';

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
