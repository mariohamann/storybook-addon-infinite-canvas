import { ChevronDownIcon, StorybookIcon } from '@storybook/icons';
import { useActions, useEditor, useValue } from 'tldraw';
import { t } from 'ttag';
import {
  IcButton,
  IcDropdownMenu,
  IcDropdownMenuCheckboxItem,
  IcDropdownMenuContent,
  IcDropdownMenuItem,
  IcDropdownMenuRadioGroup,
  IcDropdownMenuRadioItem,
  IcDropdownMenuSeparator,
  IcDropdownMenuSub,
  IcDropdownMenuSubContent,
  IcDropdownMenuSubTrigger,
  IcDropdownMenuTrigger,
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
    <IcDropdownMenu>
      <IcDropdownMenuTrigger asChild>
        <IcButton aria-label={t`Main menu`} tooltip={t`Board menu`}>
          <span style={{ color: 'var(--ic-accent)', display: 'inline-flex' }}>
            <StorybookIcon size={15} />
          </span>
          <ChevronDownIcon size={10} />
        </IcButton>
      </IcDropdownMenuTrigger>
      <IcDropdownMenuContent align="start">
        <IcDropdownMenuItem onSelect={onOpenStories}>{t`Add story…`}</IcDropdownMenuItem>
        <IcDropdownMenuItem onSelect={onAddSpec}>{t`New Markdown spec…`}</IcDropdownMenuItem>
        <IcDropdownMenuItem onSelect={() => runAction('insert-media')}>
          {t`Insert image / media…`}
        </IcDropdownMenuItem>
        <IcDropdownMenuItem onSelect={() => runAction('insert-embed')}>
          {t`Insert embed URL…`}
        </IcDropdownMenuItem>

        <IcDropdownMenuSeparator />

        <IcDropdownMenuSub>
          <IcDropdownMenuSubTrigger>{t`Edit`}</IcDropdownMenuSubTrigger>
          <IcDropdownMenuSubContent>
            <IcDropdownMenuItem shortcut="⌘Z" onSelect={() => runAction('undo')}>
              {t`Undo`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem shortcut="⇧⌘Z" onSelect={() => runAction('redo')}>
              {t`Redo`}
            </IcDropdownMenuItem>
            <IcDropdownMenuSeparator />
            <IcDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⌘X"
              onSelect={() => runAction('cut')}
            >
              {t`Cut`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⌘C"
              onSelect={() => runAction('copy')}
            >
              {t`Copy`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem shortcut="⌘V" onSelect={() => runAction('paste')}>
              {t`Paste`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⌘D"
              onSelect={() => runAction('duplicate')}
            >
              {t`Duplicate`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem
              disabled={!hasSelection}
              danger
              shortcut="⌫"
              onSelect={() => runAction('delete')}
            >
              {t`Delete`}
            </IcDropdownMenuItem>
            <IcDropdownMenuSeparator />
            <IcDropdownMenuItem disabled={!hasSelection} onSelect={onWrapInSection}>
              {t`Wrap in section`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⌘G"
              onSelect={() => runAction('group')}
            >
              {t`Group`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem
              disabled={!hasSelection}
              shortcut="⇧⌘G"
              onSelect={() => runAction('ungroup')}
            >
              {t`Ungroup`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem disabled={!hasSelection} onSelect={() => runAction('toggle-lock')}>
              {t`Lock / Unlock`}
            </IcDropdownMenuItem>
            <IcDropdownMenuSeparator />
            <IcDropdownMenuItem shortcut="⌘A" onSelect={() => runAction('select-all')}>
              {t`Select all`}
            </IcDropdownMenuItem>
          </IcDropdownMenuSubContent>
        </IcDropdownMenuSub>

        <IcDropdownMenuSub>
          <IcDropdownMenuSubTrigger>{t`View`}</IcDropdownMenuSubTrigger>
          <IcDropdownMenuSubContent>
            <IcDropdownMenuItem shortcut="⌘+" onSelect={() => runAction('zoom-in')}>
              {t`Zoom in`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem shortcut="⌘-" onSelect={() => runAction('zoom-out')}>
              {t`Zoom out`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem shortcut="⇧0" onSelect={() => runAction('reset-zoom')}>
              {t`Zoom to 100%`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem shortcut="⇧1" onSelect={onZoomFit}>
              {t`Zoom to fit`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem disabled={!hasSelection} shortcut="⇧2" onSelect={onZoomSelection}>
              {t`Zoom to selection`}
            </IcDropdownMenuItem>
            <IcDropdownMenuSeparator />
            <IcDropdownMenuItem onSelect={() => window.open(window.location.href, '_blank')}>
              {t`Open canvas in new tab`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem onSelect={() => window.location.reload()}>
              {t`Reload canvas`}
            </IcDropdownMenuItem>
            <IcDropdownMenuSeparator />
            <IcDropdownMenuCheckboxItem
              checked={isGridMode}
              onSelect={() => runAction('toggle-grid')}
            >
              {t`Show grid`}
            </IcDropdownMenuCheckboxItem>
            <IcDropdownMenuCheckboxItem checked={minimapVisible} onSelect={onToggleMinimap}>
              {t`Show minimap`}
            </IcDropdownMenuCheckboxItem>
            <IcDropdownMenuCheckboxItem
              checked={isFocusMode}
              shortcut="⌘."
              onSelect={() => runAction('toggle-focus-mode')}
            >
              {t`Focus mode`}
            </IcDropdownMenuCheckboxItem>
          </IcDropdownMenuSubContent>
        </IcDropdownMenuSub>

        <IcDropdownMenuSub>
          <IcDropdownMenuSubTrigger>{t`Export`}</IcDropdownMenuSubTrigger>
          <IcDropdownMenuSubContent>
            <IcDropdownMenuItem onSelect={() => runAction('export-all-as-png')}>
              {t`Export page as PNG`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem onSelect={() => runAction('export-all-as-svg')}>
              {t`Export page as SVG`}
            </IcDropdownMenuItem>
            <IcDropdownMenuSeparator />
            <IcDropdownMenuItem
              disabled={!hasSelection}
              onSelect={() => runAction('export-as-png')}
            >
              {t`Export selection as PNG`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem
              disabled={!hasSelection}
              onSelect={() => runAction('export-as-svg')}
            >
              {t`Export selection as SVG`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem disabled={!hasSelection} onSelect={() => runAction('copy-as-png')}>
              {t`Copy selection as PNG`}
            </IcDropdownMenuItem>
            <IcDropdownMenuItem disabled={!hasSelection} onSelect={() => runAction('copy-as-svg')}>
              {t`Copy selection as SVG`}
            </IcDropdownMenuItem>
            <IcDropdownMenuSeparator />
            <IcDropdownMenuCheckboxItem
              checked={!exportBackground}
              onSelect={() => runAction('toggle-transparent')}
            >
              {t`Transparent background`}
            </IcDropdownMenuCheckboxItem>
            <IcDropdownMenuItem shortcut="⌘P" onSelect={() => runAction('print')}>
              {t`Print…`}
            </IcDropdownMenuItem>
          </IcDropdownMenuSubContent>
        </IcDropdownMenuSub>

        <IcDropdownMenuSub>
          <IcDropdownMenuSubTrigger>{t`Preferences`}</IcDropdownMenuSubTrigger>
          <IcDropdownMenuSubContent>
            <IcDropdownMenuCheckboxItem
              checked={isGridMode}
              shortcut="⌘'"
              onSelect={() => runAction('toggle-grid')}
            >
              {t`Show grid`}
            </IcDropdownMenuCheckboxItem>
            <IcDropdownMenuCheckboxItem
              checked={isSnapMode}
              onSelect={() => runAction('toggle-snap-mode')}
            >
              {t`Always snap`}
            </IcDropdownMenuCheckboxItem>
            <IcDropdownMenuCheckboxItem
              checked={isToolLocked}
              onSelect={() => runAction('toggle-tool-lock')}
            >
              {t`Tool lock`}
            </IcDropdownMenuCheckboxItem>
            <IcDropdownMenuCheckboxItem
              checked={edgeScrollSpeed > 0}
              onSelect={() => runAction('toggle-edge-scrolling')}
            >
              {t`Edge scrolling`}
            </IcDropdownMenuCheckboxItem>
            <IcDropdownMenuCheckboxItem
              checked={isDynamicSizeMode}
              onSelect={() => runAction('toggle-dynamic-size-mode')}
            >
              {t`Dynamic resize`}
            </IcDropdownMenuCheckboxItem>
            <IcDropdownMenuCheckboxItem
              checked={isPasteAtCursorMode}
              onSelect={() => runAction('toggle-paste-at-cursor')}
            >
              {t`Paste at cursor`}
            </IcDropdownMenuCheckboxItem>
            <IcDropdownMenuSeparator />
            <IcDropdownMenuSub>
              <IcDropdownMenuSubTrigger>{t`Appearance`}</IcDropdownMenuSubTrigger>
              <IcDropdownMenuSubContent>
                <IcDropdownMenuRadioGroup
                  value={colorScheme}
                  onValueChange={(value) => {
                    if (value === 'light' || value === 'dark' || value === 'system') {
                      editor.user.updateUserPreferences({ colorScheme: value });
                    }
                  }}
                >
                  <IcDropdownMenuRadioItem value="system">
                    {t`System / Storybook`}
                  </IcDropdownMenuRadioItem>
                  <IcDropdownMenuRadioItem value="light">{t`Light`}</IcDropdownMenuRadioItem>
                  <IcDropdownMenuRadioItem value="dark">{t`Dark`}</IcDropdownMenuRadioItem>
                </IcDropdownMenuRadioGroup>
              </IcDropdownMenuSubContent>
            </IcDropdownMenuSub>
          </IcDropdownMenuSubContent>
        </IcDropdownMenuSub>

        <IcDropdownMenuSeparator />

        <IcDropdownMenuItem shortcut="⌘/" onSelect={() => runAction('open-kbd-shortcuts')}>
          {t`Keyboard shortcuts`}
        </IcDropdownMenuItem>
        <IcDropdownMenuItem disabled shortcut="/">
          {t`Cursor chat (press / on canvas)`}
        </IcDropdownMenuItem>
      </IcDropdownMenuContent>
    </IcDropdownMenu>
  );
}
