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
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.75" />
      <path d="M1.75 6.5h4.5a1.25 1.25 0 0 0 1.25-1.25V2.75" />
      <path d="M3.75 4.75h1.75" />
    </svg>
  );
}
