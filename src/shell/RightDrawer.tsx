import { useMemo, useState } from 'react';
import { CloseIcon, CommentIcon, EyeCloseIcon, EyeIcon } from '@storybook/icons';
import { ScButton, stopCanvasEvent } from '../ui/primitives.tsx';
import type { CanvasShellModel, ShellCommentFilter } from './types.ts';

export const VIEWPORT_PRESETS = [
  { id: 'mobile', label: 'Mobile', width: 390, height: 844 },
  { id: 'tablet', label: 'Tablet', width: 768, height: 1024 },
  { id: 'desktop', label: 'Desktop', width: 1280, height: 800 },
] as const;

export function RightDrawer({ model, onClose }: { model: CanvasShellModel; onClose: () => void }) {
  const [filter, setFilter] = useState<ShellCommentFilter>('open');

  const openCount = useMemo(
    () => model.comments.filter((thread) => !thread.resolved).length,
    [model.comments],
  );

  const visibleComments = useMemo(() => {
    if (filter === 'open') return model.comments.filter((thread) => !thread.resolved);
    if (filter === 'resolved') return model.comments.filter((thread) => thread.resolved);
    return model.comments;
  }, [model.comments, filter]);

  return (
    <aside
      className="sc-drawer-right sc-interactive"
      aria-label="Comments"
      onPointerDown={stopCanvasEvent}
      onWheel={stopCanvasEvent}
    >
      <div className="sc-panel-header">
        <div className="sc-panel-title-group">
          <CommentIcon size={14} />
          <span className="sc-panel-title">Comments</span>
          {openCount > 0 && <span className="sc-badge sc-badge--accent">{openCount}</span>}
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

      <div className="sc-panel-body">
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
      </div>
    </aside>
  );
}
