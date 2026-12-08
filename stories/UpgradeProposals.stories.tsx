import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';

function WaStage({ children }: { children: React.ReactNode }) {
  return (
    <div className="wa-theme-mellow wa-palette-natural wa-brand-indigo wa-saas-stage">
      {children}
    </div>
  );
}

function VariantATieredCardsView() {
  const [annual, setAnnual] = useState(true);
  const [selected, setSelected] = useState<'starter' | 'pro' | 'enterprise'>('pro');

  const tiers = [
    {
      id: 'starter' as const,
      name: 'Starter',
      price: annual ? 12 : 15,
      desc: 'For small teams organizing their first shared projects.',
      features: ['Up to 10 projects', 'Shared team calendar', '10 GB cloud storage'],
    },
    {
      id: 'pro' as const,
      name: 'Pro',
      badge: 'Most Popular',
      price: annual ? 24 : 29,
      desc: 'Unlimited projects, automations, and free external guests.',
      features: ['Unlimited projects & docs', 'Free guest viewers', 'Slack & Google Drive sync'],
    },
    {
      id: 'enterprise' as const,
      name: 'Business',
      price: annual ? 45 : 55,
      desc: 'Advanced permissions, SSO, and priority support for larger orgs.',
      features: ['Single Sign-On (SSO)', 'Custom roles & audit log', 'Dedicated onboarding'],
    },
  ];

  return (
    <WaStage>
      <div className="wa-stack wa-gap-m" style={{ maxWidth: 820, margin: '0 auto' }}>
        <div className="wa-split wa-align-items-center" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 22 }}>Upgrade Northstar</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--wa-color-text-quiet)', fontSize: 13 }}>
              Switch or cancel anytime — annual billing saves 20%.
            </p>
          </div>
          <div className="wa-cluster wa-gap-xs wa-align-items-center">
            <wa-button-group label="Billing cycle">
              <wa-button
                size="small"
                variant={annual ? 'neutral' : 'brand'}
                appearance={annual ? 'outlined' : 'accent'}
                onClick={() => setAnnual(false)}
              >
                Monthly
              </wa-button>
              <wa-button
                size="small"
                variant={annual ? 'brand' : 'neutral'}
                appearance={annual ? 'accent' : 'outlined'}
                onClick={() => setAnnual(true)}
              >
                Annual
              </wa-button>
            </wa-button-group>
            <wa-badge variant="success" pill>
              Save 20%
            </wa-badge>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 14,
          }}
        >
          {tiers.map((tier) => {
            const isSelected = selected === tier.id;
            return (
              <wa-card
                key={tier.id}
                style={{
                  border: isSelected
                    ? '2px solid var(--wa-color-brand-fill-loud)'
                    : '1px solid var(--wa-color-surface-border)',
                }}
              >
                <div className="wa-stack wa-gap-s">
                  <div className="wa-split wa-align-items-center">
                    <strong style={{ fontSize: 16 }}>{tier.name}</strong>
                    {tier.badge ? (
                      <wa-badge variant="brand" pill>
                        {tier.badge}
                      </wa-badge>
                    ) : null}
                  </div>
                  <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.1 }}>
                    ${tier.price}
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 400,
                        color: 'var(--wa-color-text-quiet)',
                      }}
                    >
                      {' '}
                      / member / mo
                    </span>
                  </div>
                  <p
                    style={{
                      margin: 0,
                      fontSize: 12.5,
                      color: 'var(--wa-color-text-quiet)',
                      minHeight: 36,
                    }}
                  >
                    {tier.desc}
                  </p>
                  <wa-divider style={{ margin: '2px 0' }} />
                  <ul
                    style={{
                      margin: 0,
                      paddingLeft: 18,
                      fontSize: 12.5,
                      display: 'grid',
                      gap: 5,
                    }}
                  >
                    {tier.features.map((feat) => (
                      <li key={feat}>{feat}</li>
                    ))}
                  </ul>
                  <wa-button
                    variant={isSelected ? 'brand' : 'neutral'}
                    appearance={isSelected ? 'accent' : 'outlined'}
                    style={{ width: '100%', marginTop: 6 }}
                    onClick={() => setSelected(tier.id)}
                  >
                    {isSelected ? `Selected: ${tier.name}` : `Choose ${tier.name}`}
                  </wa-button>
                </div>
              </wa-card>
            );
          })}
        </div>
      </div>
    </WaStage>
  );
}

