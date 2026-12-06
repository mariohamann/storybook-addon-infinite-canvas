import { useState } from 'react';
import { ChevronDownIcon, StorybookIcon } from '@storybook/icons';
import {
  DefaultColorStyle,
  DefaultSizeStyle,
  TldrawUiIcon,
  useActions,
  useEditor,
  useTools,
  useValue,
  type TLUiIconType,
} from 'tldraw';
import { SpecDocIcon } from '../ui/icons.tsx';
import {
  ScButton,
  ScDropdownMenu,
  ScDropdownMenuCheckboxItem,
  ScDropdownMenuContent,
  ScDropdownMenuItem,
  ScDropdownMenuTrigger,
} from '../ui/primitives.tsx';

function TlIcon({ icon }: { icon: TLUiIconType }) {
  return <TldrawUiIcon icon={icon} label="" />;
}

const DRAW_COLORS = [
  { id: 'black', hex: '#1d1d1d', label: 'Black' },
  { id: 'grey', hex: '#9fa8b2', label: 'Grey' },
  { id: 'blue', hex: '#4465e9', label: 'Blue' },
  { id: 'light-blue', hex: '#4ba1f1', label: 'Light Blue' },
  { id: 'green', hex: '#099268', label: 'Green' },
  { id: 'yellow', hex: '#f1ac4b', label: 'Yellow' },
  { id: 'orange', hex: '#e16919', label: 'Orange' },
  { id: 'red', hex: '#e03131', label: 'Red' },
  { id: 'violet', hex: '#ae3ec9', label: 'Violet' },
] as const;

const DRAW_SIZES = [
  { id: 's', label: 'Thin', short: 'S' },
  { id: 'm', label: 'Medium', short: 'M' },
  { id: 'l', label: 'Thick', short: 'L' },
  { id: 'xl', label: 'Extra thick', short: 'XL' },
] as const;

const GEO_SHAPES: readonly {
  id: string;
  label: string;
  icon: TLUiIconType;
  shortcut?: string;
}[] = [
  { id: 'rectangle', label: 'Rectangle', icon: 'geo-rectangle', shortcut: 'R' },
  { id: 'ellipse', label: 'Ellipse', icon: 'geo-ellipse', shortcut: 'O' },
  { id: 'diamond', label: 'Diamond', icon: 'geo-diamond' },
  { id: 'triangle', label: 'Triangle', icon: 'geo-triangle' },
  { id: 'oval', label: 'Pill / Oval', icon: 'geo-oval' },
  { id: 'hexagon', label: 'Hexagon', icon: 'geo-hexagon' },
  { id: 'rhombus', label: 'Rhombus', icon: 'geo-rhombus' },
  { id: 'star', label: 'Star', icon: 'geo-star' },
  { id: 'cloud', label: 'Cloud', icon: 'geo-cloud' },
  { id: 'check-box', label: 'Checkbox', icon: 'geo-check-box' },
  { id: 'x-box', label: 'X Box', icon: 'geo-x-box' },
  { id: 'arrow-right', label: 'Right arrow', icon: 'geo-arrow-right' },
  { id: 'arrow-left', label: 'Left arrow', icon: 'geo-arrow-left' },
  { id: 'arrow-up', label: 'Up arrow', icon: 'geo-arrow-up' },
  { id: 'arrow-down', label: 'Down arrow', icon: 'geo-arrow-down' },
];

