import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkHollowIcon, DocumentIcon, ExpandIcon } from '@storybook/icons';
import rawBoardData from 'virtual:infinite-canvas-static-data';
import './ui/canvas-shell.css';
import { buildCanvasDeepLink, readCurrentDeepLink, resolveShareBaseUrl } from './deep-link.ts';
import type { ViewportInsets } from './editor/camera-insets.ts';
import { markdownToHtml } from './markdown.ts';
import { preventBrowserPinch } from './pinch.ts';
import { CanvasShell } from './shell/CanvasShell.tsx';
import type { ExpandedTarget } from './shell/ExpandedOverlay.tsx';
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
  const link = readCurrentDeepLink();
  if (link) {
    if (link.pageId && pages.some((p) => p.id === link.pageId)) {
      return link.pageId;
    }
    if (link.threadId) {
      const threadPage = pages.find((p) => p.comments.some((c) => c.id === link.threadId));
      if (threadPage) return threadPage.id;
    }
    if (link.shapeIds && link.shapeIds.length > 0) {
      const targetId = link.shapeIds[0];
      const nodePage = pages.find(
        (p) =>
          p.frames.some((f) => f.id === targetId) ||
          (p.specs ?? []).some((s) => s.id === targetId) ||
          Boolean(findOutlineBounds(p.outline ?? [], targetId)),
      );
      if (nodePage) return nodePage.id;
    }
  }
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
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [mountedFrameIds, setMountedFrameIds] = useState<Record<string, true>>({});
  const insetsRef = useRef<ViewportInsets>({ left: 24, right: 24, top: 64, bottom: 24 });
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 0.5 });
  const deepLinkAppliedRef = useRef(false);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());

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

  const handleInsetsChange = useCallback((next: ViewportInsets) => {
    insetsRef.current = next;
  }, []);

  const focusBox = useCallback((box: { x: number; y: number; w: number; h: number }) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    const insets = insetsRef.current;
    const pad = 48;
    const availW = Math.max(160, rect.width - insets.left - insets.right - pad * 2);
    const availH = Math.max(160, rect.height - insets.top - insets.bottom - pad * 2);
    const zoom = Math.min(
      1,
      Math.max(0.15, Math.min(availW / Math.max(1, box.w), availH / Math.max(1, box.h))),
    );
    const centerScreenX = insets.left + (rect.width - insets.left - insets.right) / 2;
    const centerScreenY = insets.top + (rect.height - insets.top - insets.bottom) / 2;
    const x = centerScreenX - (box.x + box.w / 2) * zoom;
    const y = centerScreenY - (box.y + box.h / 2) * zoom;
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
    if (!activePage) return;
    if (!deepLinkAppliedRef.current) {
      const link = readCurrentDeepLink();
      if (link) {
        deepLinkAppliedRef.current = true;
        if (link.threadId) {
          const thread = activePage.comments.find((c) => c.id === link.threadId);
          if (thread) {
            setCommentsHidden(false);
            setOpenCommentId(thread.id);
            focusBox({ x: thread.x - 240, y: thread.y - 180, w: 480, h: 360 });
            return;
          }
        }
        if (link.shapeIds && link.shapeIds.length > 0) {
          const targetId = link.shapeIds[0];
          const frame = activePage.frames.find((f) => f.id === targetId);
          if (frame) {
            setSelectedFrameId(frame.id);
            focusBox({ x: frame.x, y: frame.y, w: frame.w, h: frame.h });
            return;
          }
          const spec = (activePage.specs ?? []).find((s) => s.id === targetId);
          if (spec) {
            focusBox({ x: spec.x, y: spec.y, w: spec.w, h: spec.h });
            return;
          }
          const outlineBox = findOutlineBounds(activePage.outline ?? [], targetId);
          if (outlineBox) {
            focusBox(outlineBox);
            return;
          }
        }
      }
      deepLinkAppliedRef.current = true;
    }
    fitToPage(activePage);
  }, [activePage, fitToPage, focusBox]);

  // Lazily mark frames as mounted once they enter view so they never reload on subsequent pan/zoom.
  useEffect(() => {
    if (!activePage || camera.zoom < 0.22) return;
    const rect = viewportRef.current?.getBoundingClientRect();
    const toAdd: string[] = [];
    for (const frame of activePage.frames) {
      if (mountedFrameIds[frame.id]) continue;
      const screenMinX = frame.x * camera.zoom + camera.x;
      const screenMinY = frame.y * camera.zoom + camera.y;
      const screenMaxX = (frame.x + frame.w) * camera.zoom + camera.x;
      const screenMaxY = (frame.y + frame.h) * camera.zoom + camera.y;
      const inView =
        !rect ||
        (screenMaxX >= -300 &&
          screenMinX <= rect.width + 300 &&
          screenMaxY >= -300 &&
          screenMinY <= rect.height + 300);
      if (inView) toAdd.push(frame.id);
    }
    if (toAdd.length) {
      setMountedFrameIds((prev) => {
        const next = { ...prev };
        for (const id of toAdd) next[id] = true;
        return next;
      });
    }
  }, [activePage, camera, mountedFrameIds]);

  const shellComments: ShellCommentThread[] = useMemo(() => {
    if (!activePage) return [];
    const framesById = new Map(activePage.frames.map((frame) => [frame.id, frame]));
    return activePage.comments.map((thread) => {
      const anchoredFrame = thread.anchorShapeId ? framesById.get(thread.anchorShapeId) : undefined;
      const story = anchoredFrame ? stories[anchoredFrame.storyId] : undefined;
      return {
        id: thread.id,
        resolved: thread.resolved,
        anchorShapeId: thread.anchorShapeId,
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
          meta:
            item.kind === 'story'
              ? `${Math.round(item.w)}×${Math.round(item.h)}`
              : item.kind === 'spec'
                ? 'MD'
                : undefined,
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

  const zoomAroundClientPoint = useCallback((clientX: number, clientY: number, factor: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    const cursorX = clientX - rect.left;
    const cursorY = clientY - rect.top;
    setCamera((prev) => {
      const nextZoom = Math.min(3, Math.max(0.1, prev.zoom * factor));
      const worldX = (cursorX - prev.x) / prev.zoom;
      const worldY = (cursorY - prev.y) / prev.zoom;
      return {
        zoom: nextZoom,
        x: cursorX - worldX * nextZoom,
        y: cursorY - worldY * nextZoom,
      };
    });
  }, []);

  // Native non-passive wheel, Safari trackpad gesture, and 2-finger touch pinch-to-zoom.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        const modeScale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
        const dy = Math.max(-120, Math.min(120, event.deltaY * modeScale));
        const sensitivity = event.ctrlKey ? 0.01 : 0.004;
        zoomAroundClientPoint(event.clientX, event.clientY, Math.exp(-dy * sensitivity));
      } else {
        setCamera((prev) => ({
          ...prev,
          x: prev.x - event.deltaX,
          y: prev.y - event.deltaY,
        }));
      }
    };

    let lastGestureScale = 1;
    const handleGestureStart = (event: Event) => {
      event.preventDefault();
      const ge = event as Event & { scale?: number };
      lastGestureScale = typeof ge.scale === 'number' && ge.scale > 0 ? ge.scale : 1;
    };
    const handleGestureChange = (event: Event) => {
      event.preventDefault();
      // On iOS Safari, 2-finger touch pinch fires both Pointer Events and Gesture Events.
      // Let the unified multi-pointer handler own touch pinch so we never double-zoom.
      if (activePointersRef.current.size >= 2) return;
      const ge = event as Event & { scale?: number; clientX?: number; clientY?: number };
      if (typeof ge.scale !== 'number' || ge.scale <= 0) return;
      const factor = ge.scale / lastGestureScale;
      lastGestureScale = ge.scale;
      const rect = viewport.getBoundingClientRect();
      const cx = typeof ge.clientX === 'number' ? ge.clientX : rect.left + rect.width / 2;
      const cy = typeof ge.clientY === 'number' ? ge.clientY : rect.top + rect.height / 2;
      zoomAroundClientPoint(cx, cy, factor);
    };
    const handleGestureEnd = (event: Event) => {
      event.preventDefault();
      lastGestureScale = 1;
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    viewport.addEventListener('gesturestart', handleGestureStart, { passive: false });
    viewport.addEventListener('gesturechange', handleGestureChange, { passive: false });
    viewport.addEventListener('gestureend', handleGestureEnd, { passive: false });
    return () => {
      viewport.removeEventListener('wheel', handleWheel);
      viewport.removeEventListener('gesturestart', handleGestureStart);
      viewport.removeEventListener('gesturechange', handleGestureChange);
      viewport.removeEventListener('gestureend', handleGestureEnd);
    };
  }, [zoomAroundClientPoint]);

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, select, a, .static-canvas-popover')) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Some synthetic or cancelled pointers cannot be captured.
    }
    activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const pointers = activePointersRef.current;
    const prevPoint = pointers.get(event.pointerId);
    if (!prevPoint) return;

    if (pointers.size === 1) {
      const dx = event.clientX - prevPoint.x;
      const dy = event.clientY - prevPoint.y;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (dx === 0 && dy === 0) return;
      setCamera((prev) => ({
        ...prev,
        x: prev.x + dx,
        y: prev.y + dy,
      }));
      return;
    }

    if (pointers.size === 2) {
      const [p1, p2] = Array.from(pointers.values());
      const prevMidX = (p1.x + p2.x) / 2;
      const prevMidY = (p1.y + p2.y) / 2;
      const prevDist = Math.hypot(p1.x - p2.x, p1.y - p2.y);

      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      const [n1, n2] = Array.from(pointers.values());
      const nextMidX = (n1.x + n2.x) / 2;
      const nextMidY = (n1.y + n2.y) / 2;
      const nextDist = Math.hypot(n1.x - n2.x, n1.y - n2.y);

      const viewport = viewportRef.current;
      if (!viewport || prevDist <= 0 || nextDist <= 0) return;
      const rect = viewport.getBoundingClientRect();
      const factor = nextDist / prevDist;
      const prevRelX = prevMidX - rect.left;
      const prevRelY = prevMidY - rect.top;
      const nextRelX = nextMidX - rect.left;
      const nextRelY = nextMidY - rect.top;

      setCamera((prev) => {
        const nextZoom = Math.min(3, Math.max(0.1, prev.zoom * factor));
        const worldX = (prevRelX - prev.x) / prev.zoom;
        const worldY = (prevRelY - prev.y) / prev.zoom;
        return {
          zoom: nextZoom,
          x: nextRelX - worldX * nextZoom,
          y: nextRelY - worldY * nextZoom,
        };
      });
      return;
    }

    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    activePointersRef.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  const expandedTarget: ExpandedTarget | null = useMemo(() => {
    if (!activePage || !expandedItemId) return null;
    const frame = activePage.frames.find((f) => f.id === expandedItemId);
    if (frame) {
      const story = stories[frame.storyId];
      return {
        kind: 'story',
        id: frame.id,
        storyId: frame.storyId,
        title: story ? storyDisplayName(story) : frame.storyId,
        iframeSrc: storyIframeSrc(frame.storyId),
        storyHref: storyManagerHref(frame.storyId),
        w: frame.w,
        h: frame.h,
      };
    }
    const spec = (activePage.specs ?? []).find((s) => s.id === expandedItemId);
    if (spec) {
      return {
        kind: 'spec',
        id: spec.id,
        title: spec.title,
        file: spec.file,
        markdown: spec.markdown,
        docId: spec.docId,
      };
    }
    return null;
  }, [activePage, expandedItemId, stories]);

  if (!activePage) {
    return (
      <main
        className="ic-shell static-canvas-empty"
        data-theme={theme.mode}
        style={themeTokensToStyle(theme)}
      >
        <p>
          {boardData.skipped
            ? 'Infinite Canvas is not available in this static build.'
            : 'No Infinite Canvas board snapshot was found at build time.'}
        </p>
      </main>
    );
  }

  const openThread = activePage.comments.find((c) => c.id === openCommentId) ?? null;

  const shellModel: CanvasShellModel = {
    mode: 'readonly',
    boardTitle: 'Infinite Canvas',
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
    onCopyPageLink: (pageId) => {
      const url = buildCanvasDeepLink(resolveShareBaseUrl(), { pageId });
      void navigator.clipboard?.writeText(url);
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
    onCopyCommentLink: (threadId) => {
      const url = buildCanvasDeepLink(resolveShareBaseUrl(), {
        pageId: activePage.id,
        threadId,
      });
      void navigator.clipboard?.writeText(url);
    },
    status: {
      state: 'static',
      message: 'Read-only static snapshot',
    },
  };

  const activeSvg =
    theme.mode === 'dark' && activePage.svgDark ? activePage.svgDark : activePage.svg;

  return (
    <div
      ref={setPortalContainer}
      className="static-canvas-root ic-shell sb-unstyled"
      data-theme={theme.mode}
      style={themeTokensToStyle(theme)}
    >
      <CanvasShell
        model={shellModel}
        portalContainer={portalContainer}
        onInsetsChange={handleInsetsChange}
        expandedTarget={expandedTarget}
        onCloseExpanded={() => setExpandedItemId(null)}
      />

      <div
        ref={viewportRef}
        className="static-canvas-viewport"
        style={{ touchAction: 'none' }}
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
          {activeSvg && (
            <div
              className="static-canvas-svg"
              style={{
                left: activePage.bounds.minX,
                top: activePage.bounds.minY,
                width: activePage.bounds.width,
                height: activePage.bounds.height,
              }}
              dangerouslySetInnerHTML={{ __html: activeSvg }}
            />
          )}

          {activePage.frames.map((frame) => {
            const story = stories[frame.storyId];
            const label = story ? storyDisplayName(story) : frame.storyId;
            const isSelected = selectedFrameId === frame.id;
            const rect = viewportRef.current?.getBoundingClientRect();
            const screenMinX = frame.x * camera.zoom + camera.x;
            const screenMinY = frame.y * camera.zoom + camera.y;
            const screenMaxX = (frame.x + frame.w) * camera.zoom + camera.x;
            const screenMaxY = (frame.y + frame.h) * camera.zoom + camera.y;
            const inView =
              !rect ||
              (screenMaxX >= -300 &&
                screenMinX <= rect.width + 300 &&
                screenMaxY >= -300 &&
                screenMinY <= rect.height + 300);
            const isMounted = Boolean(mountedFrameIds[frame.id]);
            const isPaused = !inView;
            return (
              <div
                key={frame.id}
                className="static-canvas-frame-wrap"
                style={{
                  left: frame.x,
                  top: frame.y,
                  width: frame.w,
                  height: frame.h,
                  transform: frame.rotation ? `rotate(${frame.rotation}rad)` : undefined,
                }}
              >
                <div className="ic-card-wrap">
                  <div
                    className="ic-card-frame-header"
                    data-selected={isSelected ? 'true' : undefined}
                    style={{
                      width: frame.w * camera.zoom,
                      transform: `scale(${1 / camera.zoom})`,
                      pointerEvents: 'auto',
                    }}
                  >
                    <button
                      type="button"
                      className="ic-card-frame-title"
                      title={`${label} — double-click to expand`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedFrameId(frame.id);
                      }}
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        setExpandedItemId(frame.id);
                      }}
                    >
                      <BookmarkHollowIcon size={12} className="ic-icon-story" />
                      <span>{label}</span>
                    </button>
                    <div className="ic-card-frame-actions">
                      <button
                        type="button"
                        className="ic-card-action-btn"
                        title="Expand story"
                        aria-label={`Expand ${label}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedFrameId(frame.id);
                          setExpandedItemId(frame.id);
                        }}
                      >
                        <ExpandIcon size={12} />
                      </button>
                    </div>
                  </div>
                  <div className="ic-card-frame" data-selected={isSelected ? 'true' : undefined}>
                    <div className="ic-card-frame-body">
                      {isMounted && (
                        <iframe
                          title={label}
                          src={storyIframeSrc(frame.storyId)}
                          className={`ic-card-iframe${isPaused ? ' ic-card-iframe--paused' : ''}`}
                          loading="lazy"
                        />
                      )}
                      {(!isMounted || isPaused) && (
                        <div className="ic-iframe-placeholder">
                          <BookmarkHollowIcon size={20} className="ic-icon-story" />
                          <span className="ic-iframe-placeholder-title">{label}</span>
                          <span className="ic-iframe-placeholder-meta">
                            {Math.round(frame.w)} × {Math.round(frame.h)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {(activePage.specs ?? []).map((spec) => (
            <div
              key={spec.id}
              className="static-canvas-spec"
              style={{
                left: spec.x,
                top: spec.y,
                width: spec.w,
                height: spec.h,
                transform: spec.rotation ? `rotate(${spec.rotation}rad)` : undefined,
              }}
            >
              <div className="ic-card-wrap">
                <div
                  className="ic-card-frame-header"
                  style={{
                    width: spec.w * camera.zoom,
                    transform: `scale(${1 / camera.zoom})`,
                    pointerEvents: 'auto',
                  }}
                >
                  <button
                    type="button"
                    className="ic-card-frame-title"
                    title={spec.title}
                    onClick={(event) => {
                      event.stopPropagation();
                      setExpandedItemId(spec.id);
                    }}
                  >
                    <DocumentIcon size={13} className="ic-card-frame-icon" />
                    <span>{spec.title}</span>
                  </button>
                  <div className="ic-card-frame-actions">
                    <button
                      type="button"
                      className="ic-card-action-btn"
                      title="Expand spec"
                      aria-label={`Expand ${spec.title}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setExpandedItemId(spec.id);
                      }}
                    >
                      <ExpandIcon size={12} />
                    </button>
                  </div>
                </div>
                <div
                  className="ic-card-frame"
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    setExpandedItemId(spec.id);
                  }}
                >
                  <div className="ic-card-frame-body ic-card-frame-body--spec">
                    <h2 className="ic-spec-card-h1">{spec.title}</h2>
                    <div
                      className="ic-markdown-body"
                      dangerouslySetInnerHTML={{ __html: markdownToHtml(spec.markdown) }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}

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
          touch-action: none;
          user-select: none;
          -webkit-user-select: none;
          flex-direction: column;
          background: var(--ic-bg);
          color: var(--ic-text);
        }
        .static-canvas-empty {
          padding: 32px;
          color: var(--ic-text-muted);
        }
        .static-canvas-viewport {
          position: relative;
          flex: 1;
          overflow: hidden;
          cursor: grab;
          background-image: radial-gradient(var(--ic-border-strong) 1px, transparent 1px);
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
        .static-canvas-frame-wrap,
        .static-canvas-spec {
          position: absolute;
          z-index: 2;
          transform-origin: 0 0;
        }
        .static-canvas-svg {
          position: absolute;
          z-index: 1;
          pointer-events: none;
        }
        .static-canvas-pin {
          position: absolute;
          z-index: 5;
          width: 26px;
          height: 26px;
          border: 2px solid #ffffff;
          border-radius: 999px;
          background: var(--ic-accent);
          color: #ffffff;
          font: 600 12px/1 var(--ic-font-sans);
          cursor: pointer;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
        }
        .static-canvas-pin.is-resolved {
          background: var(--ic-text-muted);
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
          background: var(--ic-surface-elevated);
          color: var(--ic-text);
          border: 1px solid var(--ic-border);
          border-radius: var(--ic-radius-md);
          box-shadow: var(--ic-shadow-popover);
        }
        .static-canvas-popover-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 12px;
          border-bottom: 1px solid var(--ic-border);
          font-size: 12px;
          font-weight: 600;
          color: var(--ic-text-muted);
        }
        .static-canvas-close {
          border: 0;
          background: transparent;
          font-size: 18px;
          line-height: 1;
          color: var(--ic-text-muted);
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
