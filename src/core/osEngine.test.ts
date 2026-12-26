import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateActivityHeatmap,
  calculateAgencyMetrics,
  calculateAreaBalance,
  calculateDailyProgress,
  calculateFinanceSummary,
  calculateGPA,
  calculateHabitBehaviorInsights,
  calculateMonthlyCashflowSeries,
  calculateProjectProgress,
  calculateWeeklySnapshot,
  clearRefField,
  computeHabitStreak,
  convertCurrencyAmount,
  daysUntilIso,
  mergeRecordsById,
  resolveDisplayedAmount,
} from './osEngine';
import { validateEntityReferences, validateEventTimeRange } from './osValidation';
import { createStarterOsWorkspace } from './osSeed';

test('currency conversion preserves original amount with zero repeated-switch drift', () => {
  const originalUsd = 3200;
  const toNgn = resolveDisplayedAmount(originalUsd, originalUsd, 'USD', 'NGN');
  const toGbp = resolveDisplayedAmount(toNgn, originalUsd, 'USD', 'GBP');
  const toEur = resolveDisplayedAmount(toGbp, originalUsd, 'USD', 'EUR');
  const backToUsd = resolveDisplayedAmount(toEur, originalUsd, 'USD', 'USD');
  assert.equal(backToUsd, originalUsd);
  assert.equal(convertCurrencyAmount(100, 'USD', 'USD'), 100);
  assert.ok(toNgn > 4_000_000);
});

test('calculateGPA supports both 4.0 standard and 5.0 inverted scales', () => {
  const sampleCourses = [
    {
      id: 'c1',
      ownerId: 'test',
      code: 'CS 301',
      name: 'Algorithms',
      instructor: 'Dr. Lin',
      schedule: 'Mon / Wed',
      credits: 4,
      gradePoints: 4.0,
      letterGrade: 'A',
      semester: 'Spring 2027',
    },
    {
      id: 'c2',
      ownerId: 'test',
      code: 'DES 214',
      name: 'Information Architecture',
      instructor: 'Prof. Okafor',
      schedule: 'Tue / Thu',
      credits: 3,
      gradePoints: 3.7,
      letterGrade: 'A-',
      semester: 'Spring 2027',
    },
    {
      id: 'c3',
      ownerId: 'test',
      code: 'STAT 210',
      name: 'Probability',
      instructor: 'Dr. Patel',
      schedule: 'Fri',
      credits: 3,
      gradePoints: 3.5,
      letterGrade: 'B+',
      semester: 'Spring 2027',
    },
  ];
  const gpa4 = calculateGPA(sampleCourses, '4.0');
  assert.equal(gpa4.totalCredits, 10);
  assert.equal(gpa4.gpa, 3.76);
  assert.equal(gpa4.standingLabel, "Dean's List");

  const lowInverted = calculateGPA(
    [
      { ...sampleCourses[0], credits: 3, gradePoints: 1.25 },
      { ...sampleCourses[1], credits: 3, gradePoints: 1.5 },
    ],
    '5.0_ph'
  );
  assert.equal(lowInverted.standingLabel, 'University Scholar');
});

test('calculateFinanceSummary computes balances, monthly cashflow, and normalized subscriptions', () => {
  const seed = createStarterOsWorkspace('test', '2026-12-20');
  const summary = calculateFinanceSummary(seed.finance, '2026-12');
  // Accounts: 8450 + 12000 = 20450; income: +3200; expenses: -1450 -165 = -1615 => 22035
  assert.equal(summary.totalBalance, 22035);
  assert.equal(summary.monthlyIncome, 3200);
  assert.equal(summary.monthlyExpense, 1615);
  assert.equal(summary.monthlyNet, 1585);
  // Subscriptions: 42 monthly + (180 / 12 = 15) => 57
  assert.equal(summary.monthlySubscriptions, 57);
  assert.equal(summary.expenseByCategory[0].category, 'Housing');
});

