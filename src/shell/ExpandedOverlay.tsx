import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  BrowserIcon,
  CheckIcon,
  ChevronLeftIcon,
  CloseIcon,
  CommentIcon,
  CopyIcon,
  DocumentIcon,
  GrowIcon,
  MobileIcon,
  PopOutIcon,
  RefreshIcon,
  StorybookIcon,
  TabletIcon,
} from '@storybook/icons';
import { t } from 'ttag';
import { formatCommentWithQuote, markdownToHtml, parseCommentQuote } from '../markdown.ts';
import {
  ScButton,
  ScNumberField,
  ScPopover,
  ScPopoverContent,
  ScPopoverTrigger,
  stopCanvasEvent,
} from '../ui/primitives.tsx';
import { useViewportPresets, type ViewportDeviceType } from '../viewport-presets.ts';
import {
  CommentAvatar,
  CommentComposer,
  CommentQuoteChip,
  CommentReplyInput,
  CommentThreadActions,
  formatRelativeTime,
} from './CommentParts.tsx';
import type { ShellCollaborator, ShellCommentThread } from './types.ts';

export interface SpecCommentContextValue {
  comments: ShellCommentThread[];
  activeCommentId: string | null;
  onSelectComment: (threadId: string | null) => void;
  onRequestCommentOnQuote: (quote: string) => void;
}

export const SpecCommentContext = createContext<SpecCommentContextValue | null>(null);

export type ExpandedTarget =
  | {
      kind: 'story';
      id: string;
      storyId: string;
      title: string;
      iframeSrc: string;
      storyHref: string;
      w: number;
      h: number;
    }
  | {
      kind: 'spec';
      id: string;
      title: string;
      file: string;
      markdown: string;
      docId: string;
    };

function ViewportDeviceIcon({ type }: { type: ViewportDeviceType }) {
  if (type === 'mobile') return <MobileIcon size={13} />;
  if (type === 'tablet') return <TabletIcon size={13} />;
  return <BrowserIcon size={13} />;
}

