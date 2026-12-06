import { useState } from 'react';
import { CopyIcon, EllipsisIcon, PlusIcon, SidebarToggleIcon, TrashIcon } from '@storybook/icons';
import {
  ScButton,
  ScDropdownMenu,
  ScDropdownMenuContent,
  ScDropdownMenuItem,
  ScDropdownMenuSeparator,
  ScDropdownMenuTrigger,
  stopCanvasEvent,
} from '../ui/primitives.tsx';
import type { CanvasShellModel } from './types.ts';

export function LeftSidebar({
  model,
  onCollapse,
}: {
  model: CanvasShellModel;
  onCollapse: () => void;
}) {
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [openMenuPageId, setOpenMenuPageId] = useState<string | null>(null);
  const [draggingPageId, setDraggingPageId] = useState<string | null>(null);
  const [dropPage, setDropPage] = useState<{ id: string; position: 'before' | 'after' } | null>(
    null,
  );

  const commitRename = () => {
    if (renamingPageId && renameDraft.trim()) {
      model.onRenamePage?.(renamingPageId, renameDraft.trim());
    }
    setRenamingPageId(null);
  };

  return (
    <aside
      className="sc-sidebar-left sc-interactive"
      aria-label="Canvas navigation"
      onPointerDown={stopCanvasEvent}
      onWheel={stopCanvasEvent}
    >
      <div className="sc-panel-header">
        <div className="sc-panel-title-group">
          {model.mainMenuTrigger}
          <div style={{ minWidth: 0 }}>
            <div className="sc-panel-title">{model.boardTitle ?? 'Stories Canvas'}</div>
            <div className="sc-panel-subtitle">
              {model.mode === 'readonly' ? 'Static snapshot' : 'Collaborative board'}
            </div>
          </div>
        </div>
        <ScButton
          iconOnly
          aria-label="Collapse sidebar"
          tooltip="Collapse sidebar"
          shortcut="⌘\"
          onClick={onCollapse}
        >
          <SidebarToggleIcon size={14} />
        </ScButton>
      </div>

      <div className="sc-panel-body">
        <div className="sc-section">
          <div className="sc-section-header">
            <span className="sc-menu-label" style={{ paddingLeft: 4 }}>
              Pages
            </span>
            {model.mode === 'edit' && model.onCreatePage && (
              <ScButton
                size="sm"
                iconOnly
                aria-label="Add page"
                tooltip="Add page"
                onClick={model.onCreatePage}
              >
                <PlusIcon size={13} />
              </ScButton>
            )}
          </div>

          <div className="sc-list">
            {model.pages.map((page, index) => {
              const isActive = page.id === model.activePageId;
              const isRenaming = renamingPageId === page.id;
              const isMenuOpen = openMenuPageId === page.id;
              if (isRenaming) {
                return (
                  <input
                    key={page.id}
                    className="sc-input"
                    aria-label="Rename page"
                    autoFocus
                    value={renameDraft}
                    onChange={(event) => setRenameDraft(event.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') commitRename();
                      if (event.key === 'Escape') setRenamingPageId(null);
                    }}
                  />
                );
              }
              const canDragPage = model.mode === 'edit' && Boolean(model.onReorderPage);
              const pageDropPos = dropPage?.id === page.id ? dropPage.position : undefined;
              return (
                <div
                  key={page.id}
                  className="sc-row sc-page-row"
                  role="button"
                  tabIndex={0}
                  draggable={canDragPage}
                  data-active={isActive ? 'true' : undefined}
                  data-drop={pageDropPos}
                  style={{ opacity: draggingPageId === page.id ? 0.45 : 1 }}
                  onClick={() => model.onSelectPage(page.id)}
                  onContextMenu={(event) => {
                    if (model.mode !== 'edit') return;
                    event.preventDefault();
                    event.stopPropagation();
                    setOpenMenuPageId(page.id);
                  }}
                  onDragStart={(event) => {
                    if (!canDragPage) return;
                    event.dataTransfer?.setData('text/plain', page.id);
                    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
                    setDraggingPageId(page.id);
                  }}
                  onDragOver={(event) => {
                    if (!canDragPage || !draggingPageId || draggingPageId === page.id) return;
                    event.preventDefault();
                    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
                    const rect = event.currentTarget.getBoundingClientRect();
                    const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;
                    setDropPage({ id: page.id, position: ratio < 0.5 ? 'before' : 'after' });
                  }}
                  onDrop={(event) => {
                    if (!canDragPage || !draggingPageId || draggingPageId === page.id) return;
                    event.preventDefault();
                    model.onReorderPage?.(draggingPageId, page.id, pageDropPos ?? 'after');
                    setDraggingPageId(null);
                    setDropPage(null);
                  }}
                  onDragEnd={() => {
                    setDraggingPageId(null);
                    setDropPage(null);
                  }}
                  onDoubleClick={() => {
                    if (model.mode === 'edit' && model.onRenamePage) {
                      setRenamingPageId(page.id);
                      setRenameDraft(page.name);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      model.onSelectPage(page.id);
                    }
                  }}
                >
                  <span className="sc-row-label" title={page.name}>
                    {page.name}
                  </span>
                  {model.mode === 'edit' && (isActive || isMenuOpen) && (
                    <ScDropdownMenu
                      open={isMenuOpen}
                      onOpenChange={(open) => setOpenMenuPageId(open ? page.id : null)}
                    >
                      <ScDropdownMenuTrigger asChild>
                        <ScButton
                          size="sm"
                          iconOnly
                          aria-label={`Page options for ${page.name}`}
                          style={
                            !isActive && isMenuOpen
                              ? { width: 1, opacity: 0, padding: 0, overflow: 'hidden' }
                              : undefined
                          }
                          onClick={(event) => event.stopPropagation()}
                        >
                          <EllipsisIcon size={13} />
                        </ScButton>
                      </ScDropdownMenuTrigger>
                      <ScDropdownMenuContent align="end">
                        {model.onRenamePage && (
                          <ScDropdownMenuItem
                            onSelect={() => {
                              setRenamingPageId(page.id);
                              setRenameDraft(page.name);
                            }}
                          >
                            Rename
                          </ScDropdownMenuItem>
                        )}
                        {model.onDuplicatePage && (
                          <ScDropdownMenuItem onSelect={() => model.onDuplicatePage?.(page.id)}>
                            <CopyIcon size={12} /> Duplicate
                          </ScDropdownMenuItem>
                        )}
                        {model.onMovePage && index > 0 && (
                          <ScDropdownMenuItem onSelect={() => model.onMovePage?.(page.id, 'up')}>
                            Move up
                          </ScDropdownMenuItem>
                        )}
                        {model.onMovePage && index < model.pages.length - 1 && (
                          <ScDropdownMenuItem onSelect={() => model.onMovePage?.(page.id, 'down')}>
                            Move down
                          </ScDropdownMenuItem>
                        )}
                        {model.onDeletePage && model.pages.length > 1 && (
                          <>
                            <ScDropdownMenuSeparator />
                            <ScDropdownMenuItem
                              danger
                              onSelect={() => model.onDeletePage?.(page.id)}
                            >
                              <TrashIcon size={12} /> Delete page
                            </ScDropdownMenuItem>
                          </>
                        )}
                      </ScDropdownMenuContent>
                    </ScDropdownMenu>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}
