import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateStackSavings,
  calculateYearlySavingsPercent,
  computeFoundingCohortSnapshot,
  computeTrialStatus,
  FORMA_PLANS,
  formatCohortDeadlineShort,
  formatPlanPriceLabel,
  formatRegionalPriceHint,
  FOUNDING_COHORT,
  FREE_MONTHLY_AI_LIMIT,
  INTELLIGENCE_ENGINES,
  OLD_STACK_TOTAL_MONTHLY_USD,
  OPERATOR_MONTHLY_AI_LIMIT,
  PLAN_COMPARISON_ROWS,
  PRO_MONTHLY_AI_LIMIT,
  PRO_TRIAL_DAYS,
  resolveSubscriptionLifecycle,
} from './billingPlans';

test('FORMA commercial plans expose transparent Free, $6.49/mo Pro, and $14.09/mo Operator pricing tiers', () => {
  assert.equal(FORMA_PLANS.length, 3);
  const [free, pro, operator] = FORMA_PLANS;
  assert.equal(free.id, 'free');
  assert.equal(free.monthlyPriceUsd, 0);
  assert.equal(pro.id, 'pro');
  assert.equal(pro.monthlyPriceUsd, 6.49);
  assert.equal(pro.yearlyPriceUsd, 59);
  assert.equal(operator.id, 'operator');
  assert.equal(operator.monthlyPriceUsd, 14.09);
  assert.equal(operator.yearlyPriceUsd, 129);

  assert.equal(calculateYearlySavingsPercent(6.49, 59), 24);
  assert.equal(calculateYearlySavingsPercent(14.09, 129), 24);
  assert.equal(FREE_MONTHLY_AI_LIMIT, 12);
  assert.equal(PRO_MONTHLY_AI_LIMIT, 250);
  assert.equal(OPERATOR_MONTHLY_AI_LIMIT, 1000);
  assert.equal(FOUNDING_COHORT.label, 'Founding Cohort #1');
  assert.equal(FOUNDING_COHORT.maxSeats, 250);
  assert.equal(FOUNDING_COHORT.priceLockForever, true);
  assert.equal(FOUNDING_COHORT.postCohortProMonthly, 12);
  assert.ok(OLD_STACK_TOTAL_MONTHLY_USD >= 50);

  assert.equal(INTELLIGENCE_ENGINES.length, 8);
  assert.equal(INTELLIGENCE_ENGINES.filter((e) => e.tier === 'free').length, 1);
  assert.equal(INTELLIGENCE_ENGINES.filter((e) => e.tier === 'pro').length, 7);
});

