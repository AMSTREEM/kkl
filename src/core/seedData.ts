import {
  CalendarEvent,
  Folio,
  Goal,
  Habit,
  Project,
  Shelf,
  TaskItem,
} from '../types/forma';
import { computeExcerpt, countWords, extractWikilinks } from './knowledge';
import { addDaysIso, toIsoDate } from './osEngine';

const NOW = new Date();
const TODAY = toIsoDate(NOW);
const daysAgoIso = (days: number) =>
  new Date(NOW.getTime() - days * 86400000).toISOString();

export const EXAMPLE_SHELVES: Shelf[] = [
  {
    id: 'shelf_spatial',
    ownerId: 'preview',
    name: 'Spatial Notes',
    description: 'Observations on light, proportion, and how physical spaces organize thought.',
    code: 'SPAT',
    sortOrder: 0,
    createdAt: daysAgoIso(18),
    updatedAt: daysAgoIso(2),
  },
  {
    id: 'shelf_reading',
    ownerId: 'preview',
    name: 'Reading Ledger',
    description: 'Marginalia, distilled chapters, and cross-referenced citations.',
    code: 'READ',
    sortOrder: 1,
    createdAt: daysAgoIso(24),
    updatedAt: daysAgoIso(1),
  },
  {
    id: 'shelf_principles',
    ownerId: 'preview',
    name: 'Field Principles',
    description: 'Durable working rules across writing, design, learning, and personal systems.',
    code: 'PRIN',
    sortOrder: 2,
    createdAt: daysAgoIso(30),
    updatedAt: daysAgoIso(0),
  },
];

function makeFolio(
  id: string,
  title: string,
  body: string,
  shelfIds: string[],
  tags: string[],
  status: Folio['status'],
  isPinned: boolean,
  updatedDaysAgo: number,
  domain: Folio['domain'] = 'thinking',
  projectId = ''
): Folio {
  return {
    id,
    ownerId: 'preview',
    title,
    body,
    excerpt: computeExcerpt(body, 220),
    status,
    shelfIds,
    tags,
    outgoingTitles: extractWikilinks(body),
    isPinned,
    isTrashed: false,
    wordCount: countWords(body),
    domain,
    projectId,
    createdAt: daysAgoIso(updatedDaysAgo + 7),
    updatedAt: daysAgoIso(updatedDaysAgo),
  };
}

