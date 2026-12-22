import test from 'node:test';
import assert from 'node:assert/strict';
import { searchWorkspaceRecords, suggestCaptureKind, SearchViewItem } from './smartCapture';
import { TaskItem, VaultEntry, ProjectOrGoal, OsCalendarEvent, StudentCourse, AgencyClient } from '../types/os';

test('suggestCaptureKind infers expense, habit, event, project, task, and inbox accurately', () => {
  const all = ['inbox', 'task', 'note', 'habit', 'project', 'event', 'expense'] as const;
  const list = [...all];

  assert.equal(suggestCaptureKind('$18 lunch with team', list)?.kind, 'expense');
  assert.equal(suggestCaptureKind('Read 15 pages daily every morning', list)?.kind, 'habit');
  assert.equal(suggestCaptureKind('Dentist appointment at 2:30pm', list)?.kind, 'event');
  assert.equal(suggestCaptureKind('Email advisor about thesis draft', list)?.kind, 'task');
  assert.equal(suggestCaptureKind('Launch portfolio website redesign', list)?.kind, 'project');
  assert.equal(suggestCaptureKind('Random thought about how systems feel lighter', list)?.kind, 'inbox');
  assert.equal(
    suggestCaptureKind('First line\nSecond line with [[Wikilink]] context', list)?.kind,
    'note'
  );

  // Respects disabled capabilities
  assert.equal(
    suggestCaptureKind('$18 lunch', ['inbox', 'task', 'note'])?.kind,
    'inbox'
  );
});

test('searchWorkspaceRecords matches across titles, bodies, tags, and resolves exact target views and record IDs', () => {
  const views: SearchViewItem[] = [
    { id: 'command', label: 'Overview', destination: 'Overview' },
    { id: 'tasks', label: 'Tasks', destination: 'Organise' },
    { id: 'vault', label: 'Knowledge Vault', destination: 'Knowledge' },
    { id: 'contacts', label: 'People', destination: 'Knowledge', capability: 'contacts' },
  ];

  const tasks: TaskItem[] = [
    {
      id: 't1',
      ownerId: 'u1',
      title: 'Prepare presentation',
      notes: 'Include quarterly metrics for studio',
      domain: 'life',
      status: 'todo',
      priority: 'high',
      dueDate: '2027-02-01',
      areaId: 'personal_dev',
      isExam: false,
    },
  ];
  const vault: VaultEntry[] = [
    {
      id: 'v1',
      ownerId: 'u1',
      kind: 'note',
      title: 'Design Principles',
      body: 'Calm navigation reduces cognitive load cleanly.',
      topic: 'Systems',
      areaId: 'knowledge',
      favorite: true,
      status: 'active',
      createdDate: '2027-01-10',
    },
    {
      id: 'c1',
      ownerId: 'u1',
      kind: 'contact',
      title: 'Elena Vance',
      body: 'Product advisor',
      topic: 'Contact',
      areaId: 'relationships',
      favorite: false,
      status: 'active',
      createdDate: '2027-01-10',
      contactOrganization: 'Northstar Studio',
      contactTags: ['mentor', 'design'],
    },
  ];
  const projects: ProjectOrGoal[] = [];
  const courses: StudentCourse[] = [];
  const clients: AgencyClient[] = [];
  const events: OsCalendarEvent[] = [];

  // Search matching inside note body
  const noteHit = searchWorkspaceRecords({
    query: 'cognitive load',
    views,
    tasks,
    projects,
    courses,
    clients,
    vault,
    events,
  });
  assert.equal(noteHit.length, 1);
  assert.equal(noteHit[0].recordId, 'v1');
  assert.equal(noteHit[0].view, 'vault');

  // Search matching task notes
  const taskHit = searchWorkspaceRecords({
    query: 'quarterly metrics',
    views,
    tasks,
    projects,
    courses,
    clients,
    vault,
    events,
  });
  assert.equal(taskHit.length, 1);
  assert.equal(taskHit[0].recordId, 't1');
  assert.equal(taskHit[0].view, 'tasks');

  // Search matching contact organization when contacts enabled
  const contactHit = searchWorkspaceRecords({
    query: 'Northstar',
    views,
    environmentConfig: {
      version: 1,
      enabledCapabilities: ['contacts'],
      overviewSections: ['today'],
      defaultDestination: 'overview',
      pace: 'simple',
      architectCompleted: true,
      updatedAt: '2027-01-01',
    },
    tasks,
    projects,
    courses,
    clients,
    vault,
    events,
  });
  assert.equal(contactHit.length, 1);
  assert.equal(contactHit[0].recordId, 'c1');
  assert.equal(contactHit[0].view, 'contacts');
});
