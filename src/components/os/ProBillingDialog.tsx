import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  CreditCard,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import type { CurrencyCode } from '../../types/os';
import {
  BillingInterval,
  BillingPaymentRail,
  BillingPlanId,
  calculateStackSavings,
  calculateYearlySavingsPercent,
  computeFoundingCohortSnapshot,
  FORMA_PLANS,
  formatCohortDeadlineShort,
  formatRegionalPriceHint,
  formatUsdAmount,
  OLD_STACK_COST_ITEMS,
  PaidBillingPlanId,
  PLAN_COMPARISON_ROWS,
  resolveSubscriptionLifecycle,
} from '../../core/billingPlans';
import {
  BillingConfigResponse,
  BillingStatusResponse,
  createRegionalCheckoutSession,
  createStripeBillingPortalSession,
  createStripeCheckoutSession,
  writePendingCheckoutIntent,
} from '../../lib/billingClient';
import { FormaMark } from '../FormaMark';
import { MOTION_EASE, useDocumentScrollLock } from '../MotionPrimitives';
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

const SIGNATURE_TILES = [
  {
    id: 'recalibrate',
    title: 'Auto-Recalibrate',
    tier: 'Pro',
    icon: RefreshCw,
    preview: 'Rebuilds overdue tasks around your live energy and open calendar slots in one tap.',
  },
  {
    id: 'chief',
    title: 'AI Chief of Staff',
    tier: 'Operator',
    icon: Sparkles,
    preview: 'Weekly executive brief auditing shipped output, bottlenecks, and next week’s priority.',
  },
  {
    id: 'forecast',
    title: 'Follow-Up & Forecast',
    tier: 'Operator',
    icon: TrendingUp,
    preview: 'Flags overdue client touchpoints and projects 90-day net cashflow from live retainers.',
  },
  {
    id: 'shield',
    title: 'Focus Shield',
    tier: 'Pro',
    icon: ShieldCheck,
    preview: 'Catches overbooking, overdue debt spikes, and heavy training collisions before burnout.',
  },
] as const;

