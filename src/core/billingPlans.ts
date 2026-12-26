import type { CurrencyCode } from '../types/os';

export type BillingPlanId = 'personal' | 'pro';
export type BillingInterval = 'monthly' | 'yearly';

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
    description: 'Connects long-term goals to daily actions, spots neglected responsibilities, and balances priorities.',
    tier: 'pro',
    defaultPrompt: 'Orchestrate my day: highlight priority conflicts, neglected goals, and what matters most right now.',
    workspaceInputs: '30-day goals, open tasks, calendar blocks, habits, and gym training split',
    sampleInsight: 'Prevents overcommitting by balancing deep build work, client obligations, and recovery in one plan.',
  },
  {
    id: 'adaptive_planning',
    name: 'Adaptive Planning Engine',
    shortName: 'Adaptive Plan',
    description: 'Builds realistic schedules, blocks focus time, and cleanly replans overdue work around real energy.',
    tier: 'pro',
    defaultPrompt: 'Replan my week realistically: prioritize open tasks, clear overdue items, and suggest clean time blocks.',
    workspaceInputs: 'Overdue deadlines, today’s timed calendar events, and energy peak preference',
    sampleInsight: 'Reschedules slipping tasks across open calendar slots without streak shame or unrealistic packing.',
  },
  {
    id: 'project_execution',
    name: 'Project Execution Engine',
    shortName: 'Projects',
    description: 'Breaks ambitious projects into concrete milestones & task sequences and flags stalled work.',
    tier: 'pro',
    defaultPrompt: 'Review my active or stalled projects and break down clear next milestones and actionable tasks.',
    workspaceInputs: 'Project purpose, success criteria, existing actionSteps, and stalled due dates',
    sampleInsight: 'Turns vague outcomes like "Launch v2" into ordered next milestones with concrete deliverables.',
  },
  {
    id: 'reflection',
    name: 'Performance & Reflection Engine',
    shortName: 'Reflection',
    description: 'Compares stated goals against actual output, surfaces recurring obstacles, and sharpens next week.',
    tier: 'pro',
    defaultPrompt: 'Analyse my recent progress against my goals, spot friction patterns, and recommend 3 clear adjustments.',
    workspaceInputs: 'Weekly completed tasks vs planned priorities, habit consistency, and obstacle profile',
    sampleInsight: 'Pinpoints where planned time diverged from completed output and names one practical adjustment.',
  },
  {
    id: 'business_growth',
    name: 'Business Growth Engine',
    shortName: 'Business',
    description: 'Summarizes active clients, identifies overdue follow-ups, preps meetings, and drafts outreach.',
    tier: 'pro',
    defaultPrompt: 'Review my client pipeline, flag overdue follow-ups, and draft crisp next-step messages.',
    workspaceInputs: 'Agency CRM deals, monthly retainers, Personal CRM contacts, and follow-up dates',
    sampleInsight: 'Surfaces overdue client check-ins, retainer deliverables due soon, and ready-to-send outreach notes.',
  },
  {
    id: 'consistency',
    name: 'Consistency Engine',
    shortName: 'Consistency',
    description: 'Spots habit and training slip patterns and builds practical post-disruption recovery plans.',
    tier: 'pro',
    defaultPrompt: 'Check my recent habit and training consistency and build a realistic 3-day recovery rhythm.',
    workspaceInputs: 'Rolling habit completion windows, gym split adherence, and consistency bottleneck',
    sampleInsight: 'Rebuilds momentum gently after travel or crunch weeks using scaled micro-anchors.',
  },
  {
    id: 'knowledge',
    name: 'Knowledge Intelligence Engine',
    shortName: 'Knowledge',
    description: 'Connects Knowledge Vault notes, summarizes key thinking, and converts raw captures into projects.',
    tier: 'pro',
    defaultPrompt: 'Connect themes across my recent Knowledge Vault notes and Inbox captures and turn promising ideas into action.',
    workspaceInputs: 'Inbox backlog, Vault note excerpts, Creative Studio drafts, and active topics',
    sampleInsight: 'Links scattered research notes into a concrete project brief or draft outline ready to ship.',
  },
] as const;

export const PRO_TRIAL_DAYS = 7;
export const FREE_MONTHLY_AI_LIMIT = 12;
export const PRO_MONTHLY_AI_LIMIT = 250;

export type SubscriptionLifecycleState =
  | 'free_active'
  | 'free_exhausted'
  | 'trial_active'
  | 'trial_expiring'
  | 'trial_ended'
  | 'pro_monthly'
  | 'pro_annual'
  | 'cancel_pending'
  | 'canceled'
  | 'past_due';

export interface SubscriptionLifecycleSummary {
  state: SubscriptionLifecycleState;
  badgeLabel: string;
  headline: string;
  detail: string;
  hasProAccess: boolean;
  requiresPaymentRecovery: boolean;
  canManagePortal: boolean;
}

