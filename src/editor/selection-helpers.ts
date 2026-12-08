import type { TLShape, TLUiIconType } from 'tldraw';

export const COLOR_SWATCHES = [
  { id: 'black', hex: '#1d1d1d', label: 'Black' },
  { id: 'grey', hex: '#9fa8b2', label: 'Grey' },
  { id: 'light-violet', hex: '#e085f4', label: 'Light Violet' },
  { id: 'violet', hex: '#ae3ec9', label: 'Violet' },
  { id: 'blue', hex: '#4465e9', label: 'Blue' },
  { id: 'light-blue', hex: '#4ba1f1', label: 'Light Blue' },
  { id: 'yellow', hex: '#f1ac4b', label: 'Yellow' },
  { id: 'orange', hex: '#e16919', label: 'Orange' },
  { id: 'green', hex: '#099268', label: 'Green' },
  { id: 'light-green', hex: '#4cb05e', label: 'Light Green' },
  { id: 'light-red', hex: '#f87777', label: 'Light Red' },
  { id: 'red', hex: '#e03131', label: 'Red' },
] as const;

export const FILL_OPTIONS: readonly {
  value: 'none' | 'semi' | 'solid' | 'pattern';
  label: string;
  icon: TLUiIconType;
}[] = [
  { value: 'none', label: 'No fill', icon: 'fill-none' },
  { value: 'semi', label: 'Semi fill', icon: 'fill-semi' },
  { value: 'solid', label: 'Solid fill', icon: 'fill-solid' },
  { value: 'pattern', label: 'Pattern fill', icon: 'fill-pattern' },
];

export const DASH_OPTIONS: readonly {
  value: 'draw' | 'solid' | 'dashed' | 'dotted';
  label: string;
  icon: TLUiIconType;
}[] = [
  { value: 'draw', label: 'Draw', icon: 'dash-draw' },
  { value: 'solid', label: 'Solid', icon: 'dash-solid' },
  { value: 'dashed', label: 'Dashed', icon: 'dash-dashed' },
  { value: 'dotted', label: 'Dotted', icon: 'dash-dotted' },
];

export const SIZE_OPTIONS: readonly {
  value: 's' | 'm' | 'l' | 'xl';
  label: string;
  previewPx: number;
  icon: TLUiIconType;
}[] = [
  { value: 's', label: 'Small', previewPx: 12, icon: 'size-small' },
  { value: 'm', label: 'Medium', previewPx: 14, icon: 'size-medium' },
  { value: 'l', label: 'Large', previewPx: 16, icon: 'size-large' },
  { value: 'xl', label: 'Extra large', previewPx: 19, icon: 'size-extra-large' },
];

export const FONT_OPTIONS: readonly {
  value: 'sans' | 'serif' | 'mono' | 'draw';
  label: string;
  fontFamily: string;
  icon: TLUiIconType;
}[] = [
  {
    value: 'sans',
    label: 'Simple',
    fontFamily: 'var(--tl-font-sans, sans-serif)',
    icon: 'font-sans',
  },
  {
    value: 'serif',
    label: 'Bookish',
    fontFamily: 'var(--tl-font-serif, Georgia, serif)',
    icon: 'font-serif',
  },
  {
    value: 'mono',
    label: 'Technical',
    fontFamily: 'var(--tl-font-mono, monospace)',
    icon: 'font-mono',
  },
  {
    value: 'draw',
    label: 'Scribbled',
    fontFamily: 'var(--tl-font-draw, cursive)',
    icon: 'font-draw',
  },
];

export const ALIGN_OPTIONS: readonly {
  value: 'start' | 'middle' | 'end';
  label: string;
  icon: TLUiIconType;
}[] = [
  { value: 'start', label: 'Align left', icon: 'text-align-left' },
  { value: 'middle', label: 'Align center', icon: 'text-align-center' },
  { value: 'end', label: 'Align right', icon: 'text-align-right' },
];

