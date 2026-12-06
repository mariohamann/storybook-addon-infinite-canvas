import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckIcon, ChevronLeftIcon, CommentIcon, CopyIcon } from '@storybook/icons';
import { markdownToHtml } from '../markdown.ts';
import { ExternalLinkIcon, SpecDocIcon } from '../ui/icons.tsx';
import { ScButton, stopCanvasEvent } from '../ui/primitives.tsx';
import { useViewportPresets } from '../viewport-presets.ts';
import type { ShellCollaborator } from './types.ts';

export type ExpandedTarget =
  | {
      kind: 'story';
      id: string;
      storyId: string;
      title: string;
      iframeSrc: string;
      storyHref: string;
      w: number;
      h: number;
    }
  | {
      kind: 'spec';
      id: string;
      title: string;
      file: string;
      markdown: string;
      docId: string;
    };

export function ExpandedOverlay({
  target,
  pageName,
  mode,
  collaborators,
  openCommentCount,
  onClose,
  onToggleComments,
  onTitleChange,
  specEditorSlot,
}: {
  target: ExpandedTarget;
  pageName: string;
  mode: 'edit' | 'readonly';
  collaborators: ShellCollaborator[];
  openCommentCount: number;
  onClose: () => void;
  onToggleComments: () => void;
  onTitleChange?: (nextTitle: string) => void;
  specEditorSlot?: ReactNode;
}) {
  const viewportPresets = useViewportPresets();
  const [viewportMode, setViewportMode] = useState<string>('full');
  const [copied, setCopied] = useState(false);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (target.kind === 'story') {
      iframeRef.current?.focus();
    } else {
      overlayRef.current?.focus();
    }
  }, [target.id, target.kind]);

  const copyContent = () => {
    const text =
      target.kind === 'spec'
        ? `# ${target.title}\n\n${target.markdown}`
        : new URL(target.storyHref, window.location.href).href;
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };

  const preset = viewportPresets.find((p) => p.id === viewportMode);

  return (
    <div
      ref={overlayRef}
      tabIndex={-1}
      className="sc-expanded-overlay sc-interactive"
      role="dialog"
      aria-modal="true"
      aria-label={target.title}
      onPointerDown={stopCanvasEvent}
      onWheel={stopCanvasEvent}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') event.stopPropagation();
      }}
      onKeyUp={(event) => event.stopPropagation()}
    >
      <header className="sc-expanded-header">
        <div className="sc-expanded-breadcrumb">
          <ScButton onClick={onClose} tooltip="Back to canvas" shortcut="Esc">
            <ChevronLeftIcon size={13} />
            <span>{pageName}</span>
          </ScButton>
          <span className="sc-expanded-slash">/</span>
          <span className="sc-expanded-title">
            {target.kind === 'spec' && <SpecDocIcon size={14} />}
            <span>{target.title}</span>
          </span>
          {target.kind === 'spec' && target.file && (
            <span className="sc-badge" title={`Saved in repo as ${target.file}`}>
              {target.file}
            </span>
          )}
        </div>

        <div className="sc-expanded-actions">
          {target.kind === 'story' && (
            <div className="sc-expanded-viewports" role="group" aria-label="Preview size">
              <ScButton
                size="sm"
                softActive
                active={viewportMode === 'full'}
                onClick={() => setViewportMode('full')}
              >
                Full
              </ScButton>
              {viewportPresets.map((p) => (
                <ScButton
                  key={p.id}
                  size="sm"
                  softActive
                  active={viewportMode === p.id}
                  onClick={() => setViewportMode(p.id)}
                >
                  {p.label}
                </ScButton>
              ))}
            </div>
          )}

          {collaborators.length > 0 && (
            <div style={{ display: 'inline-flex', alignItems: 'center', paddingLeft: 4 }}>
              {collaborators.slice(0, 5).map((person) => (
                <span
                  key={person.id}
                  className="sc-avatar"
                  style={{ background: person.color, marginLeft: -4 }}
                  title={person.name}
                >
                  {(person.name || '?').slice(0, 1).toUpperCase()}
                </span>
              ))}
            </div>
          )}

          <ScButton size="sm" variant="subtle" onClick={copyContent}>
            {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
            <span>{copied ? 'Copied' : target.kind === 'spec' ? 'Copy MD' : 'Copy link'}</span>
          </ScButton>

          {target.kind === 'story' && (
            <a
              className="sc-btn sc-btn--subtle sc-btn--sm"
              href={target.storyHref}
              target="_top"
              rel="noreferrer"
              style={{ textDecoration: 'none' }}
            >
              <ExternalLinkIcon size={13} />
              <span>Storybook</span>
            </a>
          )}

          <ScButton size="sm" variant="subtle" onClick={onToggleComments} tooltip="Comments">
            <CommentIcon size={13} />
            {openCommentCount > 0 && (
              <span className="sc-badge sc-badge--accent">{openCommentCount}</span>
            )}
          </ScButton>
        </div>
      </header>

      <div className="sc-expanded-body">
        {target.kind === 'spec' ? (
          <div className="sc-expanded-spec-page">
            {mode === 'edit' && onTitleChange ? (
              <input
                className="sc-expanded-spec-title-input"
                value={target.title}
                aria-label="Spec title"
                placeholder="Untitled Spec"
                onChange={(event) => onTitleChange(event.target.value)}
              />
            ) : (
              <h1 className="sc-expanded-spec-title-static">{target.title}</h1>
            )}
            {mode === 'edit' && specEditorSlot ? (
              specEditorSlot
            ) : (
              <div
                className="sc-markdown-body sc-markdown-body--expanded"
                dangerouslySetInnerHTML={{ __html: markdownToHtml(target.markdown) }}
              />
            )}
          </div>
        ) : (
          <div className="sc-expanded-story-stage">
            <iframe
              ref={iframeRef}
              title={target.title}
              src={target.iframeSrc}
              className="sc-expanded-story-iframe"
              onLoad={() => {
                iframeRef.current?.focus();
                try {
                  iframeRef.current?.contentWindow?.focus();
                } catch {
                  // Ignore cross-origin focus restrictions.
                }
              }}
              style={
                preset
                  ? {
                      width: preset.width,
                      height: preset.height,
                      maxWidth: '100%',
                      maxHeight: '100%',
                      borderRadius: 10,
                      boxShadow: 'var(--sc-shadow-popover)',
                    }
                  : { width: '100%', height: '100%' }
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
