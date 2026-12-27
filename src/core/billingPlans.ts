import type { CurrencyCode } from '../types/os';

export type BillingPlanId = 'free' | 'pro' | 'operator';
export type PaidBillingPlanId = 'pro' | 'operator';
export type BillingInterval = 'monthly' | 'yearly';
export type BillingPaymentRail = 'stripe' | 'paystack' | 'flutterwave';

export type IntelligenceEngineId =
  | 'personal'
  | 'orchestration'
  | 'adaptive_planning'
  | 'project_execution'
  | 'reflection'
  | 'business_growth'
  | 'consistency'
  | 'knowledge';

export interface IntelligenceEngineMeta {
  id: IntelligenceEngineId;
  name: string;
  shortName: string;
  description: string;
  tier: 'free' | 'pro';
  defaultPrompt: string;
  workspaceInputs: string;
  sampleInsight: string;
}

export const INTELLIGENCE_ENGINES: readonly IntelligenceEngineMeta[] = [
  {
    id: 'personal',
    name: 'Personal Intelligence Engine',
    shortName: 'Personal AI',
    description: 'Natural-language workspace Q&A, quick capture, and confirmed action execution with undo.',
    tier: 'free',
    defaultPrompt: 'What deserves my focus first today based on my open priorities?',
    workspaceInputs: 'Today’s priorities, inbox queue, active project, and peak energy window',
    sampleInsight: 'Highlights your highest-leverage step and turns plain text into confirmed workspace actions.',
  },
  {
    id: 'orchestration',
    name: 'Life Orchestration Engine',
    shortName: 'Orchestrate',
    description: 'Powers your 3-Minute Morning Briefing, spot-checks Whole-Life Collisions, and balances your day.',
    tier: 'pro',
    defaultPrompt: 'Orchestrate my day: give me 1 Big Move, 2 Quick Wins, and flag any whole-life collision.',
    workspaceInputs: '30-day goals, open tasks, calendar blocks, habits, and gym training split',
    sampleInsight: 'Prevents overcommitting by balancing deep build work, client obligations, and recovery in one plan.',
  },
  {
    id: 'adaptive_planning',
    name: 'Adaptive Planning & Recovery Engine',
    shortName: 'Recovery',
    description: 'Runs the Anti-Guilt Recovery Engine, protects energy capacity, and rebuilds slipping weeks cleanly.',
    tier: 'pro',
    defaultPrompt: 'Recalibrate my carryovers around today’s energy: protect my top non-negotiable and defer the rest cleanly.',
    workspaceInputs: 'Carryover tasks, today’s timed calendar events, and live energy level',
    sampleInsight: 'Reschedules slipping tasks across open calendar slots without streak shame or unrealistic packing.',
  },
  {
    id: 'project_execution',
    name: 'Vision-to-Action & Project Engine',
    shortName: 'Vision Bridge',
    description: 'Turns one-line ambitions into concrete milestones, 5 focused tasks, and scheduled calendar blocks.',
    tier: 'pro',
    defaultPrompt: 'Turn my active goal into clear milestones, first 5 executable tasks, and a calendar focus block.',
    workspaceInputs: 'Project purpose, success criteria, existing actionSteps, and open slots',
    sampleInsight: 'Turns vague outcomes like "Launch v2" into ordered next milestones with concrete deliverables.',
  },
  {
    id: 'reflection',
    name: 'Performance & Reflection Engine',
    shortName: 'Reflection',
    description: 'Evaluates monthly Consistency Ratio, surfaces friction patterns, and builds weekly executive audits.',
    tier: 'pro',
    defaultPrompt: 'Analyse my recent progress against my goals, spot friction patterns, and recommend 3 clear adjustments.',
    workspaceInputs: 'Weekly completed tasks vs planned priorities, Consistency Ratio, and obstacle profile',
    sampleInsight: 'Pinpoints where planned time diverged from completed output and names one practical adjustment.',
  },
  {
    id: 'business_growth',
    name: 'Business Growth & CRM Engine',
    shortName: 'Business',
    description: 'Summarizes active clients, triggers automated follow-up prompts, preps meetings, and drafts outreach.',
    tier: 'pro',
    defaultPrompt: 'Review my client pipeline, flag overdue follow-ups, and draft crisp next-step messages.',
    workspaceInputs: 'Agency CRM deals, monthly retainers, Personal CRM contacts, and follow-up dates',
    sampleInsight: 'Surfaces overdue client check-ins, retainer deliverables due soon, and ready-to-send outreach notes.',
  },
  {
    id: 'consistency',
    name: 'Consistency Engine',
    shortName: 'Consistency',
    description: 'Guards your Identity Ledger Consistency Ratio and designs low-friction recovery days without shame.',
    tier: 'pro',
    defaultPrompt: 'Check my recent habit and training consistency and build a realistic 3-day recovery rhythm.',
    workspaceInputs: 'Rolling habit completion windows, gym split adherence, and consistency bottleneck',
    sampleInsight: 'Rebuilds momentum gently after travel or crunch weeks using scaled micro-anchors.',
  },
  {
    id: 'knowledge',
    name: 'Knowledge Intelligence Engine',
    shortName: 'Knowledge',
    description: 'Connects Knowledge Vault notes, summarizes key thinking, and converts raw captures into Create drafts.',
    tier: 'pro',
    defaultPrompt: 'Connect themes across my recent Knowledge Vault notes and Inbox captures and turn promising ideas into action.',
    workspaceInputs: 'Inbox backlog, Vault note excerpts, Creative Studio drafts, and active topics',
    sampleInsight: 'Links scattered research notes into a concrete project brief or draft outline ready to ship.',
  },
] as const;

