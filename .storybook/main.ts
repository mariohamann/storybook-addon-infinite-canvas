import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  stories: [
    '../stories/GettingStarted.mdx',
    '../stories/Demo.stories.tsx',
    '../stories/**/*.mdx',
    '../stories/**/*.stories.@(ts|tsx)',
  ],
  addons: [
    '@storybook/addon-docs',
    {
      name: '../preset.js',
      options: {
        boardPath: 'demo/board',
        specsDir: 'demo/specs',
        defaultStory: false,
      },
    },
  ],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  staticDirs: [{ from: '../assets', to: '/assets' }],
  core: { disableTelemetry: true },
};

export default config;
