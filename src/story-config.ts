export const canvasStoryTags = ['stories-canvas'] as const;

export const canvasStoryParameters = {
  layout: 'fullscreen',
  controls: { disable: true },
  actions: { disable: true },
  docs: { disable: true },
  options: { showPanel: false },
  storiesCanvas: { isCanvas: true },
} as const;