export const PRO_TRIAL_DAYS = 7;
export const FREE_MONTHLY_AI_LIMIT = 12;
export const PRO_MONTHLY_AI_LIMIT = 250;
export const OPERATOR_MONTHLY_AI_LIMIT = 1000;

export const FOUNDING_COHORT = {
  label: 'Founding Cohort #1',
  maxSeats: 250,
  priceLockForever: true,
  postCohortProMonthly: 12,
  defaultDeadlineIso: '2027-01-31T23:59:59.000Z',
} as const;

export interface FoundingCohortSnapshot {
  batchLabel: string;
  maxSeats: number;
  claimedSeats: number;
  remainingSeats: number;
  deadlineIso: string | null;
  isOpen: boolean;
  activeProMonthlyUsd: number;
  activeProYearlyUsd: number;
  postCohortProMonthlyUsd: number;
  priceLockForever: boolean;
  closedReason: 'seats_filled' | 'deadline_passed' | null;
}

export function computeFoundingCohortSnapshot(input?: {
  batchLabel?: string | null;
  maxSeats?: number | null;
  claimedSeats?: number | null;
  deadlineIso?: string | null;
  nowMs?: number;
}): FoundingCohortSnapshot {
  const batchLabel =
    typeof input?.batchLabel === 'string' && input.batchLabel.trim().length > 0
      ? input.batchLabel.trim()
      : FOUNDING_COHORT.label;
  const maxSeats =
    typeof input?.maxSeats === 'number' && Number.isFinite(input.maxSeats) && input.maxSeats >= 1
      ? Math.floor(input.maxSeats)
      : FOUNDING_COHORT.maxSeats;
  const claimedSeats =
    typeof input?.claimedSeats === 'number' && Number.isFinite(input.claimedSeats) && input.claimedSeats >= 0
      ? Math.min(maxSeats, Math.floor(input.claimedSeats))
      : 0;
  const remainingSeats = Math.max(0, maxSeats - claimedSeats);

  let deadlineIso: string | null = FOUNDING_COHORT.defaultDeadlineIso;
  if (input?.deadlineIso === null || input?.deadlineIso === '') {
    deadlineIso = null;
  } else if (typeof input?.deadlineIso === 'string' && input.deadlineIso.trim().length > 0) {
    const parsed = Date.parse(input.deadlineIso.trim());
    deadlineIso = Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
  }

  const nowMs = typeof input?.nowMs === 'number' && Number.isFinite(input.nowMs) ? input.nowMs : Date.now();
  const deadlineMs = deadlineIso ? Date.parse(deadlineIso) : null;
  const deadlinePassed = deadlineMs !== null && Number.isFinite(deadlineMs) && nowMs > deadlineMs;
  const seatsFilled = remainingSeats <= 0;
  const isOpen = !seatsFilled && !deadlinePassed;
  const closedReason: FoundingCohortSnapshot['closedReason'] = seatsFilled
    ? 'seats_filled'
    : deadlinePassed
    ? 'deadline_passed'
    : null;

  return {
    batchLabel,
    maxSeats,
    claimedSeats,
    remainingSeats,
    deadlineIso,
    isOpen,
    activeProMonthlyUsd: isOpen ? 6.49 : FOUNDING_COHORT.postCohortProMonthly,
    activeProYearlyUsd: isOpen ? 59 : 109,
    postCohortProMonthlyUsd: FOUNDING_COHORT.postCohortProMonthly,
    priceLockForever: FOUNDING_COHORT.priceLockForever,
    closedReason,
  };
}

