import {
  AgencyClient,
  CapabilityId,
  EnvironmentConfig,
  FinanceEntry,
  HabitItem,
  OptionalModuleId,
  OsCalendarEvent,
  ProjectOrGoal,
  StudentCourse,
  TaskItem,
  VaultEntry,
  WorkspaceView,
} from '../types/os';
import { isCapabilityEnabled } from './environment';

export type CaptureKind = 'inbox' | 'task' | 'note' | 'habit' | 'project' | 'event' | 'expense';

export interface CaptureSuggestion {
  kind: CaptureKind;
  label: string;
  reason: string;
}

const KIND_LABELS: Record<CaptureKind, string> = {
  inbox: 'Inbox',
  task: 'Task',
  note: 'Note',
  habit: 'Habit',
  project: 'Project',
  event: 'Calendar Event',
  expense: 'Expense',
};

export function getCaptureKindLabel(kind: CaptureKind): string {
  return KIND_LABELS[kind];
}

export function suggestCaptureKind(
  rawText: string,
  availableKinds: CaptureKind[]
): CaptureSuggestion | null {
  const clean = rawText.trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  const has = (k: CaptureKind) => availableKinds.includes(k);

  // Explicit prefixes
  if (has('task') && /^task:\s*/i.test(clean)) {
    return { kind: 'task', label: KIND_LABELS.task, reason: 'Tagged as task' };
  }
  if (has('note') && /^(note|idea|journal):\s*/i.test(clean)) {
    return { kind: 'note', label: KIND_LABELS.note, reason: 'Tagged as note' };
  }
  if (has('project') && /^project:\s*/i.test(clean)) {
    return { kind: 'project', label: KIND_LABELS.project, reason: 'Tagged as project' };
  }
  if (has('habit') && /^(habit|routine):\s*/i.test(clean)) {
    return { kind: 'habit', label: KIND_LABELS.habit, reason: 'Tagged as habit' };
  }
  if (has('event') && /^(event|meeting|call):\s*/i.test(clean)) {
    return { kind: 'event', label: KIND_LABELS.event, reason: 'Tagged as event' };
  }

  // Expense pattern
  if (
    has('expense') &&
    (/(^|\s)[$£€¥₦]\s*\d+/i.test(clean) || /\b(spent|paid|bought|cost)\s+\d+/i.test(lower))
  ) {
    return { kind: 'expense', label: KIND_LABELS.expense, reason: 'Looks like a spending entry' };
  }

  // Habit pattern
  if (
    has('habit') &&
    /\b(every\s+day|everyday|daily|each\s+morning|each\s+evening|every\s+morning|every\s+night)\b/i.test(lower)
  ) {
    return { kind: 'habit', label: KIND_LABELS.habit, reason: 'Looks like a recurring habit' };
  }

  // Event / scheduled time pattern
  if (
    has('event') &&
    (/\b\d{1,2}(:\d{2})?\s*(am|pm)\b/i.test(lower) ||
      /\b(meeting|appointment|seminar|lecture|call with|session at|dentist|flight)\b/i.test(lower))
  ) {
    return { kind: 'event', label: KIND_LABELS.event, reason: 'Looks like a scheduled time' };
  }

  // Long-form or linked note
  if (has('note') && (clean.includes('\n') || clean.includes('[[') || clean.length > 120)) {
    return { kind: 'note', label: KIND_LABELS.note, reason: 'Longer thought fits Notes' };
  }

  // Multi-step project indicator
  if (
    has('project') &&
    /\b(launch|redesign|syllabus|roadmap|campaign|milestone|plan out)\b/i.test(lower)
  ) {
    return { kind: 'project', label: KIND_LABELS.project, reason: 'Multi-step outcome fits Projects' };
  }

  // Imperative action task indicator
  if (
    has('task') &&
    /^(buy|email|send|submit|finish|complete|fix|review|prepare|write|book|pay|clean|update|reply|ask|check|order|read)\b/i.test(
      lower
    )
  ) {
    return { kind: 'task', label: KIND_LABELS.task, reason: 'Looks like an action item' };
  }

  if (has('inbox')) {
    return { kind: 'inbox', label: KIND_LABELS.inbox, reason: 'Save to Inbox and sort later' };
  }
  return { kind: availableKinds[0] ?? 'task', label: KIND_LABELS[availableKinds[0] ?? 'task'], reason: 'Ready to save' };
}

