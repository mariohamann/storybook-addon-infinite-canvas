import { useState, type RefObject } from 'react';
import {
  ArrowUpIcon,
  CheckIcon,
  CloseIcon,
  EllipsisIcon,
  LinkIcon,
  TrashIcon,
  UndoIcon,
} from '@storybook/icons';
import { msgid, ngettext, t } from 'ttag';
import {
  IcButton,
  IcDialog,
  IcDialogContent,
  IcDialogTitle,
  IcDropdownMenu,
  IcDropdownMenuContent,
  IcDropdownMenuItem,
  IcDropdownMenuSeparator,
  IcDropdownMenuTrigger,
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
  if (diffSec < 60) return t`Just now`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return t`${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return t`${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return t`${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  return ngettext(msgid`${diffMonths} month ago`, `${diffMonths} months ago`, diffMonths);
}

export function CommentAvatar({ name, size = 22 }: { name: string; size?: number }) {
  const display = name || t`Reviewer`;
  return (
    <span
      className="ic-comment-avatar"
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
  onCopyLink,
  onDelete,
}: {
  resolved: boolean;
  onResolve?: () => void;
  onReopen?: () => void;
  onCopyLink?: () => void;
  onDelete?: () => void;
}) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  return (
    <div
      className="ic-comment-thread-actions"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <IcDropdownMenu>
        <IcDropdownMenuTrigger asChild>
          <IcButton
            iconOnly
            size="sm"
            aria-label={t`More comment actions`}
            tooltip={t`More actions`}
          >
            <EllipsisIcon size={13} />
          </IcButton>
        </IcDropdownMenuTrigger>
        <IcDropdownMenuContent align="end">
          <IcDropdownMenuItem
            onSelect={() => {
              if (resolved) onReopen?.();
              else onResolve?.();
            }}
          >
            {resolved ? t`Reopen thread` : t`Resolve thread`}
          </IcDropdownMenuItem>
          {onCopyLink && (
            <IcDropdownMenuItem onSelect={onCopyLink}>
              <LinkIcon size={12} /> {t`Copy link`}
            </IcDropdownMenuItem>
          )}
          {onDelete && (
            <>
              <IcDropdownMenuSeparator />
              <IcDropdownMenuItem danger onSelect={() => setConfirmDeleteOpen(true)}>
                <TrashIcon size={12} /> {t`Delete thread…`}
              </IcDropdownMenuItem>
            </>
          )}
        </IcDropdownMenuContent>
      </IcDropdownMenu>

      <IcButton
        iconOnly
        size="sm"
        aria-label={resolved ? t`Reopen thread` : t`Resolve thread`}
        tooltip={resolved ? t`Reopen thread` : t`Resolve thread`}
        onClick={() => {
          if (resolved) onReopen?.();
          else onResolve?.();
        }}
      >
        {resolved ? <UndoIcon size={12} /> : <CheckIcon size={13} />}
      </IcButton>

      {onDelete && (
        <IcDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
          <IcDialogContent className="ic-confirm-dialog">
            <IcDialogTitle className="ic-confirm-dialog-title">{t`Delete thread?`}</IcDialogTitle>
            <p className="ic-confirm-dialog-body">
              {t`This will permanently delete this comment thread and all its replies.`}
            </p>
            <div className="ic-confirm-dialog-actions">
              <IcButton variant="subtle" onClick={() => setConfirmDeleteOpen(false)}>
                {t`Cancel`}
              </IcButton>
              <IcButton
                variant="danger-solid"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  onDelete();
                }}
              >
                {t`Delete thread`}
              </IcButton>
            </div>
          </IcDialogContent>
        </IcDialog>
      )}
    </div>
  );
}

export function CommentQuoteChip({ quote, onClear }: { quote: string; onClear?: () => void }) {
  return (
    <div
      className={
        onClear ? 'ic-doc-comment-quote ic-doc-comment-quote--draft' : 'ic-doc-comment-quote'
      }
    >
      <span>“{quote}”</span>
      {onClear && (
        <button
          type="button"
          className="ic-doc-quote-clear"
          aria-label={t`Clear quoted text`}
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
  placeholder,
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  placeholder?: string;
}) {
  return (
    <div
      className="ic-doc-reply-pill"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <input
        type="text"
        className="ic-doc-reply-pill-input"
        placeholder={placeholder ?? t`Reply`}
        aria-label={t`Reply to thread`}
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
        className="ic-doc-reply-send"
        aria-label={t`Send reply`}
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
    <div className="ic-expanded-comment-composer">
      {quote && <CommentQuoteChip quote={quote} onClear={onClearQuote} />}
      <textarea
        ref={inputRef}
        rows={2}
        className="ic-comment-composer-input"
        placeholder={placeholder}
        aria-label={t`Add comment`}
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
        <IcButton size="sm" variant="primary" disabled={!value.trim()} onClick={onSubmit}>
          {t`Comment`}
        </IcButton>
      </div>
    </div>
  );
}
