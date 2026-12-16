import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as encoding from 'lib0/encoding';
import * as syncProtocol from 'y-protocols/sync';
import * as Y from 'yjs';
import { SpecDocumentEditor } from '../../src/editor/SpecDocumentEditor.tsx';
import { SpecCommentContext } from '../../src/shell/ExpandedOverlay.tsx';
import type { ShellCollaborator } from '../../src/shell/types.ts';
import { IcTooltipProvider } from '../../src/ui/primitives.tsx';

function encodeSyncStep1(doc: Y.Doc): ArrayBuffer {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, 0);
  syncProtocol.writeSyncStep1(encoder, doc);
  const bytes = encoding.toUint8Array(encoder);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function encodeSyncStep2(doc: Y.Doc): ArrayBuffer {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, 0);
  syncProtocol.writeSyncStep2(encoder, doc);
  const bytes = encoding.toUint8Array(encoder);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

class MockWebSocket {
  static OPEN = 1;
  static instances: MockWebSocket[] = [];
  readyState = 1;
  binaryType = 'arraybuffer';
  private listeners = new Map<string, Set<(event: unknown) => void>>();
  constructor(public url: string) {
    MockWebSocket.instances.push(this);
    queueMicrotask(() => {
      for (const fn of this.listeners.get('open') ?? []) fn({});
    });
  }
  addEventListener(type: string, fn: (event: unknown) => void) {
    const set = this.listeners.get(type) ?? new Set();
    set.add(fn);
    this.listeners.set(type, set);
  }
  emitMessage(data: ArrayBuffer) {
    for (const fn of this.listeners.get('message') ?? []) fn({ data });
  }
  send() {}
  close() {
    this.readyState = 3;
  }
}

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (typeof Range !== 'undefined' && !Range.prototype.getClientRects) {
    Range.prototype.getClientRects = () => ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: function* () {},
    });
  }
  if (typeof Range !== 'undefined' && !Range.prototype.getBoundingClientRect) {
    Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0);
  }
});

afterEach(() => {
  cleanup();
  MockWebSocket.instances = [];
  vi.restoreAllMocks();
});

