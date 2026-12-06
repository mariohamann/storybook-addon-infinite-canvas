import { useEffect } from 'react';
import { useActions, useEditor, type TLShapeId } from 'tldraw';

/** FigJam-compatible keyboard shortcuts (S sticky, ⇧S section, M marker, ⇧M highlighter, D spec, ⇧C connector, ⌘' grid, ⌃⌥T tidy up, ⇧⌘L lock). */
export function useCanvasShortcuts({
  expandedShapeId,
  onStartPlaceSpec,
}: {
  expandedShapeId: TLShapeId | null;
  onStartPlaceSpec: () => void;
}) {
  const editor = useEditor();
  const actions = useActions();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (expandedShapeId) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          editor.getEditingShapeId() !== null)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && event.key === "'") {
        event.preventDefault();
        actions['toggle-grid']?.onSelect('kbd');
        return;
      }
      if (event.ctrlKey && event.altKey && key === 't') {
        event.preventDefault();
        actions['stack-horizontal']?.onSelect('kbd');
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && key === 'l') {
        event.preventDefault();
        actions['toggle-lock']?.onSelect('kbd');
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (key === 's' && event.shiftKey) {
        event.preventDefault();
        editor.setCurrentTool('frame');
      } else if (key === 's' && !event.shiftKey) {
        event.preventDefault();
        editor.setCurrentTool('note');
      } else if (key === 'm' && event.shiftKey) {
        event.preventDefault();
        editor.setCurrentTool('highlight');
      } else if (key === 'm' && !event.shiftKey) {
        event.preventDefault();
        editor.setCurrentTool('draw');
      } else if (key === 'c' && event.shiftKey) {
        event.preventDefault();
        editor.setCurrentTool('arrow');
      } else if (key === 'd' && !event.shiftKey) {
        event.preventDefault();
        onStartPlaceSpec();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [actions, editor, expandedShapeId, onStartPlaceSpec]);
}
