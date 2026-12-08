import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  CommentAvatar,
  CommentComposer,
  CommentQuoteChip,
  CommentReplyInput,
  CommentThreadActions,
} from '../src/shell/CommentParts.tsx';
import { RightDrawer } from '../src/shell/RightDrawer.tsx';
import type { CanvasShellModel, ShellCommentThread } from '../src/shell/types.ts';

const INITIAL_THREADS: ShellCommentThread[] = [
  {
    id: 'demo-thread-1',
    resolved: false,
    anchorShapeId: 'shape:buttons',
    anchorLabel: 'Primitives — Buttons',
    messages: [
      {
        id: 'm1',
        author: 'Maria',
        text: '> "Confirm delete"\n\nLet’s make sure destructive actions always open a confirmation dialog first.',
        createdAt: Date.now() - 18 * 60 * 1000,
      },
      {
        id: 'm2',
        author: 'Agent',
        isAgent: true,
        text: 'Confirmed — CommentThreadActions now gates permanent deletion behind IcDialog.',
        createdAt: Date.now() - 4 * 60 * 1000,
      },
    ],
  },
  {
    id: 'demo-thread-2',
    resolved: false,
    anchorShapeId: 'shape:spec-arch',
    anchorLabel: 'Canvas Architecture',
    messages: [
      {
        id: 'm3',
        author: 'Alex',
        text: 'Bounded LRU iframe pool keeps 100-frame boards snappy when panning.',
        createdAt: Date.now() - 2 * 60 * 60 * 1000,
      },
    ],
  },
  {
    id: 'demo-thread-3',
    resolved: true,
    anchorShapeId: 'shape:controls',
    anchorLabel: 'Primitives — Controls',
    messages: [
      {
        id: 'm4',
        author: 'Sam',
        text: 'Matched Storybook 11 hover and selected token contrast in dark mode.',
        createdAt: Date.now() - 2 * 24 * 60 * 60 * 1000,
      },
    ],
  },
];

function CommentCardDemo() {
  const [resolved, setResolved] = useState(false);
  const [reply, setReply] = useState('');
  const [replies, setReplies] = useState([
    {
      id: 'r1',
      author: 'Agent',
      isAgent: true,
      text: 'Verified contrast ratio (7.4:1) in both light and dark Storybook themes.',
    },
  ]);
  const [draft, setDraft] = useState('');
  const [quote, setQuote] = useState<string | null>('destructive actions always open a dialog');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: 310 }}>
      <div className="ic-doc-comment-card" data-resolved={resolved ? 'true' : undefined}>
        <div className="ic-doc-comment-head">
          <span className="ic-doc-comment-author">
            <CommentAvatar name="Maria" size={22} />
            <span className="ic-doc-comment-name">Maria</span>
            <span className="ic-comment-time">18m ago</span>
          </span>
          <CommentThreadActions
            resolved={resolved}
            onResolve={() => setResolved(true)}
            onReopen={() => setResolved(false)}
            onCopyLink={() => undefined}
            onDelete={() => setReplies([])}
          />
        </div>
        <CommentQuoteChip quote="patterns justify investigating coordination at checkout" />
        <p className="ic-comment-body">
          Should we keep the confirmation dialog inline or portal it above the canvas?
        </p>
        {replies.map((item) => (
          <div key={item.id} className="ic-doc-comment-reply-msg">
            <span className="ic-doc-comment-author">
              <CommentAvatar name={item.author} size={20} />
              <span className="ic-doc-comment-name">{item.author}</span>
              {item.isAgent && <span className="ic-badge ic-badge--agent">Agent</span>}
            </span>
            <p className="ic-comment-body">{item.text}</p>
          </div>
        ))}
        {!resolved && (
          <CommentReplyInput
            value={reply}
            onChange={setReply}
            onSubmit={() => {
              if (!reply.trim()) return;
              setReplies((prev) => [
                ...prev,
                { id: `r-${Date.now()}`, author: 'You', isAgent: false, text: reply.trim() },
              ]);
              setReply('');
            }}
          />
        )}
      </div>

      <div
        style={{
          borderRadius: 12,
          border: '1px solid var(--ic-border)',
          overflow: 'hidden',
        }}
      >
        <CommentComposer
          value={draft}
          onChange={setDraft}
          quote={quote}
          onClearQuote={() => setQuote(null)}
          placeholder="Comment on highlighted text…"
          onSubmit={() => setDraft('')}
        />
      </div>
    </div>
  );
}

function CommentsDrawerDemo() {
  const [threads, setThreads] = useState<ShellCommentThread[]>(INITIAL_THREADS);
  const [activeId, setActiveId] = useState<string | null>('demo-thread-1');
  const [hidden, setHidden] = useState(false);

  const model: CanvasShellModel = {
    mode: 'edit',
    pages: [{ id: 'page:1', name: 'Design System', frameCount: 4, commentCount: 2 }],
    activePageId: 'page:1',
    onSelectPage: () => undefined,
    outline: [],
    showAnnotationsInOutline: false,
    onToggleAnnotationsInOutline: () => undefined,
    onFocusOutlineItem: () => undefined,
    stories: [],
    selectedStory: null,
    zoomPercent: 100,
    onZoomIn: () => undefined,
    onZoomOut: () => undefined,
    onZoom100: () => undefined,
    onZoomFit: () => undefined,
    comments: threads,
    activeCommentId: activeId,
    commentsHidden: hidden,
    onToggleCommentsHidden: () => setHidden((prev) => !prev),
    onSelectComment: (id) => setActiveId(id),
    onResolveComment: (id) =>
      setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, resolved: true } : t))),
    onReopenComment: (id) =>
      setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, resolved: false } : t))),
    onCopyCommentLink: () => undefined,
    onDeleteComment: (id) => setThreads((prev) => prev.filter((t) => t.id !== id)),
    status: { state: 'connected', message: 'Connected' },
  };

  return (
    <div style={{ position: 'relative', width: 320, height: 460 }}>
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          borderRadius: 12,
          overflow: 'hidden',
          border: '1px solid var(--ic-border)',
        }}
      >
        <style>{`
          .ic-demo-drawer-host .ic-drawer-right {
            position: relative !important;
            top: 0 !important;
            right: 0 !important;
            bottom: 0 !important;
            width: 100% !important;
            height: 100% !important;
            border-radius: 0 !important;
            box-shadow: none !important;
          }
        `}</style>
        <div className="ic-demo-drawer-host" style={{ width: '100%', height: '100%' }}>
          <RightDrawer model={model} onClose={() => undefined} />
        </div>
      </div>
    </div>
  );
}

const meta: Meta = {
  title: 'Components/Comments',
  parameters: { layout: 'centered' },
};

export default meta;

export const CommentCard: StoryObj = {
  render: () => <CommentCardDemo />,
};

export const CommentsDrawer: StoryObj = {
  render: () => <CommentsDrawerDemo />,
};
