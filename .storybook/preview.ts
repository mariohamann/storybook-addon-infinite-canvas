import type { Preview } from '@storybook/react-vite';

const preview: Preview = {
  parameters: {
    layout: 'centered',
    options: {
      storySort: {
        order: [
          'Demo',
          ['Board', 'Upgrade Proposals', 'Checkout Flow', 'Design System'],
          'Getting Started',
        ],
      },
    },
  },
};

export default preview;
