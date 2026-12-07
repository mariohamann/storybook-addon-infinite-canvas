import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ChevronDownIcon,
  CloseIcon,
  CommentIcon,
  ExpandIcon,
  PlusIcon,
  PopOutIcon,
  SidebarToggleIcon,
  StorybookIcon,
} from '@storybook/icons';
import { t } from 'ttag';
import type { ViewportInsets } from '../editor/camera-insets.ts';
import {
  CANVAS_ACTIVE_EVENT,
  FULLSCREEN_EVENT,
  FULLSCREEN_REQUEST_EVENT,
  FULLSCREEN_STATE_EVENT,
} from '../manager-layout.ts';
import {
  ScButton,
  ScDropdownMenu,
  ScDropdownMenuCheckboxItem,
  ScDropdownMenuContent,
  ScDropdownMenuItem,
  ScDropdownMenuSeparator,
  ScDropdownMenuTrigger,
  ScPortalProvider,
  ScTooltipProvider,
  stopCanvasEvent,
} from '../ui/primitives.tsx';
import { ExpandedOverlay, type ExpandedTarget } from './ExpandedOverlay.tsx';
import { LeftSidebar } from './LeftSidebar.tsx';
import { PresencePopover, SpotlightStatusBanner } from './PresencePopover.tsx';
import { RightDrawer } from './RightDrawer.tsx';
import { StoryPickerDialog, type StoryPickerState } from './StoryPickerDialog.tsx';
import type { CanvasShellModel, ShellCollaborator } from './types.ts';

const SHELL_STORAGE_KEY = 'stories-canvas-shell-v1';

function getStorybookChannel() {
  return (
    window as unknown as {
      __STORYBOOK_ADDONS_CHANNEL__?: {
        on?: (event: string, listener: (payload: unknown) => void) => void;
        off?: (event: string, listener: (payload: unknown) => void) => void;
        emit: (event: string, payload?: unknown) => void;
      };
    }
  ).__STORYBOOK_ADDONS_CHANNEL__;
}

function readInitialFullscreen(): boolean {
  if (typeof document !== 'undefined' && document.fullscreenElement) return true;
  try {
    const parentSearch = window.parent?.location?.search;
    if (parentSearch) {
      return new URLSearchParams(parentSearch).get('full') === '1';
    }
  } catch {
    // Cross-origin parent; ignore.
  }
  return false;
}

function triggerFullscreen() {
  const channel = getStorybookChannel();
  if (channel) {
    channel.emit(FULLSCREEN_EVENT);
    return;
  }
  if (document.fullscreenElement) {
    void document.exitFullscreen?.();
  } else {
    void document.documentElement.requestFullscreen?.();
  }
}

function openInIsolationMode() {
  window.open(window.location.href, '_blank', 'noopener,noreferrer');
}

interface PersistedShellState {
  leftOpen: boolean;
  rightOpen: boolean;
}

function loadShellState(): PersistedShellState {
  try {
    const raw = localStorage.getItem(SHELL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedShellState>;
      return {
        leftOpen: Boolean(parsed.leftOpen),
        rightOpen: Boolean(parsed.rightOpen),
      };
    }
  } catch {
    // Ignore storage errors and use default collapsed Figma UI3 state.
  }
  return { leftOpen: false, rightOpen: false };
}

