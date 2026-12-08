import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkHollowIcon,
  BrowserIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  ComponentIcon,
  FolderIcon,
  GrowIcon,
  MobileIcon,
  PlusIcon,
  SearchIcon,
  TabletIcon,
} from '@storybook/icons';
import { t } from 'ttag';
import {
  IcButton,
  IcDialog,
  IcDialogContent,
  IcDialogTitle,
  IcPopover,
  IcPopoverContent,
  IcPopoverTrigger,
} from '../ui/primitives.tsx';
import {
  useViewportPresets,
  type ViewportDeviceType,
  type ViewportPreset,
} from '../viewport-presets.ts';
import type { ShellStoryCatalogEntry } from './types.ts';

const RESPONSIVE_STORAGE_KEY = 'infinite-canvas-responsive-presets-v1';

function loadSavedViewportIds(): string[] | null {
  try {
    const raw = localStorage.getItem(RESPONSIVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')) {
      return parsed;
    }
  } catch {
    // Ignore storage errors.
  }
  return null;
}

function ViewportDeviceIcon({ type }: { type: ViewportDeviceType }) {
  if (type === 'mobile') return <MobileIcon size={13} />;
  if (type === 'tablet') return <TabletIcon size={13} />;
  return <BrowserIcon size={13} />;
}

interface StoryTreeNode {
  key: string;
  label: string;
  kind: 'root' | 'folder' | 'component';
  children: StoryTreeNode[];
  stories: ShellStoryCatalogEntry[];
}

function buildStoryTree(entries: ShellStoryCatalogEntry[]): StoryTreeNode[] {
  const roots = new Map<string, StoryTreeNode>();

  const getOrCreate = (
    map: Map<string, StoryTreeNode>,
    key: string,
    label: string,
    kind: StoryTreeNode['kind'],
  ) => {
    let node = map.get(key);
    if (!node) {
      node = { key, label, kind, children: [], stories: [] };
      map.set(key, node);
    }
    return node;
  };

  for (const entry of entries) {
    const parts = entry.title
      .split('/')
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length === 0) continue;

    if (parts.length === 1) {
      const comp = getOrCreate(roots, parts[0], parts[0], 'component');
      comp.stories.push(entry);
      continue;
    }

    const rootNode = getOrCreate(roots, parts[0], parts[0], 'root');
    let parent = rootNode;
    let pathKey = parts[0];

    for (let i = 1; i < parts.length; i += 1) {
      const segment = parts[i];
      pathKey = `${pathKey}/${segment}`;
      const isLeafComponent = i === parts.length - 1;
      let child = parent.children.find((c) => c.key === pathKey);
      if (!child) {
        child = {
          key: pathKey,
          label: segment,
          kind: isLeafComponent ? 'component' : 'folder',
          children: [],
          stories: [],
        };
        parent.children.push(child);
      } else if (isLeafComponent) {
        child.kind = 'component';
      }
      parent = child;
    }
    parent.stories.push(entry);
  }

  return [...roots.values()];
}

