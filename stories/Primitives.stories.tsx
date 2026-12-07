import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  CheckIcon,
  CommentIcon,
  ExpandIcon,
  PlusIcon,
  PopOutIcon,
  StorybookIcon,
  TrashIcon,
} from '@storybook/icons';
import {
  BlockquoteIcon,
  CodeBlockIcon,
  DividerIcon,
  FitToContentIcon,
  InlineCodeIcon,
  SectionIcon,
  StrikethroughIcon,
} from '../src/ui/icons.tsx';
import {
  ScButton,
  ScNumberField,
  ScSlider,
  ScTabs,
  ScTabsContent,
  ScTabsList,
  ScTabsTrigger,
} from '../src/ui/primitives.tsx';

function ButtonsShowcase() {
  const [active, setActive] = useState(true);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, width: 340 }}>
      <div>
        <div className="sc-menu-label" style={{ paddingLeft: 0, marginBottom: 6 }}>
          Variants
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <ScButton variant="primary">
            <PlusIcon size={12} />
            <span>Add story</span>
          </ScButton>
          <ScButton variant="subtle">Subtle</ScButton>
          <ScButton>Ghost</ScButton>
          <ScButton variant="danger">
            <TrashIcon size={12} />
            <span>Delete</span>
          </ScButton>
          <ScButton variant="danger-solid">Confirm delete</ScButton>
        </div>
      </div>

      <div>
        <div className="sc-menu-label" style={{ paddingLeft: 0, marginBottom: 6 }}>
          Toolbar &amp; Toggle States
        </div>
        <div className="sc-pill" style={{ width: 'fit-content' }}>
          <ScButton
            iconOnly
            softActive
            active={active}
            aria-label="Toggle comments"
            tooltip="Comments"
            shortcut="C"
            onClick={() => setActive((prev) => !prev)}
          >
            <CommentIcon size={13} />
          </ScButton>
          <ScButton iconOnly aria-label="Open in isolation" tooltip="Open in isolation mode">
            <PopOutIcon size={13} />
          </ScButton>
          <ScButton iconOnly aria-label="Expand" tooltip="Enter full screen" shortcut="F">
            <ExpandIcon size={13} />
          </ScButton>
          <div className="sc-sep-v" />
          <ScButton size="sm" variant="primary">
            <CheckIcon size={12} />
            <span>Ready</span>
          </ScButton>
        </div>
      </div>
    </div>
  );
}

function ControlsShowcase() {
  const [opacity, setOpacity] = useState(85);
  const [width, setWidth] = useState(390);
  const [height, setHeight] = useState(844);
  const [tab, setTab] = useState('viewport');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, width: 320 }}>
      <ScTabs value={tab} onValueChange={setTab}>
        <ScTabsList>
          <ScTabsTrigger value="viewport">Viewport</ScTabsTrigger>
          <ScTabsTrigger value="appearance">Appearance</ScTabsTrigger>
        </ScTabsList>
        <ScTabsContent value="viewport" style={{ paddingTop: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <ScNumberField
              prefix="W"
              ariaLabel="Width"
              value={width}
              min={240}
              max={1920}
              onCommit={setWidth}
            />
            <ScNumberField
              prefix="H"
              ariaLabel="Height"
              value={height}
              min={120}
              max={1600}
              onCommit={setHeight}
            />
          </div>
          <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--sc-text-muted)' }}>
            Frame size: {width} × {height}px
          </div>
        </ScTabsContent>
        <ScTabsContent value="appearance" style={{ paddingTop: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="sc-num-prefix">Opacity</span>
            <ScSlider
              ariaLabel="Opacity"
              value={opacity}
              min={10}
              max={100}
              step={5}
              onValueChange={setOpacity}
            />
            <span className="sc-row-meta">{opacity}%</span>
          </div>
        </ScTabsContent>
      </ScTabs>
    </div>
  );
}

function IconsShowcase() {
  const items = [
    { name: 'Section', el: <SectionIcon size={18} /> },
    { name: 'Fit to content', el: <FitToContentIcon size={18} /> },
    {
      name: 'Storybook',
      el: (
        <span className="sc-storybook-outline-icon">
          <StorybookIcon size={16} />
        </span>
      ),
    },
    { name: 'Strike', el: <StrikethroughIcon size={16} /> },
    { name: 'Inline code', el: <InlineCodeIcon size={16} /> },
    { name: 'Blockquote', el: <BlockquoteIcon size={16} /> },
    { name: 'Code block', el: <CodeBlockIcon size={16} /> },
    { name: 'Divider', el: <DividerIcon size={16} /> },
  ];

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
        gap: 10,
        width: 340,
      }}
    >
      {items.map((item) => (
        <div
          key={item.name}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
            padding: '12px 6px',
            borderRadius: 8,
            border: '1px solid var(--sc-border)',
            background: 'var(--sc-bg)',
          }}
        >
          {item.el}
          <span style={{ fontSize: 10.5, color: 'var(--sc-text-muted)', textAlign: 'center' }}>
            {item.name}
          </span>
        </div>
      ))}
    </div>
  );
}

const meta: Meta = {
  title: 'Components/Primitives',
  parameters: { layout: 'centered' },
};

export default meta;

export const Buttons: StoryObj = {
  render: () => <ButtonsShowcase />,
};

export const Controls: StoryObj = {
  render: () => <ControlsShowcase />,
};

export const Icons: StoryObj = {
  render: () => <IconsShowcase />,
};