export function CanvasShell({
  model,
  portalContainer,
  storyPicker,
  commentsOpen: controlledCommentsOpen,
  onCommentsOpenChange,
  onInsetsChange,
  expandedTarget,
  expandedCollaborators,
  onCloseExpanded,
  onExpandedTitleChange,
  expandedSpecEditorSlot,
}: {
  model: CanvasShellModel;
  portalContainer: HTMLElement | null;
  storyPicker?: StoryPickerState | null;
  commentsOpen?: boolean;
  onCommentsOpenChange?: (open: boolean) => void;
  onInsetsChange?: (insets: ViewportInsets) => void;
  expandedTarget?: ExpandedTarget | null;
  expandedCollaborators?: ShellCollaborator[];
  onCloseExpanded?: () => void;
  onExpandedTitleChange?: (title: string) => void;
  expandedSpecEditorSlot?: ReactNode;
}) {
  const [persisted, setPersisted] = useState<PersistedShellState>(() => loadShellState());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => readInitialFullscreen());

  const { leftOpen } = persisted;
  const rightOpen =
    controlledCommentsOpen !== undefined ? controlledCommentsOpen : persisted.rightOpen;

  const setRightOpen = (next: boolean) => {
    if (onCommentsOpenChange) {
      onCommentsOpenChange(next);
    } else {
      setPersisted((prev) => ({ ...prev, rightOpen: next }));
    }
  };

  useEffect(() => {
    const channel = getStorybookChannel();
    const storyId = new URLSearchParams(window.location.search).get('id');
    if (storyId) {
      channel?.emit(CANVAS_ACTIVE_EVENT, { storyId });
    }
    const handleFsState = (payload: unknown) => {
      setIsFullscreen(Boolean(payload));
    };
    channel?.on?.(FULLSCREEN_STATE_EVENT, handleFsState);
    channel?.emit(FULLSCREEN_REQUEST_EVENT);

    const handleNativeFs = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const handleResize = () => {
      channel?.emit(FULLSCREEN_REQUEST_EVENT);
    };
    document.addEventListener('fullscreenchange', handleNativeFs);
    window.addEventListener('resize', handleResize);
    return () => {
      channel?.off?.(FULLSCREEN_STATE_EVENT, handleFsState);
      document.removeEventListener('fullscreenchange', handleNativeFs);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  useEffect(() => {
    onInsetsChange?.({
      left: leftOpen ? 268 : 24,
      right: rightOpen ? 296 : 24,
      top: 64,
      bottom: model.mode === 'edit' ? 76 : 24,
    });
  }, [leftOpen, rightOpen, model.mode, onInsetsChange]);

  useEffect(() => {
    try {
      localStorage.setItem(SHELL_STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // Ignore storage quota errors.
    }
  }, [persisted]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === '\\') {
        event.preventDefault();
        setPersisted((prev) => {
          const anyOpen = prev.leftOpen || prev.rightOpen;
          return anyOpen
            ? { ...prev, leftOpen: false, rightOpen: false }
            : { ...prev, leftOpen: true };
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activePage = useMemo(
    () => model.pages.find((page) => page.id === model.activePageId) ?? model.pages[0],
    [model.pages, model.activePageId],
  );

  const openCommentCount = useMemo(
    () => model.comments.filter((thread) => !thread.resolved).length,
    [model.comments],
  );

  const toggleRightDrawer = () => {
    setRightOpen(!rightOpen);
  };

  const topRightOffset = rightOpen ? 'calc(var(--sc-drawer-w) + 20px)' : '12px';

  const collaborators = model.collaborators ?? [];
  const followingPerson = collaborators.find((person) => person.following) ?? null;
  const showPresence = Boolean(model.currentUser) || collaborators.length > 0;

  return (
    <ScPortalProvider value={portalContainer}>
      <ScTooltipProvider>
        <div className="sc-overlay">
          {/* Top-left: either collapsed pill or expanded LeftSidebar */}
          {leftOpen ? (
            <LeftSidebar
              model={model}
              onCollapse={() => setPersisted((prev) => ({ ...prev, leftOpen: false }))}
            />
          ) : (
            <div
              className="sc-pill sc-top-left-pill sc-interactive"
              aria-label={t`Board navigation`}
              onPointerDown={stopCanvasEvent}
              onWheel={stopCanvasEvent}
            >
              {model.mainMenuTrigger ?? (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '0 6px',
                    color: 'var(--sc-accent)',
                  }}
                >
                  <StorybookIcon size={15} />
                </span>
              )}

              <ScDropdownMenu>
                <ScDropdownMenuTrigger asChild>
                  <ScButton aria-label={t`Switch page`}>
                    <span
                      style={{
                        maxWidth: 148,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {activePage?.name ?? t`Pages`}
                    </span>
                    <ChevronDownIcon size={11} />
                  </ScButton>
                </ScDropdownMenuTrigger>
                <ScDropdownMenuContent align="start">
                  {model.pages.map((page) => (
                    <ScDropdownMenuCheckboxItem
                      key={page.id}
                      checked={page.id === model.activePageId}
                      onSelect={() => model.onSelectPage(page.id)}
                    >
                      <span>{page.name}</span>
                    </ScDropdownMenuCheckboxItem>
                  ))}
                  {model.mode === 'edit' && model.onCreatePage && (
                    <>
                      <ScDropdownMenuSeparator />
                      <ScDropdownMenuItem onSelect={model.onCreatePage}>
                        <PlusIcon size={12} /> {t`New page`}
                      </ScDropdownMenuItem>
                    </>
                  )}
                </ScDropdownMenuContent>
              </ScDropdownMenu>

              <div className="sc-sep-v" />

              <ScButton
                iconOnly
                aria-label={t`Expand sidebar`}
                tooltip={t`Show pages`}
                shortcut="⌘\"
                onClick={() => setPersisted((prev) => ({ ...prev, leftOpen: true }))}
              >
                <SidebarToggleIcon size={14} />
              </ScButton>
            </div>
          )}

          {/* Contextual floating selection bar anchored to selection (edit mode) */}
          {!expandedTarget && model.selectionBarSlot}

          {/* Spotlight / Following status pill */}
          {!expandedTarget && (
            <SpotlightStatusBanner
              spotlighting={model.spotlighting}
              followingPerson={followingPerson}
              onToggleSpotlight={model.onToggleSpotlight}
              onStopFollowing={model.onStopFollowing}
              onFollowCollaborator={model.onFollowCollaborator}
            />
          )}

          {/* Top-right floating pill (shifts left smoothly when RightDrawer is open) */}
          <div
            className="sc-pill sc-top-right-pill sc-interactive"
            style={{ right: topRightOffset }}
            aria-label={t`Board controls`}
            onPointerDown={stopCanvasEvent}
            onWheel={stopCanvasEvent}
          >
            {model.status.state === 'error' ? (
              <>
                <span className="sc-offline-badge" title={model.status.message}>
                  {t`Offline`}
                </span>
                <div className="sc-sep-v" />
              </>
            ) : showPresence ? (
              <>
                <PresencePopover model={model} />
                <div className="sc-sep-v" />
              </>
            ) : null}

            {!model.toolbarSlot && (
              <ScButton
                softActive
                active={rightOpen}
                aria-label={t`Toggle comments drawer`}
                tooltip={t`Comments`}
                onClick={toggleRightDrawer}
              >
                <CommentIcon size={13} />
                {openCommentCount > 0 && (
                  <span className="sc-badge sc-badge--accent">{openCommentCount}</span>
                )}
              </ScButton>
            )}

            <ScButton
              iconOnly
              aria-label={t`Open canvas in isolation mode`}
              tooltip={t`Open in isolation mode`}
              onClick={openInIsolationMode}
            >
              <PopOutIcon size={14} />
            </ScButton>

            <ScButton
              iconOnly
              aria-label={isFullscreen ? t`Exit full screen` : t`Enter full screen`}
              tooltip={isFullscreen ? t`Exit full screen` : t`Enter full screen`}
              shortcut="F"
              onClick={triggerFullscreen}
            >
              {isFullscreen ? <CloseIcon size={14} /> : <ExpandIcon size={14} />}
            </ScButton>
          </div>

          {/* Bottom-right Zoom pill (shifts left smoothly when RightDrawer is open) */}
          {!expandedTarget && (
            <div
              className="sc-pill sc-bottom-right-pill sc-interactive"
              style={{ right: topRightOffset }}
              aria-label={t`Zoom controls`}
              onPointerDown={stopCanvasEvent}
              onWheel={stopCanvasEvent}
            >
              <ScDropdownMenu>
                <ScDropdownMenuTrigger asChild>
                  <ScButton aria-label={t`Zoom options`}>
                    <span style={{ fontFamily: 'var(--sc-font-mono)', fontSize: 11 }}>
                      {Math.round(model.zoomPercent)}%
                    </span>
                    <ChevronDownIcon size={10} />
                  </ScButton>
                </ScDropdownMenuTrigger>
                <ScDropdownMenuContent side="top" align="end">
                  <ScDropdownMenuItem shortcut="⌘+" onSelect={model.onZoomIn}>
                    {t`Zoom in`}
                  </ScDropdownMenuItem>
                  <ScDropdownMenuItem shortcut="⌘-" onSelect={model.onZoomOut}>
                    {t`Zoom out`}
                  </ScDropdownMenuItem>
                  <ScDropdownMenuItem shortcut="⇧0" onSelect={model.onZoom100}>
                    {t`Zoom to 100%`}
                  </ScDropdownMenuItem>
                  <ScDropdownMenuItem shortcut="⇧1" onSelect={model.onZoomFit}>
                    {t`Zoom to fit`}
                  </ScDropdownMenuItem>
                  {model.onZoomSelection && (
                    <ScDropdownMenuItem shortcut="⇧2" onSelect={model.onZoomSelection}>
                      {t`Zoom to selection`}
                    </ScDropdownMenuItem>
                  )}
                  {model.onToggleMinimap && (
                    <>
                      <ScDropdownMenuSeparator />
                      <ScDropdownMenuCheckboxItem
                        checked={Boolean(model.minimapVisible)}
                        onSelect={model.onToggleMinimap}
                      >
                        {t`Show minimap`}
                      </ScDropdownMenuCheckboxItem>
                    </>
                  )}
                </ScDropdownMenuContent>
              </ScDropdownMenu>
            </div>
          )}

          {/* Expanded Comments Drawer */}
          {rightOpen && <RightDrawer model={model} onClose={() => setRightOpen(false)} />}

          {/* Bottom floating collaboration toolbar (edit mode) */}
          {model.toolbarSlot && !expandedTarget && (
            <div
              className="sc-bottom-toolbar-wrap sc-interactive"
              onPointerDown={stopCanvasEvent}
              onWheel={stopCanvasEvent}
            >
              {model.toolbarSlot}
            </div>
          )}

          {/* Full-screen expanded Story or Spec overlay */}
          {expandedTarget && onCloseExpanded && (
            <ExpandedOverlay
              target={expandedTarget}
              pageName={activePage?.name ?? 'Board'}
              mode={model.mode}
              collaborators={expandedCollaborators ?? model.collaborators ?? []}
              comments={model.comments}
              onAddComment={model.onAddCommentForShape}
              onReplyComment={model.onReplyComment}
              onResolveComment={model.onResolveComment}
              onReopenComment={model.onReopenComment}
              onCopyCommentLink={model.onCopyCommentLink}
              onDeleteComment={model.onDeleteComment}
              onClose={onCloseExpanded}
              onTitleChange={onExpandedTitleChange}
              specEditorSlot={expandedSpecEditorSlot}
            />
          )}

          {/* Story Picker Dialog (Insert or Change Story) */}
          <StoryPickerDialog stories={model.stories} picker={storyPicker ?? null} />

          {/* Save / connection error banner */}
          {model.status.state === 'error' ? (
            <div className="sc-save-banner sc-interactive" role="status">
              {model.status.message}
            </div>
          ) : (
            <span className="sc-sr-only" role="status">
              {model.status.message}
            </span>
          )}
        </div>
      </ScTooltipProvider>
    </ScPortalProvider>
  );
}
