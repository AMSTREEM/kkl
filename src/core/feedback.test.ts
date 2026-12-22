import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateDayStatus,
  getSafeErrorCopy,
  isHabitMilestoneCount,
  pickFeedbackMessage,
} from './feedback';

test('pickFeedbackMessage avoids immediate repeats and respects tone pools', () => {
  const first = pickFeedbackMessage('gentle', 'taskCompleted', undefined, 0);
  const second = pickFeedbackMessage('gentle', 'taskCompleted', first.index, 0);
  assert.notEqual(first.message, second.message);
  assert.notEqual(first.index, second.index);

  const quiet = pickFeedbackMessage('quiet', 'taskCompleted', undefined, 0);
  assert.ok(quiet.message.length <= 12);

  const direct = pickFeedbackMessage('direct', 'missedTask', undefined, 0);
  assert.ok(!direct.message.toLowerCase().includes('guilt'));
});

test('isHabitMilestoneCount detects intentional calm milestones only', () => {
  assert.equal(isHabitMilestoneCount(3), true);
  assert.equal(isHabitMilestoneCount(7), true);
  assert.equal(isHabitMilestoneCount(30), true);
  assert.equal(isHabitMilestoneCount(4), false);
  assert.equal(isHabitMilestoneCount(0), false);
});

test('evaluateDayStatus computes strong day from real records only', () => {
  assert.equal(
    evaluateDayStatus({ completedTodayCount: 0, habitsLoggedTodayCount: 0 }).isStrongDay,
    false
  );
  const strong = evaluateDayStatus({
    completedTodayCount: 2,
    habitsLoggedTodayCount: 1,
    focusMinutesToday: 30,
  });
  assert.equal(strong.isStrongDay, true);
  assert.equal(strong.summary, '2 tasks done · 1 habit logged · 30 min focused');
});

test('getSafeErrorCopy never leaks technical codes or stack jargon', () => {
  const kinds = [
    'ai_unavailable',
    'auth_required',
    'rate_limited',
    'load_failed',
    'save_failed',
    'sync_pending',
    'render_error',
  ] as const;
  for (const k of kinds) {
    const copy = getSafeErrorCopy(k);
    assert.ok(copy.title.length > 0);
    assert.ok(copy.body.length > 0);
    assert.ok(!/permission-denied|firestore|stack|exception|500|403/i.test(copy.body));
  }
});
