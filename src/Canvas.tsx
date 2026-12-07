import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { BookmarkHollowIcon, ExpandIcon } from '@storybook/icons';
import { CanvasComments, CommentTool, commentToolOverrides } from '@tldraw/commenting';
import { useSync } from '@tldraw/sync';
import { t } from 'ttag';
import {
  commentSchemaRecords,
  DEFAULT_EMBED_DEFINITIONS,
  DefaultContextMenu,
  DefaultContextMenuContent,
  defaultShapeUtils,
  EmbedShapeUtil,
  getUserPreferences,
  Group2d,
  HTMLContainer,
  inlineBase64AssetStore,
  loadSnapshot,
  Rectangle2d,
  Tldraw,
  TldrawUiMenuGroup,
  TldrawUiMenuItem,
  useEditor,
  useValue,
  type Editor,
  type TLEditorSnapshot,
  type TLEmbedShape,
  type TLEmbedDefinition,
  type TLShapeId,
} from 'tldraw';
import 'tldraw/tldraw.css';
import '@tldraw/commenting/commenting.css';
import './ui/canvas-shell.css';
import { EditorShellOverlay } from './editor/EditorShellOverlay.tsx';
import { ExpandSpecContext, SpecShapeUtil } from './editor/SpecShapeUtil.tsx';
import { preventBrowserPinch } from './pinch.ts';
import { isEmbeddableStory } from './story-catalog.ts';
import { themeTokensToStyle, useCanvasTheme, type CanvasColorMode } from './theme-bridge.ts';
export { canvasStoryParameters, canvasStoryTags } from './story-config.ts';

type StoryEntry = { id: string; title: string; name: string };
type CanvasSession = TLEditorSnapshot['session'];
type StoryIndex = {
  entries: Record<string, { title: string; name: string; type: string; tags?: string[] }>;
};

const frameSizePresets: { id: string; label: string; width: number; height: number }[] = [
  { id: 'mobile', label: 'Mobile · 390 × 844', width: 390, height: 844 },
  { id: 'tablet', label: 'Tablet · 768 × 1024', width: 768, height: 1024 },
  { id: 'desktop', label: 'Desktop · 1280 × 800', width: 1280, height: 800 },
];

const storybookOrigin = window.location.origin;
const storybookHost = new URL(storybookOrigin).host;
const localStorybookOrigins = new Set([
  storybookOrigin,
  'http://127.0.0.1:6006',
  'http://localhost:6006',
]);
const storybookHosts = [...new Set([storybookHost, '127.0.0.1:6006', 'localhost:6006'])];
const sessionStorageKey = 'stories-canvas-session-v1';

type PickerRequest = { mode: 'insert' | 'change'; shapeId?: TLShapeId } | null;

interface CanvasOverlayContextValue {
  stories: StoryEntry[];
  portalContainer: HTMLElement | null;
  status: { state: 'connected' | 'saving' | 'error'; message: string };
  themeMode: CanvasColorMode;
  pickerRequest: PickerRequest;
  onRequestPicker: (next: PickerRequest) => void;
  expandedShapeId: TLShapeId | null;
  onExpandShape: (shapeId: TLShapeId | null) => void;
}

const CanvasOverlayContext = createContext<CanvasOverlayContextValue>({
  stories: [],
  portalContainer: null,
  status: { state: 'connected', message: 'Connected' },
  themeMode: 'light',
  pickerRequest: null,
  onRequestPicker: () => {},
  expandedShapeId: null,
  onExpandShape: () => {},
});

function storyManagerHref(storyId: string) {
  const url = new URL('/', storybookOrigin);
  url.searchParams.set('path', `/story/${storyId}`);
  return url.href;
}

function isStoryEmbedUrl(url: string): boolean {
  return Boolean(storybookEmbed.toEmbedUrl(url));
}

