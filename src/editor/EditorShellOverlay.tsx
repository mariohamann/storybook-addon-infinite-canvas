import { useCallback, useEffect, useRef, useState } from 'react';
import {
  commentsHidden,
  focusThread,
  getLiveComments,
  getLiveCommentThreads,
  openThreadId,
  reopenThread,
  resolveThread,
  richTextToPlaintext,
} from '@tldraw/commenting';
import {
  createComment,
  createCommentThread,
  createShapeId,
  DefaultColorStyle,
  DefaultMinimap,
  getColorValue,
  getIndexBetween,
  getUserPreferences,
  PageRecordType,
  toRichText,
  useActions,
  useEditor,
  useValue,
  type TLPageId,
  type TLRecord,
  type TLShape,
  type TLShapeId,
  type TLUserId,
} from 'tldraw';
import { slugifySpecFile } from '../markdown.ts';
import { CanvasShell } from '../shell/CanvasShell.tsx';
import type { ExpandedTarget } from '../shell/ExpandedOverlay.tsx';
import type {
  CanvasShellModel,
  ShellCollaborator,
  ShellCommentThread,
  ShellOutlineItem,
  ShellPageItem,
  ShellSelectedStorySpec,
  ShellStoryCatalogEntry,
} from '../shell/types.ts';
import type { TLSpecShape } from '../spec-shape.ts';
import type { CanvasColorMode } from '../theme-bridge.ts';
import {
  DEFAULT_VIEWPORT_INSETS,
  zoomToFitWithInsets,
  zoomToSelectionWithInsets,
  type ViewportInsets,
} from './camera-insets.ts';
import { EditorMainMenu } from './EditorMainMenu.tsx';
import { EditorToolbar } from './EditorToolbar.tsx';
import { SelectionToolbar } from './SelectionToolbar.tsx';
import { SpecDocumentEditor } from './SpecDocumentEditor.tsx';
import { DEFAULT_SPEC_MARKDOWN, SpecCardView } from './SpecShapeUtil.tsx';

export interface EditorShellOverlayProps {
  stories: ShellStoryCatalogEntry[];
  portalContainer: HTMLElement | null;
  status: { state: 'connected' | 'saving' | 'error'; message: string };
  themeMode: CanvasColorMode;
  isStoryEmbed: (url: string) => boolean;
  storyUrl: (storyId: string) => string;
  storyManagerHref: (storyId: string) => string;
  storyDisplayName: (story: ShellStoryCatalogEntry) => string;
  onOpenStoryPicker: (shapeId?: TLShapeId) => void;
  expandedShapeId: TLShapeId | null;
  onExpandShape: (shapeId: TLShapeId | null) => void;
}

function getStoryIdFromUrl(url: string): string | null {
  try {
    return new URL(url).searchParams.get('id');
  } catch {
    return null;
  }
}

function getShapeTextPreview(shape: TLShape): string {
  const props = shape.props as Record<string, unknown>;
  if (typeof props.name === 'string' && props.name.trim()) return props.name.trim();
  if (props.richText && typeof props.richText === 'object') {
    const plain = richTextToPlaintext(props.richText as Parameters<typeof richTextToPlaintext>[0])
      .replace(/\s+/g, ' ')
      .trim();
    if (plain) return plain.slice(0, 48);
  }
  if (typeof props.text === 'string' && props.text.trim()) {
    return props.text.replace(/\s+/g, ' ').trim().slice(0, 48);
  }
  return shape.type.charAt(0).toUpperCase() + shape.type.slice(1);
}

