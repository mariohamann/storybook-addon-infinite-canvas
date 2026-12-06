import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  detectPreferredColorMode,
  resolveCanvasThemeTokens,
  THEME_EVENT,
  themeTokensToStyle,
  useCanvasTheme,
} from '../../src/theme-bridge.ts';
import {
  ScButton,
  ScDialog,
  ScDialogClose,
  ScDialogContent,
  ScDialogTitle,
  ScDropdownMenu,
  ScDropdownMenuCheckboxItem,
  ScDropdownMenuContent,
  ScDropdownMenuItem,
  ScDropdownMenuLabel,
  ScDropdownMenuRadioGroup,
  ScDropdownMenuRadioItem,
  ScDropdownMenuSeparator,
  ScDropdownMenuSub,
  ScDropdownMenuSubContent,
  ScDropdownMenuSubTrigger,
  ScDropdownMenuTrigger,
  ScNumberField,
  ScPopover,
  ScPopoverContent,
  ScPopoverTrigger,
  ScPortalProvider,
  ScSlider,
  ScTooltipProvider,
  stopCanvasEvent,
} from '../../src/ui/primitives.tsx';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('UI Primitives & Theme Bridge', () => {
  it('renders dropdown menus with submenus, checkboxes, radios, labels, and popover/dialog portals', () => {
    const onRadio = vi.fn();
    const onItem = vi.fn();
    render(
      <ScPortalProvider value={document.body}>
        <ScTooltipProvider>
          <ScDropdownMenu open>
            <ScDropdownMenuTrigger asChild>
              <ScButton variant="primary" size="sm" tooltip="Menu tip" shortcut="M">
                Open Menu
              </ScButton>
            </ScDropdownMenuTrigger>
            <ScDropdownMenuContent>
              <ScDropdownMenuLabel>Actions</ScDropdownMenuLabel>
              <ScDropdownMenuItem danger shortcut="⌫" onSelect={onItem}>
                Delete Item
              </ScDropdownMenuItem>
              <ScDropdownMenuCheckboxItem checked shortcut="G">
                Show Grid
              </ScDropdownMenuCheckboxItem>
              <ScDropdownMenuSeparator />
              <ScDropdownMenuRadioGroup value="dark" onValueChange={onRadio}>
                <ScDropdownMenuRadioItem value="light">Light Mode</ScDropdownMenuRadioItem>
                <ScDropdownMenuRadioItem value="dark">Dark Mode</ScDropdownMenuRadioItem>
              </ScDropdownMenuRadioGroup>
              <ScDropdownMenuSub open>
                <ScDropdownMenuSubTrigger>More</ScDropdownMenuSubTrigger>
                <ScDropdownMenuSubContent>
                  <ScDropdownMenuItem>Nested Action</ScDropdownMenuItem>
                </ScDropdownMenuSubContent>
              </ScDropdownMenuSub>
            </ScDropdownMenuContent>
          </ScDropdownMenu>

          <ScPopover open>
            <ScPopoverTrigger asChild>
              <ScButton>Popover Trigger</ScButton>
            </ScPopoverTrigger>
            <ScPopoverContent>Popover Body</ScPopoverContent>
          </ScPopover>

          <ScDialog open>
            <ScDialogContent>
              <ScDialogTitle>Modal Title</ScDialogTitle>
              <ScDialogClose asChild>
                <ScButton>Close Modal</ScButton>
              </ScDialogClose>
            </ScDialogContent>
          </ScDialog>
        </ScTooltipProvider>
      </ScPortalProvider>,
    );

    expect(screen.getByText('Actions')).toBeTruthy();
    expect(screen.getByText('Delete Item')).toBeTruthy();
    expect(screen.getByText('Show Grid')).toBeTruthy();
    expect(screen.getByText('Dark Mode')).toBeTruthy();
    expect(screen.getByText('Nested Action')).toBeTruthy();
    expect(screen.getByText('Popover Body')).toBeTruthy();
    expect(screen.getByText('Modal Title')).toBeTruthy();

    const stop = vi.fn();
    stopCanvasEvent({ stopPropagation: stop });
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('handles ScNumberField invalid input and ScSlider rendering', () => {
    const onCommit = vi.fn();
    const onSlide = vi.fn();
    render(
      <div>
        <ScNumberField prefix="H" value={800} onCommit={onCommit} ariaLabel="Height" />
        <ScSlider
          value={75}
          min={10}
          max={100}
          step={5}
          onValueChange={onSlide}
          ariaLabel="Alpha"
        />
      </div>,
    );
    const input = screen.getByLabelText('Height');
    fireEvent.change(input, { target: { value: '900' } });
    expect(onCommit).toHaveBeenCalledWith(900);
    fireEvent.change(input, { target: { value: '' } });
    expect(onCommit).toHaveBeenCalledWith(0);
  });

  it('useCanvasTheme reacts to Storybook channel events and matchMedia changes', () => {
    let themeListener: ((payload: unknown) => void) | undefined;
    let mediaListener: (() => void) | undefined;
    const emit = vi.fn();
    const channel = {
      on: vi.fn((event: string, fn: (payload: unknown) => void) => {
        if (event === THEME_EVENT) themeListener = fn;
      }),
      off: vi.fn(),
      emit,
    };
    (
      window as unknown as { __STORYBOOK_ADDONS_CHANNEL__?: typeof channel }
    ).__STORYBOOK_ADDONS_CHANNEL__ = channel;

    const mediaQuery = {
      matches: false,
      addEventListener: vi.fn((_ev: string, fn: () => void) => {
        mediaListener = fn;
      }),
      removeEventListener: vi.fn(),
    };
    const prevMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: () => mediaQuery as unknown as MediaQueryList,
    });

    function ThemeProbe() {
      const tokens = useCanvasTheme();
      const style = themeTokensToStyle(tokens) as Record<string, string>;
      return <div data-testid="probe">{`${tokens.mode}:${style['--sc-accent']}`}</div>;
    }

    const { unmount } = render(<ThemeProbe />);
    expect(emit).toHaveBeenCalled();

    act(() => {
      themeListener?.({ base: 'dark', colorSecondary: '#ff00aa', appBorderRadius: 6 });
    });
    expect(screen.getByTestId('probe').textContent).toBe('dark:#ff00aa');

    mediaQuery.matches = true;
    act(() => {
      mediaListener?.();
    });
    expect(screen.getByTestId('probe').textContent).toContain('dark:');

    unmount();
    expect(channel.off).toHaveBeenCalled();
    expect(mediaQuery.removeEventListener).toHaveBeenCalled();

    // Direct token helpers including parent-body luminance detection
    expect(detectPreferredColorMode()).toBe('dark');
    const mockParentBody = document.createElement('div');
    const prevParent = window.parent;
    Object.defineProperty(window, 'parent', {
      configurable: true,
      value: {
        document: { body: mockParentBody },
        getComputedStyle: () => ({ backgroundColor: 'rgb(246, 249, 252)' }),
      },
    });
    expect(detectPreferredColorMode()).toBe('light');
    Object.defineProperty(window, 'parent', { configurable: true, value: prevParent });

    const light = resolveCanvasThemeTokens({ base: 'light', appBg: '#fafafa' });
    expect(light.bg).toBe('#fafafa');

    Object.defineProperty(window, 'matchMedia', { configurable: true, value: prevMatchMedia });
    delete (window as unknown as { __STORYBOOK_ADDONS_CHANNEL__?: unknown })
      .__STORYBOOK_ADDONS_CHANNEL__;
  });
});
