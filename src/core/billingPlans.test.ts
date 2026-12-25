import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateYearlySavingsPercent,
  FORMA_PLANS,
  formatPlanPriceLabel,
  PLAN_COMPARISON_ROWS,
} from './billingPlans';

test('FORMA commercial plans expose transparent Personal and Pro pricing tiers', () => {
  assert.equal(FORMA_PLANS.length, 2);
  assert.equal(FORMA_PLANS[0].monthlyPriceUsd, 0);
  assert.equal(FORMA_PLANS[1].monthlyPriceUsd, 12);
  assert.equal(FORMA_PLANS[1].yearlyPriceUsd, 96);
  assert.equal(calculateYearlySavingsPercent(12, 96), 33);
});

test('formatPlanPriceLabel formats monthly and annual cadences accurately', () => {
  const monthly = formatPlanPriceLabel('monthly');
  assert.equal(monthly.amountLabel, '$12');
  assert.equal(monthly.cadenceLabel, 'per month');

  const yearly = formatPlanPriceLabel('yearly');
  assert.equal(yearly.amountLabel, '$96');
  assert.equal(yearly.effectiveMonthlyLabel, '$8/mo billed annually');
  assert.ok(PLAN_COMPARISON_ROWS.some((r) => r.includedInPro && !r.includedInPersonal));
});
