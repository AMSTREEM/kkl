import { useState } from 'react';
import { Check, ExternalLink, Loader2, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { CurrencyCode } from '../../types/os';
import {
  BillingInterval,
  calculateYearlySavingsPercent,
  FORMA_PLANS,
  formatPlanPriceLabel,
  formatRegionalPriceHint,
  INTELLIGENCE_ENGINES,
  PLAN_COMPARISON_ROWS,
} from '../../core/billingPlans';
import {
  BillingConfigResponse,
  BillingStatusResponse,
  createStripeBillingPortalSession,
  createStripeCheckoutSession,
} from '../../lib/billingClient';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { cn } from '../../lib/utils';

interface ProBillingDialogProps {
  open: boolean;
  onClose: () => void;
  isAuthenticated: boolean;
  onOpenAuth: () => void;
  billingConfig: BillingConfigResponse | null;
  billingStatus: BillingStatusResponse;
  currencyCode?: CurrencyCode;
  onToast: (msg: string, tone?: 'neutral' | 'positive' | 'danger') => void;
}

export function ProBillingDialog({
  open,
  onClose,
  isAuthenticated,
  onOpenAuth,
  billingConfig,
  billingStatus,
  currencyCode,
  onToast,
}: ProBillingDialogProps) {
  const [interval, setInterval] = useState<BillingInterval>('yearly');
  const [busy, setBusy] = useState(false);
  const [externalActionUrl, setExternalActionUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const proPlan = FORMA_PLANS[1];
  const personalPlan = FORMA_PLANS[0];
  const savingsPct = calculateYearlySavingsPercent(
    proPlan.monthlyPriceUsd,
    proPlan.yearlyPriceUsd
  );
  const priceDisplay = formatPlanPriceLabel(interval);
  const regionalHint = formatRegionalPriceHint(currencyCode, interval);
  const intervalConfigured =
    interval === 'yearly'
      ? Boolean(billingConfig?.yearlyConfigured)
      : Boolean(billingConfig?.monthlyConfigured);

  const openStripeRedirect = (url: string) => {
    setExternalActionUrl(url);
    try {
      if (window.top && window.top !== window) {
        window.top.location.href = url;
        return;
      }
      window.location.href = url;
    } catch {
      // Top-frame redirect blocked by cross-origin sandbox; external link banner stays visible.
    }
  };

  const handleCheckout = async () => {
    if (busy) return;
    if (!isAuthenticated) {
      onClose();
      onOpenAuth();
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setExternalActionUrl(null);
    try {
      const { url } = await createStripeCheckoutSession(interval);
      openStripeRedirect(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start Stripe Checkout.';
      setErrorMsg(msg);
      onToast(msg, 'danger');
    } finally {
      setBusy(false);
    }
  };

  const handlePortal = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    setExternalActionUrl(null);
    try {
      const { url } = await createStripeBillingPortalSession();
      openStripeRedirect(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to open Stripe billing portal.';
      setErrorMsg(msg);
      onToast(msg, 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-w-3xl p-6 sm:p-8 max-h-[90svh] overflow-y-auto forma-scroll">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
              FORMA Membership
            </span>
            {billingStatus.isPro ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rule-strong bg-canvas px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink">
                <ShieldCheck className="w-3 h-3" />
                Pro Active
              </span>
            ) : billingStatus.trialActive ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rule-strong bg-canvas px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink tabular-nums">
                <Sparkles className="w-3 h-3" />
                Trial · {billingStatus.trialDaysRemaining}d left
              </span>
            ) : isAuthenticated && billingStatus.trialEndsAt ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-canvas px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                Trial Ended · Free Active
              </span>
            ) : null}
          </div>
          <DialogTitle className="mt-1 font-display text-2xl sm:text-3xl tracking-tight">
            {billingStatus.isPro
              ? 'Your FORMA Pro Membership'
              : billingStatus.trialActive
              ? `${billingStatus.trialDaysRemaining} ${
                  billingStatus.trialDaysRemaining === 1 ? 'day' : 'days'
                } left in your Pro trial`
              : 'Build your life. Don’t just manage it.'}
          </DialogTitle>
          <DialogDescription>
            {billingStatus.isPro
              ? `Plan status: ${billingStatus.status}${
                  billingStatus.planInterval ? ` (${billingStatus.planInterval})` : ''
                }${
                  billingStatus.currentPeriodEnd
                    ? ` · renews ${billingStatus.currentPeriodEnd.slice(0, 10)}`
                    : ''
                }.`
              : billingStatus.trialActive
              ? 'You have full access to all 8 Intelligence Engines, Google Calendar sync, and background push during your 7-day no-card trial.'
              : 'FORMA Free ($0) includes your core workspace and limited Personal AI (12 runs/mo). Upgrade to FORMA Pro ($2/mo or $19.99/yr) for all 8 Intelligence Engines, 250 monthly runs, Google Calendar sync, and background push.'}
          </DialogDescription>
        </DialogHeader>

        {billingStatus.aiUsage && (
          <div className="mt-3 rounded-xl border border-rule bg-canvas px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-ink-secondary">
              Monthly AI fair-use allowance ({billingStatus.aiUsage.tier === 'free' ? 'FORMA Free' : 'FORMA Pro'})
            </span>
            <span className="font-mono text-[11px] text-ink tabular-nums">
              {billingStatus.aiUsage.used} / {billingStatus.aiUsage.limit} used · {billingStatus.aiUsage.remaining} left
            </span>
          </div>
        )}

        {/* Billing Interval Toggle */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rule bg-canvas p-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setInterval('monthly')}
              className={cn(
                'min-h-[36px] px-4 rounded-xl text-xs font-medium transition-colors cursor-pointer tabular-nums',
                interval === 'monthly'
                  ? 'bg-accent text-accent-ink'
                  : 'text-ink-secondary hover:text-ink'
              )}
            >
              Monthly (${proPlan.monthlyPriceUsd}/mo)
            </button>
            <button
              type="button"
              onClick={() => setInterval('yearly')}
              className={cn(
                'min-h-[36px] px-4 rounded-xl text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-2 tabular-nums',
                interval === 'yearly'
                  ? 'bg-accent text-accent-ink'
                  : 'text-ink-secondary hover:text-ink'
              )}
            >
              <span>Annual (${proPlan.yearlyPriceUsd}/yr)</span>
              {savingsPct > 0 && (
                <span
                  className={cn(
                    'font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded',
                    interval === 'yearly'
                      ? 'bg-accent-ink/15 text-accent-ink'
                      : 'border border-rule-strong text-ink-muted'
                  )}
                >
                  Save {savingsPct}%
                </span>
              )}
            </button>
          </div>
          <div className="px-2 text-right">
            <span className="font-mono text-[11px] text-ink-muted tabular-nums block">
              {priceDisplay.effectiveMonthlyLabel}
            </span>
            {regionalHint && (
              <span className="font-mono text-[10px] text-ink-muted/80 tabular-nums block">
                {regionalHint}
              </span>
            )}
          </div>
        </div>

        {/* Two-column plan cards */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Personal Tier */}
          <div className="rounded-[24px] border border-rule bg-canvas p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-ink">{personalPlan.name}</h3>
                <span className="font-display text-2xl font-semibold text-ink tabular-nums">$0</span>
              </div>
              <p className="mt-1.5 text-xs text-ink-secondary leading-relaxed">
                {personalPlan.tagline}
              </p>
              <ul className="mt-4 space-y-2.5">
                {personalPlan.features.map((feat) => (
                  <li key={feat.label} className="flex items-start gap-2 text-xs text-ink-secondary">
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-ink-muted" />
                    <span>{feat.label}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-5 pt-4 border-t border-rule">
              <span className="text-xs font-medium text-ink-muted">
                {billingStatus.isPro ? 'Included in your membership' : 'Current baseline plan'}
              </span>
            </div>
          </div>

          {/* FORMA Pro Tier */}
          <div className="rounded-[24px] border border-rule-strong bg-surface p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-lg font-semibold text-ink">{proPlan.name}</h3>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] px-2 py-0.5 rounded-full border border-rule-strong text-ink">
                    {proPlan.badge}
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-display text-2xl font-semibold text-ink tabular-nums">
                    {priceDisplay.amountLabel}
                  </span>
                  <span className="ml-1 text-[11px] text-ink-muted">{priceDisplay.cadenceLabel}</span>
                </div>
              </div>
              <p className="mt-1.5 text-xs text-ink-secondary leading-relaxed">{proPlan.tagline}</p>
              <ul className="mt-4 space-y-2.5">
                {proPlan.features.map((feat) => (
                  <li
                    key={feat.label}
                    className={cn(
                      'flex items-start gap-2 text-xs',
                      feat.highlight ? 'text-ink font-medium' : 'text-ink-secondary'
                    )}
                  >
                    <Sparkles className="w-3.5 h-3.5 mt-0.5 shrink-0 text-ink" />
                    <span>{feat.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-5 pt-4 border-t border-rule space-y-2.5">
              {billingStatus.isPro ? (
                <Button
                  className="w-full"
                  variant="outline"
                  onClick={() => void handlePortal()}
                  disabled={busy}
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Opening billing portal…
                    </>
                  ) : (
                    <>
                      <ExternalLink className="w-3.5 h-3.5" />
                      Manage Subscription &amp; Invoices
                    </>
                  )}
                </Button>
              ) : !isAuthenticated ? (
                <Button className="w-full" onClick={() => void handleCheckout()}>
                  Sign in with Google to Upgrade
                </Button>
              ) : billingConfig?.stripeConfigured && intervalConfigured ? (
                <Button className="w-full" onClick={() => void handleCheckout()} disabled={busy}>
                  {busy ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Preparing Stripe Checkout…
                    </>
                  ) : (
                    `Upgrade to FORMA Pro (${priceDisplay.amountLabel})`
                  )}
                </Button>
              ) : (
                <div className="rounded-xl border border-rule bg-canvas px-3.5 py-2.5 text-[11px] text-ink-secondary leading-relaxed">
                  Live Stripe Checkout activates once server billing keys (
                  <code className="font-mono">STRIPE_SECRET_KEY</code> and{' '}
                  <code className="font-mono">
                    {interval === 'yearly' ? 'STRIPE_PRICE_YEARLY_ID' : 'STRIPE_PRICE_MONTHLY_ID'}
                  </code>
                  ) are configured in environment secrets.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* External Stripe fallback banner for embedded preview iframes */}
        {externalActionUrl && (
          <div className="mt-4 rounded-2xl border border-rule-strong bg-canvas p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-ink-secondary">
              <p className="font-medium text-ink">Continue in secure Stripe window</p>
              <p className="mt-0.5 text-ink-muted">
                If Checkout did not open automatically inside this embedded preview, open it directly below.
              </p>
            </div>
            <a
              href={externalActionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[38px] px-4 rounded-xl bg-accent text-accent-ink text-xs font-medium shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Stripe Checkout
            </a>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-danger/40 bg-danger/10 px-4 py-3 text-xs text-danger"
          >
            {errorMsg}
          </div>
        )}

        {/* 8 Intelligence Engines summary */}
        <div className="mt-6 pt-5 border-t border-rule">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
              8 Intelligence Engines
            </p>
            <span className="text-[11px] text-ink-muted">
              1 included free (12/mo) · All 8 in Pro (250/mo)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {INTELLIGENCE_ENGINES.map((eng) => (
              <div
                key={eng.id}
                className="rounded-2xl border border-rule bg-canvas px-3.5 py-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">{eng.name}</span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                    {eng.tier === 'free' ? 'Free + Pro' : 'Pro'}
                  </span>
                </div>
                <p className="text-[11px] text-ink-secondary leading-snug">{eng.description}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Feature Comparison Matrix */}
        <div className="mt-6 pt-5 border-t border-rule">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted mb-3">
            Plan Comparison
          </p>
          <div className="rounded-2xl border border-rule overflow-hidden divide-y divide-rule">
            <div className="grid grid-cols-12 bg-canvas px-4 py-2.5 text-[11px] font-medium text-ink-muted">
              <div className="col-span-8">Capability</div>
              <div className="col-span-2 text-center">Free</div>
              <div className="col-span-2 text-center">Pro</div>
            </div>
            {PLAN_COMPARISON_ROWS.map((row) => (
              <div key={row.label} className="grid grid-cols-12 items-center px-4 py-2.5 text-xs">
                <div className="col-span-8 text-ink-secondary pr-2">{row.label}</div>
                <div className="col-span-2 flex justify-center">
                  {row.includedInPersonal ? (
                    <Check className="w-3.5 h-3.5 text-ink" aria-label="Included in Personal" />
                  ) : (
                    <X className="w-3.5 h-3.5 text-ink-muted/50" aria-label="Not in Personal" />
                  )}
                </div>
                <div className="col-span-2 flex justify-center">
                  {row.includedInPro ? (
                    <Check className="w-3.5 h-3.5 text-ink" aria-label="Included in Pro" />
                  ) : (
                    <X className="w-3.5 h-3.5 text-ink-muted/50" aria-label="Not in Pro" />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
