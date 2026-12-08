import { useEffect, useState, type CSSProperties } from 'react';
import { resolveCanvasFontFamily, STORYBOOK_FALLBACK_FONT } from './font.ts';

export const THEME_EVENT = 'infinite-canvas/theme';
export const THEME_REQUEST_EVENT = 'infinite-canvas/theme-request';

export type CanvasColorMode = 'light' | 'dark';

export interface CanvasThemeTokens {
  mode: CanvasColorMode;
  bg: string;
  surface: string;
  surfaceElevated: string;
  barBg: string;
  barText: string;
  barHover: string;
  barSelected: string;
  hover: string;
  active: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  textInverse: string;
  accent: string;
  accentHover: string;
  accentSubtle: string;
  danger: string;
  success: string;
  warning: string;
  fontSans: string;
  fontMono: string;
  radiusSm: string;
  radiusMd: string;
  radiusLg: string;
}

export interface StorybookThemePayload {
  base?: 'light' | 'dark';
  colorPrimary?: string;
  colorSecondary?: string;
  appBg?: string;
  appContentBg?: string;
  appHoverBg?: string;
  appBorderColor?: string;
  appBorderRadius?: number;
  textColor?: string;
  textInverseColor?: string;
  textMutedColor?: string;
  barBg?: string;
  barTextColor?: string;
  barHoverColor?: string;
  barSelectedColor?: string;
  fontBase?: string;
  fontCode?: string;
}

const MONO_FALLBACK =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';

export const STORYBOOK_LIGHT_TOKENS: CanvasThemeTokens = {
  mode: 'light',
  bg: '#F6F9FC',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  barBg: '#FFFFFF',
  barText: '#5C6570',
  barHover: '#005CC7',
  barSelected: '#0063D6',
  hover: '#DBECFF',
  active: '#DBECFF',
  border: 'hsl(212 50% 30% / 0.15)',
  borderStrong: 'hsl(212 50% 30% / 0.28)',
  text: '#2E3338',
  textMuted: '#5C6570',
  textInverse: '#FFFFFF',
  accent: '#006DEB',
  accentHover: '#005CC7',
  accentSubtle: 'rgba(0, 109, 235, 0.12)',
  danger: '#D92D20',
  success: '#17823B',
  warning: '#B56B00',
  fontSans: STORYBOOK_FALLBACK_FONT,
  fontMono: MONO_FALLBACK,
  radiusSm: '4px',
  radiusMd: '8px',
  radiusLg: '12px',
};

export const STORYBOOK_DARK_TOKENS: CanvasThemeTokens = {
  mode: 'dark',
  bg: '#1B1C1D',
  surface: '#222325',
  surfaceElevated: '#1B1C1D',
  barBg: '#222325',
  barText: '#95999D',
  barHover: '#70B3FF',
  barSelected: '#479DFF',
  hover: '#233952',
  active: '#233952',
  border: 'hsl(0 0% 100% / 0.1)',
  borderStrong: 'hsl(0 0% 100% / 0.18)',
  text: '#C9CCCF',
  textMuted: '#95999D',
  textInverse: '#1B1C1D',
  accent: '#479DFF',
  accentHover: '#70B3FF',
  accentSubtle: 'rgba(71, 157, 255, 0.18)',
  danger: '#FF6B6B',
  success: '#51CF66',
  warning: '#FCC419',
  fontSans: STORYBOOK_FALLBACK_FONT,
  fontMono: MONO_FALLBACK,
  radiusSm: '4px',
  radiusMd: '8px',
  radiusLg: '12px',
};