export const EXAMPLE_FOLIOS: Folio[] = [
  makeFolio(
    'folio_structures',
    'Structures Over Folders',
    `# Structures Over Folders

When a note can only live inside one folder, you eventually stop asking *what is this about* and start asking *where did I hide it*.

A Folio belongs simultaneously to its intellectual contexts. This essay sits in Field Principles and also connects directly to [[Daylight as Structure]] and [[Archival Typography]].

## Three operating rules

- **Name ideas cleanly** so links read like ordinary prose.
- **Assign Shelves loosely** without duplicating text.
- **Review connections** before opening a new project.

For the practical desk workflow, see [[Drafting Table]] and [[Progressive Summarization]]. Unfinished thoughts like [[Index Card Discipline]] appear automatically under unresolved references.`,
    ['shelf_principles', 'shelf_reading'],
    ['architecture', 'habits'],
    'active',
    true,
    0,
    'thinking',
    'proj_os_essay'
  ),
  makeFolio(
    'folio_daylight',
    'Daylight as Structure',
    `# Daylight as Structure

Before drawing a partition wall, classical builders tracked how sun angles crossed a floor plate across the seasons. Good workspaces follow the same discipline.

Calm contrast prevents fatigue during multi-hour reading sessions. Compare this directly with [[Archival Typography]] and the layout notes in [[Drafting Table]].

> A bright surface should feel like matte stone, never like a spotlight.

Related reading: [[Structures Over Folders]] and [[Reading Cadence]].`,
    ['shelf_spatial', 'shelf_principles'],
    ['design-system', 'focus'],
    'active',
    true,
    1,
    'creating',
    'proj_os_essay'
  ),
  makeFolio(
    'folio_typography',
    'Archival Typography',
    `# Archival Typography

Long-form comprehension depends on three quiet numbers: line length between 62 and 72 characters, leading near \`1.7\`, and generous vertical breathing room around headings.

Paired with [[Daylight as Structure]], typography carries the structural hierarchy so interfaces never need loud colors or heavy borders.

- [x] Standardize body measure at 68ch
- [x] Define tabular numerals for dates and word counts
- [ ] Audit print stylesheet for Folio exports

See [[Structures Over Folders]] and [[Progressive Summarization]].`,
    ['shelf_reading', 'shelf_principles'],
    ['typography', 'reading'],
    'active',
    false,
    2,
    'learning',
    'proj_course_systems'
  ),
  makeFolio(
    'folio_progressive',
    'Progressive Summarization',
    `# Progressive Summarization

Read once to understand, mark once to locate, and synthesize once to use. Never archive raw highlights without writing two sentences in your own voice.

Connected workflows live in [[Reading Cadence]] and [[Structures Over Folders]]. For active drafts, transfer the thesis straight onto the [[Drafting Table]].`,
    ['shelf_reading'],
    ['reading', 'synthesis'],
    'archived',
    false,
    6,
    'learning',
    'proj_course_systems'
  ),
  makeFolio(
    'folio_drafting',
    'Drafting Table',
    `# Drafting Table

Every active project benefits from one working Folio that gathers rough outlines, open questions, and references before final editing.

Current questions:

- [ ] Finish revising section two of [[Structures Over Folders]]
- [x] Collect daylight references inside [[Daylight as Structure]]
- [ ] Verify link graph clustering with [[Archival Typography]]

Next milestone: [[Quarterly Review Method]].`,
    ['shelf_spatial', 'shelf_principles'],
    ['workflow', 'draft'],
    'draft',
    false,
    0,
    'creating',
    'proj_os_essay'
  ),
  makeFolio(
    'folio_cadence',
    'Reading Cadence',
    `# Reading Cadence

Consistent small blocks outperform occasional marathon weekends. Forty quiet minutes every morning produces sharper synthesis than four distracted hours on Sunday.

Pairs well with [[Progressive Summarization]] and the workspace discipline outlined in [[Structures Over Folders]].`,
    ['shelf_principles'],
    ['reading', 'routine'],
    'active',
    false,
    3,
    'developing',
    ''
  ),
];

export const EXAMPLE_GOALS: Goal[] = [
  {
    id: 'goal_systems_mastery',
    ownerId: 'preview',
    title: 'Publish Monograph on Personal Architecture',
    description: 'Turn scattered research notes into one coherent, cross-referenced long-form essay series.',
    domain: 'creating',
    horizon: 'quarter',
    status: 'active',
    currentValue: 62,
    targetValue: 100,
    unit: '%',
    targetDate: addDaysIso(TODAY, 34),
    createdAt: daysAgoIso(22),
    updatedAt: daysAgoIso(1),
  },
  {
    id: 'goal_deep_learning',
    ownerId: 'preview',
    title: 'Complete Information Architecture Seminar',
    description: 'Work through all core readings, lecture syntheses, and the capstone critique.',
    domain: 'learning',
    horizon: 'quarter',
    status: 'active',
    currentValue: 5,
    targetValue: 8,
    unit: ' modules',
    targetDate: addDaysIso(TODAY, 21),
    createdAt: daysAgoIso(18),
    updatedAt: daysAgoIso(0),
  },
  {
    id: 'goal_reading_discipline',
    ownerId: 'preview',
    title: 'Maintain Daily Morning Reading',
    description: 'Build an unbroken forty-minute daily reading and synthesis block before checking messages.',
    domain: 'developing',
    horizon: 'month',
    status: 'active',
    currentValue: 18,
    targetValue: 25,
    unit: ' sessions',
    targetDate: addDaysIso(TODAY, 12),
    createdAt: daysAgoIso(20),
    updatedAt: daysAgoIso(0),
  },
];

