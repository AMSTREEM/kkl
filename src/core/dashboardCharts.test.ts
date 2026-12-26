import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildActiveProjectsPulse,
  buildCashflowForecast90d,
  buildClientPipelineStages,
  buildFocusSchedulePulse7d,
  buildMonthlyCashflowSeries,
  buildTaskVelocity14d,
  evaluateFocusShield,
} from './dashboardCharts';
import type { AgencyClient, FinanceEntry, OsCalendarEvent, ProjectOrGoal, TaskItem } from '../types/os';

function makeTask(overrides: Partial<TaskItem> = {}): TaskItem {
  return {
    id: 't1',
    ownerId: 'u1',
    title: 'Ship feature',
    priority: 'normal',
    status: 'todo',
    dueDate: '2026-12-26',
    domain: 'life',
    areaId: 'personal_dev',
    isExam: false,
    notes: '',
    ...overrides,
  };
}

function makeProject(overrides: Partial<ProjectOrGoal> = {}): ProjectOrGoal {
  return {
    id: 'p1',
    ownerId: 'u1',
    title: 'Launch MVP',
    kind: 'project',
    domain: 'life',
    areaId: 'personal_dev',
    quarter: 'Q4',
    status: 'in_progress',
    purpose: 'Ship v1',
    actionSteps: ['Step 1', 'Step 2'],
    completedActionStepIds: [],
    dueDate: '2027-01-15',
    ...overrides,
  };
}

test('buildTaskVelocity14d aggregates real done counts by completion date across 14 days', () => {
  const tasks: TaskItem[] = [
    makeTask({ id: '1', status: 'done', updatedAt: '2026-12-26T10:00:00Z' }),
    makeTask({ id: '2', status: 'done', updatedAt: '2026-12-26T14:00:00Z' }),
    makeTask({ id: '3', status: 'done', dueDate: '2026-12-24', updatedAt: undefined }),
    makeTask({ id: '4', status: 'todo' }),
    makeTask({ id: '5', status: 'done', updatedAt: '2026-11-01T09:00:00Z' }), // out of 14d window
  ];

  const summary = buildTaskVelocity14d(tasks, '2026-12-26');
  assert.equal(summary.points.length, 14);
  assert.equal(summary.doneToday, 2);
  assert.equal(summary.totalCompleted14d, 3);
  assert.equal(summary.openCount, 1);
  assert.equal(summary.peakCount, 2);
  assert.equal(summary.points[13].isToday, true);
  assert.equal(summary.points[13].completedCount, 2);
});

test('buildActiveProjectsPulse ranks in-progress projects first and calculates task counts', () => {
  const projects: ProjectOrGoal[] = [
    makeProject({ id: 'p-hold', status: 'on_hold', title: 'Paused' }),
    makeProject({ id: 'p-done', status: 'completed', title: 'Done' }),
    makeProject({ id: 'p-plan', status: 'not_started', title: 'Backlog', dueDate: '2026-12-28' }),
    makeProject({
      id: 'p-live',
      status: 'in_progress',
      title: 'Main Build',
      actionSteps: ['A', 'B'],
      completedActionStepIds: [],
      dueDate: '2027-01-10',
    }),
  ];
  const tasks: TaskItem[] = [
    makeTask({ id: 't1', projectId: 'p-live', status: 'done' }),
    makeTask({ id: 't2', projectId: 'p-live', status: 'todo' }),
  ];

  const pulse = buildActiveProjectsPulse(projects, tasks, 3);
  assert.equal(pulse.length, 2);
  assert.equal(pulse[0].id, 'p-live');
  assert.equal(pulse[0].openTasks, 1);
  assert.equal(pulse[0].progress, 25);
  assert.equal(pulse[1].id, 'p-plan');
});

test('buildClientPipelineStages computes stage breakdown, MRR, and weighted pipeline', () => {
  const clients: AgencyClient[] = [
    {
      id: 'c1',
      ownerId: 'u1',
      name: 'Ada',
      company: 'Acme',
      serviceType: 'Design',
      stage: 'active',
      monthlyValue: 2000,
      nextAction: 'Check-in',
      nextActionDate: '2026-12-28',
    },
    {
      id: 'c2',
      ownerId: 'u1',
      name: 'Ben',
      company: 'North',
      serviceType: 'Web',
      stage: 'proposal',
      monthlyValue: 1000,
      nextAction: 'Follow up',
      nextActionDate: '2026-12-26',
    },
    {
      id: 'c3',
      ownerId: 'u1',
      name: 'Cam',
      company: 'Solo',
      serviceType: 'SEO',
      stage: 'completed',
      monthlyValue: 500,
      nextAction: '',
      nextActionDate: '',
    },
  ];

  const pulse = buildClientPipelineStages(clients);
  assert.equal(pulse.totalPipelineClients, 2);
  assert.equal(pulse.activeRetainers, 1);
  assert.equal(pulse.monthlyRecurringRevenue, 2000);
  assert.equal(pulse.weightedValue, 2550);
  assert.equal(pulse.stages.find((s) => s.stage === 'active')?.count, 1);
  assert.equal(pulse.stages.find((s) => s.stage === 'proposal')?.sharePct, 100);
});

