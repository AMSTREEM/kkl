import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateYearlySavingsPercent,
  computeTrialStatus,
  FORMA_PLANS,
  formatPlanPriceLabel,
  formatRegionalPriceHint,
  FREE_MONTHLY_AI_LIMIT,
  INTELLIGENCE_ENGINES,
  PLAN_COMPARISON_ROWS,
  PRO_MONTHLY_AI_LIMIT,
  PRO_TRIAL_DAYS,
  resolveSubscriptionLifecycle,
} from './billingPlans';

test('FORMA commercial plans expose transparent Free and $2/mo Pro pricing tiers', () => {
  assert.equal(FORMA_PLANS.length, 2);
  assert.equal(FORMA_PLANS[0].monthlyPriceUsd, 0);
  assert.equal(FORMA_PLANS[1].monthlyPriceUsd, 2);
  assert.equal(FORMA_PLANS[1].yearlyPriceUsd, 19.99);
  assert.equal(calculateYearlySavingsPercent(2, 19.99), 17);
  assert.equal(FREE_MONTHLY_AI_LIMIT, 12);
  assert.equal(PRO_MONTHLY_AI_LIMIT, 250);
  assert.equal(INTELLIGENCE_ENGINES.length, 8);
  assert.equal(INTELLIGENCE_ENGINES.filter((e) => e.tier === 'free').length, 1);
  assert.equal(INTELLIGENCE_ENGINES.filter((e) => e.tier === 'pro').length, 7);
});

test('formatPlanPriceLabel formats monthly and annual cadences accurately', () => {
  const monthly = formatPlanPriceLabel('monthly');
  assert.equal(monthly.amountLabel, '$2');
  assert.equal(monthly.cadenceLabel, 'per month');

  const yearly = formatPlanPriceLabel('yearly');
  assert.equal(yearly.amountLabel, '$19.99');
  assert.equal(yearly.effectiveMonthlyLabel, '$1.67/mo billed annually');
  assert.ok(PLAN_COMPARISON_ROWS.some((r) => r.includedInPro && !r.includedInPersonal));
  assert.ok(PLAN_COMPARISON_ROWS.some((r) => /CRM|Finance|Academics/i.test(r.label) && r.includedInPersonal));
  assert.equal(formatRegionalPriceHint('USD', 'monthly'), null);
  assert.ok(formatRegionalPriceHint('EUR', 'monthly')?.includes('€'));
});

test('computeTrialStatus calculates 7-day Pro trial window accurately', () => {
  assert.equal(PRO_TRIAL_DAYS, 7);
  const createdIso = '2026-06-01T12:00:00.000Z';
  const createdMs = Date.parse(createdIso);

  const day1 = computeTrialStatus(createdIso, createdMs + 60_000);
  assert.equal(day1.trialActive, true);
  assert.equal(day1.trialDaysRemaining, PRO_TRIAL_DAYS);
  assert.equal(day1.trialEndsAt, '2026-06-08T12:00:00.000Z');

  const day7LastHour = computeTrialStatus(
    createdIso,
    createdMs + (PRO_TRIAL_DAYS * 86_400_000 - 3_600_000)
  );
  assert.equal(day7LastHour.trialActive, true);
  assert.equal(day7LastHour.trialDaysRemaining, 1);

  const expired = computeTrialStatus(createdIso, createdMs + PRO_TRIAL_DAYS * 86_400_000 + 1000);
  assert.equal(expired.trialActive, false);
  assert.equal(expired.trialDaysRemaining, 0);

  const invalid = computeTrialStatus(null, createdMs);
  assert.equal(invalid.trialActive, false);
  assert.equal(invalid.trialDaysRemaining, 0);
  assert.equal(invalid.trialEndsAt, null);
});

test('resolveSubscriptionLifecycle cleanly distinguishes all 10 subscription states', () => {
  const base = {
    isPro: false,
    trialActive: false,
    trialDaysRemaining: 0,
    trialEndsAt: null,
    planInterval: null,
    status: 'free' as const,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    canceledAt: null,
    aiRemaining: 10,
  };

  assert.equal(resolveSubscriptionLifecycle(base).state, 'free_active');
  assert.equal(resolveSubscriptionLifecycle({ ...base, aiRemaining: 0 }).state, 'free_exhausted');
  assert.equal(
    resolveSubscriptionLifecycle({ ...base, trialActive: true, trialDaysRemaining: 5, status: 'trialing' }).state,
    'trial_active'
  );
  assert.equal(
    resolveSubscriptionLifecycle({ ...base, trialActive: true, trialDaysRemaining: 2, status: 'trialing' }).state,
    'trial_expiring'
  );
  assert.equal(
    resolveSubscriptionLifecycle({ ...base, trialEndsAt: '2026-06-08T12:00:00.000Z' }).state,
    'trial_ended'
  );
  assert.equal(
    resolveSubscriptionLifecycle({ ...base, isPro: true, status: 'active', planInterval: 'monthly' }).state,
    'pro_monthly'
  );
  assert.equal(
    resolveSubscriptionLifecycle({ ...base, isPro: true, status: 'active', planInterval: 'yearly' }).state,
    'pro_annual'
  );
  assert.equal(
    resolveSubscriptionLifecycle({
      ...base,
      isPro: true,
      status: 'active',
      planInterval: 'monthly',
      cancelAtPeriodEnd: true,
      currentPeriodEnd: '2026-07-01T00:00:00.000Z',
    }).state,
    'cancel_pending'
  );
  assert.equal(
    resolveSubscriptionLifecycle({ ...base, status: 'canceled' }).state,
    'canceled'
  );
  assert.equal(
    resolveSubscriptionLifecycle({ ...base, status: 'past_due' }).state,
    'past_due'
  );
});