test('calculateHabitBehaviorInsights never counts unlogged unknown dates as missed', () => {
  const anchor = '2026-12-20';
  const insights = calculateHabitBehaviorInsights(
    [
      {
        id: 'h1',
        ownerId: 'u1',
        title: 'Daily Walk',
        category: 'Health',
        polarity: 'good',
        targetDaysPerMonth: 20,
        completedDates: ['2026-12-20', '2026-12-19', '2026-12-18'],
        missedDates: ['2026-12-17'],
        scheduleDays: [0, 1, 2, 3, 4, 5, 6],
        trackingStartDate: '2026-12-10',
      },
    ],
    anchor,
    28
  );
  const rec = insights.records[0];
  assert.equal(rec.completed, 3);
  assert.equal(rec.missed, 1);
  assert.equal(rec.classified, 4);
  assert.equal(rec.unknown, 7); // Dec 10..16 unlogged
  assert.equal(rec.completionRate, 75);
  assert.equal(insights.mostConsistent?.habitId, 'h1');
  assert.equal(insights.needsAttention?.habitId, 'h1');

  const perfectOnly = calculateHabitBehaviorInsights(
    [
      {
        id: 'h_perfect',
        ownerId: 'u1',
        title: 'Reading',
        category: 'Study',
        polarity: 'good',
        targetDaysPerMonth: 20,
        completedDates: ['2026-12-20', '2026-12-19', '2026-12-18'],
        missedDates: [],
        scheduleDays: [0, 1, 2, 3, 4, 5, 6],
        trackingStartDate: '2026-12-18',
      },
    ],
    anchor,
    28
  );
  assert.equal(perfectOnly.mostConsistent?.habitId, 'h_perfect');
  assert.equal(perfectOnly.needsAttention, null);
});

test('computeHabitStreak counts consecutive active days ending today or yesterday', () => {
  assert.equal(computeHabitStreak(['2026-12-18', '2026-12-19', '2026-12-20'], '2026-12-20'), 3);
  assert.equal(computeHabitStreak(['2026-12-18', '2026-12-19'], '2026-12-20'), 2);
  assert.equal(computeHabitStreak(['2026-12-16'], '2026-12-20'), 0);
});

test('calculateProjectProgress combines action steps and linked tasks accurately', () => {
  const seed = createStarterOsWorkspace('test', '2026-12-20');
  const proj = seed.projects.find((p) => p.id === 'proj_agency_launch')!;
  // 3 steps (1 done) + 2 linked tasks (1 done) = 2/5 = 40%
  const progress = calculateProjectProgress(proj, seed.tasks);
  assert.equal(progress, 40);
  const doneProj = { ...proj, status: 'completed' as const };
  assert.equal(calculateProjectProgress(doneProj, seed.tasks), 100);
});

test('calculateAgencyMetrics, calculateDailyProgress, and calculateAreaBalance return coherent summaries', () => {
  const seed = createStarterOsWorkspace('test', '2026-12-20');
  const agency = calculateAgencyMetrics(seed.clients);
  assert.equal(agency.activeRetainers, 1);
  assert.equal(agency.monthlyRecurringRevenue, 3200);
  assert.equal(agency.pipelineValue, 4200);

  const daily = calculateDailyProgress(seed.tasks, seed.habits, '2026-12-20');
  assert.ok(daily.overallPercent >= 0 && daily.overallPercent <= 100);

  const balance = calculateAreaBalance(seed.projects, seed.tasks, seed.events);
  assert.equal(balance.length, 8);
});

test('clearRefField clears dangling parent links and reports modified record IDs', () => {
  const seed = createStarterOsWorkspace('test', '2026-12-20');
  const res = clearRefField(seed.tasks, 'projectId', 'proj_agency_launch');
  assert.equal(res.changedIds.length, 2);
  assert.ok(res.updated.every((t) => t.projectId !== 'proj_agency_launch'));
});

