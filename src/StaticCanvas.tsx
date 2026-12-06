import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import rawBoardData from 'virtual:stories-canvas-static-data';
import './ui/canvas-shell.css';
import { preventBrowserPinch } from './pinch.ts';
import { CanvasShell } from './shell/CanvasShell.tsx';
import type {
  CanvasShellModel,
  ShellCommentThread,
  ShellOutlineItem,
  ShellSelectedStorySpec,
} from './shell/types.ts';
import type { StaticBoardData, StaticBoardPage, StaticOutlineItem } from './static-types.ts';
import { themeTokensToStyle, useCanvasTheme } from './theme-bridge.ts';
export { canvasStoryParameters, canvasStoryTags } from './story-config.ts';

const boardData = rawBoardData as StaticBoardData;

type StoryEntry = { id: string; title: string; name: string };
type StoryIndex = {
  entries: Record<string, { title: string; name: string; type: string }>;
};

function storyDisplayName(story: StoryEntry) {
  const title = story.title.includes('/')
    ? story.title.slice(story.title.indexOf('/') + 1)
    : story.title;
  return `${title.split('/').join(' · ')} — ${story.name}`;
}

function storyIframeSrc(storyId: string): string {
  const url = new URL('./iframe.html', window.location.href);
  url.searchParams.set('id', storyId);
  url.searchParams.set('viewMode', 'story');
  url.searchParams.set('canvasEmbed', 'true');
  return url.href;
}

function storyManagerHref(storyId: string): string {
  const url = new URL('./index.html', window.location.href);
  url.searchParams.set('path', `/story/${storyId}`);
  return url.href;
}

function initialPageId(pages: StaticBoardPage[]): string {
  const withFrames = pages.filter((page) => page.frames.length > 0);
  const preferred = withFrames.find((page) => page.name === 'Pages') ?? withFrames[0] ?? pages[0];
  return preferred?.id ?? '';
}

function findOutlineBounds(
  items: StaticOutlineItem[],
  id: string,
): { x: number; y: number; w: number; h: number } | null {
  for (const item of items) {
    if (item.id === id) return { x: item.x, y: item.y, w: item.w, h: item.h };
    if (item.children) {
      const nested = findOutlineBounds(item.children, id);
      if (nested) return nested;
    }
  }
  return null;
}

