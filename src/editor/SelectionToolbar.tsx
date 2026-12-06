import { useEffect, useState, type ReactNode } from 'react';
import {
  BookmarkHollowIcon,
  BrowserIcon,
  ChevronDownIcon,
  CopyIcon,
  ExpandIcon,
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
  TldrawUiIcon,
  useActions,
  useEditor,
  useValue,
  type TLShape,
  type TLShapeId,
  type TLUiIconType,
} from 'tldraw';
import { FitToContentIcon } from '../ui/icons.tsx';
import { useViewportPresets, type ViewportDeviceType } from '../viewport-presets.ts';
import {
  ScButton,
  ScDropdownMenu,
  ScDropdownMenuCheckboxItem,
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

function TlIcon({ icon }: { icon: TLUiIconType }) {
  return <TldrawUiIcon icon={icon} label="" />;
}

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

const FILL_OPTIONS: readonly {
  value: 'none' | 'semi' | 'solid' | 'pattern';
  label: string;
  icon: TLUiIconType;
}[] = [
  { value: 'none', label: 'No fill', icon: 'fill-none' },
  { value: 'semi', label: 'Semi fill', icon: 'fill-semi' },
  { value: 'solid', label: 'Solid fill', icon: 'fill-solid' },
  { value: 'pattern', label: 'Pattern fill', icon: 'fill-pattern' },
];

const DASH_OPTIONS: readonly {
  value: 'draw' | 'solid' | 'dashed' | 'dotted';
  label: string;
  icon: TLUiIconType;
}[] = [
  { value: 'draw', label: 'Draw', icon: 'dash-draw' },
  { value: 'solid', label: 'Solid', icon: 'dash-solid' },
  { value: 'dashed', label: 'Dashed', icon: 'dash-dashed' },
  { value: 'dotted', label: 'Dotted', icon: 'dash-dotted' },
];

const SIZE_OPTIONS: readonly {
  value: 's' | 'm' | 'l' | 'xl';
  label: string;
  previewPx: number;
  icon: TLUiIconType;
}[] = [
  { value: 's', label: 'Small', previewPx: 12, icon: 'size-small' },
  { value: 'm', label: 'Medium', previewPx: 14, icon: 'size-medium' },
  { value: 'l', label: 'Large', previewPx: 16, icon: 'size-large' },
  { value: 'xl', label: 'Extra large', previewPx: 19, icon: 'size-extra-large' },
];

const FONT_OPTIONS: readonly {
  value: 'sans' | 'serif' | 'mono' | 'draw';
  label: string;
  fontFamily: string;
  icon: TLUiIconType;
}[] = [
  {
    value: 'sans',
    label: 'Simple',
    fontFamily: 'var(--tl-font-sans, sans-serif)',
    icon: 'font-sans',
  },
  {
    value: 'serif',
    label: 'Bookish',
    fontFamily: 'var(--tl-font-serif, Georgia, serif)',
    icon: 'font-serif',
  },
  {
    value: 'mono',
    label: 'Technical',
    fontFamily: 'var(--tl-font-mono, monospace)',
    icon: 'font-mono',
  },
  {
    value: 'draw',
    label: 'Scribbled',
    fontFamily: 'var(--tl-font-draw, cursive)',
    icon: 'font-draw',
  },
];

const ALIGN_OPTIONS: readonly {
  value: 'start' | 'middle' | 'end';
  label: string;
  icon: TLUiIconType;
}[] = [
  { value: 'start', label: 'Align left', icon: 'text-align-left' },
  { value: 'middle', label: 'Align center', icon: 'text-align-center' },
  { value: 'end', label: 'Align right', icon: 'text-align-right' },
];

const ARROWHEAD_OPTIONS: readonly {
  value: 'none' | 'arrow' | 'triangle' | 'dot' | 'diamond' | 'bar';
  label: string;
  icon: TLUiIconType;
}[] = [
  { value: 'none', label: 'None', icon: 'arrowhead-none' },
  { value: 'arrow', label: 'Arrow', icon: 'arrowhead-arrow' },
  { value: 'triangle', label: 'Triangle', icon: 'arrowhead-triangle' },
  { value: 'dot', label: 'Dot', icon: 'arrowhead-dot' },
  { value: 'diamond', label: 'Diamond', icon: 'arrowhead-diamond' },
  { value: 'bar', label: 'Bar', icon: 'arrowhead-bar' },
];

type RichTextOp = 'bold' | 'italic' | 'code' | 'bulletList' | 'highlight';

const RICH_TEXT_BUTTONS: readonly {
  id: RichTextOp;
  label: string;
  icon: TLUiIconType;
  command: 'toggleBold' | 'toggleItalic' | 'toggleCode' | 'toggleBulletList' | 'toggleHighlight';
}[] = [
  { id: 'bold', label: 'Bold', icon: 'bold', command: 'toggleBold' },
  { id: 'italic', label: 'Italic', icon: 'italic', command: 'toggleItalic' },
  { id: 'code', label: 'Code', icon: 'code', command: 'toggleCode' },
  { id: 'bulletList', label: 'Bulleted list', icon: 'bulletList', command: 'toggleBulletList' },
  { id: 'highlight', label: 'Highlight', icon: 'highlight', command: 'toggleHighlight' },
];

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

  // Close any open toolbar popover reliably when clicking anywhere outside on the canvas.
  useEffect(() => {
    if (!openPopover) return;
    const onOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('.sc-selection-anchor') || target?.closest('.sc-popover-content')) {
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
          open={openPopover === 'viewport'}
          onOpenChange={(open) => {
            setOpenPopover(open ? 'viewport' : null);
            if (!open) setCustomOpen(false);
          }}
        >
          <ScPopoverTrigger asChild>
            <ScButton
              iconOnly
              softActive
              active={openPopover === 'viewport'}
              aria-label="Change viewport"
              tooltip={`Change viewport (${roundedW}×${roundedH})`}
            >
              <GrowIcon size={14} />
            </ScButton>
          </ScPopoverTrigger>
          <ScPopoverContent side="top" align="center" style={{ padding: 4, minWidth: 210 }}>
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
                    setOpenPopover(null);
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
          <ExpandIcon size={13} />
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
          <ExpandIcon size={13} />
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

  const runRichTextOp = (
    command: 'toggleBold' | 'toggleItalic' | 'toggleCode' | 'toggleBulletList' | 'toggleHighlight',
  ) => {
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

          <ScDropdownMenu>
            <ScDropdownMenuTrigger asChild>
              <ScButton tooltip="Align, distribute, and stack">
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

          <div className="sc-sep-v" />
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
        <ScDropdownMenu>
          <ScDropdownMenuTrigger asChild>
            <ScButton aria-label="Font" tooltip={`Font: ${currentFont.label}`}>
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
          <ScDropdownMenu>
            <ScDropdownMenuTrigger asChild>
              <ScButton aria-label="Text size" tooltip="Size">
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
        <ScDropdownMenu>
          <ScDropdownMenuTrigger asChild>
            <ScButton iconOnly aria-label="Arrowheads" tooltip="Arrowheads">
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

      {/* Z-order menu */}
      <ScDropdownMenu>
        <ScDropdownMenuTrigger asChild>
          <ScButton tooltip="Layer order">
            <span>Order</span>
            <ChevronDownIcon size={10} />
          </ScButton>
        </ScDropdownMenuTrigger>
        <ScDropdownMenuContent side="top" align="center">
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