function CanvasInFront() {
  const {
    stories,
    portalContainer,
    status,
    themeMode,
    pickerRequest,
    onRequestPicker,
    expandedShapeId,
    onExpandShape,
  } = useContext(CanvasOverlayContext);
  const user = getUserPreferences();
  return (
    <>
      <CanvasComments
        currentUserId={user.id}
        resolveAuthor={(id) =>
          id === 'canvas-agent'
            ? { name: 'Agent', color: '#0B41CD' }
            : id === user.id
              ? { name: user.name || 'Local reviewer', color: user.color ?? undefined }
              : undefined
        }
      />
      <EditorShellOverlay
        stories={stories}
        portalContainer={portalContainer}
        status={status}
        themeMode={themeMode}
        isStoryEmbed={isStoryEmbedUrl}
        storyUrl={storyUrl}
        storyManagerHref={storyManagerHref}
        storyDisplayName={storyDisplayName}
        pickerRequest={pickerRequest}
        onRequestPicker={onRequestPicker}
        expandedShapeId={expandedShapeId}
        onExpandShape={onExpandShape}
      />
    </>
  );
}

const canvasCommentTools = [
  CommentTool.configure({
    canModifyComment: () => true,
  }),
];

const IFRAME_MOUNT_MARGIN = 450;
const IFRAME_UNMOUNT_MARGIN = 1400;

let activeExpandStoryHandler: ((shapeId: TLShapeId) => void) | null = null;

function StoryEmbedFrame({ shape }: { shape: TLEmbedShape }) {
  const { stories, onExpandShape } = useContext(CanvasOverlayContext);
  const editor = useEditor();
  const [hasEntered, setHasEntered] = useState(false);

  const embedUrl = storybookEmbed.toEmbedUrl(shape.props.url);
  const storyId = embedUrl ? new URL(shape.props.url).searchParams.get('id') : null;
  const story = storyId ? stories.find((entry) => entry.id === storyId) : undefined;
  const name = story ? storyDisplayName(story) : (storyId ?? 'Story');

  const isSelected = useValue(
    'story selected',
    () => editor.getSelectedShapeIds().includes(shape.id),
    [editor, shape.id],
  );
  const isEditing = useValue('story editing', () => editor.getEditingShapeId() === shape.id, [
    editor,
    shape.id,
  ]);
  const isInteractingCanvas = useValue(
    'canvas moving',
    () =>
      editor.inputs.getIsDragging() ||
      editor.getCurrentToolId() === 'hand' ||
      editor.getCurrentToolId() === 'zoom',
    [editor],
  );

  // Viewport culling so off-screen story iframes stay paused while zoomed-out in-view frames stay visible.
  const visibility = useValue(
    'story viewport visibility',
    () => {
      const vp = editor.getViewportPageBounds();
      const bounds = editor.getShapePageBounds(shape.id);
      if (!bounds) return 'near' as const;
      const near =
        bounds.maxX >= vp.minX - IFRAME_MOUNT_MARGIN &&
        bounds.minX <= vp.maxX + IFRAME_MOUNT_MARGIN &&
        bounds.maxY >= vp.minY - IFRAME_MOUNT_MARGIN &&
        bounds.minY <= vp.maxY + IFRAME_MOUNT_MARGIN;
      if (near) return 'near' as const;
      const keepWarm =
        bounds.maxX >= vp.minX - IFRAME_UNMOUNT_MARGIN &&
        bounds.minX <= vp.maxX + IFRAME_UNMOUNT_MARGIN &&
        bounds.maxY >= vp.minY - IFRAME_UNMOUNT_MARGIN &&
        bounds.minY <= vp.maxY + IFRAME_UNMOUNT_MARGIN;
      return keepWarm ? ('warm' as const) : ('far' as const);
    },
    [editor, shape.id],
  );

  useEffect(() => {
    if (visibility === 'near') setHasEntered(true);
  }, [visibility]);

  const isMounted = Boolean(embedUrl) && hasEntered;
  const isPaused = visibility === 'far';

  return (
    <HTMLContainer
      style={{
        width: shape.props.w,
        height: shape.props.h,
        pointerEvents: 'none',
        overflow: 'visible',
      }}
    >
      <div className="sc-card-wrap" data-sc-shape-id={shape.id}>
        <div
          className="sc-card-frame-header"
          data-selected={isSelected ? 'true' : undefined}
          style={{
            width: `calc(var(--tl-zoom) * ${shape.props.w}px)`,
            transform: 'scale(var(--tl-scale))',
          }}
        >
          <div className="sc-card-frame-title" title={name}>
            <BookmarkHollowIcon size={12} className="sc-icon-story" />
            <span>{name}</span>
          </div>
          <div className="sc-card-frame-actions">
            <button
              type="button"
              className="sc-card-action-btn"
              title={t`Expand story`}
              aria-label={t`Expand ${name}`}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                editor.select(shape.id);
                onExpandShape(shape.id);
              }}
            >
              <ExpandIcon size={12} />
            </button>
          </div>
        </div>

        <div className="sc-card-frame" data-selected={isSelected ? 'true' : undefined}>
          <div className="sc-card-frame-body">
            {isMounted && embedUrl && (
              <iframe
                title={name}
                src={embedUrl}
                loading="lazy"
                className={`sc-card-iframe${isPaused ? ' sc-card-iframe--paused' : ''}`}
                style={{
                  pointerEvents: isEditing && !isInteractingCanvas ? 'auto' : 'none',
                }}
              />
            )}
            {(!isMounted || isPaused) && (
              <div className="sc-iframe-placeholder">
                <BookmarkHollowIcon size={20} className="sc-icon-story" />
                <span className="sc-iframe-placeholder-title">{name}</span>
                <span className="sc-iframe-placeholder-meta">
                  {Math.round(shape.props.w)} × {Math.round(shape.props.h)}
                  {isMounted ? t` · Paused off-screen` : t` · Loads when in view`}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </HTMLContainer>
  );
}

