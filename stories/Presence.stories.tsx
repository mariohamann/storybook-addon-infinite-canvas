import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { PresencePopover, SpotlightStatusBanner } from '../src/shell/PresencePopover.tsx';
import type { CanvasShellModel, ShellCollaborator } from '../src/shell/types.ts';

function PresenceDemo() {
  const [spotlighting, setSpotlighting] = useState(false);
  const [followingId, setFollowingId] = useState<string | null>('peer-1');

  const collaborators: ShellCollaborator[] = [
    {
      id: 'peer-1',
      name: 'Maria Diavoletti',
      color: '#E16919',
      following: followingId === 'peer-1',
      spotlighting: false,
    },
    {
      id: 'peer-2',
      name: 'Alessandro Rossi',
      color: '#099268',
      following: followingId === 'peer-2',
      spotlighting: false,
    },
    {
      id: 'peer-3',
      name: 'Canvas Agent',
      color: '#0B41CD',
      following: followingId === 'peer-3',
      spotlighting: false,
    },
  ];

  const model: CanvasShellModel = {
    mode: 'edit',
    pages: [{ id: 'page:1', name: 'Design System', frameCount: 4, commentCount: 2 }],
    activePageId: 'page:1',
    onSelectPage: () => undefined,
    outline: [],
    showAnnotationsInOutline: false,
    onToggleAnnotationsInOutline: () => undefined,
    onFocusOutlineItem: () => undefined,
    stories: [],
    selectedStory: null,
    zoomPercent: 100,
    onZoomIn: () => undefined,
    onZoomOut: () => undefined,
    onZoom100: () => undefined,
    onZoomFit: () => undefined,
    comments: [],
    activeCommentId: null,
    commentsHidden: false,
    onToggleCommentsHidden: () => undefined,
    onSelectComment: () => undefined,
    status: { state: 'connected', message: 'Connected' },
    currentUser: { id: 'me', name: 'Mario', color: '#7C3AED' },
    collaborators,
    spotlighting,
    onToggleSpotlight: () => {
      setSpotlighting((prev) => !prev);
      setFollowingId(null);
    },
    onFollowCollaborator: (id) => {
      setSpotlighting(false);
      setFollowingId((prev) => (prev === id ? null : id));
    },
    onStopFollowing: () => setFollowingId(null),
  };

  const followingPerson = collaborators.find((c) => c.following) ?? null;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 18,
        width: 340,
      }}
    >
      <div className="sc-pill">
        <PresencePopover model={model} />
      </div>

      <div style={{ position: 'relative', width: '100%', minHeight: 40 }}>
        <style>{`
          .sc-demo-banner-host .sc-spotlight-banner {
            position: relative !important;
            top: 0 !important;
            left: 0 !important;
            transform: none !important;
            margin: 0 auto;
          }
        `}</style>
        <div className="sc-demo-banner-host" style={{ display: 'flex', justifyContent: 'center' }}>
          <SpotlightStatusBanner
            spotlighting={spotlighting}
            followingPerson={followingPerson}
            onToggleSpotlight={model.onToggleSpotlight}
            onStopFollowing={model.onStopFollowing}
            onFollowCollaborator={model.onFollowCollaborator}
          />
        </div>
      </div>
    </div>
  );
}

const meta: Meta = {
  title: 'Components/Presence & Spotlight',
  parameters: { layout: 'centered' },
};

export default meta;

export const Collaborators: StoryObj = {
  render: () => <PresenceDemo />,
};
