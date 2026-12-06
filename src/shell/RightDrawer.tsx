import { useMemo, useState } from 'react';
import { CloseIcon, EllipsisIcon, FilterIcon, SearchIcon } from '@storybook/icons';
import {
  ScButton,
  ScDropdownMenu,
  ScDropdownMenuCheckboxItem,
  ScDropdownMenuContent,
  ScDropdownMenuItem,
  ScDropdownMenuSeparator,
  ScDropdownMenuTrigger,
  stopCanvasEvent,
} from '../ui/primitives.tsx';
import type { CanvasShellModel, ShellCommentThread } from './types.ts';

export const VIEWPORT_PRESETS = [
  { id: 'mobile', label: 'Mobile', width: 390, height: 844 },
  { id: 'tablet', label: 'Tablet', width: 768, height: 1024 },
  { id: 'desktop', label: 'Desktop', width: 1280, height: 800 },
] as const;

const AVATAR_PALETTE = ['#e04f33', '#006deb', '#0d9488', '#7c3aed', '#d97706', '#db2777'];

function avatarColorFor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

function formatRelativeTime(timestamp?: number): string {
  if (!timestamp) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  return diffMonths === 1 ? '1 month ago' : `${diffMonths} months ago`;
}

function threadTimestamp(thread: ShellCommentThread): number {
  const last = thread.messages[thread.messages.length - 1];
  return last?.createdAt ?? thread.messages[0]?.createdAt ?? 0;
}

export function RightDrawer({ model, onClose }: { model: CanvasShellModel; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [showResolved, setShowResolved] = useState(false);

  const visibleComments = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = model.comments.filter((thread) => {
      if (!showResolved && thread.resolved) return false;
      if (!q) return true;
      if (thread.anchorLabel?.toLowerCase().includes(q)) return true;
      return thread.messages.some(
        (m) => m.text.toLowerCase().includes(q) || m.author.toLowerCase().includes(q),
      );
    });
    return [...filtered].sort((a, b) => {
      const diff = threadTimestamp(b) - threadTimestamp(a);
      return sortOrder === 'newest' ? diff : -diff;
    });
  }, [model.comments, query, showResolved, sortOrder]);

  return (
    <aside
      className="sc-drawer-right sc-interactive"
      aria-label="Comments"
      onPointerDown={stopCanvasEvent}
      onWheel={stopCanvasEvent}
    >
      {/* FigJam-style Comments header: Search + Filter menu + More menu + Close */}
      <div className="sc-comments-header">
        <div className="sc-comments-search">
          <span className="sc-comments-search-icon" aria-hidden="true">
            <SearchIcon size={12} />
          </span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
            aria-label="Search comments"
          />
        </div>

        <ScDropdownMenu>
          <ScDropdownMenuTrigger asChild>
            <ScButton
              iconOnly
              size="sm"
              softActive
              active={showResolved || sortOrder === 'oldest'}
              aria-label="Filter and sort comments"
              tooltip="Filter & sort"
            >
              <FilterIcon size={13} />
            </ScButton>
          </ScDropdownMenuTrigger>
          <ScDropdownMenuContent align="end">
            <ScDropdownMenuCheckboxItem
              checked={sortOrder === 'newest'}
              onSelect={() => setSortOrder('newest')}
            >
              Sort by newest
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuCheckboxItem
              checked={sortOrder === 'oldest'}
              onSelect={() => setSortOrder('oldest')}
            >
              Sort by oldest
            </ScDropdownMenuCheckboxItem>
            <ScDropdownMenuSeparator />
            <ScDropdownMenuCheckboxItem
              checked={showResolved}
              onSelect={() => setShowResolved((prev) => !prev)}
            >
              Show resolved comments
            </ScDropdownMenuCheckboxItem>
          </ScDropdownMenuContent>
        </ScDropdownMenu>

        <ScDropdownMenu>
          <ScDropdownMenuTrigger asChild>
            <ScButton
              iconOnly
              size="sm"
              softActive
              active={model.commentsHidden}
              aria-label="Comment options"
              tooltip="Comment options"
            >
              <EllipsisIcon size={13} />
            </ScButton>
          </ScDropdownMenuTrigger>
          <ScDropdownMenuContent align="end">
            <ScDropdownMenuItem onSelect={model.onToggleCommentsHidden}>
              {model.commentsHidden ? 'Show comments' : 'Hide comments'}
            </ScDropdownMenuItem>
          </ScDropdownMenuContent>
        </ScDropdownMenu>

        <ScButton
          iconOnly
          size="sm"
          aria-label="Close right drawer"
          tooltip="Close"
          onClick={onClose}
        >
          <CloseIcon size={13} />
        </ScButton>
      </div>

      <div className="sc-panel-body" style={{ padding: 0, gap: 0 }}>
        {visibleComments.length === 0 ? (
          <div className="sc-empty">
            {query.trim()
              ? 'No matching comments.'
              : showResolved
                ? 'No comments on this page yet.'
                : 'No open comment threads on this page.'}
          </div>
        ) : (
          <div className="sc-comments-list">
            {visibleComments.map((thread, idx) => {
              const first = thread.messages[0];
              const replyCount = Math.max(0, thread.messages.length - 1);
              const uniqueAuthors = Array.from(
                new Set(thread.messages.map((m) => m.author || 'Reviewer')),
              ).slice(0, 3);
              const relativeTime = formatRelativeTime(first?.createdAt);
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
                    <div className="sc-comment-avatars">
                      {uniqueAuthors.map((author) => (
                        <span
                          key={author}
                          className="sc-comment-avatar"
                          style={{ background: avatarColorFor(author) }}
                        >
                          {author.slice(0, 1).toUpperCase()}
                        </span>
                      ))}
                    </div>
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
                    <div className="sc-comment-meta">
                      #{idx + 1} · {thread.anchorLabel}
                    </div>
                  )}
                  <div className="sc-comment-author-row">
                    <span className="sc-comment-author">
                      <span>{first?.author ?? 'Reviewer'}</span>
                      {first?.isAgent && <span className="sc-badge sc-badge--agent">Agent</span>}
                    </span>
                    {relativeTime && <span className="sc-comment-time">{relativeTime}</span>}
                  </div>
                  <p className="sc-comment-body">{first?.text || '(Empty comment)'}</p>
                  {replyCount > 0 && (
                    <div className="sc-comment-replies">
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
