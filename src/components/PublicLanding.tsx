import { useCallback, useEffect, useRef, useState } from 'react';
import { MotionConfig, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ShieldCheck,
  X,
} from 'lucide-react';
import { FormaMark } from './FormaMark';
import { playTactileClick, useDocumentScrollLock } from './MotionPrimitives';
import {
  readHomeScreenPromptSeen,
  writeHomeScreenPromptSeen,
} from '../lib/osLocalStore';
import { AddToHomeScreenModal } from './AddToHomeScreenModal';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  BillingInterval,
  BillingPaymentRail,
  calculateYearlySavingsPercent,
  computeFoundingCohortSnapshot,
  formatCohortDeadlineShort,
  FORMA_PLANS,
  OLD_STACK_TOTAL_MONTHLY_USD,
  PaidBillingPlanId,
  PLAN_COMPARISON_ROWS,
} from '../core/billingPlans';
import type { BillingConfigResponse } from '../lib/billingClient';
import { cn } from '../lib/utils';
import { triggerPlaygroundStagger } from '../lib/landingChoreography';
import { LandingStory } from './landing/LandingStory';
import { ScopeReceipt } from './landing/ScopeReceipt';

export interface PublicLandingProps {
  isAuthenticated: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onEnterPreview: () => void;
  onEnterWorkspace: () => void;
  onEnterOnboardingInterview?: () => void;
  billingConfig?: BillingConfigResponse | null;
  onInstantUpgrade?: (opts: {
    planId: PaidBillingPlanId;
    interval: BillingInterval;
    rail?: BillingPaymentRail;
  }) => void;
  upgradingPlanId?: PaidBillingPlanId | null;
}

const CTA_GRID_COLS = 12;
const CTA_GRID_ROWS = 4;
const CTA_GRID_CELLS = Array.from({ length: CTA_GRID_COLS * CTA_GRID_ROWS }, (_, i) => i);

