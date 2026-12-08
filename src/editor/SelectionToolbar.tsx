import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ChevronDownIcon } from '@storybook/icons';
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
import { sanitizeRichTextUrl } from '../markdown.ts';
import { FitToContentIcon, SectionIcon } from '../ui/icons.tsx';
import { t } from 'ttag';
import {
  IcButton,
  IcDropdownMenu,
  IcDropdownMenuCheckboxItem,
  IcDropdownMenuContent,
  IcDropdownMenuItem,
  IcDropdownMenuLabel,
  IcDropdownMenuSeparator,
  IcDropdownMenuTrigger,
  IcPopover,
  IcPopoverContent,
  IcPopoverTrigger,
  IcSlider,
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
  const [linkDraft, setLinkDraft] = useState('');
  const [linkInvalid, setLinkInvalid] = useState(false);
  const linkInputRef = useRef<HTMLInputElement | null>(null);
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

  // Support Cmd/Ctrl+Shift+K to open the link editor while editing rich text.
  useEffect(() => {
    if (!richTextEditor) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        const currentHref = richTextEditor.isActive('link')
          ? String(richTextEditor.getAttributes('link').href ?? '')
          : '';
        setLinkDraft(currentHref);
        setLinkInvalid(false);
        setOpenPopover('link');
      }
    };
    const doc = editor.getContainer().ownerDocument;
    doc.addEventListener('keydown', onKeyDown);
    return () => doc.removeEventListener('keydown', onKeyDown);
  }, [editor, richTextEditor]);

  useEffect(() => {
    if (openPopover === 'link') {
      window.requestAnimationFrame(() => linkInputRef.current?.focus());
    }
  }, [openPopover]);

  // Close any open toolbar popover/dropdown reliably when clicking anywhere outside on the canvas.
  useEffect(() => {
    if (!openPopover) return;
    const onOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest('.ic-selection-anchor') ||
        target?.closest('.ic-popover-content') ||
        target?.closest('.ic-menu-content')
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
      const rawLeft = bounds.x + bounds.w / 2;
      const rawTop = bounds.y - 12;
      const left = Math.min(vp.width - 140, Math.max(140, rawLeft));
      const top = Math.min(vp.height - 96, Math.max(58, rawTop));
      return { left, top };
    },
    [editor],
  );

  if (selectedShapes.length === 0 || !anchor) return null;

  const wrapAnchored = (content: ReactNode) => (
    <div
      className="ic-selection-anchor"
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

  const applyRichTextLink = (href: string) => {
    const invoke = (
      rt: NonNullable<ReturnType<typeof editor.getRichTextEditor>>,
      focusArg?: 'all',
    ) => {
      const chain = focusArg ? rt.chain().focus(focusArg) : rt.chain().focus();
      if (!href) {
        (chain as unknown as { unsetLink?: () => { run: () => boolean } }).unsetLink?.().run();
      } else {
        (
          chain as unknown as {
            extendMarkRange?: (mark: string) => {
              setLink?: (attrs: { href: string }) => { run: () => boolean };
            };
            setLink?: (attrs: { href: string }) => { run: () => boolean };
          }
        )
          .extendMarkRange?.('link')
          .setLink?.({ href })
          .run();
      }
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

  const isLinkActive = Boolean(richTextEditor?.view && richTextEditor.isActive('link'));
  const sanitizedDraft = sanitizeRichTextUrl(linkDraft);

  const openLinkPopover = (open: boolean) => {
    if (open) {
      const currentHref = isLinkActive
        ? String(richTextEditor?.getAttributes('link')?.href ?? '')
        : '';
      setLinkDraft(currentHref);
      setLinkInvalid(false);
    }
    setOpenPopover(open ? 'link' : null);
  };

  const handleLinkSubmit = (event: FormEvent) => {
    event.preventDefault();
    const safe = sanitizeRichTextUrl(linkDraft);
    if (safe === null) {
      setLinkInvalid(true);
      linkInputRef.current?.focus();
      return;
    }
    applyRichTextLink(safe);
    setOpenPopover(null);
  };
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
    <div className="ic-pill" role="toolbar" aria-label={t`Selection actions`}>
      {/* Multi-selection Fit to content, Wrap in Section & Tidy Up */}
      {selectedShapes.length >= 2 && (
        <>
          {fittableShapes.length > 0 && (
            <IcButton
              tooltip={t`Resize selected cards to fit content`}
              onClick={() => fitShapesToContent(fittableShapes)}
            >
              <FitToContentIcon size={14} />
              <span>{t`Fit to content`}</span>
            </IcButton>
          )}

          <IcButton tooltip={t`Wrap selection in a section`} onClick={onWrapInSection}>
            <SectionIcon size={14} />
            <span>{t`Section`}</span>
          </IcButton>

          <IcDropdownMenu
            open={openPopover === 'tidy'}
            onOpenChange={(open) => setOpenPopover(open ? 'tidy' : null)}
          >
            <IcDropdownMenuTrigger asChild>
              <IcButton
                softActive
                active={openPopover === 'tidy'}
                tooltip={t`Align, distribute, and stack`}
              >
                <span>{t`Tidy up`}</span>
                <ChevronDownIcon size={10} />
              </IcButton>
            </IcDropdownMenuTrigger>
            <IcDropdownMenuContent side="top" align="center">
              <IcDropdownMenuLabel>{t`Stack & Distribute`}</IcDropdownMenuLabel>
              <IcDropdownMenuItem onSelect={() => runAction('stack-horizontal')}>
                {t`Stack horizontally`}
              </IcDropdownMenuItem>
              <IcDropdownMenuItem onSelect={() => runAction('stack-vertical')}>
                {t`Stack vertically`}
              </IcDropdownMenuItem>
              <IcDropdownMenuItem onSelect={() => runAction('distribute-horizontal')}>
                {t`Distribute horizontally`}
              </IcDropdownMenuItem>
              <IcDropdownMenuItem onSelect={() => runAction('distribute-vertical')}>
                {t`Distribute vertically`}
              </IcDropdownMenuItem>
              <IcDropdownMenuSeparator />
              <IcDropdownMenuLabel>{t`Align`}</IcDropdownMenuLabel>
              <IcDropdownMenuItem onSelect={() => runAction('align-left')}>
                {t`Align left`}
              </IcDropdownMenuItem>
              <IcDropdownMenuItem onSelect={() => runAction('align-center-horizontal')}>
                {t`Align center`}
              </IcDropdownMenuItem>
              <IcDropdownMenuItem onSelect={() => runAction('align-right')}>
                {t`Align right`}
              </IcDropdownMenuItem>
              <IcDropdownMenuItem onSelect={() => runAction('align-top')}>
                {t`Align top`}
              </IcDropdownMenuItem>
              <IcDropdownMenuItem onSelect={() => runAction('align-center-vertical')}>
                {t`Align middle`}
              </IcDropdownMenuItem>
              <IcDropdownMenuItem onSelect={() => runAction('align-bottom')}>
                {t`Align bottom`}
              </IcDropdownMenuItem>
              <IcDropdownMenuSeparator />
              <IcDropdownMenuItem shortcut="⌘G" onSelect={() => runAction('group')}>
                {t`Group`}
              </IcDropdownMenuItem>
              <IcDropdownMenuItem shortcut="⇧⌘G" onSelect={() => runAction('ungroup')}>
                {t`Ungroup`}
              </IcDropdownMenuItem>
            </IcDropdownMenuContent>
          </IcDropdownMenu>

          {hasStyleControls && <div className="ic-sep-v" />}
        </>
      )}

      {/* Color swatch popover (opens above toolbar so it never covers content) */}
      {colorStyle && (
        <IcPopover
          open={openPopover === 'color'}
          onOpenChange={(open) => setOpenPopover(open ? 'color' : null)}
        >
          <IcPopoverTrigger asChild>
            <IcButton
              softActive
              active={openPopover === 'color'}
              aria-label={t`Color`}
              tooltip={t`Color`}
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
            </IcButton>
          </IcPopoverTrigger>
          <IcPopoverContent side="top" align="start">
            <div className="ic-swatch-grid">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch.id}
                  type="button"
                  className="ic-swatch"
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
            <div className="ic-sep-h" />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="ic-num-prefix">Opacity</span>
              <IcSlider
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
              <span className="ic-row-meta">{opacityPercent}%</span>
            </div>
          </IcPopoverContent>
        </IcPopover>
      )}

      {/* FigJam-style Font dropdown (Aa ▾) */}
      {fontStyle && (
        <IcDropdownMenu
          open={openPopover === 'font'}
          onOpenChange={(open) => setOpenPopover(open ? 'font' : null)}
        >
          <IcDropdownMenuTrigger asChild>
            <IcButton
              softActive
              active={openPopover === 'font'}
              aria-label="Font"
              tooltip={`Font: ${currentFont.label}`}
            >
              <span style={{ fontFamily: currentFont.fontFamily, fontSize: 13 }}>Aa</span>
              <ChevronDownIcon size={9} />
            </IcButton>
          </IcDropdownMenuTrigger>
          <IcDropdownMenuContent side="top" align="start">
            {FONT_OPTIONS.map((opt) => (
              <IcDropdownMenuCheckboxItem
                key={opt.value}
                checked={fontStyle.type === 'shared' && fontStyle.value === opt.value}
                onSelect={() => {
                  editor.setStyleForSelectedShapes(DefaultFontStyle, opt.value);
                  editor.setStyleForNextShapes(DefaultFontStyle, opt.value);
                }}
              >
                <span style={{ fontFamily: opt.fontFamily, fontSize: 13 }}>{opt.label}</span>
              </IcDropdownMenuCheckboxItem>
            ))}
          </IcDropdownMenuContent>
        </IcDropdownMenu>
      )}

      {/* Size selector: FigJam-style label dropdown for text, or tldraw icon pill for shapes/strokes */}
      {sizeStyle &&
        (fontStyle ? (
          <IcDropdownMenu
            open={openPopover === 'text-size'}
            onOpenChange={(open) => setOpenPopover(open ? 'text-size' : null)}
          >
            <IcDropdownMenuTrigger asChild>
              <IcButton
                softActive
                active={openPopover === 'text-size'}
                aria-label="Text size"
                tooltip="Size"
              >
                <span>{currentSize.label}</span>
                <ChevronDownIcon size={9} />
              </IcButton>
            </IcDropdownMenuTrigger>
            <IcDropdownMenuContent side="top" align="start">
              {SIZE_OPTIONS.map((opt) => (
                <IcDropdownMenuCheckboxItem
                  key={opt.value}
                  checked={sizeStyle.type === 'shared' && sizeStyle.value === opt.value}
                  onSelect={() => {
                    editor.setStyleForSelectedShapes(DefaultSizeStyle, opt.value);
                    editor.setStyleForNextShapes(DefaultSizeStyle, opt.value);
                  }}
                >
                  <span style={{ fontSize: opt.previewPx, lineHeight: 1.2 }}>{opt.label}</span>
                </IcDropdownMenuCheckboxItem>
              ))}
            </IcDropdownMenuContent>
          </IcDropdownMenu>
        ) : (
          <IcPopover
            open={openPopover === 'size'}
            onOpenChange={(open) => setOpenPopover(open ? 'size' : null)}
          >
            <IcPopoverTrigger asChild>
              <IcButton
                iconOnly
                softActive
                active={openPopover === 'size'}
                aria-label="Size"
                tooltip={`Size: ${currentSize.label}`}
              >
                <TlIcon icon={currentSize.icon} />
              </IcButton>
            </IcPopoverTrigger>
            <IcPopoverContent side="top" align="center" style={{ padding: 4, minWidth: 0 }}>
              <div className="ic-icon-pill-row">
                {SIZE_OPTIONS.map((opt) => (
                  <IcButton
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
                  </IcButton>
                ))}
              </div>
            </IcPopoverContent>
          </IcPopover>
        ))}

      {/* Unified inline Rich Text formatting (single-click & double-click) */}
      {isTextCapableSelection && (
        <>
          <div className="ic-sep-v" />
          {RICH_TEXT_BUTTONS.slice(0, 3).map((btn) => {
            const isActive = Boolean(richTextEditor?.view && richTextEditor.isActive(btn.id));
            return (
              <IcButton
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
              </IcButton>
            );
          })}

          <IcPopover open={openPopover === 'link'} onOpenChange={openLinkPopover}>
            <IcPopoverTrigger asChild>
              <IcButton
                iconOnly
                softActive
                active={openPopover === 'link' || isLinkActive}
                aria-label={t`Link`}
                tooltip={t`Link (⌘⇧K)`}
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
              >
                <TlIcon icon="link" />
              </IcButton>
            </IcPopoverTrigger>
            <IcPopoverContent side="top" align="center" style={{ padding: 6, minWidth: 260 }}>
              <form
                onSubmit={handleLinkSubmit}
                style={{ display: 'flex', alignItems: 'center', gap: 4 }}
              >
                <input
                  ref={linkInputRef}
                  type="text"
                  className="ic-input"
                  value={linkDraft}
                  placeholder="https://example.com"
                  aria-label={t`Link URL`}
                  aria-invalid={linkInvalid || undefined}
                  style={{
                    flex: 1,
                    minWidth: 160,
                    height: 28,
                    padding: '0 8px',
                    fontSize: 12,
                    borderRadius: 6,
                    border: linkInvalid
                      ? '1px solid var(--ic-danger, #dc2626)'
                      : '1px solid var(--ic-border)',
                    background: 'var(--ic-surface)',
                    color: 'var(--ic-text)',
                  }}
                  onChange={(event) => {
                    setLinkDraft(event.target.value);
                    setLinkInvalid(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      setOpenPopover(null);
                    }
                  }}
                />
                <IcButton type="submit" softActive aria-label={t`Apply link`} tooltip={t`Apply`}>
                  {t`Apply`}
                </IcButton>
                <IcButton
                  type="button"
                  iconOnly
                  disabled={!sanitizedDraft}
                  aria-label={t`Visit link`}
                  tooltip={t`Visit link`}
                  onClick={() => {
                    if (sanitizedDraft) {
                      window.open(sanitizedDraft, '_blank', 'noopener,noreferrer');
                      setOpenPopover(null);
                    }
                  }}
                >
                  <TlIcon icon="external-link" />
                </IcButton>
                {isLinkActive && (
                  <IcButton
                    type="button"
                    iconOnly
                    aria-label={t`Remove link`}
                    tooltip={t`Remove link`}
                    onClick={() => {
                      applyRichTextLink('');
                      setOpenPopover(null);
                    }}
                  >
                    <TlIcon icon="trash" />
                  </IcButton>
                )}
              </form>
            </IcPopoverContent>
          </IcPopover>

          {RICH_TEXT_BUTTONS.slice(3).map((btn) => {
            const isActive = Boolean(richTextEditor?.view && richTextEditor.isActive(btn.id));
            return (
              <IcButton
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
              </IcButton>
            );
          })}
        </>
      )}

      {/* FigJam-style Align horizontal icon pill popover (opens above) */}
      {textAlignStyle && (
        <IcPopover
          open={openPopover === 'align'}
          onOpenChange={(open) => setOpenPopover(open ? 'align' : null)}
        >
          <IcPopoverTrigger asChild>
            <IcButton
              softActive
              active={openPopover === 'align'}
              aria-label="Text alignment"
              tooltip={currentAlign.label}
            >
              <TlIcon icon={currentAlign.icon} />
              <ChevronDownIcon size={9} />
            </IcButton>
          </IcPopoverTrigger>
          <IcPopoverContent side="top" align="center" style={{ padding: 4, minWidth: 0 }}>
            <div className="ic-icon-pill-row">
              {ALIGN_OPTIONS.map((opt) => (
                <IcButton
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
                </IcButton>
              ))}
            </div>
          </IcPopoverContent>
        </IcPopover>
      )}

      {/* Fill icon pill popover (shapes) */}
      {fillStyle && (
        <IcPopover
          open={openPopover === 'fill'}
          onOpenChange={(open) => setOpenPopover(open ? 'fill' : null)}
        >
          <IcPopoverTrigger asChild>
            <IcButton
              iconOnly
              softActive
              active={openPopover === 'fill'}
              aria-label="Fill"
              tooltip={currentFill.label}
            >
              <TlIcon icon={currentFill.icon} />
            </IcButton>
          </IcPopoverTrigger>
          <IcPopoverContent side="top" align="center" style={{ padding: 4, minWidth: 0 }}>
            <div className="ic-icon-pill-row">
              {FILL_OPTIONS.map((opt) => (
                <IcButton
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
                </IcButton>
              ))}
            </div>
          </IcPopoverContent>
        </IcPopover>
      )}

      {/* Stroke dash icon pill popover (shapes / lines / arrows) */}
      {dashStyle && (
        <IcPopover
          open={openPopover === 'dash'}
          onOpenChange={(open) => setOpenPopover(open ? 'dash' : null)}
        >
          <IcPopoverTrigger asChild>
            <IcButton
              iconOnly
              softActive
              active={openPopover === 'dash'}
              aria-label="Stroke style"
              tooltip={`Stroke: ${currentDash.label}`}
            >
              <TlIcon icon={currentDash.icon} />
            </IcButton>
          </IcPopoverTrigger>
          <IcPopoverContent side="top" align="center" style={{ padding: 4, minWidth: 0 }}>
            <div className="ic-icon-pill-row">
              {DASH_OPTIONS.map((opt) => (
                <IcButton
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
                </IcButton>
              ))}
            </div>
          </IcPopoverContent>
        </IcPopover>
      )}

      {/* Connector / Arrowhead controls */}
      {arrowKindStyle && (
        <IcPopover
          open={openPopover === 'arrow'}
          onOpenChange={(open) => setOpenPopover(open ? 'arrow' : null)}
        >
          <IcPopoverTrigger asChild>
            <IcButton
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
            </IcButton>
          </IcPopoverTrigger>
          <IcPopoverContent side="top" align="center" style={{ padding: 4, minWidth: 0 }}>
            <div className="ic-icon-pill-row">
              {(['arc', 'elbow'] as const).map((opt) => (
                <IcButton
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
                </IcButton>
              ))}
            </div>
          </IcPopoverContent>
        </IcPopover>
      )}

      {arrowStartStyle && arrowEndStyle && (
        <IcDropdownMenu
          open={openPopover === 'arrowheads'}
          onOpenChange={(open) => setOpenPopover(open ? 'arrowheads' : null)}
        >
          <IcDropdownMenuTrigger asChild>
            <IcButton
              iconOnly
              softActive
              active={openPopover === 'arrowheads'}
              aria-label="Arrowheads"
              tooltip="Arrowheads"
            >
              <TlIcon icon="arrowhead-arrow" />
            </IcButton>
          </IcDropdownMenuTrigger>
          <IcDropdownMenuContent side="top" align="center">
            <IcDropdownMenuLabel>End arrowhead</IcDropdownMenuLabel>
            {ARROWHEAD_OPTIONS.map((opt) => (
              <IcDropdownMenuCheckboxItem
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
              </IcDropdownMenuCheckboxItem>
            ))}
            <IcDropdownMenuSeparator />
            <IcDropdownMenuLabel>Start arrowhead</IcDropdownMenuLabel>
            {ARROWHEAD_OPTIONS.map((opt) => (
              <IcDropdownMenuCheckboxItem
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
              </IcDropdownMenuCheckboxItem>
            ))}
          </IcDropdownMenuContent>
        </IcDropdownMenu>
      )}

      {splineStyle && (
        <IcPopover
          open={openPopover === 'spline'}
          onOpenChange={(open) => setOpenPopover(open ? 'spline' : null)}
        >
          <IcPopoverTrigger asChild>
            <IcButton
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
            </IcButton>
          </IcPopoverTrigger>
          <IcPopoverContent side="top" align="center" style={{ padding: 4, minWidth: 0 }}>
            <div className="ic-icon-pill-row">
              {(['line', 'cubic'] as const).map((opt) => (
                <IcButton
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
                </IcButton>
              ))}
            </div>
          </IcPopoverContent>
        </IcPopover>
      )}
    </div>,
  );
}
