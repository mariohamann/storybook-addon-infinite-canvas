import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['test/ui/**/*.test.tsx'],
    globals: false,
    coverage: {
      provider: 'v8',
      include: [
        'src/shell/**/*.tsx',
        'src/ui/**/*.tsx',
        'src/theme-bridge.ts',
        'src/viewport-presets.ts',
      ],
      exclude: ['src/**/*.d.ts'],
      reporter: ['text', 'json-summary', 'lcov'],
      reportsDirectory: 'coverage/ui',
      thresholds: {
        lines: 95,
      },
    },
  },
});