test('formatPlanPriceLabel formats monthly and annual cadences accurately for Pro and Operator', () => {
  const proMonthly = formatPlanPriceLabel('monthly', 'pro');
  assert.equal(proMonthly.amountLabel, '$6.49');
  assert.equal(proMonthly.cadenceLabel, 'per month');

  const proYearly = formatPlanPriceLabel('yearly', 'pro');
  assert.equal(proYearly.amountLabel, '$59');
  assert.equal(proYearly.effectiveMonthlyLabel, '$4.92/mo billed annually');

  const opMonthly = formatPlanPriceLabel('monthly', 'operator');
  assert.equal(opMonthly.amountLabel, '$14.09');

  const opYearly = formatPlanPriceLabel('yearly', 'operator');
  assert.equal(opYearly.amountLabel, '$129');
  assert.equal(opYearly.effectiveMonthlyLabel, '$10.75/mo billed annually');

  assert.ok(PLAN_COMPARISON_ROWS.some((r) => r.includedInPro && !r.includedInFree));
  assert.ok(PLAN_COMPARISON_ROWS.some((r) => r.includedInOperator && !r.includedInPro));
  assert.ok(
    PLAN_COMPARISON_ROWS.some(
      (r) => /Vault|Habits|Academics/i.test(r.label) && r.includedInFree
    )
  );
  assert.equal(formatRegionalPriceHint('USD', 'monthly', 'pro'), null);
  assert.ok(formatRegionalPriceHint('EUR', 'monthly', 'pro')?.includes('€'));
  assert.ok(formatRegionalPriceHint('NGN', 'monthly', 'operator')?.includes('₦'));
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

test('resolveSubscriptionLifecycle distinguishes Free, Trial, Day-5 urgency, Pro, Operator, and clean Free fallback', () => {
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

  const expiring = resolveSubscriptionLifecycle({
    ...base,
    trialActive: true,
    trialDaysRemaining: 2,
    status: 'trialing',
  });
  assert.equal(expiring.state, 'trial_expiring');
  assert.match(expiring.headline, /Morning Briefing & Recovery Engine pause in 48 hours/i);

  const trialEnded = resolveSubscriptionLifecycle({
    ...base,
    trialEndsAt: '2026-06-08T12:00:00.000Z',
  });
  assert.equal(trialEnded.state, 'trial_ended');
  assert.equal(trialEnded.hasProAccess, false);
  assert.match(trialEnded.detail, /free forever/i);

  assert.equal(
    resolveSubscriptionLifecycle({ ...base, isPro: true, planTier: 'pro', status: 'active', planInterval: 'monthly' }).state,
    'pro_monthly'
  );
  assert.equal(
    resolveSubscriptionLifecycle({ ...base, isPro: true, planTier: 'pro', status: 'active', planInterval: 'yearly' }).state,
    'pro_annual'
  );

  const opMonthly = resolveSubscriptionLifecycle({
    ...base,
    isPro: true,
    planTier: 'operator',
    status: 'active',
    planInterval: 'monthly',
  });
  assert.equal(opMonthly.state, 'operator_monthly');
  assert.equal(opMonthly.hasOperatorAccess, true);

  const opYearly = resolveSubscriptionLifecycle({
    ...base,
    isPro: true,
    planTier: 'operator',
    status: 'active',
    planInterval: 'yearly',
  });
  assert.equal(opYearly.state, 'operator_annual');
  assert.equal(opYearly.hasOperatorAccess, true);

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

test('computeFoundingCohortSnapshot transitions Pro pricing when seats fill or deadline passes', () => {
  const open = computeFoundingCohortSnapshot({
    claimedSeats: 0,
    maxSeats: 250,
    deadlineIso: '2027-01-31T23:59:59.000Z',
    nowMs: Date.parse('2026-12-26T00:00:00.000Z'),
  });
  assert.equal(open.isOpen, true);
  assert.equal(open.remainingSeats, 250);
  assert.equal(open.activeProMonthlyUsd, 6.49);
  assert.equal(open.activeProYearlyUsd, 59);
  assert.equal(open.closedReason, null);

  const filled = computeFoundingCohortSnapshot({
    claimedSeats: 250,
    maxSeats: 250,
    deadlineIso: '2027-01-31T23:59:59.000Z',
    nowMs: Date.parse('2026-12-26T00:00:00.000Z'),
  });
  assert.equal(filled.isOpen, false);
  assert.equal(filled.remainingSeats, 0);
  assert.equal(filled.closedReason, 'seats_filled');
  assert.equal(filled.activeProMonthlyUsd, 12);
  assert.equal(filled.activeProYearlyUsd, 109);

  const expired = computeFoundingCohortSnapshot({
    claimedSeats: 42,
    maxSeats: 250,
    deadlineIso: '2026-12-01T23:59:59.000Z',
    nowMs: Date.parse('2026-12-26T00:00:00.000Z'),
  });
  assert.equal(expired.isOpen, false);
  assert.equal(expired.remainingSeats, 208);
  assert.equal(expired.closedReason, 'deadline_passed');
  assert.equal(expired.activeProMonthlyUsd, 12);
  assert.equal(expired.activeProYearlyUsd, 109);

  assert.equal(formatCohortDeadlineShort('2027-01-31T23:59:59.000Z'), 'Jan 31, 2027');
  assert.equal(formatCohortDeadlineShort(null), null);
});

test('calculateStackSavings computes exact monthly and yearly savings across replaced tools', () => {
  const full = calculateStackSavings(4, 6.49);
  assert.equal(full.replacedCount, 4);
  assert.equal(full.legacyMonthlyUsd, 64);
  assert.equal(full.monthlySavingsUsd, 57.51);
  assert.equal(full.yearlySavingsUsd, 690);

  const single = calculateStackSavings(1, 14.09);
  assert.equal(single.replacedCount, 1);
  assert.equal(single.legacyMonthlyUsd, 34);
  assert.equal(single.monthlySavingsUsd, 19.91);
});
