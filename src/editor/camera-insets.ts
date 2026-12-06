import type { BoxLike, Editor } from 'tldraw';

export interface ViewportInsets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const DEFAULT_VIEWPORT_INSETS: ViewportInsets = {
  left: 24,
  right: 24,
  top: 64,
  bottom: 72,
};

export function computeCameraForBounds(
  viewport: { width: number; height: number },
  bounds: { x: number; y: number; w: number; h: number },
  insets: ViewportInsets,
  options?: { minZoom?: number; maxZoom?: number; padding?: number },
): { x: number; y: number; z: number } {
  const pad = options?.padding ?? 48;
  const minZoom = options?.minZoom ?? 0.1;
  const maxZoom = options?.maxZoom ?? 1;

  const availW = Math.max(160, viewport.width - insets.left - insets.right - pad * 2);
  const availH = Math.max(160, viewport.height - insets.top - insets.bottom - pad * 2);
  const targetW = Math.max(1, bounds.w);
  const targetH = Math.max(1, bounds.h);

  const z = Math.min(maxZoom, Math.max(minZoom, Math.min(availW / targetW, availH / targetH)));
  const centerScreenX = insets.left + (viewport.width - insets.left - insets.right) / 2;
  const centerScreenY = insets.top + (viewport.height - insets.top - insets.bottom) / 2;
  const centerWorldX = bounds.x + bounds.w / 2;
  const centerWorldY = bounds.y + bounds.h / 2;

  return {
    x: centerScreenX / z - centerWorldX,
    y: centerScreenY / z - centerWorldY,
    z,
  };
}

export function zoomToBoundsWithInsets(
  editor: Editor,
  bounds: BoxLike | null | undefined,
  insets: ViewportInsets,
  options?: { duration?: number; maxZoom?: number; padding?: number },
) {
  if (!bounds) return;
  const screen = editor.getViewportScreenBounds();
  const next = computeCameraForBounds(
    { width: screen.width, height: screen.height },
    { x: bounds.x, y: bounds.y, w: bounds.w, h: bounds.h },
    insets,
    { maxZoom: options?.maxZoom ?? 1, padding: options?.padding ?? 48 },
  );
  editor.setCamera(next, {
    animation: options?.duration === 0 ? undefined : { duration: options?.duration ?? 220 },
  });
}

export function zoomToFitWithInsets(
  editor: Editor,
  insets: ViewportInsets,
  options?: { duration?: number },
) {
  const bounds = editor.getCurrentPageBounds();
  if (!bounds) return;
  zoomToBoundsWithInsets(editor, bounds, insets, options);
}

export function zoomToSelectionWithInsets(
  editor: Editor,
  insets: ViewportInsets,
  options?: { duration?: number },
) {
  const bounds = editor.getSelectionPageBounds();
  if (!bounds) return;
  zoomToBoundsWithInsets(editor, bounds, insets, options);
}
