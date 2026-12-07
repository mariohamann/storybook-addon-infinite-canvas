import { useMemo, useState } from 'react';
import { CloseIcon, EllipsisIcon, FilterIcon, SearchIcon } from '@storybook/icons';
import { parseCommentQuote } from '../markdown.ts';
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
import {
  CommentAvatar,
  CommentQuoteChip,
  CommentThreadActions,
  formatRelativeTime,
} from './CommentParts.tsx';
import type { CanvasShellModel, ShellCommentThread } from './types.ts';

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
        <div className="sc-input-wrap">
          <span className="sc-input-icon" aria-hidden="true">
            <SearchIcon size={13} />
          </span>
          <input
            type="search"
            className="sc-input sc-input--search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search comments…"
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
              const parsedFirst = parseCommentQuote(first?.text ?? '');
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
                        <CommentAvatar key={author} name={author} size={22} />
                      ))}
                    </div>
                    {model.mode === 'edit' && (
                      <CommentThreadActions
                        resolved={thread.resolved}
                        onResolve={() => model.onResolveComment?.(thread.id)}
                        onReopen={() => model.onReopenComment?.(thread.id)}
                        onDelete={
                          model.onDeleteComment
                            ? () => model.onDeleteComment?.(thread.id)
                            : undefined
                        }
                      />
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
                  {parsedFirst.quote && <CommentQuoteChip quote={parsedFirst.quote} />}
                  <p className="sc-comment-body">{parsedFirst.body || '(Empty comment)'}</p>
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