export function formatCohortDeadlineShort(deadlineIso: string | null | undefined): string | null {
  if (!deadlineIso) return null;
  const parsed = Date.parse(deadlineIso);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export interface StackCostItem {
  tool: string;
  role: string;
  monthlyUsd: number;
}

export const OLD_STACK_COST_ITEMS: readonly StackCostItem[] = [
  { tool: 'Notion Plus', role: 'Docs, projects & notes', monthlyUsd: 12 },
  { tool: 'Motion AI', role: 'Calendar auto-scheduling', monthlyUsd: 34 },
  { tool: 'TickTick + Habit App', role: 'Tasks & habit consistency', monthlyUsd: 6 },
  { tool: 'Standalone CRM', role: 'Client pipeline & follow-ups', monthlyUsd: 12 },
] as const;

export const OLD_STACK_TOTAL_MONTHLY_USD = OLD_STACK_COST_ITEMS.reduce(
  (sum, item) => sum + item.monthlyUsd,
  0
);

export interface StackSavingsResult {
  replacedCount: number;
  replacedItems: StackCostItem[];
  legacyMonthlyUsd: number;
  formaMonthlyUsd: number;
  monthlySavingsUsd: number;
  yearlySavingsUsd: number;
}

const SORTED_STACK_ITEMS = [...OLD_STACK_COST_ITEMS].sort((a, b) => b.monthlyUsd - a.monthlyUsd);

export function calculateStackSavings(
  replacedToolCount: number,
  planMonthlyUsd: number
): StackSavingsResult {
  const clamped = Math.max(1, Math.min(SORTED_STACK_ITEMS.length, Math.round(replacedToolCount)));
  const replacedItems = SORTED_STACK_ITEMS.slice(0, clamped);
  const legacyMonthlyUsd = replacedItems.reduce((sum, item) => sum + item.monthlyUsd, 0);
  const formaMonthlyUsd = Math.max(0, Number.isFinite(planMonthlyUsd) ? planMonthlyUsd : 0);
  const monthlySavingsUsd = Math.max(0, Math.round((legacyMonthlyUsd - formaMonthlyUsd) * 100) / 100);
  const yearlySavingsUsd = Math.max(0, Math.round(monthlySavingsUsd * 12));
  return {
    replacedCount: clamped,
    replacedItems,
    legacyMonthlyUsd,
    formaMonthlyUsd,
    monthlySavingsUsd,
    yearlySavingsUsd,
  };
}

export type SubscriptionLifecycleState =
  | 'free_active'
  | 'free_exhausted'
  | 'trial_active'
  | 'trial_expiring'
  | 'trial_ended'
  | 'pro_monthly'
  | 'pro_annual'
  | 'operator_monthly'
  | 'operator_annual'
  | 'cancel_pending'
  | 'canceled'
  | 'past_due';

export interface SubscriptionLifecycleSummary {
  state: SubscriptionLifecycleState;
  badgeLabel: string;
  headline: string;
  detail: string;
  hasProAccess: boolean;
  hasOperatorAccess: boolean;
  requiresPaymentRecovery: boolean;
  canManagePortal: boolean;
}

export interface PlanFeatureItem {
  label: string;
  includedInFree: boolean;
  includedInPro: boolean;
  includedInOperator: boolean;
}

export interface FormaPlanDefinition {
  id: BillingPlanId;
  name: string;
  subtitle: string;
  badge?: string;
  tagline: string;
  monthlyPriceUsd: number;
  yearlyPriceUsd: number;
  monthlyAiRuns: number;
  features: Array<{ label: string; highlight?: boolean }>;
}

export interface TrialStatusInfo {
  trialActive: boolean;
  trialDaysRemaining: number;
  trialEndsAt: string | null;
}

export function computeTrialStatus(
  creationTimeIso: string | null | undefined,
  nowMs: number = Date.now()
): TrialStatusInfo {
  if (!creationTimeIso || typeof creationTimeIso !== 'string') {
    return { trialActive: false, trialDaysRemaining: 0, trialEndsAt: null };
  }
  const createdMs = Date.parse(creationTimeIso);
  if (!Number.isFinite(createdMs)) {
    return { trialActive: false, trialDaysRemaining: 0, trialEndsAt: null };
  }
  const endsMs = createdMs + PRO_TRIAL_DAYS * 86_400_000;
  const trialEndsAt = new Date(endsMs).toISOString();
  const remainingMs = endsMs - nowMs;
  if (remainingMs <= 0) {
    return { trialActive: false, trialDaysRemaining: 0, trialEndsAt };
  }
  const trialDaysRemaining = Math.max(
    1,
    Math.min(PRO_TRIAL_DAYS, Math.ceil(remainingMs / 86_400_000))
  );
  return {
    trialActive: true,
    trialDaysRemaining,
    trialEndsAt,
  };
}

export function resolveSubscriptionLifecycle(input: {
  isPro: boolean;
  planTier?: BillingPlanId | null;
  trialActive: boolean;
  trialDaysRemaining: number;
  trialEndsAt: string | null;
  planInterval: BillingInterval | null;
  status: 'free' | 'active' | 'trialing' | 'past_due' | 'canceled';
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd?: boolean;
  canceledAt?: string | null;
  aiRemaining?: number | null;
}): SubscriptionLifecycleSummary {
  const periodDate = input.currentPeriodEnd ? input.currentPeriodEnd.slice(0, 10) : null;
  const trialDate = input.trialEndsAt ? input.trialEndsAt.slice(0, 10) : null;
  const resolvedTier: BillingPlanId =
    input.planTier === 'operator' ? 'operator' : input.isPro ? 'pro' : 'free';

  if (input.status === 'past_due') {
    return {
      state: 'past_due',
      badgeLabel: 'Payment needed',
      headline: 'Payment needs attention',
      detail:
        'Your recent FORMA renewal payment could not be processed. Update your payment method in the Billing Portal to restore Connected AI orchestration and live Calendar sync.',
      hasProAccess: false,
      hasOperatorAccess: false,
      requiresPaymentRecovery: true,
      canManagePortal: true,
    };
  }

  if (input.isPro && input.cancelAtPeriodEnd) {
    const planLabel = resolvedTier === 'operator' ? 'FORMA Operator' : 'FORMA Pro';
    return {
      state: 'cancel_pending',
      badgeLabel: periodDate ? `Ends ${periodDate}` : 'Cancellation scheduled',
      headline: `${planLabel} active until period ends`,
      detail: periodDate
        ? `Your ${planLabel} membership stays active until ${periodDate}, then drops cleanly to the Free manual OS while keeping all of your data.`
        : `Your ${planLabel} membership is scheduled to end after this billing cycle, keeping all of your workspace data intact on Free.`,
      hasProAccess: true,
      hasOperatorAccess: resolvedTier === 'operator',
      requiresPaymentRecovery: false,
      canManagePortal: true,
    };
  }

  if (input.isPro && resolvedTier === 'operator' && input.planInterval === 'yearly') {
    return {
      state: 'operator_annual',
      badgeLabel: 'Operator Annual',
      headline: 'FORMA Operator Annual ($129/yr)',
      detail: periodDate
        ? `1,000 AI runs/mo, Automated Client Follow-Up, 90-day Cashflow Forecast, AI Chief of Staff weekly brief, and Focus Shield active. Renews ${periodDate}.`
        : '1,000 AI runs/mo, Automated Client Follow-Up, 90-day Cashflow Forecast, and AI Chief of Staff weekly brief active.',
      hasProAccess: true,
      hasOperatorAccess: true,
      requiresPaymentRecovery: false,
      canManagePortal: true,
    };
  }

  if (input.isPro && resolvedTier === 'operator') {
    return {
      state: 'operator_monthly',
      badgeLabel: 'Operator Monthly',
      headline: 'FORMA Operator Monthly ($14.09/mo)',
      detail: periodDate
        ? `1,000 AI runs/mo, Automated Client Follow-Up, 90-day Cashflow Forecast, AI Chief of Staff weekly brief, and Focus Shield active. Renews ${periodDate}.`
        : '1,000 AI runs/mo, Automated Client Follow-Up, 90-day Cashflow Forecast, and AI Chief of Staff weekly brief active.',
      hasProAccess: true,
      hasOperatorAccess: true,
      requiresPaymentRecovery: false,
      canManagePortal: true,
    };
  }

  if (input.isPro && input.planInterval === 'yearly') {
    return {
      state: 'pro_annual',
      badgeLabel: 'Pro Annual',
      headline: 'FORMA Pro Annual ($59/yr)',
      detail: periodDate
        ? `Auto-Recalibrate, Focus Shield, AI Chief of Staff, Calendar sync, and 250 AI runs/mo active. Renews ${periodDate}.`
        : 'Auto-Recalibrate, Focus Shield, AI Chief of Staff, Calendar sync, and 250 AI runs/mo active.',
      hasProAccess: true,
      hasOperatorAccess: false,
      requiresPaymentRecovery: false,
      canManagePortal: true,
    };
  }

  if (input.isPro) {
    return {
      state: 'pro_monthly',
      badgeLabel: 'Pro Monthly',
      headline: 'FORMA Pro Monthly ($6.49/mo)',
      detail: periodDate
        ? `Auto-Recalibrate, Focus Shield, AI Chief of Staff, Calendar sync, and 250 AI runs/mo active. Renews ${periodDate}.`
        : 'Auto-Recalibrate, Focus Shield, AI Chief of Staff, Calendar sync, and 250 AI runs/mo active.',
      hasProAccess: true,
      hasOperatorAccess: false,
      requiresPaymentRecovery: false,
      canManagePortal: true,
    };
  }

  if (input.trialActive && input.trialDaysRemaining <= 2) {
    return {
      state: 'trial_expiring',
      badgeLabel: `Trial · ${input.trialDaysRemaining}d left`,
      headline: 'Your Morning Briefing & Recovery Engine pause in 48 hours—keep your momentum locked in',
      detail:
        'Lock in Founding Cohort #1 pricing ($6.49/mo or $59/yr) before Pro shifts to $12/mo — or stay on Free forever with every note kept.',
      hasProAccess: true,
      hasOperatorAccess: false,
      requiresPaymentRecovery: false,
      canManagePortal: false,
    };
  }

  if (input.trialActive) {
    return {
      state: 'trial_active',
      badgeLabel: `Trial · ${input.trialDaysRemaining}d left`,
      headline: `7-Day Cardless Pro Trial (${input.trialDaysRemaining} days left)`,
      detail: trialDate
        ? `Full Pro OS active until ${trialDate} — no card, no auto-charge.`
        : 'Full Pro OS active — no card, no auto-charge.',
      hasProAccess: true,
      hasOperatorAccess: false,
      requiresPaymentRecovery: false,
      canManagePortal: false,
    };
  }

  if (input.status === 'canceled') {
    return {
      state: 'canceled',
      badgeLabel: 'Free Manual OS',
      headline: 'Membership ended — Free OS active',
      detail:
        'Your entire workspace stays intact forever. Upgrade anytime to Pro ($6.49/mo) or Operator ($14.09/mo).',
      hasProAccess: false,
      hasOperatorAccess: false,
      requiresPaymentRecovery: false,
      canManagePortal: true,
    };
  }

  if (typeof input.aiRemaining === 'number' && input.aiRemaining <= 0) {
    return {
      state: 'free_exhausted',
      badgeLabel: 'Free · 0 runs left',
      headline: 'Monthly Free AI runs used (12/12)',
      detail:
        'Your manual OS and exports stay unlimited. Upgrade to Pro ($6.49/mo or $59/yr) for 250 monthly AI runs.',
      hasProAccess: false,
      hasOperatorAccess: false,
      requiresPaymentRecovery: false,
      canManagePortal: false,
    };
  }

  if (input.trialEndsAt) {
    return {
      state: 'trial_ended',
      badgeLabel: 'Free Manual OS',
      headline: '7-day Pro trial ended — all your data stays safe on Free',
      detail:
        'Your manual OS and exports stay free forever. Upgrade to Pro ($6.49/mo or $59/yr) to restore Auto-Recalibrate, Focus Shield, and AI Chief of Staff.',
      hasProAccess: false,
      hasOperatorAccess: false,
      requiresPaymentRecovery: false,
      canManagePortal: false,
    };
  }

  return {
    state: 'free_active',
    badgeLabel: 'FORMA Free',
    headline: 'FORMA Free ($0 forever)',
    detail:
      'Complete manual OS across Today, Tasks, Projects, Habits, Vault, and Inbox plus 12 monthly AI runs.',
    hasProAccess: false,
    hasOperatorAccess: false,
    requiresPaymentRecovery: false,
    canManagePortal: false,
  };
}

export const FORMA_PLANS: readonly FormaPlanDefinition[] = [
  {
    id: 'free',
    name: 'Free',
    subtitle: 'Manual OS',
    tagline: 'Calm daily execution with zero lock-in.',
    monthlyPriceUsd: 0,
    yearlyPriceUsd: 0,
    monthlyAiRuns: FREE_MONTHLY_AI_LIMIT,
    features: [
      { label: 'Today, Tasks, Projects, Habits, Vault & Inbox' },
      { label: 'Identity Ledger & glowing live momentum charts' },
      { label: '12 monthly Personal AI runs' },
      { label: 'Cloud sync, offline PWA & full data export' },
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    subtitle: 'Adaptive OS',
    badge: 'Most chosen',
    tagline: 'Proof of every retainer hour. Cohort rate locked forever.',
    monthlyPriceUsd: 6.49,
    yearlyPriceUsd: 59,
    monthlyAiRuns: PRO_MONTHLY_AI_LIMIT,
    features: [
      { label: 'Monthly scope receipts to send your clients', highlight: true },
      { label: 'Auto-Recalibrate around live energy & calendar', highlight: true },
      { label: 'Focus Shield burnout & overbooking alerts', highlight: true },
      { label: '2-way Google Calendar sync & 250 AI runs/mo', highlight: true },
      { label: 'All 8 Intelligence Engines + Morning Briefing', highlight: true },
    ],
  },
  {
    id: 'operator',
    name: 'Operator',
    subtitle: 'Executive & Client OS',
    badge: 'Full leverage',
    tagline: 'Run client pipelines, forecasts, and weekly audits effortlessly.',
    monthlyPriceUsd: 14.09,
    yearlyPriceUsd: 129,
    monthlyAiRuns: OPERATOR_MONTHLY_AI_LIMIT,
    features: [
      { label: 'AI Chief of Staff weekly brief & execution audit', highlight: true },
      { label: 'Automated client follow-up & 90-day cashflow forecast', highlight: true },
      { label: '1,000 priority AI runs/mo & Create Studio AI', highlight: true },
      { label: 'Everything in Pro included' },
    ],
  },
] as const;

export const PLAN_COMPARISON_ROWS: readonly PlanFeatureItem[] = [
  {
    label: 'Today, Tasks, Projects, Habits, Vault & Inbox (plus optional Gym/Academics)',
    includedInFree: true,
    includedInPro: true,
    includedInOperator: true,
  },
  {
    label: 'Identity Ledger, glowing charts & Markdown / CSV / JSON / .ics exports',
    includedInFree: true,
    includedInPro: true,
    includedInOperator: true,
  },
  {
    label: 'Personal AI runs (12/mo Free · 250/mo Pro · 1,000/mo Operator)',
    includedInFree: true,
    includedInPro: true,
    includedInOperator: true,
  },
  {
    label: 'Auto-Recalibrate day around live energy & calendar',
    includedInFree: false,
    includedInPro: true,
    includedInOperator: true,
  },
  {
    label: 'Focus Shield burnout & overbooking alerts',
    includedInFree: false,
    includedInPro: true,
    includedInOperator: true,
  },
  {
    label: '3-Minute Morning Briefing & 2-way Google Calendar sync',
    includedInFree: false,
    includedInPro: true,
    includedInOperator: true,
  },
  {
    label: 'AI Chief of Staff weekly brief & execution audit',
    includedInFree: false,
    includedInPro: false,
    includedInOperator: true,
  },
  {
    label: 'Automated client follow-up & 90-day cashflow forecasting',
    includedInFree: false,
    includedInPro: false,
    includedInOperator: true,
  },
  {
    label: 'Create Studio AI & priority compute queue',
    includedInFree: false,
    includedInPro: false,
    includedInOperator: true,
  },
];

export function calculateYearlySavingsPercent(monthlyUsd: number, yearlyUsd: number): number {
  if (monthlyUsd <= 0) return 0;
  const fullYear = monthlyUsd * 12;
  if (yearlyUsd >= fullYear) return 0;
  return Math.round(((fullYear - yearlyUsd) / fullYear) * 100);
}

export function formatUsdAmount(amount: number): string {
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`;
}

export function getFormaPlan(planId: BillingPlanId): FormaPlanDefinition {
  return FORMA_PLANS.find((p) => p.id === planId) ?? FORMA_PLANS[1];
}

export function formatPlanPriceLabel(
  interval: BillingInterval,
  planId: PaidBillingPlanId = 'pro'
): {
  amountLabel: string;
  cadenceLabel: string;
  effectiveMonthlyLabel: string;
} {
  const plan = getFormaPlan(planId);
  if (interval === 'yearly') {
    const monthlyEq = plan.yearlyPriceUsd / 12;
    const formattedEq = Number.isInteger(monthlyEq) ? String(monthlyEq) : monthlyEq.toFixed(2);
    return {
      amountLabel: formatUsdAmount(plan.yearlyPriceUsd),
      cadenceLabel: 'per year',
      effectiveMonthlyLabel: `$${formattedEq}/mo billed annually`,
    };
  }
  return {
    amountLabel: formatUsdAmount(plan.monthlyPriceUsd),
    cadenceLabel: 'per month',
    effectiveMonthlyLabel: 'Cancel anytime',
  };
}

const APPROX_USD_RATES: Partial<Record<CurrencyCode, { symbol: string; rate: number }>> = {
  EUR: { symbol: '€', rate: 0.92 },
  GBP: { symbol: '£', rate: 0.79 },
  CAD: { symbol: 'CA$', rate: 1.38 },
  NGN: { symbol: '₦', rate: 1550 },
  GHS: { symbol: '₵', rate: 15.5 },
  KES: { symbol: 'KSh ', rate: 129 },
  ZAR: { symbol: 'R', rate: 18 },
  INR: { symbol: '₹', rate: 84 },
  JPY: { symbol: '¥', rate: 152 },
};

export function formatRegionalPriceHint(
  currencyCode: CurrencyCode | undefined,
  interval: BillingInterval,
  planId: PaidBillingPlanId = 'pro'
): string | null {
  if (!currencyCode || currencyCode === 'USD') return null;
  const entry = APPROX_USD_RATES[currencyCode];
  if (!entry) return null;
  const plan = getFormaPlan(planId);
  const usd = interval === 'yearly' ? plan.yearlyPriceUsd : plan.monthlyPriceUsd;
  const converted = usd * entry.rate;
  const formatted =
    converted >= 100 ? Math.round(converted).toLocaleString('en-US') : converted.toFixed(2);
  return `Approx. ~${entry.symbol}${formatted} ${interval === 'yearly' ? '/yr' : '/mo'}`;
}

export function getIntelligenceEngineMeta(id: IntelligenceEngineId): IntelligenceEngineMeta {
  return INTELLIGENCE_ENGINES.find((e) => e.id === id) ?? INTELLIGENCE_ENGINES[0];
}
