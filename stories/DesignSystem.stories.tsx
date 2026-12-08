import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';

function WaStage({ children }: { children: React.ReactNode }) {
  return (
    <div className="wa-theme-mellow wa-palette-natural wa-brand-indigo wa-saas-stage">
      {children}
    </div>
  );
}

function ButtonsAndBadgesView() {
  const [clicks, setClicks] = useState(0);
  return (
    <WaStage>
      <div className="wa-stack wa-gap-m" style={{ maxWidth: 480, margin: '0 auto' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 17 }}>Buttons</h3>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--wa-color-text-quiet)' }}>
            Primary brand, outlined neutral, and status actions.
          </p>
        </div>
        <div className="wa-cluster wa-gap-xs" style={{ flexWrap: 'wrap' }}>
          <wa-button variant="brand" onClick={() => setClicks((c) => c + 1)}>
            Primary{clicks > 0 ? ` (${clicks})` : ''}
          </wa-button>
          <wa-button variant="neutral" appearance="outlined">
            Secondary
          </wa-button>
          <wa-button variant="success">Confirm</wa-button>
          <wa-button variant="danger" appearance="outlined">
            Remove
          </wa-button>
        </div>

        <wa-divider style={{ margin: '2px 0' }} />

        <div>
          <h3 style={{ margin: 0, fontSize: 17 }}>Status Badges</h3>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--wa-color-text-quiet)' }}>
            Used for plan highlights, step indicators, and project status.
          </p>
        </div>
        <div className="wa-cluster wa-gap-xs" style={{ flexWrap: 'wrap' }}>
          <wa-badge variant="brand" pill>
            Most Popular
          </wa-badge>
          <wa-badge variant="success" pill>
            On Track
          </wa-badge>
          <wa-badge variant="warning" pill>
            Needs Review
          </wa-badge>
          <wa-badge variant="danger" pill>
            Blocked
          </wa-badge>
          <wa-badge variant="neutral" pill>
            Step 1 of 3
          </wa-badge>
        </div>
      </div>
    </WaStage>
  );
}

function FormsAndControlsView() {
  const [seats, setSeats] = useState(12);
  const [weeklyDigest, setWeeklyDigest] = useState(true);
  const [email, setEmail] = useState('alex@acme.co');

  return (
    <WaStage>
      <div className="wa-stack wa-gap-m" style={{ maxWidth: 440, margin: '0 auto' }}>
        <wa-input
          label="Work email"
          type="email"
          value={email}
          onInput={(e) => setEmail((e.currentTarget as HTMLInputElement).value)}
        />

        <wa-slider
          label={`Team size: ${seats} members`}
          min={3}
          max={40}
          step={1}
          value={seats}
          with-tooltip
          onInput={(e) => {
            const v = Number((e.currentTarget as HTMLInputElement).value);
            if (Number.isFinite(v)) setSeats(v);
          }}
        />

        <wa-switch
          checked={weeklyDigest}
          onChange={(e) => setWeeklyDigest(Boolean((e.currentTarget as HTMLInputElement).checked))}
        >
          Send weekly project summary to Slack
        </wa-switch>
      </div>
    </WaStage>
  );
}

function CalloutsAndCardsView() {
  return (
    <WaStage>
      <div className="wa-stack wa-gap-s" style={{ maxWidth: 460, margin: '0 auto' }}>
        <wa-callout variant="brand">
          <wa-icon slot="icon" name="circle-info" variant="regular" />
          <strong>Good to know:</strong> Clients and guest viewers are always free on every plan.
        </wa-callout>
        <wa-callout variant="success">
          <wa-icon slot="icon" name="circle-check" />
          <strong>Saved:</strong> Promo code WELCOME20 applied — 20% off your first year.
        </wa-callout>
        <wa-callout variant="danger">
          <wa-icon slot="icon" name="circle-exclamation" />
          <strong>Check input:</strong> Enter a valid work email and company name to continue.
        </wa-callout>
        <wa-card>
          <div className="wa-split wa-align-items-center">
            <div>
              <strong>Q4 Website Redesign</strong>
              <div style={{ fontSize: 12, color: 'var(--wa-color-text-quiet)' }}>
                12 members · Updated 5m ago
              </div>
            </div>
            <wa-badge variant="success" pill>
              On Track
            </wa-badge>
          </div>
        </wa-card>
      </div>
    </WaStage>
  );
}

const meta: Meta = {
  title: 'Demo/Design System',
  tags: ['wa-demo'],
  parameters: { layout: 'fullscreen' },
};

export default meta;

export const ButtonsAndBadges: StoryObj = {
  name: 'Buttons & Badges',
  render: () => <ButtonsAndBadgesView />,
};

export const FormsAndControls: StoryObj = {
  name: 'Forms & Controls',
  render: () => <FormsAndControlsView />,
};

export const CalloutsAndCards: StoryObj = {
  name: 'Callouts & Cards',
  render: () => <CalloutsAndCardsView />,
};