function parseLuminance(cssColor: string | null | undefined): number | null {
  if (!cssColor) return null;
  const match = cssColor.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (!match) return null;
  const r = Number(match[1]) / 255;
  const g = Number(match[2]) / 255;
  const b = Number(match[3]) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function detectPreferredColorMode(): CanvasColorMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const parentBody = window.parent?.document?.body;
    if (parentBody && parentBody !== document.body) {
      const parentBg = window.parent.getComputedStyle(parentBody).backgroundColor;
      const lum = parseLuminance(parentBg);
      if (lum !== null) return lum < 0.45 ? 'dark' : 'light';
    }
  } catch {
    // Cross-origin or standalone iframe; fall through to media query.
  }
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function resolveCanvasThemeTokens(
  payload?: StorybookThemePayload | null,
  fallbackMode?: CanvasColorMode,
): CanvasThemeTokens {
  const mode: CanvasColorMode = payload?.base ?? fallbackMode ?? detectPreferredColorMode();
  const base = mode === 'dark' ? STORYBOOK_DARK_TOKENS : STORYBOOK_LIGHT_TOKENS;
  const previewFont = resolveCanvasFontFamily();
  const fontSans = payload?.fontBase || previewFont || base.fontSans;
  const radius =
    typeof payload?.appBorderRadius === 'number' && payload.appBorderRadius >= 0
      ? Math.min(12, Math.max(2, payload.appBorderRadius))
      : null;

  return {
    ...base,
    mode,
    bg: payload?.appBg || base.bg,
    surface: payload?.barBg || payload?.appContentBg || base.surface,
    surfaceElevated: payload?.appBg || payload?.appContentBg || base.surfaceElevated,
    barBg: payload?.barBg || base.barBg,
    barText: payload?.barTextColor || payload?.textMutedColor || base.barText,
    barHover: payload?.barHoverColor || payload?.colorSecondary || base.barHover,
    barSelected: payload?.barSelectedColor || payload?.colorSecondary || base.barSelected,
    hover: payload?.appHoverBg || base.hover,
    active: payload?.appHoverBg || base.active,
    border: payload?.appBorderColor || base.border,
    text: payload?.textColor || base.text,
    textMuted: payload?.textMutedColor || base.textMuted,
    textInverse: payload?.textInverseColor || base.textInverse,
    accent: payload?.colorSecondary || payload?.barSelectedColor || base.accent,
    accentHover: payload?.barHoverColor || base.accentHover,
    fontSans,
    fontMono: payload?.fontCode || base.fontMono,
    radiusSm: radius !== null ? `${radius}px` : base.radiusSm,
    radiusMd: radius !== null ? `${radius + 4}px` : base.radiusMd,
    radiusLg: radius !== null ? `${radius + 8}px` : base.radiusLg,
  };
}

export function themeTokensToStyle(tokens: CanvasThemeTokens): CSSProperties {
  return {
    '--ic-bg': tokens.bg,
    '--ic-surface': tokens.surface,
    '--ic-surface-elevated': tokens.surfaceElevated,
    '--ic-bar-bg': tokens.barBg,
    '--ic-bar-text': tokens.barText,
    '--ic-bar-hover': tokens.barHover,
    '--ic-bar-selected': tokens.barSelected,
    '--ic-hover': tokens.hover,
    '--ic-active': tokens.active,
    '--ic-border': tokens.border,
    '--ic-border-strong': tokens.borderStrong,
    '--ic-text': tokens.text,
    '--ic-text-muted': tokens.textMuted,
    '--ic-text-inverse': tokens.textInverse,
    '--ic-accent': tokens.accent,
    '--ic-accent-hover': tokens.accentHover,
    '--ic-accent-subtle': tokens.accentSubtle,
    '--ic-danger': tokens.danger,
    '--ic-success': tokens.success,
    '--ic-warning': tokens.warning,
    '--ic-font-sans': tokens.fontSans,
    '--ic-font-mono': tokens.fontMono,
    '--ic-radius-sm': tokens.radiusSm,
    '--ic-radius-md': tokens.radiusMd,
    '--ic-radius-lg': tokens.radiusLg,
  } as CSSProperties;
}

interface StorybookChannelLike {
  on: (event: string, listener: (payload: StorybookThemePayload) => void) => void;
  off: (event: string, listener: (payload: StorybookThemePayload) => void) => void;
  emit: (event: string, ...args: unknown[]) => void;
}

function getPreviewChannel(): StorybookChannelLike | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    __STORYBOOK_ADDONS_CHANNEL__?: StorybookChannelLike;
  };
  return w.__STORYBOOK_ADDONS_CHANNEL__ ?? null;
}

export function useCanvasTheme(): CanvasThemeTokens {
  const [tokens, setTokens] = useState<CanvasThemeTokens>(() => resolveCanvasThemeTokens());

  useEffect(() => {
    const channel = getPreviewChannel();
    const handleTheme = (payload: StorybookThemePayload) => {
      setTokens(resolveCanvasThemeTokens(payload));
    };
    if (channel) {
      channel.on(THEME_EVENT, handleTheme);
      channel.emit(THEME_REQUEST_EVENT);
    }

    const media =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const handleMedia = () => {
      setTokens((current) =>
        resolveCanvasThemeTokens(null, media?.matches ? 'dark' : current.mode),
      );
    };
    media?.addEventListener?.('change', handleMedia);

    return () => {
      channel?.off(THEME_EVENT, handleTheme);
      media?.removeEventListener?.('change', handleMedia);
    };
  }, []);

  return tokens;
}
