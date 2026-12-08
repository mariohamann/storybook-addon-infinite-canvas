import type { DetailedHTMLProps, HTMLAttributes, ReactNode } from 'react';

type WaProps<T extends HTMLElement = HTMLElement> = DetailedHTMLProps<HTMLAttributes<T>, T> & {
  children?: ReactNode;
  [key: string]: unknown;
};

declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'wa-badge': WaProps;
      'wa-button': WaProps;
      'wa-button-group': WaProps;
      'wa-callout': WaProps;
      'wa-card': WaProps;
      'wa-checkbox': WaProps;
      'wa-divider': WaProps;
      'wa-icon': WaProps;
      'wa-input': WaProps;
      'wa-radio': WaProps;
      'wa-radio-group': WaProps;
      'wa-slider': WaProps;
      'wa-step': WaProps;
      'wa-stepper': WaProps;
      'wa-switch': WaProps;
      'wa-tag': WaProps;
    }
  }
}