test('mergeRecordsById deduplicates paginated records while keeping incoming updates', () => {
  const merged = mergeRecordsById(
    [
      { id: 'a', v: 1 },
      { id: 'b', v: 1 },
    ],
    [
      { id: 'b', v: 2 },
      { id: 'c', v: 1 },
    ]
  );
  assert.equal(merged.length, 3);
  assert.equal(merged.find((x) => x.id === 'b')?.v, 2);
});

test('validateEventTimeRange and validateEntityReferences enforce integrity rules', () => {
  assert.equal(validateEventTimeRange(false, '09:00', '10:30'), null);
  assert.equal(validateEventTimeRange(true, 'bad', 'time'), null);
  assert.ok(validateEventTimeRange(false, '14:00', '13:00'));
  assert.ok(validateEventTimeRange(false, '', '10:00'));

  const okRef = validateEntityReferences(
    { projectId: 'p1', courseId: 'c1', clientId: '' },
    { projectIds: new Set(['p1']), courseIds: new Set(['c1']), clientIds: new Set() }
  );
  assert.equal(okRef.valid, true);

  const badRef = validateEntityReferences(
    { projectId: 'missing' },
    { projectIds: new Set(['p1']), courseIds: new Set(), clientIds: new Set() }
  );
  assert.equal(badRef.valid, false);
  assert.equal(badRef.warnings.length, 1);
});

test('calculateActivityHeatmap computes 70-day intensity levels accurately', () => {
  const cells = calculateActivityHeatmap(
    [
      {
        id: 'h1',
        ownerId: 'u',
        title: 'Read',
        category: 'Study',
        polarity: 'good',
        targetDaysPerMonth: 20,
        completedDates: ['2026-12-20', '2026-12-19'],
      },
      {
        id: 'h2',
        ownerId: 'u',
        title: 'Walk',
        category: 'Health',
        polarity: 'good',
        targetDaysPerMonth: 20,
        completedDates: ['2026-12-20'],
      },
    ],
    '2026-12-20',
    70
  );
  assert.equal(cells.length, 70);
  const today = cells[cells.length - 1];
  const yesterday = cells[cells.length - 2];
  assert.equal(today.iso, '2026-12-20');
  assert.equal(today.intensity, 4);
  assert.equal(yesterday.iso, '2026-12-19');
  assert.equal(yesterday.intensity, 2);
});

test('calculateMonthlyCashflowSeries, calculateWeeklySnapshot, and daysUntilIso work accurately', () => {
  const seed = createStarterOsWorkspace('test', '2026-12-20');
  const series = calculateMonthlyCashflowSeries(
    [
      ...seed.finance,
      {
        id: 'tx_prev',
        ownerId: 'test',
        entryType: 'transaction',
        title: 'Nov retainer',
        amount: 2500,
        txType: 'income',
        category: 'Client',
        accountName: 'Main',
        date: '2026-11-12',
      },
    ],
    '2026-12-20',
    6
  );
  assert.equal(series.length, 6);
  assert.equal(series[5].monthKey, '2026-12');
  assert.equal(series[5].income, 3200);
  assert.equal(series[5].expense, 1615);
  assert.equal(series[5].net, 1585);
  assert.equal(series[4].monthKey, '2026-11');
  assert.equal(series[4].income, 2500);

  const snap = calculateWeeklySnapshot(seed.tasks, seed.habits, seed.projects, seed.events, '2026-12-20');
  assert.ok(snap.activeProjects >= 1);
  assert.ok(snap.habitCompletionPercent >= 0 && snap.habitCompletionPercent <= 100);
  assert.equal(daysUntilIso('2026-12-25', '2026-12-20'), 5);
  assert.equal(daysUntilIso('2026-12-18', '2026-12-20'), -2);
  assert.equal(daysUntilIso('', '2026-12-20'), null);
});

