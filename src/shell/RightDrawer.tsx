import { useMemo, useState } from 'react';
import { CloseIcon, EllipsisIcon, FilterIcon, SearchIcon } from '@storybook/icons';
import { msgid, ngettext, t } from 'ttag';
import { parseCommentQuote } from '../markdown.ts';
import {
  IcButton,
  IcDropdownMenu,
  IcDropdownMenuCheckboxItem,
  IcDropdownMenuContent,
  IcDropdownMenuItem,
  IcDropdownMenuSeparator,
  IcDropdownMenuTrigger,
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
      className="ic-drawer-right ic-interactive"
      aria-label={t`Comments`}
      onPointerDown={stopCanvasEvent}
      onWheel={stopCanvasEvent}
    >
      {/* FigJam-style Comments header: Search + Filter menu + More menu + Close */}
      <div className="ic-comments-header">
        <div className="ic-input-wrap">
          <span className="ic-input-icon" aria-hidden="true">
            <SearchIcon size={13} />
          </span>
          <input
            type="search"
            className="ic-input ic-input--search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t`Search comments…`}
            aria-label={t`Search comments`}
          />
        </div>

        <IcDropdownMenu>
          <IcDropdownMenuTrigger asChild>
            <IcButton
              iconOnly
              size="sm"
              softActive
              active={showResolved || sortOrder === 'oldest'}
              aria-label={t`Filter and sort comments`}
              tooltip={t`Filter & sort`}
            >
              <FilterIcon size={13} />
            </IcButton>
          </IcDropdownMenuTrigger>
          <IcDropdownMenuContent align="end">
            <IcDropdownMenuCheckboxItem
              checked={sortOrder === 'newest'}
              onSelect={() => setSortOrder('newest')}
            >
              {t`Sort by newest`}
            </IcDropdownMenuCheckboxItem>
            <IcDropdownMenuCheckboxItem
              checked={sortOrder === 'oldest'}
              onSelect={() => setSortOrder('oldest')}
            >
              {t`Sort by oldest`}
            </IcDropdownMenuCheckboxItem>
            <IcDropdownMenuSeparator />
            <IcDropdownMenuCheckboxItem
              checked={showResolved}
              onSelect={() => setShowResolved((prev) => !prev)}
            >
              {t`Show resolved comments`}
            </IcDropdownMenuCheckboxItem>
          </IcDropdownMenuContent>
        </IcDropdownMenu>

        <IcDropdownMenu>
          <IcDropdownMenuTrigger asChild>
            <IcButton
              iconOnly
              size="sm"
              softActive
              active={model.commentsHidden}
              aria-label={t`Comment options`}
              tooltip={t`Comment options`}
            >
              <EllipsisIcon size={13} />
            </IcButton>
          </IcDropdownMenuTrigger>
          <IcDropdownMenuContent align="end">
            <IcDropdownMenuItem onSelect={model.onToggleCommentsHidden}>
              {model.commentsHidden ? t`Show comments` : t`Hide comments`}
            </IcDropdownMenuItem>
          </IcDropdownMenuContent>
        </IcDropdownMenu>

        <IcButton
          iconOnly
          size="sm"
          aria-label={t`Close comments`}
          tooltip={t`Close`}
          onClick={onClose}
        >
          <CloseIcon size={13} />
        </IcButton>
      </div>

      <div className="ic-panel-body" style={{ padding: 0, gap: 0 }}>
        {visibleComments.length === 0 ? (
          <div className="ic-empty">
            {query.trim()
              ? t`No matching comments.`
              : showResolved
                ? t`No comments on this page yet.`
                : t`No open comment threads on this page.`}
          </div>
        ) : (
          <div className="ic-comments-list">
            {visibleComments.map((thread, idx) => {
              const first = thread.messages[0];
              const parsedFirst = parseCommentQuote(first?.text ?? '');
              const replyCount = Math.max(0, thread.messages.length - 1);
              const uniqueAuthors = Array.from(
                new Set(thread.messages.map((m) => m.author || t`Reviewer`)),
              ).slice(0, 3);
              const relativeTime = formatRelativeTime(first?.createdAt);
              return (
                <div
                  key={thread.id}
                  className="ic-comment-card"
                  role="button"
                  tabIndex={0}
                  data-active={model.activeCommentId === thread.id ? 'true' : undefined}
                  data-resolved={thread.resolved ? 'true' : undefined}
                  data-unread={thread.unread ? 'true' : undefined}
                  onClick={() => model.onSelectComment(thread.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      model.onSelectComment(thread.id);
                    }
                  }}
                >
                  <div className="ic-comment-head">
                    <div className="ic-comment-avatars">
                      {uniqueAuthors.map((author) => (
                        <CommentAvatar key={author} name={author} size={22} />
                      ))}
                    </div>
                    {model.mode === 'edit' && (
                      <CommentThreadActions
                        resolved={thread.resolved}
                        onResolve={() => model.onResolveComment?.(thread.id)}
                        onReopen={() => model.onReopenComment?.(thread.id)}
                        onCopyLink={
                          model.onCopyCommentLink
                            ? () => model.onCopyCommentLink?.(thread.id)
                            : undefined
                        }
                        onDelete={
                          model.onDeleteComment
                            ? () => model.onDeleteComment?.(thread.id)
                            : undefined
                        }
                      />
                    )}
                  </div>
                  {thread.anchorLabel && (
                    <div className="ic-comment-meta">
                      #{idx + 1} · {thread.anchorLabel}
                    </div>
                  )}
                  <div className="ic-comment-author-row">
                    {thread.unread && (
                      <span className="ic-comment-unread-dot" aria-label={t`Unread`} />
                    )}
                    <span className="ic-comment-author">
                      <span>{first?.author ?? t`Reviewer`}</span>
                      {first?.isAgent && (
                        <span className="ic-badge ic-badge--agent">{t`Agent`}</span>
                      )}
                    </span>
                    {relativeTime && <span className="ic-comment-time">{relativeTime}</span>}
                  </div>
                  {parsedFirst.quote && <CommentQuoteChip quote={parsedFirst.quote} />}
                  <p className="ic-comment-body">{parsedFirst.body || t`(Empty comment)`}</p>
                  {replyCount > 0 && (
                    <div className="ic-comment-replies">
                      {ngettext(msgid`${replyCount} reply`, `${replyCount} replies`, replyCount)}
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