export interface PlanFeatureItem {
  label: string;
  includedInPersonal: boolean;
  includedInPro: boolean;
}

export interface FormaPlanDefinition {
  id: BillingPlanId;
  name: string;
  badge?: string;
  tagline: string;
  monthlyPriceUsd: number;
  yearlyPriceUsd: number;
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

  if (input.status === 'past_due') {
    return {
      state: 'past_due',
      badgeLabel: 'Payment needed',
      headline: 'Payment needs attention',
      detail:
        'Your recent FORMA Pro renewal payment could not be processed. Update your payment method in the Billing Portal to keep all 8 engines and live sync active.',
      hasProAccess: false,
      requiresPaymentRecovery: true,
      canManagePortal: true,
    };
  }

  if (input.isPro && input.cancelAtPeriodEnd) {
    return {
      state: 'cancel_pending',
      badgeLabel: periodDate ? `Ends ${periodDate}` : 'Cancellation scheduled',
      headline: 'Pro active until period ends',
      detail: periodDate
        ? `Your FORMA Pro subscription stays active with all 8 engines until ${periodDate}, after which your account returns to FORMA Free.`
        : 'Your FORMA Pro subscription is scheduled to end after this billing cycle.',
      hasProAccess: true,
      requiresPaymentRecovery: false,
      canManagePortal: true,
    };
  }

  if (input.isPro && input.planInterval === 'yearly') {
    return {
      state: 'pro_annual',
      badgeLabel: 'Pro Annual',
      headline: 'FORMA Pro Annual ($19.99/yr)',
      detail: periodDate
        ? `All 8 Intelligence Engines, 250 monthly runs, Google Calendar sync, and background push are active. Renews ${periodDate}.`
        : 'All 8 Intelligence Engines, 250 monthly runs, Google Calendar sync, and background push are active.',
      hasProAccess: true,
      requiresPaymentRecovery: false,
      canManagePortal: true,
    };
  }

  if (input.isPro) {
    return {
      state: 'pro_monthly',
      badgeLabel: 'Pro Monthly',
      headline: 'FORMA Pro Monthly ($2/mo)',
      detail: periodDate
        ? `All 8 Intelligence Engines, 250 monthly runs, Google Calendar sync, and background push are active. Renews ${periodDate}.`
        : 'All 8 Intelligence Engines, 250 monthly runs, Google Calendar sync, and background push are active.',
      hasProAccess: true,
      requiresPaymentRecovery: false,
      canManagePortal: true,
    };
  }

  if (input.trialActive && input.trialDaysRemaining <= 2) {
    const dayWord = input.trialDaysRemaining === 1 ? 'day' : 'days';
    return {
      state: 'trial_expiring',
      badgeLabel: `Trial · ${input.trialDaysRemaining}d left`,
      headline: `Your 7-day Pro trial ends in ${input.trialDaysRemaining} ${dayWord}`,
      detail:
        'Keep all 8 Intelligence Engines, two-way Google Calendar sync, and morning push briefings for $2/mo or $19.99/yr — or continue on Free anytime.',
      hasProAccess: true,
      requiresPaymentRecovery: false,
      canManagePortal: false,
    };
  }

  if (input.trialActive) {
    return {
      state: 'trial_active',
      badgeLabel: `Trial · ${input.trialDaysRemaining}d left`,
      headline: `7-Day Pro Trial Active (${input.trialDaysRemaining} days left)`,
      detail: trialDate
        ? `You have full access to all 8 Intelligence Engines, Google Calendar sync, and background push until ${trialDate} — no card required.`
        : 'You have full access to all 8 Intelligence Engines, Google Calendar sync, and background push — no card required.',
      hasProAccess: true,
      requiresPaymentRecovery: false,
      canManagePortal: false,
    };
  }

  if (input.status === 'canceled') {
    return {
      state: 'canceled',
      badgeLabel: 'Subscription ended',
      headline: 'Pro subscription canceled — Free OS active',
      detail:
        'Your core FORMA workspace, saved data, and 12 monthly Personal AI runs remain available. Resubscribe anytime for $2/mo or $19.99/yr.',
      hasProAccess: false,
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
        'All manual workspace tools remain unlimited. Upgrade to FORMA Pro ($2/mo or $19.99/yr) for 250 monthly runs across all 8 Intelligence Engines.',
      hasProAccess: false,
      requiresPaymentRecovery: false,
      canManagePortal: false,
    };
  }

  if (input.trialEndsAt) {
    return {
      state: 'trial_ended',
      badgeLabel: 'Trial ended',
      headline: '7-day Pro trial ended — FORMA Free active',
      detail:
        'Your core workspace and 12 monthly Personal AI runs stay free forever. Upgrade for $2/mo or $19.99/yr to restore all 8 engines, Calendar sync, and push.',
      hasProAccess: false,
      requiresPaymentRecovery: false,
      canManagePortal: false,
    };
  }

