import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CreditCard,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Sparkles,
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
  const [roiPlanId, setRoiPlanId] = useState<PaidBillingPlanId>(
    billingStatus.planTier === 'operator' ? 'operator' : 'pro'
  );
  const [paymentRail, setPaymentRail] = useState<BillingPaymentRail>('stripe');
  const [replacedToolsCount, setReplacedToolsCount] = useState(4);
  const [busyTier, setBusyTier] = useState<BillingPlanId | 'portal' | null>(null);
  const [externalActionUrl, setExternalActionUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const busy = busyTier !== null;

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

  const operatorPlan = FORMA_PLANS.find((p) => p.id === 'operator') ?? FORMA_PLANS[2];
  const roiMonthlyEquivalent =
    roiPlanId === 'operator'
      ? interval === 'yearly'
        ? operatorPlan.yearlyPriceUsd / 12
        : operatorPlan.monthlyPriceUsd
      : interval === 'yearly'
      ? proYearlyUsd / 12
      : proMonthlyUsd;

  const stackSavings = calculateStackSavings(replacedToolsCount, roiMonthlyEquivalent);
  const formaBarWidthPct =
    stackSavings.legacyMonthlyUsd > 0
      ? Math.min(
          100,
          Math.max(6, (roiMonthlyEquivalent / stackSavings.legacyMonthlyUsd) * 100)
        )
      : 0;

  const isStripePriceConfigured = (tier: PaidBillingPlanId): boolean =>
    tier === 'operator'
      ? interval === 'yearly'
        ? Boolean(billingConfig?.operatorYearlyConfigured)
        : Boolean(billingConfig?.operatorMonthlyConfigured)
      : interval === 'yearly'
      ? Boolean(billingConfig?.yearlyConfigured)
      : Boolean(billingConfig?.monthlyConfigured);

  const isRailConfiguredForTier = (tier: PaidBillingPlanId): boolean =>
    paymentRail === 'stripe'
      ? Boolean(billingConfig?.stripeConfigured && isStripePriceConfigured(tier))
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

  const claimedPct =
    cohort.maxSeats > 0
      ? Math.min(100, Math.round((cohort.claimedSeats / cohort.maxSeats) * 100))
      : 0;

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

  const handleCheckout = async (tierToPurchase: PaidBillingPlanId) => {
    if (busy) return;
    setRoiPlanId(tierToPurchase);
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
    setBusyTier(tierToPurchase);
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
      setBusyTier(null);
    }
  };

  const handlePortal = async () => {
    if (busy) return;
    setBusyTier('portal');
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
      setBusyTier(null);
    }
  };

  const anyPaidRailUnconfigured =
    isAuthenticated && (!isRailConfiguredForTier('pro') || !isRailConfiguredForTier('operator'));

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
          <header className="sticky top-0 z-30 border-b border-rule bg-canvas/80 backdrop-blur-xl">
            <div className="mx-auto max-w-6xl px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <FormaMark className="w-5 h-5 text-accent shrink-0" />
                <span className="font-display text-sm font-semibold tracking-[0.06em] text-ink whitespace-nowrap">
                  FORMA
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted hidden sm:inline whitespace-nowrap">
                  · Membership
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
                    {busyTier === 'portal' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ExternalLink className="w-3.5 h-3.5" />
                    )}
                    Billing Portal
                  </Button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  aria-label="Close membership screen"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rule bg-surface/85 px-3 text-xs font-medium text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <span className="hidden sm:inline font-mono text-[10px] text-ink-muted">Esc</span>
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </header>

          {/* Full-Width Executive Stage */}
          <div className="relative z-10 mx-auto max-w-6xl px-5 sm:px-8 py-8 sm:py-11 pb-20 space-y-8">
            {/* Hero Headline + Cohort Scarcity */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, ease: MOTION_EASE }}
              className="flex flex-col items-center text-center space-y-3.5 max-w-2xl mx-auto"
            >
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent tabular-nums">
                {cohort.isOpen
                  ? `${cohort.batchLabel} · ${cohort.remainingSeats}/${cohort.maxSeats} seats left · Locks forever`
                  : `${cohort.batchLabel} closed`}
              </p>
              <h2
                id="forma-membership-title"
                className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.04em] text-ink leading-[1.04] text-balance"
              >
                Four apps replaced. One calm command center.
              </h2>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed max-w-[50ch]">
                Replace Notion, Motion, TickTick, and your CRM for{' '}
                <strong className="text-ink font-semibold tabular-nums">
                  ${proMonthlyUsd}/mo
                </strong>
                . Keep every note free forever if you step down.
              </p>

              {/* Animated Cohort Scarcity Bar */}
              <div className="w-full max-w-md pt-1 space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden border border-rule">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(8, claimedPct)}%` }}
                    transition={{ duration: 0.85, delay: 0.12, ease: MOTION_EASE }}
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
                      : '7-day cardless Pro trial'}
                  </span>
                </div>
              </div>
            </motion.div>

            {/* Billing Interval + Checkout Rail Bar */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: 0.06, ease: MOTION_EASE }}
              className="flex flex-wrap items-center justify-center gap-3 sm:gap-4"
            >
              <div
                className="relative inline-grid grid-cols-2 rounded-xl border border-rule bg-surface/90 backdrop-blur-md p-1"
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
                        'relative z-10 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums',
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
                className="inline-flex items-center gap-1 rounded-xl border border-rule bg-surface/90 backdrop-blur-md p-1"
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
                      onClick={() => {
                        setPaymentRail(rail);
                        setErrorMsg(null);
                      }}
                      className={cn(
                        'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5',
                        active
                          ? 'bg-canvas text-ink border border-rule-strong'
                          : 'text-ink-muted hover:text-ink'
                      )}
                    >
                      {rail === 'stripe' && <CreditCard className="w-3.5 h-3.5 shrink-0" />}
                      {label}
                    </button>
                  );
                })}
              </div>
            </motion.div>

            {/* Side-by-Side 3-Plan Comparison Grid */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.1, ease: MOTION_EASE }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch"
            >
              {FORMA_PLANS.map((plan) => {
                const isFree = plan.id === 'free';
                const isPro = plan.id === 'pro';
                const isOperator = plan.id === 'operator';
                const monthlyUsd = isFree
                  ? 0
                  : isPro
                  ? proMonthlyUsd
                  : plan.monthlyPriceUsd;
                const yearlyUsd = isFree
                  ? 0
                  : isPro
                  ? proYearlyUsd
                  : plan.yearlyPriceUsd;
                const amountUsd = interval === 'yearly' ? yearlyUsd : monthlyUsd;
                const effectiveMonthly =
                  isFree ? 0 : interval === 'yearly' ? yearlyUsd / 12 : monthlyUsd;
                const dailyCents = Math.max(1, Math.round((effectiveMonthly / 30) * 100));
                const dailyLabel = `$${(dailyCents / 100).toFixed(2)}/day`;
                const savingsPct = calculateYearlySavingsPercent(monthlyUsd, yearlyUsd);
                const regionalHint = !isFree
                  ? formatRegionalPriceHint(currencyCode, interval, isOperator ? 'operator' : 'pro')
                  : null;

                const isCurrentActive =
                  (isFree && !billingStatus.isPro) ||
                  (billingStatus.isPro &&
                    billingStatus.planTier === plan.id &&
                    billingStatus.planInterval === interval);

                const railReady = isFree
                  ? true
                  : !isAuthenticated || isRailConfiguredForTier(isOperator ? 'operator' : 'pro');

                const audienceLabel = isFree
                  ? 'Personal OS · Calm organization'
                  : isPro
                  ? 'Builders & focused operators'
                  : 'Founders, freelancers & agencies';

                const buttonLabel = (() => {
                  if (isFree) {
                    return billingStatus.isPro ? 'Manage plan' : 'Continue on Free';
                  }
                  if (isCurrentActive) return 'Active plan';
                  if (!isAuthenticated) {
                    return isOperator ? 'Start Operator' : 'Start Pro';
                  }
                  return `Upgrade to ${plan.name} · ${formatUsdAmount(amountUsd)}`;
                })();

                const cardInner = (
                  <div
                    className={cn(
                      'h-full rounded-[23px] p-6 sm:p-7 flex flex-col justify-between gap-6 backdrop-blur-xl',
                      isPro ? 'bg-surface' : 'bg-surface/92'
                    )}
                    style={
                      isPro
                        ? {
                            backgroundImage:
                              'radial-gradient(85% 90% at 90% 0%, var(--forma-chart-cobalt-soft), transparent 65%)',
                          }
                        : isOperator
                        ? {
                            backgroundImage:
                              'radial-gradient(85% 90% at 90% 0%, var(--forma-chart-emerald-soft), transparent 65%)',
                          }
                        : undefined
                    }
                  >
                    <div className="space-y-5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                            {audienceLabel}
                          </span>
                          {plan.badge && (
                            <span
                              className="font-mono text-[10px] uppercase tracking-[0.14em] font-semibold whitespace-nowrap shrink-0"
                              style={{
                                color: isOperator
                                  ? 'var(--forma-chart-emerald)'
                                  : 'var(--forma-chart-cobalt)',
                              }}
                            >
                              {plan.badge}
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-2xl font-semibold tracking-[-0.03em] text-ink">
                          FORMA {plan.name}
                        </h3>
                        <p className="text-xs sm:text-[13px] text-ink-secondary leading-snug">
                          {plan.tagline}
                        </p>
                      </div>

                      {/* Price Display with Daily Cost Anchor */}
                      <div className="pt-4 border-t border-rule">
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-1.5">
                            <span
                              className="font-display text-4xl sm:text-[2.6rem] font-semibold tracking-[-0.045em] tabular-nums leading-none"
                              style={
                                isOperator
                                  ? { color: 'var(--forma-chart-emerald)' }
                                  : isPro
                                  ? { color: 'var(--forma-chart-cobalt)' }
                                  : undefined
                              }
                            >
                              {isFree ? '$0' : formatUsdAmount(amountUsd)}
                            </span>
                            {!isFree && (
                              <span className="text-xs text-ink-muted">
                                /{interval === 'yearly' ? 'yr' : 'mo'}
                              </span>
                            )}
                          </div>
                          {!isFree ? (
                            <span className="font-mono text-[11px] font-medium text-ink-secondary tabular-nums whitespace-nowrap">
                              {dailyLabel}
                            </span>
                          ) : (
                            <span className="font-mono text-[11px] text-ink-muted whitespace-nowrap">
                              No card needed
                            </span>
                          )}
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-ink-muted tabular-nums">
                          <span>
                            {isFree
                              ? `${plan.monthlyAiRuns} AI runs/mo · Forever free`
                              : interval === 'yearly'
                              ? `$${effectiveMonthly.toFixed(2)}/mo · save ${savingsPct}%`
                              : `${plan.monthlyAiRuns.toLocaleString()} AI runs/mo · cancel anytime`}
                          </span>
                          {isPro && cohort.isOpen && (
                            <span className="line-through opacity-75">
                              ${interval === 'yearly' ? '109/yr' : `${cohort.postCohortProMonthlyUsd}/mo`}
                            </span>
                          )}
                        </div>

                        {regionalHint && (
                          <p className="mt-1 font-mono text-[10px] text-ink-muted tabular-nums">
                            {regionalHint}
                          </p>
                        )}
                      </div>

                      {/* Concrete Feature List */}
                      <ul className="space-y-2.5 pt-4 border-t border-rule">
                        {plan.features.map((feat) => (
                          <li
                            key={feat.label}
                            className="flex items-start gap-2.5 text-xs sm:text-[13px] text-ink-secondary leading-snug"
                          >
                            <Check
                              className="w-4 h-4 mt-0.5 shrink-0"
                              style={{
                                color: isOperator
                                  ? 'var(--forma-chart-emerald)'
                                  : isPro
                                  ? 'var(--forma-chart-cobalt)'
                                  : 'var(--forma-ink-muted)',
                              }}
                            />
                            <span className={feat.highlight ? 'text-ink font-medium' : undefined}>
                              {feat.label}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Direct 1-Click Action Inside Card */}
                    <div className="pt-4 border-t border-rule">
                      <Button
                        type="button"
                        variant={isPro ? 'default' : isOperator ? 'outline' : 'secondary'}
                        size="lg"
                        disabled={busy || isCurrentActive || !railReady}
                        onClick={() => {
                          if (isFree) {
                            if (billingStatus.isPro) {
                              void handlePortal();
                            } else {
                              onClose();
                            }
                            return;
                          }
                          void handleCheckout(isOperator ? 'operator' : 'pro');
                        }}
                        className={cn(
                          'w-full justify-center whitespace-nowrap',
                          isPro && !isCurrentActive && 'forma-cta-glow',
                          isOperator &&
                            !isCurrentActive &&
                            'border-[var(--forma-emerald-border)] text-ink hover:bg-[var(--forma-chart-emerald-soft)]'
                        )}
                      >
                        {busyTier === plan.id && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>{buttonLabel}</span>
                        {busyTier !== plan.id && !isCurrentActive && (
                          <ArrowRight className="w-4 h-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                );

                if (isPro) {
                  return (
                    <div
                      key={plan.id}
                      className="rounded-[24px] p-[1.5px] forma-glow-border"
                      style={{
                        boxShadow: '0 22px 54px -26px var(--forma-chart-cobalt-halo)',
                      }}
                    >
                      {cardInner}
                    </div>
                  );
                }

                return (
                  <div
                    key={plan.id}
                    className={cn(
                      'rounded-[24px] border overflow-hidden',
                      isOperator
                        ? 'border-[var(--forma-emerald-border)]'
                        : 'border-rule'
                    )}
                    style={
                      isOperator
                        ? { boxShadow: '0 18px 46px -28px var(--forma-chart-emerald-halo)' }
                        : undefined
                    }
                  >
                    {cardInner}
                  </div>
                );
              })}
            </motion.div>

            {/* Checkout Feedback Notices (only shown when relevant) */}
            {(errorMsg || externalActionUrl || anyPaidRailUnconfigured) && (
              <div className="space-y-2.5 max-w-3xl mx-auto">
                {anyPaidRailUnconfigured && (
                  <p className="text-center text-xs text-ink-muted">
                    One or more tiers on this payment rail are not configured yet on this server. Try Card, Paystack, or Flutterwave above.
                  </p>
                )}
                {errorMsg && (
                  <div className="flex items-start gap-2 rounded-xl border border-danger/40 bg-surface px-4 py-2.5 text-xs text-ink">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-danger" />
                    <span>{errorMsg}</span>
                  </div>
                )}
                {externalActionUrl && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-rule bg-surface px-4 py-2.5 text-xs">
                    <span className="text-ink-secondary">Checkout opened in a new window.</span>
                    <a
                      href={externalActionUrl}
                      target="_top"
                      rel="noreferrer"
                      className="font-medium text-accent underline underline-offset-2 whitespace-nowrap shrink-0"
                    >
                      Open checkout link
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* Zero-Risk Trust Strip */}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 py-2 border-y border-rule text-[11px] font-mono text-ink-muted text-center">
              <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                <ShieldCheck className="w-3.5 h-3.5 text-accent shrink-0" />
                7-day cardless Pro trial
              </span>
              <span aria-hidden="true">·</span>
              <span>Founding rate locked forever</span>
              <span aria-hidden="true">·</span>
              <span>Cancel in 1 click</span>
              <span aria-hidden="true">·</span>
              <span>Full JSON, CSV &amp; Markdown export anytime</span>
            </div>

            {/* Bottom Executive Justification: Stack ROI Calculator + Concise Capability Matrix */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left 5 Cols: Interactive Stack Contrast & ROI */}
              <div className="lg:col-span-5 rounded-2xl border border-rule bg-surface/92 backdrop-blur-xl p-6 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                      Before vs. After FORMA
                    </p>
                    <div className="inline-flex items-center gap-1 text-[11px] font-mono">
                      {(['pro', 'operator'] as const).map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => setRoiPlanId(tier)}
                          className={cn(
                            'px-2 py-0.5 rounded-md border capitalize cursor-pointer transition-colors',
                            roiPlanId === tier
                              ? 'border-[var(--forma-cobalt-border)] bg-[var(--forma-chart-cobalt-soft)] text-ink'
                              : 'border-transparent text-ink-muted hover:text-ink'
                          )}
                        >
                          {tier}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-display text-lg font-semibold tracking-[-0.02em] text-ink">
                      Replacing {stackSavings.replacedCount} of {OLD_STACK_COST_ITEMS.length} apps
                    </h3>
                    <motion.span
                      key={`${stackSavings.yearlySavingsUsd}-${roiPlanId}-${interval}`}
                      initial={{ opacity: 0.4, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      className="font-display text-2xl font-semibold tracking-[-0.03em] tabular-nums whitespace-nowrap"
                      style={{ color: 'var(--forma-chart-emerald)' }}
                    >
                      Save ${stackSavings.yearlySavingsUsd}/yr
                    </motion.span>
                  </div>
                </div>

                <div className="space-y-3.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-ink-muted">Legacy 4-app stack</span>
                      <span className="font-mono font-semibold text-ink-secondary">
                        ${stackSavings.legacyMonthlyUsd}/mo
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-surface-muted overflow-hidden">
                      <div
                        className="h-full w-full rounded-full"
                        style={{
                          background:
                            'color-mix(in srgb, var(--forma-chart-rose) 62%, var(--forma-surface-muted))',
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-medium text-ink">
                        FORMA {roiPlanId === 'operator' ? 'Operator' : 'Pro'}
                      </span>
                      <span
                        className="font-mono font-semibold"
                        style={{
                          color:
                            roiPlanId === 'operator'
                              ? 'var(--forma-chart-emerald)'
                              : 'var(--forma-chart-cobalt)',
                        }}
                      >
                        ${roiMonthlyEquivalent.toFixed(2)}/mo
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-surface-muted overflow-hidden">
                      <motion.div
                        animate={{ width: `${formaBarWidthPct}%` }}
                        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                        className="h-full rounded-full forma-bar-shimmer"
                        style={{
                          background:
                            'linear-gradient(90deg, var(--forma-chart-cobalt) 0%, var(--forma-chart-emerald) 100%)',
                          boxShadow: '0 0 12px var(--forma-chart-cobalt-halo)',
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-rule">
                  <div className="flex items-center justify-between text-[11px] font-mono text-ink-muted tabular-nums">
                    <span>Tools replaced</span>
                    <span>
                      {replacedToolsCount} / {OLD_STACK_COST_ITEMS.length}
                    </span>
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
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums">
                    {OLD_STACK_COST_ITEMS.map((item, idx) => {
                      const included = idx < replacedToolsCount;
                      return (
                        <span
                          key={item.tool}
                          className={cn(
                            'transition-opacity',
                            included ? 'text-ink-secondary line-through' : 'text-ink-muted opacity-40'
                          )}
                        >
                          {item.tool} ${item.monthlyUsd}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right 7 Cols: Concise Always-Visible Capability Matrix */}
              <div className="lg:col-span-7 rounded-2xl border border-rule bg-surface/92 backdrop-blur-xl p-6 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                      Plan Matrix
                    </p>
                    <h3 className="mt-0.5 font-display text-lg font-semibold tracking-[-0.02em] text-ink">
                      What unlocks at each tier
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-accent">
                    <Sparkles className="w-3.5 h-3.5" />
                    12 → 250 → 1,000 AI runs/mo
                  </span>
                </div>

                <div className="divide-y divide-rule text-xs">
                  <div className="grid grid-cols-[1fr_48px_48px_64px] pb-2 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                    <span>Capability</span>
                    <span className="text-center">Free</span>
                    <span className="text-center">Pro</span>
                    <span className="text-center">Operator</span>
                  </div>
                  {PLAN_COMPARISON_ROWS.map((row) => (
                    <div
                      key={row.label}
                      className="grid grid-cols-[1fr_48px_48px_64px] items-center py-2.5 gap-2"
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
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
