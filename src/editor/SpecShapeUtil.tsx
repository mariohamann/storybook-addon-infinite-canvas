import { createContext, useContext } from 'react';
import { DocumentIcon, ExpandIcon } from '@storybook/icons';
import { BaseBoxShapeUtil, Group2d, HTMLContainer, Rectangle2d, useEditor, useValue } from 'tldraw';
import { t } from 'ttag';
import { markdownToHtml } from '../markdown.ts';
import { specShapeMigrations, specShapeProps, type TLSpecShape } from '../spec-shape.ts';

const CARD_HEADER_SCREEN_HEIGHT = 28;

export const DEFAULT_SPEC_MARKDOWN =
  '## Problem\n\nDescribe the user problem or review goal.\n\n## Acceptance Criteria\n\n- [ ] Key interaction verified\n- [ ] Responsive states checked';

export const ExpandSpecContext = createContext<(shapeId: TLSpecShape['id']) => void>(() => {});

export function SpecCardView({
  shapeId,
  title,
  markdown,
  w,
  zoom,
  selected = false,
  editing = false,
  interactive = true,
  onSelect,
  onExpand,
}: {
  shapeId?: string;
  title: string;
  markdown: string;
  w: number;
  zoom?: number;
  selected?: boolean;
  editing?: boolean;
  interactive?: boolean;
  onSelect?: () => void;
  onExpand?: () => void;
}) {
  const html = markdownToHtml(markdown || '');
  const displayTitle = title || t`Untitled Spec`;
  const headerStyle =
    zoom !== undefined
      ? {
          width: `${zoom * w}px`,
          transform: `scale(${1 / zoom})`,
        }
      : {
          width: `calc(var(--tl-zoom) * ${w}px)`,
          transform: 'scale(var(--tl-scale))',
        };

  return (
    <div className="ic-card-wrap" data-ic-shape-id={shapeId}>
      <div
        className="ic-card-frame-header"
        data-selected={selected ? 'true' : undefined}
        style={headerStyle}
      >
        <div className="ic-card-frame-title" title={displayTitle}>
          <DocumentIcon size={13} className="ic-card-frame-icon" />
          <span>{displayTitle}</span>
        </div>
        <div
          className="ic-card-frame-actions"
          style={{ pointerEvents: interactive ? 'auto' : 'none' }}
        >
          <button
            type="button"
            className="ic-card-action-btn"
            title={t`Expand & edit spec`}
            aria-label={t`Expand ${displayTitle}`}
            onPointerDown={interactive ? (event) => event.stopPropagation() : undefined}
            onClick={
              interactive
                ? (event) => {
                    event.stopPropagation();
                    onSelect?.();
                    onExpand?.();
                  }
                : undefined
            }
          >
            <ExpandIcon size={12} />
          </button>
        </div>
      </div>

      <div className="ic-card-frame" data-selected={selected ? 'true' : undefined}>
        <div
          className="ic-card-frame-body ic-card-frame-body--spec"
          data-editing={editing ? 'true' : undefined}
          style={
            editing ? { pointerEvents: 'auto', userSelect: 'text', overflow: 'auto' } : undefined
          }
          onPointerDown={
            editing
              ? (event) => {
                  if (event.button !== 2) event.stopPropagation();
                }
              : undefined
          }
          onWheel={editing ? (event) => event.stopPropagation() : undefined}
        >
          <h2 className="ic-spec-card-h1">{displayTitle}</h2>
          {html ? (
            <div className="ic-markdown-body" dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            <p className="ic-spec-card-placeholder">{t`Double-click to edit spec…`}</p>
          )}
        </div>
      </div>
    </div>
  );
}

function SpecCardComponent({ shape }: { shape: TLSpecShape }) {
  const editor = useEditor();
  const onExpand = useContext(ExpandSpecContext);
  const isSelected = useValue(
    'spec selected',
    () => editor.getSelectedShapeIds().includes(shape.id),
    [editor, shape.id],
  );
  const isEditing = useValue('spec editing', () => editor.getEditingShapeId() === shape.id, [
    editor,
    shape.id,
  ]);

  return (
    <HTMLContainer
      style={{
        width: shape.props.w,
        height: shape.props.h,
        pointerEvents: 'none',
        overflow: 'visible',
      }}
    >
      <SpecCardView
        shapeId={shape.id}
        title={shape.props.title}
        markdown={shape.props.markdown}
        w={shape.props.w}
        selected={isSelected}
        editing={isEditing}
        onSelect={() => editor.select(shape.id)}
        onExpand={() => onExpand(shape.id)}
      />
    </HTMLContainer>
  );
}

export class SpecShapeUtil extends BaseBoxShapeUtil<TLSpecShape> {
  static override type = 'spec' as const;
  static override props = specShapeProps;
  static override migrations = specShapeMigrations;

  override canEdit() {
    return false;
  }

  override getGeometry(shape: TLSpecShape) {
    const zoom = Math.max(0.1, this.editor.getEfficientZoomLevel());
    const headerH = CARD_HEADER_SCREEN_HEIGHT / zoom;
    return new Group2d({
      children: [
        new Rectangle2d({
          width: shape.props.w,
          height: shape.props.h,
          isFilled: true,
        }),
        new Rectangle2d({
          x: 0,
          y: -headerH,
          width: shape.props.w,
          height: headerH,
          isFilled: true,
          isLabel: true,
        }),
      ],
    });
  }

  getDefaultProps(): TLSpecShape['props'] {
    return {
      w: 560,
      h: 640,
      title: 'Untitled Spec',
      markdown: DEFAULT_SPEC_MARKDOWN,
      docId: 'spec-default',
      file: 'untitled-spec.md',
    };
  }

  override component(shape: TLSpecShape) {
    return <SpecCardComponent shape={shape} />;
  }

  override getIndicatorPath(shape: TLSpecShape) {
    const path = new Path2D();
    path.roundRect(0, 0, shape.props.w, shape.props.h, 10);
    return path;
  }

  override indicator(shape: TLSpecShape) {
    return <rect width={shape.props.w} height={shape.props.h} rx={10} ry={10} />;
  }
}
