import { useState, type ReactNode } from 'react';
import {
  BookmarkHollowIcon,
  BrowserIcon,
  ChevronDownIcon,
  CopyIcon,
  ExpandAltIcon,
  FolderIcon,
  GrowIcon,
  LockIcon,
  MobileIcon,
  ShareAltIcon,
  TabletIcon,
  TrashIcon,
  UnlockIcon,
} from '@storybook/icons';
import {
  ArrowShapeArrowheadEndStyle,
  ArrowShapeArrowheadStartStyle,
  ArrowShapeKindStyle,
  DefaultColorStyle,
  DefaultDashStyle,
  DefaultFillStyle,
  DefaultFontStyle,
  DefaultSizeStyle,
  DefaultTextAlignStyle,
  LineShapeSplineStyle,
  useActions,
  useEditor,
  useValue,
  type TLShape,
  type TLShapeId,
} from 'tldraw';
import { FitToContentIcon } from '../ui/icons.tsx';
import { useViewportPresets, type ViewportDeviceType } from '../viewport-presets.ts';
import {
  ScButton,
  ScDropdownMenu,
  ScDropdownMenuContent,
  ScDropdownMenuItem,
  ScDropdownMenuLabel,
  ScDropdownMenuSeparator,
  ScDropdownMenuTrigger,
  ScNumberField,
  ScPopover,
  ScPopoverContent,
  ScPopoverTrigger,
  ScSlider,
  stopCanvasEvent,
} from '../ui/primitives.tsx';

const COLOR_SWATCHES = [
  { id: 'black', hex: '#1d1d1d', label: 'Black' },
  { id: 'grey', hex: '#9fa8b2', label: 'Grey' },
  { id: 'light-violet', hex: '#e085f4', label: 'Light Violet' },
  { id: 'violet', hex: '#ae3ec9', label: 'Violet' },
  { id: 'blue', hex: '#4465e9', label: 'Blue' },
  { id: 'light-blue', hex: '#4ba1f1', label: 'Light Blue' },
  { id: 'yellow', hex: '#f1ac4b', label: 'Yellow' },
  { id: 'orange', hex: '#e16919', label: 'Orange' },
  { id: 'green', hex: '#099268', label: 'Green' },
  { id: 'light-green', hex: '#4cb05e', label: 'Light Green' },
  { id: 'light-red', hex: '#f87777', label: 'Light Red' },
  { id: 'red', hex: '#e03131', label: 'Red' },
] as const;

const FILL_OPTIONS = ['none', 'semi', 'solid', 'pattern'] as const;
const DASH_OPTIONS = ['draw', 'solid', 'dashed', 'dotted'] as const;
const SIZE_OPTIONS = ['s', 'm', 'l', 'xl'] as const;
const FONT_OPTIONS = ['sans', 'draw', 'serif', 'mono'] as const;
const ALIGN_OPTIONS = ['start', 'middle', 'end'] as const;
const ARROWHEAD_OPTIONS = ['none', 'arrow', 'triangle', 'dot', 'diamond', 'bar'] as const;