test('buildMonthlyCashflowSeries tracks 6 months of income, expenses, and net accurately', () => {
  const finance: FinanceEntry[] = [
    {
      id: 'f1',
      ownerId: 'u1',
      entryType: 'transaction',
      title: 'Retainer',
      amount: 3200,
      txType: 'income',
      category: 'Client',
      accountName: 'Main',
      date: '2026-12-10',
    },
    {
      id: 'f2',
      ownerId: 'u1',
      entryType: 'transaction',
      title: 'Tools',
      amount: 200,
      txType: 'expense',
      category: 'Software',
      accountName: 'Main',
      date: '2026-12-12',
    },
    {
      id: 'f3',
      ownerId: 'u1',
      entryType: 'account',
      title: 'Checking',
      amount: 9999,
      txType: 'balance',
      category: 'Bank',
      accountName: 'Main',
      date: '2026-12-15',
    },
  ];

  const summary = buildMonthlyCashflowSeries(finance, '2026-12-26', 6);
  assert.equal(summary.points.length, 6);
  assert.equal(summary.hasAnyTransactions, true);
  assert.equal(summary.currentMonthIncome, 3200);
  assert.equal(summary.currentMonthExpense, 200);
  assert.equal(summary.currentMonthNet, 3000);
  assert.equal(summary.points[5].isCurrentMonth, true);
});

test('buildFocusSchedulePulse7d blends focus minutes and event load across 7 days', () => {
  const events: OsCalendarEvent[] = [
    {
      id: 'e1',
      ownerId: 'u1',
      title: 'Client sync',
      notes: '',
      kind: 'event',
      domain: 'agency',
      date: '2026-12-26',
      allDay: false,
      startTime: '10:00',
      endTime: '11:00',
    },
  ];
  const pulse = buildFocusSchedulePulse7d({ '2026-12-26': 75, '2026-12-24': 45 }, events, '2026-12-26');
  assert.equal(pulse.points.length, 7);
  assert.equal(pulse.totalFocusMinutes7d, 120);
  assert.equal(pulse.totalEvents7d, 1);
  assert.equal(pulse.eventsToday, 1);
});

test('evaluateFocusShield triggers overload on heavy timed schedule and stays clear on light day', () => {
  const clear = evaluateFocusShield({
    events: [
      {
        id: 'e1',
        ownerId: 'u1',
        title: 'Standup',
        notes: '',
        kind: 'event',
        domain: 'life',
        date: '2026-12-26',
        allDay: false,
        startTime: '09:00',
        endTime: '09:30',
      },
    ],
    tasks: [],
    todayIso: '2026-12-26',
  });
  assert.equal(clear.active, false);
  assert.equal(clear.level, 'clear');

  const overload = evaluateFocusShield({
    events: [
      {
        id: 'e2',
        ownerId: 'u1',
        title: 'Deep sprint',
        notes: '',
        kind: 'event',
        domain: 'agency',
        date: '2026-12-26',
        allDay: false,
        startTime: '09:00',
        endTime: '15:30',
      },
    ],
    tasks: [],
    todayIso: '2026-12-26',
  });
  assert.equal(overload.active, true);
  assert.equal(overload.level, 'overload');
  assert.equal(overload.scheduledHours, 6.5);
});

test('buildCashflowForecast90d projects 90-day net using active retainers and expense average', () => {
  const clients: AgencyClient[] = [
    {
      id: 'c1',
      ownerId: 'u1',
      name: 'Ada',
      company: 'Acme',
      serviceType: 'Design',
      stage: 'active',
      monthlyValue: 3000,
      nextAction: '',
      nextActionDate: '',
    },
  ];
  const finance: FinanceEntry[] = [
    {
      id: 'f1',
      ownerId: 'u1',
      entryType: 'transaction',
      title: 'Software',
      amount: 1000,
      txType: 'expense',
      category: 'Ops',
      accountName: 'Main',
      date: '2026-12-12',
    },
  ];

  const forecast = buildCashflowForecast90d(finance, clients, '2026-12-26');
  assert.equal(forecast.monthlyRecurringIncome, 3000);
  assert.equal(forecast.monthlyAvgExpense, 1000);
  assert.equal(forecast.projected90dNet, 6000);
});
