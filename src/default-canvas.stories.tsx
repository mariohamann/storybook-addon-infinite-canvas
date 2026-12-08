import { CanvasRoute } from './Canvas.tsx';
import { canvasStoryParameters } from './story-config.ts';

const meta = {
  title: 'Workspace/Canvas',
  id: 'workspace-canvas',
  component: CanvasRoute,
  tags: ['infinite-canvas'],
  parameters: canvasStoryParameters,
};

export default meta;

export const Board = {};