function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function measureFittedHeight(
  shape: TLShape,
  isStoryEmbed: (url: string) => boolean,
): number | null {
  const selector = `[data-sc-shape-id="${escapeAttrValue(shape.id)}"]`;

  if ((shape.type as string) === 'spec') {
    const body = document.querySelector<HTMLElement>(`${selector} .sc-card-frame-body--spec`);
    if (body) {
      const style = window.getComputedStyle(body);
      const padBottom = Number.parseFloat(style.paddingBottom) || 24;
      let maxBottom = 0;
      for (const child of Array.from(body.children)) {
        const el = child as HTMLElement;
        maxBottom = Math.max(maxBottom, el.offsetTop + el.offsetHeight);
      }
      const measured = Math.max(maxBottom + padBottom, body.scrollHeight);
      if (measured > 0) {
        return Math.max(160, Math.min(2400, Math.ceil(measured) + 2));
      }
    }
    const specProps = shape.props as { markdown?: string };
    const lines = (specProps.markdown ?? '').split('\n');
    return Math.max(
      260,
      Math.min(1400, 110 + lines.reduce((sum, l) => sum + (l.startsWith('#') ? 38 : 26), 0)),
    );
  }

  if (
    shape.type === 'embed' &&
    typeof shape.props.url === 'string' &&
    isStoryEmbed(shape.props.url)
  ) {
    const iframe = document.querySelector<HTMLIFrameElement>(`${selector} iframe`);
    if (!iframe) return null;
    try {
      const doc = iframe.contentDocument;
      const win = doc?.defaultView;
      if (!doc || !win) return null;
      const root = doc.getElementById('storybook-root') ?? doc.body;
      if (!root) return null;
      const bodyStyle = win.getComputedStyle(doc.body);
      const padBottom = Number.parseFloat(bodyStyle.paddingBottom) || 0;
      const frameH = iframe.clientHeight || shape.props.h;
      const docScrollH = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight);
      let measured = 0;
      if (docScrollH > frameH + 2) {
        measured = docScrollH;
      } else {
        const rootRect = root.getBoundingClientRect();
        measured = Math.max(root.scrollHeight, rootRect.bottom) + padBottom;
        if (measured >= frameH - 2 && root.children.length > 0) {
          let maxChildBottom = 0;
          for (const child of Array.from(root.children)) {
            const rect = child.getBoundingClientRect();
            if (rect.height > 0) {
              maxChildBottom = Math.max(maxChildBottom, rect.bottom);
            }
          }
          if (maxChildBottom > 0) {
            measured = maxChildBottom + padBottom;
          }
        }
      }
      if (measured > 0) {
        return Math.max(120, Math.min(2400, Math.ceil(measured) + 2));
      }
    } catch {
      return null;
    }
  }

  return null;
}

function ViewportPresetIcon({ type }: { type: ViewportDeviceType }) {
  if (type === 'mobile') return <MobileIcon size={13} />;
  if (type === 'tablet') return <TabletIcon size={13} />;
  return <BrowserIcon size={13} />;
}

