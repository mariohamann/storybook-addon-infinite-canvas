import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ChevronDownIcon,
  CloseIcon,
  CommentIcon,
  ExpandIcon,
  EyeIcon,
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
  IcButton,
  IcDropdownMenu,
  IcDropdownMenuCheckboxItem,
  IcDropdownMenuContent,
  IcDropdownMenuItem,
  IcDropdownMenuSeparator,
  IcDropdownMenuTrigger,
  IcPopover,
  IcPopoverContent,
  IcPopoverTrigger,
  IcPortalProvider,
  IcTooltipProvider,
  stopCanvasEvent,
} from '../ui/primitives.tsx';
import { ExpandedOverlay, type ExpandedTarget } from './ExpandedOverlay.tsx';
import { LeftSidebar } from './LeftSidebar.tsx';
import { PresencePopover, SpotlightStatusBanner } from './PresencePopover.tsx';
import { RightDrawer } from './RightDrawer.tsx';
import { StoryPickerDialog, type StoryPickerState } from './StoryPickerDialog.tsx';
import type { CanvasShellModel, ShellCollaborator } from './types.ts';

const SHELL_STORAGE_KEY = 'infinite-canvas-shell-v1';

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

  const topRightOffset = rightOpen ? 'calc(var(--ic-drawer-w) + 20px)' : '12px';

  const collaborators = model.collaborators ?? [];
  const followingPerson = collaborators.find((person) => person.following) ?? null;
  const showPresence = Boolean(model.currentUser) || collaborators.length > 0;

  return (
    <IcPortalProvider value={portalContainer}>
      <IcTooltipProvider>
        <div className="ic-overlay">
          {/* Top-left: either collapsed pill or expanded LeftSidebar */}
          {leftOpen ? (
            <LeftSidebar
              model={model}
              onCollapse={() => setPersisted((prev) => ({ ...prev, leftOpen: false }))}
            />
          ) : (
            <div
              className="ic-pill ic-top-left-pill ic-interactive"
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
                    color: 'var(--ic-accent)',
                  }}
                >
                  <StorybookIcon size={15} />
                </span>
              )}

              <IcDropdownMenu>
                <IcDropdownMenuTrigger asChild>
                  <IcButton aria-label={t`Switch page`}>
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
                  </IcButton>
                </IcDropdownMenuTrigger>
                <IcDropdownMenuContent align="start">
                  {model.pages.map((page) => (
                    <IcDropdownMenuCheckboxItem
                      key={page.id}
                      checked={page.id === model.activePageId}
                      onSelect={() => model.onSelectPage(page.id)}
                    >
                      <span>{page.name}</span>
                    </IcDropdownMenuCheckboxItem>
                  ))}
                  {model.mode === 'edit' && model.onCreatePage && (
                    <>
                      <IcDropdownMenuSeparator />
                      <IcDropdownMenuItem onSelect={model.onCreatePage}>
                        <PlusIcon size={12} /> {t`New page`}
                      </IcDropdownMenuItem>
                    </>
                  )}
                </IcDropdownMenuContent>
              </IcDropdownMenu>

              <div className="ic-sep-v" />

              <IcButton
                iconOnly
                aria-label={t`Expand sidebar`}
                tooltip={t`Show pages`}
                shortcut="⌘\"
                onClick={() => setPersisted((prev) => ({ ...prev, leftOpen: true }))}
              >
                <SidebarToggleIcon size={14} />
              </IcButton>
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
            className="ic-pill ic-top-right-pill ic-interactive"
            style={{ right: topRightOffset }}
            aria-label={t`Board controls`}
            onPointerDown={stopCanvasEvent}
            onWheel={stopCanvasEvent}
          >
            {model.status.state === 'error' ? (
              <>
                <span className="ic-offline-badge" title={model.status.message}>
                  {t`Offline`}
                </span>
                <div className="ic-sep-v" />
              </>
            ) : showPresence ? (
              <>
                <PresencePopover model={model} />
                <div className="ic-sep-v" />
              </>
            ) : null}

            {!model.toolbarSlot && (
              <IcButton
                softActive
                active={rightOpen}
                aria-label={t`Toggle comments drawer`}
                tooltip={t`Comments`}
                onClick={toggleRightDrawer}
              >
                <CommentIcon size={13} />
                {openCommentCount > 0 && (
                  <span className="ic-badge ic-badge--accent">{openCommentCount}</span>
                )}
              </IcButton>
            )}

            <IcButton
              iconOnly
              aria-label={t`Open canvas in isolation mode`}
              tooltip={t`Open in isolation mode`}
              onClick={openInIsolationMode}
            >
              <PopOutIcon size={14} />
            </IcButton>

            <IcButton
              iconOnly
              aria-label={isFullscreen ? t`Exit full screen` : t`Enter full screen`}
              tooltip={isFullscreen ? t`Exit full screen` : t`Enter full screen`}
              shortcut="F"
              onClick={triggerFullscreen}
            >
              {isFullscreen ? <CloseIcon size={14} /> : <ExpandIcon size={14} />}
            </IcButton>
          </div>

          {/* Bottom-center Read-only info pill (static builds only, where the edit toolbar normally sits) */}
          {!expandedTarget && model.mode === 'readonly' && (
            <div
              className="ic-bottom-toolbar-wrap ic-interactive"
              aria-label={t`Read-only notice`}
              onPointerDown={stopCanvasEvent}
              onWheel={stopCanvasEvent}
            >
              <div className="ic-pill">
                <IcPopover>
                  <IcPopoverTrigger asChild>
                    <IcButton
                      aria-label={t`Read-only preview info`}
                      tooltip={t`Read-only static build`}
                    >
                      <EyeIcon size={13} />
                      <span>{t`Read-only`}</span>
                    </IcButton>
                  </IcPopoverTrigger>
                  <IcPopoverContent side="top" align="center" className="ic-readonly-popover">
                    <div className="ic-readonly-popover-title">{t`Read-only preview`}</div>
                    <p className="ic-readonly-popover-body">
                      {t`This is a static Storybook build. You can pan, zoom, interact with live components, and read specs & comments.`}
                    </p>
                    <p className="ic-readonly-popover-body">
                      {t`Run Storybook locally to unlock full editing — draw, arrange stories, edit Git-backed Markdown specs, and collaborate live with teammates and AI agents.`}
                    </p>
                  </IcPopoverContent>
                </IcPopover>
              </div>
            </div>
          )}

          {/* Bottom-right Zoom pill (shifts left smoothly when RightDrawer is open) */}
          {!expandedTarget && (
            <div
              className="ic-pill ic-bottom-right-pill ic-interactive"
              style={{ right: topRightOffset }}
              aria-label={t`Zoom controls`}
              onPointerDown={stopCanvasEvent}
              onWheel={stopCanvasEvent}
            >
              <IcDropdownMenu>
                <IcDropdownMenuTrigger asChild>
                  <IcButton aria-label={t`Zoom options`}>
                    <span style={{ fontFamily: 'var(--ic-font-mono)', fontSize: 11 }}>
                      {Math.round(model.zoomPercent)}%
                    </span>
                    <ChevronDownIcon size={10} />
                  </IcButton>
                </IcDropdownMenuTrigger>
                <IcDropdownMenuContent side="top" align="end">
                  <IcDropdownMenuItem shortcut="⌘+" onSelect={model.onZoomIn}>
                    {t`Zoom in`}
                  </IcDropdownMenuItem>
                  <IcDropdownMenuItem shortcut="⌘-" onSelect={model.onZoomOut}>
                    {t`Zoom out`}
                  </IcDropdownMenuItem>
                  <IcDropdownMenuItem shortcut="⇧0" onSelect={model.onZoom100}>
                    {t`Zoom to 100%`}
                  </IcDropdownMenuItem>
                  <IcDropdownMenuItem shortcut="⇧1" onSelect={model.onZoomFit}>
                    {t`Zoom to fit`}
                  </IcDropdownMenuItem>
                  {model.onZoomSelection && (
                    <IcDropdownMenuItem shortcut="⇧2" onSelect={model.onZoomSelection}>
                      {t`Zoom to selection`}
                    </IcDropdownMenuItem>
                  )}
                  {model.onToggleMinimap && (
                    <>
                      <IcDropdownMenuSeparator />
                      <IcDropdownMenuCheckboxItem
                        checked={Boolean(model.minimapVisible)}
                        onSelect={model.onToggleMinimap}
                      >
                        {t`Show minimap`}
                      </IcDropdownMenuCheckboxItem>
                    </>
                  )}
                </IcDropdownMenuContent>
              </IcDropdownMenu>
            </div>
          )}

          {/* Expanded Comments Drawer */}
          {rightOpen && <RightDrawer model={model} onClose={() => setRightOpen(false)} />}

          {/* Bottom floating collaboration toolbar (edit mode) */}
          {model.toolbarSlot && !expandedTarget && (
            <div
              className="ic-bottom-toolbar-wrap ic-interactive"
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
            <div className="ic-save-banner ic-interactive" role="status">
              {model.status.message}
            </div>
          ) : (
            <span className="ic-sr-only" role="status">
              {model.status.message}
            </span>
          )}
        </div>
      </IcTooltipProvider>
    </IcPortalProvider>
  );
}
