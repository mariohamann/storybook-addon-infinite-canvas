import { useEffect, useRef, useState } from 'react';
import {
  CopyIcon,
  EllipsisIcon,
  LinkIcon,
  PlusIcon,
  SidebarToggleIcon,
  TrashIcon,
} from '@storybook/icons';
import { t } from 'ttag';
import {
  IcButton,
  IcDropdownMenu,
  IcDropdownMenuContent,
  IcDropdownMenuItem,
  IcDropdownMenuSeparator,
  IcDropdownMenuTrigger,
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
  const listRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pageId: string;
    startY: number;
    active: boolean;
    drop: { id: string; position: 'before' | 'after' } | null;
  } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;
      if (!drag.active) {
        if (Math.abs(event.clientY - drag.startY) < 5) return;
        drag.active = true;
        setDraggingPageId(drag.pageId);
      }
      const listEl = listRef.current;
      if (!listEl) return;
      const rows = Array.from(listEl.querySelectorAll<HTMLElement>('[data-page-id]'));
      let nextDrop: { id: string; position: 'before' | 'after' } | null = null;
      for (const row of rows) {
        const id = row.dataset.pageId;
        if (!id || id === drag.pageId) continue;
        const rect = row.getBoundingClientRect();
        if (event.clientY >= rect.top && event.clientY <= rect.bottom) {
          const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;
          nextDrop = { id, position: ratio < 0.5 ? 'before' : 'after' };
          break;
        }
      }
      drag.drop = nextDrop;
      setDropPage(nextDrop);
    };

    const onPointerUp = () => {
      const drag = dragStateRef.current;
      if (!drag) return;
      dragStateRef.current = null;
      if (drag.active) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
        if (drag.drop && drag.drop.id !== drag.pageId) {
          model.onReorderPage?.(drag.pageId, drag.drop.id, drag.drop.position);
        }
      }
      setDraggingPageId(null);
      setDropPage(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [model]);

  const commitRename = () => {
    if (renamingPageId && renameDraft.trim()) {
      model.onRenamePage?.(renamingPageId, renameDraft.trim());
    }
    setRenamingPageId(null);
  };

  return (
    <aside
      className="ic-sidebar-left ic-interactive"
      aria-label={t`Canvas navigation`}
      onPointerDown={stopCanvasEvent}
      onWheel={stopCanvasEvent}
    >
      <div className="ic-panel-header" style={{ minHeight: 40, padding: '6px 6px 6px 8px' }}>
        <div className="ic-panel-title-group">
          {model.mainMenuTrigger}
          <span className="ic-panel-title">{model.boardTitle ?? t`Infinite Canvas`}</span>
        </div>
        <IcButton
          iconOnly
          aria-label={t`Collapse sidebar`}
          tooltip={t`Collapse sidebar`}
          shortcut="⌘\"
          onClick={onCollapse}
        >
          <SidebarToggleIcon size={14} />
        </IcButton>
      </div>

      <div className="ic-panel-body">
        <div className="ic-section">
          <div className="ic-section-header">
            <span className="ic-menu-label" style={{ paddingLeft: 4 }}>
              {t`Pages`}
            </span>
            {model.mode === 'edit' && model.onCreatePage && (
              <IcButton
                size="sm"
                iconOnly
                aria-label={t`Add page`}
                tooltip={t`Add page`}
                onClick={model.onCreatePage}
              >
                <PlusIcon size={13} />
              </IcButton>
            )}
          </div>

          <div className="ic-list" ref={listRef}>
            {model.pages.map((page, index) => {
              const isActive = page.id === model.activePageId;
              const isRenaming = renamingPageId === page.id;
              const isMenuOpen = openMenuPageId === page.id;
              if (isRenaming) {
                return (
                  <input
                    key={page.id}
                    className="ic-input"
                    aria-label={t`Rename page`}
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
                  data-page-id={page.id}
                  className="ic-row ic-page-row"
                  role="button"
                  tabIndex={0}
                  data-active={isActive ? 'true' : undefined}
                  data-drop={pageDropPos}
                  style={{
                    opacity: draggingPageId === page.id ? 0.45 : 1,
                    cursor: canDragPage
                      ? draggingPageId === page.id
                        ? 'grabbing'
                        : 'grab'
                      : undefined,
                  }}
                  onPointerDown={(event) => {
                    if (!canDragPage || event.button !== 0) return;
                    if ((event.target as HTMLElement).closest('button')) return;
                    dragStateRef.current = {
                      pageId: page.id,
                      startY: event.clientY,
                      active: false,
                      drop: null,
                    };
                  }}
                  onClick={() => {
                    if (suppressClickRef.current) return;
                    model.onSelectPage(page.id);
                  }}
                  onContextMenu={(event) => {
                    if (model.mode !== 'edit') return;
                    event.preventDefault();
                    event.stopPropagation();
                    setOpenMenuPageId(page.id);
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
                  <span className="ic-row-label" title={page.name}>
                    {page.name}
                  </span>
                  {model.mode === 'edit' && (isActive || isMenuOpen) && (
                    <IcDropdownMenu
                      open={isMenuOpen}
                      onOpenChange={(open) => setOpenMenuPageId(open ? page.id : null)}
                    >
                      <IcDropdownMenuTrigger asChild>
                        <IcButton
                          size="sm"
                          iconOnly
                          aria-label={t`Page options for ${page.name}`}
                          style={
                            !isActive && isMenuOpen
                              ? { width: 1, opacity: 0, padding: 0, overflow: 'hidden' }
                              : undefined
                          }
                          onClick={(event) => event.stopPropagation()}
                        >
                          <EllipsisIcon size={13} />
                        </IcButton>
                      </IcDropdownMenuTrigger>
                      <IcDropdownMenuContent align="end">
                        {model.onRenamePage && (
                          <IcDropdownMenuItem
                            onSelect={() => {
                              setRenamingPageId(page.id);
                              setRenameDraft(page.name);
                            }}
                          >
                            {t`Rename`}
                          </IcDropdownMenuItem>
                        )}
                        {model.onDuplicatePage && (
                          <IcDropdownMenuItem onSelect={() => model.onDuplicatePage?.(page.id)}>
                            <CopyIcon size={12} /> {t`Duplicate`}
                          </IcDropdownMenuItem>
                        )}
                        {model.onCopyPageLink && (
                          <IcDropdownMenuItem onSelect={() => model.onCopyPageLink?.(page.id)}>
                            <LinkIcon size={12} /> {t`Copy link`}
                          </IcDropdownMenuItem>
                        )}
                        {model.onMovePage && index > 0 && (
                          <IcDropdownMenuItem onSelect={() => model.onMovePage?.(page.id, 'up')}>
                            {t`Move up`}
                          </IcDropdownMenuItem>
                        )}
                        {model.onMovePage && index < model.pages.length - 1 && (
                          <IcDropdownMenuItem onSelect={() => model.onMovePage?.(page.id, 'down')}>
                            {t`Move down`}
                          </IcDropdownMenuItem>
                        )}
                        {model.onDeletePage && model.pages.length > 1 && (
                          <>
                            <IcDropdownMenuSeparator />
                            <IcDropdownMenuItem
                              danger
                              onSelect={() => model.onDeletePage?.(page.id)}
                            >
                              <TrashIcon size={12} /> {t`Delete page`}
                            </IcDropdownMenuItem>
                          </>
                        )}
                      </IcDropdownMenuContent>
                    </IcDropdownMenu>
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