class StoryEmbedShapeUtil extends EmbedShapeUtil {
  override getGeometry(shape: TLEmbedShape) {
    if (!storybookEmbed.toEmbedUrl(shape.props.url)) {
      return super.getGeometry(shape);
    }
    const zoom = Math.max(0.1, this.editor.getEfficientZoomLevel());
    const headerH = 28 / zoom;
    return new Group2d({
      children: [
        new Rectangle2d({
          width: shape.props.w,
          height: shape.props.h,
          isFilled: true,
        }),
        new Rectangle2d({
          x: 0,
          y: -headerH,
          width: shape.props.w,
          height: headerH,
          isFilled: true,
          isLabel: true,
        }),
      ],
    });
  }

  override onDoubleClick(shape: TLEmbedShape) {
    if (storybookEmbed.toEmbedUrl(shape.props.url)) {
      const local = this.editor.getPointInShapeSpace(
        shape,
        this.editor.inputs.getCurrentPagePoint(),
      );
      if (local.y < 0 && activeExpandStoryHandler) {
        activeExpandStoryHandler(shape.id);
        return;
      }
    }
    return super.onDoubleClick?.(shape);
  }

  override component(shape: TLEmbedShape) {
    if (storybookEmbed.toEmbedUrl(shape.props.url)) {
      return <StoryEmbedFrame shape={shape} />;
    }
    return super.component(shape);
  }
}

function CanvasContextMenu() {
  const editor = useEditor();
  const { onRequestPicker } = useContext(CanvasOverlayContext);
  const hasStorySelection = useValue(
    'selected story embed',
    () =>
      editor
        .getSelectedShapes()
        .some((shape) => shape.type === 'embed' && storybookEmbed.toEmbedUrl(shape.props.url)),
    [editor],
  );
  const storyToEdit = useValue(
    'story frame to edit',
    () => {
      const shape = editor.getOnlySelectedShape();
      return shape?.type === 'embed' && storybookEmbed.toEmbedUrl(shape.props.url) ? shape : null;
    },
    [editor],
  );
  return (
    <DefaultContextMenu>
      <DefaultContextMenuContent />
      {storyToEdit && (
        <TldrawUiMenuGroup id="story-frame-edit">
          <TldrawUiMenuItem
            id="story-edit"
            label="story-edit.change"
            onSelect={() => {
              const shape = editor.getOnlySelectedShape();
              if (shape?.type !== 'embed' || !storybookEmbed.toEmbedUrl(shape.props.url)) return;
              onRequestPicker({ mode: 'change', shapeId: shape.id });
            }}
          />
          <TldrawUiMenuItem
            id="story-open-storybook"
            label="story-edit.open-storybook"
            onSelect={() => {
              const id = new URL(storyToEdit.props.url).searchParams.get('id');
              if (!id) return;
              window.open(storyManagerHref(id), '_top', 'noopener,noreferrer');
            }}
          />
          <TldrawUiMenuItem
            id="story-open-isolation"
            label="story-edit.open-isolation"
            onSelect={() => {
              const id = new URL(storyToEdit.props.url).searchParams.get('id');
              if (!id) return;
              window.open(storyUrl(id), '_blank', 'noopener,noreferrer');
            }}
          />
        </TldrawUiMenuGroup>
      )}
      {hasStorySelection && (
        <TldrawUiMenuGroup id="story-frame-size">
          {frameSizePresets.map((preset) => (
            <TldrawUiMenuItem
              key={preset.id}
              id={`story-frame-${preset.id}`}
              label={`story-frame.${preset.id}`}
              onSelect={() => {
                for (const shape of editor.getSelectedShapes()) {
                  if (shape.type === 'embed' && storybookEmbed.toEmbedUrl(shape.props.url)) {
                    editor.updateShape({
                      id: shape.id,
                      type: 'embed',
                      props: { w: preset.width, h: preset.height },
                    });
                  }
                }
              }}
            />
          ))}
        </TldrawUiMenuGroup>
      )}
    </DefaultContextMenu>
  );
}

