import { useEffect, useState } from 'react';
import { DefaultColorStyle, DefaultMinimap, getColorValue, useEditor, useValue } from 'tldraw';
import { DEFAULT_SPEC_MARKDOWN, SpecCardView } from './SpecShapeUtil.tsx';

export function PlacementOverlay({
  placingSpec,
  onCancelPlaceSpec,
  onPlaceSpecAt,
  currentToolId,
  zoomPercent,
  minimapVisible,
  commentsOpen,
}: {
  placingSpec: boolean;
  onCancelPlaceSpec: () => void;
  onPlaceSpecAt: (point: { x: number; y: number }) => void;
  currentToolId: string;
  zoomPercent: number;
  minimapVisible: boolean;
  commentsOpen: boolean;
}) {
  const editor = useEditor();
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!placingSpec && currentToolId !== 'note') {
      setCursorPos(null);
      return;
    }
    const onMove = (event: PointerEvent) => {
      setCursorPos({ x: event.clientX, y: event.clientY });
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && placingSpec) {
        onCancelPlaceSpec();
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', onKey);
    };
  }, [currentToolId, onCancelPlaceSpec, placingSpec]);

  const nextSpecNumber = useValue(
    'next spec number',
    () =>
      editor.getCurrentPageShapes().filter((shape) => (shape.type as string) === 'spec').length + 1,
    [editor],
  );
  const nextNoteColors = useValue(
    'next note color',
    () => {
      const color = editor.getStyleForNextShape(DefaultColorStyle);
      const colors = editor.getCurrentTheme().colors[editor.getColorMode()];
      return {
        backgroundColor: getColorValue(colors, color, 'noteFill'),
        borderColor: colors.noteBorder,
      };
    },
    [editor],
  );
  const zoomFactor = zoomPercent / 100;

  return (
    <>
      {placingSpec && (
        <div
          className="sc-placement-layer"
          aria-label="Click on canvas to place Spec"
          onPointerMove={(event) => setCursorPos({ x: event.clientX, y: event.clientY })}
          onPointerDown={(event) => {
            event.stopPropagation();
            if (event.button !== 0) {
              onCancelPlaceSpec();
              return;
            }
            const pagePoint = editor.screenToPage({ x: event.clientX, y: event.clientY });
            onCancelPlaceSpec();
            onPlaceSpecAt(pagePoint);
          }}
        />
      )}
      {placingSpec && cursorPos && (
        <div
          className="sc-ghost-preview"
          style={{
            left: cursorPos.x,
            top: cursorPos.y,
            width: 560,
            height: 640,
            transform: `translate(-50%, -50%) scale(${zoomFactor})`,
            opacity: 0.52,
          }}
        >
          <SpecCardView
            title={`Spec ${nextSpecNumber}`}
            markdown={DEFAULT_SPEC_MARKDOWN}
            w={560}
            zoom={zoomFactor}
            interactive={false}
          />
        </div>
      )}
      {!placingSpec && currentToolId === 'note' && cursorPos && (
        <div
          className="sc-ghost-preview tl-note__container"
          style={{
            left: cursorPos.x,
            top: cursorPos.y,
            width: 200,
            height: 200,
            transform: `translate(-50%, -50%) scale(${zoomFactor})`,
            backgroundColor: nextNoteColors.backgroundColor,
            borderColor: nextNoteColors.borderColor,
            opacity: 0.55,
          }}
        />
      )}
      {minimapVisible && (
        <div
          className="sc-interactive"
          style={{
            position: 'fixed',
            right: commentsOpen ? 'calc(var(--sc-drawer-w) + 20px)' : 12,
            bottom: 56,
            zIndex: 355,
            borderRadius: 'var(--sc-radius-md)',
            border: '1px solid var(--sc-border)',
            overflow: 'hidden',
            boxShadow: 'var(--sc-shadow-pill)',
            background: 'var(--sc-bar-bg)',
          }}
        >
          <DefaultMinimap />
        </div>
      )}
    </>
  );
}
