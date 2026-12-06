import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDownIcon, FolderIcon } from '@storybook/icons';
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
  TldrawUiIcon,
  useActions,
  useEditor,
  useValue,
  type TLShape,
  type TLShapeId,
  type TLUiIconType,
} from 'tldraw';
import { FitToContentIcon } from '../ui/icons.tsx';
import {
  ScButton,
  ScDropdownMenu,
  ScDropdownMenuCheckboxItem,
  ScDropdownMenuContent,
  ScDropdownMenuItem,
  ScDropdownMenuLabel,
  ScDropdownMenuSeparator,
  ScDropdownMenuTrigger,
  ScPopover,
  ScPopoverContent,
  ScPopoverTrigger,
  ScSlider,
  stopCanvasEvent,
} from '../ui/primitives.tsx';
import { useViewportPresets } from '../viewport-presets.ts';
import {
  ALIGN_OPTIONS,
  ARROWHEAD_OPTIONS,
  COLOR_SWATCHES,
  DASH_OPTIONS,
  FILL_OPTIONS,
  FONT_OPTIONS,
  measureFittedHeight,
  RICH_TEXT_BUTTONS,
  SIZE_OPTIONS,
  type RichTextCommand,
} from './selection-helpers.ts';
import { SpecSelectionBar, StorySelectionBar } from './StorySelectionBar.tsx';