export function EditorToolbar({
  onAddStory,
  onAddSpec,
  placingSpec = false,
  commentsOpen = false,
  onToggleComments,
  openCommentCount,
}: {
  onAddStory: () => void;
  onAddSpec: () => void;
  placingSpec?: boolean;
  commentsOpen?: boolean;
  onToggleComments?: () => void;
  openCommentCount: number;
}) {
  const editor = useEditor();
  const tools = useTools();
  const actions = useActions();
  const [lastShapeTool, setLastShapeTool] = useState<string>('rectangle');
  const [lastDrawTool, setLastDrawTool] = useState<'draw' | 'highlight' | 'eraser'>('draw');
  const [lastConnectorTool, setLastConnectorTool] = useState<'arrow' | 'line'>('arrow');

  const currentToolId = useValue('current tool', () => editor.getCurrentToolId(), [editor]);
  const canUndo = useValue('can undo', () => editor.getCanUndo(), [editor]);
  const canRedo = useValue('can redo', () => editor.getCanRedo(), [editor]);
  const currentColor = useValue(
    'next draw color',
    () => editor.getStyleForNextShape(DefaultColorStyle),
    [editor],
  );
  const currentSize = useValue(
    'next draw size',
    () => editor.getStyleForNextShape(DefaultSizeStyle),
    [editor],
  );

  const selectTool = (toolId: string) => {
    const tool = tools[toolId];
    if (tool) {
      tool.onSelect('toolbar');
    } else {
      editor.setCurrentTool(toolId);
    }
  };

  const isConnectorActive = currentToolId === 'arrow' || currentToolId === 'line';
  const activeConnectorTool = isConnectorActive
    ? (currentToolId as 'arrow' | 'line')
    : lastConnectorTool;

  const isShapeActive = currentToolId === 'geo';
  const activeShapeIcon: TLUiIconType =
    GEO_SHAPES.find((shape) => shape.id === lastShapeTool)?.icon ?? 'geo-rectangle';
  const isDrawActive =
    currentToolId === 'draw' || currentToolId === 'highlight' || currentToolId === 'eraser';
  const activeDrawTool = isDrawActive
    ? (currentToolId as 'draw' | 'highlight' | 'eraser')
    : lastDrawTool;

  return (
    <div className="sc-toolbar-stack">
      {/* Stacked FigJam-style contextual drawing sub-bar */}
      {isDrawActive && (
        <div className="sc-pill sc-subtoolbar" role="toolbar" aria-label="Drawing options">
          <ScButton
            iconOnly
            softActive
            active={currentToolId === 'draw'}
            aria-label="Marker"
            tooltip="Marker"
            shortcut="M"
            onClick={() => {
              setLastDrawTool('draw');
              selectTool('draw');
            }}
          >
            <TlIcon icon="tool-pencil" />
          </ScButton>
          <ScButton
            iconOnly
            softActive
            active={currentToolId === 'highlight'}
            aria-label="Highlighter"
            tooltip="Highlighter"
            shortcut="⇧M"
            onClick={() => {
              setLastDrawTool('highlight');
              selectTool('highlight');
            }}
          >
            <TlIcon icon="tool-highlight" />
          </ScButton>
          <ScButton
            iconOnly
            softActive
            active={currentToolId === 'eraser'}
            aria-label="Eraser"
            tooltip="Eraser"
            shortcut="E"
            onClick={() => {
              setLastDrawTool('eraser');
              selectTool('eraser');
            }}
          >
            <TlIcon icon="tool-eraser" />
          </ScButton>

          {currentToolId !== 'eraser' && (
            <>
              <div className="sc-sep-v" />
              {DRAW_SIZES.map((sz) => (
                <ScButton
                  key={sz.id}
                  size="sm"
                  softActive
                  active={currentSize === sz.id}
                  tooltip={sz.label}
                  onClick={() => editor.setStyleForNextShapes(DefaultSizeStyle, sz.id)}
                >
                  {sz.short}
                </ScButton>
              ))}
              <div className="sc-sep-v" />
              <div
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '0 4px' }}
              >
                {DRAW_COLORS.map((swatch) => (
                  <button
                    key={swatch.id}
                    type="button"
                    className="sc-sub-swatch"
                    title={swatch.label}
                    aria-label={swatch.label}
                    data-active={currentColor === swatch.id ? 'true' : undefined}
                    style={{ background: swatch.hex }}
                    onClick={() => editor.setStyleForNextShapes(DefaultColorStyle, swatch.id)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Main FigJam-style bottom pill */}
      <div className="sc-pill sc-toolbar-pill" role="toolbar" aria-label="Board tools">
        {/* Group 1: Move (V), Hand (H), Laser (K) */}
        <ScButton
          iconOnly
          active={currentToolId === 'select'}
          aria-label="Select tool"
          tooltip="Move"
          shortcut="V"
          onClick={() => selectTool('select')}
        >
          <TlIcon icon="tool-pointer" />
        </ScButton>
        <ScButton
          iconOnly
          active={currentToolId === 'hand'}
          aria-label="Hand tool"
          tooltip="Hand (pan)"
          shortcut="H"
          onClick={() => selectTool('hand')}
        >
          <TlIcon icon="tool-hand" />
        </ScButton>
        <ScButton
          iconOnly
          active={currentToolId === 'laser'}
          aria-label="Laser pointer"
          tooltip="Laser pointer"
          shortcut="K"
          onClick={() => selectTool('laser')}
        >
          <TlIcon icon="tool-laser" />
        </ScButton>

        <div className="sc-sep-v" />

        {/* Group 2: Draw (M), Sticky Note (S), Shapes (R/O), Connector (⇧C / L) */}
        <ScButton
          iconOnly
          active={isDrawActive}
          aria-label="Draw"
          tooltip="Marker"
          shortcut="M"
          onClick={() => selectTool(activeDrawTool)}
        >
          <TlIcon
            icon={
              activeDrawTool === 'highlight'
                ? 'tool-highlight'
                : activeDrawTool === 'eraser'
                  ? 'tool-eraser'
                  : 'tool-pencil'
            }
          />
        </ScButton>

        <ScButton
          iconOnly
          active={currentToolId === 'note'}
          aria-label="Sticky note"
          tooltip="Sticky note"
          shortcut="S"
          onClick={() => selectTool('note')}
        >
          <TlIcon icon="tool-note" />
        </ScButton>

        <div className="sc-tool-group">
          <ScButton
            iconOnly
            active={isShapeActive}
            aria-label="Shape tool"
            tooltip="Shapes"
            shortcut="R"
            onClick={() => selectTool(lastShapeTool)}
          >
            <TlIcon icon={activeShapeIcon} />
          </ScButton>
          <ScDropdownMenu>
            <ScDropdownMenuTrigger asChild>
              <ScButton className="sc-tool-chevron" aria-label="More shapes">
                <ChevronDownIcon size={9} />
              </ScButton>
            </ScDropdownMenuTrigger>
            <ScDropdownMenuContent side="top" align="center">
              {GEO_SHAPES.map((shape) => (
                <ScDropdownMenuItem
                  key={shape.id}
                  shortcut={shape.shortcut}
                  onSelect={() => {
                    setLastShapeTool(shape.id);
                    selectTool(shape.id);
                  }}
                >
                  <TlIcon icon={shape.icon} />
                  <span>{shape.label}</span>
                </ScDropdownMenuItem>
              ))}
            </ScDropdownMenuContent>
          </ScDropdownMenu>
        </div>

        <div className="sc-tool-group">
          <ScButton
            iconOnly
            active={isConnectorActive}
            aria-label={activeConnectorTool === 'line' ? 'Line' : 'Connector'}
            tooltip={activeConnectorTool === 'line' ? 'Line' : 'Connector'}
            shortcut={activeConnectorTool === 'line' ? 'L' : '⇧C'}
            onClick={() => selectTool(activeConnectorTool)}
          >
            <TlIcon icon={activeConnectorTool === 'line' ? 'tool-line' : 'tool-arrow'} />
          </ScButton>
          <ScDropdownMenu>
            <ScDropdownMenuTrigger asChild>
              <ScButton className="sc-tool-chevron" aria-label="More connector tools">
                <ChevronDownIcon size={9} />
              </ScButton>
            </ScDropdownMenuTrigger>
            <ScDropdownMenuContent side="top" align="start">
              <ScDropdownMenuCheckboxItem
                checked={currentToolId === 'arrow'}
                shortcut="⇧C"
                onSelect={() => {
                  setLastConnectorTool('arrow');
                  selectTool('arrow');
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <TlIcon icon="tool-arrow" /> Connector arrow
                </span>
              </ScDropdownMenuCheckboxItem>
              <ScDropdownMenuCheckboxItem
                checked={currentToolId === 'line'}
                shortcut="L"
                onSelect={() => {
                  setLastConnectorTool('line');
                  selectTool('line');
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <TlIcon icon="tool-line" /> Line
                </span>
              </ScDropdownMenuCheckboxItem>
            </ScDropdownMenuContent>
          </ScDropdownMenu>
        </div>

        <div className="sc-sep-v" />

        {/* Group 3: Text (T), Section (⇧S), Spec (D), Comment (C) */}
        <ScButton
          iconOnly
          active={currentToolId === 'text'}
          aria-label="Text"
          tooltip="Text"
          shortcut="T"
          onClick={() => selectTool('text')}
        >
          <TlIcon icon="tool-text" />
        </ScButton>

        <ScButton
          iconOnly
          active={currentToolId === 'frame'}
          aria-label="Section"
          tooltip="Section"
          shortcut="⇧S"
          onClick={() => selectTool('frame')}
        >
          <TlIcon icon="tool-frame" />
        </ScButton>

        <ScButton
          iconOnly
          active={placingSpec}
          aria-label="Add spec document"
          tooltip="Spec"
          shortcut="D"
          onClick={onAddSpec}
        >
          <SpecDocIcon size={16} />
        </ScButton>

        <ScButton
          iconOnly
          active={currentToolId === 'comment' || commentsOpen}
          aria-label="Comment tool"
          tooltip={openCommentCount > 0 ? `Comments (${openCommentCount} open)` : 'Comments'}
          shortcut="C"
          style={{ position: 'relative' }}
          onClick={() => {
            if (onToggleComments) {
              onToggleComments();
            } else {
              selectTool('comment');
            }
          }}
        >
          <TlIcon icon="comment" />
          {openCommentCount > 0 && currentToolId !== 'comment' && (
            <span className="sc-unread-dot" aria-hidden="true" />
          )}
        </ScButton>

        <div className="sc-sep-v" />

        {/* Group 4: Storybook Story, Media, Undo/Redo */}
        <ScButton
          variant="subtle"
          aria-label="Add story"
          tooltip="Add Storybook story"
          onClick={onAddStory}
        >
          <span style={{ color: 'var(--sc-accent)', display: 'inline-flex' }}>
            <StorybookIcon size={14} />
          </span>
          <span>Story</span>
        </ScButton>

        <ScButton
          iconOnly
          aria-label="Insert image or media"
          tooltip="Insert image / media"
          onClick={() => actions['insert-media']?.onSelect('toolbar')}
        >
          <TlIcon icon="tool-media" />
        </ScButton>

        <div className="sc-sep-v" />

        <ScButton
          iconOnly
          disabled={!canUndo}
          aria-label="Undo"
          tooltip="Undo"
          shortcut="⌘Z"
          onClick={() => editor.undo()}
        >
          <TlIcon icon="undo" />
        </ScButton>
        <ScButton
          iconOnly
          disabled={!canRedo}
          aria-label="Redo"
          tooltip="Redo"
          shortcut="⇧⌘Z"
          onClick={() => editor.redo()}
        >
          <TlIcon icon="redo" />
        </ScButton>
      </div>
    </div>
  );
}