export function ExpandedOverlay({
  target,
  pageName,
  mode,
  collaborators,
  comments = [],
  onAddComment,
  onReplyComment,
  onResolveComment,
  onReopenComment,
  onCopyCommentLink,
  onDeleteComment,
  onClose,
  onTitleChange,
  specEditorSlot,
}: {
  target: ExpandedTarget;
  pageName: string;
  mode: 'edit' | 'readonly';
  collaborators: ShellCollaborator[];
  comments?: ShellCommentThread[];
  onAddComment?: (shapeId: string, text: string) => void;
  onReplyComment?: (threadId: string, text: string) => void;
  onResolveComment?: (threadId: string) => void;
  onReopenComment?: (threadId: string) => void;
  onCopyCommentLink?: (threadId: string) => void;
  onDeleteComment?: (threadId: string) => void;
  onClose: () => void;
  onTitleChange?: (nextTitle: string) => void;
  specEditorSlot?: ReactNode;
}) {
  const viewportPresets = useViewportPresets();
  const [viewportMode, setViewportMode] = useState<string>('full');
  const [customSize, setCustomSize] = useState<{ w: number; h: number }>(() =>
    target.kind === 'story'
      ? { w: Math.round(target.w), h: Math.round(target.h) }
      : { w: 1280, h: 800 },
  );
  const [viewportOpen, setViewportOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const frameComments = useMemo(
    () => comments.filter((thread) => thread.anchorShapeId === target.id),
    [comments, target.id],
  );
  const openFrameCommentCount = useMemo(
    () => frameComments.filter((thread) => !thread.resolved).length,
    [frameComments],
  );
  const [commentsOpen, setCommentsOpen] = useState(
    () => target.kind === 'spec' && openFrameCommentCount > 0,
  );
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [pendingQuote, setPendingQuote] = useState<string | null>(null);
  const [newCommentText, setNewCommentText] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const commentCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (target.kind === 'story') {
      iframeRef.current?.focus();
    } else {
      overlayRef.current?.focus();
    }
  }, [target.id, target.kind]);

  const handleSelectComment = useCallback((threadId: string | null) => {
    setActiveCommentId(threadId);
    if (threadId) {
      setCommentsOpen(true);
      window.requestAnimationFrame(() => {
        commentCardRefs.current.get(threadId)?.scrollIntoView?.({
          behavior: 'smooth',
          block: 'nearest',
        });
      });
    }
  }, []);

  const handleRequestCommentOnQuote = useCallback((quote: string) => {
    const trimmed = quote.replace(/\s+/g, ' ').trim();
    setPendingQuote(trimmed || null);
    setCommentsOpen(true);
    window.requestAnimationFrame(() => {
      composerRef.current?.focus();
    });
  }, []);

  const specCommentContextValue = useMemo<SpecCommentContextValue>(
    () => ({
      comments: frameComments,
      activeCommentId,
      onSelectComment: handleSelectComment,
      onRequestCommentOnQuote: handleRequestCommentOnQuote,
    }),
    [activeCommentId, frameComments, handleRequestCommentOnQuote, handleSelectComment],
  );

  const copyMarkdown = () => {
    if (target.kind !== 'spec') return;
    const text = `# ${target.title}\n\n${target.markdown}`;
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };

  const openStoryInIsolation = () => {
    if (target.kind !== 'story') return;
    window.open(target.iframeSrc, '_blank', 'noopener,noreferrer');
  };

  const submitNewComment = () => {
    const trimmed = newCommentText.trim();
    if (!trimmed || !onAddComment) return;
    onAddComment(target.id, formatCommentWithQuote(pendingQuote, trimmed));
    setNewCommentText('');
    setPendingQuote(null);
  };

  const submitReply = (threadId: string) => {
    const trimmed = (replyDrafts[threadId] ?? '').trim();
    if (!trimmed || !onReplyComment) return;
    onReplyComment(threadId, trimmed);
    setReplyDrafts((prev) => ({ ...prev, [threadId]: '' }));
  };

  const preset = viewportPresets.find((p) => p.id === viewportMode);
  const activeDims =
    viewportMode === 'custom' ? customSize : preset ? { w: preset.width, h: preset.height } : null;

  return (
    <div
      ref={overlayRef}
      tabIndex={-1}
      className="sc-expanded-overlay sc-interactive"
      role="dialog"
      aria-modal="true"
      aria-label={target.title}
      onPointerDown={stopCanvasEvent}
      onPointerMove={stopCanvasEvent}
      onPointerUp={stopCanvasEvent}
      onMouseDown={stopCanvasEvent}
      onMouseUp={stopCanvasEvent}
      onWheel={stopCanvasEvent}
      onContextMenu={stopCanvasEvent}
      onDragEnter={stopCanvasEvent}
      onDragOver={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onDragLeave={stopCanvasEvent}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onPaste={stopCanvasEvent}
      onCopy={stopCanvasEvent}
      onCut={stopCanvasEvent}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') event.stopPropagation();
      }}
      onKeyUp={(event) => event.stopPropagation()}
    >
      <header className="sc-expanded-header">
        <div className="sc-expanded-breadcrumb">
          <ScButton onClick={onClose} tooltip={t`Back to canvas`} shortcut="Esc">
            <ChevronLeftIcon size={13} />
            <span>{pageName}</span>
          </ScButton>
          <span className="sc-expanded-slash">/</span>
          <span className="sc-expanded-title">
            {target.kind === 'spec' && <DocumentIcon size={14} />}
            <span>{target.title}</span>
          </span>
          {target.kind === 'spec' && target.file && (
            <span className="sc-badge" title={t`Saved in repo as ${target.file}`}>
              {target.file}
            </span>
          )}
        </div>

        <div className="sc-expanded-actions">
          {collaborators.length > 0 && (
            <div style={{ display: 'inline-flex', alignItems: 'center', paddingLeft: 4 }}>
              {collaborators.slice(0, 5).map((person) => (
                <span
                  key={person.id}
                  className="sc-avatar"
                  style={{ background: person.color, marginLeft: -4 }}
                  title={person.name}
                >
                  {(person.name || '?').slice(0, 1).toUpperCase()}
                </span>
              ))}
            </div>
          )}

          {target.kind === 'story' && (
            <>
              <ScPopover
                open={viewportOpen}
                onOpenChange={(open) => {
                  setViewportOpen(open);
                  if (!open) setCustomOpen(false);
                }}
              >
                <ScPopoverTrigger asChild>
                  <ScButton
                    iconOnly
                    softActive
                    active={viewportOpen || viewportMode !== 'full'}
                    aria-label={t`Change viewport`}
                    tooltip={
                      activeDims
                        ? t`Change viewport (${activeDims.w}×${activeDims.h})`
                        : t`Change viewport (Full)`
                    }
                  >
                    <GrowIcon size={14} />
                  </ScButton>
                </ScPopoverTrigger>
                <ScPopoverContent align="end" style={{ padding: 4, minWidth: 210 }}>
                  <button
                    type="button"
                    className="sc-menu-item"
                    data-active={viewportMode === 'full' ? 'true' : undefined}
                    onClick={() => {
                      setViewportMode('full');
                      setCustomOpen(false);
                      setViewportOpen(false);
                    }}
                  >
                    <RefreshIcon size={13} />
                    <span>{t`Reset viewport`}</span>
                  </button>
                  {viewportPresets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="sc-menu-item"
                      data-active={viewportMode === p.id ? 'true' : undefined}
                      onClick={() => {
                        setViewportMode(p.id);
                        setCustomOpen(false);
                        setViewportOpen(false);
                      }}
                    >
                      <ViewportDeviceIcon type={p.type} />
                      <span>{p.label}</span>
                      <span className="sc-menu-shortcut">
                        {p.width}×{p.height}
                      </span>
                    </button>
                  ))}
                  <div className="sc-menu-sep" />
                  <button
                    type="button"
                    className="sc-menu-item"
                    data-active={viewportMode === 'custom' ? 'true' : undefined}
                    onClick={() => {
                      setViewportMode('custom');
                      setCustomOpen((prev) => !prev);
                    }}
                  >
                    <GrowIcon size={13} />
                    <span>{t`Custom`}</span>
                    <span className="sc-menu-shortcut">
                      {customSize.w}×{customSize.h}
                    </span>
                  </button>
                  {customOpen && (
                    <div className="sc-viewport-custom-fields">
                      <ScNumberField
                        prefix="W"
                        ariaLabel={t`Custom width`}
                        value={customSize.w}
                        min={240}
                        onCommit={(w) => {
                          setViewportMode('custom');
                          setCustomSize((prev) => ({ ...prev, w: Math.max(240, w) }));
                        }}
                      />
                      <ScNumberField
                        prefix="H"
                        ariaLabel={t`Custom height`}
                        value={customSize.h}
                        min={120}
                        onCommit={(h) => {
                          setViewportMode('custom');
                          setCustomSize((prev) => ({ ...prev, h: Math.max(120, h) }));
                        }}
                      />
                    </div>
                  )}
                </ScPopoverContent>
              </ScPopover>

              <a
                className="sc-btn sc-btn--icon"
                href={target.storyHref}
                target="_top"
                rel="noreferrer"
                title={t`Open in Storybook`}
                aria-label={t`Open in Storybook`}
              >
                <StorybookIcon size={14} />
              </a>

              <ScButton
                iconOnly
                aria-label={t`Open story in isolation mode`}
                tooltip={t`Open in isolation mode`}
                onClick={openStoryInIsolation}
              >
                <PopOutIcon size={14} />
              </ScButton>
            </>
          )}

          {target.kind === 'spec' && (
            <ScButton onClick={copyMarkdown} tooltip={t`Copy Markdown`}>
              {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
              <span>{copied ? t`Copied` : t`Copy MD`}</span>
            </ScButton>
          )}

          <ScButton
            softActive
            active={commentsOpen}
            aria-label={t`Toggle frame comments`}
            tooltip={t`Comments`}
            onClick={() => setCommentsOpen((prev) => !prev)}
          >
            <CommentIcon size={14} />
            {openFrameCommentCount > 0 && (
              <span className="sc-badge sc-badge--accent">{openFrameCommentCount}</span>
            )}
          </ScButton>
        </div>
      </header>

      <div className="sc-expanded-main">
        <div className="sc-expanded-body">
          {target.kind === 'spec' ? (
            <div className="sc-expanded-spec-page">
              {mode === 'edit' && onTitleChange ? (
                <input
                  className="sc-expanded-spec-title-input"
                  value={target.title}
                  aria-label={t`Spec title`}
                  placeholder={t`Untitled Spec`}
                  onChange={(event) => onTitleChange(event.target.value)}
                />
              ) : (
                <h1 className="sc-expanded-spec-title-static">{target.title}</h1>
              )}
              {mode === 'edit' && specEditorSlot ? (
                <SpecCommentContext.Provider value={specCommentContextValue}>
                  {specEditorSlot}
                </SpecCommentContext.Provider>
              ) : (
                <div
                  className="sc-markdown-body sc-markdown-body--expanded"
                  dangerouslySetInnerHTML={{ __html: markdownToHtml(target.markdown) }}
                />
              )}
            </div>
          ) : (
            <div className="sc-expanded-story-stage">
              <iframe
                ref={iframeRef}
                title={target.title}
                src={target.iframeSrc}
                className="sc-expanded-story-iframe"
                onLoad={() => {
                  iframeRef.current?.focus();
                  try {
                    iframeRef.current?.contentWindow?.focus();
                  } catch {
                    // Ignore cross-origin focus restrictions.
                  }
                }}
                style={
                  activeDims
                    ? {
                        width: activeDims.w,
                        height: activeDims.h,
                        maxWidth: '100%',
                        maxHeight: '100%',
                        borderRadius: 10,
                        boxShadow: 'var(--sc-shadow-popover)',
                      }
                    : { width: '100%', height: '100%' }
                }
              />
            </div>
          )}
        </div>

        {commentsOpen && (
          <aside className="sc-expanded-comments" aria-label={t`Frame comments`}>
            <div className="sc-panel-header">
              <div className="sc-panel-title-group">
                <CommentIcon size={14} />
                <span className="sc-panel-title">{t`Comments`}</span>
                {openFrameCommentCount > 0 && (
                  <span className="sc-badge sc-badge--accent">{openFrameCommentCount}</span>
                )}
              </div>
              <ScButton
                iconOnly
                size="sm"
                aria-label={t`Close frame comments`}
                tooltip={t`Close`}
                onClick={() => setCommentsOpen(false)}
              >
                <CloseIcon size={13} />
              </ScButton>
            </div>

            <div className="sc-panel-body sc-expanded-comments-body">
              {frameComments.length === 0 ? (
                <div className="sc-empty">
                  {target.kind === 'spec'
                    ? t`Select text in the document and click Comment, or add a comment below.`
                    : t`No comments on this story yet.`}
                </div>
              ) : (
                <div className="sc-expanded-comments-stack">
                  {frameComments.map((thread) => {
                    const firstMsg = thread.messages[0];
                    const parsedFirst = parseCommentQuote(firstMsg?.text ?? '');
                    const firstTime = formatRelativeTime(firstMsg?.createdAt);
                    const isActive = activeCommentId === thread.id;
                    return (
                      <div
                        key={thread.id}
                        ref={(el) => {
                          if (el) commentCardRefs.current.set(thread.id, el);
                          else commentCardRefs.current.delete(thread.id);
                        }}
                        className="sc-doc-comment-card"
                        data-active={isActive ? 'true' : undefined}
                        data-resolved={thread.resolved ? 'true' : undefined}
                        onClick={() => setActiveCommentId(thread.id)}
                      >
                        <div className="sc-doc-comment-head">
                          <span className="sc-doc-comment-author">
                            <CommentAvatar name={firstMsg?.author ?? t`Reviewer`} size={22} />
                            <span className="sc-doc-comment-name">
                              {firstMsg?.author ?? t`Reviewer`}
                            </span>
                            {firstMsg?.isAgent && (
                              <span className="sc-badge sc-badge--agent">{t`Agent`}</span>
                            )}
                            {firstTime && <span className="sc-comment-time">{firstTime}</span>}
                          </span>
                          {mode === 'edit' && (
                            <CommentThreadActions
                              resolved={thread.resolved}
                              onResolve={() => onResolveComment?.(thread.id)}
                              onReopen={() => onReopenComment?.(thread.id)}
                              onCopyLink={
                                onCopyCommentLink ? () => onCopyCommentLink(thread.id) : undefined
                              }
                              onDelete={
                                onDeleteComment ? () => onDeleteComment(thread.id) : undefined
                              }
                            />
                          )}
                        </div>

                        {parsedFirst.quote && <CommentQuoteChip quote={parsedFirst.quote} />}

                        <p className="sc-comment-body">{parsedFirst.body}</p>

                        {thread.messages.slice(1).map((msg) => {
                          const replyTime = formatRelativeTime(msg.createdAt);
                          return (
                            <div key={msg.id} className="sc-doc-comment-reply-msg">
                              <span className="sc-doc-comment-author">
                                <CommentAvatar name={msg.author || t`Reviewer`} size={20} />
                                <span className="sc-doc-comment-name">{msg.author}</span>
                                {msg.isAgent && (
                                  <span className="sc-badge sc-badge--agent">{t`Agent`}</span>
                                )}
                                {replyTime && <span className="sc-comment-time">{replyTime}</span>}
                              </span>
                              <p className="sc-comment-body">{msg.text}</p>
                            </div>
                          );
                        })}

                        {mode === 'edit' && onReplyComment && !thread.resolved && (
                          <CommentReplyInput
                            value={replyDrafts[thread.id] ?? ''}
                            onChange={(next) =>
                              setReplyDrafts((prev) => ({ ...prev, [thread.id]: next }))
                            }
                            onSubmit={() => submitReply(thread.id)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {mode === 'edit' && onAddComment && (
              <CommentComposer
                inputRef={composerRef}
                value={newCommentText}
                onChange={setNewCommentText}
                onSubmit={submitNewComment}
                quote={pendingQuote}
                onClearQuote={() => setPendingQuote(null)}
                placeholder={
                  pendingQuote
                    ? t`Comment on highlighted text…`
                    : target.kind === 'spec'
                      ? t`Add a comment on this spec…`
                      : t`Add a comment on this story…`
                }
              />
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