describe('SpecDocumentEditor (TipTap v3 + Yjs)', () => {
  it('mounts with Collaboration + CollaborationCaret without ProseMirror DecorationSet errors', async () => {
    const origWs = globalThis.WebSocket;
    const origFetch = globalThis.fetch;
    globalThis.WebSocket = MockWebSocket as unknown as typeof WebSocket;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ markdown: '## Problem\n\nSynced from repo.' }),
    }) as unknown as typeof fetch;

    const onMarkdownChange = vi.fn();
    const onCollaboratorsChange = vi.fn();

    const onSelectComment = vi.fn();
    const onRequestCommentOnQuote = vi.fn();

    try {
      render(
        <IcTooltipProvider>
          <SpecCommentContext.Provider
            value={{
              comments: [
                {
                  id: 'thread-1',
                  resolved: false,
                  anchorShapeId: 'shape:spec-1',
                  messages: [
                    {
                      id: 'm1',
                      author: 'Maria',
                      text: '> "Synced from repo"\n\nLooks great!',
                    },
                  ],
                },
              ],
              activeCommentId: null,
              onSelectComment,
              onRequestCommentOnQuote,
            }}
          >
            <SpecDocumentEditor
              docId="spec-test-1"
              file="spec-test-1.md"
              initialMarkdown="## Initial"
              user={{ name: 'Mario', color: '#006DEB' }}
              onMarkdownChange={onMarkdownChange}
              onCollaboratorsChange={onCollaboratorsChange}
            />
          </SpecCommentContext.Provider>
        </IcTooltipProvider>,
      );

      // Formatting toolbar renders once TipTap mounts
      expect(await screen.findByLabelText('Formatting')).toBeTruthy();
      expect(screen.getByLabelText('Heading 1')).toBeTruthy();
      expect(screen.getByLabelText('Bold')).toBeTruthy();
      expect(screen.getByLabelText('Checklist')).toBeTruthy();
      expect(screen.getByLabelText('Insert image')).toBeTruthy();

      // Clicking formatting and comment buttons works cleanly
      await act(async () => {
        fireEvent.click(screen.getByLabelText('Heading 1'));
        fireEvent.click(screen.getByLabelText('Bold'));
        fireEvent.click(screen.getByLabelText('Checklist'));
        fireEvent.click(screen.getByLabelText('Comment on selection'));
      });
      expect(onCollaboratorsChange).toHaveBeenCalled();
      expect(onRequestCommentOnQuote).toHaveBeenCalled();
    } finally {
      globalThis.WebSocket = origWs;
      globalThis.fetch = origFetch;
    }
  });

  it('seeds Markdown from repo file even when parent re-renders with a new inline onMarkdownChange during fetch', async () => {
    const origWs = globalThis.WebSocket;
    const origFetch = globalThis.fetch;
    globalThis.WebSocket = MockWebSocket as unknown as typeof WebSocket;

    let resolveFetch!: (value: { ok: true; json: () => Promise<{ markdown: string }> }) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<{ ok: true; json: () => Promise<{ markdown: string }> }>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const onMarkdownSpy = vi.fn();

    function HostWithInlineCallback() {
      const [collaborators, setCollaborators] = useState<ShellCollaborator[]>([]);
      const [tick, setTick] = useState(0);
      return (
        <IcTooltipProvider>
          <button type="button" onClick={() => setTick((t) => t + 1)}>
            Rerender {tick} ({collaborators.length})
          </button>
          <SpecDocumentEditor
            docId="spec-race-1"
            file="spec-race-1.md"
            initialMarkdown="## Initial fallback"
            user={{ name: 'Mario', color: '#006DEB' }}
            onMarkdownChange={(md) => onMarkdownSpy(md)}
            onCollaboratorsChange={setCollaborators}
          />
        </IcTooltipProvider>
      );
    }

    try {
      render(<HostWithInlineCallback />);
      expect(await screen.findByLabelText('Formatting')).toBeTruthy();

      // Simulate server completing Yjs sync while GET /__canvas/specs/... is still in flight
      const serverDoc = new Y.Doc();
      const ws = MockWebSocket.instances[0];
      expect(ws).toBeTruthy();

      await act(async () => {
        ws.emitMessage(encodeSyncStep1(serverDoc));
        ws.emitMessage(encodeSyncStep2(serverDoc));
      });
      serverDoc.destroy();

      expect(fetchMock).toHaveBeenCalledWith('/__canvas/specs/spec-race-1.md');

      // Trigger a parent re-render (producing a new inline onMarkdownChange) before fetch resolves
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Rerender/ }));
      });

      await act(async () => {
        resolveFetch({
          ok: true,
          json: async () => ({ markdown: '## Problem\n\nSaved spec content.' }),
        });
        await Promise.resolve();
      });

      expect(await screen.findByText('Saved spec content.')).toBeTruthy();
    } finally {
      globalThis.WebSocket = origWs;
      globalThis.fetch = origFetch;
    }
  });

  it('flushes pending debounced Markdown changes on unmount', async () => {
    const origWs = globalThis.WebSocket;
    const origFetch = globalThis.fetch;
    globalThis.WebSocket = MockWebSocket as unknown as typeof WebSocket;

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ markdown: '## Problem\n\nExisting line.' }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const onMarkdownChange = vi.fn();

    try {
      const { unmount } = render(
        <IcTooltipProvider>
          <SpecDocumentEditor
            docId="spec-flush-1"
            file="spec-flush-1.md"
            initialMarkdown="## Problem\n\nExisting line."
            user={{ name: 'Mario', color: '#006DEB' }}
            onMarkdownChange={onMarkdownChange}
          />
        </IcTooltipProvider>,
      );

      expect(await screen.findByLabelText('Formatting')).toBeTruthy();

      const serverDoc = new Y.Doc();
      await act(async () => {
        MockWebSocket.instances[0]?.emitMessage(encodeSyncStep1(serverDoc));
        MockWebSocket.instances[0]?.emitMessage(encodeSyncStep2(serverDoc));
      });
      serverDoc.destroy();

      expect(await screen.findByText('Existing line.')).toBeTruthy();
      onMarkdownChange.mockClear();
      fetchMock.mockClear();

      // Trigger a TipTap document update (schedules 350ms debounced save) and immediately unmount
      await act(async () => {
        fireEvent.click(screen.getByLabelText('Divider'));
      });
      unmount();

      expect(onMarkdownChange).toHaveBeenCalledTimes(1);
      expect(onMarkdownChange.mock.calls[0]?.[0]).toContain('---');
      expect(fetchMock).toHaveBeenCalledWith(
        '/__canvas/specs/spec-flush-1.md',
        expect.objectContaining({ method: 'PUT' }),
      );
    } finally {
      globalThis.WebSocket = origWs;
      globalThis.fetch = origFetch;
    }
  });

  it('waits for Yjs SyncStep2 before seeding so remote collaborator content is not overwritten', async () => {
    const origWs = globalThis.WebSocket;
    const origFetch = globalThis.fetch;
    globalThis.WebSocket = MockWebSocket as unknown as typeof WebSocket;

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ markdown: '## Stale disk content' }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      render(
        <IcTooltipProvider>
          <SpecDocumentEditor
            docId="spec-remote-1"
            file="spec-remote-1.md"
            initialMarkdown="## Stale initial"
            user={{ name: 'Mario', color: '#006DEB' }}
            onMarkdownChange={vi.fn()}
          />
        </IcTooltipProvider>,
      );

      expect(await screen.findByLabelText('Formatting')).toBeTruthy();

      const remoteDoc = new Y.Doc();
      const frag = remoteDoc.getXmlFragment('default');
      const paragraph = new Y.XmlElement('paragraph');
      paragraph.insert(0, [new Y.XmlText('Remote peer text')]);
      frag.insert(0, [paragraph]);

      const ws = MockWebSocket.instances[0];
      expect(ws).toBeTruthy();

      // Server sends SyncStep1 first (should NOT trigger seeding yet)
      await act(async () => {
        ws.emitMessage(encodeSyncStep1(remoteDoc));
      });
      expect(fetchMock).not.toHaveBeenCalled();

      // Server then sends SyncStep2 with the remote collaborator's content
      await act(async () => {
        ws.emitMessage(encodeSyncStep2(remoteDoc));
      });
      remoteDoc.destroy();

      expect(await screen.findByText('Remote peer text')).toBeTruthy();
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      globalThis.WebSocket = origWs;
      globalThis.fetch = origFetch;
    }
  });
});
