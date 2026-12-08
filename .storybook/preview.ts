import type { Preview } from '@storybook/react-vite';

const preview: Preview = {
  parameters: {
    layout: 'centered',
    options: {
      storySort: {
        order: [
          'Getting Started',
          'Demo',
          ['Board', 'Upgrade Proposals', 'Checkout Flow', 'Design System'],
        ],
      },
    },
  },
};

export default preview;
