import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  BoldIcon,
  ChecklistIcon,
  CommentIcon,
  ItalicIcon,
  ListOrderedIcon,
  ListUnorderedIcon,
  PhotoIcon,
} from '@storybook/icons';
import { Decoration, Extension, Node, mergeAttributes } from '@tiptap/core';
import { EditorContent, useEditor as useTipTapEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCaret from '@tiptap/extension-collaboration-caret';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as Y from 'yjs';
import { t } from 'ttag';
import { markdownToHtml, parseCommentQuote, tiptapJsonToMarkdown } from '../markdown.ts';
import { SpecCommentContext } from '../shell/ExpandedOverlay.tsx';
import type { ShellCollaborator } from '../shell/types.ts';
import {
  BlockquoteIcon,
  CodeBlockIcon,
  DividerIcon,
  InlineCodeIcon,
  StrikethroughIcon,
} from '../ui/icons.tsx';
import { IcButton } from '../ui/primitives.tsx';

const SpecImageNode = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: { default: null },
      alt: { default: '' },
    };
  },

  parseHTML() {
    return [{ tag: 'img[src]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['img', mergeAttributes(HTMLAttributes, { class: 'ic-spec-image' })];
  },
});

interface QuoteHighlightItem {
  id: string;
  quote: string;
  active: boolean;
}

function findQuoteRangeInDoc(
  doc: Parameters<
    NonNullable<ReturnType<typeof Extension.create>['config']['addDecorations']>
  > extends never
    ? never
    : {
        descendants: (
          cb: (node: { isText?: boolean; text?: string }, pos: number) => boolean | void,
        ) => void;
      },
  quote: string,
): { from: number; to: number } | null {
  const needle = quote.trim();
  if (!needle) return null;
  let fullText = '';
  const posMap: number[] = [];
  doc.descendants((node, pos) => {
    if (node.isText && node.text) {
      for (let i = 0; i < node.text.length; i += 1) {
        fullText += node.text[i];
        posMap.push(pos + i);
      }
    } else if (fullText.length > 0 && !fullText.endsWith('\n')) {
      fullText += '\n';
      posMap.push(pos);
    }
    return true;
  });
  let idx = fullText.indexOf(needle);
  if (idx < 0) {
    idx = fullText.toLowerCase().indexOf(needle.toLowerCase());
  }
  if (idx < 0 || idx + needle.length - 1 >= posMap.length) return null;
  const from = posMap[idx];
  const to = posMap[idx + needle.length - 1] + 1;
  return to > from ? { from, to } : null;
}

function readImageFileAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

const MSG_SYNC = 0;
const MSG_AWARENESS = 1;

class LocalYjsProvider {
  readonly doc: Y.Doc;
  readonly awareness: awarenessProtocol.Awareness;
  private socket: WebSocket | null = null;
  private destroyed = false;
  private reconnectTimer: number | undefined;
  private synced = false;
  private syncListeners = new Set<() => void>();
  private readonly url: string;

  constructor(url: string, doc: Y.Doc) {
    this.url = url;
    this.doc = doc;
    this.awareness = new awarenessProtocol.Awareness(doc);
    this.doc.on('update', this.onDocUpdate);
    this.awareness.on('update', this.onAwarenessUpdate);
    this.connect();
  }

  onSynced(cb: () => void) {
    if (this.synced) {
      cb();
      return () => {};
    }
    this.syncListeners.add(cb);
    return () => {
      this.syncListeners.delete(cb);
    };
  }

