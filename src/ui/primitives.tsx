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

export const IcPortalProvider = PortalContainerContext.Provider;

export function usePortalContainer(): HTMLElement | undefined {
  return useContext(PortalContainerContext) ?? undefined;
}

export function stopCanvasEvent(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

export interface IcButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'ghost' | 'primary' | 'subtle' | 'danger' | 'danger-solid';
  size?: 'md' | 'sm';
  iconOnly?: boolean;
  active?: boolean;
  softActive?: boolean;
  tooltip?: string;
  shortcut?: string;
}

export const IcButton = forwardRef<HTMLButtonElement, IcButtonProps>(function IcButton(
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
    'ic-btn',
    variant !== 'ghost' ? `ic-btn--${variant}` : '',
    size === 'sm' ? 'ic-btn--sm' : '',
    iconOnly ? 'ic-btn--icon' : '',
    softActive ? 'ic-btn--soft-active' : '',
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
    <IcTooltip label={tooltip} shortcut={shortcut}>
      {button}
    </IcTooltip>
  );
});

export function IcTooltipProvider({ children }: { children: ReactNode }) {
  return (
    <RadixTooltip.Provider delayDuration={350} skipDelayDuration={120}>
      {children}
    </RadixTooltip.Provider>
  );
}

export function IcTooltip({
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
          className="ic-tooltip-content"
          side={side}
          sideOffset={6}
          collisionPadding={8}
        >
          <span>{label}</span>
          {shortcut && <span className="ic-tooltip-kbd">{shortcut}</span>}
          <RadixTooltip.Arrow className="ic-tooltip-arrow" width={10} height={5} />
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  );
}

export const IcDropdownMenu = RadixDropdownMenu.Root;
export const IcDropdownMenuTrigger = RadixDropdownMenu.Trigger;
export const IcDropdownMenuSub = RadixDropdownMenu.Sub;
export const IcDropdownMenuRadioGroup = RadixDropdownMenu.RadioGroup;

export function IcDropdownMenuContent({
  className = '',
  sideOffset = 6,
  collisionPadding = 10,
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.Content>) {
  const container = usePortalContainer();
  return (
    <RadixDropdownMenu.Portal container={container}>
      <RadixDropdownMenu.Content
        className={`ic-menu-content ${className}`.trim()}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        onPointerDown={stopCanvasEvent}
        onWheel={stopCanvasEvent}
        {...props}
      />
    </RadixDropdownMenu.Portal>
  );
}

export function IcDropdownMenuSubContent({
  className = '',
  sideOffset = 4,
  collisionPadding = 10,
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.SubContent>) {
  const container = usePortalContainer();
  return (
    <RadixDropdownMenu.Portal container={container}>
      <RadixDropdownMenu.SubContent
        className={`ic-menu-content ${className}`.trim()}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        onPointerDown={stopCanvasEvent}
        onWheel={stopCanvasEvent}
        {...props}
      />
    </RadixDropdownMenu.Portal>
  );
}

export function IcDropdownMenuSubTrigger({
  children,
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.SubTrigger>) {
  return (
    <RadixDropdownMenu.SubTrigger className={`ic-menu-item ${className}`.trim()} {...props}>
      {children}
      <span style={{ marginLeft: 'auto', display: 'inline-flex', opacity: 0.6 }}>
        <ChevronRightIcon size={12} />
      </span>
    </RadixDropdownMenu.SubTrigger>
  );
}

export function IcDropdownMenuItem({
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
      className={`ic-menu-item ${danger ? 'ic-menu-item--danger' : ''} ${className}`.trim()}
      {...props}
    >
      {children}
      {shortcut && <span className="ic-menu-shortcut">{shortcut}</span>}
    </RadixDropdownMenu.Item>
  );
}

export function IcDropdownMenuCheckboxItem({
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
      className={`ic-menu-item ${className}`.trim()}
      {...props}
    >
      <span className="ic-menu-check">{checked ? <CheckIcon size={12} /> : null}</span>
      <span>{children}</span>
      {shortcut && <span className="ic-menu-shortcut">{shortcut}</span>}
    </RadixDropdownMenu.CheckboxItem>
  );
}

export function IcDropdownMenuRadioItem({
  children,
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.RadioItem>) {
  return (
    <RadixDropdownMenu.RadioItem className={`ic-menu-item ${className}`.trim()} {...props}>
      <span className="ic-menu-check">
        <RadixDropdownMenu.ItemIndicator>
          <CheckIcon size={12} />
        </RadixDropdownMenu.ItemIndicator>
      </span>
      <span>{children}</span>
    </RadixDropdownMenu.RadioItem>
  );
}

export function IcDropdownMenuLabel({
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.Label>) {
  return <RadixDropdownMenu.Label className={`ic-menu-label ${className}`.trim()} {...props} />;
}

export function IcDropdownMenuSeparator() {
  return <RadixDropdownMenu.Separator className="ic-menu-sep" />;
}

export const IcPopover = RadixPopover.Root;
export const IcPopoverTrigger = RadixPopover.Trigger;

export function IcPopoverContent({
  className = '',
  sideOffset = 6,
  collisionPadding = 10,
  ...props
}: ComponentPropsWithoutRef<typeof RadixPopover.Content>) {
  const container = usePortalContainer();
  return (
    <RadixPopover.Portal container={container}>
      <RadixPopover.Content
        className={`ic-popover-content ${className}`.trim()}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        onPointerDown={stopCanvasEvent}
        onWheel={stopCanvasEvent}
        {...props}
      />
    </RadixPopover.Portal>
  );
}

export const IcTabs = RadixTabs.Root;
export const IcTabsContent = RadixTabs.Content;

export function IcTabsList({
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof RadixTabs.List>) {
  return <RadixTabs.List className={`ic-tabs-list ${className}`.trim()} {...props} />;
}

export function IcTabsTrigger({
  className = '',
  ...props
}: ComponentPropsWithoutRef<typeof RadixTabs.Trigger>) {
  return <RadixTabs.Trigger className={`ic-tabs-trigger ${className}`.trim()} {...props} />;
}

export const IcCollapsible = RadixCollapsible.Root;
export const IcCollapsibleTrigger = RadixCollapsible.Trigger;
export const IcCollapsibleContent = RadixCollapsible.Content;

export const IcDialog = RadixDialog.Root;
export const IcDialogTitle = RadixDialog.Title;
export const IcDialogClose = RadixDialog.Close;

export function IcDialogContent({
  className = '',
  children,
  ...props
}: ComponentPropsWithoutRef<typeof RadixDialog.Content>) {
  const container = usePortalContainer();
  return (
    <RadixDialog.Portal container={container}>
      <RadixDialog.Overlay className="ic-dialog-overlay" onPointerDown={stopCanvasEvent} />
      <RadixDialog.Content
        className={`ic-dialog-content ${className}`.trim()}
        onPointerDown={stopCanvasEvent}
        onWheel={stopCanvasEvent}
        {...props}
      >
        {children}
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}

export function IcSlider({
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
      className="ic-slider-root"
      value={[value]}
      min={min}
      max={max}
      step={step}
      onValueChange={([next]) => {
        if (typeof next === 'number') onValueChange(next);
      }}
    >
      <RadixSlider.Track className="ic-slider-track">
        <RadixSlider.Range className="ic-slider-range" />
      </RadixSlider.Track>
      <RadixSlider.Thumb className="ic-slider-thumb" aria-label={ariaLabel} />
    </RadixSlider.Root>
  );
}

export function IcNumberField({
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
    <label className="ic-num-field">
      <span className="ic-num-prefix">{prefix}</span>
      <input
        className="ic-num-input"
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
