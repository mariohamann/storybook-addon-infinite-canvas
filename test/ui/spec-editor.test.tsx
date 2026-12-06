import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SpecDocumentEditor } from '../../src/editor/SpecDocumentEditor.tsx';

class MockWebSocket {
  static OPEN = 1;
  readyState = 1;
  binaryType = 'arraybuffer';
  private listeners = new Map<string, Set<(event: unknown) => void>>();
  constructor(public url: string) {
    queueMicrotask(() => {
      for (const fn of this.listeners.get('open') ?? []) fn({});
    });
  }
  addEventListener(type: string, fn: (event: unknown) => void) {
    const set = this.listeners.get(type) ?? new Set();
    set.add(fn);
    this.listeners.set(type, set);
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
});

afterEach(() => {
  cleanup();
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

    try {
      render(
        <SpecDocumentEditor
          docId="spec-test-1"
          file="spec-test-1.md"
          initialMarkdown="## Initial"
          user={{ name: 'Mario', color: '#006DEB' }}
          onMarkdownChange={onMarkdownChange}
          onCollaboratorsChange={onCollaboratorsChange}
        />,
      );

      // Formatting toolbar renders once TipTap mounts
      expect(await screen.findByLabelText('Formatting')).toBeTruthy();
      expect(screen.getByText('H1')).toBeTruthy();
      expect(screen.getByText('Tasks')).toBeTruthy();

      // Clicking formatting buttons works cleanly
      await act(async () => {
        fireEvent.click(screen.getByText('H1'));
        fireEvent.click(screen.getByText('B'));
        fireEvent.click(screen.getByText('Tasks'));
      });
      expect(onCollaboratorsChange).toHaveBeenCalled();
    } finally {
      globalThis.WebSocket = origWs;
      globalThis.fetch = origFetch;
    }
  });
});
