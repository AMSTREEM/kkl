import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCsvWorkspaceExport,
  buildMarkdownWorkspaceExport,
} from './workspaceExport';

const SAMPLE_BUNDLE = {
  exportedAtIso: '2026-05-01T08:00:00.000Z',
  profile: {
    displayName: 'Alex Rivera',
    currencyCode: 'USD' as const,
  },
  projects: [
    {
      id: 'p1',
      ownerId: 'u1',
      kind: 'project' as const,
      title: 'Client Portal v2',
      purpose: 'Streamline onboarding',
      domain: 'agency' as const,
      areaId: 'work',
      quarter: 'Q2' as const,
      status: 'in_progress' as const,
      actionSteps: ['Finalize wireframe', 'Ship auth flow'],
      dueDate: '2026-05-15',
    },
  ],
  tasks: [
    {
      id: 't1',
      ownerId: 'u1',
      title: 'Draft "Launch, Notes" copy',
      domain: 'work' as never,
      status: 'done' as const,
      priority: 'high' as const,
      dueDate: '2026-05-01',
      areaId: 'work',
      isExam: false,
    },
  ],
  habits: [
    {
      id: 'h1',
      ownerId: 'u1',
      title: 'Morning mobility',
      category: 'Health',
      polarity: 'good' as const,
      targetDaysPerMonth: 24,
      completedDates: ['2026-05-01'],
      cue: 'After coffee',
    },
  ],
  vault: [
    {
      id: 'v1',
      ownerId: 'u1',
      kind: 'note' as const,
      title: 'Pricing Architecture',
      body: 'Three tiers: Free, Pro, Operator.',
      topic: 'Strategy',
      areaId: 'work',
      favorite: true,
      status: 'active' as const,
      createdDate: '2026-05-01',
    },
  ],
  clients: [
    {
      id: 'c1',
      ownerId: 'u1',
      name: 'Maya Lin',
      company: 'Northstar Studio',
      serviceType: 'Design Retainer',
      stage: 'active' as const,
      monthlyValue: 3200,
      nextAction: 'Send weekly sprint update',
      nextActionDate: '2026-05-03',
    },
  ],
  events: [
    {
      id: 'e1',
      ownerId: 'u1',
      title: 'Deep build block',
      notes: 'Focus session',
      kind: 'event' as const,
      domain: 'life' as const,
      date: '2026-05-01',
      allDay: false,
      startTime: '09:00',
      endTime: '10:30',
    },
  ],
};

test('buildMarkdownWorkspaceExport renders frontmatter and all sections cleanly', () => {
  const md = buildMarkdownWorkspaceExport(SAMPLE_BUNDLE);
  assert.match(md, /^---\ntitle: "FORMA Workspace Export"/);
  assert.match(md, /## Projects & Goals \(1\)/);
  assert.match(md, /- \[x\] Draft "Launch, Notes" copy/);
  assert.match(md, /Northstar Studio/);
  assert.match(md, /Pricing Architecture/);
});

test('buildCsvWorkspaceExport escapes quotes and commas per RFC-4180', () => {
  const csv = buildCsvWorkspaceExport(SAMPLE_BUNDLE);
  const lines = csv.split('\r\n');
  assert.equal(lines[0], 'Collection,ID,Title,StatusOrStage,PriorityOrKind,Date,ScheduleOrMeta,Details');
  const taskLine = lines.find((line) => line.startsWith('task,t1,'));
  assert.ok(taskLine);
  assert.match(taskLine, /"Draft ""Launch, Notes"" copy"/);
});
