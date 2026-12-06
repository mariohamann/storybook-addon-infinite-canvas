import { useEffect, useRef, useState } from 'react';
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
import { markdownToHtml, tiptapJsonToMarkdown } from '../markdown.ts';
import type { ShellCollaborator } from '../shell/types.ts';
import { ScButton } from '../ui/primitives.tsx';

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
          if (
            (syncType === syncProtocol.messageYjsSyncStep2 ||
              syncType === syncProtocol.messageYjsSyncStep1) &&
            !this.synced
          ) {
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
    return <div className="sc-spec-card-placeholder">Connecting to collaborative editor…</div>;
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
  const [slashOpen, setSlashOpen] = useState(false);
  const saveTimerRef = useRef<number | undefined>(undefined);
  const seededRef = useRef(false);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== undefined) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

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
        TaskList,
        TaskItem.configure({ nested: true }),
        Placeholder.configure({
          placeholder: 'Write specs, requirements, or type / for blocks…',
        }),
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
          class: 'sc-spec-prosemirror',
        },
        handleKeyDown: (_view, event) => {
          if (event.key === '/' && !event.metaKey && !event.ctrlKey) {
            setSlashOpen(true);
          } else if (event.key === 'Escape') {
            setSlashOpen(false);
          }
          return false;
        },
      },
      onUpdate: ({ editor: instance }) => {
        const md = tiptapJsonToMarkdown(instance.getJSON());
        if (saveTimerRef.current !== undefined) window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = window.setTimeout(() => {
          onMarkdownChange(md);
          if (file) {
            void fetch(`/__canvas/specs/${encodeURIComponent(file)}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ markdown: md }),
            }).catch(() => undefined);
          }
        }, 350);
      },
    },
    [ydoc, provider],
  );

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
    const seedOnce = () => {
      if (!active || seededRef.current) return;
      seededRef.current = true;
      const fragment = ydoc.getXmlFragment('default');
      if (fragment.length > 0) return;

      const applySeed = (markdown: string) => {
        if (!active || fragment.length > 0) return;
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
              if (data.markdown !== initialMarkdown) {
                onMarkdownChange(data.markdown);
              }
            } else if (initialMarkdown) {
              applySeed(initialMarkdown);
            }
          })
          .catch(() => {
            if (initialMarkdown) applySeed(initialMarkdown);
          });
      } else if (initialMarkdown) {
        applySeed(initialMarkdown);
      }
    };
    const unsubscribe = provider.onSynced(seedOnce);
    const fallbackTimer = window.setTimeout(seedOnce, 600);
    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, [editor, file, initialMarkdown, onMarkdownChange, provider, ydoc]);

  if (!editor) return null;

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
    <div className="sc-spec-editor-wrap">
      <div className="sc-spec-format-bar" role="toolbar" aria-label="Formatting">
        <ScButton
          size="sm"
          softActive
          active={editor.isActive('heading', { level: 1 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          H1
        </ScButton>
        <ScButton
          size="sm"
          softActive
          active={editor.isActive('heading', { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          H2
        </ScButton>
        <ScButton
          size="sm"
          softActive
          active={editor.isActive('heading', { level: 3 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          H3
        </ScButton>
        <div className="sc-sep-v" />
        <ScButton
          size="sm"
          softActive
          active={editor.isActive('bold')}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <strong>B</strong>
        </ScButton>
        <ScButton
          size="sm"
          softActive
          active={editor.isActive('italic')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <em>I</em>
        </ScButton>
        <ScButton
          size="sm"
          softActive
          active={editor.isActive('strike')}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <s>S</s>
        </ScButton>
        <ScButton
          size="sm"
          softActive
          active={editor.isActive('code')}
          onClick={() => editor.chain().focus().toggleCode().run()}
        >
          {'</>'}
        </ScButton>
        <div className="sc-sep-v" />
        <ScButton
          size="sm"
          softActive
          active={editor.isActive('bulletList')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          List
        </ScButton>
        <ScButton
          size="sm"
          softActive
          active={editor.isActive('orderedList')}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          1.
        </ScButton>
        <ScButton
          size="sm"
          softActive
          active={editor.isActive('taskList')}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        >
          Tasks
        </ScButton>
        <ScButton
          size="sm"
          softActive
          active={editor.isActive('blockquote')}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          Quote
        </ScButton>
        <ScButton
          size="sm"
          softActive
          active={editor.isActive('codeBlock')}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        >
          Code
        </ScButton>
      </div>

      {slashOpen && (
        <div className="sc-spec-slash-bar" role="menu" aria-label="Insert block">
          <span className="sc-panel-subtitle">Insert:</span>
          <ScButton
            size="sm"
            variant="subtle"
            onClick={() => runSlash(() => editor.chain().focus().toggleHeading({ level: 1 }).run())}
          >
            Heading 1
          </ScButton>
          <ScButton
            size="sm"
            variant="subtle"
            onClick={() => runSlash(() => editor.chain().focus().toggleHeading({ level: 2 }).run())}
          >
            Heading 2
          </ScButton>
          <ScButton
            size="sm"
            variant="subtle"
            onClick={() => runSlash(() => editor.chain().focus().toggleTaskList().run())}
          >
            Checklist
          </ScButton>
          <ScButton
            size="sm"
            variant="subtle"
            onClick={() => runSlash(() => editor.chain().focus().toggleBulletList().run())}
          >
            Bullet list
          </ScButton>
          <ScButton
            size="sm"
            variant="subtle"
            onClick={() => runSlash(() => editor.chain().focus().toggleCodeBlock().run())}
          >
            Code block
          </ScButton>
          <ScButton
            size="sm"
            variant="subtle"
            onClick={() => runSlash(() => editor.chain().focus().setHorizontalRule().run())}
          >
            Divider
          </ScButton>
          <ScButton size="sm" onClick={() => setSlashOpen(false)}>
            Dismiss
          </ScButton>
        </div>
      )}

      <EditorContent editor={editor} />
    </div>
  );
}