export const EXAMPLE_PROJECTS: Project[] = [
  {
    id: 'proj_os_essay',
    ownerId: 'preview',
    title: 'Personal Systems Monograph',
    description: 'Flagship essay series connecting physical studio spatial principles with digital knowledge organization.',
    kind: 'project',
    domain: 'creating',
    status: 'active',
    targetDate: addDaysIso(TODAY, 14),
    goalId: 'goal_systems_mastery',
    linkedFolioIds: ['folio_structures', 'folio_daylight', 'folio_drafting'],
    createdAt: daysAgoIso(16),
    updatedAt: daysAgoIso(0),
  },
  {
    id: 'proj_course_systems',
    ownerId: 'preview',
    title: 'Information Architecture Course',
    description: 'Academic study track covering taxonomy, graph retrieval, typography, and progressive summarization.',
    kind: 'course',
    domain: 'learning',
    status: 'active',
    targetDate: addDaysIso(TODAY, 10),
    goalId: 'goal_deep_learning',
    linkedFolioIds: ['folio_typography', 'folio_progressive'],
    createdAt: daysAgoIso(20),
    updatedAt: daysAgoIso(1),
  },
  {
    id: 'proj_annual_admin',
    ownerId: 'preview',
    title: 'Personal Operations Reset',
    description: 'Quarterly cleanup of recurring commitments, digital archives, and reference documents.',
    kind: 'initiative',
    domain: 'organising',
    status: 'planning',
    targetDate: addDaysIso(TODAY, 24),
    goalId: '',
    linkedFolioIds: [],
    createdAt: daysAgoIso(9),
    updatedAt: daysAgoIso(2),
  },
];

export const EXAMPLE_TASKS: TaskItem[] = [
  {
    id: 'task_outline_essay',
    ownerId: 'preview',
    title: 'Revise section two of Structures Over Folders',
    notes: 'Tighten transitions into multi-shelf philosophy.',
    domain: 'creating',
    priority: 'high',
    status: 'doing',
    dueDate: TODAY,
    dueTime: '14:00',
    projectId: 'proj_os_essay',
    goalId: 'goal_systems_mastery',
    createdAt: daysAgoIso(3),
    updatedAt: daysAgoIso(0),
  },
  {
    id: 'task_seminar_notes',
    ownerId: 'preview',
    title: 'Submit Module 6 typography critique',
    notes: 'Reference Archival Typography reading notes.',
    domain: 'learning',
    priority: 'high',
    status: 'todo',
    dueDate: addDaysIso(TODAY, 1),
    dueTime: '17:00',
    projectId: 'proj_course_systems',
    goalId: 'goal_deep_learning',
    createdAt: daysAgoIso(4),
    updatedAt: daysAgoIso(1),
  },
  {
    id: 'task_print_css',
    ownerId: 'preview',
    title: 'Finalize Folio Markdown export checklist',
    notes: 'Verify YAML frontmatter and wikilink readability.',
    domain: 'creating',
    priority: 'medium',
    status: 'done',
    dueDate: addDaysIso(TODAY, -1),
    dueTime: '',
    projectId: 'proj_os_essay',
    goalId: 'goal_systems_mastery',
    createdAt: daysAgoIso(6),
    updatedAt: daysAgoIso(1),
  },
  {
    id: 'task_archive_sweep',
    ownerId: 'preview',
    title: 'Consolidate loose receipts and personal records',
    notes: 'Archive PDFs into quarterly personal operations shelf.',
    domain: 'organising',
    priority: 'low',
    status: 'todo',
    dueDate: addDaysIso(TODAY, 3),
    dueTime: '',
    projectId: 'proj_annual_admin',
    goalId: '',
    createdAt: daysAgoIso(5),
    updatedAt: daysAgoIso(2),
  },
  {
    id: 'task_reading_synthesis',
    ownerId: 'preview',
    title: 'Synthesize chapter 4 reading marginalia',
    notes: 'Distill into two clear paragraphs in Reading Ledger.',
    domain: 'learning',
    priority: 'medium',
    status: 'done',
    dueDate: addDaysIso(TODAY, -2),
    dueTime: '',
    projectId: 'proj_course_systems',
    goalId: 'goal_deep_learning',
    createdAt: daysAgoIso(7),
    updatedAt: daysAgoIso(2),
  },
  {
    id: 'task_weekly_review',
    ownerId: 'preview',
    title: 'Run Sunday weekly review & plan next sprint',
    notes: 'Generate review snapshot inside Growth tab.',
    domain: 'developing',
    priority: 'medium',
    status: 'todo',
    dueDate: TODAY,
    dueTime: '19:00',
    projectId: '',
    goalId: 'goal_reading_discipline',
    createdAt: daysAgoIso(2),
    updatedAt: daysAgoIso(0),
  },
];

