import {
  createContext,
  forwardRef,
  useContext,
  type ButtonHTMLAttributes,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react';
import {
  Collapsible as RadixCollapsible,
  Dialog as RadixDialog,
  DropdownMenu as RadixDropdownMenu,
  Popover as RadixPopover,
  Slider as RadixSlider,
  Tabs as RadixTabs,
  Tooltip as RadixTooltip,
} from 'radix-ui';
import { CheckIcon, ChevronRightIcon } from '@storybook/icons';

const PortalContainerContext = createContext<HTMLElement | null>(null);

export const ScPortalProvider = PortalContainerContext.Provider;

export function usePortalContainer(): HTMLElement | undefined {
  return useContext(PortalContainerContext) ?? undefined;
}

export function stopCanvasEvent(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

export interface ScButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'ghost' | 'primary' | 'subtle' | 'danger' | 'danger-solid';
  size?: 'md' | 'sm';
  iconOnly?: boolean;
  active?: boolean;
  softActive?: boolean;
  tooltip?: string;
  shortcut?: string;
}

export const ScButton = forwardRef<HTMLButtonElement, ScButtonProps>(function ScButton(
  {
    variant = 'ghost',
    size = 'md',
    iconOnly = false,
    active = false,
    softActive = false,
    tooltip,
    shortcut,
    className = '',
    type = 'button',
    ...rest
  },
  ref,
) {
  const classes = [
    'sc-btn',
    variant !== 'ghost' ? `sc-btn--${variant}` : '',
    size === 'sm' ? 'sc-btn--sm' : '',
    iconOnly ? 'sc-btn--icon' : '',
    softActive ? 'sc-btn--soft-active' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const button = (
    <button
      ref={ref}
      type={type}
      className={classes}
      data-active={active ? 'true' : undefined}
      {...rest}
    />
  );

  if (!tooltip) return button;
  return (
    <ScTooltip label={tooltip} shortcut={shortcut}>
      {button}
    </ScTooltip>
  );
});

export function ScTooltipProvider({ children }: { children: ReactNode }) {
  return (
    <RadixTooltip.Provider delayDuration={350} skipDelayDuration={120}>
      {children}
    </RadixTooltip.Provider>
  );
}

export function ScTooltip({
  label,
  shortcut,
  children,
  side = 'bottom',
}: {
  label: string;
  shortcut?: string;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
}) {
  const container = usePortalContainer();
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <RadixTooltip.Portal container={container}>
        <RadixTooltip.Content
          className="sc-tooltip-content"
          side={side}
          sideOffset={6}
          collisionPadding={8}
        >
          <span>{label}</span>
          {shortcut && <span className="sc-tooltip-kbd">{shortcut}</span>}
          <RadixTooltip.Arrow className="sc-tooltip-arrow" width={10} height={5} />
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  );
}

export const ScDropdownMenu = RadixDropdownMenu.Root;
export const ScDropdownMenuTrigger = RadixDropdownMenu.Trigger;
export const ScDropdownMenuSub = RadixDropdownMenu.Sub;
export const ScDropdownMenuRadioGroup = RadixDropdownMenu.RadioGroup;

export function ScDropdownMenuContent({
  className = '',
  sideOffset = 6,
  collisionPadding = 10,
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.Content>) {
  const container = usePortalContainer();
  return (
    <RadixDropdownMenu.Portal container={container}>
      <RadixDropdownMenu.Content
        className={`sc-menu-content ${className}`.trim()}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        onPointerDown={stopCanvasEvent}
        onWheel={stopCanvasEvent}
        {...props}
      />
    </RadixDropdownMenu.Portal>
  );
}

export function ScDropdownMenuSubContent({
  className = '',
  sideOffset = 4,
  collisionPadding = 10,
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.SubContent>) {
  const container = usePortalContainer();
  return (
    <RadixDropdownMenu.Portal container={container}>
      <RadixDropdownMenu.SubContent
        className={`sc-menu-content ${className}`.trim()}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        onPointerDown={stopCanvasEvent}
        onWheel={stopCanvasEvent}
        {...props}
      />
    </RadixDropdownMenu.Portal>
  );
}

export function ScDropdownMenuSubTrigger({
  children,
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.SubTrigger>) {
  return (
    <RadixDropdownMenu.SubTrigger className={`sc-menu-item ${className}`.trim()} {...props}>
      {children}
      <span style={{ marginLeft: 'auto', display: 'inline-flex', opacity: 0.6 }}>
        <ChevronRightIcon size={12} />
      </span>
    </RadixDropdownMenu.SubTrigger>
  );
}

export function ScDropdownMenuItem({
  danger = false,
  shortcut,
  children,
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.Item> & {
  danger?: boolean;
  shortcut?: string;
}) {
  return (
    <RadixDropdownMenu.Item
      className={`sc-menu-item ${danger ? 'sc-menu-item--danger' : ''} ${className}`.trim()}
      {...props}
    >
      {children}
      {shortcut && <span className="sc-menu-shortcut">{shortcut}</span>}
    </RadixDropdownMenu.Item>
  );
}

export function ScDropdownMenuCheckboxItem({
  checked,
  shortcut,
  children,
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.CheckboxItem> & {
  shortcut?: string;
}) {
  return (
    <RadixDropdownMenu.CheckboxItem
      checked={checked}
      className={`sc-menu-item ${className}`.trim()}
      {...props}
    >
      <span className="sc-menu-check">{checked ? <CheckIcon size={12} /> : null}</span>
      <span>{children}</span>
      {shortcut && <span className="sc-menu-shortcut">{shortcut}</span>}
    </RadixDropdownMenu.CheckboxItem>
  );
}

export function ScDropdownMenuRadioItem({
  children,
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.RadioItem>) {
  return (
    <RadixDropdownMenu.RadioItem className={`sc-menu-item ${className}`.trim()} {...props}>
      <span className="sc-menu-check">
        <RadixDropdownMenu.ItemIndicator>
          <CheckIcon size={12} />
        </RadixDropdownMenu.ItemIndicator>
      </span>
      <span>{children}</span>
    </RadixDropdownMenu.RadioItem>
  );
}

export function ScDropdownMenuLabel({
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.Label>) {
  return <RadixDropdownMenu.Label className={`sc-menu-label ${className}`.trim()} {...props} />;
}

export function ScDropdownMenuSeparator() {
  return <RadixDropdownMenu.Separator className="sc-menu-sep" />;
}

export const ScPopover = RadixPopover.Root;
export const ScPopoverTrigger = RadixPopover.Trigger;

export function ScPopoverContent({
  className = '',
  sideOffset = 6,
  collisionPadding = 10,
  ...props
}: ComponentPropsWithoutRef<typeof RadixPopover.Content>) {
  const container = usePortalContainer();
  return (
    <RadixPopover.Portal container={container}>
      <RadixPopover.Content
        className={`sc-popover-content ${className}`.trim()}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        onPointerDown={stopCanvasEvent}
        onWheel={stopCanvasEvent}
        {...props}
      />
    </RadixPopover.Portal>
  );
}

export const ScTabs = RadixTabs.Root;
export const ScTabsContent = RadixTabs.Content;

export function ScTabsList({
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof RadixTabs.List>) {
  return <RadixTabs.List className={`sc-tabs-list ${className}`.trim()} {...props} />;
}

export function ScTabsTrigger({
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof RadixTabs.Trigger>) {
  return <RadixTabs.Trigger className={`sc-tabs-trigger ${className}`.trim()} {...props} />;
}

export const ScCollapsible = RadixCollapsible.Root;
export const ScCollapsibleTrigger = RadixCollapsible.Trigger;
export const ScCollapsibleContent = RadixCollapsible.Content;

export const ScDialog = RadixDialog.Root;
export const ScDialogTitle = RadixDialog.Title;
export const ScDialogClose = RadixDialog.Close;

export function ScDialogContent({
  className = '',
  children,
  ...props
}: ComponentPropsWithoutRef<typeof RadixDialog.Content>) {
  const container = usePortalContainer();
  return (
    <RadixDialog.Portal container={container}>
      <RadixDialog.Overlay className="sc-dialog-overlay" onPointerDown={stopCanvasEvent} />
      <RadixDialog.Content
        className={`sc-dialog-content ${className}`.trim()}
        onPointerDown={stopCanvasEvent}
        onWheel={stopCanvasEvent}
        {...props}
      >
        {children}
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}

export function ScSlider({
  value,
  min = 0,
  max = 100,
  step = 1,
  onValueChange,
  ariaLabel,
}: {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onValueChange: (value: number) => void;
  ariaLabel: string;
}) {
  return (
    <RadixSlider.Root
      className="sc-slider-root"
      value={[value]}
      min={min}
      max={max}
      step={step}
      onValueChange={([next]) => {
        if (typeof next === 'number') onValueChange(next);
      }}
    >
      <RadixSlider.Track className="sc-slider-track">
        <RadixSlider.Range className="sc-slider-range" />
      </RadixSlider.Track>
      <RadixSlider.Thumb className="sc-slider-thumb" aria-label={ariaLabel} />
    </RadixSlider.Root>
  );
}

export function ScNumberField({
  prefix,
  value,
  min,
  max,
  onCommit,
  disabled = false,
  ariaLabel,
}: {
  prefix: string;
  value: number;
  min?: number;
  max?: number;
  onCommit: (next: number) => void;
  disabled?: boolean;
  ariaLabel: string;
}) {
  return (
    <label className="sc-num-field">
      <span className="sc-num-prefix">{prefix}</span>
      <input
        className="sc-num-input"
        type="number"
        aria-label={ariaLabel}
        value={Math.round(value)}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(event) => {
          const parsed = Number(event.target.value);
          if (Number.isFinite(parsed)) onCommit(parsed);
        }}
      />
    </label>
  );
}
