export const canvasStoryTags = ['stories-canvas'] as const;

export const canvasStoryParameters = {
  layout: 'fullscreen',
  controls: { disable: true },
  actions: { disable: true },
  docs: { disable: true },
  options: { showPanel: false, showToolbar: false },
  storiesCanvas: { isCanvas: true },
} as const;