  return {
    state: 'free_active',
    badgeLabel: 'FORMA Free',
    headline: 'FORMA Free ($0)',
    detail:
      'Complete personal workspace across work, projects, habits, gym, CRM, finance, and Vault, plus 12 monthly Personal AI runs.',
    hasProAccess: false,
    requiresPaymentRecovery: false,
    canManagePortal: false,
  };
}

export const FORMA_PLANS: readonly FormaPlanDefinition[] = [
  {
    id: 'personal',
    name: 'FORMA Free',
    tagline:
      'Build your life, not just task lists—complete core OS across work, business, habits, gym, and knowledge plus limited Personal AI.',
    monthlyPriceUsd: 0,
    yearlyPriceUsd: 0,
    features: [
      { label: 'Tasks, Projects, Calendar, Habits & Gym Splits' },
      { label: 'Agency CRM, Personal CRM, Finance, Academics & Vault' },
      { label: 'Limited Personal AI Assistant (12 runs/month)' },
      { label: 'Cloud Sync, Offline PWA, JSON & .ics Export' },
    ],
  },
  {
    id: 'pro',
    name: 'FORMA Pro',
    badge: '7-Day Trial',
    tagline:
      'Automatic 7-day trial with no card required, then $2/mo or $19.99/yr for all 8 Intelligence Engines & live automation.',
    monthlyPriceUsd: 2,
    yearlyPriceUsd: 19.99,
    features: [
      { label: '7-Day Cardless Pro Trial on New Accounts', highlight: true },
      { label: 'All 8 Specialized Intelligence Engines (250 runs/mo)', highlight: true },
      { label: 'Adaptive Replanning, Project Breakdown & Client Prep', highlight: true },
      { label: 'Two-Way Google Calendar Sync & Morning Push Briefings', highlight: true },
      { label: 'Everything in FORMA Free Included' },
    ],
  },
] as const;

export const PLAN_COMPARISON_ROWS: readonly PlanFeatureItem[] = [
  { label: 'Tasks, Projects, Calendar & Weekly Review', includedInPersonal: true, includedInPro: true },
  { label: 'Habits, Gym Splits, CRM, Finance, Academics & Vault', includedInPersonal: true, includedInPro: true },
  { label: 'Multi-device Cloud Sync + Offline PWA + .ics Export', includedInPersonal: true, includedInPro: true },
  { label: 'Personal Intelligence Engine (12/mo Free vs 250/mo Pro)', includedInPersonal: true, includedInPro: true },
  { label: '7-Day Pro Trial on Every New Account (No Card)', includedInPersonal: true, includedInPro: true },
  { label: 'Life Orchestration, Adaptive Planning & Project Execution AI', includedInPersonal: false, includedInPro: true },
  { label: 'Business Growth, Consistency, Reflection & Knowledge AI', includedInPersonal: false, includedInPro: true },
  { label: 'Two-Way Google Calendar Sync & Morning Web Push', includedInPersonal: false, includedInPro: true },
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

export function formatPlanPriceLabel(interval: BillingInterval): {
  amountLabel: string;
  cadenceLabel: string;
  effectiveMonthlyLabel: string;
} {
  const pro = FORMA_PLANS[1];
  if (interval === 'yearly') {
    const monthlyEq = pro.yearlyPriceUsd / 12;
    const formattedEq = Number.isInteger(monthlyEq) ? String(monthlyEq) : monthlyEq.toFixed(2);
    return {
      amountLabel: formatUsdAmount(pro.yearlyPriceUsd),
      cadenceLabel: 'per year',
      effectiveMonthlyLabel: `$${formattedEq}/mo billed annually`,
    };
  }
  return {
    amountLabel: formatUsdAmount(pro.monthlyPriceUsd),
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
  interval: BillingInterval
): string | null {
  if (!currencyCode || currencyCode === 'USD') return null;
  const entry = APPROX_USD_RATES[currencyCode];
  if (!entry) return null;
  const usd = interval === 'yearly' ? FORMA_PLANS[1].yearlyPriceUsd : FORMA_PLANS[1].monthlyPriceUsd;
  const converted = usd * entry.rate;
  const formatted =
    converted >= 100 ? Math.round(converted).toLocaleString('en-US') : converted.toFixed(2);
  return `Approx. ~${entry.symbol}${formatted} ${interval === 'yearly' ? '/yr' : '/mo'} (billed in USD)`;
}

export function getIntelligenceEngineMeta(id: IntelligenceEngineId): IntelligenceEngineMeta {
  return INTELLIGENCE_ENGINES.find((e) => e.id === id) ?? INTELLIGENCE_ENGINES[0];
}
