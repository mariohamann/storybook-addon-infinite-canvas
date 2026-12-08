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
  IcButton,
  IcDialog,
  IcDialogClose,
  IcDialogContent,
  IcDialogTitle,
  IcDropdownMenu,
  IcDropdownMenuCheckboxItem,
  IcDropdownMenuContent,
  IcDropdownMenuItem,
  IcDropdownMenuLabel,
  IcDropdownMenuRadioGroup,
  IcDropdownMenuRadioItem,
  IcDropdownMenuSeparator,
  IcDropdownMenuSub,
  IcDropdownMenuSubContent,
  IcDropdownMenuSubTrigger,
  IcDropdownMenuTrigger,
  IcNumberField,
  IcPopover,
  IcPopoverContent,
  IcPopoverTrigger,
  IcPortalProvider,
  IcSlider,
  IcTooltipProvider,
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
      <IcPortalProvider value={document.body}>
        <IcTooltipProvider>
          <IcDropdownMenu open>
            <IcDropdownMenuTrigger asChild>
              <IcButton variant="primary" size="sm" tooltip="Menu tip" shortcut="M">
                Open Menu
              </IcButton>
            </IcDropdownMenuTrigger>
            <IcDropdownMenuContent>
              <IcDropdownMenuLabel>Actions</IcDropdownMenuLabel>
              <IcDropdownMenuItem danger shortcut="⌫" onSelect={onItem}>
                Delete Item
              </IcDropdownMenuItem>
              <IcDropdownMenuCheckboxItem checked shortcut="G">
                Show Grid
              </IcDropdownMenuCheckboxItem>
              <IcDropdownMenuSeparator />
              <IcDropdownMenuRadioGroup value="dark" onValueChange={onRadio}>
                <IcDropdownMenuRadioItem value="light">Light Mode</IcDropdownMenuRadioItem>
                <IcDropdownMenuRadioItem value="dark">Dark Mode</IcDropdownMenuRadioItem>
              </IcDropdownMenuRadioGroup>
              <IcDropdownMenuSub open>
                <IcDropdownMenuSubTrigger>More</IcDropdownMenuSubTrigger>
                <IcDropdownMenuSubContent>
                  <IcDropdownMenuItem>Nested Action</IcDropdownMenuItem>
                </IcDropdownMenuSubContent>
              </IcDropdownMenuSub>
            </IcDropdownMenuContent>
          </IcDropdownMenu>

          <IcPopover open>
            <IcPopoverTrigger asChild>
              <IcButton>Popover Trigger</IcButton>
            </IcPopoverTrigger>
            <IcPopoverContent>Popover Body</IcPopoverContent>
          </IcPopover>

          <IcDialog open>
            <IcDialogContent>
              <IcDialogTitle>Modal Title</IcDialogTitle>
              <IcDialogClose asChild>
                <IcButton>Close Modal</IcButton>
              </IcDialogClose>
            </IcDialogContent>
          </IcDialog>
        </IcTooltipProvider>
      </IcPortalProvider>,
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

  it('handles IcNumberField invalid input and IcSlider rendering', () => {
    const onCommit = vi.fn();
    const onSlide = vi.fn();
    render(
      <div>
        <IcNumberField prefix="H" value={800} onCommit={onCommit} ariaLabel="Height" />
        <IcSlider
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
      return <div data-testid="probe">{`${tokens.mode}:${style['--ic-accent']}`}</div>;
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
