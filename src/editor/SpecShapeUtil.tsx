import { createContext, useContext } from 'react';
import { BaseBoxShapeUtil, HTMLContainer, useEditor, useValue } from 'tldraw';
import { markdownToHtml } from '../markdown.ts';
import { specShapeMigrations, specShapeProps, type TLSpecShape } from '../spec-shape.ts';
import { ExpandIcon, SpecDocIcon } from '../ui/icons.tsx';

export const ExpandSpecContext = createContext<(shapeId: TLSpecShape['id']) => void>(() => {});

function SpecCardComponent({ shape }: { shape: TLSpecShape }) {
  const editor = useEditor();
  const onExpand = useContext(ExpandSpecContext);
  const isSelected = useValue(
    'spec selected',
    () => editor.getSelectedShapeIds().includes(shape.id),
    [editor, shape.id],
  );
  const html = markdownToHtml(shape.props.markdown || '');

  return (
    <HTMLContainer
      style={{
        width: shape.props.w,
        height: shape.props.h,
        pointerEvents: 'all',
        overflow: 'visible',
      }}
    >
      <div className="sc-card-wrap">
        <div
          className="sc-card-frame-header"
          data-selected={isSelected ? 'true' : undefined}
          style={{
            width: `calc(var(--tl-zoom) * ${shape.props.w}px)`,
            transform: 'scale(var(--tl-scale))',
          }}
          onPointerDown={(event) => {
            event.stopPropagation();
            editor.select(shape.id);
          }}
          onDoubleClick={(event) => {
            event.stopPropagation();
            onExpand(shape.id);
          }}
        >
          <button
            type="button"
            className="sc-card-frame-title"
            title={shape.props.title || 'Untitled Spec'}
            onClick={(event) => {
              event.stopPropagation();
              editor.select(shape.id);
            }}
          >
            <SpecDocIcon size={13} className="sc-card-frame-icon" />
            <span>{shape.props.title || 'Untitled Spec'}</span>
          </button>
          <div className="sc-card-frame-actions">
            <button
              type="button"
              className="sc-card-action-btn"
              title="Expand spec"
              aria-label={`Expand ${shape.props.title || 'spec'}`}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                editor.select(shape.id);
                onExpand(shape.id);
              }}
            >
              <ExpandIcon size={12} />
            </button>
          </div>
        </div>

        <div
          className="sc-card-frame"
          data-selected={isSelected ? 'true' : undefined}
          onDoubleClick={(event) => {
            event.stopPropagation();
            onExpand(shape.id);
          }}
        >
          <div className="sc-card-frame-body sc-card-frame-body--spec">
            <h2 className="sc-spec-card-h1">{shape.props.title || 'Untitled Spec'}</h2>
            {html ? (
              <div className="sc-markdown-body" dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <p className="sc-spec-card-placeholder">
                Double-click or click Expand to write specs…
              </p>
            )}
          </div>
        </div>
      </div>
    </HTMLContainer>
  );
}

export class SpecShapeUtil extends BaseBoxShapeUtil<TLSpecShape> {
  static override type = 'spec' as const;
  static override props = specShapeProps;
  static override migrations = specShapeMigrations;

  getDefaultProps(): TLSpecShape['props'] {
    return {
      w: 560,
      h: 640,
      title: 'Untitled Spec',
      markdown:
        '## Problem\n\nDescribe the user problem or review goal.\n\n## Acceptance Criteria\n\n- [ ] Key interaction verified\n- [ ] Responsive states checked',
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