export interface SearchViewItem {
  id: WorkspaceView;
  label: string;
  destination: string;
  keywords?: string;
  moduleId?: OptionalModuleId;
  capability?: CapabilityId;
}

export interface WorkspaceSearchResult {
  id: string;
  recordId?: string;
  title: string;
  subtitle: string;
  group: 'Actions' | 'Views' | 'Organise' | 'Knowledge' | 'Create' | 'Growth';
  view?: WorkspaceView;
  kind: 'view' | 'task' | 'project' | 'note' | 'inbox' | 'contact' | 'health' | 'event' | 'course' | 'client' | 'finance' | 'habit';
  score: number;
}

function matchScore(query: string, primary: string, ...secondary: (string | undefined)[]): number {
  const p = primary.toLowerCase();
  if (p === query) return 100;
  if (p.startsWith(query)) return 85;
  if (p.includes(query)) return 70;
  for (const s of secondary) {
    if (!s) continue;
    if (s.toLowerCase().includes(query)) return 45;
  }
  return 0;
}

export function searchWorkspaceRecords(params: {
  query: string;
  views: SearchViewItem[];
  enabledModules?: OptionalModuleId[];
  environmentConfig?: EnvironmentConfig;
  simpleMode?: boolean;
  tasks: TaskItem[];
  projects: ProjectOrGoal[];
  habits?: HabitItem[];
  courses: StudentCourse[];
  clients: AgencyClient[];
  finance?: FinanceEntry[];
  vault: VaultEntry[];
  events: OsCalendarEvent[];
  limit?: number;
}): WorkspaceSearchResult[] {
  const {
    query,
    views,
    enabledModules,
    environmentConfig,
    simpleMode = false,
    tasks,
    projects,
    habits = [],
    courses,
    clients,
    finance = [],
    vault,
    events,
    limit = 18,
  } = params;

  const q = query.trim().toLowerCase();

  const canUseCap = (cap?: CapabilityId, mod?: OptionalModuleId) => {
    if (environmentConfig && cap) return isCapabilityEnabled(environmentConfig, cap);
    if (mod && enabledModules) return enabledModules.includes(mod);
    return true;
  };

  const out: WorkspaceSearchResult[] = [];

  for (const v of views) {
    if (!canUseCap(v.capability, v.moduleId)) continue;
    if (simpleMode && !q && (v.id === 'inbox' || v.id === 'health' || v.id === 'contacts')) continue;
    if (!q) {
      out.push({
        id: `view-${v.id}`,
        title: v.label,
        subtitle: v.destination,
        group: 'Views',
        view: v.id,
        kind: 'view',
        score: 50,
      });
    } else {
      const score = matchScore(q, v.label, v.destination, v.keywords);
      if (score > 0) {
        out.push({
          id: `view-${v.id}`,
          title: v.label,
          subtitle: `Go to ${v.destination}`,
          group: 'Views',
          view: v.id,
          kind: 'view',
          score: score + 5,
        });
      }
    }
  }

  if (!q) {
    return out.slice(0, limit);
  }

  for (const t of tasks) {
    const score = matchScore(q, t.title, t.notes, t.domain, t.dueDate);
    if (score > 0) {
      out.push({
        id: `t-${t.id}`,
        recordId: t.id,
        title: t.title,
        subtitle: `Task · ${t.status === 'done' ? 'Done' : t.priority}${t.dueDate ? ` · ${t.dueDate}` : ''}`,
        group: 'Organise',
        view: 'tasks',
        kind: 'task',
        score,
      });
    }
  }

  for (const p of projects) {
    const score = matchScore(q, p.title, p.purpose, p.successCriteria, p.quarter);
    if (score > 0) {
      out.push({
        id: `p-${p.id}`,
        recordId: p.id,
        title: p.title,
        subtitle: `${p.kind === 'goal' ? 'Goal' : 'Project'} · ${p.quarter}`,
        group: 'Organise',
        view: 'projects',
        kind: 'project',
        score,
      });
    }
  }

  for (const v of vault) {
    if (v.kind === 'contact' && !canUseCap('contacts')) continue;
    if (v.kind === 'health' && !canUseCap('health')) continue;
    const score = matchScore(
      q,
      v.title,
      v.body,
      v.topic,
      v.contactOrganization,
      v.contactRole,
      (v.contactTags ?? []).join(' ')
    );
    if (score > 0) {
      const isDraft =
        v.kind !== 'contact' &&
        v.kind !== 'health' &&
        v.kind !== 'inbox' &&
        v.topic.toLowerCase().includes('draft');
      const targetView: WorkspaceView =
        v.kind === 'contact'
          ? 'contacts'
          : v.kind === 'health'
          ? 'health'
          : v.kind === 'inbox' || v.status === 'to_review'
          ? 'inbox'
          : isDraft
          ? 'create'
          : 'vault';
      const group: WorkspaceSearchResult['group'] =
        targetView === 'health'
          ? 'Growth'
          : targetView === 'create'
          ? 'Create'
          : 'Knowledge';
      out.push({
        id: `v-${v.id}`,
        recordId: v.id,
        title: v.title,
        subtitle:
          v.kind === 'contact'
            ? `Person${v.contactOrganization ? ` · ${v.contactOrganization}` : ''}`
            : v.kind === 'health'
            ? `Health · ${v.topic || v.createdDate}`
            : targetView === 'inbox'
            ? `Inbox · ${v.createdDate}`
            : targetView === 'create'
            ? `Draft · ${v.topic || 'Studio'}`
            : `Note · ${v.topic || 'Vault'}`,
        group,
        view: targetView,
        kind:
          v.kind === 'contact'
            ? 'contact'
            : v.kind === 'health'
            ? 'health'
            : targetView === 'inbox'
            ? 'inbox'
            : 'note',
        score,
      });
    }
  }

  for (const e of events) {
    const score = matchScore(q, e.title, e.notes, e.date, e.kind);
    if (score > 0) {
      out.push({
        id: `e-${e.id}`,
        recordId: e.id,
        title: e.title,
        subtitle: `Calendar · ${e.date}${e.startTime ? ` ${e.startTime}` : ''}`,
        group: 'Organise',
        view: 'calendar',
        kind: 'event',
        score,
      });
    }
  }

  if (canUseCap('habits')) {
    for (const h of habits) {
      const score = matchScore(q, h.title, h.category, h.cue);
      if (score > 0) {
        out.push({
          id: `h-${h.id}`,
          recordId: h.id,
          title: h.title,
          subtitle: `Habit · ${h.category}`,
          group: 'Growth',
          view: 'habits',
          kind: 'habit',
          score,
        });
      }
    }
  }

  if (canUseCap('academics', 'academics')) {
    for (const c of courses) {
      const score = matchScore(q, `${c.code} ${c.name}`, c.instructor, c.semester);
      if (score > 0) {
        out.push({
          id: `c-${c.id}`,
          recordId: c.id,
          title: `${c.code} — ${c.name}`,
          subtitle: `Course · ${c.semester}`,
          group: 'Knowledge',
          view: 'student',
          kind: 'course',
          score,
        });
      }
    }
  }

  if (canUseCap('agency', 'agency')) {
    for (const cl of clients) {
      const score = matchScore(q, cl.company, cl.name, cl.serviceType, cl.nextAction);
      if (score > 0) {
        out.push({
          id: `cl-${cl.id}`,
          recordId: cl.id,
          title: cl.company,
          subtitle: `Client · ${cl.name} (${cl.stage})`,
          group: 'Organise',
          view: 'agency',
          kind: 'client',
          score,
        });
      }
    }
  }

  if (canUseCap('finance', 'finance')) {
    for (const f of finance) {
      const score = matchScore(q, f.title, f.category, f.accountName);
      if (score > 0) {
        out.push({
          id: `f-${f.id}`,
          recordId: f.id,
          title: f.title,
          subtitle: `Finance · ${f.category}`,
          group: 'Organise',
          view: 'finance',
          kind: 'finance',
          score,
        });
      }
    }
  }

  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}
