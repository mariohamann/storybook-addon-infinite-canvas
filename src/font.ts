export const STORYBOOK_FALLBACK_FONT =
  '"Nunito Sans", -apple-system, ".SFNSText-Regular", "San Francisco", system-ui, "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif';

const defaultBrowserFonts = new Set(['times', 'times new roman', 'serif', '']);

function isDefaultBrowserFont(fontFamily: string | null | undefined): boolean {
  if (!fontFamily) return true;
  const primary =
    fontFamily
      .split(',')[0]
      ?.trim()
      .replace(/^["']|["']$/g, '')
      .toLowerCase() ?? '';
  return defaultBrowserFonts.has(primary);
}

/**
 * Returns `undefined` when the preview document already sets a custom font (so tldraw and
 * canvas chrome inherit it directly). Otherwise inherits the Storybook manager font when
 * accessible on the same origin, falling back to Storybook's standard sans-serif stack.
 */
export function resolveCanvasFontFamily(): string | undefined {
  if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;
  const previewFont = window.getComputedStyle(document.body).fontFamily;
  if (!isDefaultBrowserFont(previewFont)) return undefined;
  try {
    const parentBody = window.parent?.document?.body;
    if (parentBody && parentBody !== document.body) {
      const managerFont = window.parent.getComputedStyle(parentBody).fontFamily;
      if (!isDefaultBrowserFont(managerFont)) return managerFont;
    }
  } catch {
    // Cross-origin parent or isolated preview window: fall back to Storybook's font stack.
  }
  return STORYBOOK_FALLBACK_FONT;
}
