import { useCallback, useEffect, useRef, useState } from 'react';
import rawBoardData from 'virtual:stories-canvas-static-data';
import { resolveCanvasFontFamily } from './font.ts';
import { preventBrowserPinch } from './pinch.ts';
import type { StaticBoardData, StaticBoardPage } from './static-types.ts';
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

function initialPageId(pages: StaticBoardPage[]): string {
  const withFrames = pages.filter((page) => page.frames.length > 0);
  const preferred = withFrames.find((page) => page.name === 'Pages') ?? withFrames[0] ?? pages[0];
  return preferred?.id ?? '';
}

export function CanvasRoute() {
  const pages = boardData.pages;
  const [activePageId, setActivePageId] = useState<string>(() => initialPageId(pages));
  const [stories, setStories] = useState<Record<string, StoryEntry>>({});
  const [openCommentId, setOpenCommentId] = useState<string | null>(null);
  const [canvasFont] = useState<string | undefined>(() => resolveCanvasFontFamily());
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

  const fitToPage = useCallback((page: StaticBoardPage | undefined) => {
    const viewport = viewportRef.current;
    if (!page || !viewport) return;
    const rect = viewport.getBoundingClientRect();
    const pad = 64;
    const availW = Math.max(200, rect.width - pad * 2);
    const availH = Math.max(200, rect.height - pad * 2 - 48);
    const zoom = Math.min(
      1,
      Math.max(0.1, Math.min(availW / page.bounds.width, availH / page.bounds.height)),
    );
    const x = (rect.width - page.bounds.width * zoom) / 2 - page.bounds.minX * zoom;
    const y = (rect.height - page.bounds.height * zoom) / 2 - page.bounds.minY * zoom + 20;
    setCamera({ x, y, zoom });
  }, []);

  useEffect(() => {
    fitToPage(activePage);
  }, [activePage, fitToPage]);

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
        className="static-canvas-empty"
        style={canvasFont ? { fontFamily: canvasFont } : undefined}
      >
        <p>No Stories Canvas board snapshot was found at build time.</p>
      </main>
    );
  }

  const openThread = activePage.comments.find((c) => c.id === openCommentId) ?? null;

  return (
    <div
      className="static-canvas-root sb-unstyled"
      style={canvasFont ? { fontFamily: canvasFont } : undefined}
    >
      <header className="static-canvas-bar" aria-label="Canvas navigation">
        <nav className="static-canvas-pages" aria-label="Board pages">
          {pages.map((page) => (
            <button
              key={page.id}
              type="button"
              className="static-canvas-page-btn"
              aria-pressed={page.id === activePage.id}
              onClick={() => {
                setOpenCommentId(null);
                setActivePageId(page.id);
              }}
            >
              <span>{page.name}</span>
              {page.frames.length > 0 && (
                <span className="static-canvas-count">{page.frames.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="static-canvas-controls">
          <button
            type="button"
            className="static-canvas-ctrl-btn"
            aria-label="Zoom out"
            onClick={() =>
              setCamera((prev) => ({ ...prev, zoom: Math.max(0.1, +(prev.zoom / 1.2).toFixed(3)) }))
            }
          >
            −
          </button>
          <button
            type="button"
            className="static-canvas-ctrl-btn"
            aria-label="Reset zoom to 100%"
            onClick={() => setCamera((prev) => ({ ...prev, zoom: 1 }))}
          >
            {Math.round(camera.zoom * 100)}%
          </button>
          <button
            type="button"
            className="static-canvas-ctrl-btn"
            aria-label="Zoom in"
            onClick={() =>
              setCamera((prev) => ({ ...prev, zoom: Math.min(2, +(prev.zoom * 1.2).toFixed(3)) }))
            }
          >
            +
          </button>
          <button
            type="button"
            className="static-canvas-ctrl-btn"
            onClick={() => fitToPage(activePage)}
          >
            Fit
          </button>
        </div>
      </header>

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
            return (
              <div
                key={frame.id}
                className="static-canvas-frame"
                style={{
                  left: frame.x,
                  top: frame.y,
                  width: frame.w,
                  height: frame.h,
                  transform: frame.rotation ? `rotate(${frame.rotation}rad)` : undefined,
                }}
              >
                <div
                  className="static-canvas-frame-label"
                  title={label}
                  style={{ transform: `scale(${1 / camera.zoom})` }}
                >
                  {label}
                </div>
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

          {activePage.comments.map((thread, index) => (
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
          background: #f9fafb;
          color: #18181b;
        }
        .static-canvas-empty {
          padding: 32px;
          color: #52525b;
        }
        .static-canvas-bar {
          z-index: 20;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 8px 12px;
          background: rgba(255, 255, 255, 0.94);
          border-bottom: 1px solid #e4e4e7;
          backdrop-filter: blur(8px);
        }
        .static-canvas-pages {
          display: flex;
          align-items: center;
          gap: 4px;
          overflow-x: auto;
        }
        .static-canvas-page-btn,
        .static-canvas-ctrl-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 30px;
          padding: 0 10px;
          border: 1px solid transparent;
          border-radius: 6px;
          background: transparent;
          color: #3f3f46;
          font: 500 13px/1 inherit;
          font-family: inherit;
          cursor: pointer;
          white-space: nowrap;
        }
        .static-canvas-page-btn:hover,
        .static-canvas-ctrl-btn:hover {
          background: #f4f4f5;
        }
        .static-canvas-page-btn[aria-pressed='true'] {
          background: #18181b;
          color: #ffffff;
        }
        .static-canvas-count {
          font-size: 11px;
          opacity: 0.75;
        }
        .static-canvas-controls {
          display: flex;
          align-items: center;
          gap: 2px;
          flex-shrink: 0;
        }
        .static-canvas-viewport {
          position: relative;
          flex: 1;
          overflow: hidden;
          cursor: grab;
          background-image: radial-gradient(#d4d4d8 1px, transparent 1px);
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
          border: 1px solid #d4d4d8;
          border-radius: 4px;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
        }
        .static-canvas-frame-label {
          position: absolute;
          bottom: 100%;
          left: 0;
          padding-bottom: 6px;
          color: #52525b;
          font-size: 13px;
          font-weight: 500;
          transform-origin: left bottom;
          white-space: nowrap;
          pointer-events: none;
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
          background: #2563eb;
          color: #ffffff;
          font: 600 12px/1 inherit;
          font-family: inherit;
          cursor: pointer;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
        }
        .static-canvas-pin.is-resolved {
          background: #71717a;
        }
        .static-canvas-popover {
          position: absolute;
          right: 16px;
          bottom: 16px;
          z-index: 30;
          width: min(340px, calc(100vw - 32px));
          max-height: 55vh;
          overflow: auto;
          background: #ffffff;
          border: 1px solid #e4e4e7;
          border-radius: 10px;
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.14);
        }
        .static-canvas-popover-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 12px;
          border-bottom: 1px solid #f4f4f5;
          font-size: 12px;
          font-weight: 600;
          color: #52525b;
        }
        .static-canvas-close {
          border: 0;
          background: transparent;
          font-size: 18px;
          line-height: 1;
          color: #52525b;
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
