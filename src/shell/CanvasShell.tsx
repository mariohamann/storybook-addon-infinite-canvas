import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ChevronDownIcon,
  CommentIcon,
  InfoIcon,
  PlusIcon,
  SidebarToggleIcon,
  StorybookIcon,
} from '@storybook/icons';
import type { ViewportInsets } from '../editor/camera-insets.ts';
import { CANVAS_ACTIVE_EVENT, FULLSCREEN_EVENT } from '../manager-layout.ts';
import { ExternalLinkIcon, FullscreenIcon } from '../ui/icons.tsx';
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
import { RightDrawer } from './RightDrawer.tsx';
import type { CanvasShellModel, ShellCollaborator } from './types.ts';

const SHELL_STORAGE_KEY = 'stories-canvas-shell-v1';

function getStorybookChannel() {
  return (
    window as unknown as {
      __STORYBOOK_ADDONS_CHANNEL__?: { emit: (event: string, payload?: unknown) => void };
    }
  ).__STORYBOOK_ADDONS_CHANNEL__;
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
  rightTab: 'comments' | 'specs';
}

function loadShellState(): PersistedShellState {
  try {
    const raw = localStorage.getItem(SHELL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedShellState>;
      return {
        leftOpen: Boolean(parsed.leftOpen),
        rightOpen: Boolean(parsed.rightOpen),
        rightTab: parsed.rightTab === 'specs' ? 'specs' : 'comments',
      };
    }
  } catch {
    // Ignore storage errors and use default collapsed Figma UI3 state.
  }
  return { leftOpen: false, rightOpen: false, rightTab: 'comments' };
}

