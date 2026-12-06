import { useEffect, useMemo, useState } from 'react';
import { ChevronDownIcon, SearchIcon } from '@storybook/icons';
import {
  ScButton,
  ScPopover,
  ScPopoverContent,
  ScPopoverTrigger,
  stopCanvasEvent,
} from '../ui/primitives.tsx';
import type { CanvasShellModel, ShellCollaborator } from './types.ts';

export function SpotlightStatusBanner({
  spotlighting,
  followingPerson,
  onToggleSpotlight,
  onStopFollowing,
  onFollowCollaborator,
}: {
  spotlighting?: boolean;
  followingPerson: ShellCollaborator | null;
  onToggleSpotlight?: () => void;
  onStopFollowing?: () => void;
  onFollowCollaborator?: (id: string) => void;
}) {
  if (!spotlighting && !followingPerson) return null;

  return (
    <div
      className="sc-spotlight-banner sc-interactive"
      role="status"
      onPointerDown={stopCanvasEvent}
    >
      <span>
        {spotlighting ? 'Spotlighting everyone to your view' : `Following ${followingPerson?.name}`}
      </span>
      <ScButton
        size="sm"
        variant="primary"
        onClick={() => {
          if (spotlighting) {
            onToggleSpotlight?.();
          } else if (onStopFollowing) {
            onStopFollowing();
          } else if (followingPerson) {
            onFollowCollaborator?.(followingPerson.id);
          }
        }}
      >
        Stop
      </ScButton>
    </div>
  );
}

export function PresencePopover({ model }: { model: CanvasShellModel }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const collaborators = model.collaborators ?? [];

  const filteredCollaborators = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return collaborators;
    return collaborators.filter((person) => person.name.toLowerCase().includes(q));
  }, [collaborators, query]);

  // Close reliably even when clicking on tldraw's canvas (which stops pointerdown bubbling).
  useEffect(() => {
    if (!open) return;
    const onPointerDownCapture = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('.sc-presence-trigger') || target?.closest('.sc-presence-popover')) {
        return;
      }
      setOpen(false);
      setQuery('');
    };
    window.addEventListener('pointerdown', onPointerDownCapture, true);
    return () => window.removeEventListener('pointerdown', onPointerDownCapture, true);
  }, [open]);

  return (
    <ScPopover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery('');
      }}
    >
      <ScPopoverTrigger asChild>
        <button
          type="button"
          className="sc-presence-trigger"
          data-active={open || model.spotlighting ? 'true' : undefined}
          aria-label="Presence and spotlight"
          title="People on this board"
        >
          <span className="sc-presence-avatars">
            {collaborators.slice(0, 3).map((person) => (
              <span
                key={person.id}
                className="sc-avatar"
                data-following={person.following ? 'true' : undefined}
                data-spotlighting={person.spotlighting ? 'true' : undefined}
                style={{ background: person.color }}
              >
                {(person.name || '?').slice(0, 1).toUpperCase()}
              </span>
            ))}
            {model.currentUser && (
              <span
                className="sc-avatar"
                data-spotlighting={model.spotlighting ? 'true' : undefined}
                style={{ background: model.currentUser.color }}
              >
                {(model.currentUser.name || 'Y').slice(0, 1).toUpperCase()}
              </span>
            )}
          </span>
          <ChevronDownIcon size={10} />
        </button>
      </ScPopoverTrigger>
      <ScPopoverContent align="end" className="sc-presence-popover">
        {model.currentUser && (
          <div className="sc-presence-me">
            <span className="sc-avatar" style={{ background: model.currentUser.color }}>
              {(model.currentUser.name || 'Y').slice(0, 1).toUpperCase()}
            </span>
            <span className="sc-presence-me-name">{model.currentUser.name || 'You'} (You)</span>
          </div>
        )}

        {model.mode === 'edit' && model.onToggleSpotlight && (
          <ScButton
            variant="primary"
            className="sc-presence-spotlight-btn"
            onClick={() => {
              model.onToggleSpotlight?.();
              setOpen(false);
            }}
          >
            {model.spotlighting ? 'Stop spotlighting' : 'Spotlight me'}
          </ScButton>
        )}

        <div className="sc-sep-h" style={{ margin: '2px 0' }} />

        <div className="sc-input-wrap">
          <span className="sc-input-icon" aria-hidden="true">
            <SearchIcon size={13} />
          </span>
          <input
            type="search"
            className="sc-input sc-input--search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find someone…"
            aria-label="Find someone"
          />
        </div>

        {filteredCollaborators.length === 0 ? (
          <div className="sc-empty" style={{ padding: '10px 6px' }}>
            {query.trim() ? 'No matching people.' : 'Only you on this board right now.'}
          </div>
        ) : (
          <div className="sc-presence-list">
            {filteredCollaborators.map((person) => (
              <button
                key={person.id}
                type="button"
                className="sc-presence-row"
                data-following={person.following ? 'true' : undefined}
                onClick={() => {
                  model.onFollowCollaborator?.(person.id);
                  setOpen(false);
                }}
              >
                <span className="sc-avatar" style={{ background: person.color }}>
                  {(person.name || '?').slice(0, 1).toUpperCase()}
                </span>
                <span className="sc-row-label">{person.name}</span>
                {person.spotlighting ? (
                  <span className="sc-badge sc-badge--accent">Spotlighting</span>
                ) : person.following ? (
                  <span className="sc-badge sc-badge--accent">Following</span>
                ) : null}
              </button>
            ))}
          </div>
        )}
      </ScPopoverContent>
    </ScPopover>
  );
}