export const ARROWHEAD_OPTIONS: readonly {
  value: 'none' | 'arrow' | 'triangle' | 'dot' | 'diamond' | 'bar';
  label: string;
  icon: TLUiIconType;
}[] = [
  { value: 'none', label: 'None', icon: 'arrowhead-none' },
  { value: 'arrow', label: 'Arrow', icon: 'arrowhead-arrow' },
  { value: 'triangle', label: 'Triangle', icon: 'arrowhead-triangle' },
  { value: 'dot', label: 'Dot', icon: 'arrowhead-dot' },
  { value: 'diamond', label: 'Diamond', icon: 'arrowhead-diamond' },
  { value: 'bar', label: 'Bar', icon: 'arrowhead-bar' },
];

export type RichTextOp = 'bold' | 'italic' | 'code' | 'bulletList' | 'taskList' | 'highlight';
export type RichTextCommand =
  | 'toggleBold'
  | 'toggleItalic'
  | 'toggleCode'
  | 'toggleBulletList'
  | 'toggleTaskList'
  | 'toggleHighlight';

export const RICH_TEXT_BUTTONS: readonly {
  id: RichTextOp;
  label: string;
  icon: TLUiIconType;
  command: RichTextCommand;
}[] = [
  { id: 'bold', label: 'Bold', icon: 'bold', command: 'toggleBold' },
  { id: 'italic', label: 'Italic', icon: 'italic', command: 'toggleItalic' },
  { id: 'code', label: 'Code', icon: 'code', command: 'toggleCode' },
  { id: 'bulletList', label: 'Bulleted list', icon: 'bulletList', command: 'toggleBulletList' },
  { id: 'taskList', label: 'Task list', icon: 'taskList', command: 'toggleTaskList' },
  { id: 'highlight', label: 'Highlight', icon: 'highlight', command: 'toggleHighlight' },
];

function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function measureFittedHeight(
  shape: TLShape,
  isStoryEmbed: (url: string) => boolean,
): number | null {
  const selector = `[data-ic-shape-id="${escapeAttrValue(shape.id)}"]`;

  if ((shape.type as string) === 'spec') {
    const body = document.querySelector<HTMLElement>(`${selector} .ic-card-frame-body--spec`);
    if (body) {
      const style = window.getComputedStyle(body);
      const padBottom = Number.parseFloat(style.paddingBottom) || 24;
      let maxBottom = 0;
      for (const child of Array.from(body.children)) {
        const el = child as HTMLElement;
        maxBottom = Math.max(maxBottom, el.offsetTop + el.offsetHeight);
      }
      const measured = Math.max(maxBottom + padBottom, body.scrollHeight);
      if (measured > 0) {
        return Math.max(160, Math.min(2400, Math.ceil(measured) + 2));
      }
    }
    const specProps = shape.props as { markdown?: string };
    const lines = (specProps.markdown ?? '').split('\n');
    return Math.max(
      260,
      Math.min(1400, 110 + lines.reduce((sum, l) => sum + (l.startsWith('#') ? 38 : 26), 0)),
    );
  }

  if (
    shape.type === 'embed' &&
    typeof shape.props.url === 'string' &&
    isStoryEmbed(shape.props.url)
  ) {
    const iframe = document.querySelector<HTMLIFrameElement>(`${selector} iframe`);
    if (!iframe) return null;
    try {
      const doc = iframe.contentDocument;
      const win = doc?.defaultView;
      if (!doc || !win) return null;
      const root = doc.getElementById('storybook-root') ?? doc.body;
      if (!root) return null;
      const bodyStyle = win.getComputedStyle(doc.body);
      const padBottom = Number.parseFloat(bodyStyle.paddingBottom) || 0;
      const frameH = iframe.clientHeight || shape.props.h;
      const docScrollH = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight);
      let measured = 0;
      if (docScrollH > frameH + 2) {
        measured = docScrollH;
      } else {
        const rootRect = root.getBoundingClientRect();
        measured = Math.max(root.scrollHeight, rootRect.bottom) + padBottom;
        if (measured >= frameH - 2 && root.children.length > 0) {
          let maxChildBottom = 0;
          for (const child of Array.from(root.children)) {
            const rect = child.getBoundingClientRect();
            if (rect.height > 0) {
              maxChildBottom = Math.max(maxChildBottom, rect.bottom);
            }
          }
          if (maxChildBottom > 0) {
            measured = maxChildBottom + padBottom;
          }
        }
      }
      if (measured > 0) {
        return Math.max(120, Math.min(2400, Math.ceil(measured) + 2));
      }
    } catch {
      return null;
    }
  }

  return null;
}
