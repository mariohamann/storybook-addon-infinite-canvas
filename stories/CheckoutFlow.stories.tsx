import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';

function WaStage({ children }: { children: React.ReactNode }) {
  return (
    <div className="wa-theme-mellow wa-palette-natural wa-brand-indigo wa-saas-stage">
      {children}
    </div>
  );
}

function Step1SelectPlanView() {
  const [plan, setPlan] = useState<'pro' | 'business'>('pro');
  return (
    <WaStage>
      <div style={{ maxWidth: 440, margin: '0 auto' }}>
        <wa-card>
          <div className="wa-stack wa-gap-m">
            <wa-stepper active="plan" label="Checkout progress">
              <wa-step name="plan">Plan</wa-step>
              <wa-step name="billing">Billing</wa-step>
              <wa-step name="done">Done</wa-step>
            </wa-stepper>

            <div>
              <h2 style={{ margin: 0, fontSize: 20 }}>Choose your Northstar plan</h2>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--wa-color-text-quiet)' }}>
                Upgrade takes under a minute. No charge until your 14-day trial ends.
              </p>
            </div>

            <wa-radio-group
              label="Plan"
              value={plan}
              onChange={(e) => {
                const next = (e.currentTarget as HTMLInputElement).value;
                if (next === 'pro' || next === 'business') setPlan(next);
              }}
            >
              <wa-radio value="pro">
                <strong>Pro — $24 / member</strong> · Unlimited projects & free guest viewers
              </wa-radio>
              <wa-radio value="business">
                <strong>Business — $45 / member</strong> · Adds SSO, custom roles & priority support
              </wa-radio>
            </wa-radio-group>

            <wa-button variant="brand" style={{ width: '100%' }}>
              Continue with {plan === 'pro' ? 'Pro' : 'Business'} →
            </wa-button>
          </div>
        </wa-card>
      </div>
    </WaStage>
  );
}

function BillingFormView() {
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [promo, setPromo] = useState('');
  const [promoApplied, setPromoApplied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const subtotal = 240;
  const discount = promoApplied ? 48 : 0;
  const total = subtotal - discount;

  function handleApplyPromo() {
    if (promo.trim().toUpperCase() === 'WELCOME20') {
      setPromoApplied(true);
      setError(null);
    } else {
      setPromoApplied(false);
      setError('Promo code not recognized. Try WELCOME20 for 20% off.');
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.includes('@') || !company.trim()) {
      setError('Please enter a valid work email and company name to continue.');
      setSubmitted(false);
      return;
    }
    setError(null);
    setSubmitted(true);
  }

  return (
    <WaStage>
      <div style={{ maxWidth: 440, margin: '0 auto' }}>
        <wa-card>
          <form onSubmit={handleSubmit} className="wa-stack wa-gap-s" noValidate>
            <wa-stepper active="billing" label="Checkout progress">
              <wa-step name="plan" completed>
                Plan
              </wa-step>
              <wa-step name="billing">Billing</wa-step>
              <wa-step name="done">Done</wa-step>
            </wa-stepper>

            <div className="wa-split wa-align-items-center">
              <h2 style={{ margin: 0, fontSize: 20 }}>Billing details</h2>
              <wa-tag size="small">10 Pro members</wa-tag>
            </div>

            {error ? (
              <wa-callout variant="danger" data-testid="billing-error">
                <wa-icon slot="icon" name="circle-exclamation" />
                {error}
              </wa-callout>
            ) : null}

            {promoApplied ? (
              <wa-callout variant="success" data-testid="billing-promo-status">
                <wa-icon slot="icon" name="circle-check" />
                <strong>WELCOME20 applied!</strong> You save $48/mo (20% off your first year).
              </wa-callout>
            ) : null}

            {submitted ? (
              <wa-callout variant="success">
                <wa-icon slot="icon" name="circle-check" />
                Billing details verified for <strong>{company}</strong>. Ready to confirm!
              </wa-callout>
            ) : null}

            <wa-input
              data-field="email"
              label="Work email"
              type="email"
              placeholder="alex@acme.co"
              value={email}
              onInput={(e) => setEmail((e.currentTarget as HTMLInputElement).value)}
            />

            <wa-input
              data-field="company"
              label="Company name"
              placeholder="Acme Studio"
              value={company}
              onInput={(e) => setCompany((e.currentTarget as HTMLInputElement).value)}
            />

            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              <wa-input
                data-field="promo"
                label="Promo code"
                placeholder="WELCOME20"
                value={promo}
                style={{ flex: 1 }}
                onInput={(e) => setPromo((e.currentTarget as HTMLInputElement).value)}
              />
              <wa-button
                data-action="apply-promo"
                variant="neutral"
                appearance="outlined"
                onClick={handleApplyPromo}
              >
                Apply
              </wa-button>
            </div>

            <wa-divider style={{ margin: '4px 0' }} />

            <div className="wa-split" style={{ fontSize: 13 }}>
              <span>10 members × $24/mo</span>
              <span>${subtotal}/mo</span>
            </div>
            {promoApplied ? (
              <div
                className="wa-split"
                style={{ fontSize: 13, color: 'var(--wa-color-success-text, #15803d)' }}
              >
                <span>Promo (WELCOME20)</span>
                <span>−${discount}/mo</span>
              </div>
            ) : null}
            <div className="wa-split" style={{ fontSize: 14, fontWeight: 700 }}>
              <span>Total after trial</span>
              <span>${total}/mo</span>
            </div>

            <wa-button
              data-action="submit-upgrade"
              type="submit"
              variant="brand"
              style={{ width: '100%', marginTop: 4 }}
              onClick={handleSubmit}
            >
              Complete upgrade
            </wa-button>
          </form>
        </wa-card>
      </div>
    </WaStage>
  );
}

function Step3ConfirmationView() {
  return (
    <WaStage>
      <div style={{ maxWidth: 440, margin: '0 auto' }}>
        <wa-card>
          <div className="wa-stack wa-gap-m" style={{ textAlign: 'center' }}>
            <wa-stepper active="done" label="Checkout progress">
              <wa-step name="plan" completed>
                Plan
              </wa-step>
              <wa-step name="billing" completed>
                Billing
              </wa-step>
              <wa-step name="done" completed>
                Done
              </wa-step>
            </wa-stepper>

            <div>
              <h2 style={{ margin: 0, fontSize: 22 }}>Welcome to Northstar Pro!</h2>
              <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--wa-color-text-quiet)' }}>
                10 team seats and unlimited projects are ready for <strong>Acme Studio</strong>.
                Your 14-day trial runs until Dec 22.
              </p>
            </div>
            <wa-callout variant="success">
              <wa-icon slot="icon" name="circle-check" />
              Receipt & invite links sent to <strong>alex@acme.co</strong>.
            </wa-callout>
            <div className="wa-cluster wa-gap-xs" style={{ justifyContent: 'center' }}>
              <wa-button variant="brand">Open Projects</wa-button>
              <wa-button variant="neutral" appearance="outlined">
                Invite team
              </wa-button>
            </div>
          </div>
        </wa-card>
      </div>
    </WaStage>
  );
}

