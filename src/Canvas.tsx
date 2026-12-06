import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { CanvasComments, commentTools, commentToolOverrides } from '@tldraw/commenting';
import { useSync } from '@tldraw/sync';
import { StorybookIcon } from '@storybook/icons';
import {
  AssetToolbarItem,
  commentSchemaRecords,
  CommentToolbarItem,
  DEFAULT_EMBED_DEFINITIONS,
  DefaultContextMenu,
  DefaultContextMenuContent,
  DefaultQuickActions,
  DefaultToolbar,
  EmbedShapeUtil,
  getUserPreferences,
  inlineBase64AssetStore,
  loadSnapshot,
  HandToolbarItem,
  SelectToolbarItem,
  Tldraw,
  ToolbarItem,
  TldrawUiButton,
  TldrawUiButtonLabel,
  TldrawUiDialogBody,
  TldrawUiDialogCloseButton,
  TldrawUiDialogFooter,
  TldrawUiDialogHeader,
  TldrawUiDialogTitle,
  TldrawUiMenuGroup,
  TldrawUiMenuActionItem,
  TldrawUiMenuItem,
  TldrawUiSelect,
  TldrawUiSelectContent,
  TldrawUiSelectItem,
  TldrawUiSelectTrigger,
  TldrawUiSelectValue,
  useDialogs,
  useEditor,
  useReadonly,
  useValue,
  type Editor,
  type TLEditorSnapshot,
  type TLEmbedShape,
  type TLEmbedDefinition,
  type TLShapeId,
  type TLUiDialogProps,
} from 'tldraw';
import 'tldraw/tldraw.css';
import '@tldraw/commenting/commenting.css';
import { resolveCanvasFontFamily } from './font.ts';
import { preventBrowserPinch } from './pinch.ts';
import { isEmbeddableStory } from './story-catalog.ts';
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

function Comments() {
  const user = getUserPreferences();
  return (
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
  );
}

const StoryCatalogContext = createContext<StoryEntry[]>([]);

function StoryLabel({ shape }: { shape: TLEmbedShape }) {
  const stories = useContext(StoryCatalogContext);
  if (!storybookEmbed.toEmbedUrl(shape.props.url)) return null;
  const id = new URL(shape.props.url).searchParams.get('id');
  const story = stories.find((entry) => entry.id === id);
  if (!story) return null;
  const name = storyDisplayName(story);
  return (
    <div
      className="canvas-story-label"
      title={name}
      style={{ maxWidth: `calc(var(--tl-zoom) * ${shape.props.w}px)` }}
      aria-hidden="true"
    >
      {name}
    </div>
  );
}

class StoryEmbedShapeUtil extends EmbedShapeUtil {
  override component(shape: TLEmbedShape) {
    return (
      <>
        {super.component(shape)}
        <StoryLabel shape={shape} />
      </>
    );
  }
}

function DrawingToolbar() {
  const { addDialog } = useDialogs();
  const editor = useEditor();
  return (
    <DefaultToolbar>
      <SelectToolbarItem />
      <HandToolbarItem />
      <CommentToolbarItem />
      <TldrawUiMenuItem
        id="add-story"
        icon={
          <div className="storybook-tool-icon">
            <StorybookIcon size={20} />
          </div>
        }
        label="tool.add-story"
        onSelect={() => {
          const trigger = editor
            .getContainer()
            .querySelector<HTMLButtonElement>('[data-testid="tools.add-story"]');
          addDialog({
            component: StoryPicker,
            onClose: () => window.requestAnimationFrame(() => trigger?.focus()),
          });
        }}
      />
      {['draw', 'eraser', 'arrow', 'text', 'note'].map((tool) => (
        <ToolbarItem key={tool} tool={tool} />
      ))}
      <AssetToolbarItem />
      {[
        'rectangle',
        'ellipse',
        'triangle',
        'diamond',
        'hexagon',
        'oval',
        'rhombus',
        'star',
        'cloud',
        'heart',
        'x-box',
        'check-box',
        'arrow-left',
        'arrow-up',
        'arrow-down',
        'arrow-right',
        'line',
        'highlight',
        'laser',
        'frame',
      ].map((tool) => (
        <ToolbarItem key={tool} tool={tool} />
      ))}
    </DefaultToolbar>
  );
}

