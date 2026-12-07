import {
  BookmarkHollowIcon,
  BrowserIcon,
  ExpandIcon,
  GrowIcon,
  MobileIcon,
  ShareAltIcon,
  TabletIcon,
} from '@storybook/icons';
import { useEditor, type TLEmbedShape, type TLShape, type TLShapeId } from 'tldraw';
import { t } from 'ttag';
import { FitToContentIcon } from '../ui/icons.tsx';
import {
  ScButton,
  ScNumberField,
  ScPopover,
  ScPopoverContent,
  ScPopoverTrigger,
} from '../ui/primitives.tsx';
import type { ViewportDeviceType, ViewportPreset } from '../viewport-presets.ts';

function ViewportPresetIcon({ type }: { type: ViewportDeviceType }) {
  if (type === 'mobile') return <MobileIcon size={13} />;
  if (type === 'tablet') return <TabletIcon size={13} />;
  return <BrowserIcon size={13} />;
}

export function StorySelectionBar({
  shape,
  displayName,
  storyHref,
  viewportPresets,
  openPopover,
  setOpenPopover,
  customOpen,
  setCustomOpen,
  onChangeStory,
  onExpandShape,
  onFitToContent,
}: {
  shape: TLEmbedShape;
  displayName: string;
  storyHref: string;
  viewportPresets: ViewportPreset[];
  openPopover: string | null;
  setOpenPopover: (next: string | null) => void;
  customOpen: boolean;
  setCustomOpen: (next: boolean | ((prev: boolean) => boolean)) => void;
  onChangeStory: (shapeId: TLShapeId) => void;
  onExpandShape: (shapeId: TLShapeId) => void;
  onFitToContent: () => void;
}) {
  const editor = useEditor();
  const roundedW = Math.round(shape.props.w);
  const roundedH = Math.round(shape.props.h);
  const matchedPreset = viewportPresets.find(
    (preset) => preset.width === roundedW && preset.height === roundedH,
  );

  const commitStorySize = (nextW: number, nextH: number) => {
    editor.markHistoryStoppingPoint('resize story');
    editor.updateShape({
      id: shape.id,
      type: 'embed',
      props: { w: Math.max(240, nextW), h: Math.max(120, nextH) },
    });
  };

  return (
    <div className="sc-pill" role="toolbar" aria-label={t`Story frame actions`}>
      <ScButton
        iconOnly
        aria-label={t`Change story`}
        tooltip={t`Change story (${displayName})`}
        onClick={() => onChangeStory(shape.id)}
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
            aria-label={t`Change viewport`}
            tooltip={t`Change viewport (${roundedW}×${roundedH})`}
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
            <span>{t`Custom`}</span>
            <span className="sc-menu-shortcut">
              {roundedW}×{roundedH}
            </span>
          </button>
          {customOpen && (
            <div className="sc-viewport-custom-fields">
              <ScNumberField
                prefix="W"
                ariaLabel={t`Custom width`}
                value={roundedW}
                min={240}
                onCommit={(nextW) => commitStorySize(nextW, roundedH)}
              />
              <ScNumberField
                prefix="H"
                ariaLabel={t`Custom height`}
                value={roundedH}
                min={120}
                onCommit={(nextH) => commitStorySize(roundedW, nextH)}
              />
            </div>
          )}
        </ScPopoverContent>
      </ScPopover>

      <ScButton tooltip={t`Resize frame to fit content`} onClick={onFitToContent}>
        <FitToContentIcon size={14} />
        <span>{t`Fit to content`}</span>
      </ScButton>

      <a
        className="sc-btn sc-btn--icon"
        href={storyHref}
        target="_top"
        rel="noreferrer"
        title={t`Open in Storybook`}
        aria-label={t`Open in Storybook`}
      >
        <ShareAltIcon size={13} />
      </a>

      <ScButton
        iconOnly
        aria-label={t`Expand story`}
        tooltip={t`Expand story`}
        onClick={() => onExpandShape(shape.id)}
      >
        <ExpandIcon size={13} />
      </ScButton>
    </div>
  );
}

export function SpecSelectionBar({
  shape,
  onExpandShape,
  onFitToContent,
}: {
  shape: TLShape;
  onExpandShape: (shapeId: TLShapeId) => void;
  onFitToContent: () => void;
}) {
  const specProps = shape.props as { title?: string; file?: string; markdown?: string };

  return (
    <div className="sc-pill" role="toolbar" aria-label={t`Spec document actions`}>
      <ScButton onClick={onFitToContent} tooltip={t`Resize card to fit content`}>
        <FitToContentIcon size={14} />
        <span>{t`Fit to content`}</span>
      </ScButton>
      <ScButton
        iconOnly
        tooltip={t`Expand & edit spec`}
        aria-label={t`Expand & edit spec`}
        onClick={() => onExpandShape(shape.id)}
      >
        <ExpandIcon size={13} />
      </ScButton>
      {specProps.file && (
        <span className="sc-badge" title={t`Saved in repo as ${specProps.file}`}>
          {specProps.file}
        </span>
      )}
    </div>
  );
}
