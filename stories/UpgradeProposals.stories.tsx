import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';

function WaStage({ children }: { children: React.ReactNode }) {
  return <div className="wa-theme-mellow wa-palette-natural wa-saas-stage">{children}</div>;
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
      <div className="wa-stack wa-gap-m" style={{ maxWidth: 860, marginInline: 'auto' }}>
        <div className="wa-split wa-align-items-center wa-gap-s" style={{ flexWrap: 'wrap' }}>
          <div className="wa-stack wa-gap-3xs">
            <h2 className="wa-heading-l">Upgrade Northstar</h2>
            <p className="wa-body-s wa-quiet">
              Switch or cancel anytime — annual billing saves 20%.
            </p>
          </div>
          <div className="wa-cluster wa-gap-xs">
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

        <div className="wa-grid wa-gap-m" style={{ ['--min-column-size' as string]: '220px' }}>
          {tiers.map((tier) => {
            const isSelected = selected === tier.id;
            return (
              <wa-card key={tier.id} appearance={isSelected ? 'outlined' : 'filled'}>
                <div className="wa-stack wa-gap-s">
                  <div className="wa-split wa-align-items-center">
                    <h3 className="wa-heading-s">{tier.name}</h3>
                    {tier.badge ? (
                      <wa-badge variant="brand" pill>
                        {tier.badge}
                      </wa-badge>
                    ) : null}
                  </div>
                  <div className="wa-cluster wa-gap-2xs wa-align-items-baseline">
                    <span className="wa-heading-xl">${tier.price}</span>
                    <span className="wa-caption-s">/ member / mo</span>
                  </div>
                  <p className="wa-body-s wa-quiet">{tier.desc}</p>
                  <wa-divider />
                  <ul className="wa-stack wa-gap-2xs wa-body-s">
                    {tier.features.map((feat) => (
                      <li key={feat}>{feat}</li>
                    ))}
                  </ul>
                  <wa-button
                    variant={isSelected ? 'brand' : 'neutral'}
                    appearance={isSelected ? 'accent' : 'outlined'}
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
      <div style={{ maxWidth: 520, marginInline: 'auto' }}>
        <wa-card>
          <div className="wa-stack wa-gap-m">
            <div className="wa-split wa-align-items-center wa-gap-s" style={{ flexWrap: 'wrap' }}>
              <div className="wa-stack wa-gap-2xs">
                <wa-badge variant="brand" pill>
                  Flexible Team Plan
                </wa-badge>
                <h2 className="wa-heading-m">Pay only for active members</h2>
              </div>
              <div className="wa-stack wa-gap-3xs" style={{ textAlign: 'end' }}>
                <span className="wa-heading-xl">${total}</span>
                <span className="wa-caption-s">per month (${perMember} / member)</span>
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

            <wa-button variant="brand">Start 14-day Pro trial ({members} members)</wa-button>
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
        className="wa-grid wa-gap-m"
        style={{ maxWidth: 680, marginInline: 'auto', ['--min-column-size' as string]: '250px' }}
      >
        <wa-card>
          <div className="wa-stack wa-gap-s">
            <wa-badge variant="success" pill>
              Best for Growing Teams
            </wa-badge>
            <h2 className="wa-heading-m">Upgrade Northstar to Pro</h2>
            <p className="wa-body-s wa-quiet">
              One clear plan. Keep projects, timelines, and team notes organized in one place.
            </p>
            <wa-divider />
            <ul className="wa-stack wa-gap-2xs wa-body-s">
              <li>Unlimited projects, docs, and shared calendars</li>
              <li>Unlimited free guest & client viewers</li>
              <li>Two-way Slack, Notion & Google Drive sync</li>
            </ul>
            <wa-checkbox
              checked={includeAi}
              onChange={(e) => setIncludeAi(Boolean((e.currentTarget as HTMLInputElement).checked))}
            >
              <strong>Add AI Summary Assistant</strong> (+$8/member)
            </wa-checkbox>
          </div>
        </wa-card>

        <wa-card>
          <div className="wa-stack wa-gap-m">
            <div className="wa-stack wa-gap-xs">
              <span className="wa-caption-s">Order summary</span>
              <div className="wa-cluster wa-gap-2xs wa-align-items-baseline">
                <span className="wa-heading-xl">${price}</span>
                <span className="wa-caption-s">/ member</span>
              </div>
              <wa-divider />
              <div className="wa-split wa-body-s">
                <span>Northstar Pro</span>
                <span>$24</span>
              </div>
              <div className="wa-split wa-body-s">
                <span>AI Summary Assistant</span>
                <span>{includeAi ? '$8' : '$0'}</span>
              </div>
              <div className="wa-split wa-body-s">
                <strong>Due today (14-day trial)</strong>
                <strong>$0</strong>
              </div>
            </div>
            <wa-button variant="brand">Continue to billing →</wa-button>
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
