import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { CurrencyCode } from '../../types/os';
import {
  BillingInterval,
  calculateYearlySavingsPercent,
  FORMA_PLANS,
  formatPlanPriceLabel,
  formatRegionalPriceHint,
  INTELLIGENCE_ENGINES,
  IntelligenceEngineId,
  PLAN_COMPARISON_ROWS,
  resolveSubscriptionLifecycle,
} from '../../core/billingPlans';
import {
  BillingConfigResponse,
  BillingStatusResponse,
  createStripeBillingPortalSession,
  createStripeCheckoutSession,
} from '../../lib/billingClient';
import { MOTION_EASE, SpringProgressBar, useDocumentScrollLock } from '../MotionPrimitives';
import { Button } from '../ui/button';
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

const VALUE_PILLARS = [
  {
    eyebrow: '01. Think clearly',
    title: 'One calm daily view across everything you build',
    body: 'Connect goals, tasks, deadlines, client follow-ups, notes, and training splits without jumping between five disconnected tools.',
  },
  {
    eyebrow: '02. Execute better',
    title: 'Eight Intelligence Engines grounded in your workspace',
    body: 'Break goals into concrete project steps, prep client outreach, and adapt schedules around your real energy — always with your approval.',
  },
  {
    eyebrow: '03. Stay consistent',
    title: 'Disciplined momentum without streak guilt',
    body: 'Protect your peak deep-work hours, recover smoothly after travel or crunch weeks, and track real weekly progress.',
  },
] as const;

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
  const [interval, setInterval] = useState<BillingInterval>(
    billingStatus.planInterval === 'monthly' ? 'monthly' : 'yearly'
  );
  const [selectedEngineId, setSelectedEngineId] = useState<IntelligenceEngineId>('orchestration');
  const [busy, setBusy] = useState(false);
  const [externalActionUrl, setExternalActionUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useDocumentScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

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

  const lifecycle = resolveSubscriptionLifecycle({
    isPro: billingStatus.isPro,
    trialActive: billingStatus.trialActive,
    trialDaysRemaining: billingStatus.trialDaysRemaining,
    trialEndsAt: billingStatus.trialEndsAt,
    planInterval: billingStatus.planInterval,
    status: billingStatus.status,
    currentPeriodEnd: billingStatus.currentPeriodEnd,
    cancelAtPeriodEnd: billingStatus.cancelAtPeriodEnd,
    canceledAt: billingStatus.canceledAt,
    aiRemaining: billingStatus.aiUsage?.remaining,
  });

  const activeEngine =
    INTELLIGENCE_ENGINES.find((eng) => eng.id === selectedEngineId) ?? INTELLIGENCE_ENGINES[0];

  const aiUsagePct =
    billingStatus.aiUsage && billingStatus.aiUsage.limit > 0
      ? Math.round((billingStatus.aiUsage.used / billingStatus.aiUsage.limit) * 100)
      : 0;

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
      const res = await createStripeCheckoutSession(interval);
      if (res.redirectedToPortal) {
        onToast('Redirecting to your Stripe Billing Portal to manage your subscription.', 'neutral');
      }
      openStripeRedirect(res.url);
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

  const scrollToPlans = () => {
    const target = document.getElementById('forma-pro-plans');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forma-pro-overlay-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: MOTION_EASE }}
          className="fixed inset-0 z-50 bg-canvas text-ink overflow-y-auto forma-scroll"
        >
          {/* Band 1: Minimal Hairline Editorial Top Bar */}
          <header className="sticky top-0 z-20 h-14 border-b border-rule bg-surface/92 backdrop-blur-md">
            <div className="mx-auto max-w-[1160px] h-full px-4 sm:px-8 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-display text-xs font-semibold tracking-[0.1em] text-ink whitespace-nowrap shrink-0">
                  FORMA Membership
                </span>
                <span className="hidden sm:inline text-ink-muted" aria-hidden="true">·</span>
                <span className="hidden sm:inline font-mono text-[11px] text-ink-muted truncate tabular-nums">
                  {lifecycle.badgeLabel}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {lifecycle.canManagePortal && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handlePortal()}
                    disabled={busy}
                    className="hidden sm:inline-flex min-h-[38px] whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Billing Portal
                  </Button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  aria-label="Close membership view"
                  className="h-10 w-10 rounded-lg border border-rule bg-canvas text-ink-secondary hover:text-ink hover:border-rule-strong inline-flex items-center justify-center transition-colors duration-150 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </header>

          {/* Main Editorial Canvas */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
            className="mx-auto max-w-[1160px] px-4 sm:px-8 py-8 sm:py-12 space-y-12 sm:space-y-14"
          >
            {/* Band 2: Value Header & Active Lifecycle State */}
            <section className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
                <div className="lg:col-span-8 space-y-3">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-muted tabular-nums">
                    <span>{lifecycle.badgeLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>$2/mo or $19.99/yr</span>
                    <span aria-hidden="true">·</span>
                    <span>7-day no-card trial</span>
                  </div>
                  <h1
                    id="forma-pro-overlay-title"
                    className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-[-0.035em] leading-[1.08] text-ink text-balance"
                  >
                    {lifecycle.state === 'free_active'
                      ? 'Build your life. Don’t just manage it.'
                      : lifecycle.headline}
                  </h1>
                  <p className="text-sm sm:text-base text-ink-secondary leading-relaxed max-w-2xl">
                    {lifecycle.detail}
                  </p>
                </div>

                {/* Live AI Quota & Primary Recovery/Action Block */}
                <div className="lg:col-span-4 rounded-2xl border border-rule bg-surface p-4 sm:p-5 space-y-3">
                  {billingStatus.aiUsage ? (
                    <>
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="text-ink-secondary font-medium">Monthly AI runs</span>
                        <span className="font-mono text-ink tabular-nums">
                          {billingStatus.aiUsage.used} / {billingStatus.aiUsage.limit}
                        </span>
                      </div>
                      <SpringProgressBar percent={aiUsagePct} heightClass="h-1.5" />
                      <p className="text-[11px] text-ink-muted tabular-nums">
                        {billingStatus.aiUsage.remaining} runs remaining this month ({billingStatus.aiUsage.tier === 'pro' ? 'Pro allowance' : 'Free allowance'}).
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-xs font-medium text-ink">Transparent monthly allowance</p>
                      <p className="text-xs text-ink-secondary leading-relaxed">
                        Sign in with Google to activate your automatic 7-day Pro trial with 250 monthly runs.
                      </p>
                    </>
                  )}

                  {lifecycle.requiresPaymentRecovery ? (
                    <Button
                      className="w-full min-h-[44px]"
                      onClick={() => void handlePortal()}
                      disabled={busy}
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <AlertTriangle className="w-4 h-4" />}
                      Update Payment Method
                    </Button>
                  ) : lifecycle.canManagePortal && billingStatus.isPro ? (
                    <Button
                      variant="outline"
                      className="w-full min-h-[44px]"
                      onClick={() => void handlePortal()}
                      disabled={busy}
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
                      {lifecycle.state === 'cancel_pending'
                        ? 'Resume in Billing Portal'
                        : 'Manage Subscription'}
                    </Button>
                  ) : (
                    <Button className="w-full min-h-[44px]" onClick={scrollToPlans}>
                      {isAuthenticated ? 'Compare Free & Pro' : 'See Membership Options'}
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </div>

              {lifecycle.requiresPaymentRecovery && (
                <div
                  role="alert"
                  className="rounded-2xl border border-danger/45 bg-danger/8 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-ink flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
                      Action required: renewal payment could not be completed
                    </p>
                    <p className="text-xs text-ink-secondary leading-relaxed">
                      Your saved tasks, projects, notes, and clients remain safe. Update your card in Stripe Billing Portal to restore Pro engines and Google Calendar sync.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => void handlePortal()}
                    disabled={busy}
                    className="shrink-0 min-h-[44px]"
                  >
                    Open Billing Portal
                  </Button>
                </div>
              )}

              {/* Think clearly · Execute better · Stay consistent */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {VALUE_PILLARS.map((pillar) => (
                  <div
                    key={pillar.eyebrow}
                    className="rounded-2xl border border-rule bg-surface p-5 space-y-2"
                  >
                    <p className="font-mono text-[11px] text-ink-muted">{pillar.eyebrow}</p>
                    <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-ink text-balance">
                      {pillar.title}
                    </h2>
                    <p className="text-xs text-ink-secondary leading-relaxed">{pillar.body}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Band 3: Interactive 8-Engine Explorer */}
            <section aria-label="Eight Intelligence Engines explorer" className="space-y-5 pt-2 border-t border-rule">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pt-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.025em] text-ink">
                    Eight specialized Intelligence Engines
                  </h2>
                  <p className="text-xs sm:text-sm text-ink-secondary mt-1">
                    Select any engine to inspect what workspace data it reads and what it produces for your week.
                  </p>
                </div>
                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                  1 free (12/mo) · All 8 in Pro (250/mo)
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
                  {INTELLIGENCE_ENGINES.map((eng, idx) => {
                    const selected = eng.id === activeEngine.id;
                    return (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() => setSelectedEngineId(eng.id)}
                        aria-pressed={selected}
                        className={cn(
                          'min-h-[48px] px-4 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors duration-150 cursor-pointer',
                          selected
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-surface text-ink border-rule hover:border-rule-strong'
                        )}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={cn(
                              'font-mono text-[10px] tabular-nums shrink-0',
                              selected ? 'text-accent-ink/75' : 'text-ink-muted'
                            )}
                          >
                            0{idx + 1}.
                          </span>
                          <span className="text-xs sm:text-sm font-medium truncate">{eng.shortName}</span>
                        </span>
                        <span
                          className={cn(
                            'font-mono text-[10px] shrink-0 whitespace-nowrap',
                            selected ? 'text-accent-ink/85' : 'text-ink-muted'
                          )}
                        >
                          {eng.tier === 'free' ? 'Free + Pro' : 'Pro'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="lg:col-span-7 rounded-2xl border border-rule bg-surface p-6 sm:p-7 flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-ink-muted">
                        {activeEngine.tier === 'free' ? 'Included in FORMA Free & Pro' : 'Included in FORMA Pro'}
                      </span>
                      {lifecycle.hasProAccess || activeEngine.tier === 'free' ? (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Available in your plan
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-ink-muted">
                          Unlocks with Pro ($2/mo)
                        </span>
                      )}
                    </div>

                    <div className="space-y-2">
                      <h3 className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.025em] text-ink">
                        {activeEngine.name}
                      </h3>
                      <p className="text-sm text-ink-secondary leading-relaxed">
                        {activeEngine.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-rule grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                          Workspace inputs
                        </p>
                        <p className="text-xs text-ink-secondary leading-relaxed">
                          {activeEngine.workspaceInputs}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                          Practical outcome
                        </p>
                        <p className="text-xs text-ink-secondary leading-relaxed">
                          {activeEngine.sampleInsight}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-rule bg-canvas px-4 py-3 space-y-1">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                      Example prompt inside FORMA AI
                    </p>
                    <p className="text-xs text-ink leading-relaxed">
                      “{activeEngine.defaultPrompt}”
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Band 4: Plan Comparison & Checkout */}
            <section id="forma-pro-plans" className="space-y-6 pt-2 border-t border-rule">
              <div className="flex flex-wrap items-center justify-between gap-4 pt-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.025em] text-ink">
                    Simple, builder-friendly pricing
                  </h2>
                  <p className="text-xs sm:text-sm text-ink-secondary mt-0.5">
                    Full personal OS free forever. Upgrade only for multi-engine AI orchestration, Calendar sync, and background push.
                  </p>
                </div>

                {/* Cadence switcher */}
                <div className="flex flex-col items-start sm:items-end gap-1">
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-rule bg-surface">
                    <button
                      type="button"
                      onClick={() => setInterval('monthly')}
                      className={cn(
                        'min-h-[40px] px-4 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer tabular-nums whitespace-nowrap',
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
                        'min-h-[40px] px-4 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer inline-flex items-center gap-2 tabular-nums whitespace-nowrap',
                        interval === 'yearly'
                          ? 'bg-accent text-accent-ink'
                          : 'text-ink-secondary hover:text-ink'
                      )}
                    >
                      <span>Annual (${proPlan.yearlyPriceUsd}/yr)</span>
                      {savingsPct > 0 && (
                        <span
                          className={cn(
                            'font-mono text-[10px] tracking-wider',
                            interval === 'yearly' ? 'opacity-85' : 'text-ink-muted'
                          )}
                        >
                          · Save {savingsPct}%
                        </span>
                      )}
                    </button>
                  </div>
                  <div className="px-1 font-mono text-[10px] text-ink-muted tabular-nums">
                    <span>{priceDisplay.effectiveMonthlyLabel}</span>
                    {regionalHint && <span> · {regionalHint}</span>}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                {/* FORMA Free */}
                <div className="rounded-[24px] border border-rule bg-surface p-6 flex flex-col justify-between gap-6">
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <p className="font-mono text-[11px] text-ink-muted">Core personal OS</p>
                        <h3 className="mt-1 font-display text-xl font-semibold text-ink">
                          {personalPlan.name}
                        </h3>
                      </div>
                      <span className="font-display text-3xl font-semibold text-ink tabular-nums">$0</span>
                    </div>
                    <p className="mt-2 text-xs text-ink-secondary leading-relaxed">
                      {personalPlan.tagline}
                    </p>
                    <ul className="mt-5 space-y-2.5">
                      {personalPlan.features.map((feat) => (
                        <li key={feat.label} className="flex items-start gap-2.5 text-xs text-ink-secondary">
                          <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-ink-muted" />
                          <span>{feat.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="pt-4 border-t border-rule flex items-center justify-between text-xs text-ink-muted">
                    <span>
                      {billingStatus.isPro
                        ? 'Included in your Pro membership'
                        : 'Active baseline plan'}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums">12 AI runs/mo</span>
                  </div>
                </div>

                {/* FORMA Pro */}
                <div className="rounded-[24px] border border-rule-strong bg-surface p-6 flex flex-col justify-between gap-6">
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <p className="font-mono text-[11px] text-ink-muted">
                          {proPlan.badge} · 250 AI runs/mo
                        </p>
                        <h3 className="mt-1 font-display text-xl font-semibold text-ink">
                          {proPlan.name}
                        </h3>
                      </div>
                      <div className="text-right">
                        <span className="font-display text-3xl font-semibold text-ink tabular-nums">
                          {priceDisplay.amountLabel}
                        </span>
                        <span className="ml-1 text-xs text-ink-muted">{priceDisplay.cadenceLabel}</span>
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-ink-secondary leading-relaxed">
                      {proPlan.tagline}
                    </p>
                    <ul className="mt-5 space-y-2.5">
                      {proPlan.features.map((feat) => (
                        <li
                          key={feat.label}
                          className={cn(
                            'flex items-start gap-2.5 text-xs',
                            feat.highlight ? 'text-ink font-medium' : 'text-ink-secondary'
                          )}
                        >
                          <Sparkles className="w-3.5 h-3.5 mt-0.5 shrink-0 text-ink" />
                          <span>{feat.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-4 border-t border-rule space-y-2.5">
                    {lifecycle.requiresPaymentRecovery ? (
                      <Button
                        className="w-full min-h-[44px]"
                        onClick={() => void handlePortal()}
                        disabled={busy}
                      >
                        {busy ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Opening billing portal…
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="w-4 h-4" />
                            Update Payment Method
                          </>
                        )}
                      </Button>
                    ) : billingStatus.isPro ? (
                      <Button
                        className="w-full min-h-[44px]"
                        variant="outline"
                        onClick={() => void handlePortal()}
                        disabled={busy}
                      >
                        {busy ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Opening billing portal…
                          </>
                        ) : (
                          <>
                            <ExternalLink className="w-4 h-4" />
                            {lifecycle.state === 'cancel_pending'
                              ? 'Resume or Manage Subscription'
                              : 'Manage Subscription & Invoices'}
                          </>
                        )}
                      </Button>
                    ) : !isAuthenticated ? (
                      <Button className="w-full min-h-[44px]" onClick={() => void handleCheckout()}>
                        Sign in with Google to Start Trial or Upgrade
                      </Button>
                    ) : billingConfig?.stripeConfigured && intervalConfigured ? (
                      <div className="space-y-2">
                        <Button
                          className="w-full min-h-[44px]"
                          onClick={() => void handleCheckout()}
                          disabled={busy}
                        >
                          {busy ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              Preparing Stripe Checkout…
                            </>
                          ) : lifecycle.state === 'canceled' ? (
                            `Resubscribe to FORMA Pro (${priceDisplay.amountLabel})`
                          ) : (
                            `Upgrade to FORMA Pro (${priceDisplay.amountLabel})`
                          )}
                        </Button>
                        {lifecycle.state === 'canceled' && lifecycle.canManagePortal && (
                          <Button
                            variant="ghost"
                            className="w-full min-h-[40px] text-xs"
                            onClick={() => void handlePortal()}
                            disabled={busy}
                          >
                            View past invoices in Billing Portal
                          </Button>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-rule bg-canvas px-3.5 py-3 text-xs text-ink-secondary leading-relaxed">
                        Live Stripe Checkout activates once server billing secrets (
                        <code className="font-mono">STRIPE_SECRET_KEY</code> and{' '}
                        <code className="font-mono">
                          {interval === 'yearly' ? 'STRIPE_PRICE_YEARLY_ID' : 'STRIPE_PRICE_MONTHLY_ID'}
                        </code>
                        ) are configured.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {externalActionUrl && (
                <div className="rounded-2xl border border-rule-strong bg-surface p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-accent text-accent-ink text-xs font-medium shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Stripe Checkout
                  </a>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-2xl border border-danger/40 bg-danger/10 px-4 py-3 text-xs text-danger"
                >
                  {errorMsg}
                </div>
              )}

              {/* Concrete Capability Table */}
              <div className="pt-4">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted mb-3">
                  Exact Plan Breakdown
                </p>
                <div className="rounded-2xl border border-rule bg-surface overflow-hidden divide-y divide-rule">
                  <div className="grid grid-cols-12 bg-canvas px-4 py-3 text-xs font-medium text-ink-muted">
                    <div className="col-span-8">Capability</div>
                    <div className="col-span-2 text-center">Free</div>
                    <div className="col-span-2 text-center">Pro</div>
                  </div>
                  {PLAN_COMPARISON_ROWS.map((row) => (
                    <div key={row.label} className="grid grid-cols-12 items-center px-4 py-3 text-xs sm:text-[13px]">
                      <div className="col-span-8 text-ink-secondary pr-3">{row.label}</div>
                      <div className="col-span-2 flex justify-center">
                        {row.includedInPersonal ? (
                          <Check className="w-4 h-4 text-ink" aria-label="Included in Free" />
                        ) : (
                          <X className="w-4 h-4 text-ink-muted/45" aria-label="Not in Free" />
                        )}
                      </div>
                      <div className="col-span-2 flex justify-center">
                        {row.includedInPro ? (
                          <Check className="w-4 h-4 text-ink" aria-label="Included in Pro" />
                        ) : (
                          <X className="w-4 h-4 text-ink-muted/45" aria-label="Not in Pro" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