function VariantBUsageSliderView() {
  const [members, setMembers] = useState(12);
  const perMember = members >= 25 ? 18 : members >= 10 ? 21 : 24;
  const total = members * perMember;

  return (
    <WaStage>
      <div style={{ maxWidth: 520, margin: '0 auto' }}>
        <wa-card>
          <div className="wa-stack wa-gap-m">
            <div className="wa-split wa-align-items-center">
              <div>
                <wa-badge variant="brand" pill>
                  Flexible Team Plan
                </wa-badge>
                <h2 style={{ margin: '6px 0 0', fontSize: 21 }}>Pay only for active members</h2>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 30, fontWeight: 700, lineHeight: 1 }}>${total}</div>
                <div style={{ fontSize: 12, color: 'var(--wa-color-text-quiet)' }}>
                  per month (${perMember} / member)
                </div>
              </div>
            </div>

            <wa-slider
              label={`Team size: ${members} members`}
              hint={
                members >= 25
                  ? 'Company discount (-25%)'
                  : members >= 10
                    ? 'Team discount (-12%)'
                    : 'Add 10+ members for 12% off'
              }
              min={3}
              max={40}
              step={1}
              value={members}
              with-tooltip
              onInput={(e) => {
                const v = Number((e.currentTarget as HTMLInputElement).value);
                if (Number.isFinite(v)) setMembers(v);
              }}
            >
              <span slot="reference">3</span>
              <span slot="reference">10 (-12%)</span>
              <span slot="reference">25+ (-25%)</span>
            </wa-slider>

            <wa-callout variant="brand">
              <wa-icon slot="icon" name="circle-info" variant="regular" />
              Clients and guest viewers are always free — you only pay for active team members.
            </wa-callout>

            <wa-button variant="brand" style={{ width: '100%' }}>
              Start 14-day Pro trial ({members} members)
            </wa-button>
          </div>
        </wa-card>
      </div>
    </WaStage>
  );
}

function VariantCSplitSummaryView() {
  const [includeAi, setIncludeAi] = useState(true);
  const price = includeAi ? 32 : 24;

  return (
    <WaStage>
      <div
        style={{
          maxWidth: 660,
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: '1.25fr 1fr',
          gap: 16,
          alignItems: 'stretch',
        }}
      >
        <wa-card>
          <div className="wa-stack wa-gap-s">
            <wa-badge variant="success" pill>
              Best for Growing Teams
            </wa-badge>
            <h2 style={{ margin: 0, fontSize: 21 }}>Upgrade Northstar to Pro</h2>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--wa-color-text-quiet)' }}>
              One clear plan. Keep projects, timelines, and team notes organized in one place.
            </p>
            <wa-divider style={{ margin: '4px 0' }} />
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, display: 'grid', gap: 6 }}>
              <li>Unlimited projects, docs, and shared calendars</li>
              <li>Unlimited free guest & client viewers</li>
              <li>Two-way Slack, Notion & Google Drive sync</li>
            </ul>
            <div style={{ marginTop: 6 }}>
              <wa-checkbox
                checked={includeAi}
                onChange={(e) =>
                  setIncludeAi(Boolean((e.currentTarget as HTMLInputElement).checked))
                }
              >
                <strong>Add AI Summary Assistant</strong> (+$8/member)
              </wa-checkbox>
            </div>
          </div>
        </wa-card>

        <wa-card>
          <div
            className="wa-stack wa-gap-s"
            style={{ height: '100%', justifyContent: 'space-between' }}
          >
            <div className="wa-stack wa-gap-xs">
              <span style={{ fontSize: 12, color: 'var(--wa-color-text-quiet)' }}>
                Order summary
              </span>
              <div style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1 }}>
                ${price}
                <span style={{ fontSize: 13, fontWeight: 400 }}> / member</span>
              </div>
              <wa-divider style={{ margin: '6px 0' }} />
              <div className="wa-split" style={{ fontSize: 13 }}>
                <span>Northstar Pro</span>
                <span>$24</span>
              </div>
              <div className="wa-split" style={{ fontSize: 13 }}>
                <span>AI Summary Assistant</span>
                <span>{includeAi ? '$8' : '$0'}</span>
              </div>
              <div className="wa-split" style={{ fontSize: 13, fontWeight: 700, marginTop: 4 }}>
                <span>Due today (14-day trial)</span>
                <span>$0</span>
              </div>
            </div>
            <wa-button variant="brand" style={{ width: '100%' }}>
              Continue to billing →
            </wa-button>
          </div>
        </wa-card>
      </div>
    </WaStage>
  );
}

const meta: Meta = {
  title: 'Demo/Upgrade Proposals',
  tags: ['wa-demo'],
  parameters: { layout: 'fullscreen' },
};

export default meta;

export const VariantATieredCards: StoryObj = {
  name: 'Variant A — Tiered Cards',
  render: () => <VariantATieredCardsView />,
};

export const VariantBUsageSlider: StoryObj = {
  name: 'Variant B — Usage Slider',
  render: () => <VariantBUsageSliderView />,
};

export const VariantCSplitSummary: StoryObj = {
  name: 'Variant C — Split Summary',
  render: () => <VariantCSplitSummaryView />,
};
