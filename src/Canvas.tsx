import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { BookmarkHollowIcon, ExpandIcon } from '@storybook/icons';
import {
  CanvasComments,
  Avatar,
  commentsHidden,
  CommentTool,
  commentToolOverrides,
  focusThread,
  getLiveCommentThreads,
  getLiveComments,
  openThreadId,
  startCommentAt,
} from '@tldraw/commenting';
import { useSync } from '@tldraw/sync';
import { t } from 'ttag';
import {
  atom,
  commentSchemaRecords,
  DEFAULT_EMBED_DEFINITIONS,
  DefaultContextMenu,
  defaultShapeUtils,
  EmbedShapeUtil,
  getDefaultUserPresence,
  Group2d,
  HTMLContainer,
  loadSnapshot,
  Rectangle2d,
  Tldraw,
  TldrawUiMenuActionItem,
  TldrawUiMenuGroup,
  TldrawUiMenuItem,
  TldrawUiMenuSubmenu,
  useEditor,
  useValue,
  type Editor,
  type TLAssetStore,
  type TLEditorSnapshot,
  type TLEmbedShape,
  type TLEmbedDefinition,
  type TLPageId,
  type TLComment,
  type TLCommentThread,
  type TLShapeId,
} from 'tldraw';
import 'tldraw/tldraw.css';
import '@tldraw/commenting/commenting.css';
import './ui/canvas-shell.css';
import { createCommentReadState } from './comment-read-state.ts';
import { createCursorPresenceController } from './cursor-presence.ts';
import { buildCanvasDeepLink, readCurrentDeepLink, resolveShareBaseUrl } from './deep-link.ts';
import { EditorShellOverlay } from './editor/EditorShellOverlay.tsx';
import { ExpandSpecContext, SpecShapeUtil } from './editor/SpecShapeUtil.tsx';
import {
  computeIframePoolStates,
  quantizeViewportKey,
  type IframeBounds,
  type IframeMountState,
} from './iframe-pool.ts';
import { preventBrowserPinch } from './pinch.ts';
import { isEmbeddableStory, parseStoryIdFromUrl, storyEmbedUrl } from './story-catalog.ts';
import { themeTokensToStyle, useCanvasTheme, type CanvasColorMode } from './theme-bridge.ts';
import { useViewportPresets } from './viewport-presets.ts';
export { canvasStoryParameters, canvasStoryTags } from './story-config.ts';

type StoryEntry = { id: string; title: string; name: string };
type CanvasSession = TLEditorSnapshot['session'];
type StoryIndex = {
  entries: Record<string, { title: string; name: string; type: string; tags?: string[] }>;
};

const iframePoolStatesAtom = atom<Map<string, IframeMountState>>('iframePoolStates', new Map());

const storybookOrigin = window.location.origin;
const storybookHost = new URL(storybookOrigin).host;
const localStorybookOrigins = new Set([
  storybookOrigin,
  'http://127.0.0.1:6006',
  'http://localhost:6006',
]);
const storybookHosts = [...new Set([storybookHost, '127.0.0.1:6006', 'localhost:6006'])];
const sessionStorageKey = 'infinite-canvas-session-v1';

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
  boardId: string | null;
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
  boardId: null,
});

const CommentUnreadContext = createContext<(id: string) => boolean>(() => false);

function CanvasPinContent({
  thread,
  comments,
}: {
  thread: TLCommentThread;
  comments: TLComment[];
}) {
  const isUnread = useContext(CommentUnreadContext);
  const editor = useEditor();
  const user = useValue('pin user preferences', () => editor.user.getUserPreferences(), [editor]);
  const name =
    thread.createdBy === user.id
      ? user.name || 'You'
      : thread.createdBy === 'canvas-agent'
        ? 'Agent'
        : 'Someone';
  return (
    <span
      className={
        comments.some((comment) => isUnread(comment.id)) ? 'ic-comment-pin-unread' : undefined
      }
    >
      <Avatar
        author={{
          name,
          color:
            thread.createdBy === user.id
              ? (user.color ?? undefined)
              : thread.createdBy === 'canvas-agent'
                ? '#0B41CD'
                : undefined,
        }}
      />
    </span>
  );
}

function storyManagerHref(storyId: string) {
  const url = new URL('/', storybookOrigin);
  url.searchParams.set('path', `/story/${storyId}`);
  return url.href;
}

function isStoryEmbedUrl(url: string): boolean {
  return Boolean(storybookEmbed.toEmbedUrl(url));
}

