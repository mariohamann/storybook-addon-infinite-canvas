import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});
import { CanvasShell } from '../../src/shell/CanvasShell.tsx';
import type { ExpandedTarget } from '../../src/shell/ExpandedOverlay.tsx';
import type { CanvasShellModel } from '../../src/shell/types.ts';
import { THEME_EVENT, useCanvasTheme } from '../../src/theme-bridge.ts';
import {
  ExpandIcon,
  ExternalLinkIcon,
  FullscreenIcon,
  ReloadIcon,
  SpecDocIcon,
} from '../../src/ui/icons.tsx';
import { ScNumberField, ScSlider } from '../../src/ui/primitives.tsx';

function createMockModel(overrides?: Partial<CanvasShellModel>): CanvasShellModel {
  return {
    mode: 'edit',
    boardTitle: 'Stories Canvas',
    pages: [
      { id: 'page:1', name: 'Pages', frameCount: 2, commentCount: 1 },
      { id: 'page:2', name: 'Components', frameCount: 1, commentCount: 0 },
    ],
    activePageId: 'page:1',
    onSelectPage: vi.fn(),
    onCreatePage: vi.fn(),
    onRenamePage: vi.fn(),
    onDuplicatePage: vi.fn(),
    onDeletePage: vi.fn(),
    onMovePage: vi.fn(),
    outline: [
      {
        id: 'shape:sec1',
        kind: 'section',
        label: 'Checkout Flow',
        children: [
          {
            id: 'shape:story1',
            kind: 'story',
            label: 'Button — Primary',
            meta: '390×844',
            storyId: 'components-button--primary',
            selected: true,
          },
          {
            id: 'shape:spec1',
            kind: 'spec',
            label: 'Checkout PRD',
            meta: 'MD',
          },
        ],
      },
    ],
    showAnnotationsInOutline: false,
    onToggleAnnotationsInOutline: vi.fn(),
    onFocusOutlineItem: vi.fn(),
    onToggleLockItem: vi.fn(),
    onDeleteOutlineItem: vi.fn(),
    stories: [
      { id: 'components-button--primary', title: 'Components/Button', name: 'Primary' },
      { id: 'pages-home--default', title: 'Pages/Home', name: 'Default' },
    ],
    onInsertStory: vi.fn(),
    onInsertResponsiveTrio: vi.fn(),
    selectedStory: {
      shapeId: 'shape:story1',
      storyId: 'components-button--primary',
      title: 'Components/Button',
      name: 'Primary',
      displayName: 'Button — Primary',
      w: 390,
      h: 844,
      x: 0,
      y: 0,
      locked: false,
      storyHref: '/?path=/story/components-button--primary',
      anchoredComments: [],
    },
    onResizeSelectedStory: vi.fn(),
    onChangeSelectedStory: vi.fn(),
    onToggleLockSelectedStory: vi.fn(),
    zoomPercent: 100,
    onZoomIn: vi.fn(),
    onZoomOut: vi.fn(),
    onZoom100: vi.fn(),
    onZoomFit: vi.fn(),
    onZoomSelection: vi.fn(),
    comments: [
      {
        id: 'thread:1',
        resolved: false,
        anchorLabel: 'Button — Primary',
        messages: [{ id: 'c1', author: 'Agent', isAgent: true, text: 'Check contrast' }],
      },
      {
        id: 'thread:2',
        resolved: true,
        messages: [{ id: 'c2', author: 'Alice', text: 'Fixed spacing' }],
      },
    ],
    activeCommentId: null,
    commentsHidden: false,
    onToggleCommentsHidden: vi.fn(),
    onSelectComment: vi.fn(),
    onResolveComment: vi.fn(),
    onReopenComment: vi.fn(),
    status: { state: 'connected', message: 'Connected' },
    collaborators: [{ id: 'u2', name: 'Bob', color: '#006DEB', following: false }],
    onFollowCollaborator: vi.fn(),
    onExportPng: vi.fn(),
    onExportSvg: vi.fn(),
    gridMode: false,
    onToggleGrid: vi.fn(),
    snapMode: true,
    onToggleSnap: vi.fn(),
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('CanvasShell & LeftSidebar / RightDrawer', () => {
  it('starts collapsed and toggles left sidebar via button and Cmd+\\', () => {
    const onInsetsChange = vi.fn();
    const model = createMockModel();
    render(
      <CanvasShell model={model} portalContainer={document.body} onInsetsChange={onInsetsChange} />,
    );

    // Collapsed by default: expand button is visible
    const expandBtn = screen.getByLabelText('Expand sidebar');
    fireEvent.click(expandBtn);

    // Sidebar is now expanded with Pages & Outline
    expect(screen.getAllByText('Pages').length).toBeGreaterThan(0);
    expect(screen.getByText('Checkout Flow')).toBeTruthy();
    expect(screen.getByText('Button — Primary')).toBeTruthy();

    // Clicking an outline item focuses it
    fireEvent.click(screen.getByText('Button — Primary'));
    expect(model.onFocusOutlineItem).toHaveBeenCalledTimes(1);

    // Clicking + adds a page
    fireEvent.click(screen.getByLabelText('Add page'));
    expect(model.onCreatePage).toHaveBeenCalledTimes(1);

    // Cmd+\ collapses open panels
    fireEvent.keyDown(window, { key: '\\', metaKey: true });
    expect(screen.getByLabelText('Expand sidebar')).toBeTruthy();
    expect(onInsetsChange).toHaveBeenCalled();
  });

  it('supports Stories catalog search, single insert, and 3x responsive trio', () => {
    const model = createMockModel();
    render(
      <CanvasShell model={model} portalContainer={document.body} requestStoriesTabSignal={1} />,
    );

    const search = screen.getByLabelText('Search stories');
    fireEvent.change(search, { target: { value: 'Home' } });
    expect(screen.getByText('Default')).toBeTruthy();
    expect(screen.queryByText('Primary')).toBeNull();

    fireEvent.click(screen.getByText('3×'));
    expect(model.onInsertResponsiveTrio).toHaveBeenCalledWith('pages-home--default');

    fireEvent.click(screen.getByText('Default'));
    expect(model.onInsertStory).toHaveBeenCalledWith('pages-home--default');
  });

  it('opens Comments & Specs right drawer, filters comments, and resizes selected story', () => {
    const model = createMockModel();
    render(<CanvasShell model={model} portalContainer={document.body} />);

    // Open Comments drawer
    fireEvent.click(screen.getByLabelText('Toggle comments drawer'));
    expect(screen.getByText('Check contrast')).toBeTruthy();
    expect(screen.getAllByText('Agent').length).toBeGreaterThan(0);
    expect(screen.queryByText('Fixed spacing')).toBeNull();

    // Switch filter to Resolved
    fireEvent.click(screen.getByText('Resolved'));
    expect(screen.getByText('Fixed spacing')).toBeTruthy();
    fireEvent.click(screen.getByText('Reopen'));
    expect(model.onReopenComment).toHaveBeenCalledWith('thread:2');

    // Switch to Specs tab
    fireEvent.click(screen.getByLabelText('Toggle specs drawer'));
    expect(screen.getByText('components-button--primary')).toBeTruthy();
    fireEvent.click(screen.getByText('Desktop'));
    expect(model.onResizeSelectedStory).toHaveBeenCalledWith(1280, 800);

    // Custom width number input
    const wInput = screen.getByLabelText('Story frame width');
    fireEvent.change(wInput, { target: { value: '500' } });
    expect(model.onResizeSelectedStory).toHaveBeenCalledWith(500, 844);
  });

  it('renders isolation mode button, collaborator follow, and save error banner', () => {
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    const model = createMockModel({
      status: { state: 'error', message: 'Could not save: disk full' },
    });
    render(<CanvasShell model={model} portalContainer={document.body} />);

    expect(screen.getByRole('status').textContent).toContain('Could not save: disk full');

    fireEvent.click(screen.getByLabelText('Open canvas in isolation mode'));
    expect(openSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTitle('Follow Bob'));
    expect(model.onFollowCollaborator).toHaveBeenCalledWith('u2');
  });

  it('renders ExpandedOverlay for both Spec and Story targets and closes on Escape', () => {
    const onClose = vi.fn();
    const onTitleChange = vi.fn();
    const model = createMockModel();
    const specTarget: ExpandedTarget = {
      kind: 'spec',
      id: 'shape:spec1',
      title: 'Checkout PRD',
      file: 'checkout-prd.md',
      markdown: '## Problem\n\nDetails here.',
      docId: 'spec-1',
    };

    const { rerender } = render(
      <CanvasShell
        model={model}
        portalContainer={document.body}
        expandedTarget={specTarget}
        onCloseExpanded={onClose}
        onExpandedTitleChange={onTitleChange}
      />,
    );

    expect(screen.getByText('checkout-prd.md')).toBeTruthy();
    const titleInput = screen.getByLabelText('Spec title');
    fireEvent.change(titleInput, { target: { value: 'Updated PRD' } });
    expect(onTitleChange).toHaveBeenCalledWith('Updated PRD');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    const storyTarget: ExpandedTarget = {
      kind: 'story',
      id: 'shape:story1',
      storyId: 'components-button--primary',
      title: 'Button — Primary',
      iframeSrc: '/iframe.html?id=components-button--primary',
      storyHref: '/?path=/story/components-button--primary',
      w: 390,
      h: 844,
    };
    rerender(
      <CanvasShell
        model={model}
        portalContainer={document.body}
        expandedTarget={storyTarget}
        onCloseExpanded={onClose}
      />,
    );
    expect(screen.getByTitle('Button — Primary')).toBeTruthy();
    fireEvent.click(screen.getByText('Tablet'));
  });

  it('renders custom icons and primitive controls cleanly', () => {
    const onCommit = vi.fn();
    const onSlide = vi.fn();
    render(
      <div>
        <SpecDocIcon />
        <ExpandIcon />
        <FullscreenIcon />
        <ExternalLinkIcon />
        <ReloadIcon />
        <ScNumberField prefix="W" value={400} onCommit={onCommit} ariaLabel="Width" />
        <ScSlider value={50} onValueChange={onSlide} ariaLabel="Opacity" />
      </div>,
    );
    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '640' } });
    expect(onCommit).toHaveBeenCalledWith(640);
  });

  it('useCanvasTheme subscribes to Storybook channel theme updates', () => {
    let listener: ((payload: unknown) => void) | undefined;
    const emit = vi.fn();
    const channel = {
      on: vi.fn((event: string, fn: (payload: unknown) => void) => {
        if (event === THEME_EVENT) listener = fn;
      }),
      off: vi.fn(),
      emit,
    };
    (
      window as unknown as { __STORYBOOK_ADDONS_CHANNEL__?: typeof channel }
    ).__STORYBOOK_ADDONS_CHANNEL__ = channel;

    function ThemeProbe() {
      const tokens = useCanvasTheme();
      return <div data-testid="probe">{`${tokens.mode}:${tokens.accent}`}</div>;
    }

    render(<ThemeProbe />);
    expect(emit).toHaveBeenCalled();
    expect(listener).toBeTypeOf('function');

    act(() => {
      listener?.({ base: 'dark', colorSecondary: '#ff00aa' });
    });
    expect(screen.getByTestId('probe').textContent).toBe('dark:#ff00aa');

    delete (window as unknown as { __STORYBOOK_ADDONS_CHANNEL__?: unknown })
      .__STORYBOOK_ADDONS_CHANNEL__;
  });
});
