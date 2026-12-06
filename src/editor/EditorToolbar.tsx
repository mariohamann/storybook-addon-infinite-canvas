import { useState } from 'react';
import { ChevronDownIcon, StorybookIcon } from '@storybook/icons';
import { TldrawUiIcon, useActions, useEditor, useTools, useValue, type TLUiIconType } from 'tldraw';
import { SpecDocIcon } from '../ui/icons.tsx';

function TlIcon({ icon }: { icon: TLUiIconType }) {
  return <TldrawUiIcon icon={icon} label="" />;
}
import {
  ScButton,
  ScDropdownMenu,
  ScDropdownMenuCheckboxItem,
  ScDropdownMenuContent,
  ScDropdownMenuItem,
  ScDropdownMenuTrigger,
} from '../ui/primitives.tsx';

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
  openCommentCount,
}: {
  onAddStory: () => void;
  onAddSpec: () => void;
  openCommentCount: number;
}) {
  const editor = useEditor();
  const tools = useTools();
  const actions = useActions();
  const [lastShapeTool, setLastShapeTool] = useState<string>('rectangle');
  const [lastDrawTool, setLastDrawTool] = useState<'draw' | 'highlight' | 'eraser'>('draw');
  const [lastNavTool, setLastNavTool] = useState<'select' | 'hand' | 'laser'>('select');
  const [lastConnectorTool, setLastConnectorTool] = useState<'arrow' | 'line'>('arrow');

  const currentToolId = useValue('current tool', () => editor.getCurrentToolId(), [editor]);
  const canUndo = useValue('can undo', () => editor.getCanUndo(), [editor]);
  const canRedo = useValue('can redo', () => editor.getCanRedo(), [editor]);

  const selectTool = (toolId: string) => {
    const tool = tools[toolId];
    if (tool) {
      tool.onSelect('toolbar');
    } else {
      editor.setCurrentTool(toolId);
    }
  };

  const isNavActive =
    currentToolId === 'select' || currentToolId === 'hand' || currentToolId === 'laser';
  const activeNavTool = isNavActive ? (currentToolId as 'select' | 'hand' | 'laser') : lastNavTool;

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
    <div className="sc-pill" role="toolbar" aria-label="Board tools">
      {/* Move / Hand / Laser */}
      <div className="sc-tool-group">
        <ScButton
          iconOnly
          active={isNavActive}
          aria-label={
            activeNavTool === 'hand'
              ? 'Hand tool'
              : activeNavTool === 'laser'
                ? 'Laser pointer'
                : 'Select tool'
          }
          tooltip={
            activeNavTool === 'hand'
              ? 'Hand'
              : activeNavTool === 'laser'
                ? 'Laser pointer'
                : 'Select'
          }
          shortcut={activeNavTool === 'hand' ? 'H' : activeNavTool === 'laser' ? 'K' : 'V'}
          onClick={() => selectTool(activeNavTool)}
        >
          <TlIcon
            icon={
              activeNavTool === 'hand'
                ? 'tool-hand'
                : activeNavTool === 'laser'
                  ? 'tool-laser'
                  : 'tool-pointer'
            }
          />
        </ScButton>
        <ScDropdownMenu>
          <ScDropdownMenuTrigger asChild>
            <ScButton className="sc-tool-chevron" aria-label="More pointer tools">
              <ChevronDownIcon size={9} />
            </ScButton>
          </ScDropdownMenuTrigger>
          <ScDropdownMenuContent side="top" align="start">
            <ScDropdownMenuCheckboxItem
              checked={currentToolId === 'select'}
              shortcut="V"
              onSelect={() => {
                setLastNavTool('select');
                selectTool('select');
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <TlIcon icon="tool-pointer" /> Select
              </span>
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={currentToolId === 'hand'}
              shortcut="H"
              onSelect={() => {
                setLastNavTool('hand');
                selectTool('hand');
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <TlIcon icon="tool-hand" /> Hand (pan)
              </span>
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={currentToolId === 'laser'}
              shortcut="K"
              onSelect={() => {
                setLastNavTool('laser');
                selectTool('laser');
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <TlIcon icon="tool-laser" /> Laser pointer
              </span>
            </ScDropdownMenuCheckboxItem>
          </ScDropdownMenuContent>
        </ScDropdownMenu>
      </div>

      <div className="sc-sep-v" />

      {/* First-class Storybook Embed, Spec Doc & Section */}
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
        variant="subtle"
        aria-label="Add spec document"
        tooltip="Add collaborative Markdown spec"
        onClick={onAddSpec}
      >
        <SpecDocIcon size={15} />
        <span>Spec</span>
      </ScButton>

      <ScButton
        iconOnly
        active={currentToolId === 'frame'}
        aria-label="Section"
        tooltip="Section (group stories & notes)"
        shortcut="F"
        onClick={() => selectTool('frame')}
      >
        <TlIcon icon="tool-frame" />
      </ScButton>

      <div className="sc-sep-v" />

      {/* Sticky Note */}
      <ScButton
        iconOnly
        active={currentToolId === 'note'}
        aria-label="Sticky note"
        tooltip="Sticky note"
        shortcut="N"
        onClick={() => selectTool('note')}
      >
        <TlIcon icon="tool-note" />
      </ScButton>

      {/* Connector / Line */}
      <div className="sc-tool-group">
        <ScButton
          iconOnly
          active={isConnectorActive}
          aria-label={activeConnectorTool === 'line' ? 'Line' : 'Connector'}
          tooltip={activeConnectorTool === 'line' ? 'Line' : 'Connector arrow'}
          shortcut={activeConnectorTool === 'line' ? 'L' : 'A'}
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
              shortcut="A"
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

      {/* Shapes flyout */}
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

      {/* Text */}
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

      {/* Draw / Highlight / Eraser */}
      <div className="sc-tool-group">
        <ScButton
          iconOnly
          active={isDrawActive}
          aria-label={activeDrawTool}
          tooltip={
            activeDrawTool === 'highlight'
              ? 'Highlighter'
              : activeDrawTool === 'eraser'
                ? 'Eraser'
                : 'Draw'
          }
          shortcut={activeDrawTool === 'eraser' ? 'E' : 'D'}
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
        <ScDropdownMenu>
          <ScDropdownMenuTrigger asChild>
            <ScButton className="sc-tool-chevron" aria-label="More drawing tools">
              <ChevronDownIcon size={9} />
            </ScButton>
          </ScDropdownMenuTrigger>
          <ScDropdownMenuContent side="top" align="center">
            <ScDropdownMenuCheckboxItem
              checked={currentToolId === 'draw'}
              shortcut="D"
              onSelect={() => {
                setLastDrawTool('draw');
                selectTool('draw');
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <TlIcon icon="tool-pencil" /> Marker / Draw
              </span>
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={currentToolId === 'highlight'}
              onSelect={() => {
                setLastDrawTool('highlight');
                selectTool('highlight');
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <TlIcon icon="tool-highlight" /> Highlighter
              </span>
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={currentToolId === 'eraser'}
              shortcut="E"
              onSelect={() => {
                setLastDrawTool('eraser');
                selectTool('eraser');
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <TlIcon icon="tool-eraser" /> Eraser
              </span>
            </ScDropdownMenuCheckboxItem>
          </ScDropdownMenuContent>
        </ScDropdownMenu>
      </div>

      {/* Media & Comment */}
      <ScButton
        iconOnly
        aria-label="Insert image or media"
        tooltip="Insert image / media"
        onClick={() => actions['insert-media']?.onSelect('toolbar')}
      >
        <TlIcon icon="tool-media" />
      </ScButton>

      <ScButton
        active={currentToolId === 'comment'}
        aria-label="Comment tool"
        tooltip="Add comment"
        shortcut="C"
        onClick={() => selectTool('comment')}
      >
        <TlIcon icon="comment" />
        {openCommentCount > 0 && currentToolId !== 'comment' && (
          <span className="sc-badge sc-badge--accent">{openCommentCount}</span>
        )}
      </ScButton>

      <div className="sc-sep-v" />

      {/* Undo / Redo */}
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
  );
}