function IframePoolController() {
  const editor = useEditor();
  const lastActiveRef = useRef<Map<string, number>>(new Map());
  const tickRef = useRef(0);
  const hasMountedOnceRef = useRef(false);

  // Quantized viewport key avoids recalculating on sub-pixel pan jitter.
  const viewportKey = useValue(
    'iframe pool viewport key',
    () => quantizeViewportKey(editor.getViewportPageBounds(), editor.getZoomLevel()),
    [editor],
  );
  const pageId = useValue('iframe pool page', () => editor.getCurrentPageId(), [editor]);
  const selectedKey = useValue(
    'iframe pool selected',
    () => editor.getSelectedShapeIds().join(','),
    [editor],
  );
  const editingId = useValue('iframe pool editing', () => editor.getEditingShapeId(), [editor]);
  const storyCountKey = useValue(
    'iframe pool stories',
    () => {
      let count = 0;
      for (const id of editor.getCurrentPageShapeIds()) {
        const s = editor.getShape(id);
        if (s?.type === 'embed' && storybookEmbed.toEmbedUrl(s.props.url)) count += 1;
      }
      return count;
    },
    [editor],
  );

  useEffect(() => {
    const recompute = (deferNewMounts: boolean) => {
      const items: IframeBounds[] = [];
      for (const id of editor.getCurrentPageShapeIds()) {
        const shape = editor.getShape(id);
        if (shape?.type !== 'embed' || !storybookEmbed.toEmbedUrl(shape.props.url)) continue;
        const bounds = editor.getShapePageBounds(shape.id);
        if (!bounds) continue;
        items.push({
          id: shape.id,
          minX: bounds.minX,
          minY: bounds.minY,
          maxX: bounds.maxX,
          maxY: bounds.maxY,
        });
      }
      const vp = editor.getViewportPageBounds();
      const zoom = editor.getZoomLevel();
      const selectedIds = new Set(editor.getSelectedShapeIds());
      const next = computeIframePoolStates(items, vp, zoom, {
        selectedIds,
        editingId,
        lastActiveAt: lastActiveRef.current,
        deferNewMounts,
      });
      tickRef.current += 1;
      const nowTick = tickRef.current;
      for (const [id, state] of next.entries()) {
        if (state === 'live') lastActiveRef.current.set(id, nowTick);
      }
      iframePoolStatesAtom.set(next);
    };

    if (!hasMountedOnceRef.current) {
      hasMountedOnceRef.current = true;
      recompute(false);
      return undefined;
    }

    // Immediately resume any warm frames entering the viewport (zero reload),
    // and wait briefly for camera pan/zoom to settle before mounting brand-new iframes.
    recompute(true);
    const settleTimer = window.setTimeout(() => recompute(false), 140);
    return () => window.clearTimeout(settleTimer);
  }, [editor, viewportKey, pageId, selectedKey, editingId, storyCountKey]);

  return null;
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
    boardId,
  } = useContext(CanvasOverlayContext);
  const editor = useEditor();
  const user = useValue('overlay user preferences', () => editor.user.getUserPreferences(), [
    editor,
  ]);
  const [readState, setReadState] = useState<ReturnType<typeof createCommentReadState> | null>(
    null,
  );
  const [readRevision, setReadRevision] = useState(0);
  useEffect(() => {
    if (!boardId) return;
    let storage: Storage | null = null;
    try {
      storage = window.localStorage;
    } catch {
      storage = null;
    }
    const state = createCommentReadState(storage, boardId, user.id);
    state.initialize(getLiveComments(editor));
    setReadState(state);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key.startsWith(state.storagePrefix))
        setReadRevision((revision) => revision + 1);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [boardId, editor, user.id]);
  const isCommentUnread = useCallback(
    (commentId: string) => {
      const comment = getLiveComments(editor).find((item) => item.id === commentId);
      return Boolean(readState && comment && readState.isUnread(comment));
    },
    [editor, readState, readRevision],
  );
  const markCommentsRead = useCallback(
    (commentIds: string[]) => {
      readState?.markRead(commentIds);
      setReadRevision((revision) => revision + 1);
    },
    [readState],
  );
  return (
    <CommentUnreadContext.Provider value={isCommentUnread}>
      <IframePoolController />
      <CanvasComments
        currentUserId={user.id}
        isCommentUnread={isCommentUnread}
        onCommentsRead={markCommentsRead}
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
        isCommentUnread={isCommentUnread}
      />
    </CommentUnreadContext.Provider>
  );
}

const canvasCommentTools = [
  CommentTool.configure({
    canModifyComment: () => true,
    components: { PinContent: CanvasPinContent },
  }),
];

