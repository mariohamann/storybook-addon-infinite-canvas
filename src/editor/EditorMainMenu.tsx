import { ChevronDownIcon, StorybookIcon } from '@storybook/icons';
import { useActions, useEditor, useValue } from 'tldraw';
import {
  ScButton,
  ScDropdownMenu,
  ScDropdownMenuCheckboxItem,
  ScDropdownMenuContent,
  ScDropdownMenuItem,
  ScDropdownMenuRadioGroup,
  ScDropdownMenuRadioItem,
  ScDropdownMenuSeparator,
  ScDropdownMenuSub,
  ScDropdownMenuSubContent,
  ScDropdownMenuSubTrigger,
  ScDropdownMenuTrigger,
} from '../ui/primitives.tsx';

export function EditorMainMenu({
  onOpenStories,
  onAddSpec,
  onWrapInSection,
  onToggleMinimap,
  onZoomFit,
  onZoomSelection,
  minimapVisible,
}: {
  onOpenStories: () => void;
  onAddSpec: () => void;
  onWrapInSection: () => void;
  onToggleMinimap: () => void;
  onZoomFit: () => void;
  onZoomSelection: () => void;
  minimapVisible: boolean;
}) {
  const editor = useEditor();
  const actions = useActions();

  const hasSelection = useValue('has selection', () => editor.getSelectedShapeIds().length > 0, [
    editor,
  ]);
  const isGridMode = useValue('grid mode', () => editor.getInstanceState().isGridMode, [editor]);
  const isSnapMode = useValue('snap mode', () => editor.user.getIsSnapMode(), [editor]);
  const isToolLocked = useValue('tool lock', () => editor.getInstanceState().isToolLocked, [
    editor,
  ]);
  const isFocusMode = useValue('focus mode', () => editor.getInstanceState().isFocusMode, [editor]);
  const exportBackground = useValue('export bg', () => editor.getInstanceState().exportBackground, [
    editor,
  ]);
  const edgeScrollSpeed = useValue('edge scroll', () => editor.user.getEdgeScrollSpeed(), [editor]);
  const isDynamicSizeMode = useValue('dynamic size', () => editor.user.getIsDynamicResizeMode(), [
    editor,
  ]);
  const isPasteAtCursorMode = useValue(
    'paste at cursor',
    () => editor.user.getIsPasteAtCursorMode(),
    [editor],
  );
  const colorScheme = useValue(
    'color scheme',
    () => editor.user.getUserPreferences().colorScheme ?? 'system',
    [editor],
  );

  const runAction = (id: string) => {
    actions[id]?.onSelect('menu');
  };

  return (
    <ScDropdownMenu>
      <ScDropdownMenuTrigger asChild>
        <ScButton aria-label="Main menu" tooltip="Board menu">
          <span style={{ color: 'var(--sc-accent)', display: 'inline-flex' }}>
            <StorybookIcon size={15} />
          </span>
          <ChevronDownIcon size={10} />
        </ScButton>
      </ScDropdownMenuTrigger>
      <ScDropdownMenuContent align="start">
        <ScDropdownMenuItem onSelect={onOpenStories}>Add story to board…</ScDropdownMenuItem>
        <ScDropdownMenuItem onSelect={onAddSpec}>New Markdown spec…</ScDropdownMenuItem>
        <ScDropdownMenuItem onSelect={() => runAction('insert-media')}>
          Insert image / media…
        </ScDropdownMenuItem>
        <ScDropdownMenuItem onSelect={() => runAction('insert-embed')}>
          Insert embed URL…
        </ScDropdownMenuItem>

        <ScDropdownMenuSeparator />

        <ScDropdownMenuSub>
          <ScDropdownMenuSubTrigger>Edit</ScDropdownMenuSubTrigger>
          <ScDropdownMenuSubContent>
            <ScDropdownMenuItem shortcut="⌘Z" onSelect={() => runAction('undo')}>
              Undo
            </ScDropdownMenuItem>
            <ScDropdownMenuItem shortcut="⇧⌘Z" onSelect={() => runAction('redo')}>
              Redo
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⌘X"
              onSelect={() => runAction('cut')}
            >
              Cut
            </ScDropdownMenuItem>
            <ScDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⌘C"
              onSelect={() => runAction('copy')}
            >
              Copy
            </ScDropdownMenuItem>
            <ScDropdownMenuItem shortcut="⌘V" onSelect={() => runAction('paste')}>
              Paste
            </ScDropdownMenuItem>
            <ScDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⌘D"
              onSelect={() => runAction('duplicate')}
            >
              Duplicate
            </ScDropdownMenuItem>
            <ScDropdownMenuItem
              disabled={!hasSelection}
              danger
              shortcut="⌫"
              onSelect={() => runAction('delete')}
            >
              Delete
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuItem disabled={!hasSelection} onSelect={onWrapInSection}>
              Wrap in section
            </ScDropdownMenuItem>
            <ScDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⌘G"
              onSelect={() => runAction('group')}
            >
              Group
            </ScDropdownMenuItem>
            <ScDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⇧⌘G"
              onSelect={() => runAction('ungroup')}
            >
              Ungroup
            </ScDropdownMenuItem>
            <ScDropdownMenuItem disabled={!hasSelection} onSelect={() => runAction('toggle-lock')}>
              Lock / Unlock
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuItem shortcut="⌘A" onSelect={() => runAction('select-all')}>
              Select all
            </ScDropdownMenuItem>
          </ScDropdownMenuSubContent>
        </ScDropdownMenuSub>

        <ScDropdownMenuSub>
          <ScDropdownMenuSubTrigger>View</ScDropdownMenuSubTrigger>
          <ScDropdownMenuSubContent>
            <ScDropdownMenuItem shortcut="⌘+" onSelect={() => runAction('zoom-in')}>
              Zoom in
            </ScDropdownMenuItem>
            <ScDropdownMenuItem shortcut="⌘-" onSelect={() => runAction('zoom-out')}>
              Zoom out
            </ScDropdownMenuItem>
            <ScDropdownMenuItem shortcut="⇧0" onSelect={() => runAction('reset-zoom')}>
              Zoom to 100%
            </ScDropdownMenuItem>
            <ScDropdownMenuItem shortcut="⇧1" onSelect={onZoomFit}>
              Zoom to fit
            </ScDropdownMenuItem>
            <ScDropdownMenuItem disabled={!hasSelection} shortcut="⇧2" onSelect={onZoomSelection}>
              Zoom to selection
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuItem onSelect={() => window.open(window.location.href, '_blank')}>
              Open canvas in new tab
            </ScDropdownMenuItem>
            <ScDropdownMenuItem onSelect={() => window.location.reload()}>
              Reload canvas
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuCheckboxItem
              checked={isGridMode}
              onSelect={() => runAction('toggle-grid')}
            >
              Show grid
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem checked={minimapVisible} onSelect={onToggleMinimap}>
              Show minimap
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={isFocusMode}
              shortcut="⌘."
              onSelect={() => runAction('toggle-focus-mode')}
            >
              Focus mode
            </ScDropdownMenuCheckboxItem>
          </ScDropdownMenuSubContent>
        </ScDropdownMenuSub>

        <ScDropdownMenuSub>
          <ScDropdownMenuSubTrigger>Export</ScDropdownMenuSubTrigger>
          <ScDropdownMenuSubContent>
            <ScDropdownMenuItem onSelect={() => runAction('export-all-as-png')}>
              Export page as PNG
            </ScDropdownMenuItem>
            <ScDropdownMenuItem onSelect={() => runAction('export-all-as-svg')}>
              Export page as SVG
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuItem
              disabled={!hasSelection}
              onSelect={() => runAction('export-as-png')}
            >
              Export selection as PNG
            </ScDropdownMenuItem>
            <ScDropdownMenuItem
              disabled={!hasSelection}
              onSelect={() => runAction('export-as-svg')}
            >
              Export selection as SVG
            </ScDropdownMenuItem>
            <ScDropdownMenuItem disabled={!hasSelection} onSelect={() => runAction('copy-as-png')}>
              Copy selection as PNG
            </ScDropdownMenuItem>
            <ScDropdownMenuItem disabled={!hasSelection} onSelect={() => runAction('copy-as-svg')}>
              Copy selection as SVG
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuCheckboxItem
              checked={!exportBackground}
              onSelect={() => runAction('toggle-transparent')}
            >
              Transparent background
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuItem shortcut="⌘P" onSelect={() => runAction('print')}>
              Print…
            </ScDropdownMenuItem>
          </ScDropdownMenuSubContent>
        </ScDropdownMenuSub>

        <ScDropdownMenuSub>
          <ScDropdownMenuSubTrigger>Preferences</ScDropdownMenuSubTrigger>
          <ScDropdownMenuSubContent>
            <ScDropdownMenuCheckboxItem
              checked={isGridMode}
              shortcut="⌘'"
              onSelect={() => runAction('toggle-grid')}
            >
              Show grid
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={isSnapMode}
              onSelect={() => runAction('toggle-snap-mode')}
            >
              Always snap
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={isToolLocked}
              onSelect={() => runAction('toggle-tool-lock')}
            >
              Tool lock
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={edgeScrollSpeed > 0}
              onSelect={() => runAction('toggle-edge-scrolling')}
            >
              Edge scrolling
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={isDynamicSizeMode}
              onSelect={() => runAction('toggle-dynamic-size-mode')}
            >
              Dynamic resize
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={isPasteAtCursorMode}
              onSelect={() => runAction('toggle-paste-at-cursor')}
            >
              Paste at cursor
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuSub>
              <ScDropdownMenuSubTrigger>Appearance</ScDropdownMenuSubTrigger>
              <ScDropdownMenuSubContent>
                <ScDropdownMenuRadioGroup
                  value={colorScheme}
                  onValueChange={(value) => {
                    if (value === 'light' || value === 'dark' || value === 'system') {
                      editor.user.updateUserPreferences({ colorScheme: value });
                    }
                  }}
                >
                  <ScDropdownMenuRadioItem value="system">
                    System / Storybook
                  </ScDropdownMenuRadioItem>
                  <ScDropdownMenuRadioItem value="light">Light</ScDropdownMenuRadioItem>
                  <ScDropdownMenuRadioItem value="dark">Dark</ScDropdownMenuRadioItem>
                </ScDropdownMenuRadioGroup>
              </ScDropdownMenuSubContent>
            </ScDropdownMenuSub>
          </ScDropdownMenuSubContent>
        </ScDropdownMenuSub>

        <ScDropdownMenuSeparator />

        <ScDropdownMenuItem shortcut="⌘/" onSelect={() => runAction('open-kbd-shortcuts')}>
          Keyboard shortcuts
        </ScDropdownMenuItem>
        <ScDropdownMenuItem disabled shortcut="/">
          Cursor chat (press / on canvas)
        </ScDropdownMenuItem>
      </ScDropdownMenuContent>
    </ScDropdownMenu>
  );
}