type SignatureTileId = (typeof SIGNATURE_TILES)[number]['id'];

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
  const [selectedPlanId, setSelectedPlanId] = useState<BillingPlanId>(
    billingStatus.planTier === 'operator' ? 'operator' : 'pro'
  );
  const [paymentRail, setPaymentRail] = useState<BillingPaymentRail>('stripe');
  const [replacedToolsCount, setReplacedToolsCount] = useState(4);
  const [activeTileId, setActiveTileId] = useState<SignatureTileId>('recalibrate');
  const [showCompare, setShowCompare] = useState(false);
  const [busy, setBusy] = useState(false);
  const [externalActionUrl, setExternalActionUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useDocumentScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  const cohort = billingConfig?.cohort ?? computeFoundingCohortSnapshot();
  const cohortDeadlineLabel = formatCohortDeadlineShort(cohort.deadlineIso);
  const proMonthlyUsd = cohort.activeProMonthlyUsd;
  const proYearlyUsd = cohort.activeProYearlyUsd;
  const proSavingsPct = calculateYearlySavingsPercent(proMonthlyUsd, proYearlyUsd);

  const activePlan = FORMA_PLANS.find((p) => p.id === selectedPlanId) ?? FORMA_PLANS[1];
  const isPaidSelected = selectedPlanId === 'pro' || selectedPlanId === 'operator';
  const selectedPaidTier: PaidBillingPlanId = selectedPlanId === 'operator' ? 'operator' : 'pro';

  const activeMonthlyUsd =
    selectedPlanId === 'free'
      ? 0
      : selectedPlanId === 'pro'
      ? proMonthlyUsd
      : activePlan.monthlyPriceUsd;
  const activeYearlyUsd =
    selectedPlanId === 'free'
      ? 0
      : selectedPlanId === 'pro'
      ? proYearlyUsd
      : activePlan.yearlyPriceUsd;

  const displayAmount =
    selectedPlanId === 'free'
      ? '$0'
      : interval === 'yearly'
      ? formatUsdAmount(activeYearlyUsd)
      : formatUsdAmount(activeMonthlyUsd);

  const displayMonthlyEq =
    selectedPlanId === 'free'
      ? 'Free forever · no card'
      : interval === 'yearly'
      ? `$${(activeYearlyUsd / 12).toFixed(2)}/mo billed annually`
      : 'Cancel anytime';

  const activePlanSavingsPct = calculateYearlySavingsPercent(activeMonthlyUsd, activeYearlyUsd);
  const effectiveMonthlyForSlider =
    selectedPlanId === 'free'
      ? 0
      : interval === 'yearly'
      ? activeYearlyUsd / 12
      : activeMonthlyUsd;

  const stackSavings = calculateStackSavings(replacedToolsCount, effectiveMonthlyForSlider);
  const legacyBarWidthPct = 100;
  const formaBarWidthPct =
    stackSavings.legacyMonthlyUsd > 0
      ? Math.min(100, Math.max(effectiveMonthlyForSlider > 0 ? 6 : 2, (effectiveMonthlyForSlider / stackSavings.legacyMonthlyUsd) * 100))
      : 0;

  const activeRegionalHint = isPaidSelected
    ? formatRegionalPriceHint(currencyCode, interval, selectedPaidTier)
    : null;

  const stripePriceConfigured =
    selectedPaidTier === 'operator'
      ? interval === 'yearly'
        ? Boolean(billingConfig?.operatorYearlyConfigured)
        : Boolean(billingConfig?.operatorMonthlyConfigured)
      : interval === 'yearly'
      ? Boolean(billingConfig?.yearlyConfigured)
      : Boolean(billingConfig?.monthlyConfigured);

  const railConfigured =
    paymentRail === 'stripe'
      ? Boolean(billingConfig?.stripeConfigured && stripePriceConfigured)
      : paymentRail === 'paystack'
      ? Boolean(billingConfig?.paystackConfigured)
      : Boolean(billingConfig?.flutterwaveConfigured);

  const lifecycle = resolveSubscriptionLifecycle({
    isPro: billingStatus.isPro,
    planTier: billingStatus.planTier,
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

  const isCurrentActivePlan =
    (selectedPlanId === 'free' && !billingStatus.isPro) ||
    (billingStatus.isPro &&
      billingStatus.planTier === selectedPlanId &&
      billingStatus.planInterval === interval);

  const activeTile = SIGNATURE_TILES.find((t) => t.id === activeTileId) ?? SIGNATURE_TILES[0];

  const claimedPct =
    cohort.maxSeats > 0 ? Math.min(100, Math.round((cohort.claimedSeats / cohort.maxSeats) * 100)) : 0;

  const openCheckoutRedirect = (url: string) => {
    setExternalActionUrl(url);
    try {
      if (window.top && window.top !== window) {
        window.top.location.href = url;
        return;
      }
      window.location.href = url;
    } catch {
      // Cross-origin frame block; fallback link banner remains visible
    }
  };

  const handleCheckout = async (tierOverride?: PaidBillingPlanId) => {
    if (busy) return;
    const tierToPurchase = tierOverride ?? selectedPaidTier;
    setSelectedPlanId(tierToPurchase);
    if (!isAuthenticated) {
      writePendingCheckoutIntent({
        planId: tierToPurchase,
        interval,
        rail: paymentRail,
      });
      onToast('Sign in to continue straight to checkout.', 'neutral');
      onClose();
      onOpenAuth();
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setExternalActionUrl(null);
    try {
      if (paymentRail === 'stripe') {
        const res = await createStripeCheckoutSession(interval, tierToPurchase);
        if (res.redirectedToPortal) {
          onToast('Opening Billing Portal to switch your plan.', 'neutral');
        }
        openCheckoutRedirect(res.url);
      } else {
        const res = await createRegionalCheckoutSession(paymentRail, interval, tierToPurchase);
        openCheckoutRedirect(res.url);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start checkout.';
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
      openCheckoutRedirect(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to open billing portal.';
      setErrorMsg(msg);
      onToast(msg, 'danger');
    } finally {
      setBusy(false);
    }
  };

  const primaryCtaLabel = () => {
    if (selectedPlanId === 'free') {
      return billingStatus.isPro ? 'Manage plan' : 'Continue on Free';
    }
    if (isCurrentActivePlan) return 'Active plan';
    if (!isAuthenticated) {
      return selectedPlanId === 'operator' ? 'Start Operator' : 'Start Pro';
    }
    return `Upgrade to ${activePlan.name} · ${displayAmount}`;
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: MOTION_EASE }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="forma-membership-title"
          className="fixed inset-0 z-50 w-screen h-screen overflow-y-auto bg-canvas text-ink forma-dot-canvas forma-scroll"
        >
          {/* Ambient Drifting Cobalt & Emerald Stage Backdrop */}
          <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden z-0">
            <div
              className="absolute -top-[18%] -left-[10%] w-[56vw] h-[56vw] max-w-[780px] max-h-[780px] rounded-full blur-[110px] forma-stage-drift-a"
              style={{
                background:
                  'radial-gradient(circle, var(--forma-chart-cobalt-halo) 0%, transparent 68%)',
              }}
            />
            <div
              className="absolute -bottom-[20%] -right-[10%] w-[54vw] h-[54vw] max-w-[760px] max-h-[760px] rounded-full blur-[115px] forma-stage-drift-b"
              style={{
                background:
                  'radial-gradient(circle, var(--forma-chart-emerald-halo) 0%, transparent 68%)',
              }}
            />
          </div>

          {/* Sticky Full-Bleed Top Bar */}
          <header className="sticky top-0 z-30 border-b border-rule bg-canvas/75 backdrop-blur-xl">
            <div className="mx-auto max-w-6xl px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <FormaMark className="w-5 h-5 text-accent shrink-0" />
                <span className="font-display text-sm font-semibold tracking-[0.06em] text-ink whitespace-nowrap">
                  FORMA
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted hidden sm:inline whitespace-nowrap">
                  Membership
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {lifecycle.canManagePortal && isAuthenticated && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={handlePortal}
                    className="whitespace-nowrap shrink-0"
                  >
                    Billing Portal
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  aria-label="Close membership screen"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rule bg-surface/80 px-3 text-xs font-medium text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <span className="hidden sm:inline font-mono text-[10px] text-ink-muted">Esc</span>
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </header>

          {/* Full-Width Editorial Stage */}
          <div className="relative z-10 mx-auto max-w-6xl px-5 sm:px-8 py-8 sm:py-12 pb-20 space-y-8 sm:space-y-10">
            {/* Hero Headline + Scarcity Meter */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, ease: MOTION_EASE }}
              className="flex flex-col items-center text-center space-y-4 max-w-2xl mx-auto"
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-accent">
                {cohort.isOpen
                  ? `${cohort.batchLabel} · ${cohort.remainingSeats}/${cohort.maxSeats} seats left`
                  : `${cohort.batchLabel} closed`}
              </p>
              <h2
                id="forma-membership-title"
                className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-semibold tracking-[-0.04em] text-ink leading-[1.03] text-balance"
              >
                Own your day.
              </h2>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed max-w-[46ch]">
                Replace four disconnected apps with one calm operating system. Lock your founding rate forever.
              </p>

              {/* Animated Cohort Scarcity Bar */}
              <div className="w-full max-w-md pt-1 space-y-2">
                <div className="h-2 w-full rounded-full bg-surface-muted overflow-hidden border border-rule">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(8, claimedPct)}%` }}
                    transition={{ duration: 0.9, delay: 0.15, ease: MOTION_EASE }}
                    className="h-full rounded-full forma-bar-shimmer"
                    style={{
                      background:
                        'linear-gradient(90deg, var(--forma-chart-cobalt) 0%, var(--forma-chart-emerald) 100%)',
                      boxShadow: '0 0 14px var(--forma-chart-cobalt-halo)',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-ink-muted tabular-nums">
                  <span>
                    {cohort.isOpen
                      ? `${claimedPct}% claimed${cohortDeadlineLabel ? ` · ends ${cohortDeadlineLabel}` : ''}`
                      : `Standard rate $${cohort.postCohortProMonthlyUsd}/mo`}
                  </span>
                  <span style={{ color: 'var(--forma-chart-emerald)' }}>
                    {lifecycle.state === 'trial_active' || lifecycle.state === 'trial_expiring'
                      ? `${billingStatus.trialDaysRemaining}d trial left`
                      : '7-day free trial'}
                  </span>
                </div>
              </div>
            </motion.div>

            {/* Centered Interval Toggle + 3-Plan Animated Switcher */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.08, ease: MOTION_EASE }}
              className="flex flex-col items-center gap-4"
            >
              <div
                className="relative inline-grid grid-cols-2 rounded-xl border border-rule bg-surface/85 backdrop-blur-md p-1"
                role="tablist"
                aria-label="Billing interval"
              >
                {(['monthly', 'yearly'] as const).map((opt) => {
                  const active = interval === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setInterval(opt)}
                      className={cn(
                        'relative z-10 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                        active ? 'text-accent-ink' : 'text-ink-muted hover:text-ink'
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="membership-interval-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 -z-10 rounded-lg bg-accent forma-cta-glow"
                        />
                      )}
                      {opt === 'monthly' ? 'Monthly' : `Annual · Save ${proSavingsPct}%`}
                    </button>
                  );
                })}
              </div>

              <div
                className="relative grid grid-cols-3 w-full max-w-xl rounded-2xl border border-rule bg-surface/75 backdrop-blur-md p-1.5 gap-1.5"
                role="tablist"
                aria-label="Choose plan"
              >
                {FORMA_PLANS.map((plan) => {
                  const selected = selectedPlanId === plan.id;
                  const priceMini =
                    plan.id === 'free'
                      ? '$0'
                      : plan.id === 'pro'
                      ? interval === 'yearly'
                        ? formatUsdAmount(proYearlyUsd)
                        : formatUsdAmount(proMonthlyUsd)
                      : interval === 'yearly'
                      ? formatUsdAmount(plan.yearlyPriceUsd)
                      : formatUsdAmount(plan.monthlyPriceUsd);
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => {
                        setSelectedPlanId(plan.id);
                        setErrorMsg(null);
                      }}
                      className={cn(
                        'relative z-10 flex flex-col items-center justify-center rounded-xl px-3 py-3 transition-colors cursor-pointer',
                        selected ? 'text-ink' : 'text-ink-muted hover:text-ink'
                      )}
                    >
                      {selected && (
                        <motion.span
                          layoutId="membership-plan-highlight"
                          transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                          className="absolute inset-0 -z-10 rounded-xl border border-accent/50 bg-surface"
                          style={{
                            boxShadow: '0 0 24px -8px var(--forma-chart-cobalt-halo)',
                          }}
                        />
                      )}
                      <span className="text-xs sm:text-sm font-semibold whitespace-nowrap">
                        {plan.name}
                      </span>
                      <span
                        className="mt-0.5 font-mono text-[11px] tabular-nums whitespace-nowrap"
                        style={
                          selected && plan.id !== 'free'
                            ? {
                                color:
                                  plan.id === 'operator'
                                    ? 'var(--forma-chart-emerald)'
                                    : 'var(--forma-chart-cobalt)',
                              }
                            : undefined
                        }
                      >
                        {priceMini}
                        {plan.id === 'free' ? '' : interval === 'yearly' ? '/yr' : '/mo'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>

            {/* 2-Column Kinetic Stage */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.14, ease: MOTION_EASE }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
            >
              {/* Left 7 Cols: Animated Active Plan Card w/ 1px Panning Glow Border */}
              <div
                className={cn(
                  'lg:col-span-7 rounded-[24px] p-[1px] transition-all duration-300',
                  isPaidSelected ? 'forma-glow-border' : 'bg-rule'
                )}
              >
                <div className="h-full rounded-[23px] bg-surface/95 backdrop-blur-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`${selectedPlanId}-${interval}`}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.24, ease: MOTION_EASE }}
                      className="space-y-6 flex-1 flex flex-col justify-between"
                    >
                      <div className="space-y-6">
                        <div className="flex flex-wrap items-end justify-between gap-4">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2.5">
                              <h3 className="font-display text-2xl sm:text-[1.7rem] font-semibold tracking-[-0.03em] text-ink">
                                FORMA {activePlan.name}
                              </h3>
                              {activePlan.badge && (
                                <span
                                  className="font-mono text-[10px] uppercase tracking-[0.1em] border rounded-md px-2 py-0.5 whitespace-nowrap"
                                  style={{
                                    borderColor:
                                      selectedPlanId === 'operator'
                                        ? 'var(--forma-emerald-border)'
                                        : 'var(--forma-cobalt-border)',
                                    color:
                                      selectedPlanId === 'operator'
                                        ? 'var(--forma-chart-emerald)'
                                        : 'var(--forma-chart-cobalt)',
                                  }}
                                >
                                  {activePlan.badge}
                                </span>
                              )}
                            </div>
                            <p className="mt-1.5 text-sm text-ink-secondary max-w-[40ch]">
                              {activePlan.tagline}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="flex items-baseline justify-end gap-1">
                              <span
                                className="font-display text-5xl font-semibold tracking-[-0.045em] text-ink tabular-nums leading-none"
                                style={
                                  selectedPlanId === 'operator'
                                    ? { color: 'var(--forma-chart-emerald)' }
                                    : selectedPlanId === 'pro'
                                    ? { color: 'var(--forma-chart-cobalt)' }
                                    : undefined
                                }
                              >
                                {displayAmount}
                              </span>
                              {isPaidSelected && (
                                <span className="text-xs text-ink-muted">
                                  /{interval === 'yearly' ? 'yr' : 'mo'}
                                </span>
                              )}
                            </div>
                            <p className="mt-1.5 text-xs text-ink-muted tabular-nums">
                              {displayMonthlyEq}
                              {isPaidSelected && interval === 'yearly' && activePlanSavingsPct > 0
                                ? ` · −${activePlanSavingsPct}%`
                                : ''}
                            </p>
                            {activeRegionalHint && (
                              <p className="mt-0.5 font-mono text-[10px] text-ink-muted tabular-nums">
                                {activeRegionalHint}
                              </p>
                            )}
                          </div>
                        </div>

                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-rule">
                          {activePlan.features.map((feat) => (
                            <li
                              key={feat.label}
                              className="flex items-start gap-2.5 text-xs sm:text-[13px] text-ink-secondary leading-snug"
                            >
                              <Check
                                className="w-4 h-4 mt-0.5 shrink-0"
                                style={{
                                  color: feat.highlight
                                    ? 'var(--forma-chart-emerald)'
                                    : 'var(--forma-chart-cobalt)',
                                }}
                              />
                              <span className={feat.highlight ? 'text-ink font-medium' : undefined}>
                                {feat.label}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="space-y-3 pt-4 border-t border-rule">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          {isPaidSelected ? (
                            <div
                              className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface-muted/50 p-0.5 self-start"
                              role="group"
                              aria-label="Payment method"
                            >
                              {(['stripe', 'paystack', 'flutterwave'] as const).map((rail) => {
                                const active = paymentRail === rail;
                                const label =
                                  rail === 'stripe'
                                    ? 'Card'
                                    : rail === 'paystack'
                                    ? 'Paystack'
                                    : 'Flutterwave';
                                return (
                                  <button
                                    key={rail}
                                    type="button"
                                    onClick={() => setPaymentRail(rail)}
                                    className={cn(
                                      'px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                                      active
                                        ? 'bg-surface text-ink border border-rule-strong'
                                        : 'text-ink-muted hover:text-ink'
                                    )}
                                  >
                                    {rail === 'stripe' && (
                                      <CreditCard className="w-3 h-3 inline mr-1 -mt-0.5" />
                                    )}
                                    {label}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-xs text-ink-muted">
                              Zero lock-in · Export anytime
                            </span>
                          )}

                          <Button
                            type="button"
                            variant={isPaidSelected ? 'default' : 'secondary'}
                            size="lg"
                            disabled={
                              busy ||
                              isCurrentActivePlan ||
                              (isPaidSelected && isAuthenticated && !railConfigured)
                            }
                            onClick={() => {
                              if (!isPaidSelected) {
                                if (billingStatus.isPro) {
                                  void handlePortal();
                                } else {
                                  onClose();
                                }
                                return;
                              }
                              void handleCheckout(selectedPaidTier);
                            }}
                            className={cn(
                              'whitespace-nowrap shrink-0',
                              isPaidSelected && !isCurrentActivePlan && 'forma-cta-glow'
                            )}
                          >
                            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                            {primaryCtaLabel()}
                            {!busy && !isCurrentActivePlan && <ArrowRight className="w-4 h-4" />}
                          </Button>
                        </div>

                        {isPaidSelected && isAuthenticated && !railConfigured && (
                          <p className="text-[11px] text-ink-muted">
                            Selected checkout rail is not configured on this server yet. Switch rail or contact support.
                          </p>
                        )}

                        {errorMsg && (
                          <div className="flex items-start gap-2 rounded-lg border border-danger/40 bg-surface-muted/60 px-3 py-2 text-xs text-ink">
                            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-danger" />
                            <span>{errorMsg}</span>
                          </div>
                        )}

                        {externalActionUrl && (
                          <div className="flex items-center justify-between gap-2 rounded-lg border border-rule bg-surface-muted/40 px-3 py-2 text-xs">
                            <span className="text-ink-secondary">Checkout opened in a new window.</span>
                            <a
                              href={externalActionUrl}
                              target="_top"
                              rel="noreferrer"
                              className="font-medium text-accent underline underline-offset-2 whitespace-nowrap shrink-0"
                            >
                              Open link
                            </a>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>

              {/* Right 5 Cols: Live Interactive Stack Savings Visualizer */}
              <div className="lg:col-span-5 rounded-[24px] border border-rule bg-surface/90 backdrop-blur-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    Stack Contrast
                  </p>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-display text-lg font-semibold tracking-[-0.02em] text-ink">
                      Replacing {stackSavings.replacedCount} of {OLD_STACK_COST_ITEMS.length} tools
                    </h3>
                    <motion.span
                      key={`${stackSavings.yearlySavingsUsd}-${selectedPlanId}-${interval}`}
                      initial={{ opacity: 0.4, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22 }}
                      className="font-display text-2xl font-semibold tracking-[-0.03em] tabular-nums whitespace-nowrap"
                      style={{ color: 'var(--forma-chart-emerald)' }}
                    >
                      Save ${stackSavings.yearlySavingsUsd}/yr
                    </motion.span>
                  </div>
                </div>

                {/* Animated Comparison Bars */}
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-ink-muted">Fragmented stack</span>
                      <span className="font-mono font-semibold text-ink-secondary">
                        ${stackSavings.legacyMonthlyUsd}/mo
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-full bg-surface-muted overflow-hidden">
                      <motion.div
                        animate={{ width: `${legacyBarWidthPct}%` }}
                        transition={{ duration: 0.35, ease: MOTION_EASE }}
                        className="h-full rounded-full"
                        style={{
                          background: 'color-mix(in srgb, var(--forma-chart-rose) 62%, var(--forma-surface-muted))',
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-medium text-ink">FORMA {activePlan.name}</span>
                      <span
                        className="font-mono font-semibold"
                        style={{
                          color:
                            selectedPlanId === 'operator'
                              ? 'var(--forma-chart-emerald)'
                              : 'var(--forma-chart-cobalt)',
                        }}
                      >
                        ${effectiveMonthlyForSlider.toFixed(2).replace(/\.00$/, '')}/mo
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-full bg-surface-muted overflow-hidden">
                      <motion.div
                        animate={{ width: `${formaBarWidthPct}%` }}
                        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                        className="h-full rounded-full forma-bar-shimmer"
                        style={{
                          background:
                            'linear-gradient(90deg, var(--forma-chart-cobalt) 0%, var(--forma-chart-emerald) 100%)',
                          boxShadow: '0 0 14px var(--forma-chart-cobalt-halo)',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Live Tool Slider */}
                <div className="space-y-3 pt-2 border-t border-rule">
                  <div className="flex items-center justify-between text-[11px] font-mono text-ink-muted tabular-nums">
                    <span>Drag tools replaced</span>
                    <span>{replacedToolsCount} / {OLD_STACK_COST_ITEMS.length}</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={OLD_STACK_COST_ITEMS.length}
                    step={1}
                    value={replacedToolsCount}
                    onChange={(e) => setReplacedToolsCount(Number(e.target.value))}
                    aria-label="Number of productivity apps replaced by FORMA"
                    className="w-full accent-[var(--forma-chart-cobalt)] cursor-pointer h-2"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {OLD_STACK_COST_ITEMS.map((item, idx) => {
                      const included = idx < replacedToolsCount;
                      return (
                        <span
                          key={item.tool}
                          className={cn(
                            'font-mono text-[10px] px-2 py-1 rounded-md border tabular-nums transition-all duration-200 whitespace-nowrap',
                            included
                              ? 'border-[var(--forma-cobalt-border)] bg-[var(--forma-chart-cobalt-soft)] text-ink'
                              : 'border-rule bg-surface-muted/35 text-ink-muted opacity-55'
                          )}
                        >
                          {item.tool} ${item.monthlyUsd}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>

            {/* 4 Signature Feature Micro-Tiles */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.2, ease: MOTION_EASE }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {SIGNATURE_TILES.map((tile) => {
                  const Icon = tile.icon;
                  const active = tile.id === activeTileId;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      onClick={() => setActiveTileId(tile.id)}
                      className={cn(
                        'relative flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-colors cursor-pointer overflow-hidden',
                        active
                          ? 'border-[var(--forma-cobalt-border)] bg-surface text-ink'
                          : 'border-rule bg-surface/65 text-ink-muted hover:text-ink hover:bg-surface'
                      )}
                      style={
                        active
                          ? { boxShadow: '0 0 22px -12px var(--forma-chart-cobalt-halo)' }
                          : undefined
                      }
                    >
                      {active && (
                        <motion.span
                          layoutId="membership-tile-glow"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          aria-hidden="true"
                          className="absolute inset-x-0 top-0 h-[2px]"
                          style={{
                            background:
                              'linear-gradient(90deg, var(--forma-chart-cobalt), var(--forma-chart-emerald))',
                          }}
                        />
                      )}
                      <div className="flex w-full items-center justify-between gap-2">
                        <Icon
                          className="w-4 h-4 shrink-0"
                          style={
                            active
                              ? {
                                  color:
                                    tile.tier === 'Operator'
                                      ? 'var(--forma-chart-emerald)'
                                      : 'var(--forma-chart-cobalt)',
                                }
                              : undefined
                          }
                        />
                        <span className="font-mono text-[9px] uppercase tracking-[0.1em] opacity-80">
                          {tile.tier}
                        </span>
                      </div>
                      <span className="text-xs font-semibold leading-tight">{tile.title}</span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-rule bg-surface/75 backdrop-blur-md px-4 py-3">
                <AnimatePresence mode="wait">
                  <motion.p
                    key={activeTile.id}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    transition={{ duration: 0.18 }}
                    className="text-xs sm:text-sm text-ink-secondary text-center"
                  >
                    <span className="font-medium text-ink">{activeTile.title}:</span>{' '}
                    {activeTile.preview}
                  </motion.p>
                </AnimatePresence>
              </div>
            </motion.div>

            {/* Collapsed Full Feature Comparison Drawer */}
            <div className="rounded-2xl border border-rule bg-surface/80 backdrop-blur-md px-5 sm:px-6 py-3">
              <button
                type="button"
                onClick={() => setShowCompare((v) => !v)}
                className="flex w-full items-center justify-between gap-2 text-xs sm:text-sm font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer py-1.5"
              >
                <span>Compare all features</span>
                <ChevronDown
                  className={cn('w-4 h-4 transition-transform duration-200', showCompare && 'rotate-180')}
                />
              </button>

              <AnimatePresence initial={false}>
                {showCompare && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.24, ease: MOTION_EASE }}
                    className="overflow-hidden"
                  >
                    <div className="pt-3 pb-2 divide-y divide-rule text-xs sm:text-[13px]">
                      <div className="grid grid-cols-[1fr_50px_50px_68px] pb-2 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                        <span>Capability</span>
                        <span className="text-center">Free</span>
                        <span className="text-center">Pro</span>
                        <span className="text-center">Operator</span>
                      </div>
                      {PLAN_COMPARISON_ROWS.map((row) => (
                        <div
                          key={row.label}
                          className="grid grid-cols-[1fr_50px_50px_68px] items-center py-2.5 gap-2"
                        >
                          <span className="text-ink-secondary leading-snug">{row.label}</span>
                          <span className="flex justify-center">
                            {row.includedInFree ? (
                              <Check className="w-3.5 h-3.5 text-ink" />
                            ) : (
                              <span className="text-ink-muted/40">—</span>
                            )}
                          </span>
                          <span className="flex justify-center">
                            {row.includedInPro ? (
                              <Check
                                className="w-3.5 h-3.5"
                                style={{ color: 'var(--forma-chart-cobalt)' }}
                              />
                            ) : (
                              <span className="text-ink-muted/40">—</span>
                            )}
                          </span>
                          <span className="flex justify-center">
                            {row.includedInOperator ? (
                              <Check
                                className="w-3.5 h-3.5"
                                style={{ color: 'var(--forma-chart-emerald)' }}
                              />
                            ) : (
                              <span className="text-ink-muted/40">—</span>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
