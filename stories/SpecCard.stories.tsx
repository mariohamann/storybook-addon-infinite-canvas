import type { Meta, StoryObj } from '@storybook/react-vite';
import { SpecCardView } from '../src/editor/SpecShapeUtil.tsx';

const SAMPLE_SPEC = [
  '## Goal',
  '',
  'Review live Storybook components side-by-side with product specs and threaded feedback.',
  '',
  '## Acceptance Criteria',
  '',
  '- [x] Renders Markdown headings, checklists, and code blocks',
  '- [x] Double-click header to expand into collaborative TipTap/Yjs editor',
  '- [ ] Deep-link directly to specific sections and review comments',
  '',
  '> "Specs live right next to real stories and sync back to Markdown files in Git."',
].join('\n');

const meta: Meta<typeof SpecCardView> = {
  title: 'Components/Spec Card',
  component: SpecCardView,
  parameters: { layout: 'centered' },
};

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div style={{ width: 420, height: 390, paddingTop: 32 }}>
      <SpecCardView
        title="Checkout Review Spec"
        markdown={SAMPLE_SPEC}
        w={420}
        zoom={1}
        selected={false}
      />
    </div>
  ),
};

export const Selected: Story = {
  render: () => (
    <div style={{ width: 420, height: 390, paddingTop: 32 }}>
      <SpecCardView
        title="Checkout Review Spec"
        markdown={SAMPLE_SPEC}
        w={420}
        zoom={1}
        selected={true}
      />
    </div>
  ),
};