function StoryTreeBranch({
  node,
  depth,
  mode,
  currentStoryId,
  collapsed,
  onToggleCollapse,
  onSelectStory,
  viewportPresets,
  selectedViewportIds,
  onToggleViewportId,
  onSelectAllViewports,
  openMenuStoryId,
  setOpenMenuStoryId,
  onInsertStoryViewports,
}: {
  node: StoryTreeNode;
  depth: number;
  mode: 'insert' | 'change';
  currentStoryId?: string;
  collapsed: Record<string, boolean>;
  onToggleCollapse: (key: string) => void;
  onSelectStory: (storyId: string) => void;
  viewportPresets: ViewportPreset[];
  selectedViewportIds: string[];
  onToggleViewportId: (id: string) => void;
  onSelectAllViewports: () => void;
  openMenuStoryId: string | null;
  setOpenMenuStoryId: (storyId: string | null) => void;
  onInsertStoryViewports?: (
    storyId: string,
    viewports: readonly { width: number; height: number }[],
  ) => void;
}) {
  const isCollapsed = Boolean(collapsed[node.key]);

  if (node.kind === 'root') {
    return (
      <div className="ic-story-tree-root">
        <button
          type="button"
          className="ic-story-tree-root-label"
          onClick={() => onToggleCollapse(node.key)}
        >
          {isCollapsed ? <ChevronRightIcon size={10} /> : <ChevronDownIcon size={10} />}
          <span>{node.label}</span>
        </button>
        {!isCollapsed && (
          <div className="ic-list">
            {node.children.map((child) => (
              <StoryTreeBranch
                key={child.key}
                node={child}
                depth={0}
                mode={mode}
                currentStoryId={currentStoryId}
                collapsed={collapsed}
                onToggleCollapse={onToggleCollapse}
                onSelectStory={onSelectStory}
                viewportPresets={viewportPresets}
                selectedViewportIds={selectedViewportIds}
                onToggleViewportId={onToggleViewportId}
                onSelectAllViewports={onSelectAllViewports}
                openMenuStoryId={openMenuStoryId}
                setOpenMenuStoryId={setOpenMenuStoryId}
                onInsertStoryViewports={onInsertStoryViewports}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const chosenViewports = viewportPresets.filter((p) => selectedViewportIds.includes(p.id));
  const allSelected =
    viewportPresets.length > 0 && chosenViewports.length === viewportPresets.length;

  return (
    <div>
      <button
        type="button"
        className="ic-row ic-story-tree-group"
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={() => onToggleCollapse(node.key)}
      >
        <span className="ic-story-tree-chevron">
          {isCollapsed ? <ChevronRightIcon size={11} /> : <ChevronDownIcon size={11} />}
        </span>
        {node.kind === 'folder' ? (
          <FolderIcon size={13} className="ic-icon-component" />
        ) : (
          <ComponentIcon size={13} className="ic-icon-component" />
        )}
        <span className="ic-row-label">{node.label}</span>
      </button>
      {!isCollapsed && (
        <div className="ic-list">
          {node.children.map((child) => (
            <StoryTreeBranch
              key={child.key}
              node={child}
              depth={depth + 1}
              mode={mode}
              currentStoryId={currentStoryId}
              collapsed={collapsed}
              onToggleCollapse={onToggleCollapse}
              onSelectStory={onSelectStory}
              viewportPresets={viewportPresets}
              selectedViewportIds={selectedViewportIds}
              onToggleViewportId={onToggleViewportId}
              onSelectAllViewports={onSelectAllViewports}
              openMenuStoryId={openMenuStoryId}
              setOpenMenuStoryId={setOpenMenuStoryId}
              onInsertStoryViewports={onInsertStoryViewports}
            />
          ))}
          {node.stories.map((story) => {
            const isCurrent = mode === 'change' && currentStoryId === story.id;
            const isMenuOpen = openMenuStoryId === story.id;
            return (
              <div
                key={story.id}
                className="ic-row"
                role="button"
                tabIndex={0}
                data-active={isCurrent ? 'true' : undefined}
                style={{ paddingLeft: 24 + depth * 14 }}
                onClick={() => onSelectStory(story.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelectStory(story.id);
                  }
                }}
              >
                <BookmarkHollowIcon size={13} className="ic-icon-story" />
                <span className="ic-row-label">{story.name}</span>
                {isCurrent && <CheckIcon size={12} />}
                {mode === 'insert' && (
                  <span className="ic-row-actions" style={isMenuOpen ? { opacity: 1 } : undefined}>
                    {onInsertStoryViewports && (
                      <IcPopover
                        open={isMenuOpen}
                        onOpenChange={(open) => setOpenMenuStoryId(open ? story.id : null)}
                      >
                        <IcPopoverTrigger asChild>
                          <IcButton
                            size="sm"
                            iconOnly
                            softActive
                            active={isMenuOpen}
                            aria-label={t`Choose viewports for ${story.name}`}
                            tooltip={t`Add responsive viewports`}
                            onClick={(event) => event.stopPropagation()}
                          >
                            <GrowIcon size={12} />
                          </IcButton>
                        </IcPopoverTrigger>
                        <IcPopoverContent
                          align="end"
                          style={{ padding: 4, minWidth: 224 }}
                          onClick={(event) => event.stopPropagation()}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              height: 26,
                              padding: '0 4px 0 8px',
                            }}
                          >
                            <span className="ic-menu-label" style={{ padding: 0 }}>
                              {t`Viewports`}
                            </span>
                            <IcButton
                              size="sm"
                              tabIndex={allSelected ? -1 : 0}
                              aria-hidden={allSelected || undefined}
                              style={
                                allSelected
                                  ? { visibility: 'hidden', pointerEvents: 'none' }
                                  : undefined
                              }
                              onClick={onSelectAllViewports}
                            >
                              {t`Select all`}
                            </IcButton>
                          </div>
                          {viewportPresets.map((preset) => {
                            const checked = selectedViewportIds.includes(preset.id);
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                className="ic-menu-item"
                                data-active={checked ? 'true' : undefined}
                                onClick={() => onToggleViewportId(preset.id)}
                              >
                                <span className="ic-menu-check">
                                  {checked ? <CheckIcon size={12} /> : null}
                                </span>
                                <ViewportDeviceIcon type={preset.type} />
                                <span>{preset.label}</span>
                                <span className="ic-menu-shortcut">
                                  {preset.width}×{preset.height}
                                </span>
                              </button>
                            );
                          })}
                          <div className="ic-menu-sep" />
                          <div style={{ padding: '4px 4px 2px' }}>
                            <IcButton
                              variant="primary"
                              size="sm"
                              disabled={chosenViewports.length === 0}
                              style={{ width: '100%', height: 28 }}
                              onClick={() => {
                                onInsertStoryViewports(story.id, chosenViewports);
                                setOpenMenuStoryId(null);
                              }}
                            >
                              {chosenViewports.length > 1
                                ? t`Add (${chosenViewports.length})`
                                : t`Add`}
                            </IcButton>
                          </div>
                        </IcPopoverContent>
                      </IcPopover>
                    )}
                    <IcButton
                      size="sm"
                      iconOnly
                      tooltip={t`Add to board`}
                      aria-label={t`Add ${story.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelectStory(story.id);
                      }}
                    >
                      <PlusIcon size={12} />
                    </IcButton>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface StoryPickerState {
  mode: 'insert' | 'change';
  currentStoryId?: string;
  onSelectStory: (storyId: string) => void;
  onInsertStoryViewports?: (
    storyId: string,
    viewports: readonly { width: number; height: number }[],
  ) => void;
  onClose: () => void;
}

export function StoryPickerDialog({
  stories,
  picker,
}: {
  stories: ShellStoryCatalogEntry[];
  picker: StoryPickerState | null;
}) {
  const viewportPresets = useViewportPresets();
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [openMenuStoryId, setOpenMenuStoryId] = useState<string | null>(null);
  const [selectedViewportIds, setSelectedViewportIds] = useState<string[]>(() => {
    const saved = loadSavedViewportIds();
    return saved ?? viewportPresets.map((preset) => preset.id);
  });
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelectedViewportIds((prev) => {
      const validIds = new Set(viewportPresets.map((p) => p.id));
      const kept = prev.filter((id) => validIds.has(id));
      return kept.length > 0 ? kept : viewportPresets.map((p) => p.id);
    });
  }, [viewportPresets]);

  useEffect(() => {
    try {
      localStorage.setItem(RESPONSIVE_STORAGE_KEY, JSON.stringify(selectedViewportIds));
    } catch {
      // Ignore storage errors.
    }
  }, [selectedViewportIds]);

  useEffect(() => {
    if (!picker) {
      setQuery('');
      setOpenMenuStoryId(null);
      return;
    }
    const raf = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(raf);
  }, [picker]);

  const filteredStories = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return stories;
    return stories.filter(
      (story) =>
        story.title.toLowerCase().includes(q) ||
        story.name.toLowerCase().includes(q) ||
        story.id.toLowerCase().includes(q),
    );
  }, [stories, query]);

  const tree = useMemo(() => buildStoryTree(filteredStories), [filteredStories]);

  const toggleCollapse = (key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleViewportId = (id: string) => {
    setSelectedViewportIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const selectAllViewports = () => {
    setSelectedViewportIds(viewportPresets.map((p) => p.id));
  };

  if (!picker) return null;

  return (
    <IcDialog open onOpenChange={(open) => !open && picker.onClose()}>
      <IcDialogContent className="ic-story-picker-dialog" aria-describedby={undefined}>
        <div className="ic-panel-header">
          <div className="ic-panel-title-group">
            <BookmarkHollowIcon size={14} className="ic-icon-story" />
            <IcDialogTitle className="ic-panel-title">
              {picker.mode === 'change' ? t`Change story` : t`Add story`}
            </IcDialogTitle>
            <span className="ic-badge">{stories.length}</span>
          </div>
          <IcButton iconOnly size="sm" aria-label={t`Close story picker`} onClick={picker.onClose}>
            <CloseIcon size={13} />
          </IcButton>
        </div>

        <div className="ic-story-picker-search">
          <div className="ic-input-wrap">
            <span className="ic-input-icon" aria-hidden="true">
              <SearchIcon size={13} />
            </span>
            <input
              ref={inputRef}
              className="ic-input ic-input--search"
              type="search"
              placeholder={t`Find components or stories…`}
              aria-label={t`Search stories`}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>

        <div className="ic-panel-body ic-story-picker-body">
          {tree.length === 0 ? (
            <div className="ic-empty">{t`No matching stories found.`}</div>
          ) : (
            tree.map((node) => (
              <StoryTreeBranch
                key={node.key}
                node={node}
                depth={0}
                mode={picker.mode}
                currentStoryId={picker.currentStoryId}
                collapsed={query.trim() ? {} : collapsed}
                onToggleCollapse={toggleCollapse}
                onSelectStory={(storyId) => {
                  picker.onSelectStory(storyId);
                  picker.onClose();
                }}
                viewportPresets={viewportPresets}
                selectedViewportIds={selectedViewportIds}
                onToggleViewportId={toggleViewportId}
                onSelectAllViewports={selectAllViewports}
                openMenuStoryId={openMenuStoryId}
                setOpenMenuStoryId={setOpenMenuStoryId}
                onInsertStoryViewports={
                  picker.mode === 'insert' && picker.onInsertStoryViewports
                    ? (storyId, viewports) => {
                        picker.onInsertStoryViewports?.(storyId, viewports);
                        picker.onClose();
                      }
                    : undefined
                }
              />
            ))
          )}
        </div>
      </IcDialogContent>
    </IcDialog>
  );
}
