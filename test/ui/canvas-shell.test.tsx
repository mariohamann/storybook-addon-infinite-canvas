import { useContext } from 'react';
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
import { SpecCommentContext, type ExpandedTarget } from '../../src/shell/ExpandedOverlay.tsx';
import type { CanvasShellModel } from '../../src/shell/types.ts';
import { THEME_EVENT, useCanvasTheme } from '../../src/theme-bridge.ts';
import {
  DEFAULT_VIEWPORT_PRESETS,
  parseStorybookViewportParameter,
  useViewportPresets,
  VIEWPORTS_EVENT,
} from '../../src/viewport-presets.ts';
import { FitToContentIcon, SectionIcon } from '../../src/ui/icons.tsx';
import { IcNumberField, IcSlider } from '../../src/ui/primitives.tsx';

function createMockModel(overrides?: Partial<CanvasShellModel>): CanvasShellModel {
  return {
    mode: 'edit',
    boardTitle: 'Infinite Canvas',
    pages: [
      { id: 'page:1', name: 'Pages', frameCount: 2, commentCount: 1 },
      { id: 'page:2', name: 'Components', frameCount: 1, commentCount: 0 },
    ],
    activePageId: 'page:1',
    onSelectPage: vi.fn(),
    onCreatePage: vi.fn(),
    onRenamePage: vi.fn(),
    onDuplicatePage: vi.fn(),
    onCopyPageLink: vi.fn(),
    onDeletePage: vi.fn(),
    onMovePage: vi.fn(),
    onReorderPage: vi.fn(),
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
    onMoveOutlineItem: vi.fn(),
    onToggleLockItem: vi.fn(),
    onDeleteOutlineItem: vi.fn(),
    stories: [
      { id: 'components-button--primary', title: 'Components/Button', name: 'Primary' },
      { id: 'pages-home--default', title: 'Pages/Home', name: 'Default' },
    ],
    onInsertStory: vi.fn(),
    onInsertStoryViewports: vi.fn(),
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
    onCopyCommentLink: vi.fn(),
    onDeleteComment: vi.fn(),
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
  it('distinguishes unread comments in the drawer', () => {
    const model = createMockModel({
      comments: [
        {
          id: 'thread:unread',
          resolved: false,
          unread: true,
          messages: [{ id: 'new', author: 'Alice', text: 'New feedback' }],
        },
      ],
    });
    render(<CanvasShell model={model} portalContainer={document.body} commentsOpen />);
    expect(
      screen.getByText('New feedback').closest('.ic-comment-card')?.getAttribute('data-unread'),
    ).toBe('true');
    expect(screen.getByLabelText('Unread')).toBeTruthy();
  });

  it('starts collapsed and toggles left sidebar via button and Cmd+\\', () => {
    const onInsetsChange = vi.fn();
    const model = createMockModel();
    render(
      <CanvasShell model={model} portalContainer={document.body} onInsetsChange={onInsetsChange} />,
    );

    // Collapsed by default: expand button is visible
    const expandBtn = screen.getByLabelText('Expand sidebar');
    fireEvent.click(expandBtn);

    // Sidebar is now expanded with simplified Pages list (no outline or story counts)
    expect(screen.getAllByText('Pages').length).toBeGreaterThan(0);
    expect(screen.getByText('Components')).toBeTruthy();
    expect(screen.queryByText('Outline')).toBeNull();

    // Clicking + adds a page
    fireEvent.click(screen.getByLabelText('Add page'));
    expect(model.onCreatePage).toHaveBeenCalledTimes(1);

    // Cmd+\ collapses open panels
    fireEvent.keyDown(window, { key: '\\', metaKey: true });
    expect(screen.getByLabelText('Expand sidebar')).toBeTruthy();
    expect(onInsetsChange).toHaveBeenCalled();
  });

  it('opens StoryPickerDialog in insert and change modes with Storybook tree and Responsive viewport picker', () => {
    const onSelectStory = vi.fn();
    const onInsertStoryViewports = vi.fn();
    const onClose = vi.fn();
    const model = createMockModel({
      stories: [
        {
          id: 'components-inputs-button--primary',
          title: 'Components/Inputs/Button',
          name: 'Primary',
        },
        { id: 'pages-home--default', title: 'Pages/Home', name: 'Default' },
        { id: 'overview--intro', title: 'Overview', name: 'Intro' },
      ],
    });
    const { rerender } = render(
      <CanvasShell
        model={model}
        portalContainer={document.body}
        storyPicker={{
          mode: 'insert',
          onSelectStory,
          onInsertStoryViewports,
          onClose,
        }}
      />,
    );

    expect(screen.getByText('Add story')).toBeTruthy();
    expect(screen.getByText('Inputs')).toBeTruthy();
    expect(screen.getByText('Intro')).toBeTruthy();

    // Collapse & expand root and group nodes
    fireEvent.click(screen.getByText('Components'));
    expect(screen.queryByText('Primary')).toBeNull();
    fireEvent.click(screen.getByText('Components'));
    expect(screen.getByText('Primary')).toBeTruthy();

    // Search filters tree and shows empty state on no match
    const search = screen.getByLabelText('Search stories');
    fireEvent.change(search, { target: { value: 'does-not-exist' } });
    expect(screen.getByText('No matching stories found.')).toBeTruthy();

    fireEvent.change(search, { target: { value: 'Home' } });
    expect(screen.getByText('Default')).toBeTruthy();
    expect(screen.queryByText('Primary')).toBeNull();

    // Open Responsive viewport picker popover, toggle a size off, verify Select all, then click Add
    fireEvent.click(screen.getByLabelText('Choose viewports for Default'));
    expect(screen.getByText('Small mobile')).toBeTruthy();
    fireEvent.click(screen.getByText('Small mobile'));
    expect(screen.getByText('Select all')).toBeTruthy();
    fireEvent.click(screen.getByText('Add (3)'));
    expect(onInsertStoryViewports).toHaveBeenCalledWith(
      'pages-home--default',
      expect.arrayContaining([
        expect.objectContaining({ id: 'mobile2' }),
        expect.objectContaining({ id: 'tablet' }),
        expect.objectContaining({ id: 'desktop' }),
      ]),
    );
    expect(onClose).toHaveBeenCalledTimes(1);

    // Selection is persisted in localStorage
    expect(JSON.parse(localStorage.getItem('infinite-canvas-responsive-presets-v1')!)).toEqual([
      'mobile2',
      'tablet',
      'desktop',
    ]);

    // Reopen responsive menu and test Select all
    fireEvent.click(screen.getByLabelText('Choose viewports for Default'));
    fireEvent.click(screen.getByText('Select all'));
    expect(screen.getByText('Add (4)')).toBeTruthy();

    fireEvent.click(screen.getByText('Default'));
    expect(onSelectStory).toHaveBeenCalledWith('pages-home--default');

    // Keyboard select and + button
    const row = screen.getByText('Default').closest('[role="button"]')!;
    fireEvent.keyDown(row, { key: 'Enter' });
    fireEvent.click(screen.getByLabelText('Add Default'));
    expect(onSelectStory).toHaveBeenCalledTimes(3);

    // Change mode: no responsive viewport picker button, highlights current story
    rerender(
      <CanvasShell
        model={model}
        portalContainer={document.body}
        storyPicker={{
          mode: 'change',
          currentStoryId: 'pages-home--default',
          onSelectStory,
          onClose,
        }}
      />,
    );
    expect(screen.getByText('Change story')).toBeTruthy();
    expect(screen.queryByLabelText('Choose viewports for Default')).toBeNull();
    fireEvent.click(screen.getByLabelText('Close story picker'));
    expect(onClose).toHaveBeenCalled();
  });

  it('opens Comments right drawer, searches, filters, sorts, and resolves comments', async () => {
    const now = Date.now();
    const model = createMockModel({
      comments: [
        {
          id: 'thread:1',
          resolved: false,
          anchorLabel: 'Button — Primary',
          messages: [
            {
              id: 'c1',
              author: 'Agent',
              isAgent: true,
              text: 'Check contrast',
              createdAt: now - 30_000,
            },
          ],
        },
        {
          id: 'thread:2',
          resolved: true,
          messages: [
            {
              id: 'c2',
              author: 'Alice',
              text: 'Fixed spacing',
              createdAt: now - 45 * 86_400_000,
            },
          ],
        },
      ],
    });
    render(<CanvasShell model={model} portalContainer={document.body} />);

    // Open Comments drawer
    fireEvent.click(screen.getByLabelText('Toggle comments drawer'));
    expect(screen.getByLabelText('Comments')).toBeTruthy();
    expect(screen.getByText('Check contrast')).toBeTruthy();
    expect(screen.getAllByText('Agent').length).toBeGreaterThan(0);
    expect(screen.queryByText('Fixed spacing')).toBeNull();

    // Search filters comments and shows no-match empty state
    const search = screen.getByLabelText('Search comments');
    fireEvent.change(search, { target: { value: 'does-not-exist' } });
    expect(screen.getByText('No matching comments.')).toBeTruthy();
    fireEvent.change(search, { target: { value: '' } });

    // Open Filter & sort menu -> Show resolved comments & sort by oldest
    const filterBtn = screen.getByLabelText('Filter and sort comments');
    fireEvent.pointerDown(filterBtn);
    fireEvent.click(filterBtn);
    fireEvent.click(await screen.findByText('Show resolved comments'));
    expect(screen.getByText('Fixed spacing')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Reopen thread'));
    expect(model.onReopenComment).toHaveBeenCalledWith('thread:2');

    // Open three-dots menu on a comment card -> Copy link, then Delete thread… -> Cancel, then confirm Delete thread
    const moreBtns = screen.getAllByLabelText('More comment actions');
    fireEvent.pointerDown(moreBtns[0], { button: 0 });
    fireEvent.click(await screen.findByText('Copy link'));
    expect(model.onCopyCommentLink).toHaveBeenCalled();

    fireEvent.pointerDown(moreBtns[0], { button: 0 });
    fireEvent.click(await screen.findByText('Delete thread…'));
    expect(await screen.findByText('Delete thread?')).toBeTruthy();
    fireEvent.click(screen.getByText('Cancel'));
    expect(model.onDeleteComment).not.toHaveBeenCalled();

    fireEvent.pointerDown(moreBtns[0], { button: 0 });
    fireEvent.click(await screen.findByText('Delete thread…'));
    fireEvent.click(await screen.findByText('Delete thread'));
    expect(model.onDeleteComment).toHaveBeenCalled();

    fireEvent.pointerDown(filterBtn);
    fireEvent.click(filterBtn);
    fireEvent.click(await screen.findByText('Sort by oldest'));

    // Toggle comments drawer closed
    fireEvent.click(screen.getByLabelText('Toggle comments drawer'));
    expect(screen.queryByLabelText('Comments')).toBeNull();
  });

  it('hides top-right comments toggle when bottom toolbarSlot is provided and supports controlled commentsOpen', () => {
    const onCommentsOpenChange = vi.fn();
    const model = createMockModel({
      toolbarSlot: <div data-testid="bottom-toolbar">Toolbar</div>,
    });
    render(
      <CanvasShell
        model={model}
        portalContainer={document.body}
        commentsOpen={true}
        onCommentsOpenChange={onCommentsOpenChange}
      />,
    );

    expect(screen.queryByLabelText('Toggle comments drawer')).toBeNull();
    expect(screen.getByLabelText('Comments')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Close comments'));
    expect(onCommentsOpenChange).toHaveBeenCalledWith(false);
  });

  it('renders isolation mode button, presence popover with Spotlight me, zoom pill, and Offline error state', () => {
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    const onToggleSpotlight = vi.fn();
    const onStopFollowing = vi.fn();
    const onChangeUserName = vi.fn();
    const model = createMockModel({
      currentUser: { id: 'u1', name: 'Mario', color: '#7c3aed' },
      onChangeUserName,
      onToggleSpotlight,
      onStopFollowing,
    });
    const { rerender } = render(<CanvasShell model={model} portalContainer={document.body} />);

    expect(screen.getByLabelText('Zoom controls')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Open canvas in isolation mode'));
    expect(openSpy).toHaveBeenCalledTimes(1);

    // Open Presence popover, edit display name (Escape cancels, Enter commits), verify outside pointerdown closes it
    fireEvent.click(screen.getByLabelText('Presence and spotlight'));
    expect(screen.getByText('Mario (You)')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Edit your name'));
    const nameInput = screen.getByLabelText('Your name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Temp' } });
    fireEvent.keyDown(nameInput, { key: 'Escape' });
    expect(onChangeUserName).not.toHaveBeenCalled();
    expect(screen.getByText('Mario (You)')).toBeTruthy();

    fireEvent.doubleClick(screen.getByText('Mario (You)'));
    const nameInput2 = screen.getByLabelText('Your name') as HTMLInputElement;
    fireEvent.change(nameInput2, { target: { value: '  Ada Lovelace  ' } });
    fireEvent.keyDown(nameInput2, { key: 'Enter' });
    expect(onChangeUserName).toHaveBeenCalledWith('Ada Lovelace');

    fireEvent.pointerDown(document.body);
    expect(screen.queryByText('Mario (You)')).toBeNull();

    // Reopen, search, follow collaborator, and toggle Spotlight me
    fireEvent.click(screen.getByLabelText('Presence and spotlight'));
    const findInput = screen.getByLabelText('Find someone');
    fireEvent.change(findInput, { target: { value: 'Nobody' } });
    expect(screen.getByText('No matching people.')).toBeTruthy();
    fireEvent.change(findInput, { target: { value: 'Bob' } });
    fireEvent.click(screen.getByText('Bob'));
    expect(model.onFollowCollaborator).toHaveBeenCalledWith('u2');

    fireEvent.click(screen.getByLabelText('Presence and spotlight'));
    fireEvent.click(screen.getByText('Spotlight me'));
    expect(onToggleSpotlight).toHaveBeenCalledTimes(1);

    // Offline / error state replaces presence with Offline badge + status banner
    rerender(
      <CanvasShell
        model={createMockModel({
          status: { state: 'error', message: 'Could not save: disk full' },
          currentUser: { id: 'u1', name: 'Mario', color: '#7c3aed' },
        })}
        portalContainer={document.body}
      />,
    );
    expect(screen.getByText('Offline')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Could not save: disk full');

    // Read-only static build shows clickable Read-only info popover
    rerender(
      <CanvasShell
        model={createMockModel({
          mode: 'readonly',
          status: { state: 'static', message: 'Read-only static snapshot' },
          currentUser: undefined,
          collaborators: undefined,
        })}
        portalContainer={document.body}
      />,
    );
    fireEvent.click(screen.getByLabelText('Read-only mode info'));
    expect(screen.getByText('Read-only mode')).toBeTruthy();
    expect(
      screen.getByText(/open this Storybook in a local or shared dev environment/),
    ).toBeTruthy();

    // Spotlighting banner Stop button
    rerender(
      <CanvasShell
        model={createMockModel({
          currentUser: { id: 'u1', name: 'Mario', color: '#7c3aed' },
          spotlighting: true,
          onToggleSpotlight,
        })}
        portalContainer={document.body}
      />,
    );
    expect(screen.getByText('Spotlighting everyone to your view')).toBeTruthy();
    fireEvent.click(screen.getByText('Stop'));
    expect(onToggleSpotlight).toHaveBeenCalledTimes(2);

    // Following banner Stop button
    rerender(
      <CanvasShell
        model={createMockModel({
          currentUser: { id: 'u1', name: 'Mario', color: '#7c3aed' },
          collaborators: [{ id: 'u2', name: 'Bob', color: '#006DEB', following: true }],
          onStopFollowing,
        })}
        portalContainer={document.body}
      />,
    );
    expect(screen.getByText('Following Bob')).toBeTruthy();
    fireEvent.click(screen.getByText('Stop'));
    expect(onStopFollowing).toHaveBeenCalledTimes(1);
  });

  it('renders ExpandedOverlay for both Spec and Story targets and closes on Escape', async () => {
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
    const dialog = screen.getByRole('dialog');
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(dialog, { key: 'Backspace' });
    fireEvent.keyUp(dialog, { key: 'Backspace' });
    fireEvent.dragOver(dialog);
    fireEvent.drop(dialog);
    const titleInput = screen.getByLabelText('Spec title');
    fireEvent.change(titleInput, { target: { value: 'Updated PRD' } });
    expect(onTitleChange).toHaveBeenCalledWith('Updated PRD');

    // SpecCommentContext bridge: request quoted comment, clear quote, select thread, submit quoted comment
    function SpecSlotBridge() {
      const ctx = useContext(SpecCommentContext);
      return (
        <div>
          <button type="button" onClick={() => ctx?.onRequestCommentOnQuote('Details here')}>
            Trigger quote
          </button>
          <button type="button" onClick={() => ctx?.onSelectComment('thread:spec1')}>
            Select spec thread
          </button>
        </div>
      );
    }
    const onAddSpecComment = vi.fn();
    const specWithCommentsModel = createMockModel({
      comments: [
        {
          id: 'thread:spec1',
          resolved: false,
          anchorShapeId: 'shape:spec1',
          messages: [{ id: 'sm1', author: 'Maria', text: '> "Details here"\n\nClarify scope' }],
        },
      ],
      onAddCommentForShape: onAddSpecComment,
    });
    rerender(
      <CanvasShell
        model={specWithCommentsModel}
        portalContainer={document.body}
        expandedTarget={specTarget}
        onCloseExpanded={onClose}
        onExpandedTitleChange={onTitleChange}
        expandedSpecEditorSlot={<SpecSlotBridge />}
      />,
    );
    fireEvent.click(screen.getByText('Select spec thread'));
    expect(screen.getByText('“Details here”')).toBeTruthy();
    fireEvent.click(screen.getByText('Clarify scope'));
    fireEvent.click(screen.getByText('Trigger quote'));
    fireEvent.click(screen.getByLabelText('Clear quoted text'));
    fireEvent.click(screen.getByText('Trigger quote'));
    const specComposer = screen.getByLabelText('Add comment');
    fireEvent.change(specComposer, { target: { value: 'Needs owner' } });
    fireEvent.keyDown(specComposer, { key: 'Enter' });
    expect(onAddSpecComment).toHaveBeenCalledWith('shape:spec1', '> "Details here"\n\nNeeds owner');
    fireEvent.click(screen.getByLabelText('Close frame comments'));

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    const onAddCommentForShape = vi.fn();
    const onReplyComment = vi.fn();
    const storyModel = createMockModel({
      comments: [
        {
          id: 'thread:frame1',
          resolved: false,
          anchorShapeId: 'shape:story1',
          anchorLabel: 'Button — Primary',
          messages: [
            { id: 'm1', author: 'Agent', isAgent: true, text: 'Looks good' },
            { id: 'm2', author: 'Alice', text: 'Agreed' },
          ],
        },
        {
          id: 'thread:frame2',
          resolved: true,
          anchorShapeId: 'shape:story1',
          messages: [{ id: 'm3', author: 'Bob', text: 'Old note' }],
        },
      ],
      onAddCommentForShape,
      onReplyComment,
    });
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
        model={storyModel}
        portalContainer={document.body}
        expandedTarget={storyTarget}
        onCloseExpanded={onClose}
      />,
    );
    const iframe = screen.getByTitle('Button — Primary');
    expect(document.activeElement).toBe(iframe);
    fireEvent.load(iframe);

    // Viewport popover: preset, custom W/H, and reset viewport
    fireEvent.click(screen.getByLabelText('Change viewport'));
    fireEvent.click(screen.getByText('Tablet'));
    fireEvent.click(screen.getByLabelText('Change viewport'));
    fireEvent.click(screen.getByText('Custom'));
    fireEvent.change(screen.getByLabelText('Custom width'), { target: { value: '600' } });
    fireEvent.change(screen.getByLabelText('Custom height'), { target: { value: '700' } });
    fireEvent.click(screen.getByText('Reset viewport'));

    // Open in isolation mode
    fireEvent.click(screen.getByLabelText('Open story in isolation mode'));
    expect(openSpy).toHaveBeenCalledWith(
      '/iframe.html?id=components-button--primary',
      '_blank',
      'noopener,noreferrer',
    );

    // Docked frame comments panel: view, reply, resolve/reopen, add new comment, close
    fireEvent.click(screen.getByLabelText('Toggle frame comments'));
    expect(screen.getByLabelText('Frame comments')).toBeTruthy();
    expect(screen.getByText('Looks good')).toBeTruthy();
    const replyInput = screen.getByLabelText('Reply to thread');
    fireEvent.change(replyInput, { target: { value: 'Thanks!' } });
    fireEvent.click(screen.getByLabelText('Send reply'));
    expect(onReplyComment).toHaveBeenCalledWith('thread:frame1', 'Thanks!');
    fireEvent.change(replyInput, { target: { value: 'Second reply' } });
    fireEvent.keyDown(replyInput, { key: 'Enter' });
    expect(onReplyComment).toHaveBeenCalledWith('thread:frame1', 'Second reply');

    fireEvent.click(screen.getByLabelText('Resolve thread'));
    expect(storyModel.onResolveComment).toHaveBeenCalledWith('thread:frame1');
    fireEvent.click(screen.getByLabelText('Reopen thread'));
    expect(storyModel.onReopenComment).toHaveBeenCalledWith('thread:frame2');

    // Delete via three-dots menu in expanded sidebar -> confirm dialog
    const frameMoreBtns = screen.getAllByLabelText('More comment actions');
    fireEvent.pointerDown(frameMoreBtns[0], { button: 0 });
    fireEvent.click(await screen.findByText('Delete thread…'));
    fireEvent.click(await screen.findByText('Delete thread'));
    expect(storyModel.onDeleteComment).toHaveBeenCalledWith('thread:frame1');

    const composer = screen.getByLabelText('Add comment');
    fireEvent.change(composer, { target: { value: 'Check mobile padding' } });
    fireEvent.keyDown(composer, { key: 'Enter' });
    expect(onAddCommentForShape).toHaveBeenCalledWith('shape:story1', 'Check mobile padding');

    fireEvent.click(screen.getByLabelText('Close frame comments'));
    expect(screen.queryByLabelText('Frame comments')).toBeNull();
  });

  it('renders custom icons and primitive controls cleanly', () => {
    const onCommit = vi.fn();
    const onSlide = vi.fn();
    render(
      <div>
        <FitToContentIcon />
        <SectionIcon />
        <IcNumberField prefix="W" value={400} onCommit={onCommit} ariaLabel="Width" />
        <IcSlider value={50} onValueChange={onSlide} ariaLabel="Opacity" />
      </div>,
    );
    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '640' } });
    expect(onCommit).toHaveBeenCalledWith(640);
  });

  it('supports inline page rename, active-page options menu, right-click menu on unselected pages, and drag reorder', async () => {
    const model = createMockModel();
    const { rerender } = render(<CanvasShell model={model} portalContainer={document.body} />);

    // Cmd+\ when collapsed opens left sidebar
    fireEvent.keyDown(window, { key: '\\', ctrlKey: true });
    expect(screen.getByText('Components')).toBeTruthy();

    // Three-dots menu button is only shown on the active page ('Pages'), not unselected 'Components'
    expect(screen.getByLabelText('Page options for Pages')).toBeTruthy();
    expect(screen.queryByLabelText('Page options for Components')).toBeNull();

    // Double-click a page row to rename and commit on Enter
    fireEvent.doubleClick(screen.getByText('Components'));
    const renameInput = screen.getByLabelText('Rename page');
    fireEvent.change(renameInput, { target: { value: 'UI Components' } });
    fireEvent.keyDown(renameInput, { key: 'Enter' });
    expect(model.onRenamePage).toHaveBeenCalledWith('page:2', 'UI Components');

    // Double-click again and cancel on Escape
    fireEvent.doubleClick(screen.getByText('Components'));
    fireEvent.keyDown(screen.getByLabelText('Rename page'), { key: 'Escape' });

    // Keyboard select on page row
    const page2Row = screen.getByText('Components').closest('[role="button"]')!;
    fireEvent.keyDown(page2Row, { key: 'Enter' });
    expect(model.onSelectPage).toHaveBeenCalledWith('page:2');

    // Right-click unselected page opens its options menu (Duplicate, Move up, Delete)
    fireEvent.contextMenu(page2Row);
    fireEvent.click(await screen.findByText('Duplicate'));
    expect(model.onDuplicatePage).toHaveBeenCalledWith('page:2');

    fireEvent.contextMenu(page2Row);
    fireEvent.click(await screen.findByText('Move up'));
    expect(model.onMovePage).toHaveBeenCalledWith('page:2', 'up');

    fireEvent.contextMenu(page2Row);
    fireEvent.click(await screen.findByText('Delete page'));
    expect(model.onDeletePage).toHaveBeenCalledWith('page:2');

    // Active page three-dots menu -> Move down
    const firstPageMenuBtn = screen.getByLabelText('Page options for Pages');
    fireEvent.pointerDown(firstPageMenuBtn);
    fireEvent.click(firstPageMenuBtn);
    fireEvent.click(await screen.findByText('Move down'));
    expect(model.onMovePage).toHaveBeenCalledWith('page:1', 'down');

    // Pointer-based drag-and-drop reorder Pages
    const page1Row = screen
      .getAllByText('Pages')
      .find((el) => el.closest('.ic-row'))!
      .closest('[role="button"]')! as HTMLElement;
    vi.spyOn(page1Row, 'getBoundingClientRect').mockReturnValue({
      top: 0,
      bottom: 30,
      height: 30,
      left: 0,
      right: 200,
      width: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.pointerDown(page2Row, { button: 0, clientY: 50 });
    fireEvent.pointerMove(window, { clientY: 10 });
    fireEvent.pointerUp(window);
    expect(model.onReorderPage).toHaveBeenCalledWith('page:2', 'page:1', 'before');

    // Collapse sidebar via header button
    fireEvent.click(screen.getByLabelText('Collapse sidebar'));
    expect(screen.getByLabelText('Expand sidebar')).toBeTruthy();

    // Invalid persisted JSON in localStorage falls back cleanly in readonly mode
    localStorage.setItem('infinite-canvas-shell-v1', '{invalid');
    rerender(
      <CanvasShell
        model={createMockModel({ mode: 'readonly', outline: [], stories: [] })}
        portalContainer={document.body}
      />,
    );
    fireEvent.click(screen.getByLabelText('Expand sidebar'));
    expect(screen.getByText('Infinite Canvas')).toBeTruthy();
    expect(screen.queryByLabelText('Add page')).toBeNull();
  });

  it('persists shell state and emits Storybook fullscreen channel event when available', async () => {
    localStorage.setItem(
      'infinite-canvas-shell-v1',
      JSON.stringify({ leftOpen: true, rightOpen: true }),
    );
    let fsListener: ((payload: unknown) => void) | undefined;
    const emit = vi.fn();
    (
      window as unknown as {
        __STORYBOOK_ADDONS_CHANNEL__?: {
          on?: (event: string, fn: (payload: unknown) => void) => void;
          off?: (event: string, fn: (payload: unknown) => void) => void;
          emit: (event: string, payload?: unknown) => void;
        };
      }
    ).__STORYBOOK_ADDONS_CHANNEL__ = {
      on: (event, fn) => {
        if (event === 'infinite-canvas/fullscreen-state') fsListener = fn;
      },
      off: vi.fn(),
      emit,
    };

    const model = createMockModel({
      selectedStory: null,
      comments: [],
      minimapVisible: false,
      onToggleMinimap: vi.fn(),
    });
    render(<CanvasShell model={model} portalContainer={document.body} />);

    // Both panels restored from localStorage
    expect(screen.getByLabelText('Canvas navigation')).toBeTruthy();
    expect(screen.getByLabelText('Comments')).toBeTruthy();

    // Fullscreen emits to Storybook channel and switches to Exit full screen when active
    fireEvent.click(screen.getByLabelText('Enter full screen'));
    expect(emit).toHaveBeenCalledWith('infinite-canvas/toggle-fullscreen');
    act(() => {
      fsListener?.(true);
    });
    expect(screen.getByLabelText('Exit full screen')).toBeTruthy();

    // Empty comments states with and without Show resolved comments
    expect(screen.getByText('No open comment threads on this page.')).toBeTruthy();
    const filterBtn = screen.getByLabelText('Filter and sort comments');
    fireEvent.pointerDown(filterBtn);
    fireEvent.click(filterBtn);
    fireEvent.click(await screen.findByText('Show resolved comments'));
    expect(screen.getByText('No comments on this page yet.')).toBeTruthy();

    delete (window as unknown as { __STORYBOOK_ADDONS_CHANNEL__?: unknown })
      .__STORYBOOK_ADDONS_CHANNEL__;
  });

  it('covers RightDrawer comments interactions, fullscreen fallback, and readonly ExpandedOverlay', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const reqFs = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: reqFs,
    });

    const now = Date.now();
    const anchoredThread = {
      id: 'thread:anchored',
      resolved: false,
      anchorLabel: 'Button — Primary',
      messages: [
        { id: 'm1', author: 'Alice', text: 'First msg', createdAt: now - 5 * 60_000 },
        { id: 'm2', author: 'Bob', text: 'Reply msg', createdAt: now - 2 * 60_000 },
      ],
    };

    const model = createMockModel({
      comments: [anchoredThread],
    });

    const { rerender } = render(<CanvasShell model={model} portalContainer={document.body} />);

    // Open Comments drawer: resolve, keyboard select, Hide comments via ... menu, close drawer
    fireEvent.click(screen.getByLabelText('Toggle comments drawer'));
    fireEvent.click(screen.getByLabelText('Resolve thread'));
    expect(model.onResolveComment).toHaveBeenCalledWith('thread:anchored');
    fireEvent.click(screen.getByText('First msg'));
    expect(model.onSelectComment).toHaveBeenCalledWith('thread:anchored');
    fireEvent.keyDown(screen.getByText('First msg').closest('[role="button"]')!, { key: 'Enter' });

    const moreBtn = screen.getByLabelText('Comment options');
    fireEvent.pointerDown(moreBtn);
    fireEvent.click(moreBtn);
    fireEvent.click(await screen.findByText('Hide comments'));
    expect(model.onToggleCommentsHidden).toHaveBeenCalledTimes(1);

    // Fullscreen button without Storybook channel falls back to requestFullscreen
    fireEvent.click(screen.getByLabelText('Enter full screen'));
    expect(reqFs).toHaveBeenCalledTimes(1);

    // Close right drawer
    fireEvent.click(screen.getByLabelText('Close comments'));
    expect(screen.queryByLabelText('Comments')).toBeNull();

    // Readonly ExpandedOverlay spec copy MD & back button
    const onClose = vi.fn();
    rerender(
      <CanvasShell
        model={createMockModel({ mode: 'readonly' })}
        portalContainer={document.body}
        expandedTarget={{
          kind: 'spec',
          id: 'shape:spec1',
          title: 'Static PRD',
          file: 'static-prd.md',
          markdown: '# Heading',
          docId: 'spec-1',
        }}
        onCloseExpanded={onClose}
      />,
    );
    fireEvent.click(screen.getByText('Copy MD'));
    expect(writeText).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getAllByText('Pages').at(-1)!);
    expect(onClose).toHaveBeenCalledTimes(1);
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

  it('parses Storybook viewport parameters and subscribes to channel updates', () => {
    expect(parseStorybookViewportParameter(undefined)).toEqual(DEFAULT_VIEWPORT_PRESETS);
    expect(parseStorybookViewportParameter({})).toEqual(DEFAULT_VIEWPORT_PRESETS);

    const parsedOptions = parseStorybookViewportParameter({
      options: {
        phone: { name: 'Phone', styles: { width: '375px', height: '667px' }, type: 'mobile' },
        ipad: { name: 'iPad', styles: { width: 768, height: 1024 } },
        wide: { name: 'Wide', styles: () => ({ width: '1440px', height: '900px' }) },
        invalid: { name: 'Bad', styles: { width: '100%', height: '100%' } },
      },
    });
    expect(parsedOptions).toEqual([
      { id: 'phone', label: 'Phone', width: 375, height: 667, type: 'mobile' },
      { id: 'ipad', label: 'iPad', width: 768, height: 1024, type: 'tablet' },
      { id: 'wide', label: 'Wide', width: 1440, height: 900, type: 'desktop' },
    ]);

    const parsedLegacy = parseStorybookViewportParameter({
      viewports: {
        custom: { styles: { width: '400px', height: '700px' } },
      },
    });
    expect(parsedLegacy).toEqual([
      { id: 'custom', label: 'custom', width: 400, height: 700, type: 'mobile' },
    ]);

    let listener: ((payload: unknown) => void) | undefined;
    const emit = vi.fn();
    const channel = {
      on: vi.fn((event: string, fn: (payload: unknown) => void) => {
        if (event === VIEWPORTS_EVENT) listener = fn;
      }),
      off: vi.fn(),
      emit,
    };
    (
      window as unknown as { __STORYBOOK_ADDONS_CHANNEL__?: typeof channel }
    ).__STORYBOOK_ADDONS_CHANNEL__ = channel;

    function ViewportProbe() {
      const presets = useViewportPresets();
      return <div data-testid="vp-probe">{presets.map((p) => p.label).join(',')}</div>;
    }

    render(<ViewportProbe />);
    expect(screen.getByTestId('vp-probe').textContent).toBe(
      'Small mobile,Large mobile,Tablet,Desktop',
    );
    act(() => {
      listener?.({
        options: {
          compact: { name: 'Compact', styles: { width: '360px', height: '640px' }, type: 'mobile' },
        },
      });
    });
    expect(screen.getByTestId('vp-probe').textContent).toBe('Compact');

    delete (window as unknown as { __STORYBOOK_ADDONS_CHANNEL__?: unknown })
      .__STORYBOOK_ADDONS_CHANNEL__;
  });
});