  private send(payload: Uint8Array) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(new Uint8Array(payload));
    }
  }

  private onDocUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === this) return;
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MSG_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    this.send(encoding.toUint8Array(encoder));
  };

  private onAwarenessUpdate = (
    { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ) => {
    if (origin === this) return;
    const changed = [...added, ...updated, ...removed];
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MSG_AWARENESS);
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed),
    );
    this.send(encoding.toUint8Array(encoder));
  };

  private connect() {
    if (this.destroyed) return;
    const ws = new WebSocket(this.url);
    ws.binaryType = 'arraybuffer';
    this.socket = ws;

    ws.addEventListener('open', () => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MSG_SYNC);
      syncProtocol.writeSyncStep1(encoder, this.doc);
      this.send(encoding.toUint8Array(encoder));

      const awarenessEncoder = encoding.createEncoder();
      encoding.writeVarUint(awarenessEncoder, MSG_AWARENESS);
      encoding.writeVarUint8Array(
        awarenessEncoder,
        awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID]),
      );
      this.send(encoding.toUint8Array(awarenessEncoder));
    });

    ws.addEventListener('message', (event) => {
      if (!(event.data instanceof ArrayBuffer)) return;
      try {
        const decoder = decoding.createDecoder(new Uint8Array(event.data));
        const messageType = decoding.readVarUint(decoder);
        if (messageType === MSG_SYNC) {
          const encoder = encoding.createEncoder();
          encoding.writeVarUint(encoder, MSG_SYNC);
          const syncType = syncProtocol.readSyncMessage(decoder, encoder, this.doc, this);
          if (encoding.length(encoder) > 1) {
            this.send(encoding.toUint8Array(encoder));
          }
          if (syncType === syncProtocol.messageYjsSyncStep2 && !this.synced) {
            this.synced = true;
            for (const cb of this.syncListeners) cb();
            this.syncListeners.clear();
          }
        } else if (messageType === MSG_AWARENESS) {
          awarenessProtocol.applyAwarenessUpdate(
            this.awareness,
            decoding.readVarUint8Array(decoder),
            this,
          );
        }
      } catch {
        // Ignore malformed packets.
      }
    });

    ws.addEventListener('close', () => {
      if (this.destroyed) return;
      this.reconnectTimer = window.setTimeout(() => this.connect(), 1500);
    });
  }

  destroy() {
    this.destroyed = true;
    if (this.reconnectTimer !== undefined) window.clearTimeout(this.reconnectTimer);
    this.doc.off('update', this.onDocUpdate);
    this.awareness.off('update', this.onAwarenessUpdate);
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], null);
    this.awareness.destroy();
    this.socket?.close();
    this.socket = null;
  }
}

export interface SpecDocumentEditorProps {
  docId: string;
  file: string;
  initialMarkdown: string;
  user: { name: string; color: string };
  onMarkdownChange: (markdown: string) => void;
  onCollaboratorsChange?: (collaborators: ShellCollaborator[]) => void;
}

export function SpecDocumentEditor(props: SpecDocumentEditorProps) {
  const [session, setSession] = useState<{ ydoc: Y.Doc; provider: LocalYjsProvider } | null>(null);

  useEffect(() => {
    const doc = new Y.Doc();
    const wsUrl = new URL('/__canvas/doc-sync', window.location.origin);
    wsUrl.protocol = wsUrl.protocol === 'https:' ? 'wss:' : 'ws:';
    wsUrl.searchParams.set('docId', props.docId);
    const prov = new LocalYjsProvider(wsUrl.href, doc);
    setSession({ ydoc: doc, provider: prov });

    return () => {
      setSession(null);
      prov.destroy();
      doc.destroy();
    };
  }, [props.docId]);

  if (!session) {
    return <div className="ic-spec-card-placeholder">{t`Connecting to collaborative editor…`}</div>;
  }

  return <SpecDocumentEditorInner {...props} ydoc={session.ydoc} provider={session.provider} />;
}

