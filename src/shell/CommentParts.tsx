import type { RefObject } from 'react';
import { ArrowUpIcon, CheckIcon, CloseIcon, EllipsisIcon, UndoIcon } from '@storybook/icons';
import {
  ScButton,
  ScDropdownMenu,
  ScDropdownMenuContent,
  ScDropdownMenuItem,
  ScDropdownMenuSeparator,
  ScDropdownMenuTrigger,
} from '../ui/primitives.tsx';

const AVATAR_PALETTE = ['#e04f33', '#006deb', '#0d9488', '#7c3aed', '#d97706', '#db2777'];

export function authorAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function formatRelativeTime(timestamp?: number): string {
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

export function CommentAvatar({ name, size = 22 }: { name: string; size?: number }) {
  const display = name || 'Reviewer';
  return (
    <span
      className="sc-comment-avatar"
      style={{
        background: authorAvatarColor(display),
        width: size,
        height: size,
        fontSize: size <= 18 ? 9 : 10,
      }}
      aria-hidden="true"
    >
      {display.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function CommentThreadActions({
  resolved,
  onResolve,
  onReopen,
  onDelete,
}: {
  resolved: boolean;
  onResolve?: () => void;
  onReopen?: () => void;
  onDelete?: () => void;
}) {
  return (
    <div
      className="sc-comment-thread-actions"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <ScButton
        iconOnly
        size="sm"
        aria-label={resolved ? 'Reopen comment' : 'Resolve comment'}
        tooltip={resolved ? 'Reopen' : 'Resolve'}
        onClick={() => {
          if (resolved) onReopen?.();
          else onResolve?.();
        }}
      >
        {resolved ? <UndoIcon size={12} /> : <CheckIcon size={13} />}
      </ScButton>

      <ScDropdownMenu>
        <ScDropdownMenuTrigger asChild>
          <ScButton iconOnly size="sm" aria-label="More comment actions" tooltip="More actions">
            <EllipsisIcon size={13} />
          </ScButton>
        </ScDropdownMenuTrigger>
        <ScDropdownMenuContent align="end">
          <ScDropdownMenuItem
            onSelect={() => {
              if (resolved) onReopen?.();
              else onResolve?.();
            }}
          >
            {resolved ? 'Reopen thread' : 'Resolve thread'}
          </ScDropdownMenuItem>
          {onDelete && (
            <>
              <ScDropdownMenuSeparator />
              <ScDropdownMenuItem danger onSelect={onDelete}>
                Delete
              </ScDropdownMenuItem>
            </>
          )}
        </ScDropdownMenuContent>
      </ScDropdownMenu>
    </div>
  );
}

export function CommentQuoteChip({ quote, onClear }: { quote: string; onClear?: () => void }) {
  return (
    <div
      className={
        onClear ? 'sc-doc-comment-quote sc-doc-comment-quote--draft' : 'sc-doc-comment-quote'
      }
    >
      <span>“{quote}”</span>
      {onClear && (
        <button
          type="button"
          className="sc-doc-quote-clear"
          aria-label="Clear quoted text"
          onClick={onClear}
        >
          <CloseIcon size={11} />
        </button>
      )}
    </div>
  );
}

export function CommentReplyInput({
  value,
  onChange,
  onSubmit,
  placeholder = 'Reply',
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  placeholder?: string;
}) {
  return (
    <div
      className="sc-doc-reply-pill"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <input
        type="text"
        className="sc-doc-reply-pill-input"
        placeholder={placeholder}
        aria-label="Reply to thread"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            onSubmit();
          }
        }}
      />
      <button
        type="button"
        className="sc-doc-reply-send"
        aria-label="Send reply"
        disabled={!value.trim()}
        onClick={onSubmit}
      >
        <ArrowUpIcon size={12} />
      </button>
    </div>
  );
}

export function CommentComposer({
  inputRef,
  value,
  onChange,
  onSubmit,
  placeholder,
  quote,
  onClearQuote,
}: {
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  placeholder: string;
  quote?: string | null;
  onClearQuote?: () => void;
}) {
  return (
    <div className="sc-expanded-comment-composer">
      {quote && <CommentQuoteChip quote={quote} onClear={onClearQuote} />}
      <textarea
        ref={inputRef}
        rows={2}
        className="sc-comment-composer-input"
        placeholder={placeholder}
        aria-label="Add comment on frame"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey || !event.shiftKey)) {
            event.preventDefault();
            onSubmit();
          }
        }}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <ScButton size="sm" variant="primary" disabled={!value.trim()} onClick={onSubmit}>
          Comment
        </ScButton>
      </div>
    </div>
  );
}
