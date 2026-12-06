import { useMemo, useState } from 'react';
import {
  CheckIcon,
  CloseIcon,
  CommentIcon,
  CopyIcon,
  DownloadIcon,
  EyeCloseIcon,
  EyeIcon,
  GridIcon,
  LockIcon,
  ShareAltIcon,
  UnlockIcon,
} from '@storybook/icons';
import {
  ScButton,
  ScNumberField,
  ScTabs,
  ScTabsContent,
  ScTabsList,
  ScTabsTrigger,
  stopCanvasEvent,
} from '../ui/primitives.tsx';
import type { CanvasShellModel, ShellCommentFilter } from './types.ts';

export const VIEWPORT_PRESETS = [
  { id: 'mobile', label: 'Mobile', width: 390, height: 844 },
  { id: 'tablet', label: 'Tablet', width: 768, height: 1024 },
  { id: 'desktop', label: 'Desktop', width: 1280, height: 800 },
] as const;

export function RightDrawer({
  model,
  activeTab,
  onTabChange,
  onClose,
}: {
  model: CanvasShellModel;
  activeTab: 'comments' | 'specs';
  onTabChange: (tab: 'comments' | 'specs') => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<ShellCommentFilter>('open');
  const [copied, setCopied] = useState(false);

  const openCount = useMemo(
    () => model.comments.filter((thread) => !thread.resolved).length,
    [model.comments],
  );

  const visibleComments = useMemo(() => {
    if (filter === 'open') return model.comments.filter((thread) => !thread.resolved);
    if (filter === 'resolved') return model.comments.filter((thread) => thread.resolved);
    return model.comments;
  }, [model.comments, filter]);

  const activePage = model.pages.find((page) => page.id === model.activePageId);

  const copyStoryUrl = () => {
    if (!model.selectedStory) return;
    const url = new URL(model.selectedStory.storyHref, window.location.href).href;
    void navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <aside
      className="sc-drawer-right sc-interactive"
      aria-label="Comments and specs"
      onPointerDown={stopCanvasEvent}
      onWheel={stopCanvasEvent}
    >
      <div className="sc-panel-header">
        <div className="sc-panel-title-group">
          <CommentIcon size={14} />
          <span className="sc-panel-title">Review & Specs</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <ScButton
            iconOnly
            size="sm"
            softActive
            active={model.commentsHidden}
            tooltip={model.commentsHidden ? 'Show comment pins' : 'Hide comment pins'}
            aria-label={model.commentsHidden ? 'Show comment pins' : 'Hide comment pins'}
            onClick={model.onToggleCommentsHidden}
          >
            {model.commentsHidden ? <EyeCloseIcon size={13} /> : <EyeIcon size={13} />}
          </ScButton>
          <ScButton
            iconOnly
            size="sm"
            aria-label="Close right drawer"
            tooltip="Close drawer"
            onClick={onClose}
          >
            <CloseIcon size={13} />
          </ScButton>
        </div>
      </div>

      <ScTabs
        value={activeTab}
        onValueChange={(value) => onTabChange(value === 'specs' ? 'specs' : 'comments')}
        style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
      >
        <ScTabsList aria-label="Right drawer views">
          <ScTabsTrigger value="comments">
            Comments{' '}
            {openCount > 0 && <span className="sc-badge sc-badge--accent">{openCount}</span>}
          </ScTabsTrigger>
          <ScTabsTrigger value="specs">Specs</ScTabsTrigger>
        </ScTabsList>

        <ScTabsContent value="comments" className="sc-panel-body">
          <div className="sc-grid-3">
            {(['open', 'all', 'resolved'] as const).map((item) => (
              <ScButton
                key={item}
                size="sm"
                softActive
                active={filter === item}
                onClick={() => setFilter(item)}
              >
                {item === 'open' ? 'Open' : item === 'resolved' ? 'Resolved' : 'All'}
              </ScButton>
            ))}
          </div>

          {visibleComments.length === 0 ? (
            <div className="sc-empty">
              {filter === 'open'
                ? 'No open comment threads on this page.'
                : filter === 'resolved'
                  ? 'No resolved threads yet.'
                  : 'No comments on this page yet.'}
            </div>
          ) : (
            <div className="sc-list" style={{ gap: 6 }}>
              {visibleComments.map((thread) => {
                const first = thread.messages[0];
                const replyCount = Math.max(0, thread.messages.length - 1);
                return (
                  <div
                    key={thread.id}
                    className="sc-comment-card"
                    role="button"
                    tabIndex={0}
                    data-active={model.activeCommentId === thread.id ? 'true' : undefined}
                    data-resolved={thread.resolved ? 'true' : undefined}
                    onClick={() => model.onSelectComment(thread.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        model.onSelectComment(thread.id);
                      }
                    }}
                  >
                    <div className="sc-comment-head">
                      <span className="sc-comment-author">
                        <span>{first?.author ?? 'Reviewer'}</span>
                        {first?.isAgent && <span className="sc-badge sc-badge--agent">Agent</span>}
                      </span>
                      {model.mode === 'edit' && (
                        <ScButton
                          size="sm"
                          variant="subtle"
                          onClick={(event) => {
                            event.stopPropagation();
                            if (thread.resolved) {
                              model.onReopenComment?.(thread.id);
                            } else {
                              model.onResolveComment?.(thread.id);
                            }
                          }}
                        >
                          {thread.resolved ? 'Reopen' : 'Resolve'}
                        </ScButton>
                      )}
                    </div>
                    {thread.anchorLabel && (
                      <div className="sc-panel-subtitle">On {thread.anchorLabel}</div>
                    )}
                    <p className="sc-comment-body">{first?.text || '(Empty comment)'}</p>
                    {replyCount > 0 && (
                      <div className="sc-panel-subtitle">
                        {replyCount} {replyCount === 1 ? 'reply' : 'replies'}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </ScTabsContent>

        <ScTabsContent value="specs" className="sc-panel-body">
          {model.selectedStory ? (
            <>
              <div className="sc-card">
                <div className="sc-card-title">{model.selectedStory.displayName}</div>
                <div className="sc-card-sub">{model.selectedStory.storyId}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  <a
                    className="sc-btn sc-btn--subtle sc-btn--sm"
                    href={model.selectedStory.storyHref}
                    target="_top"
                    rel="noreferrer"
                    style={{ textDecoration: 'none' }}
                  >
                    <ShareAltIcon size={11} /> Open story
                  </a>
                  <ScButton size="sm" variant="subtle" onClick={copyStoryUrl}>
                    {copied ? <CheckIcon size={11} /> : <CopyIcon size={11} />}
                    {copied ? 'Copied' : 'Copy link'}
                  </ScButton>
                  {model.mode === 'edit' && model.onChangeSelectedStory && (
                    <ScButton
                      size="sm"
                      variant="subtle"
                      onClick={() => model.onChangeSelectedStory?.(model.selectedStory!.shapeId)}
                    >
                      Change story
                    </ScButton>
                  )}
                  {model.mode === 'edit' && model.onToggleLockSelectedStory && (
                    <ScButton
                      size="sm"
                      iconOnly
                      variant="subtle"
                      tooltip={model.selectedStory.locked ? 'Unlock frame' : 'Lock frame'}
                      onClick={() =>
                        model.onToggleLockSelectedStory?.(model.selectedStory!.shapeId)
                      }
                    >
                      {model.selectedStory.locked ? (
                        <LockIcon size={11} />
                      ) : (
                        <UnlockIcon size={11} />
                      )}
                    </ScButton>
                  )}
                </div>
              </div>

              <div className="sc-section">
                <div className="sc-menu-label" style={{ paddingLeft: 2 }}>
                  Viewport
                </div>
                <div className="sc-grid-2">
                  <ScNumberField
                    prefix="W"
                    ariaLabel="Story frame width"
                    value={model.selectedStory.w}
                    min={240}
                    disabled={model.mode !== 'edit' || !model.onResizeSelectedStory}
                    onCommit={(w) =>
                      model.onResizeSelectedStory?.(Math.max(240, w), model.selectedStory!.h)
                    }
                  />
                  <ScNumberField
                    prefix="H"
                    ariaLabel="Story frame height"
                    value={model.selectedStory.h}
                    min={240}
                    disabled={model.mode !== 'edit' || !model.onResizeSelectedStory}
                    onCommit={(h) =>
                      model.onResizeSelectedStory?.(model.selectedStory!.w, Math.max(240, h))
                    }
                  />
                </div>
                {model.mode === 'edit' && model.onResizeSelectedStory && (
                  <div className="sc-grid-3" style={{ marginTop: 4 }}>
                    {VIEWPORT_PRESETS.map((preset) => {
                      const matches =
                        Math.round(model.selectedStory!.w) === preset.width &&
                        Math.round(model.selectedStory!.h) === preset.height;
                      return (
                        <ScButton
                          key={preset.id}
                          size="sm"
                          variant="subtle"
                          softActive
                          active={matches}
                          onClick={() => model.onResizeSelectedStory?.(preset.width, preset.height)}
                        >
                          {preset.label}
                        </ScButton>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="sc-section">
                <div className="sc-menu-label" style={{ paddingLeft: 2 }}>
                  Anchored comments ({model.selectedStory.anchoredComments.length})
                </div>
                {model.selectedStory.anchoredComments.length === 0 ? (
                  <div className="sc-panel-subtitle" style={{ padding: '4px 2px' }}>
                    No comments anchored to this story frame.
                  </div>
                ) : (
                  <div className="sc-list" style={{ gap: 6 }}>
                    {model.selectedStory.anchoredComments.map((thread) => (
                      <button
                        key={thread.id}
                        type="button"
                        className="sc-comment-card"
                        data-resolved={thread.resolved ? 'true' : undefined}
                        onClick={() => {
                          onTabChange('comments');
                          model.onSelectComment(thread.id);
                        }}
                      >
                        <span className="sc-comment-author">
                          {thread.messages[0]?.author ?? 'Reviewer'}
                        </span>
                        <p className="sc-comment-body">{thread.messages[0]?.text}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="sc-card">
                <div className="sc-card-title">{activePage?.name ?? 'Board'}</div>
                <div className="sc-panel-subtitle">
                  {activePage?.frameCount ?? 0} story{' '}
                  {(activePage?.frameCount ?? 0) === 1 ? 'embed' : 'embeds'} · {openCount} open{' '}
                  {openCount === 1 ? 'comment' : 'comments'}
                </div>
                <div className="sc-panel-subtitle">
                  Select a story frame on the board or in the Outline to inspect its viewport and
                  links.
                </div>
              </div>

              {model.mode === 'edit' && (
                <div className="sc-section">
                  <div className="sc-menu-label" style={{ paddingLeft: 2 }}>
                    Board options
                  </div>
                  <div className="sc-grid-2">
                    {model.onToggleGrid && (
                      <ScButton
                        size="sm"
                        variant="subtle"
                        softActive
                        active={Boolean(model.gridMode)}
                        onClick={model.onToggleGrid}
                      >
                        <GridIcon size={12} /> Grid
                      </ScButton>
                    )}
                    {model.onToggleSnap && (
                      <ScButton
                        size="sm"
                        variant="subtle"
                        softActive
                        active={Boolean(model.snapMode)}
                        onClick={model.onToggleSnap}
                      >
                        Snap
                      </ScButton>
                    )}
                  </div>
                  {(model.onExportPng || model.onExportSvg) && (
                    <div className="sc-grid-2" style={{ marginTop: 4 }}>
                      {model.onExportPng && (
                        <ScButton size="sm" variant="subtle" onClick={model.onExportPng}>
                          <DownloadIcon size={12} /> Export PNG
                        </ScButton>
                      )}
                      {model.onExportSvg && (
                        <ScButton size="sm" variant="subtle" onClick={model.onExportSvg}>
                          <DownloadIcon size={12} /> Export SVG
                        </ScButton>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </ScTabsContent>
      </ScTabs>
    </aside>
  );
}
