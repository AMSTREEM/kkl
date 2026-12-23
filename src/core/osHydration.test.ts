import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  normalizeClientRecord,
  normalizeCourseRecord,
  normalizeEventRecord,
  normalizeFinanceRecord,
  normalizeHabitRecord,
  normalizeProjectRecord,
  normalizeTaskRecord,
  normalizeVaultRecord,
} from './osValidation';
import {
  calculateActivityHeatmap,
  calculateDailyProgress,
  calculateWeeklySnapshot,
  computeHabitStreak,
  getProjectActionStepIds,
} from './osEngine';
import {
  buildBranchingQuestions,
  buildLifeProfileAiContext,
  buildRoomStarterAction,
  buildSeededTemplates,
  computeWeeklyAdaptationSuggestion,
  deriveEnvironmentFromLifeProfile,
  getPinnedDestinations,
  getPinnedViews,
  resolveDailyAnchors,
} from './lifeProfile';
import { HabitItem, ProjectOrGoal, UserLifeProfile } from '../types/os';

describe('legacy hydration & malformed record normalization', () => {
  it('normalizes partial and malformed records across all 8 OS collections safely', () => {
    const task = normalizeTaskRecord(
      {
        id: 'bad id with spaces!',
        title: '   ',
        domain: 'unknown_domain',
        status: 'invalid',
        priority: 'urgent',
        dueDate: 'not-a-date',
        dueTime: '25:99',
      },
      'owner_1',
      'task_fallback_1'
    );
    assert.equal(task.id, 'task_fallback_1');
    assert.equal(task.ownerId, 'owner_1');
    assert.equal(task.title, 'Untitled Task');
    assert.equal(task.domain, 'life');
    assert.equal(task.status, 'todo');
    assert.equal(task.priority, 'normal');
    assert.equal(task.dueDate, '');
    assert.equal(task.dueTime, '');

    const habit = normalizeHabitRecord(
      {
        completedDates: ['2026-12-20', 'bad-date', 42],
        targetDaysPerMonth: 'not-a-number',
      },
      'owner_1',
      'hab_1'
    );
    assert.deepEqual(habit.completedDates, ['2026-12-20']);
    assert.deepEqual(habit.missedDates, []);
    assert.equal(habit.targetDaysPerMonth, 20);
    assert.equal(habit.polarity, 'good');

    const project = normalizeProjectRecord(
      {
        kind: 'other',
        quarter: 'Q9',
        status: 'paused',
        actionSteps: 'not-an-array',
      },
      'owner_1',
      'proj_1'
    );
    assert.equal(project.kind, 'project');
    assert.equal(project.quarter, 'Q1');
    assert.equal(project.status, 'in_progress');
    assert.deepEqual(project.actionSteps, []);
    assert.deepEqual(project.completedActionStepIds, []);

    const course = normalizeCourseRecord(
      {
        credits: Number.NaN,
        gradePoints: 99,
      },
      'owner_1',
      'crs_1'
    );
    assert.equal(course.credits, 3);
    assert.equal(course.gradePoints, 5);

    const client = normalizeClientRecord(
      {
        stage: 'archived',
        monthlyValue: Number.POSITIVE_INFINITY,
        originalMonthlyValue: -50,
        originalCurrencyCode: 'INVALID',
      },
      'owner_1',
      'cli_1'
    );
    assert.equal(client.stage, 'lead');
    assert.equal(client.monthlyValue, 0);
    assert.equal(client.originalMonthlyValue, 0);
    assert.equal(client.originalCurrencyCode, undefined);

    const finance = normalizeFinanceRecord(
      {
        entryType: 'crypto',
        txType: 'wire',
        amount: Number.NaN,
        originalCurrencyCode: 'INVALID',
      },
      'owner_1',
      'fin_1'
    );
    assert.equal(finance.entryType, 'transaction');
    assert.equal(finance.txType, 'expense');
    assert.equal(finance.amount, 0);
    assert.equal(finance.originalCurrencyCode, undefined);

    const vault = normalizeVaultRecord(
      {
        kind: 'secret',
        status: 'deleted',
        url: 'javascript:alert(1)',
        contactTags: ['alpha', 123, 'alpha', '  beta  '],
      },
      'owner_1',
      'vlt_1'
    );
    assert.equal(vault.kind, 'note');
    assert.equal(vault.status, 'active');
    assert.equal(vault.url, '');
    assert.deepEqual(vault.contactTags, ['alpha', 'beta']);

    const evt = normalizeEventRecord(
      {
        kind: 'party',
        date: 'bad',
        allDay: false,
        startTime: '14:00',
        endTime: '09:00',
      },
      'owner_1',
      'evt_1'
    );
    assert.equal(evt.kind, 'event');
    assert.match(evt.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(evt.startTime, '14:00');
    assert.equal(evt.endTime, '');
  });

  it('guards undefined habit/project arrays inside osEngine calculations', () => {
    assert.equal(computeHabitStreak(undefined, '2026-12-23'), 0);

    const partialHabit = {
      id: 'h1',
      ownerId: 'u1',
      title: 'Walk',
      category: 'Health',
      polarity: 'good',
      targetDaysPerMonth: 20,
    } as unknown as HabitItem;

    const daily = calculateDailyProgress([], [partialHabit], '2026-12-23');
    assert.equal(daily.habitsTotal, 1);
    assert.equal(daily.habitsCompletedToday, 0);

    const heatmap = calculateActivityHeatmap([partialHabit], '2026-12-23', 7);
    assert.equal(heatmap.length, 7);

    const snap = calculateWeeklySnapshot([], [partialHabit], [], [], '2026-12-23');
    assert.equal(snap.habitCompletionPercent, 0);

    const partialProject = { id: 'p1' } as unknown as ProjectOrGoal;
    assert.deepEqual(getProjectActionStepIds(partialProject), []);
  });

  it('handles legacy or partial UserLifeProfile objects without throwing', () => {
    const partialProfile = {
      selectedAreas: undefined,
      primaryAreas: undefined,
      focusTags: undefined,
      areaConfigs: undefined,
      bottleneck: 'overwhelm',
      rhythm: undefined,
      seededTemplates: undefined,
    } as unknown as UserLifeProfile;

    assert.deepEqual(buildBranchingQuestions(partialProfile), []);
    assert.deepEqual(getPinnedViews(partialProfile), []);
    assert.deepEqual(getPinnedDestinations(partialProfile), []);
    assert.doesNotThrow(() => deriveEnvironmentFromLifeProfile(partialProfile));
    assert.doesNotThrow(() => buildSeededTemplates(partialProfile));
    assert.doesNotThrow(() => buildLifeProfileAiContext(partialProfile));
    assert.doesNotThrow(() => resolveDailyAnchors(partialProfile, 'morning'));
    assert.doesNotThrow(() => buildRoomStarterAction('tasks', partialProfile));

    const suggestion = computeWeeklyAdaptationSuggestion(
      partialProfile,
      {
        weekStartIso: '2026-12-17',
        days: {
          '2026-12-21': { dateIso: '2026-12-21', views: ['habits'], actions: 2 },
        },
        dismissedWeeks: [],
      },
      '2026-12-23'
    );
    assert.equal(suggestion, null);
  });
});
