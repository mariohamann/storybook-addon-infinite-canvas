import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

export function FitToContentIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M3 2.5h10" />
      <path d="M3 13.5h10" />
      <path d="M8 5v6" />
      <path d="M6 7 8 5l2 2" />
      <path d="M6 9 8 11l2-2" />
    </svg>
  );
}

export function SectionIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 30 30"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <rect x="3" y="3" width="24" height="24" rx="2.5" />
      <rect x="7" y="7" width="9" height="4" rx="1.25" />
    </svg>
  );
}

export function StrikethroughIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M2.5 8h11" />
      <path d="M11 5.25C11 3.9 9.7 3 8 3S5 3.9 5 5.25c0 .95.55 1.55 1.5 1.95" />
      <path d="M9.6 8.85c.95.4 1.4 1.05 1.4 1.9C11 12.1 9.7 13 8 13s-3-.9-3-2.25" />
    </svg>
  );
}

export function InlineCodeIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M5.5 4.5 2 8l3.5 3.5" />
      <path d="M10.5 4.5 14 8l-3.5 3.5" />
      <path d="M9 3.5 7 12.5" />
    </svg>
  );
}

export function BlockquoteIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M3 3.5v9" />
      <path d="M6.5 5h6.5" />
      <path d="M6.5 8h5.5" />
      <path d="M6.5 11h4" />
    </svg>
  );
}

export function CodeBlockIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <rect x="2" y="2.5" width="12" height="11" rx="2" />
      <path d="M6 6.25 4.25 8 6 9.75" />
      <path d="M10 6.25 11.75 8 10 9.75" />
    </svg>
  );
}

export function DividerIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M2.5 8h11" />
    </svg>
  );
}
