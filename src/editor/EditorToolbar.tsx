import { useState } from 'react';
import {
  ArrowRightIcon,
  ChevronDownIcon,
  CommentAddIcon,
  DocumentIcon,
  EditIcon,
  FolderIcon,
  PhotoIcon,
  PointerDefaultIcon,
  PointerHandIcon,
  StorybookIcon,
  UndoIcon,
  WandIcon,
} from '@storybook/icons';
import { useActions, useEditor, useTools, useValue } from 'tldraw';
import {
  ScButton,
  ScDropdownMenu,
  ScDropdownMenuCheckboxItem,
  ScDropdownMenuContent,
  ScDropdownMenuItem,
  ScDropdownMenuTrigger,
} from '../ui/primitives.tsx';

const GEO_SHAPES = [
  { id: 'rectangle', label: 'Rectangle', shortcut: 'R' },
  { id: 'ellipse', label: 'Ellipse', shortcut: 'O' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'oval', label: 'Pill / Oval' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'rhombus', label: 'Rhombus' },
  { id: 'star', label: 'Star' },
  { id: 'cloud', label: 'Cloud' },
  { id: 'check-box', label: 'Checkbox' },
  { id: 'x-box', label: 'X Box' },
  { id: 'arrow-right', label: 'Right arrow' },
  { id: 'arrow-left', label: 'Left arrow' },
  { id: 'arrow-up', label: 'Up arrow' },
  { id: 'arrow-down', label: 'Down arrow' },
] as const;

export function EditorToolbar({
  onAddStory,
  openCommentCount,
}: {
  onAddStory: () => void;
  openCommentCount: number;
}) {
  const editor = useEditor();
  const tools = useTools();
  const actions = useActions();
  const [lastShapeTool, setLastShapeTool] = useState<string>('rectangle');
  const [lastDrawTool, setLastDrawTool] = useState<'draw' | 'highlight' | 'eraser'>('draw');
  const [lastNavTool, setLastNavTool] = useState<'select' | 'hand' | 'laser'>('select');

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

  const isShapeActive = currentToolId === 'geo';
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
          {activeNavTool === 'hand' ? (
            <PointerHandIcon size={14} />
          ) : activeNavTool === 'laser' ? (
            <WandIcon size={14} />
          ) : (
            <PointerDefaultIcon size={14} />
          )}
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
              Select
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={currentToolId === 'hand'}
              shortcut="H"
              onSelect={() => {
                setLastNavTool('hand');
                selectTool('hand');
              }}
            >
              Hand (pan)
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={currentToolId === 'laser'}
              shortcut="K"
              onSelect={() => {
                setLastNavTool('laser');
                selectTool('laser');
              }}
            >
              Laser pointer
            </ScDropdownMenuCheckboxItem>
          </ScDropdownMenuContent>
        </ScDropdownMenu>
      </div>

      <div className="sc-sep-v" />

      {/* First-class Storybook Embed + Section */}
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
        active={currentToolId === 'frame'}
        aria-label="Section"
        tooltip="Section (group stories & notes)"
        shortcut="F"
        onClick={() => selectTool('frame')}
      >
        <FolderIcon size={14} />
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
        <DocumentIcon size={14} />
      </ScButton>

      {/* Connector / Line */}
      <div className="sc-tool-group">
        <ScButton
          iconOnly
          active={currentToolId === 'arrow' || currentToolId === 'line'}
          aria-label="Connector"
          tooltip="Connector arrow"
          shortcut="A"
          onClick={() => selectTool('arrow')}
        >
          <ArrowRightIcon size={14} />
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
              onSelect={() => selectTool('arrow')}
            >
              Connector arrow
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={currentToolId === 'line'}
              shortcut="L"
              onSelect={() => selectTool('line')}
            >
              Line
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
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <rect
              x="2"
              y="2"
              width="10"
              height="10"
              rx="1.5"
              stroke="currentColor"
              strokeWidth="1.4"
            />
          </svg>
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
                shortcut={'shortcut' in shape ? shape.shortcut : undefined}
                onSelect={() => {
                  setLastShapeTool(shape.id);
                  selectTool(shape.id);
                }}
              >
                {shape.label}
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
        <span style={{ fontWeight: 700, fontSize: 13, fontFamily: 'serif' }}>T</span>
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
          <EditIcon size={14} />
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
              Marker / Draw
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={currentToolId === 'highlight'}
              onSelect={() => {
                setLastDrawTool('highlight');
                selectTool('highlight');
              }}
            >
              Highlighter
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={currentToolId === 'eraser'}
              shortcut="E"
              onSelect={() => {
                setLastDrawTool('eraser');
                selectTool('eraser');
              }}
            >
              Eraser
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
        <PhotoIcon size={14} />
      </ScButton>

      <ScButton
        active={currentToolId === 'comment'}
        aria-label="Comment tool"
        tooltip="Add comment"
        shortcut="C"
        onClick={() => selectTool('comment')}
      >
        <CommentAddIcon size={14} />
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
        <UndoIcon size={13} />
      </ScButton>
      <ScButton
        iconOnly
        disabled={!canRedo}
        aria-label="Redo"
        tooltip="Redo"
        shortcut="⇧⌘Z"
        onClick={() => editor.redo()}
      >
        <UndoIcon size={13} style={{ transform: 'scaleX(-1)' }} />
      </ScButton>
    </div>
  );
}
