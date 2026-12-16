import type { ReactNode } from 'react';

export interface ShellPageItem {
  id: string;
  name: string;
  frameCount: number;
  commentCount: number;
}

export type ShellOutlineKind = 'section' | 'story' | 'spec' | 'note' | 'annotation';

export interface ShellOutlineItem {
  id: string;
  kind: ShellOutlineKind;
  label: string;
  meta?: string;
  storyId?: string;
  selected?: boolean;
  locked?: boolean;
  children?: ShellOutlineItem[];
}

export interface ShellStoryCatalogEntry {
  id: string;
  title: string;
  name: string;
}

export interface ShellCommentMessage {
  id: string;
  author: string;
  isAgent?: boolean;
  text: string;
  createdAt?: number;
}

export interface ShellCommentThread {
  id: string;
  resolved: boolean;
  unread?: boolean;
  anchorShapeId?: string;
  anchorLabel?: string;
  anchorStoryId?: string;
  messages: ShellCommentMessage[];
}

export interface ShellSelectedStorySpec {
  shapeId: string;
  storyId: string;
  title: string;
  name: string;
  displayName: string;
  w: number;
  h: number;
  x: number;
  y: number;
  locked?: boolean;
  storyHref: string;
  anchoredComments: ShellCommentThread[];
}

export interface ShellCollaborator {
  id: string;
  name: string;
  color: string;
  following?: boolean;
  spotlighting?: boolean;
}

export type ShellCommentFilter = 'all' | 'open' | 'resolved';

export interface CanvasShellModel {
  mode: 'edit' | 'readonly';
  boardTitle?: string;
  pages: ShellPageItem[];
  activePageId: string;
  onSelectPage: (pageId: string) => void;
  onCreatePage?: () => void;
  onRenamePage?: (pageId: string, name: string) => void;
  onDuplicatePage?: (pageId: string) => void;
  onCopyPageLink?: (pageId: string) => void;
  onDeletePage?: (pageId: string) => void;
  onMovePage?: (pageId: string, direction: 'up' | 'down') => void;
  onReorderPage?: (
    sourcePageId: string,
    targetPageId: string,
    position: 'before' | 'after',
  ) => void;

  outline: ShellOutlineItem[];
  showAnnotationsInOutline: boolean;
  onToggleAnnotationsInOutline: () => void;
  onFocusOutlineItem: (item: ShellOutlineItem) => void;
  onMoveOutlineItem?: (
    sourceId: string,
    targetId: string | null,
    position: 'before' | 'after' | 'inside',
  ) => void;
  onToggleLockItem?: (id: string) => void;
  onDeleteOutlineItem?: (id: string) => void;

  stories: ShellStoryCatalogEntry[];
  onInsertStory?: (storyId: string) => void;
  onInsertStoryViewports?: (
    storyId: string,
    viewports: readonly { width: number; height: number }[],
  ) => void;

  selectedStory: ShellSelectedStorySpec | null;
  onResizeSelectedStory?: (w: number, h: number) => void;
  onChangeSelectedStory?: (shapeId: string) => void;
  onToggleLockSelectedStory?: (shapeId: string) => void;

  zoomPercent: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoom100: () => void;
  onZoomFit: () => void;
  onZoomSelection?: () => void;
  minimapVisible?: boolean;
  onToggleMinimap?: () => void;

  comments: ShellCommentThread[];
  activeCommentId: string | null;
  commentsHidden: boolean;
  onToggleCommentsHidden: () => void;
  onSelectComment: (threadId: string) => void;
  onAddCommentForShape?: (shapeId: string, text: string) => void;
  onReplyComment?: (threadId: string, text: string) => void;
  onResolveComment?: (threadId: string) => void;
  onReopenComment?: (threadId: string) => void;
  onCopyCommentLink?: (threadId: string) => void;
  onDeleteComment?: (threadId: string) => void;

  status: {
    state: 'connected' | 'saving' | 'error' | 'static';
    message: string;
  };
  currentUser?: {
    id: string;
    name: string;
    color: string;
  };
  onChangeUserName?: (name: string) => void;
  collaborators?: ShellCollaborator[];
  onFollowCollaborator?: (collaboratorId: string) => void;
  onStopFollowing?: () => void;
  spotlighting?: boolean;
  spotlightUser?: { id: string; name: string } | null;
  onToggleSpotlight?: () => void;

  onExportPng?: () => void;
  onExportSvg?: () => void;
  gridMode?: boolean;
  onToggleGrid?: () => void;
  snapMode?: boolean;
  onToggleSnap?: () => void;

  mainMenuTrigger?: ReactNode;
  toolbarSlot?: ReactNode;
  selectionBarSlot?: ReactNode;
}
