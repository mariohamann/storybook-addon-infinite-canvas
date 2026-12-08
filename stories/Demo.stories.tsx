import type { Meta, StoryObj } from '@storybook/react-vite';
import { CanvasRoute } from '../dist/Canvas.js';
import { canvasStoryParameters } from '../src/story-config.ts';

const meta: Meta<typeof CanvasRoute> = {
  title: 'Demo',
  id: 'demo',
  component: CanvasRoute,
  tags: ['infinite-canvas'],
  parameters: canvasStoryParameters,
};

export default meta;

type Story = StoryObj<typeof meta>;

export const Board: Story = {};