function CanvasQuickActions() {
  const editor = useEditor();
  const isReadonly = useReadonly();
  const showActions = useValue(
    'show quick actions',
    () => !isReadonly || editor.isInAny('select', 'hand', 'zoom'),
    [editor, isReadonly],
  );
  if (!showActions) return null;
  return (
    <DefaultQuickActions>
      <TldrawUiMenuActionItem actionId="undo" />
      <TldrawUiMenuActionItem actionId="redo" />
      <TldrawUiMenuActionItem actionId="delete" />
      <TldrawUiMenuActionItem actionId="duplicate" />
    </DefaultQuickActions>
  );
}

function CanvasContextMenu() {
  const editor = useEditor();
  const { addDialog } = useDialogs();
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
              addDialog({
                component: (props) => <StoryPicker {...props} shapeId={shape.id} />,
                onClose: () => window.requestAnimationFrame(() => editor.getContainer().focus()),
              });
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
  InFrontOfTheCanvas: Comments,
  Toolbar: DrawingToolbar,
  QuickActions: CanvasQuickActions,
  ContextMenu: CanvasContextMenu,
};
const canvasOverrides = [
  commentToolOverrides,
  {
    translations: {
      en: {
        'tool.add-story': 'Add story',
        'story-edit.change': 'Change story',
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

const embedShapeUtils = [
  StoryEmbedShapeUtil.configure({
    embedDefinitions: [...DEFAULT_EMBED_DEFINITIONS, storybookEmbed],
  }),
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

function StoryPicker({ onClose, shapeId }: TLUiDialogProps & { shapeId?: TLShapeId }) {
  const stories = useContext(StoryCatalogContext);
  const editor = useEditor();
  const defaultStory = stories[0]?.id ?? '';
  const [selectedStory, setSelectedStory] = useState(() => {
    const shape = shapeId ? editor.getShape(shapeId) : undefined;
    if (shape?.type === 'embed' && storybookEmbed.toEmbedUrl(shape.props.url)) {
      const id = new URL(shape.props.url).searchParams.get('id');
      if (stories.some((story) => story.id === id)) return id ?? defaultStory;
    }
    return defaultStory;
  });
  const selected = stories.find((story) => story.id === selectedStory);

  function applyStory() {
    if (!selected) return;
    if (shapeId) {
      const shape = editor.getShape(shapeId);
      if (shape?.type !== 'embed' || !storybookEmbed.toEmbedUrl(shape.props.url)) return;
      editor.markHistoryStoppingPoint('change story');
      editor.updateShape({ id: shape.id, type: 'embed', props: { url: storyUrl(selectedStory) } });
      onClose();
      return;
    }
    const existing = editor.getCurrentPageShapes();
    const x = existing.length
      ? Math.max(...existing.map((shape) => shape.x + ('w' in shape.props ? shape.props.w : 0))) +
        80
      : 0;
    editor.createShape({
      type: 'embed',
      x,
      y: 0,
      props: { url: storyUrl(selectedStory), w: 1100, h: 760 },
    });
    editor.zoomToFit({ animation: { duration: 250 } });
    onClose();
  }

  return (
    <>
      <TldrawUiDialogHeader>
        <TldrawUiDialogTitle>{shapeId ? 'Change story' : 'Add story'}</TldrawUiDialogTitle>
        <TldrawUiDialogCloseButton />
      </TldrawUiDialogHeader>
      <TldrawUiDialogBody className="canvas-story-picker-body">
        <label className="canvas-story-picker-label" htmlFor="canvas-story-picker-trigger">
          Story
        </label>
        <TldrawUiSelect
          id="canvas-story-picker"
          value={selectedStory}
          onValueChange={setSelectedStory}
        >
          <TldrawUiSelectTrigger
            ref={(element) => {
              element?.setAttribute('aria-label', 'Story');
              element?.setAttribute('id', 'canvas-story-picker-trigger');
            }}
          >
            <TldrawUiSelectValue>
              {selected ? storyDisplayName(selected) : 'Select a story'}
            </TldrawUiSelectValue>
          </TldrawUiSelectTrigger>
          <TldrawUiSelectContent className="canvas-story-options">
            {stories.map((story) => (
              <TldrawUiSelectItem key={story.id} value={story.id} label={storyDisplayName(story)} />
            ))}
          </TldrawUiSelectContent>
        </TldrawUiSelect>
      </TldrawUiDialogBody>
      <TldrawUiDialogFooter className="canvas-story-picker-footer">
        <TldrawUiButton type="normal" onClick={onClose}>
          <TldrawUiButtonLabel>Cancel</TldrawUiButtonLabel>
        </TldrawUiButton>
        <TldrawUiButton type="primary" disabled={!selected} onClick={applyStory}>
          <TldrawUiButtonLabel>{shapeId ? 'Update frame' : 'Add to canvas'}</TldrawUiButtonLabel>
        </TldrawUiButton>
      </TldrawUiDialogFooter>
    </>
  );
}

export function CanvasRoute() {
  const [stories, setStories] = useState<StoryEntry[]>([]);
  const [session, setSession] = useState<CanvasSession | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [canvasFont] = useState<string | undefined>(() => resolveCanvasFontFamily());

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
        className="canvas-error"
        role="alert"
        style={canvasFont ? { fontFamily: canvasFont } : undefined}
      >
        {error}
      </main>
    );
  if (!ready)
    return (
      <main
        className="canvas-loading"
        role="status"
        style={canvasFont ? { fontFamily: canvasFont } : undefined}
      >
        Loading canvas and stories…
      </main>
    );
  return <CanvasWorkspace stories={stories} session={session} canvasFont={canvasFont} />;
}

function CanvasWorkspace({
  stories,
  session,
  canvasFont,
}: {
  stories: StoryEntry[];
  session: CanvasSession | null;
  canvasFont: string | undefined;
}) {
  const [editorReady, setEditorReady] = useState(false);
  const [saveState, setSaveState] = useState('Connecting');
  const editorRef = useRef<Editor | null>(null);
  const socketUrl = new URL('/__canvas/sync', storybookOrigin);
  socketUrl.protocol = socketUrl.protocol === 'https:' ? 'wss:' : 'ws:';
  const store = useSync({
    uri: socketUrl.href,
    records: commentSchemaRecords,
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
        setSaveState('Could not save your canvas view');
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
        if (active) setSaveState(status.state === 'saving' ? 'Saving' : 'Connected');
      } catch (reason) {
        if (active)
          setSaveState(
            `Could not save: ${reason instanceof Error ? reason.message : 'Connection failed'}`,
          );
      }
    }
    void checkStatus();
    const timer = window.setInterval(() => void checkStatus(), 1500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const statusText =
    store.status === 'error'
      ? `Could not connect: ${store.error.message}`
      : store.status === 'synced-remote' && store.connectionStatus === 'offline'
        ? 'Could not connect: Canvas is offline.'
        : saveState;
  return (
    <div
      className="canvas-root sb-unstyled"
      style={canvasFont ? { fontFamily: canvasFont } : undefined}
    >
      <span
        className={statusText.startsWith('Could not') ? 'canvas-save-error' : 'sr-only'}
        role="status"
      >
        {statusText}
      </span>
      <StoryCatalogContext.Provider value={stories}>
        <Tldraw
          store={store}
          shapeUtils={embedShapeUtils}
          tools={commentTools}
          overrides={canvasOverrides}
          components={canvasComponents}
          options={{ zoomToFitPadding: 220 }}
          onMount={onMount}
        />
      </StoryCatalogContext.Provider>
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
          width: 100%;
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