function setWaInputValue(root: HTMLElement, field: string, value: string) {
  const el = root.querySelector(`wa-input[data-field="${field}"]`) as
    (HTMLElement & { value: string }) | null;
  if (!el) return;
  el.value = value;
  el.setAttribute('value', value);
  el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
}

const meta: Meta = {
  title: 'Demo/Checkout Flow',
  tags: ['wa-demo'],
  parameters: { layout: 'fullscreen' },
};

export default meta;

export const Step1SelectPlan: StoryObj = {
  name: '1. Select Plan',
  render: () => <Step1SelectPlanView />,
};

export const Step2BillingDetails: StoryObj = {
  name: '2a. Billing Details',
  render: () => <BillingFormView />,
};

export const Step2bValidationError: StoryObj = {
  name: '2b. Validation Error',
  render: () => <BillingFormView />,
  play: async ({ canvasElement }) => {
    setWaInputValue(canvasElement, 'email', 'not-an-email');
    await new Promise((r) => setTimeout(r, 50));
    const submit = canvasElement.querySelector(
      'wa-button[data-action="submit-upgrade"]',
    ) as HTMLElement | null;
    submit?.click();
  },
};

export const Step2cPromoApplied: StoryObj = {
  name: '2c. Promo Applied',
  render: () => <BillingFormView />,
  play: async ({ canvasElement }) => {
    setWaInputValue(canvasElement, 'email', 'alex@acme.co');
    setWaInputValue(canvasElement, 'company', 'Acme Studio');
    setWaInputValue(canvasElement, 'promo', 'WELCOME20');
    await new Promise((r) => setTimeout(r, 50));
    const apply = canvasElement.querySelector(
      'wa-button[data-action="apply-promo"]',
    ) as HTMLElement | null;
    apply?.click();
  },
};

export const Step3Confirmation: StoryObj = {
  name: '3. Confirmation',
  render: () => <Step3ConfirmationView />,
};
