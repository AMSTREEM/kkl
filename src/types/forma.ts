/**
 * Core domain types for FORMA — Personal Operating Environment.
 * Aligned strictly with firebase-blueprint.json and firestore.rules.
 */

export type ThemePreference = 'light' | 'dark' | 'system';
export type EditorFontPreference = 'serif' | 'sans';
export type ReadingWidthPreference = 'narrow' | 'standard' | 'wide';
export type FolioStatus = 'draft' | 'active' | 'archived';

/**
 * The five philosophical pillars of FORMA as structured life domains.
 */
export type LifeDomain =
  | 'thinking'
  | 'learning'
  | 'creating'
  | 'organising'
  | 'developing';

export const LIFE_DOMAINS: { id: LifeDomain; label: string; short: string; description: string }[] = [
  { id: 'thinking', label: 'Thinking', short: 'Think', description: 'Notes, ideas, open questions & synthesis' },
  { id: 'learning', label: 'Learning', short: 'Learn', description: 'Courses, study blocks, research & retention' },
  { id: 'creating', label: 'Creating', short: 'Create', description: 'Projects, writing & tangible deliverables' },
  { id: 'organising', label: 'Organising', short: 'Org', description: 'Inbox, tasks, calendar & commitments' },
  { id: 'developing', label: 'Developing', short: 'Grow', description: 'Goals, habits, routines & reviews' },
];

export interface UserPreferences {
  theme: ThemePreference;
  editorFont: EditorFontPreference;
  readingWidth: ReadingWidthPreference;
  defaultShelfId: string;
}

export interface UserProfile extends UserPreferences {
  uid: string;
  displayName: string;
  email?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Shelf {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  code: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Folio {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  excerpt: string;
  status: FolioStatus;
  shelfIds: string[];
  tags: string[];
  outgoingTitles: string[];
  isPinned: boolean;
  isTrashed: boolean;
  wordCount: number;
  domain?: LifeDomain;
  projectId?: string;
  createdAt: string;
  updatedAt: string;
}

export type ProjectKind = 'project' | 'course' | 'initiative';
export type ProjectStatus = 'planning' | 'active' | 'paused' | 'completed';

export interface Project {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  kind: ProjectKind;
  domain: LifeDomain;
  status: ProjectStatus;
  targetDate: string; // '' or YYYY-MM-DD
  goalId: string; // '' or Goal id
  linkedFolioIds: string[];
  createdAt: string;
  updatedAt: string;
}

export type GoalHorizon = 'month' | 'quarter' | 'year';
export type GoalStatus = 'active' | 'achieved' | 'paused';

export interface Goal {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  domain: LifeDomain;
  horizon: GoalHorizon;
  status: GoalStatus;
  currentValue: number;
  targetValue: number;
  unit: string;
  targetDate: string; // '' or YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'todo' | 'doing' | 'done';

export interface TaskItem {
  id: string;
  ownerId: string;
  title: string;
  notes: string;
  domain: LifeDomain;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string; // '' or YYYY-MM-DD
  dueTime: string; // '' or HH:MM
  projectId: string; // '' or Project id
  goalId: string; // '' or Goal id
  createdAt: string;
  updatedAt: string;
}

export type HabitFrequency = 'daily' | 'weekly';

export interface Habit {
  id: string;
  ownerId: string;
  title: string;
  cue: string;
  domain: LifeDomain;
  frequency: HabitFrequency;
  targetPerWeek: number;
  completedDates: string[]; // sorted ISO YYYY-MM-DD, bounded <= 120
  createdAt: string;
  updatedAt: string;
}

export type CalendarEventKind = 'event' | 'study' | 'deadline' | 'review';
export type CalendarViewMode = 'day' | 'week' | 'month' | 'agenda';

export interface CalendarEvent {
  id: string;
  ownerId: string;
  title: string;
  notes: string;
  kind: CalendarEventKind;
  domain: LifeDomain;
  date: string; // YYYY-MM-DD
  allDay?: boolean;
  startTime: string; // '' or HH:MM
  endTime: string; // '' or HH:MM
  projectId: string; // '' or Project id
  createdAt: string;
  updatedAt: string;
}

export type WorkspaceView =
  | 'home'
  | 'areas'
  | 'planner'
  | 'growth'
  | 'library'
  | 'editor'
  | 'graph'
  | 'settings';

export type PlannerTab = 'tasks' | 'calendar' | 'projects';
export type GrowthTab = 'goals' | 'habits' | 'review';
export type CaptureKind = 'folio' | 'task' | 'event' | 'project' | 'goal' | 'habit';

export type LibraryFilter = 'all' | 'pinned' | 'draft' | 'active' | 'archived' | 'trash';
export type SaveState = 'idle' | 'saving' | 'saved' | 'error' | 'offline';
export type EditorMode = 'write' | 'split' | 'read';

export type CollectionName =
  | 'shelves'
  | 'folios'
  | 'projects'
  | 'goals'
  | 'tasks'
  | 'habits'
  | 'events';

export type PaginationMap = Record<CollectionName, { hasMore: boolean; loading: boolean }>;

export interface FailedOperation {
  id: string;
  label: string;
  message: string;
  timestamp: string;
  retrying?: boolean;
}

export interface LinkEdge {
  sourceId: string;
  targetId: string;
  sourceTitle: string;
  targetTitle: string;
  relation?: 'wikilink' | 'project' | 'goal';
}

export interface UnresolvedReference {
  title: string;
  referencedBy: { id: string; title: string }[];
}

export interface GraphNode {
  id: string;
  title: string;
  status: FolioStatus;
  shelfIds: string[];
  wordCount: number;
  degree: number;
  inDegree: number;
  outDegree: number;
  x: number;
  y: number;
  nodeType?: 'folio' | 'project' | 'goal';
  domain?: LifeDomain;
}

export interface SearchHit {
  folio: Folio;
  score: number;
  matchedFields: ('title' | 'tag' | 'shelf' | 'body')[];
  snippet: string;
}

export interface CalendarEntry {
  id: string;
  date: string;
  time: string;
  endTime?: string;
  allDay?: boolean;
  title: string;
  sourceType: 'event' | 'task' | 'project' | 'goal' | 'habit';
  sourceId: string;
  domain: LifeDomain;
  meta: string;
  completed?: boolean;
}

export type ImportMode = 'merge' | 'replace';

export interface ImportIssue {
  collection: string;
  index: number;
  reason: string;
}

export interface ValidatedImportBundle {
  shelves: Shelf[];
  folios: Folio[];
  projects: Project[];
  goals: Goal[];
  tasks: TaskItem[];
  habits: Habit[];
  events: CalendarEvent[];
  hasOptionalOsArrays: boolean;
  preferences?: Partial<UserPreferences>;
}

export interface ImportPreviewReport {
  bundle: ValidatedImportBundle;
  counts: {
    shelves: number;
    folios: number;
    projects: number;
    goals: number;
    tasks: number;
    habits: number;
    events: number;
  };
  duplicates: number;
  repairedRefs: number;
  issues: ImportIssue[];
}

export interface ImportProgress {
  phase: 'preparing' | 'writing' | 'clearing' | 'done' | 'error';
  completed: number;
  total: number;
  failedChunks: number;
  message: string;
}

export interface WorkspaceExportBundle {
  format: 'forma-workspace-v1' | 'forma-os-v2';
  exportedAt: string;
  shelves: Shelf[];
  folios: Folio[];
  projects?: Project[];
  goals?: Goal[];
  tasks?: TaskItem[];
  habits?: Habit[];
  events?: CalendarEvent[];
  preferences: UserPreferences;
}
