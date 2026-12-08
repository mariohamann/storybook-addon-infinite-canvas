import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { StoryPickerDialog } from '../src/shell/StoryPickerDialog.tsx';
import type { ShellStoryCatalogEntry } from '../src/shell/types.ts';
import { IcButton } from '../src/ui/primitives.tsx';

const SAMPLE_STORIES: ShellStoryCatalogEntry[] = [
  { id: 'components-primitives--buttons', title: 'Components/Primitives', name: 'Buttons' },
  { id: 'components-primitives--controls', title: 'Components/Primitives', name: 'Controls' },
  { id: 'components-primitives--icons', title: 'Components/Primitives', name: 'Icons' },
  { id: 'components-comments--comment-card', title: 'Components/Comments', name: 'Comment Card' },
  {
    id: 'components-comments--comments-drawer',
    title: 'Components/Comments',
    name: 'Comments Drawer',
  },
  {
    id: 'components-presence-spotlight--collaborators',
    title: 'Components/Presence & Spotlight',
    name: 'Collaborators',
  },
  { id: 'components-spec-card--default', title: 'Components/Spec Card', name: 'Default' },
];

function StoryPickerDemo() {
  const [open, setOpen] = useState(false);
  const [lastPicked, setLastPicked] = useState<string | null>(null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
      <IcButton variant="primary" onClick={() => setOpen(true)}>
        Open Story Picker
      </IcButton>
      <span style={{ fontSize: 12, color: 'var(--ic-text-muted)' }}>
        {lastPicked ? `Selected: ${lastPicked}` : 'Browse Storybook tree & responsive viewports'}
      </span>
      <StoryPickerDialog
        stories={SAMPLE_STORIES}
        picker={
          open
            ? {
                mode: 'insert',
                onSelectStory: (id) => setLastPicked(id),
                onInsertStoryViewports: (id, viewports) =>
                  setLastPicked(`${id} (${viewports.length} viewports)`),
                onClose: () => setOpen(false),
              }
            : null
        }
      />
    </div>
  );
}

const meta: Meta = {
  title: 'Components/Story Picker',
  parameters: { layout: 'centered' },
};

export default meta;

export const Interactive: StoryObj = {
  render: () => <StoryPickerDemo />,
};