export function SelectionToolbar({
  isStoryEmbed,
  getStoryDisplayName,
  getStoryHref,
  onChangeStory,
  onExpandShape,
  onWrapInSection,
}: {
  isStoryEmbed: (url: string) => boolean;
  getStoryDisplayName: (url: string) => string;
  getStoryHref: (url: string) => string;
  onChangeStory: (shapeId: TLShapeId) => void;
  onExpandShape: (shapeId: TLShapeId) => void;
  onWrapInSection: () => void;
}) {
  const editor = useEditor();
  const actions = useActions();
  const viewportPresets = useViewportPresets();
  const [viewportOpen, setViewportOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);

  const selectedShapes = useValue('selected shapes', () => editor.getSelectedShapes(), [editor]);
  const sharedStyles = useValue('shared styles', () => editor.getSharedStyles(), [editor]);
  const sharedOpacity = useValue('shared opacity', () => editor.getSharedOpacity(), [editor]);

  const anchor = useValue(
    'selection toolbar anchor',
    () => {
      if (editor.getSelectedShapeIds().length === 0) return null;
      if (editor.inputs.getIsDragging() || editor.getEditingShapeId() !== null) return null;
      const bounds = editor.getSelectionRotatedScreenBounds();
      if (!bounds) return null;
      const vp = editor.getViewportScreenBounds();
      const only = editor.getOnlySelectedShape();
      const hasConnectedHeader =
        only &&
        ((only.type as string) === 'spec' ||
          (only.type === 'embed' &&
            typeof only.props.url === 'string' &&
            isStoryEmbed(only.props.url)));
      const headerAllowance = hasConnectedHeader ? 32 : 0;
      const rawLeft = bounds.x + bounds.w / 2;
      const rawTop = bounds.y - headerAllowance - 12;
      const left = Math.min(vp.width - 140, Math.max(140, rawLeft));
      const top = Math.min(vp.height - 96, Math.max(58, rawTop));
      return { left, top };
    },
    [editor, isStoryEmbed],
  );

  if (selectedShapes.length === 0 || !anchor) return null;

  const wrapAnchored = (content: ReactNode) => (
    <div
      className="sc-selection-anchor"
      style={{ left: anchor.left, top: anchor.top }}
      onPointerDown={stopCanvasEvent}
      onWheel={stopCanvasEvent}
    >
      {content}
    </div>
  );

  const onlyShape = selectedShapes.length === 1 ? selectedShapes[0] : null;
  const isOnlyStory =
    onlyShape?.type === 'embed' &&
    typeof onlyShape.props === 'object' &&
    'url' in onlyShape.props &&
    typeof onlyShape.props.url === 'string' &&
    isStoryEmbed(onlyShape.props.url);

  const anyLocked = selectedShapes.some((shape) => shape.isLocked);
  const selectedIds = selectedShapes.map((shape) => shape.id);

  const isFittableShape = (shape: TLShape) =>
    (shape.type as string) === 'spec' ||
    (shape.type === 'embed' &&
      typeof shape.props.url === 'string' &&
      isStoryEmbed(shape.props.url));

  const fittableShapes = selectedShapes.filter(isFittableShape);

  const fitShapesToContent = (shapes: TLShape[]) => {
    const updates: Parameters<typeof editor.updateShapes>[0] = [];
    for (const shape of shapes) {
      const nextH = measureFittedHeight(shape, isStoryEmbed);
      if (nextH !== null) {
        updates.push({
          id: shape.id,
          type: shape.type,
          props: { h: nextH } as never,
        });
      }
    }
    if (updates.length === 0) return;
    editor.markHistoryStoppingPoint('fit to content');
    editor.updateShapes(updates);
  };

  const runAction = (id: string) => {
    actions[id]?.onSelect('quick-actions');
  };

  if (isOnlyStory && onlyShape?.type === 'embed') {
    const url = onlyShape.props.url;
    const w = onlyShape.props.w;
    const h = onlyShape.props.h;
    const displayName = getStoryDisplayName(url);
    const roundedW = Math.round(w);
    const roundedH = Math.round(h);
    const matchedPreset = viewportPresets.find(
      (preset) => preset.width === roundedW && preset.height === roundedH,
    );

    const commitStorySize = (nextW: number, nextH: number) => {
      editor.markHistoryStoppingPoint('resize story');
      editor.updateShape({
        id: onlyShape.id,
        type: 'embed',
        props: { w: Math.max(240, nextW), h: Math.max(120, nextH) },
      });
    };

    return wrapAnchored(
      <div className="sc-pill" role="toolbar" aria-label="Story frame actions">
        <ScButton
          iconOnly
          aria-label="Change story"
          tooltip={`Change story (${displayName})`}
          onClick={() => onChangeStory(onlyShape.id)}
        >
          <BookmarkHollowIcon size={13} className="sc-icon-story" />
        </ScButton>

        <div className="sc-sep-v" />

        <ScPopover
          open={viewportOpen}
          onOpenChange={(open) => {
            setViewportOpen(open);
            if (!open) setCustomOpen(false);
          }}
        >
          <ScPopoverTrigger asChild>
            <ScButton
              iconOnly
              softActive
              active={viewportOpen}
              aria-label="Change viewport"
              tooltip={`Change viewport (${roundedW}×${roundedH})`}
            >
              <GrowIcon size={14} />
            </ScButton>
          </ScPopoverTrigger>
          <ScPopoverContent align="center" style={{ padding: 4, minWidth: 210 }}>
            {viewportPresets.map((preset) => {
              const isPresetActive = matchedPreset?.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className="sc-menu-item"
                  data-active={isPresetActive ? 'true' : undefined}
                  onClick={() => {
                    commitStorySize(preset.width, preset.height);
                    setCustomOpen(false);
                    setViewportOpen(false);
                  }}
                >
                  <ViewportPresetIcon type={preset.type} />
                  <span>{preset.label}</span>
                  <span className="sc-menu-shortcut">
                    {preset.width}×{preset.height}
                  </span>
                </button>
              );
            })}
            <div className="sc-menu-sep" />
            <button
              type="button"
              className="sc-menu-item"
              data-active={!matchedPreset ? 'true' : undefined}
              onClick={() => setCustomOpen((prev) => !prev)}
            >
              <GrowIcon size={13} />
              <span>Custom</span>
              <span className="sc-menu-shortcut">
                {roundedW}×{roundedH}
              </span>
            </button>
            {customOpen && (
              <div className="sc-viewport-custom-fields">
                <ScNumberField
                  prefix="W"
                  ariaLabel="Custom width"
                  value={roundedW}
                  min={240}
                  onCommit={(nextW) => commitStorySize(nextW, roundedH)}
                />
                <ScNumberField
                  prefix="H"
                  ariaLabel="Custom height"
                  value={roundedH}
                  min={120}
                  onCommit={(nextH) => commitStorySize(roundedW, nextH)}
                />
              </div>
            )}
          </ScPopoverContent>
        </ScPopover>

        <ScButton
          tooltip="Resize frame height to fit story content"
          onClick={() => fitShapesToContent([onlyShape])}
        >
          <FitToContentIcon size={14} />
          <span>Fit to content</span>
        </ScButton>

        <a
          className="sc-btn sc-btn--icon"
          href={getStoryHref(url)}
          target="_top"
          rel="noreferrer"
          title="Open story in Storybook"
          aria-label="Open story in Storybook"
        >
          <ShareAltIcon size={13} />
        </a>

        <ScButton
          iconOnly
          aria-label="Expand story full-screen"
          tooltip="Expand story full-screen"
          onClick={() => onExpandShape(onlyShape.id)}
        >
          <ExpandAltIcon size={13} />
        </ScButton>

        <div className="sc-sep-v" />

        <ScButton
          iconOnly
          softActive
          active={onlyShape.isLocked}
          aria-label={onlyShape.isLocked ? 'Unlock' : 'Lock'}
          tooltip={onlyShape.isLocked ? 'Unlock' : 'Lock'}
          onClick={() => editor.toggleLock(selectedIds)}
        >
          {onlyShape.isLocked ? <LockIcon size={13} /> : <UnlockIcon size={13} />}
        </ScButton>
        <ScButton
          iconOnly
          aria-label="Duplicate"
          tooltip="Duplicate"
          onClick={() => runAction('duplicate')}
        >
          <CopyIcon size={13} />
        </ScButton>
        <ScButton
          iconOnly
          variant="danger"
          aria-label="Delete"
          tooltip="Delete"
          onClick={() => runAction('delete')}
        >
          <TrashIcon size={13} />
        </ScButton>
      </div>,
    );
  }

  if (onlyShape && (onlyShape.type as string) === 'spec') {
    const specProps = onlyShape.props as { title?: string; file?: string; markdown?: string };

    return wrapAnchored(
      <div className="sc-pill" role="toolbar" aria-label="Spec document actions">
        <ScButton
          onClick={() => fitShapesToContent([onlyShape])}
          tooltip="Resize card to fit content"
        >
          <FitToContentIcon size={14} />
          <span>Fit to content</span>
        </ScButton>
        <ScButton
          iconOnly
          tooltip="Expand & edit spec"
          aria-label="Expand & edit spec"
          onClick={() => onExpandShape(onlyShape.id)}
        >
          <ExpandAltIcon size={13} />
        </ScButton>
        {specProps.file && (
          <span className="sc-badge" title={`Saved in repo as ${specProps.file}`}>
            {specProps.file}
          </span>
        )}
        <div className="sc-sep-v" />
        <ScButton
          iconOnly
          softActive
          active={onlyShape.isLocked}
          aria-label={onlyShape.isLocked ? 'Unlock' : 'Lock'}
          tooltip={onlyShape.isLocked ? 'Unlock' : 'Lock'}
          onClick={() => editor.toggleLock(selectedIds)}
        >
          {onlyShape.isLocked ? <LockIcon size={13} /> : <UnlockIcon size={13} />}
        </ScButton>
        <ScButton
          iconOnly
          aria-label="Duplicate"
          tooltip="Duplicate"
          onClick={() => runAction('duplicate')}
        >
          <CopyIcon size={13} />
        </ScButton>
        <ScButton
          iconOnly
          variant="danger"
          aria-label="Delete"
          tooltip="Delete"
          onClick={() => runAction('delete')}
        >
          <TrashIcon size={13} />
        </ScButton>
      </div>,
    );
  }

  const colorStyle = sharedStyles.get(DefaultColorStyle);
  const fillStyle = sharedStyles.get(DefaultFillStyle);
  const dashStyle = sharedStyles.get(DefaultDashStyle);
  const sizeStyle = sharedStyles.get(DefaultSizeStyle);
  const fontStyle = sharedStyles.get(DefaultFontStyle);
  const textAlignStyle = sharedStyles.get(DefaultTextAlignStyle);
  const arrowKindStyle = sharedStyles.get(ArrowShapeKindStyle);
  const arrowStartStyle = sharedStyles.get(ArrowShapeArrowheadStartStyle);
  const arrowEndStyle = sharedStyles.get(ArrowShapeArrowheadEndStyle);
  const splineStyle = sharedStyles.get(LineShapeSplineStyle);

  const currentColor = colorStyle?.type === 'shared' ? colorStyle.value : 'black';
  const currentHex = COLOR_SWATCHES.find((swatch) => swatch.id === currentColor)?.hex ?? '#1d1d1d';
  const opacityPercent =
    sharedOpacity?.type === 'shared' ? Math.round(sharedOpacity.value * 100) : 100;

  return wrapAnchored(
    <div className="sc-pill" role="toolbar" aria-label="Selection actions">
      {/* Multi-selection Fit to content, Wrap in Section & Tidy Up */}
      {selectedShapes.length >= 2 && (
        <>
          {fittableShapes.length > 0 && (
            <ScButton
              tooltip="Resize selected cards to fit content"
              onClick={() => fitShapesToContent(fittableShapes)}
            >
              <FitToContentIcon size={14} />
              <span>Fit to content</span>
            </ScButton>
          )}

          <ScButton tooltip="Wrap selection in a Section" onClick={onWrapInSection}>
            <FolderIcon size={13} />
            <span>Section</span>
          </ScButton>

          <ScDropdownMenu>
            <ScDropdownMenuTrigger asChild>
              <ScButton tooltip="Align, distribute, and stack">
                <span>Tidy up</span>
                <ChevronDownIcon size={10} />
              </ScButton>
            </ScDropdownMenuTrigger>
            <ScDropdownMenuContent align="center">
              <ScDropdownMenuLabel>Stack & Distribute</ScDropdownMenuLabel>
              <ScDropdownMenuItem onSelect={() => runAction('stack-horizontal')}>
                Stack horizontally
              </ScDropdownMenuItem>
              <ScDropdownMenuItem onSelect={() => runAction('stack-vertical')}>
                Stack vertically
              </ScDropdownMenuItem>
              <ScDropdownMenuItem onSelect={() => runAction('distribute-horizontal')}>
                Distribute horizontally
              </ScDropdownMenuItem>
              <ScDropdownMenuItem onSelect={() => runAction('distribute-vertical')}>
                Distribute vertically
              </ScDropdownMenuItem>
              <ScDropdownMenuSeparator />
              <ScDropdownMenuLabel>Align</ScDropdownMenuLabel>
              <ScDropdownMenuItem onSelect={() => runAction('align-left')}>
                Align left
              </ScDropdownMenuItem>
              <ScDropdownMenuItem onSelect={() => runAction('align-center-horizontal')}>
                Align center
              </ScDropdownMenuItem>
              <ScDropdownMenuItem onSelect={() => runAction('align-right')}>
                Align right
              </ScDropdownMenuItem>
              <ScDropdownMenuItem onSelect={() => runAction('align-top')}>
                Align top
              </ScDropdownMenuItem>
              <ScDropdownMenuItem onSelect={() => runAction('align-center-vertical')}>
                Align middle
              </ScDropdownMenuItem>
              <ScDropdownMenuItem onSelect={() => runAction('align-bottom')}>
                Align bottom
              </ScDropdownMenuItem>
              <ScDropdownMenuSeparator />
              <ScDropdownMenuItem shortcut="⌘G" onSelect={() => runAction('group')}>
                Group
              </ScDropdownMenuItem>
              <ScDropdownMenuItem shortcut="⇧⌘G" onSelect={() => runAction('ungroup')}>
                Ungroup
              </ScDropdownMenuItem>
            </ScDropdownMenuContent>
          </ScDropdownMenu>

          <div className="sc-sep-v" />
        </>
      )}

      {/* Color swatch popover */}
      {colorStyle && (
        <ScPopover>
          <ScPopoverTrigger asChild>
            <ScButton iconOnly aria-label="Color" tooltip="Color">
              <span
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: '999px',
                  background: currentHex,
                  boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.18)',
                }}
              />
            </ScButton>
          </ScPopoverTrigger>
          <ScPopoverContent align="center">
            <div className="sc-swatch-grid">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch.id}
                  type="button"
                  className="sc-swatch"
                  title={swatch.label}
                  aria-label={swatch.label}
                  data-active={currentColor === swatch.id ? 'true' : undefined}
                  style={{ background: swatch.hex }}
                  onClick={() => {
                    editor.setStyleForSelectedShapes(DefaultColorStyle, swatch.id);
                    editor.setStyleForNextShapes(DefaultColorStyle, swatch.id);
                  }}
                />
              ))}
            </div>
            <div className="sc-sep-h" />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="sc-num-prefix">Opacity</span>
              <ScSlider
                ariaLabel="Opacity"
                value={opacityPercent}
                min={10}
                max={100}
                step={5}
                onValueChange={(next) => {
                  editor.setOpacityForSelectedShapes(next / 100);
                  editor.setOpacityForNextShapes(next / 100);
                }}
              />
              <span className="sc-row-meta">{opacityPercent}%</span>
            </div>
          </ScPopoverContent>
        </ScPopover>
      )}

      {/* Fill / Stroke / Size / Font / Arrow style popover */}
      {(fillStyle ||
        dashStyle ||
        sizeStyle ||
        fontStyle ||
        textAlignStyle ||
        arrowKindStyle ||
        splineStyle) && (
        <ScPopover>
          <ScPopoverTrigger asChild>
            <ScButton tooltip="Style options">
              <span>Style</span>
              <ChevronDownIcon size={10} />
            </ScButton>
          </ScPopoverTrigger>
          <ScPopoverContent
            align="center"
            style={{ width: 224, display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            {sizeStyle && (
              <div>
                <div className="sc-menu-label" style={{ paddingLeft: 0 }}>
                  Size
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
                  {SIZE_OPTIONS.map((opt) => (
                    <ScButton
                      key={opt}
                      size="sm"
                      variant="subtle"
                      softActive
                      active={sizeStyle.type === 'shared' && sizeStyle.value === opt}
                      onClick={() => {
                        editor.setStyleForSelectedShapes(DefaultSizeStyle, opt);
                        editor.setStyleForNextShapes(DefaultSizeStyle, opt);
                      }}
                    >
                      {opt.toUpperCase()}
                    </ScButton>
                  ))}
                </div>
              </div>
            )}

            {fillStyle && (
              <div>
                <div className="sc-menu-label" style={{ paddingLeft: 0 }}>
                  Fill
                </div>
                <div className="sc-grid-2">
                  {FILL_OPTIONS.map((opt) => (
                    <ScButton
                      key={opt}
                      size="sm"
                      variant="subtle"
                      softActive
                      active={fillStyle.type === 'shared' && fillStyle.value === opt}
                      onClick={() => {
                        editor.setStyleForSelectedShapes(DefaultFillStyle, opt);
                        editor.setStyleForNextShapes(DefaultFillStyle, opt);
                      }}
                    >
                      {opt}
                    </ScButton>
                  ))}
                </div>
              </div>
            )}

            {dashStyle && (
              <div>
                <div className="sc-menu-label" style={{ paddingLeft: 0 }}>
                  Stroke
                </div>
                <div className="sc-grid-2">
                  {DASH_OPTIONS.map((opt) => (
                    <ScButton
                      key={opt}
                      size="sm"
                      variant="subtle"
                      softActive
                      active={dashStyle.type === 'shared' && dashStyle.value === opt}
                      onClick={() => {
                        editor.setStyleForSelectedShapes(DefaultDashStyle, opt);
                        editor.setStyleForNextShapes(DefaultDashStyle, opt);
                      }}
                    >
                      {opt}
                    </ScButton>
                  ))}
                </div>
              </div>
            )}

            {fontStyle && (
              <div>
                <div className="sc-menu-label" style={{ paddingLeft: 0 }}>
                  Font
                </div>
                <div className="sc-grid-2">
                  {FONT_OPTIONS.map((opt) => (
                    <ScButton
                      key={opt}
                      size="sm"
                      variant="subtle"
                      softActive
                      active={fontStyle.type === 'shared' && fontStyle.value === opt}
                      onClick={() => {
                        editor.setStyleForSelectedShapes(DefaultFontStyle, opt);
                        editor.setStyleForNextShapes(DefaultFontStyle, opt);
                      }}
                    >
                      {opt}
                    </ScButton>
                  ))}
                </div>
              </div>
            )}

            {textAlignStyle && (
              <div>
                <div className="sc-menu-label" style={{ paddingLeft: 0 }}>
                  Align
                </div>
                <div className="sc-grid-3">
                  {ALIGN_OPTIONS.map((opt) => (
                    <ScButton
                      key={opt}
                      size="sm"
                      variant="subtle"
                      softActive
                      active={textAlignStyle.type === 'shared' && textAlignStyle.value === opt}
                      onClick={() => {
                        editor.setStyleForSelectedShapes(DefaultTextAlignStyle, opt);
                        editor.setStyleForNextShapes(DefaultTextAlignStyle, opt);
                      }}
                    >
                      {opt}
                    </ScButton>
                  ))}
                </div>
              </div>
            )}

            {arrowKindStyle && (
              <div>
                <div className="sc-menu-label" style={{ paddingLeft: 0 }}>
                  Connector
                </div>
                <div className="sc-grid-2">
                  {(['arc', 'elbow'] as const).map((opt) => (
                    <ScButton
                      key={opt}
                      size="sm"
                      variant="subtle"
                      softActive
                      active={arrowKindStyle.type === 'shared' && arrowKindStyle.value === opt}
                      onClick={() => {
                        editor.setStyleForSelectedShapes(ArrowShapeKindStyle, opt);
                        editor.setStyleForNextShapes(ArrowShapeKindStyle, opt);
                      }}
                    >
                      {opt}
                    </ScButton>
                  ))}
                </div>
              </div>
            )}

            {arrowStartStyle && arrowEndStyle && (
              <div className="sc-grid-2">
                <ScDropdownMenu>
                  <ScDropdownMenuTrigger asChild>
                    <ScButton size="sm" variant="subtle">
                      Start: {arrowStartStyle.type === 'shared' ? arrowStartStyle.value : 'mix'}
                    </ScButton>
                  </ScDropdownMenuTrigger>
                  <ScDropdownMenuContent>
                    {ARROWHEAD_OPTIONS.map((opt) => (
                      <ScDropdownMenuItem
                        key={opt}
                        onSelect={() => {
                          editor.setStyleForSelectedShapes(ArrowShapeArrowheadStartStyle, opt);
                          editor.setStyleForNextShapes(ArrowShapeArrowheadStartStyle, opt);
                        }}
                      >
                        {opt}
                      </ScDropdownMenuItem>
                    ))}
                  </ScDropdownMenuContent>
                </ScDropdownMenu>
                <ScDropdownMenu>
                  <ScDropdownMenuTrigger asChild>
                    <ScButton size="sm" variant="subtle">
                      End: {arrowEndStyle.type === 'shared' ? arrowEndStyle.value : 'mix'}
                    </ScButton>
                  </ScDropdownMenuTrigger>
                  <ScDropdownMenuContent>
                    {ARROWHEAD_OPTIONS.map((opt) => (
                      <ScDropdownMenuItem
                        key={opt}
                        onSelect={() => {
                          editor.setStyleForSelectedShapes(ArrowShapeArrowheadEndStyle, opt);
                          editor.setStyleForNextShapes(ArrowShapeArrowheadEndStyle, opt);
                        }}
                      >
                        {opt}
                      </ScDropdownMenuItem>
                    ))}
                  </ScDropdownMenuContent>
                </ScDropdownMenu>
              </div>
            )}

            {splineStyle && (
              <div>
                <div className="sc-menu-label" style={{ paddingLeft: 0 }}>
                  Line curve
                </div>
                <div className="sc-grid-2">
                  {(['line', 'cubic'] as const).map((opt) => (
                    <ScButton
                      key={opt}
                      size="sm"
                      variant="subtle"
                      softActive
                      active={splineStyle.type === 'shared' && splineStyle.value === opt}
                      onClick={() => {
                        editor.setStyleForSelectedShapes(LineShapeSplineStyle, opt);
                        editor.setStyleForNextShapes(LineShapeSplineStyle, opt);
                      }}
                    >
                      {opt}
                    </ScButton>
                  ))}
                </div>
              </div>
            )}
          </ScPopoverContent>
        </ScPopover>
      )}

      {/* Z-order menu */}
      <ScDropdownMenu>
        <ScDropdownMenuTrigger asChild>
          <ScButton tooltip="Layer order">
            <span>Order</span>
            <ChevronDownIcon size={10} />
          </ScButton>
        </ScDropdownMenuTrigger>
        <ScDropdownMenuContent align="center">
          <ScDropdownMenuItem shortcut="]" onSelect={() => runAction('bring-to-front')}>
            Bring to front
          </ScDropdownMenuItem>
          <ScDropdownMenuItem shortcut="⌥]" onSelect={() => runAction('bring-forward')}>
            Bring forward
          </ScDropdownMenuItem>
          <ScDropdownMenuItem shortcut="⌥[" onSelect={() => runAction('send-backward')}>
            Send backward
          </ScDropdownMenuItem>
          <ScDropdownMenuItem shortcut="[" onSelect={() => runAction('send-to-back')}>
            Send to back
          </ScDropdownMenuItem>
        </ScDropdownMenuContent>
      </ScDropdownMenu>

      <div className="sc-sep-v" />

      <ScButton
        iconOnly
        softActive
        active={anyLocked}
        aria-label={anyLocked ? 'Unlock' : 'Lock'}
        tooltip={anyLocked ? 'Unlock' : 'Lock'}
        onClick={() => editor.toggleLock(selectedIds)}
      >
        {anyLocked ? <LockIcon size={13} /> : <UnlockIcon size={13} />}
      </ScButton>
      <ScButton
        iconOnly
        aria-label="Duplicate"
        tooltip="Duplicate"
        onClick={() => runAction('duplicate')}
      >
        <CopyIcon size={13} />
      </ScButton>
      <ScButton
        iconOnly
        variant="danger"
        aria-label="Delete"
        tooltip="Delete"
        onClick={() => runAction('delete')}
      >
        <TrashIcon size={13} />
      </ScButton>
    </div>,
  );
}
