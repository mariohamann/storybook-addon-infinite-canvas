import { ChevronDownIcon, StorybookIcon } from '@storybook/icons';
import { useActions, useEditor, useValue } from 'tldraw';
import { t } from 'ttag';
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
        <ScButton aria-label={t`Main menu`} tooltip={t`Board menu`}>
          <span style={{ color: 'var(--sc-accent)', display: 'inline-flex' }}>
            <StorybookIcon size={15} />
          </span>
          <ChevronDownIcon size={10} />
        </ScButton>
      </ScDropdownMenuTrigger>
      <ScDropdownMenuContent align="start">
        <ScDropdownMenuItem onSelect={onOpenStories}>{t`Add story…`}</ScDropdownMenuItem>
        <ScDropdownMenuItem onSelect={onAddSpec}>{t`New Markdown spec…`}</ScDropdownMenuItem>
        <ScDropdownMenuItem onSelect={() => runAction('insert-media')}>
          {t`Insert image / media…`}
        </ScDropdownMenuItem>
        <ScDropdownMenuItem onSelect={() => runAction('insert-embed')}>
          {t`Insert embed URL…`}
        </ScDropdownMenuItem>

        <ScDropdownMenuSeparator />

        <ScDropdownMenuSub>
          <ScDropdownMenuSubTrigger>{t`Edit`}</ScDropdownMenuSubTrigger>
          <ScDropdownMenuSubContent>
            <ScDropdownMenuItem shortcut="⌘Z" onSelect={() => runAction('undo')}>
              {t`Undo`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem shortcut="⇧⌘Z" onSelect={() => runAction('redo')}>
              {t`Redo`}
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⌘X"
              onSelect={() => runAction('cut')}
            >
              {t`Cut`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⌘C"
              onSelect={() => runAction('copy')}
            >
              {t`Copy`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem shortcut="⌘V" onSelect={() => runAction('paste')}>
              {t`Paste`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⌘D"
              onSelect={() => runAction('duplicate')}
            >
              {t`Duplicate`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem
              disabled={!hasSelection}
              danger
              shortcut="⌫"
              onSelect={() => runAction('delete')}
            >
              {t`Delete`}
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuItem disabled={!hasSelection} onSelect={onWrapInSection}>
              {t`Wrap in section`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⌘G"
              onSelect={() => runAction('group')}
            >
              {t`Group`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⇧⌘G"
              onSelect={() => runAction('ungroup')}
            >
              {t`Ungroup`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem disabled={!hasSelection} onSelect={() => runAction('toggle-lock')}>
              {t`Lock / Unlock`}
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuItem shortcut="⌘A" onSelect={() => runAction('select-all')}>
              {t`Select all`}
            </ScDropdownMenuItem>
          </ScDropdownMenuSubContent>
        </ScDropdownMenuSub>

        <ScDropdownMenuSub>
          <ScDropdownMenuSubTrigger>{t`View`}</ScDropdownMenuSubTrigger>
          <ScDropdownMenuSubContent>
            <ScDropdownMenuItem shortcut="⌘+" onSelect={() => runAction('zoom-in')}>
              {t`Zoom in`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem shortcut="⌘-" onSelect={() => runAction('zoom-out')}>
              {t`Zoom out`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem shortcut="⇧0" onSelect={() => runAction('reset-zoom')}>
              {t`Zoom to 100%`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem shortcut="⇧1" onSelect={onZoomFit}>
              {t`Zoom to fit`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem disabled={!hasSelection} shortcut="⇧2" onSelect={onZoomSelection}>
              {t`Zoom to selection`}
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuItem onSelect={() => window.open(window.location.href, '_blank')}>
              {t`Open canvas in new tab`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem onSelect={() => window.location.reload()}>
              {t`Reload canvas`}
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuCheckboxItem
              checked={isGridMode}
              onSelect={() => runAction('toggle-grid')}
            >
              {t`Show grid`}
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem checked={minimapVisible} onSelect={onToggleMinimap}>
              {t`Show minimap`}
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={isFocusMode}
              shortcut="⌘."
              onSelect={() => runAction('toggle-focus-mode')}
            >
              {t`Focus mode`}
            </ScDropdownMenuCheckboxItem>
          </ScDropdownMenuSubContent>
        </ScDropdownMenuSub>

        <ScDropdownMenuSub>
          <ScDropdownMenuSubTrigger>{t`Export`}</ScDropdownMenuSubTrigger>
          <ScDropdownMenuSubContent>
            <ScDropdownMenuItem onSelect={() => runAction('export-all-as-png')}>
              {t`Export page as PNG`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem onSelect={() => runAction('export-all-as-svg')}>
              {t`Export page as SVG`}
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuItem
              disabled={!hasSelection}
              onSelect={() => runAction('export-as-png')}
            >
              {t`Export selection as PNG`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem
              disabled={!hasSelection}
              onSelect={() => runAction('export-as-svg')}
            >
              {t`Export selection as SVG`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem disabled={!hasSelection} onSelect={() => runAction('copy-as-png')}>
              {t`Copy selection as PNG`}
            </ScDropdownMenuItem>
            <ScDropdownMenuItem disabled={!hasSelection} onSelect={() => runAction('copy-as-svg')}>
              {t`Copy selection as SVG`}
            </ScDropdownMenuItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuCheckboxItem
              checked={!exportBackground}
              onSelect={() => runAction('toggle-transparent')}
            >
              {t`Transparent background`}
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuItem shortcut="⌘P" onSelect={() => runAction('print')}>
              {t`Print…`}
            </ScDropdownMenuItem>
          </ScDropdownMenuSubContent>
        </ScDropdownMenuSub>

        <ScDropdownMenuSub>
          <ScDropdownMenuSubTrigger>{t`Preferences`}</ScDropdownMenuSubTrigger>
          <ScDropdownMenuSubContent>
            <ScDropdownMenuCheckboxItem
              checked={isGridMode}
              shortcut="⌘'"
              onSelect={() => runAction('toggle-grid')}
            >
              {t`Show grid`}
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={isSnapMode}
              onSelect={() => runAction('toggle-snap-mode')}
            >
              {t`Always snap`}
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={isToolLocked}
              onSelect={() => runAction('toggle-tool-lock')}
            >
              {t`Tool lock`}
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={edgeScrollSpeed > 0}
              onSelect={() => runAction('toggle-edge-scrolling')}
            >
              {t`Edge scrolling`}
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={isDynamicSizeMode}
              onSelect={() => runAction('toggle-dynamic-size-mode')}
            >
              {t`Dynamic resize`}
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={isPasteAtCursorMode}
              onSelect={() => runAction('toggle-paste-at-cursor')}
            >
              {t`Paste at cursor`}
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuSub>
              <ScDropdownMenuSubTrigger>{t`Appearance`}</ScDropdownMenuSubTrigger>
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
                    {t`System / Storybook`}
                  </ScDropdownMenuRadioItem>
                  <ScDropdownMenuRadioItem value="light">{t`Light`}</ScDropdownMenuRadioItem>
                  <ScDropdownMenuRadioItem value="dark">{t`Dark`}</ScDropdownMenuRadioItem>
                </ScDropdownMenuRadioGroup>
              </ScDropdownMenuSubContent>
            </ScDropdownMenuSub>
          </ScDropdownMenuSubContent>
        </ScDropdownMenuSub>

        <ScDropdownMenuSeparator />

        <ScDropdownMenuItem shortcut="⌘/" onSelect={() => runAction('open-kbd-shortcuts')}>
          {t`Keyboard shortcuts`}
        </ScDropdownMenuItem>
        <ScDropdownMenuItem disabled shortcut="/">
          {t`Cursor chat (press / on canvas)`}
        </ScDropdownMenuItem>
      </ScDropdownMenuContent>
    </ScDropdownMenu>
  );
}