function StoryEmbedFrame({ shape }: { shape: TLEmbedShape }) {
  const { stories, onExpandShape } = useContext(CanvasOverlayContext);
  const editor = useEditor();

  const embedUrl = storybookEmbed.toEmbedUrl(shape.props.url);
  const storyId = embedUrl ? parseStoryIdFromUrl(shape.props.url) : null;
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

  const mountState = useValue(
    'story pool state',
    () => iframePoolStatesAtom.get().get(shape.id) ?? 'unmounted',
    [shape.id],
  );

  const isMounted = Boolean(embedUrl) && mountState !== 'unmounted';
  const isPaused = mountState === 'warm';

  return (
    <HTMLContainer
      style={{
        width: shape.props.w,
        height: shape.props.h,
        pointerEvents: 'none',
        overflow: 'visible',
      }}
    >
      <div className="ic-card-wrap" data-ic-shape-id={shape.id}>
        <div
          className="ic-card-frame-header"
          data-selected={isSelected ? 'true' : undefined}
          style={{
            width: `calc(var(--tl-zoom) * ${shape.props.w}px)`,
            transform: 'scale(var(--tl-scale))',
          }}
        >
          <div className="ic-card-frame-title" title={name}>
            <BookmarkHollowIcon size={12} className="ic-icon-story" />
            <span>{name}</span>
          </div>
          <div className="ic-card-frame-actions">
            <button
              type="button"
              className="ic-card-action-btn"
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

        <div className="ic-card-frame" data-selected={isSelected ? 'true' : undefined}>
          <div className="ic-card-frame-body">
            {isMounted && embedUrl && (
              <iframe
                title={name}
                src={embedUrl}
                loading="lazy"
                className={`ic-card-iframe${isPaused ? ' ic-card-iframe--paused' : ''}`}
                style={{
                  pointerEvents: isEditing && !isInteractingCanvas ? 'auto' : 'none',
                }}
              />
            )}
            {(!isMounted || isPaused) && (
              <div className="ic-iframe-placeholder">
                <BookmarkHollowIcon size={20} className="ic-icon-story" />
                <span className="ic-iframe-placeholder-title">{name}</span>
                <span className="ic-iframe-placeholder-meta">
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
  override canCull(shape: TLEmbedShape) {
    if (storybookEmbed.toEmbedUrl(shape.props.url)) {
      // Prevent tldraw from unmounting warm/live story frames when panning off-screen,
      // so returning to a frame resumes instantaneously without reloading its iframe.
      return (iframePoolStatesAtom.get().get(shape.id) ?? 'unmounted') === 'unmounted';
    }
    return super.canCull(shape);
  }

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

  override component(shape: TLEmbedShape) {
    if (storybookEmbed.toEmbedUrl(shape.props.url)) {
      return <StoryEmbedFrame shape={shape} />;
    }
    return super.component(shape);
  }
}

function CanvasContextMenu() {
  const editor = useEditor();
  const { onRequestPicker, onExpandShape } = useContext(CanvasOverlayContext);
  const viewportPresets = useViewportPresets();

  const selectedIds = useValue('context selected ids', () => editor.getSelectedShapeIds(), [
    editor,
  ]);
  const hasSelection = selectedIds.length > 0;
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
  const specToEdit = useValue(
    'spec card to edit',
    () => {
      const shape = editor.getOnlySelectedShape();
      return shape && (shape.type as string) === 'spec' ? shape : null;
    },
    [editor],
  );
  const otherPages = useValue(
    'other pages',
    () => {
      const current = editor.getCurrentPageId();
      return editor.getPages().filter((page) => page.id !== current);
    },
    [editor],
  );

  const copySelectionLink = () => {
    const url = buildCanvasDeepLink(resolveShareBaseUrl(), {
      pageId: editor.getCurrentPageId(),
      shapeIds: selectedIds.length > 0 ? selectedIds : undefined,
    });
    void navigator.clipboard?.writeText(url);
  };

  return (
    <DefaultContextMenu>
      <TldrawUiMenuGroup id="context-quick">
        <TldrawUiMenuItem
          id="copy-deep-link"
          label={hasSelection ? t`Copy link` : t`Copy link to page`}
          onSelect={copySelectionLink}
        />
        <TldrawUiMenuItem
          id="comment-here"
          label={t`Comment`}
          onSelect={() => startCommentAt(editor, editor.inputs.getCurrentPagePoint())}
        />
      </TldrawUiMenuGroup>

      {(storyToEdit || specToEdit || hasStorySelection) && (
        <TldrawUiMenuGroup id="context-card">
          {storyToEdit && (
            <>
              <TldrawUiMenuItem
                id="story-expand"
                label={t`Expand story`}
                onSelect={() => onExpandShape(storyToEdit.id)}
              />
              <TldrawUiMenuItem
                id="story-edit"
                label={t`Change story…`}
                onSelect={() => onRequestPicker({ mode: 'change', shapeId: storyToEdit.id })}
              />
              <TldrawUiMenuItem
                id="story-open-storybook"
                label={t`Open in Storybook`}
                onSelect={() => {
                  const id = parseStoryIdFromUrl(storyToEdit.props.url);
                  if (!id) return;
                  window.open(storyManagerHref(id), '_top', 'noopener,noreferrer');
                }}
              />
              <TldrawUiMenuItem
                id="story-open-isolation"
                label={t`Open in isolation mode`}
                onSelect={() => {
                  const id = parseStoryIdFromUrl(storyToEdit.props.url);
                  if (!id) return;
                  window.open(storyUrl(id), '_blank', 'noopener,noreferrer');
                }}
              />
            </>
          )}
          {specToEdit && (
            <TldrawUiMenuItem
              id="spec-expand"
              label={t`Expand & edit spec`}
              onSelect={() => onExpandShape(specToEdit.id)}
            />
          )}
          {hasStorySelection && (
            <TldrawUiMenuSubmenu id="story-viewport-submenu" label={t`Viewport`}>
              {viewportPresets.map((preset) => (
                <TldrawUiMenuItem
                  key={preset.id}
                  id={`story-frame-${preset.id}`}
                  label={`${preset.label} · ${preset.width}×${preset.height}`}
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
            </TldrawUiMenuSubmenu>
          )}
        </TldrawUiMenuGroup>
      )}

      <TldrawUiMenuGroup id="context-clipboard">
        {hasSelection && <TldrawUiMenuActionItem actionId="cut" />}
        {hasSelection && <TldrawUiMenuActionItem actionId="copy" />}
        <TldrawUiMenuActionItem actionId="paste" />
        {hasSelection && <TldrawUiMenuActionItem actionId="duplicate" />}
        {!hasSelection && <TldrawUiMenuActionItem actionId="select-all" />}
      </TldrawUiMenuGroup>

      {hasSelection && (
        <TldrawUiMenuGroup id="context-arrange">
          <TldrawUiMenuSubmenu id="context-arrange-sub" label={t`Arrange`}>
            <TldrawUiMenuActionItem actionId="bring-to-front" />
            <TldrawUiMenuActionItem actionId="bring-forward" />
            <TldrawUiMenuActionItem actionId="send-backward" />
            <TldrawUiMenuActionItem actionId="send-to-back" />
            <TldrawUiMenuActionItem actionId="group" />
            <TldrawUiMenuActionItem actionId="ungroup" />
            <TldrawUiMenuActionItem actionId="toggle-lock" />
          </TldrawUiMenuSubmenu>
          {otherPages.length > 0 && (
            <TldrawUiMenuSubmenu id="context-move-page" label={t`Move to page`}>
              {otherPages.map((page) => (
                <TldrawUiMenuItem
                  key={page.id}
                  id={`move-to-${page.id}`}
                  label={page.name}
                  onSelect={() => {
                    editor.moveShapesToPage(editor.getSelectedShapeIds(), page.id);
                  }}
                />
              ))}
            </TldrawUiMenuSubmenu>
          )}
          <TldrawUiMenuSubmenu id="context-export-sub" label={t`Export`}>
            <TldrawUiMenuActionItem actionId="copy-as-png" />
            <TldrawUiMenuActionItem actionId="copy-as-svg" />
            <TldrawUiMenuActionItem actionId="export-as-png" />
            <TldrawUiMenuActionItem actionId="export-as-svg" />
          </TldrawUiMenuSubmenu>
        </TldrawUiMenuGroup>
      )}

      {hasSelection && (
        <TldrawUiMenuGroup id="context-delete">
          <TldrawUiMenuActionItem actionId="delete" />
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
      const isRelative = url.startsWith('/');
      const parsed = new URL(url, storybookOrigin);
      const storyId = parsed.searchParams.get('id');
      if (
        (isRelative || localStorybookOrigins.has(parsed.origin)) &&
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
  return storyEmbedUrl(storyId);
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
        className="ic-shell canvas-error"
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
        className="ic-shell canvas-loading"
        data-theme={theme.mode}
        role="status"
        style={themeTokensToStyle(theme)}
      >
        Loading canvas and stories…
      </main>
    );
  return <CanvasWorkspace stories={stories} session={session} />;
}

const GENERIC_UPLOAD_NAMES = new Set([
  'tldrawfile',
  'image',
  'blob',
  'file',
  'asset',
  'untitled',
  'pasted-image',
]);

async function shortSha256(file: File): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 8);
  }
  return Math.random().toString(36).slice(2, 10);
}

const canvasAssetStore: TLAssetStore = {
  async upload(_asset, file) {
    const rawName = file.name || 'image.png';
    const dot = rawName.lastIndexOf('.');
    const ext = dot > 0 ? rawName.slice(dot).toLowerCase() : '.png';
    const stem = (dot > 0 ? rawName.slice(0, dot) : rawName)
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    const hash = await shortSha256(file);
    const prefix = file.type.startsWith('video/') ? 'vid' : 'img';
    const fileName =
      stem && !GENERIC_UPLOAD_NAMES.has(stem) ? `${stem}-${hash}${ext}` : `${prefix}-${hash}${ext}`;
    const response = await fetch(`/__canvas/assets/${encodeURIComponent(fileName)}`, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file,
    });
    if (!response.ok) {
      throw new Error(`Could not upload Canvas asset (${response.status}).`);
    }
    const result = (await response.json()) as { src: string };
    return { src: result.src };
  },
  resolve(asset) {
    return asset.props.src;
  },
};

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
  const [editorReady, setEditorReady] = useState(false);
  const [saveState, setSaveState] = useState<'connected' | 'saving' | 'error'>('saving');
  const [saveMessage, setSaveMessage] = useState('Connecting');
  const [boardId, setBoardId] = useState<string | null>(null);
  const [cursorPresence] = useState(() =>
    createCursorPresenceController(getDefaultUserPresence, atom('cursor presence tick', 0)),
  );
  const editorRef = useRef<Editor | null>(null);
  const deepLinkAppliedRef = useRef(false);
  const socketUrl = new URL('/__canvas/sync', storybookOrigin);
  socketUrl.protocol = socketUrl.protocol === 'https:' ? 'wss:' : 'ws:';
  const store = useSync({
    uri: socketUrl.href,
    records: commentSchemaRecords,
    shapeUtils: syncShapeUtils,
    assets: canvasAssetStore,
    getUserPresence: cursorPresence.getUserPresence,
  });

  useEffect(() => () => cursorPresence.dispose(), [cursorPresence]);

  const applyDeepLinkIfPresent = (editor: Editor) => {
    if (deepLinkAppliedRef.current) return false;
    const link = readCurrentDeepLink();
    if (!link) {
      // Support native tldraw `?d=` deep links when present.
      const shareUrl = resolveShareBaseUrl();
      if (new URL(shareUrl, window.location.origin).searchParams.has('d')) {
        editor.navigateToDeepLink({ url: shareUrl });
        deepLinkAppliedRef.current = true;
        return true;
      }
      return false;
    }
    let handled = false;
    if (link.pageId && editor.getPages().some((page) => page.id === link.pageId)) {
      editor.navigateToDeepLink({ type: 'page', pageId: link.pageId as TLPageId });
      handled = true;
    }
    if (link.shapeIds && link.shapeIds.length > 0) {
      const existing = link.shapeIds.filter((id) => Boolean(editor.getShape(id as TLShapeId)));
      if (existing.length > 0) {
        editor.navigateToDeepLink({ type: 'shapes', shapeIds: existing as TLShapeId[] });
        editor.setSelectedShapes(existing as TLShapeId[]);
        handled = true;
      }
    }
    if (link.threadId) {
      const thread = getLiveCommentThreads(editor).find((item) => item.id === link.threadId);
      if (thread) {
        if (thread.pageId !== editor.getCurrentPageId()) {
          editor.setCurrentPage(thread.pageId);
        }
        if (commentsHidden.get(editor)) commentsHidden.set(editor, false);
        openThreadId.set(editor, thread.id);
        focusThread(editor, thread);
        handled = true;
      }
    }
    if (handled) {
      deepLinkAppliedRef.current = true;
    }
    return handled;
  };

  function onMount(editor: Editor) {
    editorRef.current = editor;
    if (applyDeepLinkIfPresent(editor)) {
      setEditorReady(true);
      return;
    }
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
    if (!editor || !editorReady || deepLinkAppliedRef.current) return;
    if (store.status === 'synced-remote') {
      applyDeepLinkIfPresent(editor);
    }
  }, [editorReady, store.status]);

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
        const status = (await response.json()) as {
          state?: string;
          error?: string;
          boardId?: string;
        };
        if (!response.ok || status.state === 'error')
          throw new Error(status.error || 'Could not save the Canvas board.');
        if (active) {
          if (status.boardId) setBoardId(status.boardId);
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
      className="canvas-root ic-shell sb-unstyled"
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
            boardId,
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
