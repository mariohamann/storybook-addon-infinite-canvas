import { useState } from 'react';
import { ChevronDownIcon, DocumentIcon, StorybookIcon } from '@storybook/icons';
import {
  DefaultColorStyle,
  DefaultSizeStyle,
  TldrawUiIcon,
  useEditor,
  useTools,
  useValue,
  type TLUiIconType,
} from 'tldraw';
import { t } from 'ttag';
import { SectionIcon } from '../ui/icons.tsx';
import {
  IcButton,
  IcDropdownMenu,
  IcDropdownMenuCheckboxItem,
  IcDropdownMenuContent,
  IcDropdownMenuItem,
  IcDropdownMenuTrigger,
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
  const [lastShapeTool, setLastShapeTool] = useState<string>('rectangle');
  const [lastDrawTool, setLastDrawTool] = useState<'draw' | 'highlight' | 'eraser'>('draw');
  const [lastConnectorTool, setLastConnectorTool] = useState<'arrow' | 'line'>('arrow');

  const currentToolId = useValue('current tool', () => editor.getCurrentToolId(), [editor]);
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
    <div className="ic-toolbar-stack">
      {/* Stacked FigJam-style contextual drawing sub-bar */}
      {isDrawActive && (
        <div className="ic-pill ic-subtoolbar" role="toolbar" aria-label={t`Drawing options`}>
          <IcButton
            iconOnly
            softActive
            active={currentToolId === 'draw'}
            aria-label={t`Marker`}
            tooltip={t`Marker`}
            shortcut="M"
            onClick={() => {
              setLastDrawTool('draw');
              selectTool('draw');
            }}
          >
            <TlIcon icon="tool-pencil" />
          </IcButton>
          <IcButton
            iconOnly
            softActive
            active={currentToolId === 'highlight'}
            aria-label={t`Highlighter`}
            tooltip={t`Highlighter`}
            shortcut="⇧M"
            onClick={() => {
              setLastDrawTool('highlight');
              selectTool('highlight');
            }}
          >
            <TlIcon icon="tool-highlight" />
          </IcButton>
          <IcButton
            iconOnly
            softActive
            active={currentToolId === 'eraser'}
            aria-label={t`Eraser`}
            tooltip={t`Eraser`}
            shortcut="E"
            onClick={() => {
              setLastDrawTool('eraser');
              selectTool('eraser');
            }}
          >
            <TlIcon icon="tool-eraser" />
          </IcButton>

          {currentToolId !== 'eraser' && (
            <>
              <div className="ic-sep-v" />
              {DRAW_SIZES.map((sz) => (
                <IcButton
                  key={sz.id}
                  size="sm"
                  softActive
                  active={currentSize === sz.id}
                  tooltip={sz.label}
                  onClick={() => editor.setStyleForNextShapes(DefaultSizeStyle, sz.id)}
                >
                  {sz.short}
                </IcButton>
              ))}
              <div className="ic-sep-v" />
              <div
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '0 4px' }}
              >
                {DRAW_COLORS.map((swatch) => (
                  <button
                    key={swatch.id}
                    type="button"
                    className="ic-sub-swatch"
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
      <div className="ic-pill ic-toolbar-pill" role="toolbar" aria-label={t`Board tools`}>
        {/* Group 1: Move (V), Hand (H), Laser (K) */}
        <IcButton
          iconOnly
          active={currentToolId === 'select'}
          aria-label={t`Select tool`}
          tooltip={t`Move`}
          shortcut="V"
          onClick={() => selectTool('select')}
        >
          <TlIcon icon="tool-pointer" />
        </IcButton>
        <IcButton
          iconOnly
          active={currentToolId === 'hand'}
          aria-label={t`Hand tool`}
          tooltip={t`Hand (pan)`}
          shortcut="H"
          onClick={() => selectTool('hand')}
        >
          <TlIcon icon="tool-hand" />
        </IcButton>
        <IcButton
          iconOnly
          active={currentToolId === 'laser'}
          aria-label={t`Laser pointer`}
          tooltip={t`Laser pointer`}
          shortcut="K"
          onClick={() => selectTool('laser')}
        >
          <TlIcon icon="tool-laser" />
        </IcButton>

        <div className="ic-sep-v" />

        {/* Group 2: Draw (M), Sticky Note (S), Shapes (R/O), Connector (⇧C / L) */}
        <IcButton
          iconOnly
          active={isDrawActive}
          aria-label={t`Draw`}
          tooltip={t`Marker`}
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
        </IcButton>

        <IcButton
          iconOnly
          active={currentToolId === 'note'}
          aria-label={t`Sticky note`}
          tooltip={t`Sticky note`}
          shortcut="S"
          onClick={() => selectTool('note')}
        >
          <TlIcon icon="tool-note" />
        </IcButton>

        <div className="ic-tool-group">
          <IcButton
            iconOnly
            active={isShapeActive}
            aria-label={t`Shape tool`}
            tooltip={t`Shapes`}
            shortcut="R"
            onClick={() => selectTool(lastShapeTool)}
          >
            <TlIcon icon={activeShapeIcon} />
          </IcButton>
          <IcDropdownMenu>
            <IcDropdownMenuTrigger asChild>
              <IcButton className="ic-tool-chevron" aria-label={t`More shapes`}>
                <ChevronDownIcon size={9} />
              </IcButton>
            </IcDropdownMenuTrigger>
            <IcDropdownMenuContent side="top" align="center">
              {GEO_SHAPES.map((shape) => (
                <IcDropdownMenuItem
                  key={shape.id}
                  shortcut={shape.shortcut}
                  onSelect={() => {
                    setLastShapeTool(shape.id);
                    selectTool(shape.id);
                  }}
                >
                  <TlIcon icon={shape.icon} />
                  <span>{shape.label}</span>
                </IcDropdownMenuItem>
              ))}
            </IcDropdownMenuContent>
          </IcDropdownMenu>
        </div>

        <div className="ic-tool-group">
          <IcButton
            iconOnly
            active={isConnectorActive}
            aria-label={activeConnectorTool === 'line' ? t`Line` : t`Connector`}
            tooltip={activeConnectorTool === 'line' ? t`Line` : t`Connector`}
            shortcut={activeConnectorTool === 'line' ? 'L' : '⇧C'}
            onClick={() => selectTool(activeConnectorTool)}
          >
            <TlIcon icon={activeConnectorTool === 'line' ? 'tool-line' : 'tool-arrow'} />
          </IcButton>
          <IcDropdownMenu>
            <IcDropdownMenuTrigger asChild>
              <IcButton className="ic-tool-chevron" aria-label={t`More connector tools`}>
                <ChevronDownIcon size={9} />
              </IcButton>
            </IcDropdownMenuTrigger>
            <IcDropdownMenuContent side="top" align="start">
              <IcDropdownMenuCheckboxItem
                checked={currentToolId === 'arrow'}
                shortcut="⇧C"
                onSelect={() => {
                  setLastConnectorTool('arrow');
                  selectTool('arrow');
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <TlIcon icon="tool-arrow" /> {t`Connector arrow`}
                </span>
              </IcDropdownMenuCheckboxItem>
              <IcDropdownMenuCheckboxItem
                checked={currentToolId === 'line'}
                shortcut="L"
                onSelect={() => {
                  setLastConnectorTool('line');
                  selectTool('line');
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <TlIcon icon="tool-line" /> {t`Line`}
                </span>
              </IcDropdownMenuCheckboxItem>
            </IcDropdownMenuContent>
          </IcDropdownMenu>
        </div>

        <div className="ic-sep-v" />

        {/* Group 3: Text (T), Section (⇧S), Story, Spec (D), Comment (C) */}
        <IcButton
          iconOnly
          active={currentToolId === 'text'}
          aria-label={t`Text`}
          tooltip={t`Text`}
          shortcut="T"
          onClick={() => selectTool('text')}
        >
          <TlIcon icon="tool-text" />
        </IcButton>

        <IcButton
          iconOnly
          active={currentToolId === 'frame'}
          aria-label={t`Section`}
          tooltip={t`Section`}
          shortcut="⇧S"
          onClick={() => selectTool('frame')}
        >
          <SectionIcon size={16} />
        </IcButton>

        <IcButton iconOnly aria-label={t`Add story`} tooltip={t`Add story`} onClick={onAddStory}>
          <span className="ic-storybook-outline-icon" aria-hidden="true">
            <StorybookIcon size={15} />
          </span>
        </IcButton>

        <IcButton
          iconOnly
          active={placingSpec}
          aria-label={t`Add spec document`}
          tooltip={t`Spec`}
          shortcut="D"
          onClick={onAddSpec}
        >
          <DocumentIcon size={15} />
        </IcButton>

        <IcButton
          iconOnly
          active={currentToolId === 'comment' || commentsOpen}
          aria-label={t`Comments`}
          tooltip={openCommentCount > 0 ? t`Comments (${openCommentCount} open)` : t`Comments`}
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
            <span className="ic-unread-dot" aria-hidden="true" />
          )}
        </IcButton>
      </div>
    </div>
  );
}
