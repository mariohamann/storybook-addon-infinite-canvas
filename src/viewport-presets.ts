import { useEffect, useState } from 'react';

export const VIEWPORTS_EVENT = 'infinite-canvas/viewports';
export const VIEWPORTS_REQUEST_EVENT = 'infinite-canvas/viewports-request';

export type ViewportDeviceType = 'mobile' | 'tablet' | 'desktop' | 'other';

export interface ViewportPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  type: ViewportDeviceType;
}

/** Matches Storybook's built-in `MINIMAL_VIEWPORTS`. */
export const DEFAULT_VIEWPORT_PRESETS: readonly ViewportPreset[] = [
  { id: 'mobile1', label: 'Small mobile', width: 320, height: 568, type: 'mobile' },
  { id: 'mobile2', label: 'Large mobile', width: 414, height: 896, type: 'mobile' },
  { id: 'tablet', label: 'Tablet', width: 834, height: 1112, type: 'tablet' },
  { id: 'desktop', label: 'Desktop', width: 1280, height: 1024, type: 'desktop' },
];

interface RawViewportEntry {
  name?: unknown;
  type?: unknown;
  styles?: unknown;
}

function parsePxDimension(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.round(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const match = trimmed.match(/^(\d+(?:\.\d+)?)px$/i);
    if (match) {
      const parsed = Number.parseFloat(match[1]);
      if (Number.isFinite(parsed) && parsed > 0) return Math.round(parsed);
    }
  }
  return null;
}

function normalizeDeviceType(rawType: unknown, width: number): ViewportDeviceType {
  if (
    rawType === 'mobile' ||
    rawType === 'tablet' ||
    rawType === 'desktop' ||
    rawType === 'other'
  ) {
    return rawType;
  }
  if (width < 600) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

export function parseStorybookViewportParameter(param: unknown): ViewportPreset[] {
  if (!param || typeof param !== 'object') return [...DEFAULT_VIEWPORT_PRESETS];
  const record = param as { options?: unknown; viewports?: unknown };
  const rawMap =
    record.options && typeof record.options === 'object'
      ? (record.options as Record<string, RawViewportEntry>)
      : record.viewports && typeof record.viewports === 'object'
        ? (record.viewports as Record<string, RawViewportEntry>)
        : null;
  if (!rawMap) return [...DEFAULT_VIEWPORT_PRESETS];

  const presets: ViewportPreset[] = [];
  for (const [id, entry] of Object.entries(rawMap)) {
    if (!entry || typeof entry !== 'object') continue;
    const rawStyles =
      typeof entry.styles === 'function'
        ? (entry.styles as (size: { width: string; height: string }) => unknown)({
            width: '1280px',
            height: '800px',
          })
        : entry.styles;
    if (!rawStyles || typeof rawStyles !== 'object') continue;
    const styles = rawStyles as { width?: unknown; height?: unknown };
    const width = parsePxDimension(styles.width);
    const height = parsePxDimension(styles.height) ?? 800;
    if (!width) continue;
    const label = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : id;
    presets.push({
      id,
      label,
      width,
      height,
      type: normalizeDeviceType(entry.type, width),
    });
  }
  return presets.length > 0 ? presets : [...DEFAULT_VIEWPORT_PRESETS];
}

function readPreviewViewportParameter(): unknown {
  if (typeof window === 'undefined') return undefined;
  const preview = (
    window as unknown as {
      __STORYBOOK_PREVIEW__?: {
        storyStore?: {
          projectAnnotations?: { parameters?: { viewport?: unknown } };
        };
      };
    }
  ).__STORYBOOK_PREVIEW__;
  return preview?.storyStore?.projectAnnotations?.parameters?.viewport;
}

export function useViewportPresets(): ViewportPreset[] {
  const [presets, setPresets] = useState<ViewportPreset[]>(() =>
    parseStorybookViewportParameter(readPreviewViewportParameter()),
  );

  useEffect(() => {
    const channel = (
      window as unknown as {
        __STORYBOOK_ADDONS_CHANNEL__?: {
          on: (event: string, listener: (payload: unknown) => void) => void;
          off: (event: string, listener: (payload: unknown) => void) => void;
          emit: (event: string, payload?: unknown) => void;
        };
      }
    ).__STORYBOOK_ADDONS_CHANNEL__;

    if (!channel) return;

    const handleViewports = (payload: unknown) => {
      setPresets(parseStorybookViewportParameter(payload));
    };

    channel.on(VIEWPORTS_EVENT, handleViewports);
    channel.emit(VIEWPORTS_REQUEST_EVENT);
    return () => {
      channel.off(VIEWPORTS_EVENT, handleViewports);
    };
  }, []);

  return presets;
}