export function CanvasRoute() {
  const pages = boardData.pages;
  const theme = useCanvasTheme();
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);
  const [activePageId, setActivePageId] = useState<string>(() => initialPageId(pages));
  const [stories, setStories] = useState<Record<string, StoryEntry>>({});
  const [openCommentId, setOpenCommentId] = useState<string | null>(null);
  const [commentsHidden, setCommentsHidden] = useState(false);
  const [showAnnotations, setShowAnnotations] = useState(false);
  const [selectedFrameId, setSelectedFrameId] = useState<string | null>(null);
  const [specsTabSignal, setSpecsTabSignal] = useState(0);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 0.5 });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const activePage = pages.find((page) => page.id === activePageId) ?? pages[0];

  useEffect(() => preventBrowserPinch(window.document), []);

  useEffect(() => {
    let active = true;
    const indexUrl = new URL('./index.json', window.location.href);
    void fetch(indexUrl)
      .then((res) => (res.ok ? (res.json() as Promise<StoryIndex>) : null))
      .then((index) => {
        if (!active || !index?.entries) return;
        const map: Record<string, StoryEntry> = {};
        for (const [id, entry] of Object.entries(index.entries)) {
          if (entry.type === 'story') map[id] = { id, title: entry.title, name: entry.name };
        }
        setStories(map);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const focusBox = useCallback((box: { x: number; y: number; w: number; h: number }) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    const pad = 80;
    const availW = Math.max(200, rect.width - pad * 2);
    const availH = Math.max(200, rect.height - pad * 2);
    const zoom = Math.min(
      1,
      Math.max(0.15, Math.min(availW / Math.max(1, box.w), availH / Math.max(1, box.h))),
    );
    const x = (rect.width - box.w * zoom) / 2 - box.x * zoom;
    const y = (rect.height - box.h * zoom) / 2 - box.y * zoom;
    setCamera({ x, y, zoom });
  }, []);

  const fitToPage = useCallback(
    (page: StaticBoardPage | undefined) => {
      if (!page) return;
      focusBox({
        x: page.bounds.minX,
        y: page.bounds.minY,
        w: page.bounds.width,
        h: page.bounds.height,
      });
    },
    [focusBox],
  );

  useEffect(() => {
    fitToPage(activePage);
  }, [activePage, fitToPage]);

  const shellComments: ShellCommentThread[] = useMemo(() => {
    if (!activePage) return [];
    const framesById = new Map(activePage.frames.map((frame) => [frame.id, frame]));
    return activePage.comments.map((thread) => {
      const anchoredFrame = thread.anchorShapeId ? framesById.get(thread.anchorShapeId) : undefined;
      const story = anchoredFrame ? stories[anchoredFrame.storyId] : undefined;
      return {
        id: thread.id,
        resolved: thread.resolved,
        anchorStoryId: anchoredFrame?.storyId,
        anchorLabel: anchoredFrame
          ? story
            ? storyDisplayName(story)
            : anchoredFrame.storyId
          : undefined,
        messages: thread.messages.map((msg) => ({
          id: msg.id,
          author: msg.author,
          isAgent: msg.author === 'Agent',
          text: msg.text,
          createdAt: msg.createdAt,
        })),
      };
    });
  }, [activePage, stories]);

  const shellOutline: ShellOutlineItem[] = useMemo(() => {
    if (!activePage) return [];
    const mapItems = (items: StaticOutlineItem[]): ShellOutlineItem[] => {
      const result: ShellOutlineItem[] = [];
      for (const item of items) {
        if (!showAnnotations && (item.kind === 'note' || item.kind === 'annotation')) continue;
        const story = item.storyId ? stories[item.storyId] : undefined;
        result.push({
          id: item.id,
          kind: item.kind,
          label: item.kind === 'story' && story ? storyDisplayName(story) : item.label,
          meta: item.kind === 'story' ? `${Math.round(item.w)}×${Math.round(item.h)}` : undefined,
          storyId: item.storyId,
          selected: selectedFrameId === item.id,
          children: item.children ? mapItems(item.children) : undefined,
        });
      }
      return result;
    };
    return mapItems(activePage.outline ?? []);
  }, [activePage, selectedFrameId, showAnnotations, stories]);

  const selectedStory: ShellSelectedStorySpec | null = useMemo(() => {
    if (!activePage || !selectedFrameId) return null;
    const frame = activePage.frames.find((f) => f.id === selectedFrameId);
    if (!frame) return null;
    const entry = stories[frame.storyId];
    return {
      shapeId: frame.id,
      storyId: frame.storyId,
      title: entry?.title ?? frame.storyId,
      name: entry?.name ?? frame.storyId,
      displayName: entry ? storyDisplayName(entry) : frame.storyId,
      w: frame.w,
      h: frame.h,
      x: frame.x,
      y: frame.y,
      storyHref: storyManagerHref(frame.storyId),
      anchoredComments: shellComments.filter(
        (thread) =>
          activePage.comments.some(
            (raw) => raw.id === thread.id && raw.anchorShapeId === frame.id,
          ) || thread.anchorStoryId === frame.storyId,
      ),
    };
  }, [activePage, selectedFrameId, shellComments, stories]);

  function onWheel(event: React.WheelEvent<HTMLDivElement>) {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      const viewport = viewportRef.current;
      if (!viewport) return;
      const rect = viewport.getBoundingClientRect();
      const cursorX = event.clientX - rect.left;
      const cursorY = event.clientY - rect.top;
      setCamera((prev) => {
        const factor = Math.exp(-event.deltaY * 0.0025);
        const nextZoom = Math.min(2, Math.max(0.1, prev.zoom * factor));
        const worldX = (cursorX - prev.x) / prev.zoom;
        const worldY = (cursorY - prev.y) / prev.zoom;
        return {
          zoom: nextZoom,
          x: cursorX - worldX * nextZoom,
          y: cursorY - worldY * nextZoom,
        };
      });
    } else {
      setCamera((prev) => ({
        ...prev,
        x: prev.x - event.deltaX,
        y: prev.y - event.deltaY,
      }));
    }
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, select, a, .static-canvas-popover')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: camera.x,
      originY: camera.y,
    };
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    setCamera((prev) => ({
      ...prev,
      x: dragRef.current!.originX + (event.clientX - dragRef.current!.startX),
      y: dragRef.current!.originY + (event.clientY - dragRef.current!.startY),
    }));
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  if (!activePage) {
    return (
      <main
        className="sc-shell static-canvas-empty"
        data-theme={theme.mode}
        style={themeTokensToStyle(theme)}
      >
        <p>No Stories Canvas board snapshot was found at build time.</p>
      </main>
    );
  }

  const openThread = activePage.comments.find((c) => c.id === openCommentId) ?? null;

  const shellModel: CanvasShellModel = {
    mode: 'readonly',
    boardTitle: 'Stories Canvas',
    pages: pages.map((page) => ({
      id: page.id,
      name: page.name,
      frameCount: page.frames.length,
      commentCount: page.comments.filter((c) => !c.resolved).length,
    })),
    activePageId: activePage.id,
    onSelectPage: (pageId) => {
      setOpenCommentId(null);
      setSelectedFrameId(null);
      setActivePageId(pageId);
    },
    outline: shellOutline,
    showAnnotationsInOutline: showAnnotations,
    onToggleAnnotationsInOutline: () => setShowAnnotations((prev) => !prev),
    onFocusOutlineItem: (item) => {
      const box = findOutlineBounds(activePage.outline ?? [], item.id);
      if (box) focusBox(box);
      if (item.kind === 'story') {
        setSelectedFrameId(item.id);
      }
    },
    stories: Object.values(stories),
    selectedStory,
    zoomPercent: camera.zoom * 100,
    onZoomIn: () =>
      setCamera((prev) => ({ ...prev, zoom: Math.min(2, +(prev.zoom * 1.2).toFixed(3)) })),
    onZoomOut: () =>
      setCamera((prev) => ({ ...prev, zoom: Math.max(0.1, +(prev.zoom / 1.2).toFixed(3)) })),
    onZoom100: () => setCamera((prev) => ({ ...prev, zoom: 1 })),
    onZoomFit: () => fitToPage(activePage),
    comments: shellComments,
    activeCommentId: openCommentId,
    commentsHidden,
    onToggleCommentsHidden: () => setCommentsHidden((prev) => !prev),
    onSelectComment: (threadId) => {
      const target = activePage.comments.find((c) => c.id === threadId);
      if (!target) return;
      setCommentsHidden(false);
      setOpenCommentId(threadId);
      focusBox({ x: target.x - 220, y: target.y - 160, w: 440, h: 320 });
    },
    status: {
      state: 'static',
      message: 'Read-only static snapshot',
    },
  };

  return (
    <div
      ref={setPortalContainer}
      className="static-canvas-root sc-shell sb-unstyled"
      data-theme={theme.mode}
      style={themeTokensToStyle(theme)}
    >
      <CanvasShell
        model={shellModel}
        portalContainer={portalContainer}
        requestSpecsTabSignal={specsTabSignal}
      />

      <div
        ref={viewportRef}
        className="static-canvas-viewport"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div
          className="static-canvas-world"
          style={{
            transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`,
          }}
        >
          {activePage.frames.map((frame) => {
            const story = stories[frame.storyId];
            const label = story ? storyDisplayName(story) : frame.storyId;
            const isSelected = selectedFrameId === frame.id;
            return (
              <div
                key={frame.id}
                className={`static-canvas-frame${isSelected ? ' is-selected' : ''}`}
                style={{
                  left: frame.x,
                  top: frame.y,
                  width: frame.w,
                  height: frame.h,
                  transform: frame.rotation ? `rotate(${frame.rotation}rad)` : undefined,
                }}
              >
                <button
                  type="button"
                  className="static-canvas-frame-label"
                  title={`${label} — click for specs`}
                  style={{ transform: `scale(${1 / camera.zoom})` }}
                  onClick={(event) => {
                    event.stopPropagation();
                    setSelectedFrameId(frame.id);
                    setSpecsTabSignal((n) => n + 1);
                  }}
                >
                  {label}
                </button>
                <iframe
                  title={label}
                  src={storyIframeSrc(frame.storyId)}
                  className="static-canvas-iframe"
                  loading="lazy"
                />
              </div>
            );
          })}

          {activePage.svg && (
            <div
              className="static-canvas-svg"
              style={{
                left: activePage.bounds.minX,
                top: activePage.bounds.minY,
                width: activePage.bounds.width,
                height: activePage.bounds.height,
              }}
              dangerouslySetInnerHTML={{ __html: activePage.svg }}
            />
          )}

          {!commentsHidden &&
            activePage.comments.map((thread, index) => (
              <button
                key={thread.id}
                type="button"
                className={`static-canvas-pin${thread.resolved ? ' is-resolved' : ''}`}
                aria-label={`Comment thread ${index + 1}${thread.resolved ? ' (resolved)' : ''}`}
                aria-expanded={openCommentId === thread.id}
                style={{
                  left: thread.x,
                  top: thread.y,
                  transform: `translate(-50%, -50%) scale(${1 / camera.zoom})`,
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  setOpenCommentId((current) => (current === thread.id ? null : thread.id));
                }}
              >
                {index + 1}
              </button>
            ))}
        </div>

        {openThread && (
          <aside className="static-canvas-popover" aria-label="Comment thread">
            <div className="static-canvas-popover-header">
              <span>{openThread.resolved ? 'Resolved thread' : 'Comment thread'}</span>
              <button
                type="button"
                className="static-canvas-close"
                aria-label="Close thread"
                onClick={() => setOpenCommentId(null)}
              >
                ×
              </button>
            </div>
            <ul className="static-canvas-messages">
              {openThread.messages.map((message) => (
                <li key={message.id} className="static-canvas-message">
                  <strong>{message.author}</strong>
                  <p>{message.text}</p>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>

      <style>{`
        html,
        body,
        #root {
          width: 100%;
          height: 100%;
          margin: 0;
          overflow: hidden;
        }
        .static-canvas-root {
          position: fixed;
          inset: 0;
          display: flex;
          flex-direction: column;
          background: var(--sc-bg);
          color: var(--sc-text);
        }
        .static-canvas-empty {
          padding: 32px;
          color: var(--sc-text-muted);
        }
        .static-canvas-viewport {
          position: relative;
          flex: 1;
          overflow: hidden;
          cursor: grab;
          background-image: radial-gradient(var(--sc-border-strong) 1px, transparent 1px);
          background-size: 20px 20px;
        }
        .static-canvas-viewport:active {
          cursor: grabbing;
        }
        .static-canvas-world {
          position: absolute;
          top: 0;
          left: 0;
          transform-origin: 0 0;
        }
        .static-canvas-frame {
          position: absolute;
          transform-origin: 0 0;
          background: #ffffff;
          border: 1px solid var(--sc-border-strong);
          border-radius: 4px;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
        }
        .static-canvas-frame.is-selected {
          border-color: var(--sc-accent);
          box-shadow: 0 0 0 2px var(--sc-accent-subtle);
        }
        .static-canvas-frame-label {
          position: absolute;
          bottom: 100%;
          left: 0;
          margin: 0;
          padding: 0 0 6px;
          border: 0;
          background: transparent;
          color: var(--sc-text-muted);
          font-family: var(--sc-font-sans);
          font-size: 13px;
          font-weight: 500;
          transform-origin: left bottom;
          white-space: nowrap;
          cursor: pointer;
        }
        .static-canvas-frame-label:hover {
          color: var(--sc-accent);
        }
        .static-canvas-iframe {
          display: block;
          width: 100%;
          height: 100%;
          border: 0;
          border-radius: 4px;
        }
        .static-canvas-svg {
          position: absolute;
          pointer-events: none;
        }
        .static-canvas-pin {
          position: absolute;
          z-index: 5;
          width: 26px;
          height: 26px;
          border: 2px solid #ffffff;
          border-radius: 999px;
          background: var(--sc-accent);
          color: #ffffff;
          font: 600 12px/1 var(--sc-font-sans);
          cursor: pointer;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
        }
        .static-canvas-pin.is-resolved {
          background: var(--sc-text-muted);
        }
        .static-canvas-popover {
          position: absolute;
          left: 50%;
          bottom: 16px;
          transform: translateX(-50%);
          z-index: 370;
          width: min(340px, calc(100vw - 32px));
          max-height: 55vh;
          overflow: auto;
          background: var(--sc-surface-elevated);
          color: var(--sc-text);
          border: 1px solid var(--sc-border);
          border-radius: var(--sc-radius-md);
          box-shadow: var(--sc-shadow-popover);
        }
        .static-canvas-popover-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 12px;
          border-bottom: 1px solid var(--sc-border);
          font-size: 12px;
          font-weight: 600;
          color: var(--sc-text-muted);
        }
        .static-canvas-close {
          border: 0;
          background: transparent;
          font-size: 18px;
          line-height: 1;
          color: var(--sc-text-muted);
          cursor: pointer;
        }
        .static-canvas-messages {
          list-style: none;
          margin: 0;
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .static-canvas-message strong {
          display: block;
          margin-bottom: 2px;
          font-size: 12px;
        }
        .static-canvas-message p {
          margin: 0;
          font-size: 13px;
          line-height: 1.45;
          white-space: pre-wrap;
        }
      `}</style>
    </div>
  );
}