const canvasComponents = {
  InFrontOfTheCanvas: CanvasInFront,
  ContextMenu: CanvasContextMenu,
  MainMenu: null,
  PageMenu: null,
  NavigationPanel: null,
  StylePanel: null,
  Toolbar: null,
  QuickActions: null,
  ActionsMenu: null,
  HelpMenu: null,
  ZoomMenu: null,
  SharePanel: null,
  RichTextToolbar: null,
};
const canvasOverrides = [
  commentToolOverrides,
  {
    translations: {
      en: {
        'tool.add-story': 'Add story',
        'story-edit.change': 'Change story',
        'story-edit.open-storybook': 'Open in Storybook',
        'story-edit.open-isolation': 'Open in isolation mode',
        'story-frame.mobile': 'Mobile · 390 × 844',
        'story-frame.tablet': 'Tablet · 768 × 1024',
        'story-frame.desktop': 'Desktop · 1280 × 800',
      },
    },
  },
];

const storybookEmbed: TLEmbedDefinition = {
  type: 'prototype-storybook',
  title: 'Prototype story',
  hostnames: storybookHosts,
  width: 1100,
  height: 760,
  minWidth: 320,
  minHeight: 320,
  doesResize: true,
  embedOnPaste: false,
  toEmbedUrl(url) {
    try {
      const parsed = new URL(url);
      const storyId = parsed.searchParams.get('id');
      if (
        localStorybookOrigins.has(parsed.origin) &&
        parsed.pathname === '/iframe.html' &&
        storyId &&
        /^[a-z0-9-]+$/.test(storyId)
      ) {
        const embedUrl = new URL(
          `${parsed.pathname}${parsed.search}${parsed.hash}`,
          storybookOrigin,
        );
        embedUrl.searchParams.set('canvasEmbed', 'true');
        return embedUrl.href;
      }
    } catch {
      return undefined;
    }
    return undefined;
  },
  fromEmbedUrl(url) {
    return this.toEmbedUrl(url);
  },
};

const canvasShapeUtils = [
  StoryEmbedShapeUtil.configure({
    embedDefinitions: [...DEFAULT_EMBED_DEFINITIONS, storybookEmbed],
  }),
  SpecShapeUtil,
];

const syncShapeUtils = [
  ...defaultShapeUtils.filter((util) => util.type !== 'embed'),
  ...canvasShapeUtils,
];

function storyUrl(storyId: string) {
  const url = new URL('/iframe.html', storybookOrigin);
  url.searchParams.set('id', storyId);
  url.searchParams.set('viewMode', 'story');
  return url.href;
}

function storyDisplayName(story: StoryEntry) {
  const title = story.title.includes('/')
    ? story.title.slice(story.title.indexOf('/') + 1)
    : story.title;
  return `${title.split('/').join(' · ')} — ${story.name}`;
}