export function EditorShellOverlay({
  stories,
  portalContainer,
  status,
  themeMode,
  isStoryEmbed,
  storyUrl,
  storyManagerHref,
  storyDisplayName,
  onOpenStoryPicker,
  expandedShapeId,
  onExpandShape,
}: EditorShellOverlayProps) {
  const editor = useEditor();
  const actions = useActions();
  const [showAnnotations, setShowAnnotations] = useState(false);
  const [minimapVisible, setMinimapVisible] = useState(false);
  const [storiesTabSignal, setStoriesTabSignal] = useState(0);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [specCollaborators, setSpecCollaborators] = useState<ShellCollaborator[]>([]);
  const [placingSpec, setPlacingSpec] = useState(false);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const insetsRef = useRef<ViewportInsets>(DEFAULT_VIEWPORT_INSETS);

  const handleInsetsChange = useCallback((next: ViewportInsets) => {
    insetsRef.current = next;
  }, []);

  // Double-clicking a Spec card (or pressing Enter while selected) enters tldraw edit mode;
  // intercept that transition to automatically open the expanded collaborative Spec editor.
  const editingSpecId = useValue(
    'editing spec shape',
    () => {
      const id = editor.getEditingShapeId();
      if (!id) return null;
      const shape = editor.getShape(id);
      return shape && (shape.type as string) === 'spec' ? id : null;
    },
    [editor],
  );

  useEffect(() => {
    if (!editingSpecId) return;
    editor.setEditingShape(null);
    onExpandShape(editingSpecId);
  }, [editor, editingSpecId, onExpandShape]);

  // Blur tldraw while an element is expanded so Backspace/Delete and canvas shortcuts
  // never affect underlying shapes on the board.
  useEffect(() => {
    if (expandedShapeId) {
      editor.blur();
      return () => {
        editor.focus();
      };
    }
    return undefined;
  }, [editor, expandedShapeId]);

  // Sync Storybook's resolved theme mode into tldraw when colorScheme is 'system' or matches previous mode.
  useEffect(() => {
    const current = editor.user.getUserPreferences().colorScheme;
    if (!current || current === 'system' || current !== themeMode) {
      editor.user.updateUserPreferences({ colorScheme: themeMode });
    }
  }, [editor, themeMode]);

  const storyMap = new Map(stories.map((story) => [story.id, story]));

  const resolveStoryLabel = useCallback(
    (url: string) => {
      const id = getStoryIdFromUrl(url);
      const story = id ? storyMap.get(id) : undefined;
      return story ? storyDisplayName(story) : (id ?? 'Story');
    },
    [storyDisplayName, storyMap],
  );

  const resolveStoryHref = useCallback(
    (url: string) => {
      const id = getStoryIdFromUrl(url);
      return id ? storyManagerHref(id) : url;
    },
    [storyManagerHref],
  );

  const activePageId = useValue('active page', () => editor.getCurrentPageId(), [editor]);
  const currentToolId = useValue('current tool', () => editor.getCurrentToolId(), [editor]);
  const zoomPercent = useValue('zoom', () => editor.getZoomLevel() * 100, [editor]);
  const gridMode = useValue('grid', () => editor.getInstanceState().isGridMode, [editor]);
  const snapMode = useValue('snap', () => editor.user.getIsSnapMode(), [editor]);
  const followingUserId = useValue(
    'following user',
    () => editor.getInstanceState().followingUserId,
    [editor],
  );
  const currentUserPrefs = getUserPreferences();
  const spotlightMeta = useValue(
    'spotlight user',
    () => {
      const meta = editor.getDocumentSettings().meta as
        { spotlight?: { userId?: string; userName?: string } | null } | undefined;
      const spot = meta?.spotlight;
      return spot && typeof spot.userId === 'string'
        ? { id: spot.userId, name: spot.userName || 'Collaborator' }
        : null;
    },
    [editor],
  );
  const isSpotlighting = Boolean(spotlightMeta && spotlightMeta.id === currentUserPrefs.id);

  const collaborators = useValue(
    'collaborators',
    () =>
      editor.getCollaborators().map((presence) => ({
        id: presence.userId,
        name: presence.userName || 'Collaborator',
        color: presence.color || '#006DEB',
        following: followingUserId === presence.userId,
        spotlighting: spotlightMeta?.id === presence.userId,
      })),
    [editor, followingUserId, spotlightMeta?.id],
  );

  // Follow another collaborator automatically when they start spotlighting.
  const prevSpotlightIdRef = useRef<string | null>(null);
  useEffect(() => {
    const nextId = spotlightMeta?.id ?? null;
    const prevId = prevSpotlightIdRef.current;
    prevSpotlightIdRef.current = nextId;
    if (nextId && nextId !== currentUserPrefs.id && nextId !== prevId) {
      const peerPresent = editor.getCollaborators().some((c) => c.userId === nextId);
      if (peerPresent) {
        editor.startFollowingUser(nextId as TLUserId);
      }
    } else if (!nextId && prevId && editor.getInstanceState().followingUserId === prevId) {
      editor.stopFollowingUser();
    }
  }, [currentUserPrefs.id, editor, spotlightMeta?.id]);

  // Clear own spotlight if leaving the canvas.
  useEffect(() => {
    return () => {
      const doc = editor.getDocumentSettings();
      const meta = (doc.meta ?? {}) as Record<string, unknown>;
      const spot = meta.spotlight as { userId?: string } | null | undefined;
      if (spot?.userId === getUserPreferences().id) {
        editor.updateDocumentSettings({ meta: { ...meta, spotlight: null } });
      }
    };
  }, [editor]);

  const handleToggleSpotlight = useCallback(() => {
    const doc = editor.getDocumentSettings();
    const meta = (doc.meta ?? {}) as Record<string, unknown>;
    const user = getUserPreferences();
    if (isSpotlighting) {
      editor.updateDocumentSettings({ meta: { ...meta, spotlight: null } });
    } else {
      editor.stopFollowingUser();
      editor.updateDocumentSettings({
        meta: {
          ...meta,
          spotlight: {
            userId: user.id,
            userName: user.name || 'Reviewer',
            startedAt: Date.now(),
          },
        },
      });
    }
  }, [editor, isSpotlighting]);

  const pages: ShellPageItem[] = useValue(
    'shell pages',
    () => {
      const allThreads = getLiveCommentThreads(editor);
      return editor.getPages().map((page) => {
        const shapeIds = [...editor.getPageShapeIds(page.id)];
        let frameCount = 0;
        for (const id of shapeIds) {
          const shape = editor.getShape(id);
          if (shape?.type === 'embed' && isStoryEmbed(shape.props.url)) frameCount += 1;
        }
        const commentCount = allThreads.filter(
          (thread) => thread.pageId === page.id && !thread.resolved,
        ).length;
        return {
          id: page.id,
          name: page.name,
          frameCount,
          commentCount,
        };
      });
    },
    [editor, isStoryEmbed],
  );

  const hiddenComments = useValue('comments hidden', () => commentsHidden.get(editor), [editor]);
  const currentOpenThreadId = useValue('open thread id', () => openThreadId.get(editor), [editor]);

  const pageThreads: ShellCommentThread[] = useValue(
    'page comments',
    () => {
      const user = getUserPreferences();
      const threads = getLiveCommentThreads(editor).filter(
        (thread) => thread.pageId === activePageId,
      );
      const allComments = getLiveComments(editor);
      return threads.map((thread) => {
        const threadMessages = allComments
          .filter((c) => c.threadId === thread.id)
          .sort((a, b) => a.createdAt - b.createdAt)
          .map((c) => ({
            id: c.id,
            author:
              c.authorId === 'canvas-agent'
                ? 'Agent'
                : c.authorId === user.id
                  ? user.name || 'You'
                  : c.authorId,
            isAgent: c.authorId === 'canvas-agent',
            text: richTextToPlaintext(c.body),
            createdAt: c.createdAt,
          }));
        let anchorShapeId: string | undefined;
        let anchorLabel: string | undefined;
        let anchorStoryId: string | undefined;
        if (thread.anchor.type === 'shape') {
          anchorShapeId = thread.anchor.shapeId;
          const shape = editor.getShape(thread.anchor.shapeId);
          if (shape?.type === 'embed' && isStoryEmbed(shape.props.url)) {
            anchorStoryId = getStoryIdFromUrl(shape.props.url) ?? undefined;
            anchorLabel = resolveStoryLabel(shape.props.url);
          } else if (shape) {
            anchorLabel = getShapeTextPreview(shape);
          }
        }
        return {
          id: thread.id,
          resolved: Boolean(thread.resolved),
          anchorShapeId,
          anchorLabel,
          anchorStoryId,
          messages: threadMessages,
        };
      });
    },
    [editor, activePageId, isStoryEmbed, resolveStoryLabel],
  );

  const outline: ShellOutlineItem[] = useValue(
    'board outline',
    () => {
      const selectedSet = new Set(editor.getSelectedShapeIds());
      const buildChildren = (parentId: TLPageId | TLShapeId): ShellOutlineItem[] => {
        const ids = editor.getSortedChildIdsForParent(parentId);
        const items: ShellOutlineItem[] = [];
        for (const id of ids) {
          const shape = editor.getShape(id);
          if (!shape) continue;
          if (shape.type === 'frame') {
            const name =
              typeof shape.props.name === 'string' && shape.props.name.trim()
                ? shape.props.name.trim()
                : 'Section';
            items.push({
              id: shape.id,
              kind: 'section',
              label: name,
              selected: selectedSet.has(shape.id),
              locked: shape.isLocked,
              children: buildChildren(shape.id),
            });
          } else if (shape.type === 'embed' && isStoryEmbed(shape.props.url)) {
            const storyId = getStoryIdFromUrl(shape.props.url) ?? undefined;
            items.push({
              id: shape.id,
              kind: 'story',
              label: resolveStoryLabel(shape.props.url),
              meta: `${Math.round(shape.props.w)}×${Math.round(shape.props.h)}`,
              storyId,
              selected: selectedSet.has(shape.id),
              locked: shape.isLocked,
            });
          } else if ((shape.type as string) === 'spec') {
            const specProps = shape.props as TLSpecShape['props'];
            items.push({
              id: shape.id,
              kind: 'spec',
              label: specProps.title || 'Untitled Spec',
              meta: 'MD',
              selected: selectedSet.has(shape.id),
              locked: shape.isLocked,
            });
          } else if (showAnnotations) {
            items.push({
              id: shape.id,
              kind: shape.type === 'note' ? 'note' : 'annotation',
              label: getShapeTextPreview(shape),
              selected: selectedSet.has(shape.id),
              locked: shape.isLocked,
              children: shape.type === 'group' ? buildChildren(shape.id) : undefined,
            });
          }
        }
        return items;
      };
      return buildChildren(activePageId);
    },
    [editor, activePageId, showAnnotations, isStoryEmbed, resolveStoryLabel],
  );

  const selectedStory: ShellSelectedStorySpec | null = useValue(
    'selected story spec',
    () => {
      const shape = editor.getOnlySelectedShape();
      if (!shape || shape.type !== 'embed' || !isStoryEmbed(shape.props.url)) return null;
      const storyId = getStoryIdFromUrl(shape.props.url);
      if (!storyId) return null;
      const entry = storyMap.get(storyId);
      const displayName = entry ? storyDisplayName(entry) : storyId;
      const anchoredComments = pageThreads.filter(
        (thread) =>
          thread.anchorStoryId === storyId ||
          getLiveCommentThreads(editor).some(
            (raw) =>
              raw.id === thread.id &&
              raw.anchor.type === 'shape' &&
              raw.anchor.shapeId === shape.id,
          ),
      );
      return {
        shapeId: shape.id,
        storyId,
        title: entry?.title ?? storyId,
        name: entry?.name ?? storyId,
        displayName,
        w: shape.props.w,
        h: shape.props.h,
        x: shape.x,
        y: shape.y,
        locked: shape.isLocked,
        storyHref: storyManagerHref(storyId),
        anchoredComments,
      };
    },
    [editor, isStoryEmbed, pageThreads, storyDisplayName, storyManagerHref, storyMap],
  );

  const nextInsertionPoint = useCallback(() => {
    const existing = editor.getCurrentPageShapes();
    if (!existing.length) return { x: 0, y: 0 };
    const rightEdge = Math.max(
      ...existing.map((shape) => {
        const bounds = editor.getShapePageBounds(shape.id);
        return bounds ? bounds.maxX : shape.x;
      }),
    );
    return { x: rightEdge + 80, y: 0 };
  }, [editor]);

  const handleInsertStory = useCallback(
    (storyId: string) => {
      const { x, y } = nextInsertionPoint();
      const id = createShapeId();
      editor.markHistoryStoppingPoint('insert story');
      editor.createShape({
        id,
        type: 'embed',
        x,
        y,
        props: { url: storyUrl(storyId), w: 1100, h: 760 },
      });
      editor.select(id);
      zoomToSelectionWithInsets(editor, insetsRef.current, { duration: 220 });
    },
    [editor, nextInsertionPoint, storyUrl],
  );

  const createSpecAt = useCallback(
    (point?: { x: number; y: number }) => {
      const w = 560;
      const h = 640;
      const pos = point ? { x: point.x - w / 2, y: point.y - h / 2 } : nextInsertionPoint();
      const id = createShapeId();
      const shortId = id.replace(/^shape:/, '').slice(0, 8);
      const specCount =
        editor.getCurrentPageShapes().filter((shape) => (shape.type as string) === 'spec').length +
        1;
      const title = `Spec ${specCount}`;
      const docId = `spec-${shortId}`;
      const file = slugifySpecFile(title, shortId);
      const initialMarkdown = DEFAULT_SPEC_MARKDOWN;

      editor.markHistoryStoppingPoint('create spec');
      editor.createShape({
        id,
        type: 'spec' as 'embed',
        x: pos.x,
        y: pos.y,
        props: {
          w,
          h,
          title,
          markdown: initialMarkdown,
          docId,
          file,
        } as never,
      });
      void fetch(`/__canvas/specs/${encodeURIComponent(file)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markdown: initialMarkdown }),
      }).catch(() => undefined);
      editor.select(id);
      editor.setCurrentTool('select');
      if (!point) {
        zoomToSelectionWithInsets(editor, insetsRef.current, { duration: 220 });
      }
    },
    [editor, nextInsertionPoint],
  );

  const handleStartPlaceSpec = useCallback(() => {
    setPlacingSpec((prev) => !prev);
  }, []);

  // FigJam behavior: activating the Comment tool (via toolbar or `C` shortcut) opens the Comments drawer.
  useEffect(() => {
    if (currentToolId === 'comment') {
      setCommentsOpen(true);
    }
  }, [currentToolId]);

  const handleToggleCommentsFromToolbar = useCallback(() => {
    if (commentsOpen && currentToolId === 'comment') {
      setCommentsOpen(false);
      editor.setCurrentTool('select');
    } else {
      setCommentsOpen(true);
      editor.setCurrentTool('comment');
    }
  }, [commentsOpen, currentToolId, editor]);

  const handleCommentsOpenChange = useCallback(
    (nextOpen: boolean) => {
      setCommentsOpen(nextOpen);
      if (!nextOpen && editor.getCurrentToolId() === 'comment') {
        editor.setCurrentTool('select');
      }
    },
    [editor],
  );

  // Track pointer position for one-time Spec and Sticky Note ghost previews
  useEffect(() => {
    if (!placingSpec && currentToolId !== 'note') {
      setCursorPos(null);
      return;
    }
    const onMove = (event: PointerEvent) => {
      setCursorPos({ x: event.clientX, y: event.clientY });
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && placingSpec) {
        setPlacingSpec(false);
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', onKey);
    };
  }, [currentToolId, placingSpec]);

  const handleInsertResponsiveTrio = useCallback(
    (storyId: string) => {
      const { x, y } = nextInsertionPoint();
      const entry = storyMap.get(storyId);
      const sectionName = entry ? storyDisplayName(entry) : storyId;
      const pad = 48;
      const gap = 40;
      const presets = [
        { w: 390, h: 844 },
        { w: 768, h: 1024 },
        { w: 1280, h: 800 },
      ];
      const totalW = presets.reduce((sum, p) => sum + p.w, 0) + gap * 2 + pad * 2;
      const maxH = Math.max(...presets.map((p) => p.h)) + pad * 2;
      const frameId = createShapeId();

      editor.markHistoryStoppingPoint('insert responsive trio');
      editor.createShape({
        id: frameId,
        type: 'frame',
        x,
        y,
        props: { name: sectionName, w: totalW, h: maxH },
      });
      let cursorX = pad;
      for (const preset of presets) {
        editor.createShape({
          id: createShapeId(),
          type: 'embed',
          parentId: frameId,
          x: cursorX,
          y: pad,
          props: { url: storyUrl(storyId), w: preset.w, h: preset.h },
        });
        cursorX += preset.w + gap;
      }
      editor.select(frameId);
      zoomToSelectionWithInsets(editor, insetsRef.current, { duration: 240 });
    },
    [editor, nextInsertionPoint, storyDisplayName, storyMap, storyUrl],
  );

  const handleWrapInSection = useCallback(() => {
    const selectedIds = editor.getSelectedShapeIds();
    if (!selectedIds.length) return;
    const bounds = editor.getSelectionPageBounds();
    if (!bounds) return;
    const pad = 40;
    const frameId = createShapeId();
    editor.markHistoryStoppingPoint('wrap in section');
    editor.createShape({
      id: frameId,
      type: 'frame',
      x: bounds.minX - pad,
      y: bounds.minY - pad,
      props: {
        name: 'Section',
        w: bounds.width + pad * 2,
        h: bounds.height + pad * 2,
      },
    });
    editor.reparentShapes(selectedIds, frameId);
    editor.select(frameId);
  }, [editor]);

  const handleCreatePage = useCallback(() => {
    const currentPages = editor.getPages();
    const id = PageRecordType.createId();
    editor.markHistoryStoppingPoint('create page');
    editor.createPage({ name: `Page ${currentPages.length + 1}`, id });
    editor.setCurrentPage(id);
  }, [editor]);

  const handleMovePage = useCallback(
    (pageId: string, direction: 'up' | 'down') => {
      const list = editor.getPages();
      const idx = list.findIndex((p) => p.id === pageId);
      if (idx < 0) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= list.length) return;
      const below = direction === 'up' ? list[targetIdx - 1]?.index : list[targetIdx]?.index;
      const above = direction === 'up' ? list[targetIdx]?.index : list[targetIdx + 1]?.index;
      const nextIndex = getIndexBetween(below, above);
      editor.markHistoryStoppingPoint('reorder page');
      editor.updatePage({ id: pageId as TLPageId, index: nextIndex });
    },
    [editor],
  );

  const handleReorderPage = useCallback(
    (sourcePageId: string, targetPageId: string, position: 'before' | 'after') => {
      if (sourcePageId === targetPageId) return;
      const list = editor.getPages().filter((p) => p.id !== sourcePageId);
      const targetIdx = list.findIndex((p) => p.id === targetPageId);
      if (targetIdx < 0) return;
      const below = position === 'before' ? list[targetIdx - 1]?.index : list[targetIdx]?.index;
      const above = position === 'before' ? list[targetIdx]?.index : list[targetIdx + 1]?.index;
      const nextIndex = getIndexBetween(below, above);
      editor.markHistoryStoppingPoint('reorder page');
      editor.updatePage({ id: sourcePageId as TLPageId, index: nextIndex });
    },
    [editor],
  );

  const handleMoveOutlineItem = useCallback(
    (sourceId: string, targetId: string | null, position: 'before' | 'after' | 'inside') => {
      const srcId = sourceId as TLShapeId;
      const srcShape = editor.getShape(srcId);
      if (!srcShape) return;

      editor.markHistoryStoppingPoint('reorder outline item');
      if (!targetId) {
        if (srcShape.parentId !== activePageId) {
          editor.reparentShapes([srcId], activePageId);
        }
        return;
      }

      const tgtId = targetId as TLShapeId;
      const tgtShape = editor.getShape(tgtId);
      if (!tgtShape || srcId === tgtId) return;

      if (position === 'inside' && tgtShape.type === 'frame') {
        if (srcShape.parentId !== tgtId) {
          editor.reparentShapes([srcId], tgtId);
        }
        return;
      }

      const targetParent = tgtShape.parentId;
      if (srcShape.parentId !== targetParent) {
        editor.reparentShapes([srcId], targetParent);
      }
      const siblingIds = editor
        .getSortedChildIdsForParent(targetParent)
        .filter((id) => id !== srcId);
      const tgtIdx = siblingIds.indexOf(tgtId);
      if (tgtIdx < 0) return;
      const belowId = position === 'before' ? siblingIds[tgtIdx - 1] : siblingIds[tgtIdx];
      const aboveId = position === 'before' ? siblingIds[tgtIdx] : siblingIds[tgtIdx + 1];
      const below = belowId ? editor.getShape(belowId)?.index : undefined;
      const above = aboveId ? editor.getShape(aboveId)?.index : undefined;
      const nextIndex = getIndexBetween(below, above);
      editor.updateShape({ id: srcId, type: srcShape.type, index: nextIndex });
    },
    [activePageId, editor],
  );

  // FigJam-compatible keyboard shortcuts (S sticky, ⇧S section, M marker, ⇧M highlighter, D spec, ⇧C connector, ⌘' grid, ⌃⌥T tidy up)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (expandedShapeId) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          editor.getEditingShapeId() !== null)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && event.key === "'") {
        event.preventDefault();
        actions['toggle-grid']?.onSelect('kbd');
        return;
      }
      if (event.ctrlKey && event.altKey && key === 't') {
        event.preventDefault();
        actions['stack-horizontal']?.onSelect('kbd');
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && key === 'l') {
        event.preventDefault();
        actions['toggle-lock']?.onSelect('kbd');
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (key === 's' && event.shiftKey) {
        event.preventDefault();
        editor.setCurrentTool('frame');
      } else if (key === 's' && !event.shiftKey) {
        event.preventDefault();
        editor.setCurrentTool('note');
      } else if (key === 'm' && event.shiftKey) {
        event.preventDefault();
        editor.setCurrentTool('highlight');
      } else if (key === 'm' && !event.shiftKey) {
        event.preventDefault();
        editor.setCurrentTool('draw');
      } else if (key === 'c' && event.shiftKey) {
        event.preventDefault();
        editor.setCurrentTool('arrow');
      } else if (key === 'd' && !event.shiftKey) {
        event.preventDefault();
        handleStartPlaceSpec();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [actions, editor, expandedShapeId, handleStartPlaceSpec]);

  const openCommentCount = pageThreads.filter((t) => !t.resolved).length;

  const model: CanvasShellModel = {
    mode: 'edit',
    boardTitle: 'Stories Canvas',
    pages,
    activePageId,
    onSelectPage: (pageId) => editor.setCurrentPage(pageId as TLPageId),
    onCreatePage: handleCreatePage,
    onRenamePage: (pageId, name) => editor.renamePage(pageId as TLPageId, name),
    onDuplicatePage: (pageId) => editor.duplicatePage(pageId as TLPageId),
    onDeletePage: (pageId) => editor.deletePage(pageId as TLPageId),
    onMovePage: handleMovePage,
    onReorderPage: handleReorderPage,

    outline,
    showAnnotationsInOutline: showAnnotations,
    onToggleAnnotationsInOutline: () => setShowAnnotations((prev) => !prev),
    onFocusOutlineItem: (item) => {
      const shapeId = item.id as TLShapeId;
      editor.select(shapeId);
      zoomToSelectionWithInsets(editor, insetsRef.current, { duration: 220 });
    },
    onMoveOutlineItem: handleMoveOutlineItem,
    onToggleLockItem: (id) => editor.toggleLock([id as TLShapeId]),
    onDeleteOutlineItem: (id) => editor.deleteShapes([id as TLShapeId]),

    stories,
    onInsertStory: handleInsertStory,
    onInsertResponsiveTrio: handleInsertResponsiveTrio,

    selectedStory,
    onResizeSelectedStory: (w, h) => {
      if (!selectedStory) return;
      editor.markHistoryStoppingPoint('resize story');
      editor.updateShape({
        id: selectedStory.shapeId as TLShapeId,
        type: 'embed',
        props: { w, h },
      });
    },
    onChangeSelectedStory: (shapeId) => onOpenStoryPicker(shapeId as TLShapeId),
    onToggleLockSelectedStory: (shapeId) => editor.toggleLock([shapeId as TLShapeId]),

    zoomPercent,
    onZoomIn: () =>
      editor.zoomIn(editor.getViewportScreenCenter(), { animation: { duration: 180 } }),
    onZoomOut: () =>
      editor.zoomOut(editor.getViewportScreenCenter(), { animation: { duration: 180 } }),
    onZoom100: () =>
      editor.resetZoom(editor.getViewportScreenCenter(), { animation: { duration: 180 } }),
    onZoomFit: () => zoomToFitWithInsets(editor, insetsRef.current, { duration: 220 }),
    onZoomSelection: () => zoomToSelectionWithInsets(editor, insetsRef.current, { duration: 220 }),
    minimapVisible,
    onToggleMinimap: () => setMinimapVisible((prev) => !prev),

    comments: pageThreads,
    activeCommentId: currentOpenThreadId,
    commentsHidden: hiddenComments,
    onToggleCommentsHidden: () => commentsHidden.set(editor, !hiddenComments),
    onSelectComment: (threadId) => {
      const raw = getLiveCommentThreads(editor).find((t) => t.id === threadId);
      if (raw) {
        if (commentsHidden.get(editor)) commentsHidden.set(editor, false);
        openThreadId.set(editor, raw.id);
        focusThread(editor, raw);
      }
    },
    onAddCommentForShape: (shapeId, text) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const userId = getUserPreferences().id;
      const existingForShape = getLiveCommentThreads(editor).filter(
        (t) =>
          t.pageId === activePageId && t.anchor.type === 'shape' && t.anchor.shapeId === shapeId,
      ).length;
      const thread = createCommentThread({
        pageId: activePageId,
        anchor: {
          type: 'shape',
          shapeId: shapeId as TLShapeId,
          x: 0.94,
          y: Math.min(0.88, 0.08 + existingForShape * 0.08),
          isPrecise: false,
        },
        createdBy: userId,
      });
      const comment = createComment({
        pageId: activePageId,
        threadId: thread.id,
        authorId: userId,
        body: toRichText(trimmed),
      });
      editor.store.put([thread as unknown as TLRecord, comment as unknown as TLRecord]);
    },
    onReplyComment: (threadId, text) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const raw = getLiveCommentThreads(editor).find((t) => t.id === threadId);
      if (!raw) return;
      const comment = createComment({
        pageId: raw.pageId,
        threadId: raw.id,
        authorId: getUserPreferences().id,
        body: toRichText(trimmed),
      });
      editor.store.put([comment as unknown as TLRecord]);
    },
    onResolveComment: (threadId) => {
      const raw = getLiveCommentThreads(editor).find((t) => t.id === threadId);
      if (raw) resolveThread(editor, raw, getUserPreferences().id);
    },
    onReopenComment: (threadId) => {
      const raw = getLiveCommentThreads(editor).find((t) => t.id === threadId);
      if (raw) reopenThread(editor, raw);
    },

    status,
    currentUser: {
      id: currentUserPrefs.id,
      name: currentUserPrefs.name || 'You',
      color: currentUserPrefs.color || '#006DEB',
    },
    collaborators,
    onFollowCollaborator: (userId) => {
      if (followingUserId === userId) {
        editor.stopFollowingUser();
      } else {
        editor.startFollowingUser(userId as TLUserId);
      }
    },
    onStopFollowing: () => editor.stopFollowingUser(),
    spotlighting: isSpotlighting,
    spotlightUser: spotlightMeta,
    onToggleSpotlight: handleToggleSpotlight,

    onExportPng: () => actions['export-all-as-png']?.onSelect('menu'),
    onExportSvg: () => actions['export-all-as-svg']?.onSelect('menu'),
    gridMode,
    onToggleGrid: () => actions['toggle-grid']?.onSelect('menu'),
    snapMode,
    onToggleSnap: () => actions['toggle-snap-mode']?.onSelect('menu'),

    mainMenuTrigger: (
      <EditorMainMenu
        onOpenStories={() => setStoriesTabSignal((n) => n + 1)}
        onAddSpec={handleStartPlaceSpec}
        onWrapInSection={handleWrapInSection}
        onToggleMinimap={() => setMinimapVisible((prev) => !prev)}
        onZoomFit={() => zoomToFitWithInsets(editor, insetsRef.current, { duration: 220 })}
        onZoomSelection={() =>
          zoomToSelectionWithInsets(editor, insetsRef.current, { duration: 220 })
        }
        minimapVisible={minimapVisible}
      />
    ),
    toolbarSlot: (
      <EditorToolbar
        onAddStory={() => setStoriesTabSignal((n) => n + 1)}
        onAddSpec={handleStartPlaceSpec}
        placingSpec={placingSpec}
        commentsOpen={commentsOpen}
        onToggleComments={handleToggleCommentsFromToolbar}
        openCommentCount={openCommentCount}
      />
    ),
    selectionBarSlot: (
      <SelectionToolbar
        isStoryEmbed={isStoryEmbed}
        getStoryDisplayName={resolveStoryLabel}
        getStoryHref={resolveStoryHref}
        onChangeStory={(shapeId) => onOpenStoryPicker(shapeId)}
        onExpandShape={(shapeId) => onExpandShape(shapeId)}
        onWrapInSection={handleWrapInSection}
      />
    ),
  };

  const expandedTarget: ExpandedTarget | null = useValue(
    'expanded target',
    () => {
      if (!expandedShapeId) return null;
      const shape = editor.getShape(expandedShapeId);
      if (!shape) return null;
      if (shape.type === 'embed' && isStoryEmbed(shape.props.url)) {
        const storyId = getStoryIdFromUrl(shape.props.url) ?? '';
        const embedUrl = new URL(shape.props.url, window.location.origin);
        embedUrl.searchParams.set('canvasEmbed', 'true');
        return {
          kind: 'story',
          id: shape.id,
          storyId,
          title: resolveStoryLabel(shape.props.url),
          iframeSrc: embedUrl.href,
          storyHref: resolveStoryHref(shape.props.url),
          w: shape.props.w,
          h: shape.props.h,
        };
      }
      if ((shape.type as string) === 'spec') {
        const specProps = shape.props as TLSpecShape['props'];
        return {
          kind: 'spec',
          id: shape.id,
          title: specProps.title || 'Untitled Spec',
          file: specProps.file || '',
          markdown: specProps.markdown || '',
          docId: specProps.docId || shape.id,
        };
      }
      return null;
    },
    [editor, expandedShapeId, isStoryEmbed, resolveStoryHref, resolveStoryLabel],
  );

  const currentUser = getUserPreferences();
  const nextSpecNumber = useValue(
    'next spec number',
    () =>
      editor.getCurrentPageShapes().filter((shape) => (shape.type as string) === 'spec').length + 1,
    [editor],
  );
  const nextNoteColors = useValue(
    'next note color',
    () => {
      const color = editor.getStyleForNextShape(DefaultColorStyle);
      const colors = editor.getCurrentTheme().colors[editor.getColorMode()];
      return {
        backgroundColor: getColorValue(colors, color, 'noteFill'),
        borderColor: colors.noteBorder,
      };
    },
    [editor],
  );
  const zoomFactor = zoomPercent / 100;

  return (
    <>
      <CanvasShell
        model={model}
        portalContainer={portalContainer}
        requestStoriesTabSignal={storiesTabSignal}
        commentsOpen={commentsOpen}
        onCommentsOpenChange={handleCommentsOpenChange}
        onInsetsChange={handleInsetsChange}
        expandedTarget={expandedTarget}
        expandedCollaborators={expandedTarget?.kind === 'spec' ? specCollaborators : collaborators}
        onCloseExpanded={() => onExpandShape(null)}
        onExpandedTitleChange={
          expandedTarget?.kind === 'spec'
            ? (nextTitle) => {
                editor.updateShape({
                  id: expandedTarget.id as TLShapeId,
                  type: 'spec' as 'embed',
                  props: { title: nextTitle } as never,
                });
              }
            : undefined
        }
        expandedSpecEditorSlot={
          expandedTarget?.kind === 'spec' ? (
            <SpecDocumentEditor
              key={expandedTarget.docId}
              docId={expandedTarget.docId}
              file={expandedTarget.file}
              initialMarkdown={expandedTarget.markdown}
              user={{
                name: currentUser.name || 'Local reviewer',
                color: currentUser.color || '#006DEB',
              }}
              onMarkdownChange={(nextMarkdown) => {
                editor.updateShape({
                  id: expandedTarget.id as TLShapeId,
                  type: 'spec' as 'embed',
                  props: { markdown: nextMarkdown } as never,
                });
              }}
              onCollaboratorsChange={setSpecCollaborators}
            />
          ) : undefined
        }
      />
      {placingSpec && (
        <div
          className="sc-placement-layer"
          aria-label="Click on canvas to place Spec"
          onPointerMove={(event) => setCursorPos({ x: event.clientX, y: event.clientY })}
          onPointerDown={(event) => {
            event.stopPropagation();
            if (event.button !== 0) {
              setPlacingSpec(false);
              return;
            }
            const pagePoint = editor.screenToPage({ x: event.clientX, y: event.clientY });
            setPlacingSpec(false);
            createSpecAt(pagePoint);
          }}
        />
      )}
      {placingSpec && cursorPos && (
        <div
          className="sc-ghost-preview"
          style={{
            left: cursorPos.x,
            top: cursorPos.y,
            width: 560,
            height: 640,
            transform: `translate(-50%, -50%) scale(${zoomFactor})`,
            opacity: 0.52,
          }}
        >
          <SpecCardView
            title={`Spec ${nextSpecNumber}`}
            markdown={DEFAULT_SPEC_MARKDOWN}
            w={560}
            zoom={zoomFactor}
            interactive={false}
          />
        </div>
      )}
      {!placingSpec && currentToolId === 'note' && cursorPos && (
        <div
          className="sc-ghost-preview tl-note__container"
          style={{
            left: cursorPos.x,
            top: cursorPos.y,
            width: 200,
            height: 200,
            transform: `translate(-50%, -50%) scale(${zoomFactor})`,
            backgroundColor: nextNoteColors.backgroundColor,
            borderColor: nextNoteColors.borderColor,
            opacity: 0.55,
          }}
        />
      )}
      {minimapVisible && (
        <div
          className="sc-interactive"
          style={{
            position: 'fixed',
            right: commentsOpen ? 'calc(var(--sc-drawer-w) + 20px)' : 12,
            bottom: 56,
            zIndex: 355,
            borderRadius: 'var(--sc-radius-md)',
            border: '1px solid var(--sc-border)',
            overflow: 'hidden',
            boxShadow: 'var(--sc-shadow-pill)',
            background: 'var(--sc-bar-bg)',
          }}
        >
          <DefaultMinimap />
        </div>
      )}
    </>
  );
}