export function CanvasShell({
  model,
  portalContainer,
  requestStoriesTabSignal,
  requestSpecsTabSignal,
  onInsetsChange,
  expandedTarget,
  expandedCollaborators,
  onCloseExpanded,
  onExpandedTitleChange,
  expandedSpecEditorSlot,
}: {
  model: CanvasShellModel;
  portalContainer: HTMLElement | null;
  requestStoriesTabSignal?: number;
  requestSpecsTabSignal?: number;
  onInsetsChange?: (insets: ViewportInsets) => void;
  expandedTarget?: ExpandedTarget | null;
  expandedCollaborators?: ShellCollaborator[];
  onCloseExpanded?: () => void;
  onExpandedTitleChange?: (title: string) => void;
  expandedSpecEditorSlot?: ReactNode;
}) {
  const [persisted, setPersisted] = useState<PersistedShellState>(() => loadShellState());
  const [leftTab, setLeftTab] = useState<'board' | 'stories'>('board');

  const { leftOpen, rightOpen, rightTab } = persisted;

  useEffect(() => {
    const storyId = new URLSearchParams(window.location.search).get('id');
    if (storyId) {
      getStorybookChannel()?.emit(CANVAS_ACTIVE_EVENT, { storyId });
    }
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
    if (!requestStoriesTabSignal) return;
    setLeftTab('stories');
    setPersisted((prev) => ({ ...prev, leftOpen: true }));
  }, [requestStoriesTabSignal]);

  useEffect(() => {
    if (!requestSpecsTabSignal) return;
    setPersisted((prev) => ({ ...prev, rightOpen: true, rightTab: 'specs' }));
  }, [requestSpecsTabSignal]);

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

  const toggleRightDrawer = (tab: 'comments' | 'specs') => {
    setPersisted((prev) => {
      if (prev.rightOpen && prev.rightTab === tab) {
        return { ...prev, rightOpen: false };
      }
      return { ...prev, rightOpen: true, rightTab: tab };
    });
  };

  const topRightOffset = rightOpen ? 'calc(var(--sc-drawer-w) + 20px)' : '12px';

  return (
    <ScPortalProvider value={portalContainer}>
      <ScTooltipProvider>
        <div className="sc-overlay">
          {/* Top-left: either collapsed Figma UI3 pill or expanded LeftSidebar */}
          {leftOpen ? (
            <LeftSidebar
              model={model}
              activeTab={leftTab}
              onTabChange={setLeftTab}
              onCollapse={() => setPersisted((prev) => ({ ...prev, leftOpen: false }))}
            />
          ) : (
            <div
              className="sc-pill sc-top-left-pill sc-interactive"
              aria-label="Board navigation"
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
                  <ScButton aria-label="Switch page">
                    <span
                      style={{
                        maxWidth: 148,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {activePage?.name ?? 'Pages'}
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
                      {page.frameCount > 0 && (
                        <span className="sc-badge" style={{ marginLeft: 8 }}>
                          {page.frameCount}
                        </span>
                      )}
                    </ScDropdownMenuCheckboxItem>
                  ))}
                  {model.mode === 'edit' && model.onCreatePage && (
                    <>
                      <ScDropdownMenuSeparator />
                      <ScDropdownMenuItem onSelect={model.onCreatePage}>
                        <PlusIcon size={12} /> New page
                      </ScDropdownMenuItem>
                    </>
                  )}
                </ScDropdownMenuContent>
              </ScDropdownMenu>

              <div className="sc-sep-v" />

              <ScButton
                iconOnly
                aria-label="Expand sidebar"
                tooltip="Show pages & outline"
                shortcut="⌘\"
                onClick={() => setPersisted((prev) => ({ ...prev, leftOpen: true }))}
              >
                <SidebarToggleIcon size={14} />
              </ScButton>
            </div>
          )}

          {/* Contextual floating selection bar (edit mode) */}
          {model.selectionBarSlot && (
            <div
              className="sc-selection-bar-wrap sc-interactive"
              onPointerDown={stopCanvasEvent}
              onWheel={stopCanvasEvent}
            >
              {model.selectionBarSlot}
            </div>
          )}

          {/* Top-right floating pill (shifts left smoothly when RightDrawer is open) */}
          <div
            className="sc-pill sc-top-right-pill sc-interactive"
            style={{ right: topRightOffset }}
            aria-label="Board controls"
            onPointerDown={stopCanvasEvent}
            onWheel={stopCanvasEvent}
          >
            {model.collaborators && model.collaborators.length > 0 && (
              <>
                <div style={{ display: 'inline-flex', alignItems: 'center', paddingLeft: 4 }}>
                  {model.collaborators.slice(0, 4).map((person) => (
                    <button
                      key={person.id}
                      type="button"
                      className="sc-avatar"
                      data-following={person.following ? 'true' : undefined}
                      style={{ background: person.color, marginLeft: -4 }}
                      title={
                        person.following
                          ? `Following ${person.name} (click to stop)`
                          : `Follow ${person.name}`
                      }
                      onClick={() => model.onFollowCollaborator?.(person.id)}
                    >
                      {(person.name || '?').slice(0, 1).toUpperCase()}
                    </button>
                  ))}
                </div>
                <div className="sc-sep-v" />
              </>
            )}

            <span
              className={`sc-status-dot sc-status-dot--${model.status.state}`}
              title={model.status.message}
              style={{ margin: '0 4px' }}
            />

            <ScDropdownMenu>
              <ScDropdownMenuTrigger asChild>
                <ScButton aria-label="Zoom options">
                  <span style={{ fontFamily: 'var(--sc-font-mono)', fontSize: 11 }}>
                    {Math.round(model.zoomPercent)}%
                  </span>
                  <ChevronDownIcon size={10} />
                </ScButton>
              </ScDropdownMenuTrigger>
              <ScDropdownMenuContent align="end">
                <ScDropdownMenuItem shortcut="⌘+" onSelect={model.onZoomIn}>
                  Zoom in
                </ScDropdownMenuItem>
                <ScDropdownMenuItem shortcut="⌘-" onSelect={model.onZoomOut}>
                  Zoom out
                </ScDropdownMenuItem>
                <ScDropdownMenuItem shortcut="⇧0" onSelect={model.onZoom100}>
                  Zoom to 100%
                </ScDropdownMenuItem>
                <ScDropdownMenuItem shortcut="⇧1" onSelect={model.onZoomFit}>
                  Zoom to fit
                </ScDropdownMenuItem>
                {model.onZoomSelection && (
                  <ScDropdownMenuItem shortcut="⇧2" onSelect={model.onZoomSelection}>
                    Zoom to selection
                  </ScDropdownMenuItem>
                )}
                {model.onToggleMinimap && (
                  <>
                    <ScDropdownMenuSeparator />
                    <ScDropdownMenuCheckboxItem
                      checked={Boolean(model.minimapVisible)}
                      onSelect={model.onToggleMinimap}
                    >
                      Show minimap
                    </ScDropdownMenuCheckboxItem>
                  </>
                )}
              </ScDropdownMenuContent>
            </ScDropdownMenu>

            <div className="sc-sep-v" />

            <ScButton
              softActive
              active={rightOpen && rightTab === 'comments'}
              aria-label="Toggle comments drawer"
              tooltip="Comments"
              onClick={() => toggleRightDrawer('comments')}
            >
              <CommentIcon size={13} />
              {openCommentCount > 0 && (
                <span className="sc-badge sc-badge--accent">{openCommentCount}</span>
              )}
            </ScButton>

            <ScButton
              iconOnly
              softActive
              active={rightOpen && rightTab === 'specs'}
              aria-label="Toggle specs drawer"
              tooltip="Story specs & board info"
              onClick={() => toggleRightDrawer('specs')}
            >
              <InfoIcon size={13} />
            </ScButton>

            <ScButton
              iconOnly
              aria-label="Open canvas in isolation mode"
              tooltip="Open in isolation mode (new tab)"
              onClick={openInIsolationMode}
            >
              <ExternalLinkIcon size={14} />
            </ScButton>

            <ScButton
              iconOnly
              aria-label="Toggle fullscreen"
              tooltip="Toggle fullscreen"
              shortcut="F"
              onClick={triggerFullscreen}
            >
              <FullscreenIcon size={14} />
            </ScButton>
          </div>

          {/* Expanded Right Drawer */}
          {rightOpen && (
            <RightDrawer
              model={model}
              activeTab={rightTab}
              onTabChange={(tab) => setPersisted((prev) => ({ ...prev, rightTab: tab }))}
              onClose={() => setPersisted((prev) => ({ ...prev, rightOpen: false }))}
            />
          )}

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
              openCommentCount={openCommentCount}
              onClose={onCloseExpanded}
              onToggleComments={() => toggleRightDrawer('comments')}
              onTitleChange={onExpandedTitleChange}
              specEditorSlot={expandedSpecEditorSlot}
            />
          )}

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