export function CanvasRoute() {
  const [stories, setStories] = useState<StoryEntry[]>([]);
  const [session, setSession] = useState<CanvasSession | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const theme = useCanvasTheme();

  useEffect(() => preventBrowserPinch(window.document), []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [indexResponse, statusResponse] = await Promise.all([
          fetch(`${storybookOrigin}/index.json`),
          fetch('/__canvas/status'),
        ]);
        if (!statusResponse.ok) {
          const status = (await statusResponse.json()) as { error?: string };
          throw new Error(status.error || 'Could not connect to Canvas collaboration.');
        }
        if (!indexResponse.ok) throw new Error('Could not load the Storybook catalog.');
        const index = (await indexResponse.json()) as StoryIndex;
        const savedSession = localStorage.getItem(sessionStorageKey);
        let sessionSnapshot: CanvasSession | null = null;
        if (savedSession) {
          try {
            const parsedSession: unknown = JSON.parse(savedSession);
            if (parsedSession && typeof parsedSession === 'object') {
              sessionSnapshot = parsedSession as CanvasSession;
            }
          } catch {
            localStorage.removeItem(sessionStorageKey);
          }
        }
        const currentStoryId = new URLSearchParams(window.location.search).get('id');
        const excluded = currentStoryId ? new Set([currentStoryId]) : undefined;
        const availableStories = Object.entries(index.entries)
          .filter((entry) => isEmbeddableStory(entry, excluded))
          .map(([id, entry]) => ({ id, title: entry.title, name: entry.name }));
        if (!availableStories.length) throw new Error('Storybook has no available stories.');
        if (!active) return;
        setStories(availableStories);
        setSession(sessionSnapshot);
        setReady(true);
      } catch (reason) {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : 'Could not load the canvas.');
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (error)
    return (
      <main
        className="sc-shell canvas-error"
        data-theme={theme.mode}
        role="alert"
        style={themeTokensToStyle(theme)}
      >
        {error}
      </main>
    );
  if (!ready)
    return (
      <main
        className="sc-shell canvas-loading"
        data-theme={theme.mode}
        role="status"
        style={themeTokensToStyle(theme)}
      >
        Loading canvas and stories…
      </main>
    );
  return <CanvasWorkspace stories={stories} session={session} />;
}

