import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyCloseSummary,
  getDailyCloseStorageKey,
  isDailyCloseValidForDate,
} from './dailyLoop';

test('getDailyCloseStorageKey sanitizes owner ids safely', () => {
  assert.equal(getDailyCloseStorageKey(''), 'forma_daily_close_v1:preview');
  assert.equal(getDailyCloseStorageKey('user:abc/123?x=1'), 'forma_daily_close_v1:userabc123x1');
  assert.equal(getDailyCloseStorageKey('owner_42-z'), 'forma_daily_close_v1:owner_42-z');
});

test('isDailyCloseValidForDate matches exact date only', () => {
  const rec = {
    closedDateIso: '2026-12-26',
    closedAt: '2026-12-26T20:00:00.000Z',
    consistencyAtClose: 84,
    bigMoveDone: true,
    habitsDone: 2,
    habitsTotal: 3,
  };
  assert.equal(isDailyCloseValidForDate(rec, '2026-12-26'), true);
  assert.equal(isDailyCloseValidForDate(rec, '2026-12-27'), false);
  assert.equal(isDailyCloseValidForDate(null, '2026-12-26'), false);
});

test('buildDailyCloseSummary caps habit count at 3 and adapts headline cleanly', () => {
  const empty = buildDailyCloseSummary({
    hasBigMove: false,
    bigMoveDone: false,
    habitsDone: 0,
    habitsTotal: 0,
    consistencyPct: 50,
  });
  assert.equal(empty.totalCount, 0);
  assert.equal(empty.readyToClose, true);

  const shippedAll = buildDailyCloseSummary({
    hasBigMove: true,
    bigMoveDone: true,
    habitsDone: 5,
    habitsTotal: 6,
    consistencyPct: 92,
  });
  assert.equal(shippedAll.completionCount, 4);
  assert.equal(shippedAll.totalCount, 4);
  assert.match(shippedAll.headline, /done/i);
  assert.match(shippedAll.detail, /92%/);

  const bigMoveOnly = buildDailyCloseSummary({
    hasBigMove: true,
    bigMoveDone: true,
    habitsDone: 1,
    habitsTotal: 3,
    consistencyPct: 78,
  });
  assert.equal(bigMoveOnly.completionCount, 2);
  assert.equal(bigMoveOnly.totalCount, 4);
  assert.match(bigMoveOnly.headline, /Big Move shipped/i);

  const wrapEarly = buildDailyCloseSummary({
    hasBigMove: true,
    bigMoveDone: false,
    habitsDone: 1,
    habitsTotal: 2,
    consistencyPct: 65,
  });
  assert.equal(wrapEarly.completionCount, 1);
  assert.equal(wrapEarly.totalCount, 3);
  assert.match(wrapEarly.headline, /no guilt/i);
});