function recentDates(offsets: number[]): string[] {
  return offsets.map((n) => addDaysIso(TODAY, -n)).sort();
}

export const EXAMPLE_HABITS: Habit[] = [
  {
    id: 'habit_morning_read',
    ownerId: 'preview',
    title: '40m Morning Reading',
    cue: 'Before opening email or messages',
    domain: 'learning',
    frequency: 'daily',
    targetPerWeek: 7,
    completedDates: recentDates([0, 1, 2, 3, 4, 6, 7, 8, 9, 11, 13, 14, 15, 16, 18, 20, 21]),
    createdAt: daysAgoIso(30),
    updatedAt: daysAgoIso(0),
  },
  {
    id: 'habit_daily_write',
    ownerId: 'preview',
    title: 'Write 250 Words in a Folio',
    cue: 'After lunch desk reset',
    domain: 'creating',
    frequency: 'daily',
    targetPerWeek: 6,
    completedDates: recentDates([0, 1, 2, 4, 5, 7, 8, 10, 12, 14, 16, 17, 19]),
    createdAt: daysAgoIso(26),
    updatedAt: daysAgoIso(0),
  },
  {
    id: 'habit_evening_plan',
    ownerId: 'preview',
    title: 'Evening 3-Task Triage',
    cue: '6:30 PM shutdown ritual',
    domain: 'organising',
    frequency: 'daily',
    targetPerWeek: 5,
    completedDates: recentDates([1, 2, 3, 6, 8, 9, 12, 15]),
    createdAt: daysAgoIso(24),
    updatedAt: daysAgoIso(1),
  },
  {
    id: 'habit_weekly_review',
    ownerId: 'preview',
    title: 'Reflect & Prune Connections',
    cue: 'Sunday afternoon calm block',
    domain: 'developing',
    frequency: 'weekly',
    targetPerWeek: 1,
    completedDates: recentDates([3, 10, 17, 24]),
    createdAt: daysAgoIso(28),
    updatedAt: daysAgoIso(3),
  },
];

export const EXAMPLE_EVENTS: CalendarEvent[] = [
  {
    id: 'evt_studio_block',
    ownerId: 'preview',
    title: 'Deep Writing Block — Monograph',
    notes: 'Phone away. Focus exclusively on section two.',
    kind: 'study',
    domain: 'creating',
    date: TODAY,
    startTime: '09:30',
    endTime: '11:30',
    projectId: 'proj_os_essay',
    createdAt: daysAgoIso(5),
    updatedAt: daysAgoIso(1),
  },
  {
    id: 'evt_seminar_review',
    ownerId: 'preview',
    title: 'IA Seminar Critique Session',
    notes: 'Present typography structure findings.',
    kind: 'event',
    domain: 'learning',
    date: addDaysIso(TODAY, 2),
    startTime: '15:00',
    endTime: '16:15',
    projectId: 'proj_course_systems',
    createdAt: daysAgoIso(4),
    updatedAt: daysAgoIso(1),
  },
  {
    id: 'evt_weekly_sync',
    ownerId: 'preview',
    title: 'Personal Weekly Review',
    notes: 'Evaluate habit streaks, active goals, and calendar.',
    kind: 'review',
    domain: 'developing',
    date: addDaysIso(TODAY, 4),
    startTime: '18:00',
    endTime: '18:45',
    projectId: '',
    createdAt: daysAgoIso(7),
    updatedAt: daysAgoIso(0),
  },
  {
    id: 'evt_course_milestone',
    ownerId: 'preview',
    title: 'Module 6 Submission Deadline',
    notes: 'Export study synthesis Folio to PDF/Markdown.',
    kind: 'deadline',
    domain: 'learning',
    date: addDaysIso(TODAY, 6),
    startTime: '23:00',
    endTime: '',
    projectId: 'proj_course_systems',
    createdAt: daysAgoIso(10),
    updatedAt: daysAgoIso(2),
  },
];
