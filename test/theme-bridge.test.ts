import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveCanvasThemeTokens,
  STORYBOOK_DARK_TOKENS,
  STORYBOOK_LIGHT_TOKENS,
  themeTokensToStyle,
} from '../src/theme-bridge.ts';

test('resolveCanvasThemeTokens defaults to Storybook light and dark palettes', () => {
  const light = resolveCanvasThemeTokens(null, 'light');
  assert.equal(light.mode, 'light');
  assert.equal(light.bg, STORYBOOK_LIGHT_TOKENS.bg);
  assert.equal(light.accent, STORYBOOK_LIGHT_TOKENS.accent);

  const dark = resolveCanvasThemeTokens(null, 'dark');
  assert.equal(dark.mode, 'dark');
  assert.equal(dark.bg, STORYBOOK_DARK_TOKENS.bg);
  assert.equal(dark.accent, STORYBOOK_DARK_TOKENS.accent);
});

test('resolveCanvasThemeTokens applies Storybook theme overrides and emits CSS variables', () => {
  const custom = resolveCanvasThemeTokens({
    base: 'dark',
    appBg: '#101418',
    barBg: '#181e24',
    colorSecondary: '#7c3aed',
    fontBase: '"Inter", sans-serif',
    appBorderRadius: 6,
  });

  assert.equal(custom.mode, 'dark');
  assert.equal(custom.bg, '#101418');
  assert.equal(custom.surface, '#181e24');
  assert.equal(custom.accent, '#7c3aed');
  assert.equal(custom.fontSans, '"Inter", sans-serif');
  assert.equal(custom.radiusSm, '6px');
  assert.equal(custom.radiusMd, '10px');

  const style = themeTokensToStyle(custom) as Record<string, string>;
  assert.equal(style['--sc-bg'], '#101418');
  assert.equal(style['--sc-accent'], '#7c3aed');
  assert.equal(style['--sc-font-sans'], '"Inter", sans-serif');
});
