import { useMemo, useState } from 'react';
import {
  BookmarkHollowIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ComponentIcon,
  CopyIcon,
  DocumentIcon,
  EllipsisIcon,
  FolderIcon,
  LockIcon,
  PlusIcon,
  SearchIcon,
  SidebarToggleIcon,
  TrashIcon,
  UnlockIcon,
} from '@storybook/icons';
import {
  ScButton,
  ScCollapsible,
  ScCollapsibleContent,
  ScCollapsibleTrigger,
  ScDropdownMenu,
  ScDropdownMenuContent,
  ScDropdownMenuItem,
  ScDropdownMenuSeparator,
  ScDropdownMenuTrigger,
  ScTabs,
  ScTabsContent,
  ScTabsList,
  ScTabsTrigger,
  stopCanvasEvent,
} from '../ui/primitives.tsx';
import { SpecDocIcon } from '../ui/icons.tsx';
import type { CanvasShellModel, ShellOutlineItem, ShellStoryCatalogEntry } from './types.ts';

function storyDisplayName(story: ShellStoryCatalogEntry): string {
  const title = story.title.includes('/')
    ? story.title.slice(story.title.indexOf('/') + 1)
    : story.title;
  return `${title.split('/').join(' · ')} — ${story.name}`;
}

function OutlineRow({
  item,
  depth,
  model,
}: {
  item: ShellOutlineItem;
  depth: number;
  model: CanvasShellModel;
}) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = Boolean(item.children?.length);

  const icon =
    item.kind === 'section' ? (
      <FolderIcon size={13} className="sc-icon-component" />
    ) : item.kind === 'story' ? (
      <BookmarkHollowIcon size={13} className="sc-icon-story" />
    ) : item.kind === 'spec' ? (
      <SpecDocIcon size={13} className="sc-icon-spec" />
    ) : item.kind === 'note' ? (
      <DocumentIcon size={13} />
    ) : (
      <ComponentIcon size={13} className="sc-icon-component" />
    );

  return (
    <>
      <div
        className="sc-row"
        role="button"
        tabIndex={0}
        data-active={item.selected ? 'true' : undefined}
        style={{ paddingLeft: `${10 + depth * 14}px` }}
        onClick={() => model.onFocusOutlineItem(item)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            model.onFocusOutlineItem(item);
          }
        }}
      >
        {hasChildren ? (
          <button
            type="button"
            className="sc-btn sc-btn--icon sc-btn--sm"
            style={{ width: 16, height: 16 }}
            aria-label={expanded ? 'Collapse section' : 'Expand section'}
            onClick={(event) => {
              event.stopPropagation();
              setExpanded((prev) => !prev);
            }}
          >
            {expanded ? <ChevronDownIcon size={10} /> : <ChevronRightIcon size={10} />}
          </button>
        ) : (
          <span
            style={{ width: 14, display: 'inline-flex', justifyContent: 'center', opacity: 0.72 }}
          >
            {icon}
          </span>
        )}
        <span className="sc-row-label" title={item.label}>
          {item.label}
        </span>
        {item.meta && <span className="sc-row-meta">{item.meta}</span>}
        {model.mode === 'edit' && (
          <span className="sc-row-actions">
            {model.onToggleLockItem && (
              <ScButton
                size="sm"
                iconOnly
                aria-label={item.locked ? 'Unlock' : 'Lock'}
                tooltip={item.locked ? 'Unlock' : 'Lock'}
                onClick={(event) => {
                  event.stopPropagation();
                  model.onToggleLockItem?.(item.id);
                }}
              >
                {item.locked ? <LockIcon size={11} /> : <UnlockIcon size={11} />}
              </ScButton>
            )}
            {model.onDeleteOutlineItem && (
              <ScButton
                size="sm"
                iconOnly
                variant="danger"
                aria-label="Delete"
                tooltip="Delete"
                onClick={(event) => {
                  event.stopPropagation();
                  model.onDeleteOutlineItem?.(item.id);
                }}
              >
                <TrashIcon size={11} />
              </ScButton>
            )}
          </span>
        )}
      </div>
      {hasChildren &&
        expanded &&
        item.children!.map((child) => (
          <OutlineRow key={child.id} item={child} depth={depth + 1} model={model} />
        ))}
    </>
  );
}

