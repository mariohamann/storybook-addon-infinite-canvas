import { useEffect, useMemo, useState } from 'react';
import { CheckIcon, ChevronDownIcon, EditIcon, SearchIcon } from '@storybook/icons';
import { t } from 'ttag';
import {
  IcButton,
  IcPopover,
  IcPopoverContent,
  IcPopoverTrigger,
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

  const followingName = followingPerson?.name ?? '';

  return (
    <div
      className="ic-spotlight-banner ic-interactive"
      role="status"
      onPointerDown={stopCanvasEvent}
    >
      <span>
        {spotlighting ? t`Spotlighting everyone to your view` : t`Following ${followingName}`}
      </span>
      <IcButton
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
        {t`Stop`}
      </IcButton>
    </div>
  );
}

export function PresencePopover({ model }: { model: CanvasShellModel }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const collaborators = model.collaborators ?? [];

  const startEditingName = () => {
    setNameDraft(model.currentUser?.name ?? '');
    setEditingName(true);
  };

  const commitName = () => {
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== model.currentUser?.name) {
      model.onChangeUserName?.(trimmed);
    }
    setEditingName(false);
  };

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
      if (target?.closest('.ic-presence-trigger') || target?.closest('.ic-presence-popover')) {
        return;
      }
      setOpen(false);
      setQuery('');
      setEditingName(false);
    };
    window.addEventListener('pointerdown', onPointerDownCapture, true);
    return () => window.removeEventListener('pointerdown', onPointerDownCapture, true);
  }, [open]);

  return (
    <IcPopover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery('');
          setEditingName(false);
        }
      }}
    >
      <IcPopoverTrigger asChild>
        <button
          type="button"
          className="ic-presence-trigger"
          data-active={open || model.spotlighting ? 'true' : undefined}
          aria-label={t`Presence and spotlight`}
          title={t`People on this board`}
        >
          <span className="ic-presence-avatars">
            {collaborators.slice(0, 3).map((person) => (
              <span
                key={person.id}
                className="ic-avatar"
                data-following={person.following ? 'true' : undefined}
                data-spotlighting={person.spotlighting ? 'true' : undefined}
                style={{ background: person.color }}
              >
                {(person.name || '?').slice(0, 1).toUpperCase()}
              </span>
            ))}
            {model.currentUser && (
              <span
                className="ic-avatar"
                data-spotlighting={model.spotlighting ? 'true' : undefined}
                style={{ background: model.currentUser.color }}
              >
                {(model.currentUser.name || 'Y').slice(0, 1).toUpperCase()}
              </span>
            )}
          </span>
          <ChevronDownIcon size={10} />
        </button>
      </IcPopoverTrigger>
      <IcPopoverContent
        align="end"
        className="ic-presence-popover"
        onEscapeKeyDown={(event) => {
          if (editingName) {
            event.preventDefault();
            setEditingName(false);
          }
        }}
      >
        {model.currentUser && (
          <div className="ic-presence-me">
            <span className="ic-avatar" style={{ background: model.currentUser.color }}>
              {(model.currentUser.name || 'Y').slice(0, 1).toUpperCase()}
            </span>
            {editingName ? (
              <>
                <input
                  type="text"
                  className="ic-input ic-presence-me-input"
                  value={nameDraft}
                  autoFocus
                  maxLength={64}
                  placeholder={t`Your name`}
                  aria-label={t`Your name`}
                  onChange={(event) => setNameDraft(event.target.value)}
                  onBlur={commitName}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      commitName();
                    } else if (event.key === 'Escape') {
                      event.preventDefault();
                      event.stopPropagation();
                      setEditingName(false);
                    }
                  }}
                />
                <IcButton
                  iconOnly
                  size="sm"
                  aria-label={t`Save name`}
                  tooltip={t`Save name`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={commitName}
                >
                  <CheckIcon size={12} />
                </IcButton>
              </>
            ) : (
              <>
                <span
                  className="ic-presence-me-name"
                  onDoubleClick={
                    model.mode === 'edit' && model.onChangeUserName ? startEditingName : undefined
                  }
                >
                  {(() => {
                    const me = model.currentUser.name || t`You`;
                    return t`${me} (You)`;
                  })()}
                </span>
                {model.mode === 'edit' && model.onChangeUserName && (
                  <IcButton
                    iconOnly
                    size="sm"
                    aria-label={t`Edit your name`}
                    tooltip={t`Edit your name`}
                    onClick={startEditingName}
                  >
                    <EditIcon size={12} />
                  </IcButton>
                )}
              </>
            )}
          </div>
        )}

        {model.mode === 'edit' && model.onToggleSpotlight && (
          <IcButton
            variant="primary"
            className="ic-presence-spotlight-btn"
            onClick={() => {
              model.onToggleSpotlight?.();
              setOpen(false);
            }}
          >
            {model.spotlighting ? t`Stop spotlighting` : t`Spotlight me`}
          </IcButton>
        )}

        <div className="ic-sep-h" style={{ margin: '2px 0' }} />

        <div className="ic-input-wrap">
          <span className="ic-input-icon" aria-hidden="true">
            <SearchIcon size={13} />
          </span>
          <input
            type="search"
            className="ic-input ic-input--search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t`Find someone…`}
            aria-label={t`Find someone`}
          />
        </div>

        {filteredCollaborators.length === 0 ? (
          <div className="ic-empty" style={{ padding: '10px 6px' }}>
            {query.trim() ? t`No matching people.` : t`Only you on this board right now.`}
          </div>
        ) : (
          <div className="ic-presence-list">
            {filteredCollaborators.map((person) => (
              <button
                key={person.id}
                type="button"
                className="ic-presence-row"
                data-following={person.following ? 'true' : undefined}
                onClick={() => {
                  model.onFollowCollaborator?.(person.id);
                  setOpen(false);
                }}
              >
                <span className="ic-avatar" style={{ background: person.color }}>
                  {(person.name || '?').slice(0, 1).toUpperCase()}
                </span>
                <span className="ic-row-label">{person.name}</span>
                {person.spotlighting ? (
                  <span className="ic-badge ic-badge--accent">{t`Spotlighting`}</span>
                ) : person.following ? (
                  <span className="ic-badge ic-badge--accent">{t`Following`}</span>
                ) : null}
              </button>
            ))}
          </div>
        )}
      </IcPopoverContent>
    </IcPopover>
  );
}
