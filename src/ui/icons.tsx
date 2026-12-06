import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function BaseIcon({ size = 16, children, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function SpecDocIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 2.25h5.5L12.75 5.5v8.25a.75.75 0 0 1-.75.75H4a.75.75 0 0 1-.75-.75V3a.75.75 0 0 1 .75-.75Z" />
      <path d="M9.25 2.5v3.25h3.25" />
      <path d="M5.5 8.5h5" />
      <path d="M5.5 11h3.5" />
    </BaseIcon>
  );
}

export function ExpandIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M9.75 2.75h3.5v3.5" />
      <path d="M13.25 2.75 8.75 7.25" />
      <path d="M6.25 13.25h-3.5v-3.5" />
      <path d="M2.75 13.25 7.25 8.75" />
    </BaseIcon>
  );
}

export function FullscreenIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M2.75 6V3.5a.75.75 0 0 1 .75-.75H6" />
      <path d="M10 2.75h2.5a.75.75 0 0 1 .75.75V6" />
      <path d="M13.25 10v2.5a.75.75 0 0 1-.75.75H10" />
      <path d="M6 13.25H3.5a.75.75 0 0 1-.75-.75V10" />
    </BaseIcon>
  );
}

export function ExternalLinkIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M9.25 2.75h4v4" />
      <path d="M13.25 2.75 7.5 8.5" />
      <path d="M12.25 9.25v3a1 1 0 0 1-1 1h-7.5a1 1 0 0 1-1-1v-7.5a1 1 0 0 1 1-1h3" />
    </BaseIcon>
  );
}

export function ReloadIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M13 8a5 5 0 1 1-1.35-3.42" />
      <path d="M13 2.75v2.75h-2.75" />
    </BaseIcon>
  );
}

export function FitToContentIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="3.25" y="2" width="9.5" height="12" rx="2" />
      <path d="M6.25 9.25 8 11l1.75-1.75" />
    </BaseIcon>
  );
}