export function LeftSidebar({
  model,
  activeTab,
  onTabChange,
  onCollapse,
}: {
  model: CanvasShellModel;
  activeTab: 'board' | 'stories';
  onTabChange: (tab: 'board' | 'stories') => void;
  onCollapse: () => void;
}) {
  const [pagesOpen, setPagesOpen] = useState(true);
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [storyQuery, setStoryQuery] = useState('');

  const filteredStories = useMemo(() => {
    const q = storyQuery.trim().toLowerCase();
    if (!q) return model.stories;
    return model.stories.filter((story) => {
      const full = `${story.title} ${story.name} ${story.id}`.toLowerCase();
      return full.includes(q);
    });
  }, [model.stories, storyQuery]);

  const groupedStories = useMemo(() => {
    const groups = new Map<string, ShellStoryCatalogEntry[]>();
    for (const story of filteredStories) {
      const group = story.title;
      const list = groups.get(group) ?? [];
      list.push(story);
      groups.set(group, list);
    }
    return [...groups.entries()];
  }, [filteredStories]);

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

      <ScTabs
        value={model.mode === 'edit' ? activeTab : 'board'}
        onValueChange={(value) => onTabChange(value === 'stories' ? 'stories' : 'board')}
        style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
      >
        {model.mode === 'edit' && (
          <ScTabsList aria-label="Sidebar views">
            <ScTabsTrigger value="board">Board</ScTabsTrigger>
            <ScTabsTrigger value="stories">
              Stories <span className="sc-badge">{model.stories.length}</span>
            </ScTabsTrigger>
          </ScTabsList>
        )}

        <ScTabsContent value="board" className="sc-panel-body">
          <ScCollapsible open={pagesOpen} onOpenChange={setPagesOpen} className="sc-section">
            <div className="sc-section-header">
              <ScCollapsibleTrigger className="sc-section-trigger">
                {pagesOpen ? <ChevronDownIcon size={11} /> : <ChevronRightIcon size={11} />}
                <span>Pages</span>
                <span className="sc-badge">{model.pages.length}</span>
              </ScCollapsibleTrigger>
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
            <ScCollapsibleContent className="sc-list">
              {model.pages.map((page, index) => {
                const isActive = page.id === model.activePageId;
                const isRenaming = renamingPageId === page.id;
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
                return (
                  <div
                    key={page.id}
                    className="sc-row"
                    role="button"
                    tabIndex={0}
                    data-active={isActive ? 'true' : undefined}
                    onClick={() => model.onSelectPage(page.id)}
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
                    {page.frameCount > 0 && <span className="sc-badge">{page.frameCount}</span>}
                    {model.mode === 'edit' && (
                      <span className="sc-row-actions">
                        <ScDropdownMenu>
                          <ScDropdownMenuTrigger asChild>
                            <ScButton
                              size="sm"
                              iconOnly
                              aria-label={`Page options for ${page.name}`}
                              onClick={(event) => event.stopPropagation()}
                            >
                              <EllipsisIcon size={12} />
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
                              <ScDropdownMenuItem
                                onSelect={() => model.onMovePage?.(page.id, 'up')}
                              >
                                Move up
                              </ScDropdownMenuItem>
                            )}
                            {model.onMovePage && index < model.pages.length - 1 && (
                              <ScDropdownMenuItem
                                onSelect={() => model.onMovePage?.(page.id, 'down')}
                              >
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
                      </span>
                    )}
                  </div>
                );
              })}
            </ScCollapsibleContent>
          </ScCollapsible>

          <div className="sc-sep-h" />

          <ScCollapsible open={outlineOpen} onOpenChange={setOutlineOpen} className="sc-section">
            <div className="sc-section-header">
              <ScCollapsibleTrigger className="sc-section-trigger">
                {outlineOpen ? <ChevronDownIcon size={11} /> : <ChevronRightIcon size={11} />}
                <span>Outline</span>
                <span className="sc-badge">{model.outline.length}</span>
              </ScCollapsibleTrigger>
              <ScButton
                size="sm"
                softActive
                active={model.showAnnotationsInOutline}
                aria-pressed={model.showAnnotationsInOutline}
                tooltip="Show notes & annotations in outline"
                onClick={model.onToggleAnnotationsInOutline}
              >
                Notes
              </ScButton>
            </div>
            <ScCollapsibleContent className="sc-list">
              {model.outline.length === 0 ? (
                <div className="sc-empty">No story embeds or sections on this page yet.</div>
              ) : (
                model.outline.map((item) => (
                  <OutlineRow key={item.id} item={item} depth={0} model={model} />
                ))
              )}
            </ScCollapsibleContent>
          </ScCollapsible>
        </ScTabsContent>

        {model.mode === 'edit' && (
          <ScTabsContent value="stories" className="sc-panel-body">
            <div className="sc-input-wrap">
              <span className="sc-input-icon">
                <SearchIcon size={13} />
              </span>
              <input
                className="sc-input sc-input--search"
                type="search"
                placeholder="Search stories…"
                aria-label="Search stories"
                value={storyQuery}
                onChange={(event) => setStoryQuery(event.target.value)}
              />
            </div>

            {groupedStories.length === 0 ? (
              <div className="sc-empty">No matching stories found.</div>
            ) : (
              groupedStories.map(([groupTitle, entries]) => (
                <div key={groupTitle} className="sc-section">
                  <div className="sc-menu-label" style={{ paddingLeft: 4 }}>
                    {groupTitle}
                  </div>
                  <div className="sc-list">
                    {entries.map((story) => (
                      <div
                        key={story.id}
                        className="sc-row"
                        role="button"
                        tabIndex={0}
                        title={`Insert ${storyDisplayName(story)}`}
                        onClick={() => model.onInsertStory?.(story.id)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            model.onInsertStory?.(story.id);
                          }
                        }}
                      >
                        <BookmarkHollowIcon size={13} className="sc-icon-story" />
                        <span className="sc-row-label">{story.name}</span>
                        <span className="sc-row-actions">
                          {model.onInsertResponsiveTrio && (
                            <ScButton
                              size="sm"
                              variant="subtle"
                              tooltip="Insert Mobile + Tablet + Desktop in a Section"
                              onClick={(event) => {
                                event.stopPropagation();
                                model.onInsertResponsiveTrio?.(story.id);
                              }}
                            >
                              3×
                            </ScButton>
                          )}
                          <ScButton
                            size="sm"
                            iconOnly
                            tooltip="Add to board"
                            onClick={(event) => {
                              event.stopPropagation();
                              model.onInsertStory?.(story.id);
                            }}
                          >
                            <PlusIcon size={12} />
                          </ScButton>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </ScTabsContent>
        )}
      </ScTabs>
    </aside>
  );
}
