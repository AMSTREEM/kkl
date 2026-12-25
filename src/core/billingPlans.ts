export type BillingPlanId = 'personal' | 'pro';
export type BillingInterval = 'monthly' | 'yearly';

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

export const FORMA_PLANS: readonly FormaPlanDefinition[] = [
  {
    id: 'personal',
    name: 'Personal',
    tagline: 'Quiet daily clarity for solo focus and personal reflection.',
    monthlyPriceUsd: 0,
    yearlyPriceUsd: 0,
    features: [
      { label: 'Daily 3-Action Cap & Light Day' },
      { label: 'Tasks, Projects, Habits & Vault' },
      { label: 'Focus Timer & Weekly Review' },
      { label: 'Standard .ics Calendar Export' },
    ],
  },
  {
    id: 'pro',
    name: 'FORMA Pro',
    badge: 'Pro',
    tagline: 'Live calendar sync, background reminders, and full AI workspace orchestration.',
    monthlyPriceUsd: 12,
    yearlyPriceUsd: 96,
    features: [
      { label: 'Everything in Personal', highlight: true },
      { label: 'Live Two-Way Google Calendar Sync', highlight: true },
      { label: 'Background Device Push Briefings', highlight: true },
      { label: 'Full FORMA AI Architect & Copilot', highlight: true },
      { label: 'Client CRM, Ledger & GPA Suites' },
    ],
  },
] as const;

export const PLAN_COMPARISON_ROWS: readonly PlanFeatureItem[] = [
  { label: 'Daily Three-Action Cap & Light Day', includedInPersonal: true, includedInPro: true },
  { label: 'Tasks, Projects, Habits & Vault', includedInPersonal: true, includedInPro: true },
  { label: 'Multi-device Cloud Sync + Offline PWA', includedInPersonal: true, includedInPro: true },
  { label: 'Full JSON & .ics Calendar Export', includedInPersonal: true, includedInPro: true },
  { label: 'Live Two-Way Google Calendar Sync', includedInPersonal: false, includedInPro: true },
  { label: 'Background Web Push Morning Briefings', includedInPersonal: false, includedInPro: true },
  { label: 'FORMA AI Environment Architect & Copilot', includedInPersonal: false, includedInPro: true },
  { label: 'Client Pipeline, Finance Ledger & Academics', includedInPersonal: false, includedInPro: true },
];

export function calculateYearlySavingsPercent(monthlyUsd: number, yearlyUsd: number): number {
  if (monthlyUsd <= 0) return 0;
  const fullYear = monthlyUsd * 12;
  if (yearlyUsd >= fullYear) return 0;
  return Math.round(((fullYear - yearlyUsd) / fullYear) * 100);
}

export function formatPlanPriceLabel(interval: BillingInterval): {
  amountLabel: string;
  cadenceLabel: string;
  effectiveMonthlyLabel: string;
} {
  const pro = FORMA_PLANS[1];
  if (interval === 'yearly') {
    const monthlyEq = Math.round(pro.yearlyPriceUsd / 12);
    return {
      amountLabel: `$${pro.yearlyPriceUsd}`,
      cadenceLabel: 'per year',
      effectiveMonthlyLabel: `$${monthlyEq}/mo billed annually`,
    };
  }
  return {
    amountLabel: `$${pro.monthlyPriceUsd}`,
    cadenceLabel: 'per month',
    effectiveMonthlyLabel: 'Cancel anytime',
  };
}
