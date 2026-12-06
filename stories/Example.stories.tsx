import type { Meta, StoryObj } from '@storybook/react-vite';

function DemoCard({ title, summary }: { title: string; summary: string }) {
  return (
    <section
      style={{
        fontFamily: 'system-ui, sans-serif',
        padding: 24,
        border: '1px solid #d4d4d8',
        borderRadius: 12,
        maxWidth: 420,
        background: '#ffffff',
      }}
    >
      <h2 style={{ margin: '0 0 8px', fontSize: 18 }}>{title}</h2>
      <p style={{ margin: 0, color: '#52525b', lineHeight: 1.5 }}>{summary}</p>
    </section>
  );
}

const meta = {
  title: 'Components/DemoCard',
  component: DemoCard,
} satisfies Meta<typeof DemoCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    title: 'Stories Canvas',
    summary: 'Arrange interactive Storybook stories on a collaborative tldraw canvas.',
  },
};