function TlIcon({ icon }: { icon: TLUiIconType }) {
  return <TldrawUiIcon icon={icon} label="" />;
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
  const [openPopover, setOpenPopover] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [, setRichTextTick] = useState(0);

  const selectedShapes = useValue('selected shapes', () => editor.getSelectedShapes(), [editor]);
  const sharedStyles = useValue('shared styles', () => editor.getSharedStyles(), [editor]);
  const sharedOpacity = useValue('shared opacity', () => editor.getSharedOpacity(), [editor]);
  const richTextEditor = useValue('rich text editor', () => editor.getRichTextEditor(), [editor]);

  // Keep rich-text button active states synchronized with TipTap selection changes.
  useEffect(() => {
    if (!richTextEditor) return;
    const sync = () => setRichTextTick((n) => n + 1);
    richTextEditor.on('update', sync);
    richTextEditor.on('selectionUpdate', sync);
    return () => {
      richTextEditor.off('update', sync);
      richTextEditor.off('selectionUpdate', sync);
    };
  }, [richTextEditor]);

  // Close any open toolbar popover/dropdown reliably when clicking anywhere outside on the canvas.
  useEffect(() => {
    if (!openPopover) return;
    const onOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest('.sc-selection-anchor') ||
        target?.closest('.sc-popover-content') ||
        target?.closest('.sc-menu-content')
      ) {
        return;
      }
      setOpenPopover(null);
      setCustomOpen(false);
    };
    window.addEventListener('pointerdown', onOutside, true);
    return () => window.removeEventListener('pointerdown', onOutside, true);
  }, [openPopover]);

  const anchor = useValue(
    'selection toolbar anchor',
    () => {
      if (editor.getSelectedShapeIds().length === 0) return null;
      if (editor.inputs.getIsDragging()) return null;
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
    return wrapAnchored(
      <StorySelectionBar
        shape={onlyShape}
        displayName={getStoryDisplayName(url)}
        storyHref={getStoryHref(url)}
        viewportPresets={viewportPresets}
        openPopover={openPopover}
        setOpenPopover={setOpenPopover}
        customOpen={customOpen}
        setCustomOpen={setCustomOpen}
        onChangeStory={onChangeStory}
        onExpandShape={onExpandShape}
        onFitToContent={() => fitShapesToContent([onlyShape])}
      />,
    );
  }

  if (onlyShape && (onlyShape.type as string) === 'spec') {
    return wrapAnchored(
      <SpecSelectionBar
        shape={onlyShape}
        onExpandShape={onExpandShape}
        onFitToContent={() => fitShapesToContent([onlyShape])}
      />,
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
  const currentFont =
    FONT_OPTIONS.find((opt) => fontStyle?.type === 'shared' && opt.value === fontStyle.value) ??
    FONT_OPTIONS[0];
  const currentSize =
    SIZE_OPTIONS.find((opt) => sizeStyle?.type === 'shared' && opt.value === sizeStyle.value) ??
    SIZE_OPTIONS[1];
  const currentAlign =
    ALIGN_OPTIONS.find(
      (opt) => textAlignStyle?.type === 'shared' && opt.value === textAlignStyle.value,
    ) ?? ALIGN_OPTIONS[0];
  const currentFill =
    FILL_OPTIONS.find((opt) => fillStyle?.type === 'shared' && opt.value === fillStyle.value) ??
    FILL_OPTIONS[0];
  const currentDash =
    DASH_OPTIONS.find((opt) => dashStyle?.type === 'shared' && opt.value === dashStyle.value) ??
    DASH_OPTIONS[0];

  const isTextCapableSelection = Boolean(
    richTextEditor || (onlyShape && (onlyShape.type === 'text' || onlyShape.type === 'note')),
  );

  const hasStyleControls = Boolean(
    colorStyle ||
    fontStyle ||
    sizeStyle ||
    isTextCapableSelection ||
    textAlignStyle ||
    fillStyle ||
    dashStyle ||
    arrowKindStyle ||
    (arrowStartStyle && arrowEndStyle) ||
    splineStyle,
  );

  if (selectedShapes.length < 2 && !hasStyleControls) return null;

  const runRichTextOp = (command: RichTextCommand) => {
    const invoke = (
      rt: NonNullable<ReturnType<typeof editor.getRichTextEditor>>,
      focusArg?: 'all',
    ) => {
      const chain = (focusArg
        ? rt.chain().focus(focusArg)
        : rt.chain().focus()) as unknown as Record<
        string,
        (() => { run: () => boolean }) | undefined
      >;
      chain[command]?.().run();
    };
    const activeRt = editor.getRichTextEditor();
    if (activeRt?.view) {
      invoke(activeRt);
      return;
    }
    if (onlyShape) {
      editor.setEditingShape(onlyShape.id);
      window.requestAnimationFrame(() => {
        const nextRt = editor.getRichTextEditor();
        if (nextRt?.view) {
          invoke(nextRt, 'all');
        }
      });
    }
  };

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

          <ScDropdownMenu
            open={openPopover === 'tidy'}
            onOpenChange={(open) => setOpenPopover(open ? 'tidy' : null)}
          >
            <ScDropdownMenuTrigger asChild>
              <ScButton
                softActive
                active={openPopover === 'tidy'}
                tooltip="Align, distribute, and stack"
              >
                <span>Tidy up</span>
                <ChevronDownIcon size={10} />
              </ScButton>
            </ScDropdownMenuTrigger>
            <ScDropdownMenuContent side="top" align="center">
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

          {hasStyleControls && <div className="sc-sep-v" />}
        </>
      )}

      {/* Color swatch popover (opens above toolbar so it never covers content) */}
      {colorStyle && (
        <ScPopover
          open={openPopover === 'color'}
          onOpenChange={(open) => setOpenPopover(open ? 'color' : null)}
        >
          <ScPopoverTrigger asChild>
            <ScButton
              softActive
              active={openPopover === 'color'}
              aria-label="Color"
              tooltip="Color"
            >
              <span
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: '999px',
                  background: currentHex,
                  boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.22)',
                }}
              />
              <ChevronDownIcon size={9} />
            </ScButton>
          </ScPopoverTrigger>
          <ScPopoverContent side="top" align="start">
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

      {/* FigJam-style Font dropdown (Aa ▾) */}
      {fontStyle && (
        <ScDropdownMenu
          open={openPopover === 'font'}
          onOpenChange={(open) => setOpenPopover(open ? 'font' : null)}
        >
          <ScDropdownMenuTrigger asChild>
            <ScButton
              softActive
              active={openPopover === 'font'}
              aria-label="Font"
              tooltip={`Font: ${currentFont.label}`}
            >
              <span style={{ fontFamily: currentFont.fontFamily, fontSize: 13 }}>Aa</span>
              <ChevronDownIcon size={9} />
            </ScButton>
          </ScDropdownMenuTrigger>
          <ScDropdownMenuContent side="top" align="start">
            {FONT_OPTIONS.map((opt) => (
              <ScDropdownMenuCheckboxItem
                key={opt.value}
                checked={fontStyle.type === 'shared' && fontStyle.value === opt.value}
                onSelect={() => {
                  editor.setStyleForSelectedShapes(DefaultFontStyle, opt.value);
                  editor.setStyleForNextShapes(DefaultFontStyle, opt.value);
                }}
              >
                <span style={{ fontFamily: opt.fontFamily, fontSize: 13 }}>{opt.label}</span>
              </ScDropdownMenuCheckboxItem>
            ))}
          </ScDropdownMenuContent>
        </ScDropdownMenu>
      )}

      {/* Size selector: FigJam-style label dropdown for text, or tldraw icon pill for shapes/strokes */}
      {sizeStyle &&
        (fontStyle ? (
          <ScDropdownMenu
            open={openPopover === 'text-size'}
            onOpenChange={(open) => setOpenPopover(open ? 'text-size' : null)}
          >
            <ScDropdownMenuTrigger asChild>
              <ScButton
                softActive
                active={openPopover === 'text-size'}
                aria-label="Text size"
                tooltip="Size"
              >
                <span>{currentSize.label}</span>
                <ChevronDownIcon size={9} />
              </ScButton>
            </ScDropdownMenuTrigger>
            <ScDropdownMenuContent side="top" align="start">
              {SIZE_OPTIONS.map((opt) => (
                <ScDropdownMenuCheckboxItem
                  key={opt.value}
                  checked={sizeStyle.type === 'shared' && sizeStyle.value === opt.value}
                  onSelect={() => {
                    editor.setStyleForSelectedShapes(DefaultSizeStyle, opt.value);
                    editor.setStyleForNextShapes(DefaultSizeStyle, opt.value);
                  }}
                >
                  <span style={{ fontSize: opt.previewPx, lineHeight: 1.2 }}>{opt.label}</span>
                </ScDropdownMenuCheckboxItem>
              ))}
            </ScDropdownMenuContent>
          </ScDropdownMenu>
        ) : (
          <ScPopover
            open={openPopover === 'size'}
            onOpenChange={(open) => setOpenPopover(open ? 'size' : null)}
          >
            <ScPopoverTrigger asChild>
              <ScButton
                iconOnly
                softActive
                active={openPopover === 'size'}
                aria-label="Size"
                tooltip={`Size: ${currentSize.label}`}
              >
                <TlIcon icon={currentSize.icon} />
              </ScButton>
            </ScPopoverTrigger>
            <ScPopoverContent side="top" align="center" style={{ padding: 4, minWidth: 0 }}>
              <div className="sc-icon-pill-row">
                {SIZE_OPTIONS.map((opt) => (
                  <ScButton
                    key={opt.value}
                    iconOnly
                    softActive
                    active={sizeStyle.type === 'shared' && sizeStyle.value === opt.value}
                    aria-label={opt.label}
                    tooltip={opt.label}
                    onClick={() => {
                      editor.setStyleForSelectedShapes(DefaultSizeStyle, opt.value);
                      editor.setStyleForNextShapes(DefaultSizeStyle, opt.value);
                      setOpenPopover(null);
                    }}
                  >
                    <TlIcon icon={opt.icon} />
                  </ScButton>
                ))}
              </div>
            </ScPopoverContent>
          </ScPopover>
        ))}

      {/* Unified inline Rich Text formatting (single-click & double-click) */}
      {isTextCapableSelection && (
        <>
          <div className="sc-sep-v" />
          {RICH_TEXT_BUTTONS.map((btn) => {
            const isActive = Boolean(richTextEditor?.view && richTextEditor.isActive(btn.id));
            return (
              <ScButton
                key={btn.id}
                iconOnly
                softActive
                active={isActive}
                aria-label={btn.label}
                tooltip={btn.label}
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
                onClick={() => runRichTextOp(btn.command)}
              >
                <TlIcon icon={btn.icon} />
              </ScButton>
            );
          })}
        </>
      )}

      {/* FigJam-style Align horizontal icon pill popover (opens above) */}
      {textAlignStyle && (
        <ScPopover
          open={openPopover === 'align'}
          onOpenChange={(open) => setOpenPopover(open ? 'align' : null)}
        >
          <ScPopoverTrigger asChild>
            <ScButton
              softActive
              active={openPopover === 'align'}
              aria-label="Text alignment"
              tooltip={currentAlign.label}
            >
              <TlIcon icon={currentAlign.icon} />
              <ChevronDownIcon size={9} />
            </ScButton>
          </ScPopoverTrigger>
          <ScPopoverContent side="top" align="center" style={{ padding: 4, minWidth: 0 }}>
            <div className="sc-icon-pill-row">
              {ALIGN_OPTIONS.map((opt) => (
                <ScButton
                  key={opt.value}
                  iconOnly
                  softActive
                  active={textAlignStyle.type === 'shared' && textAlignStyle.value === opt.value}
                  aria-label={opt.label}
                  tooltip={opt.label}
                  onClick={() => {
                    editor.setStyleForSelectedShapes(DefaultTextAlignStyle, opt.value);
                    editor.setStyleForNextShapes(DefaultTextAlignStyle, opt.value);
                    setOpenPopover(null);
                  }}
                >
                  <TlIcon icon={opt.icon} />
                </ScButton>
              ))}
            </div>
          </ScPopoverContent>
        </ScPopover>
      )}

      {/* Fill icon pill popover (shapes) */}
      {fillStyle && (
        <ScPopover
          open={openPopover === 'fill'}
          onOpenChange={(open) => setOpenPopover(open ? 'fill' : null)}
        >
          <ScPopoverTrigger asChild>
            <ScButton
              iconOnly
              softActive
              active={openPopover === 'fill'}
              aria-label="Fill"
              tooltip={currentFill.label}
            >
              <TlIcon icon={currentFill.icon} />
            </ScButton>
          </ScPopoverTrigger>
          <ScPopoverContent side="top" align="center" style={{ padding: 4, minWidth: 0 }}>
            <div className="sc-icon-pill-row">
              {FILL_OPTIONS.map((opt) => (
                <ScButton
                  key={opt.value}
                  iconOnly
                  softActive
                  active={fillStyle.type === 'shared' && fillStyle.value === opt.value}
                  aria-label={opt.label}
                  tooltip={opt.label}
                  onClick={() => {
                    editor.setStyleForSelectedShapes(DefaultFillStyle, opt.value);
                    editor.setStyleForNextShapes(DefaultFillStyle, opt.value);
                    setOpenPopover(null);
                  }}
                >
                  <TlIcon icon={opt.icon} />
                </ScButton>
              ))}
            </div>
          </ScPopoverContent>
        </ScPopover>
      )}

      {/* Stroke dash icon pill popover (shapes / lines / arrows) */}
      {dashStyle && (
        <ScPopover
          open={openPopover === 'dash'}
          onOpenChange={(open) => setOpenPopover(open ? 'dash' : null)}
        >
          <ScPopoverTrigger asChild>
            <ScButton
              iconOnly
              softActive
              active={openPopover === 'dash'}
              aria-label="Stroke style"
              tooltip={`Stroke: ${currentDash.label}`}
            >
              <TlIcon icon={currentDash.icon} />
            </ScButton>
          </ScPopoverTrigger>
          <ScPopoverContent side="top" align="center" style={{ padding: 4, minWidth: 0 }}>
            <div className="sc-icon-pill-row">
              {DASH_OPTIONS.map((opt) => (
                <ScButton
                  key={opt.value}
                  iconOnly
                  softActive
                  active={dashStyle.type === 'shared' && dashStyle.value === opt.value}
                  aria-label={opt.label}
                  tooltip={opt.label}
                  onClick={() => {
                    editor.setStyleForSelectedShapes(DefaultDashStyle, opt.value);
                    editor.setStyleForNextShapes(DefaultDashStyle, opt.value);
                    setOpenPopover(null);
                  }}
                >
                  <TlIcon icon={opt.icon} />
                </ScButton>
              ))}
            </div>
          </ScPopoverContent>
        </ScPopover>
      )}

      {/* Connector / Arrowhead controls */}
      {arrowKindStyle && (
        <ScPopover
          open={openPopover === 'arrow'}
          onOpenChange={(open) => setOpenPopover(open ? 'arrow' : null)}
        >
          <ScPopoverTrigger asChild>
            <ScButton
              iconOnly
              softActive
              active={openPopover === 'arrow'}
              aria-label="Connector style"
              tooltip="Connector style"
            >
              <TlIcon
                icon={
                  arrowKindStyle.type === 'shared' && arrowKindStyle.value === 'elbow'
                    ? 'arrow-elbow'
                    : 'arrow-arc'
                }
              />
            </ScButton>
          </ScPopoverTrigger>
          <ScPopoverContent side="top" align="center" style={{ padding: 4, minWidth: 0 }}>
            <div className="sc-icon-pill-row">
              {(['arc', 'elbow'] as const).map((opt) => (
                <ScButton
                  key={opt}
                  iconOnly
                  softActive
                  active={arrowKindStyle.type === 'shared' && arrowKindStyle.value === opt}
                  aria-label={opt === 'arc' ? 'Curved arrow' : 'Elbow arrow'}
                  tooltip={opt === 'arc' ? 'Curved' : 'Elbow'}
                  onClick={() => {
                    editor.setStyleForSelectedShapes(ArrowShapeKindStyle, opt);
                    editor.setStyleForNextShapes(ArrowShapeKindStyle, opt);
                    setOpenPopover(null);
                  }}
                >
                  <TlIcon icon={opt === 'arc' ? 'arrow-arc' : 'arrow-elbow'} />
                </ScButton>
              ))}
            </div>
          </ScPopoverContent>
        </ScPopover>
      )}

      {arrowStartStyle && arrowEndStyle && (
        <ScDropdownMenu
          open={openPopover === 'arrowheads'}
          onOpenChange={(open) => setOpenPopover(open ? 'arrowheads' : null)}
        >
          <ScDropdownMenuTrigger asChild>
            <ScButton
              iconOnly
              softActive
              active={openPopover === 'arrowheads'}
              aria-label="Arrowheads"
              tooltip="Arrowheads"
            >
              <TlIcon icon="arrowhead-arrow" />
            </ScButton>
          </ScDropdownMenuTrigger>
          <ScDropdownMenuContent side="top" align="center">
            <ScDropdownMenuLabel>End arrowhead</ScDropdownMenuLabel>
            {ARROWHEAD_OPTIONS.map((opt) => (
              <ScDropdownMenuCheckboxItem
                key={`end-${opt.value}`}
                checked={arrowEndStyle.type === 'shared' && arrowEndStyle.value === opt.value}
                onSelect={() => {
                  editor.setStyleForSelectedShapes(ArrowShapeArrowheadEndStyle, opt.value);
                  editor.setStyleForNextShapes(ArrowShapeArrowheadEndStyle, opt.value);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <TlIcon icon={opt.icon} /> {opt.label}
                </span>
              </ScDropdownMenuCheckboxItem>
            ))}
            <ScDropdownMenuSeparator />
            <ScDropdownMenuLabel>Start arrowhead</ScDropdownMenuLabel>
            {ARROWHEAD_OPTIONS.map((opt) => (
              <ScDropdownMenuCheckboxItem
                key={`start-${opt.value}`}
                checked={arrowStartStyle.type === 'shared' && arrowStartStyle.value === opt.value}
                onSelect={() => {
                  editor.setStyleForSelectedShapes(ArrowShapeArrowheadStartStyle, opt.value);
                  editor.setStyleForNextShapes(ArrowShapeArrowheadStartStyle, opt.value);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <TlIcon icon={opt.icon} /> {opt.label}
                </span>
              </ScDropdownMenuCheckboxItem>
            ))}
          </ScDropdownMenuContent>
        </ScDropdownMenu>
      )}

      {splineStyle && (
        <ScPopover
          open={openPopover === 'spline'}
          onOpenChange={(open) => setOpenPopover(open ? 'spline' : null)}
        >
          <ScPopoverTrigger asChild>
            <ScButton
              iconOnly
              softActive
              active={openPopover === 'spline'}
              aria-label="Line curve"
              tooltip="Line curve"
            >
              <TlIcon
                icon={
                  splineStyle.type === 'shared' && splineStyle.value === 'cubic'
                    ? 'spline-cubic'
                    : 'spline-line'
                }
              />
            </ScButton>
          </ScPopoverTrigger>
          <ScPopoverContent side="top" align="center" style={{ padding: 4, minWidth: 0 }}>
            <div className="sc-icon-pill-row">
              {(['line', 'cubic'] as const).map((opt) => (
                <ScButton
                  key={opt}
                  iconOnly
                  softActive
                  active={splineStyle.type === 'shared' && splineStyle.value === opt}
                  aria-label={opt === 'line' ? 'Straight line' : 'Curved line'}
                  tooltip={opt === 'line' ? 'Straight' : 'Curved'}
                  onClick={() => {
                    editor.setStyleForSelectedShapes(LineShapeSplineStyle, opt);
                    editor.setStyleForNextShapes(LineShapeSplineStyle, opt);
                    setOpenPopover(null);
                  }}
                >
                  <TlIcon icon={opt === 'line' ? 'spline-line' : 'spline-cubic'} />
                </ScButton>
              ))}
            </div>
          </ScPopoverContent>
        </ScPopover>
      )}
    </div>,
  );
}
