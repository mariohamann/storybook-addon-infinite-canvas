import { createElement } from 'react';
import type { Preview } from '@storybook/react-vite';
import { StoryShellWrapper } from '../stories/StoryShellDecorator.tsx';

const preview: Preview = {
  parameters: {
    layout: 'centered',
    options: {
      storySort: {
        order: [
          'Welcome',
          'Demo',
          ['Board'],
          'Components',
          [
            'Buttons',
            'Controls',
            'Icons',
            'Comment Card',
            'Comments Drawer',
            'Presence & Spotlight',
            'Spec Card',
            'Story Picker',
          ],
        ],
      },
    },
  },
  decorators: [
    (Story, context) => {
      if (context.tags.includes('stories-canvas')) {
        return createElement(Story);
      }
      const isFullscreen = context.parameters?.layout === 'fullscreen';
      return createElement(StoryShellWrapper, { padded: !isFullscreen }, createElement(Story));
    },
  ],
};

export default preview;