export function PublicLanding({
  isAuthenticated,
  onOpenAuth,
  onEnterPreview,
  onEnterWorkspace,
  onEnterOnboardingInterview,
  billingConfig,
  onInstantUpgrade,
  upgradingPlanId,
}: PublicLandingProps) {
  const reduced = Boolean(useReducedMotion());

  const cohort = billingConfig?.cohort ?? computeFoundingCohortSnapshot();
  const cohortDeadlineLabel = formatCohortDeadlineShort(cohort.deadlineIso);
  const cohortStatusLine = cohort.isOpen
    ? `${cohort.batchLabel} · ${cohort.remainingSeats}/${cohort.maxSeats} seats left${
        cohortDeadlineLabel ? ` · ends ${cohortDeadlineLabel}` : ''
      } · $${cohort.activeProMonthlyUsd}/mo locked`
    : `${cohort.batchLabel} closed · Standard Pro $${cohort.activeProMonthlyUsd}/mo`;

  const [plansOpen, setPlansOpen] = useState(false);
  const [plansInterval, setPlansInterval] = useState<BillingInterval>('yearly');
  const [pendingAction, setPendingAction] = useState<'build' | 'preview' | null>(null);
  const [launchingCta, setLaunchingCta] = useState(false);

  const { isInstalled } = usePWAInstall();
  useDocumentScrollLock(plansOpen || pendingAction !== null);

  const ctaGridRef = useRef<HTMLDivElement | null>(null);
  const ctaGridCancelRef = useRef<(() => void) | null>(null);

  const comparisonRows = [
    { capability: 'Hours left', forma: 'On each client card', legacyStack: 'Added up at month end' },
    { capability: 'Nearing the limit', forma: 'Warning from 80%', legacyStack: 'Noticed afterwards' },
    { capability: 'Telling the client', forma: 'Copy a ready-written note', legacyStack: 'Written from scratch' },
    { capability: 'Planning today', forma: 'Three moves, then stop', legacyStack: 'An endless list' },
  ];

  useEffect(() => () => ctaGridCancelRef.current?.(), []);

  useEffect(() => {
    if (!plansOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPlansOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [plansOpen]);

  const triggerClick = useCallback(() => playTactileClick(), []);

  const proceedToDestination = useCallback(
    (action: 'build' | 'preview') => {
      if (launchingCta) return;
      setLaunchingCta(true);
      if (action === 'preview') {
        onEnterPreview();
      } else if (isAuthenticated) {
        onEnterWorkspace();
      } else if (onEnterOnboardingInterview) {
        onEnterOnboardingInterview();
      } else {
        onEnterPreview();
      }
    },
    [launchingCta, isAuthenticated, onEnterWorkspace, onEnterOnboardingInterview, onEnterPreview]
  );

  const requestExitWithInstallGuide = useCallback(
    (action: 'build' | 'preview') => {
      if (launchingCta || pendingAction) return;
      triggerClick();
      if (!isInstalled && !readHomeScreenPromptSeen()) {
        setPendingAction(action);
        return;
      }
      proceedToDestination(action);
    },
    [launchingCta, pendingAction, triggerClick, isInstalled, proceedToDestination]
  );

  const handleBuildRhythm = useCallback(() => {
    requestExitWithInstallGuide('build');
  }, [requestExitWithInstallGuide]);

  const handleTryPreview = useCallback(() => {
    requestExitWithInstallGuide('preview');
  }, [requestExitWithInstallGuide]);

  const handleCompleteInstallGuide = useCallback(() => {
    const nextAction = pendingAction ?? 'build';
    writeHomeScreenPromptSeen();
    setPendingAction(null);
    proceedToDestination(nextAction);
  }, [pendingAction, proceedToDestination]);

  const scrollToSection = useCallback(
    (id: string) => {
      triggerClick();
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [triggerClick]
  );

  const triggerCtaWave = useCallback(
    (idx: number) => {
      if (reduced) return;
      ctaGridCancelRef.current?.();
      ctaGridCancelRef.current = triggerPlaygroundStagger(
        ctaGridRef.current,
        idx,
        CTA_GRID_COLS,
        CTA_GRID_ROWS,
        'focus_ripple'
      );
    },
    [reduced]
  );

  const proSavingsPct = calculateYearlySavingsPercent(
    cohort.activeProMonthlyUsd,
    cohort.activeProYearlyUsd
  );

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="top"
        className="relative min-h-screen w-full overflow-x-clip bg-[#0C0C0E] text-[#F2EFE9] selection:bg-[#3B82F6]/30 selection:text-white"
      >
        {/* Calibrated Obsidian Studio Spotlight (Static compositor gradient) */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0"
          style={{
            background:
              'radial-gradient(56% 48% at 62% 38%, rgba(255, 255, 255, 0.045) 0%, rgba(12, 12, 14, 0) 72%), radial-gradient(42% 36% at 24% 72%, rgba(59, 130, 246, 0.03) 0%, transparent 72%)',
          }}
        />

        {/* Strict 3-Zone Top Bar (Opaque dark matte — zero backdrop-blur over WebGL) */}
        <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0C0C0E]/[0.96]">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex items-center gap-2.5 shrink-0 whitespace-nowrap"
            >
              <FormaMark variant="chrome" isDark className="w-5 h-5" />
              <span className="font-display text-sm font-medium tracking-[0.16em] text-[#F2EFE9]">
                FORMA
              </span>
            </a>

            <nav
              aria-label="Landing sections"
              className="hidden md:flex items-center gap-7 text-xs font-medium text-[#8A8882]"
            >
              {[
                { id: 'chapters', label: 'How it works' },
                { id: 'comparison', label: 'Comparison' },
                { id: 'plans', label: 'Plans' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className="hover:text-[#F2EFE9] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="shrink-0">
              <button
                type="button"
                onClick={handleBuildRhythm}
                disabled={launchingCta}
                className="h-9 px-4 bg-[#F2EFE9] text-[#0C0C0E] hover:bg-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-60"
              >
                <span>{isAuthenticated ? 'Open OS' : 'Start Cardless Trial'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </header>

        <LandingStory
          reducedMotion={reduced}
          hero={
            <div className="space-y-6">
              <h1 className="font-display text-[clamp(2.6rem,4.8vw,4.25rem)] font-medium tracking-[-0.04em] leading-[0.98] text-balance">
                Stop doing unpaid work for your retainer clients.
              </h1>
              <p className="text-base sm:text-lg text-[#9B9992] leading-relaxed max-w-md">
                For freelance web designers and developers. Log hours against each monthly retainer, see the limit coming, and pick your three moves for today.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleBuildRhythm}
                  disabled={launchingCta}
                  className="min-h-[46px] px-6 bg-[#3B82F6] hover:bg-[#2563EB] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <span>Start 7-Day Cardless Trial</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleTryPreview}
                  className="min-h-[46px] px-5 border border-white/18 hover:border-white/40 text-sm font-medium cursor-pointer transition-colors whitespace-nowrap"
                >
                  Open Live Preview
                </button>
                {!isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerClick();
                      onOpenAuth();
                    }}
                    className="text-xs font-medium text-[#8A8882] hover:text-[#F2EFE9] hover:underline underline-offset-4 cursor-pointer px-1"
                  >
                    Sign in
                  </button>
                )}
              </div>
            </div>
          }
        />

        <ScopeReceipt />

        {/* POST-HARDWARE SECTIONS: MODULES, COMPARISON & PLANS */}
        <section className="relative z-30 border-t border-white/10 bg-[#0C0C0E] py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 space-y-24">
            {/* Modules & Stack Comparison 2-Column Balance */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-start">
              {/* Stack Comparison Ledger */}
              <div id="comparison" className="lg:col-span-12 space-y-6">
                <div className="space-y-3">
                                    <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.035em] text-[#F2EFE9] leading-[1.05]">
                    What changes on a retainer.
                  </h2>
                  <p className="text-sm text-[#9B9992] leading-relaxed max-w-lg">
                    Compared with a task app and a spreadsheet of hours.
                  </p>
                </div>

                <div className="border border-white/12 bg-[#111114] divide-y divide-white/10">
                  <div className="grid grid-cols-12 items-center gap-3 px-5 py-3 text-[11px] font-mono text-[#7A7872]">
                    <span className="col-span-4">Workflow</span>
                    <span className="col-span-4 text-[#F2EFE9]">FORMA OS</span>
                    <span className="col-span-4">Tasks plus spreadsheet</span>
                  </div>
                  {comparisonRows.map((row) => (
                    <div
                      key={row.capability}
                      className="grid grid-cols-12 items-center gap-3 px-5 py-3.5 text-xs"
                    >
                      <span className="col-span-4 text-[#8A8882]">{row.capability}</span>
                      <span className="col-span-4 font-medium text-[#F2EFE9] tabular-nums">
                        {row.forma}
                      </span>
                      <span className="col-span-4 text-[#6A6863] line-through tabular-nums">
                        {row.legacyStack}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Pricing Ledger */}
            <div id="plans" className="space-y-10">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10">
                <div className="space-y-2 max-w-2xl">
                  <p className="font-mono text-xs text-[#60A5FA] tabular-nums">
                    {cohortStatusLine}
                  </p>
                  <h2 className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.035em] text-[#F2EFE9] text-balance">
                    Lock founding pricing forever. Start cardless today.
                  </h2>
                </div>

                <div
                  className="inline-grid grid-cols-2 border border-white/15 bg-[#121215] p-1 self-start shrink-0"
                  role="tablist"
                  aria-label="Pricing billing interval"
                >
                  {(['monthly', 'yearly'] as const).map((opt) => {
                    const active = plansInterval === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          triggerClick();
                          setPlansInterval(opt);
                        }}
                        className={cn(
                          'px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums',
                          active ? 'bg-[#3B82F6] text-white' : 'text-[#8A8882] hover:text-[#F2EFE9]'
                        )}
                      >
                        {opt === 'monthly' ? 'Monthly' : `Annual · Save ${proSavingsPct}%`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
                {FORMA_PLANS.map((plan) => {
                  const isFree = plan.id === 'free';
                  const isPro = plan.id === 'pro';
                  const isOperator = plan.id === 'operator';
                  const monthlyUsd = isFree
                    ? 0
                    : isPro
                    ? cohort.activeProMonthlyUsd
                    : plan.monthlyPriceUsd;
                  const yearlyUsd = isFree
                    ? 0
                    : isPro
                    ? cohort.activeProYearlyUsd
                    : plan.yearlyPriceUsd;
                  const activeUsd = plansInterval === 'yearly' ? yearlyUsd : monthlyUsd;
                  const effectiveMonthly =
                    isFree ? 0 : plansInterval === 'yearly' ? yearlyUsd / 12 : monthlyUsd;
                  const dailyCents = Math.max(1, Math.round((effectiveMonthly / 30) * 100));
                  const dailyLabel = `$${(dailyCents / 100).toFixed(2)}/day`;

                  return (
                    <div
                      key={plan.id}
                      className={cn(
                        'border p-6 sm:p-8 flex flex-col justify-between gap-6 bg-[#111114]',
                        isPro ? 'border-[#3B82F6]' : 'border-white/12'
                      )}
                    >
                      <div className="space-y-4">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-display text-2xl font-medium text-[#F2EFE9]">
                            FORMA {plan.name}
                          </h3>
                          {plan.badge && (
                            <span
                              className="font-mono text-[11px] font-medium"
                              style={{ color: isPro ? '#60A5FA' : '#8A8882' }}
                            >
                              {plan.badge}
                            </span>
                          )}
                        </div>

                        <div className="flex items-baseline justify-between gap-2 pb-4 border-b border-white/10">
                          <div className="flex items-baseline gap-1">
                            <span className="font-display text-4xl font-medium tabular-nums leading-none text-[#F2EFE9]">
                              {isFree ? '$0' : `$${activeUsd}`}
                            </span>
                            {!isFree && (
                              <span className="text-xs text-[#8A8882]">
                                /{plansInterval === 'yearly' ? 'yr' : 'mo'}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs text-[#8A8882] tabular-nums">
                            {isFree ? 'Forever free' : dailyLabel}
                          </span>
                        </div>

                        <p className="text-sm text-[#9B9992]">{plan.tagline}</p>

                        <ul className="space-y-2.5 pt-2">
                          {plan.features.map((feat) => (
                            <li
                              key={feat.label}
                              className="flex items-start gap-2.5 text-xs sm:text-[13px] text-[#9B9992] leading-snug"
                            >
                              <Check
                                className="w-4 h-4 mt-0.5 shrink-0"
                                style={{ color: isPro ? '#3B82F6' : '#7A7872' }}
                              />
                              <span className={feat.highlight ? 'text-[#F2EFE9] font-medium' : undefined}>
                                {feat.label}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-4 border-t border-white/10">
                        {isFree ? (
                          <button
                            type="button"
                            onClick={handleBuildRhythm}
                            className="w-full min-h-[42px] px-4 border border-white/18 bg-transparent text-[#F2EFE9] hover:border-white/40 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>Start on Free ($0)</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={upgradingPlanId !== null && upgradingPlanId !== undefined}
                            onClick={() => {
                              triggerClick();
                              if (onInstantUpgrade) {
                                onInstantUpgrade({
                                  planId: isOperator ? 'operator' : 'pro',
                                  interval: plansInterval,
                                });
                              } else {
                                onOpenAuth();
                              }
                            }}
                            className={cn(
                              'w-full min-h-[42px] px-4 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap',
                              isPro
                                ? 'bg-[#3B82F6] text-white hover:bg-[#2563EB]'
                                : 'bg-[#F2EFE9] text-[#0C0C0E] hover:bg-white'
                            )}
                          >
                            <span>
                              {upgradingPlanId === plan.id
                                ? 'Opening checkout...'
                                : `Choose ${plan.name} · $${activeUsd}${
                                    plansInterval === 'yearly' ? '/yr' : '/mo'
                                  }`}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#8A8882]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#60A5FA]" />
                  7-day cardless Pro trial · Zero auto-charges · Full JSON, CSV &amp; Markdown export anytime
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerClick();
                    setPlansOpen(true);
                  }}
                  className="font-medium text-[#F2EFE9] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Inspect capability matrix
                </button>
              </div>
            </div>

            {/* Final Kinetic Staggered Tile CTA */}
            <div className="border-t border-white/12 pt-12 space-y-10">
              <div
                ref={ctaGridRef}
                className="grid grid-cols-12 gap-2 opacity-45"
                aria-hidden="true"
              >
                {CTA_GRID_CELLS.map((idx) => (
                  <div
                    key={idx}
                    data-pg-cell=""
                    onMouseEnter={() => triggerCtaWave(idx)}
                    className="h-8 sm:h-10 border border-white/12 bg-white/[0.02] hover:border-[#3B82F6] transition-colors"
                  />
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                <div className="space-y-3 max-w-xl">
                  <FormaMark variant="chrome" isDark className="w-6 h-6" />
                  <h2 className="font-display text-4xl sm:text-6xl font-medium tracking-[-0.04em] text-[#F2EFE9]">
                    Start executing.
                  </h2>
                  <p className="text-sm text-[#9B9992]">
                    Retainer hours, client next steps and your three moves for today, in one place.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleTryPreview}
                    className="min-h-[44px] px-5 border border-white/18 bg-transparent text-[#F2EFE9] hover:border-white/40 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Open Live Preview
                  </button>
                  <button
                    type="button"
                    onClick={handleBuildRhythm}
                    className="min-h-[44px] px-6 bg-[#F2EFE9] text-[#0C0C0E] hover:bg-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <span>Start 7-Day Cardless Trial</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quiet Architectural Footer */}
        <footer className="relative z-30 border-t border-white/10 bg-[#0C0C0E]">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#8A8882]">
            <div className="flex items-center gap-2.5">
              <FormaMark variant="chrome" isDark className="w-4 h-4" />
              <span className="font-display font-medium text-[#F2EFE9] tracking-[0.14em]">FORMA</span>
              <span aria-hidden="true">·</span>
              <span>Built by Amstreem</span>
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={handleTryPreview}
                className="hover:text-[#F2EFE9] transition-colors whitespace-nowrap cursor-pointer"
              >
                Preview OS
              </button>
              <button
                type="button"
                onClick={() => setPlansOpen(true)}
                className="hover:text-[#F2EFE9] transition-colors whitespace-nowrap cursor-pointer"
              >
                Capability Matrix
              </button>
              <button
                type="button"
                onClick={isAuthenticated ? onEnterWorkspace : onOpenAuth}
                className="hover:text-[#F2EFE9] transition-colors whitespace-nowrap cursor-pointer"
              >
                {isAuthenticated ? 'Workspace' : 'Sign in'}
              </button>
            </div>
          </div>
        </footer>

        <AddToHomeScreenModal
          open={pendingAction !== null}
          isDark
          onContinue={handleCompleteInstallGuide}
        />

        {plansOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="FORMA Plans and Pricing"
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-black/80"
            onClick={() => setPlansOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[92svh] overflow-y-auto forma-scroll border border-white/15 bg-[#111114] text-[#F2EFE9] p-6 sm:p-8 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-xs text-[#60A5FA] tabular-nums">
                    {cohortStatusLine}
                  </p>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-medium tracking-tight">
                    One place for client work and today’s plan.
                  </h2>
                  <p className="mt-1.5 text-xs sm:text-sm text-[#9B9992] leading-relaxed">
                    Replace ${OLD_STACK_TOTAL_MONTHLY_USD}/mo of scattered apps for $
                    {cohort.activeProMonthlyUsd}/mo on Pro (${cohort.activeProYearlyUsd}/yr).
                    {cohort.isOpen
                      ? ` Founding rate locks forever before shifting to $${cohort.postCohortProMonthlyUsd}/mo${
                          cohortDeadlineLabel ? ` on ${cohortDeadlineLabel}` : ''
                        }.`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPlansOpen(false)}
                  aria-label="Close plans"
                  className="h-9 w-9 border border-white/15 inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-white/[0.04]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-5 border border-white/12 overflow-hidden">
                {PLAN_COMPARISON_ROWS.map((row, idx) => {
                  const tierLabel = row.includedInFree
                    ? 'Free · Pro · Operator'
                    : row.includedInPro
                    ? 'Pro · Operator'
                    : 'Operator';
                  return (
                    <div
                      key={row.label}
                      className={cn(
                        'flex items-center justify-between gap-3 px-4 py-2.5 text-xs',
                        idx !== PLAN_COMPARISON_ROWS.length - 1 && 'border-b border-white/10'
                      )}
                    >
                      <span className="truncate text-[#C4C4CC]">{row.label}</span>
                      <span className="shrink-0 font-mono text-[11px] font-medium text-[#8A8882]">
                        {tierLabel}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 pb-1 flex flex-wrap items-center justify-between gap-3">
                <p className="font-mono text-xs text-[#8A8882]">
                  7-day cardless Pro trial · Zero auto-charges · Cancel anytime · Full data export forever
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPlansOpen(false)}
                    className="min-h-[40px] px-4 border border-white/18 text-xs font-medium text-[#F2EFE9] cursor-pointer hover:border-white/40 transition-colors whitespace-nowrap"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlansOpen(false);
                      if (isAuthenticated) {
                        onEnterWorkspace();
                      } else {
                        onOpenAuth();
                      }
                    }}
                    className="min-h-[40px] px-5 bg-[#3B82F6] text-white hover:bg-[#2563EB] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <span>{isAuthenticated ? 'Open Workspace' : 'Start 7-Day Free Trial'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
