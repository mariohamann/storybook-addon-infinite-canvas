export const canvasStoryTags = ['infinite-canvas'] as const;

export const canvasStoryParameters = {
  layout: 'fullscreen',
  controls: { disable: true },
  actions: { disable: true },
  docs: { disable: true },
  options: { showPanel: false, showToolbar: false },
  infiniteCanvas: { isCanvas: true },
} as const;
