import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkHollowIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  ComponentIcon,
  FolderIcon,
  PlusIcon,
  SearchIcon,
} from '@storybook/icons';
import { ScButton, ScDialog, ScDialogContent, ScDialogTitle } from '../ui/primitives.tsx';
import type { ShellStoryCatalogEntry } from './types.ts';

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
  onInsertResponsiveTrio,
}: {
  node: StoryTreeNode;
  depth: number;
  mode: 'insert' | 'change';
  currentStoryId?: string;
  collapsed: Record<string, boolean>;
  onToggleCollapse: (key: string) => void;
  onSelectStory: (storyId: string) => void;
  onInsertResponsiveTrio?: (storyId: string) => void;
}) {
  const isCollapsed = Boolean(collapsed[node.key]);

  if (node.kind === 'root') {
    return (
      <div className="sc-story-tree-root">
        <button
          type="button"
          className="sc-story-tree-root-label"
          onClick={() => onToggleCollapse(node.key)}
        >
          {isCollapsed ? <ChevronRightIcon size={10} /> : <ChevronDownIcon size={10} />}
          <span>{node.label}</span>
        </button>
        {!isCollapsed && (
          <div className="sc-list">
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
                onInsertResponsiveTrio={onInsertResponsiveTrio}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        className="sc-row sc-story-tree-group"
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={() => onToggleCollapse(node.key)}
      >
        <span className="sc-story-tree-chevron">
          {isCollapsed ? <ChevronRightIcon size={11} /> : <ChevronDownIcon size={11} />}
        </span>
        {node.kind === 'folder' ? (
          <FolderIcon size={13} className="sc-icon-component" />
        ) : (
          <ComponentIcon size={13} className="sc-icon-component" />
        )}
        <span className="sc-row-label">{node.label}</span>
      </button>
      {!isCollapsed && (
        <div className="sc-list">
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
              onInsertResponsiveTrio={onInsertResponsiveTrio}
            />
          ))}
          {node.stories.map((story) => {
            const isCurrent = mode === 'change' && currentStoryId === story.id;
            return (
              <div
                key={story.id}
                className="sc-row"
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
                <BookmarkHollowIcon size={13} className="sc-icon-story" />
                <span className="sc-row-label">{story.name}</span>
                {isCurrent && <CheckIcon size={12} />}
                {mode === 'insert' && (
                  <span className="sc-row-actions">
                    {onInsertResponsiveTrio && (
                      <ScButton
                        size="sm"
                        tooltip="Insert Mobile + Tablet + Desktop in a Section"
                        onClick={(event) => {
                          event.stopPropagation();
                          onInsertResponsiveTrio(story.id);
                        }}
                      >
                        3×
                      </ScButton>
                    )}
                    <ScButton
                      size="sm"
                      iconOnly
                      tooltip="Add to board"
                      aria-label={`Add ${story.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelectStory(story.id);
                      }}
                    >
                      <PlusIcon size={12} />
                    </ScButton>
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
  onInsertResponsiveTrio?: (storyId: string) => void;
  onClose: () => void;
}

export function StoryPickerDialog({
  stories,
  picker,
}: {
  stories: ShellStoryCatalogEntry[];
  picker: StoryPickerState | null;
}) {
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!picker) {
      setQuery('');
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

  if (!picker) return null;

  return (
    <ScDialog open onOpenChange={(open) => !open && picker.onClose()}>
      <ScDialogContent className="sc-story-picker-dialog" aria-describedby={undefined}>
        <div className="sc-panel-header">
          <div className="sc-panel-title-group">
            <BookmarkHollowIcon size={14} className="sc-icon-story" />
            <ScDialogTitle className="sc-panel-title">
              {picker.mode === 'change' ? 'Change story' : 'Add story'}
            </ScDialogTitle>
            <span className="sc-badge">{stories.length}</span>
          </div>
          <ScButton iconOnly size="sm" aria-label="Close story picker" onClick={picker.onClose}>
            <CloseIcon size={13} />
          </ScButton>
        </div>

        <div className="sc-story-picker-search">
          <div className="sc-input-wrap">
            <span className="sc-input-icon" aria-hidden="true">
              <SearchIcon size={13} />
            </span>
            <input
              ref={inputRef}
              className="sc-input sc-input--search"
              type="search"
              placeholder="Find components or stories…"
              aria-label="Search stories"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>

        <div className="sc-panel-body sc-story-picker-body">
          {tree.length === 0 ? (
            <div className="sc-empty">No matching stories found.</div>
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
                onInsertResponsiveTrio={
                  picker.mode === 'insert' && picker.onInsertResponsiveTrio
                    ? (storyId) => {
                        picker.onInsertResponsiveTrio?.(storyId);
                        picker.onClose();
                      }
                    : undefined
                }
              />
            ))
          )}
        </div>
      </ScDialogContent>
    </ScDialog>
  );
}