function SpecDocumentEditorInner({
  file,
  initialMarkdown,
  user,
  onMarkdownChange,
  onCollaboratorsChange,
  ydoc,
  provider,
}: SpecDocumentEditorProps & { ydoc: Y.Doc; provider: LocalYjsProvider }) {
  const commentCtx = useContext(SpecCommentContext);
  const [slashOpen, setSlashOpen] = useState(false);
  const [, setToolbarTick] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const saveTimerRef = useRef<number | undefined>(undefined);
  const pendingMarkdownRef = useRef<string | null>(null);
  const onMarkdownChangeRef = useRef(onMarkdownChange);
  onMarkdownChangeRef.current = onMarkdownChange;
  const initialMarkdownRef = useRef(initialMarkdown);
  initialMarkdownRef.current = initialMarkdown;
  const fileRef = useRef(file);
  fileRef.current = file;
  const seededRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editorWrapRef = useRef<HTMLDivElement | null>(null);

  const persistMarkdown = (md: string) => {
    onMarkdownChangeRef.current(md);
    const currentFile = fileRef.current;
    if (currentFile) {
      void fetch(`/__canvas/specs/${encodeURIComponent(currentFile)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markdown: md }),
      }).catch(() => undefined);
    }
  };

  const highlightItems = useMemo<QuoteHighlightItem[]>(() => {
    if (!commentCtx) return [];
    const items: QuoteHighlightItem[] = [];
    for (const thread of commentCtx.comments) {
      if (thread.resolved) continue;
      const parsed = parseCommentQuote(thread.messages[0]?.text ?? '');
      if (!parsed.quote) continue;
      items.push({
        id: thread.id,
        quote: parsed.quote,
        active: commentCtx.activeCommentId === thread.id,
      });
    }
    return items;
  }, [commentCtx]);

  const highlightItemsRef = useRef<QuoteHighlightItem[]>(highlightItems);
  highlightItemsRef.current = highlightItems;

  const commentHighlightExtension = useMemo(
    () =>
      Extension.create({
        name: 'commentHighlights',
        addDecorations() {
          return {
            update: 'document',
            shouldUpdate: ({ tr }) => Boolean(tr.getMeta('commentHighlights')),
            create: ({ state }) => {
              const items = highlightItemsRef.current;
              if (!items.length) return [];
              const decorations: Decoration[] = [];
              for (const item of items) {
                const range = findQuoteRangeInDoc(state.doc, item.quote);
                if (!range) continue;
                decorations.push(
                  Decoration.Inline(range.from, range.to, {
                    class: item.active
                      ? 'ic-spec-comment-highlight ic-spec-comment-highlight--active'
                      : 'ic-spec-comment-highlight',
                    'data-comment-thread-id': item.id,
                  }),
                );
              }
              return decorations;
            },
          };
        },
      }),
    [],
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== undefined) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = undefined;
      }
      const pending = pendingMarkdownRef.current;
      pendingMarkdownRef.current = null;
      if (pending !== null) {
        persistMarkdown(pending);
      }
    };
  }, []);

  useEffect(() => {
    provider.awareness.setLocalStateField('user', {
      name: user.name || 'Reviewer',
      color: user.color || '#006DEB',
    });
  }, [provider, user.color, user.name]);

  useEffect(() => {
    if (!onCollaboratorsChange) return;
    const syncPeers = () => {
      const peers: ShellCollaborator[] = [];
      for (const [clientId, state] of provider.awareness.getStates().entries()) {
        const u = (state as { user?: { name?: string; color?: string } })?.user;
        if (!u?.name) continue;
        peers.push({
          id: String(clientId),
          name: u.name,
          color: u.color || '#006DEB',
        });
      }
      onCollaboratorsChange(peers);
    };
    provider.awareness.on('change', syncPeers);
    syncPeers();
    return () => {
      provider.awareness.off('change', syncPeers);
    };
  }, [onCollaboratorsChange, provider]);

  const editor = useTipTapEditor(
    {
      extensions: [
        StarterKit.configure({
          undoRedo: false,
        }),
        SpecImageNode,
        TaskList,
        TaskItem.configure({ nested: true }),
        Placeholder.configure({
          placeholder: t`Write specs, requirements, or type / for blocks…`,
        }),
        commentHighlightExtension,
        Collaboration.configure({
          document: ydoc,
          field: 'default',
        }),
        CollaborationCaret.configure({
          provider,
          user: {
            name: user.name || 'Reviewer',
            color: user.color || '#006DEB',
          },
        }),
      ],
      editorProps: {
        attributes: {
          class: 'ic-spec-prosemirror',
        },
        handleKeyDown: (_view, event) => {
          if (event.key === '/' && !event.metaKey && !event.ctrlKey) {
            setSlashOpen(true);
          } else if (event.key === 'Escape') {
            setSlashOpen(false);
          }
          return false;
        },
        handleDrop: (view, event) => {
          const files = Array.from(event.dataTransfer?.files ?? []).filter((f) =>
            f.type.startsWith('image/'),
          );
          if (files.length === 0) return false;
          event.preventDefault();
          event.stopPropagation();
          setDragOver(false);
          const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
          for (const imageFile of files) {
            void readImageFileAsDataUrl(imageFile).then((dataUrl) => {
              if (!dataUrl || view.isDestroyed) return;
              const imageType = view.state.schema.nodes.image;
              if (!imageType) return;
              const node = imageType.create({
                src: dataUrl,
                alt: imageFile.name.replace(/\.[^.]+$/, ''),
              });
              const pos = coords?.pos ?? view.state.selection.to;
              view.dispatch(view.state.tr.insert(pos, node));
            });
          }
          return true;
        },
        handlePaste: (view, event) => {
          const items = Array.from(event.clipboardData?.items ?? []).filter((item) =>
            item.type.startsWith('image/'),
          );
          if (items.length === 0) return false;
          event.preventDefault();
          event.stopPropagation();
          for (const item of items) {
            const imageFile = item.getAsFile();
            if (!imageFile) continue;
            void readImageFileAsDataUrl(imageFile).then((dataUrl) => {
              if (!dataUrl || view.isDestroyed) return;
              const imageType = view.state.schema.nodes.image;
              if (!imageType) return;
              const node = imageType.create({
                src: dataUrl,
                alt: imageFile.name || 'Pasted image',
              });
              view.dispatch(view.state.tr.replaceSelectionWith(node));
            });
          }
          return true;
        },
        handleClick: (_view, _pos, event) => {
          const target = event.target as HTMLElement | null;
          const highlightEl = target?.closest?.('[data-comment-thread-id]') as HTMLElement | null;
          const threadId = highlightEl?.getAttribute('data-comment-thread-id');
          if (threadId && commentCtx) {
            commentCtx.onSelectComment(threadId);
            return true;
          }
          return false;
        },
      },
      onSelectionUpdate: () => {
        setToolbarTick((t) => t + 1);
      },
      onTransaction: () => {
        setToolbarTick((t) => t + 1);
      },
      onUpdate: ({ editor: instance }) => {
        const md = tiptapJsonToMarkdown(instance.getJSON());
        pendingMarkdownRef.current = md;
        if (saveTimerRef.current !== undefined) window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = window.setTimeout(() => {
          saveTimerRef.current = undefined;
          const next = pendingMarkdownRef.current;
          pendingMarkdownRef.current = null;
          if (next !== null) persistMarkdown(next);
        }, 350);
      },
    },
    [ydoc, provider, commentHighlightExtension],
  );

  // Re-compute inline yellow comment highlights whenever comments or active thread change.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.view.dispatch(editor.state.tr.setMeta('commentHighlights', true));
  }, [editor, highlightItems]);

  // Scroll the matching highlighted text into view when a comment card is selected on the right.
  useEffect(() => {
    const activeId = commentCtx?.activeCommentId;
    if (!activeId || !editorWrapRef.current) return;
    const match = editorWrapRef.current.querySelector<HTMLElement>(
      `[data-comment-thread-id="${CSS.escape(activeId)}"]`,
    );
    match?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  }, [commentCtx?.activeCommentId]);

  // Auto-focus the collaborative Markdown editor when expanded so typing/Backspace
  // goes straight into the document rather than the canvas behind it.
  useEffect(() => {
    if (!editor) return;
    const raf = window.requestAnimationFrame(() => {
      if (!editor.isDestroyed) {
        editor.commands.focus('end');
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [editor]);

  // Seed empty Y.Doc once synced from repo .md file (if present) or initialMarkdown.
  useEffect(() => {
    if (!editor || seededRef.current) return;
    let active = true;
    let started = false;
    const seedOnce = () => {
      if (!active || started || seededRef.current) return;
      started = true;
      const fragment = ydoc.getXmlFragment('default');
      if (fragment.length > 0) {
        seededRef.current = true;
        return;
      }

      const applySeed = (markdown: string) => {
        if (!active || editor.isDestroyed || fragment.length > 0) return;
        seededRef.current = true;
        const html = markdownToHtml(markdown);
        if (html) {
          editor.commands.setContent(html, { emitUpdate: false });
        }
      };

      if (file) {
        void fetch(`/__canvas/specs/${encodeURIComponent(file)}`)
          .then((res) => (res.ok ? (res.json() as Promise<{ markdown?: string }>) : null))
          .then((data) => {
            if (typeof data?.markdown === 'string') {
              applySeed(data.markdown);
              if (active && data.markdown !== initialMarkdownRef.current) {
                onMarkdownChangeRef.current(data.markdown);
              }
            } else if (initialMarkdownRef.current) {
              applySeed(initialMarkdownRef.current);
            }
          })
          .catch(() => {
            if (initialMarkdownRef.current) applySeed(initialMarkdownRef.current);
          });
      } else if (initialMarkdownRef.current) {
        applySeed(initialMarkdownRef.current);
      }
    };
    const unsubscribe = provider.onSynced(seedOnce);
    const fallbackTimer = window.setTimeout(seedOnce, 600);
    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, [editor, file, provider, ydoc]);

  if (!editor) return null;

  const { from: selFrom, to: selTo } = editor.state.selection;
  const selectedText =
    selTo > selFrom ? editor.state.doc.textBetween(selFrom, selTo, ' ').trim() : '';

  const insertImageFiles = (files: File[]) => {
    for (const imageFile of files) {
      if (!imageFile.type.startsWith('image/')) continue;
      void readImageFileAsDataUrl(imageFile).then((dataUrl) => {
        if (!dataUrl || editor.isDestroyed) return;
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'image',
            attrs: { src: dataUrl, alt: imageFile.name.replace(/\.[^.]+$/, '') },
          })
          .run();
      });
    }
  };

  const runSlash = (action: () => void) => {
    const { from } = editor.state.selection;
    if (from > 1) {
      const charBefore = editor.state.doc.textBetween(from - 1, from);
      if (charBefore === '/') {
        editor
          .chain()
          .focus()
          .deleteRange({ from: from - 1, to: from })
          .run();
      }
    }
    action();
    setSlashOpen(false);
  };

  return (
    <div
      ref={editorWrapRef}
      className="ic-spec-editor-wrap"
      data-drag-over={dragOver ? 'true' : undefined}
      onDragEnter={(event) => {
        if (event.dataTransfer?.types?.includes('Files')) setDragOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as globalThis.Node | null)) {
          setDragOver(false);
        }
      }}
      onDrop={() => setDragOver(false)}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        style={{ display: 'none' }}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) insertImageFiles(files);
          event.target.value = '';
        }}
      />

      <div className="ic-spec-format-bar" role="toolbar" aria-label={t`Formatting`}>
        <IcButton
          size="sm"
          softActive
          active={editor.isActive('heading', { level: 1 })}
          tooltip={t`Heading 1`}
          aria-label={t`Heading 1`}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <span className="ic-fmt-heading">H1</span>
        </IcButton>
        <IcButton
          size="sm"
          softActive
          active={editor.isActive('heading', { level: 2 })}
          tooltip={t`Heading 2`}
          aria-label={t`Heading 2`}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <span className="ic-fmt-heading">H2</span>
        </IcButton>
        <IcButton
          size="sm"
          softActive
          active={editor.isActive('heading', { level: 3 })}
          tooltip={t`Heading 3`}
          aria-label={t`Heading 3`}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <span className="ic-fmt-heading">H3</span>
        </IcButton>

        <div className="ic-sep-v" />

        <IcButton
          iconOnly
          size="sm"
          softActive
          active={editor.isActive('bold')}
          tooltip={t`Bold`}
          shortcut="⌘B"
          aria-label={t`Bold`}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <BoldIcon size={13} />
        </IcButton>
        <IcButton
          iconOnly
          size="sm"
          softActive
          active={editor.isActive('italic')}
          tooltip={t`Italic`}
          shortcut="⌘I"
          aria-label={t`Italic`}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <ItalicIcon size={13} />
        </IcButton>
        <IcButton
          iconOnly
          size="sm"
          softActive
          active={editor.isActive('strike')}
          tooltip={t`Strikethrough`}
          aria-label={t`Strikethrough`}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <StrikethroughIcon size={14} />
        </IcButton>
        <IcButton
          iconOnly
          size="sm"
          softActive
          active={editor.isActive('code')}
          tooltip={t`Inline code`}
          shortcut="⌘E"
          aria-label={t`Inline code`}
          onClick={() => editor.chain().focus().toggleCode().run()}
        >
          <InlineCodeIcon size={14} />
        </IcButton>

        <div className="ic-sep-v" />

        <IcButton
          iconOnly
          size="sm"
          softActive
          active={editor.isActive('bulletList')}
          tooltip={t`Bullet list`}
          aria-label={t`Bullet list`}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <ListUnorderedIcon size={13} />
        </IcButton>
        <IcButton
          iconOnly
          size="sm"
          softActive
          active={editor.isActive('orderedList')}
          tooltip={t`Numbered list`}
          aria-label={t`Numbered list`}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrderedIcon size={13} />
        </IcButton>
        <IcButton
          iconOnly
          size="sm"
          softActive
          active={editor.isActive('taskList')}
          tooltip={t`Checklist`}
          aria-label={t`Checklist`}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        >
          <ChecklistIcon size={13} />
        </IcButton>
        <IcButton
          iconOnly
          size="sm"
          softActive
          active={editor.isActive('blockquote')}
          tooltip={t`Blockquote`}
          aria-label={t`Blockquote`}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <BlockquoteIcon size={14} />
        </IcButton>
        <IcButton
          iconOnly
          size="sm"
          softActive
          active={editor.isActive('codeBlock')}
          tooltip={t`Code block`}
          aria-label={t`Code block`}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        >
          <CodeBlockIcon size={14} />
        </IcButton>
        <IcButton
          iconOnly
          size="sm"
          tooltip={t`Divider`}
          aria-label={t`Divider`}
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        >
          <DividerIcon size={14} />
        </IcButton>

        <div className="ic-sep-v" />

        <IcButton
          iconOnly
          size="sm"
          tooltip={t`Insert image (or drag & paste)`}
          aria-label={t`Insert image`}
          onClick={() => fileInputRef.current?.click()}
        >
          <PhotoIcon size={13} />
        </IcButton>

        {commentCtx && (
          <>
            <div className="ic-sep-v" />
            <IcButton
              size="sm"
              softActive
              active={Boolean(selectedText)}
              tooltip={
                selectedText
                  ? t`Comment on selected text`
                  : t`Select text to link a comment, or click to add a comment`
              }
              aria-label={t`Comment on selection`}
              onClick={() => commentCtx.onRequestCommentOnQuote(selectedText)}
            >
              <CommentIcon size={13} />
              <span>{t`Comment`}</span>
            </IcButton>
          </>
        )}
      </div>

      {slashOpen && (
        <div className="ic-spec-slash-bar" role="menu" aria-label={t`Insert block`}>
          <span className="ic-panel-subtitle">{t`Insert:`}</span>
          <IcButton
            size="sm"
            variant="subtle"
            onClick={() => runSlash(() => editor.chain().focus().toggleHeading({ level: 1 }).run())}
          >
            {t`Heading 1`}
          </IcButton>
          <IcButton
            size="sm"
            variant="subtle"
            onClick={() => runSlash(() => editor.chain().focus().toggleHeading({ level: 2 }).run())}
          >
            {t`Heading 2`}
          </IcButton>
          <IcButton
            size="sm"
            variant="subtle"
            onClick={() => runSlash(() => editor.chain().focus().toggleTaskList().run())}
          >
            {t`Checklist`}
          </IcButton>
          <IcButton
            size="sm"
            variant="subtle"
            onClick={() => runSlash(() => editor.chain().focus().toggleBulletList().run())}
          >
            {t`Bullet list`}
          </IcButton>
          <IcButton
            size="sm"
            variant="subtle"
            onClick={() => runSlash(() => editor.chain().focus().toggleCodeBlock().run())}
          >
            {t`Code block`}
          </IcButton>
          <IcButton
            size="sm"
            variant="subtle"
            onClick={() => runSlash(() => editor.chain().focus().setHorizontalRule().run())}
          >
            {t`Divider`}
          </IcButton>
          <IcButton
            size="sm"
            variant="subtle"
            onClick={() => runSlash(() => fileInputRef.current?.click())}
          >
            {t`Image`}
          </IcButton>
          <IcButton size="sm" onClick={() => setSlashOpen(false)}>
            {t`Dismiss`}
          </IcButton>
        </div>
      )}

      <EditorContent editor={editor} />
    </div>
  );
}