function CanvasWorkspace({
  stories,
  session,
}: {
  stories: StoryEntry[];
  session: CanvasSession | null;
}) {
  const theme = useCanvasTheme();
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);
  const [pickerRequest, setPickerRequest] = useState<PickerRequest>(null);
  const [expandedShapeId, setExpandedShapeId] = useState<TLShapeId | null>(null);

  useEffect(() => {
    activeExpandStoryHandler = (shapeId) => setExpandedShapeId(shapeId);
    return () => {
      activeExpandStoryHandler = null;
    };
  }, []);
  const [editorReady, setEditorReady] = useState(false);
  const [saveState, setSaveState] = useState<'connected' | 'saving' | 'error'>('saving');
  const [saveMessage, setSaveMessage] = useState('Connecting');
  const editorRef = useRef<Editor | null>(null);
  const socketUrl = new URL('/__canvas/sync', storybookOrigin);
  socketUrl.protocol = socketUrl.protocol === 'https:' ? 'wss:' : 'ws:';
  const store = useSync({
    uri: socketUrl.href,
    records: commentSchemaRecords,
    shapeUtils: syncShapeUtils,
    assets: inlineBase64AssetStore,
  });

  function onMount(editor: Editor) {
    editorRef.current = editor;
    if (session) {
      loadSnapshot(editor.store, { session });
    } else {
      const pages = editor.getPages();
      const pagesWithStories = pages.filter((page) =>
        [...editor.getPageShapeIds(page)].some(
          (shapeId) => editor.getShape(shapeId)?.type === 'embed',
        ),
      );
      for (const page of pagesWithStories) {
        editor.setCurrentPage(page.id);
        editor.zoomToFit({ animation: { duration: 0 } });
      }
      const pageWithStory =
        pagesWithStories.find((page) => page.name === 'Pages') ?? pagesWithStories[0];
      if (pageWithStory) {
        editor.setCurrentPage(pageWithStory.id);
      }
    }
    setEditorReady(true);
  }

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !editorReady) return;
    const saveSession = () => {
      try {
        localStorage.setItem(sessionStorageKey, JSON.stringify(editor.getSnapshot().session));
      } catch {
        setSaveState('error');
        setSaveMessage('Could not save your canvas view');
      }
    };
    const unsubscribeSession = editor.store.listen(saveSession, {
      source: 'all',
      scope: 'session',
    });
    saveSession();
    return () => {
      unsubscribeSession();
    };
  }, [editorReady]);

  useEffect(() => {
    let active = true;
    async function checkStatus() {
      try {
        const response = await fetch('/__canvas/status');
        const status = (await response.json()) as { state?: string; error?: string };
        if (!response.ok || status.state === 'error')
          throw new Error(status.error || 'Could not save the Canvas board.');
        if (active) {
          setSaveState(status.state === 'saving' ? 'saving' : 'connected');
          setSaveMessage(status.state === 'saving' ? 'Saving' : 'Connected');
        }
      } catch (reason) {
        if (active) {
          setSaveState('error');
          setSaveMessage(
            `Could not save: ${reason instanceof Error ? reason.message : 'Connection failed'}`,
          );
        }
      }
    }
    void checkStatus();
    const timer = window.setInterval(() => void checkStatus(), 1500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const status: { state: 'connected' | 'saving' | 'error'; message: string } =
    store.status === 'error'
      ? { state: 'error', message: `Could not connect: ${store.error.message}` }
      : store.status === 'synced-remote' && store.connectionStatus === 'offline'
        ? { state: 'error', message: 'Could not connect: Canvas is offline.' }
        : { state: saveState, message: saveMessage };

  return (
    <div
      ref={setPortalContainer}
      className="canvas-root sc-shell sb-unstyled"
      data-theme={theme.mode}
      style={themeTokensToStyle(theme)}
    >
      <ExpandSpecContext.Provider value={(shapeId) => setExpandedShapeId(shapeId)}>
        <CanvasOverlayContext.Provider
          value={{
            stories,
            portalContainer,
            status,
            themeMode: theme.mode,
            pickerRequest,
            onRequestPicker: setPickerRequest,
            expandedShapeId,
            onExpandShape: setExpandedShapeId,
          }}
        >
          <Tldraw
            store={store}
            shapeUtils={canvasShapeUtils}
            tools={canvasCommentTools}
            overrides={canvasOverrides}
            components={canvasComponents}
            options={{ zoomToFitPadding: 220 }}
            onMount={onMount}
          />
        </CanvasOverlayContext.Provider>
      </ExpandSpecContext.Provider>
      <style>{`
        html,
        body,
        #root {
          width: 100%;
          height: 100%;
          overflow: hidden;
        }
        .canvas-root {
          position: fixed;
          inset: 0;
        }
        .canvas-save-error {
          position: fixed;
          z-index: 1000;
          right: 12px;
          bottom: 64px;
          padding: 8px 12px;
          border-radius: 4px;
          background: #fff;
          color: #9c1b2e;
        }
        .canvas-story-label {
          position: absolute;
          bottom: 100%;
          left: 0;
          overflow: hidden;
          padding-bottom: 6px;
          color: var(--tl-color-text-3);
          font-family: inherit;
          font-size: 13px;
          font-weight: 500;
          text-overflow: ellipsis;
          transform: scale(var(--tl-scale));
          transform-origin: left bottom;
          white-space: nowrap;
          pointer-events: none;
        }
        .canvas-root .canvas-story-options {
          z-index: calc(var(--tl-layer-canvas-overlays) + 1);
        }
        .canvas-root .tlui-dialog__content:has(.canvas-story-picker-body) {
          width: min(520px, calc(100vw - 32px));
          min-width: 0;
        }
        .canvas-root .canvas-story-picker-body {
          width: 100%;
          padding: 16px;
        }
        .canvas-root .canvas-story-picker-label {
          display: block;
          margin-bottom: 8px;
          font-size: 12px;
          font-weight: 600;
        }
        .canvas-root .canvas-story-picker-body .tlui-select,
        .canvas-root .canvas-story-picker-body .tlui-select__trigger {
          width: 100%;
          min-width: 0;
        }
        .canvas-root .canvas-story-picker-body .tlui-select__trigger {
          min-height: 40px;
          border: 1px solid var(--tl-color-text-3);
          border-radius: 4px;
          justify-content: space-between;
          background: var(--tl-color-panel);
        }
        .canvas-root .canvas-story-picker-footer {
          display: flex;
          flex-direction: row;
          wipickerRequest,
            onRequestPicker: setPickerRequest,
            dth: 100%;
          justify-content: flex-end;
          gap: 8px;
          padding: 12px 16px 16px;
        }
        .storybook-tool-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 20px;
          height: 20px;
        }
        .storybook-tool-icon path {
          fill: none;
          stroke: currentColor;
          stroke-width: 0.65;
          stroke-linejoin: round;
        }
        .canvas-error,
        .canvas-loading {
          padding: 32px;
          font: inherit;
        }
        .canvas-error {
          color: #9c1b2e;
        }
      `}</style>
    </div>
  );
}
