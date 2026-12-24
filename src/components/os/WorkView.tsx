import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Columns3,
  FolderKanban,
  ListTodo,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  AgencyClient,
  CalendarEventKind,
  CollectionPageState,
  DomainType,
  HabitItem,
  OsCalendarEvent,
  ProjectKind,
  ProjectOrGoal,
  ProjectQuarter,
  ProjectStatus,
  StudentCourse,
  TaskItem,
  TaskPriority,
  TaskStatus,
} from '../../types/os';
import {
  addDaysIso,
  calculateProjectProgress,
  daysUntilIso,
  getProjectActionStepIds,
  LIFE_AREAS,
  toLocalIsoDate,
} from '../../core/osEngine';
import {
  applyRhythmAnchorToCue,
  FORMA_ANCHORS_UPDATED_EVENT,
  formatRhythmAnchorLabel,
  readTaskAnchorMap,
  resolveTaskRhythmAnchor,
  RHYTHM_ANCHOR_OPTIONS,
  RhythmAnchor,
  writeTaskAnchor,
} from '../../core/todayMomentum';
import { validateEventTimeRange } from '../../core/osValidation';
import {
  AnimatedCheck,
  SlidingPillTabs,
  SpotlightCard,
  SpringProgressBar,
} from '../MotionPrimitives';
import { ConfirmActionDialog, EmptyState, LoadMoreBar, MiniRing, SectionHeading } from './OsPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { TactileSelect } from '../ui/tactile-select';
import { Textarea } from '../ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { cn } from '../../lib/utils';

type WorkTab = 'projects' | 'tasks' | 'calendar';
type CalendarMode = 'month' | 'week' | 'day' | 'agenda';
type TaskLayoutMode = 'list' | 'board';
type TaskQuickFilter = 'all' | 'today' | 'overdue' | 'exams';

interface WorkViewProps {
  ownerId?: string;
  activeTab: WorkTab;
  onChangeTab: (tab: WorkTab) => void;
  hideTabs?: boolean;
  focusedRecordId?: string | null;
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  events: OsCalendarEvent[];
  habits: HabitItem[];
  courses: StudentCourse[];
  clients: AgencyClient[];
  projectsPage: CollectionPageState;
  tasksPage: CollectionPageState;
  eventsPage: CollectionPageState;
  onLoadMoreProjects: () => void;
  onLoadMoreTasks: () => void;
  onLoadMoreEvents: () => void;
  onCreateProject: (input: Omit<ProjectOrGoal, 'id' | 'ownerId'>) => Promise<boolean>;
  onUpdateProject: (next: ProjectOrGoal) => Promise<boolean>;
  onDeleteProject: (id: string) => Promise<boolean>;
  onCreateTask: (input: Omit<TaskItem, 'id' | 'ownerId'>) => Promise<boolean>;
  onUpdateTask: (next: TaskItem) => Promise<boolean>;
  onSetTaskStatus: (id: string, status: TaskStatus) => Promise<boolean>;
  onDeleteTask: (id: string) => Promise<boolean>;
  onCreateEvent: (input: Omit<OsCalendarEvent, 'id' | 'ownerId'>) => Promise<boolean>;
  onUpdateEvent: (next: OsCalendarEvent) => Promise<boolean>;
  onDeleteEvent: (id: string) => Promise<boolean>;
}


const DRAWER_TRANSITION = { duration: 0.16, ease: [0.16, 1, 0.3, 1] as const };

const KANBAN_COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: 'todo', label: 'To Do' },
  { id: 'doing', label: 'In Progress' },
  { id: 'done', label: 'Done' },
];

function buildMonthGrid(anchorIso: string): { iso: string; inMonth: boolean }[] {
  const [y, m] = anchorIso.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const startOffset = first.getDay();
  const startDate = new Date(y, m - 1, 1 - startOffset);
  return Array.from({ length: 42 }, (_, idx) => {
    const dt = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + idx);
    return {
      iso: toLocalIsoDate(dt),
      inMonth: dt.getMonth() === m - 1,
    };
  });
}

function getWeekDays(anchorIso: string): string[] {
  const dt = new Date(anchorIso + 'T12:00:00');
  const start = addDaysIso(anchorIso, -dt.getDay());
  return Array.from({ length: 7 }, (_, i) => addDaysIso(start, i));
}

export function WorkView({
  ownerId = 'preview',
  activeTab,
  onChangeTab,
  hideTabs = false,
  focusedRecordId,
  projects,
  tasks,
  events,
  habits,
  courses,
  clients,
  projectsPage,
  tasksPage,
  eventsPage,
  onLoadMoreProjects,
  onLoadMoreTasks,
  onLoadMoreEvents,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onCreateTask,
  onUpdateTask,
  onSetTaskStatus,
  onDeleteTask,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
}: WorkViewProps) {
  const safeOwnerId = ownerId || 'preview';
  const todayIso = toLocalIsoDate();
  const quickTaskInputRef = useRef<HTMLInputElement>(null);

  const [taskAnchorBundle, setTaskAnchorBundle] = useState<{
    owner: string;
    map: Record<string, RhythmAnchor>;
  }>(() => ({
    owner: safeOwnerId,
    map: readTaskAnchorMap(safeOwnerId),
  }));

  useEffect(() => {
    const syncAnchors = () => {
      setTaskAnchorBundle({ owner: safeOwnerId, map: readTaskAnchorMap(safeOwnerId) });
    };
    window.addEventListener(FORMA_ANCHORS_UPDATED_EVENT, syncAnchors);
    window.addEventListener('storage', syncAnchors);
    return () => {
      window.removeEventListener(FORMA_ANCHORS_UPDATED_EVENT, syncAnchors);
      window.removeEventListener('storage', syncAnchors);
    };
  }, [safeOwnerId]);

  const taskAnchors = useMemo(
    () => (taskAnchorBundle.owner === safeOwnerId ? taskAnchorBundle.map : readTaskAnchorMap(safeOwnerId)),
    [taskAnchorBundle, safeOwnerId]
  );

  // Projects state
  const [quarterFilter, setQuarterFilter] = useState<ProjectQuarter | 'all'>('all');
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [inlineStepDraft, setInlineStepDraft] = useState<Record<string, string>>({});
  const [pTitle, setPTitle] = useState('');
  const [pKind, setPKind] = useState<ProjectKind>('project');
  const [pDomain, setPDomain] = useState<DomainType>('life');
  const [pAreaId, setPAreaId] = useState('personal_dev');
  const [pQuarter, setPQuarter] = useState<ProjectQuarter>('Q1');
  const [pPurpose, setPPurpose] = useState('');
  const [pCriteria, setPCriteria] = useState('');
  const [pStepsText, setPStepsText] = useState('');
  const [pDue, setPDue] = useState('');

  // Tasks state
  const [taskLayout, setTaskLayout] = useState<TaskLayoutMode>('list');
  const [taskQuickFilter, setTaskQuickFilter] = useState<TaskQuickFilter>('all');
  const [taskSearch, setTaskSearch] = useState('');
  const [taskDomainFilter, setTaskDomainFilter] = useState<DomainType | 'all'>('all');
  const [taskStatusFilter, setTaskStatusFilter] = useState<TaskStatus | 'open' | 'all'>('all');
  const [taskProjectFilter, setTaskProjectFilter] = useState<string>('all');
  const [taskOptionsOpen, setTaskOptionsOpen] = useState(false);
  const [taskFiltersOpen, setTaskFiltersOpen] = useState(false);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskPriority, setQuickTaskPriority] = useState<TaskPriority>('normal');
  const [quickTaskDomain, setQuickTaskDomain] = useState<DomainType>('life');
  const [quickTaskDue, setQuickTaskDue] = useState(todayIso);
  const [quickTaskExam, setQuickTaskExam] = useState(false);
  const [quickTaskProject, setQuickTaskProject] = useState('');
  const [quickTaskAnchor, setQuickTaskAnchor] = useState<RhythmAnchor>('anytime');
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState('');
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ kind: 'project' | 'task'; id: string; title: string } | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Calendar state
  const [calMode, setCalMode] = useState<CalendarMode>('month');
  const [calAnchor, setCalAnchor] = useState(todayIso);
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);
  const [evtModalOpen, setEvtModalOpen] = useState(false);
  const [editingEvt, setEditingEvt] = useState<OsCalendarEvent | null>(null);
  const [eTitle, setETitle] = useState('');
  const [eNotes, setENotes] = useState('');
  const [eKind, setEKind] = useState<CalendarEventKind>('event');
  const [eDomain, setEDomain] = useState<DomainType>('life');
  const [eDate, setEDate] = useState(todayIso);
  const [eAllDay, setEAllDay] = useState(false);
  const [eStart, setEStart] = useState('09:00');
  const [eEnd, setEEnd] = useState('10:00');
  const [eProjectId, setEProjectId] = useState('');
  const [eCourseId, setECourseId] = useState('');
  const [eClientId, setEClientId] = useState('');
  const [evtError, setEvtError] = useState<string | null>(null);
  const [projectSaving, setProjectSaving] = useState(false);
  const [taskSaving, setTaskSaving] = useState(false);
  const [eventSaving, setEventSaving] = useState(false);
  const [eventDeleting, setEventDeleting] = useState(false);
  const [savingStepProjId, setSavingStepProjId] = useState<string | null>(null);

  const filteredProjects = useMemo(
    () => (quarterFilter === 'all' ? projects : projects.filter((p) => p.quarter === quarterFilter)),
    [projects, quarterFilter]
  );

  const filteredTasks = useMemo(
    () =>
      tasks
        .filter((t) => (taskDomainFilter === 'all' ? true : t.domain === taskDomainFilter))
        .filter((t) =>
          taskLayout === 'board' || taskStatusFilter === 'all'
            ? true
            : taskStatusFilter === 'open'
            ? t.status !== 'done'
            : t.status === taskStatusFilter
        )
        .filter((t) => (taskProjectFilter === 'all' ? true : t.projectId === taskProjectFilter))
        .filter((t) => {
          if (taskQuickFilter === 'today') return t.dueDate === todayIso;
          if (taskQuickFilter === 'overdue') return t.status !== 'done' && Boolean(t.dueDate) && t.dueDate < todayIso;
          if (taskQuickFilter === 'exams') return t.isExam;
          return true;
        })
        .filter((t) =>
          taskSearch.trim()
            ? t.title.toLowerCase().includes(taskSearch.toLowerCase()) ||
              (t.notes ?? '').toLowerCase().includes(taskSearch.toLowerCase())
            : true
        )
        .sort((a, b) => {
          if (a.status === 'done' && b.status !== 'done') return 1;
          if (b.status === 'done' && a.status !== 'done') return -1;
          const rank: Record<string, number> = { now: 0, high: 1, normal: 2, quick: 3 };
          return (rank[a.priority] ?? 2) - (rank[b.priority] ?? 2) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
        }),
    [tasks, taskDomainFilter, taskStatusFilter, taskProjectFilter, taskQuickFilter, taskSearch, taskLayout, todayIso]
  );

  const monthGrid = useMemo(() => buildMonthGrid(calAnchor), [calAnchor]);
  const weekDays = useMemo(() => getWeekDays(calAnchor), [calAnchor]);

  const projectTitleById = useMemo(
    () => new Map(projects.map((p) => [p.id, p.title])),
    [projects]
  );
  const courseCodeById = useMemo(
    () => new Map(courses.map((c) => [c.id, c.code])),
    [courses]
  );
  const clientCompanyById = useMemo(
    () => new Map(clients.map((cl) => [cl.id, cl.company])),
    [clients]
  );
  const linkedTasksCountByProject = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tasks) {
      if (t.projectId) counts.set(t.projectId, (counts.get(t.projectId) ?? 0) + 1);
    }
    return counts;
  }, [tasks]);

  const calendarItemsByDate = useMemo(() => {
    const evtsMap = new Map<string, OsCalendarEvent[]>();
    for (const e of events) {
      const list = evtsMap.get(e.date);
      if (list) list.push(e);
      else evtsMap.set(e.date, [e]);
    }
    const tasksMap = new Map<string, TaskItem[]>();
    for (const t of tasks) {
      if (!t.dueDate) continue;
      const list = tasksMap.get(t.dueDate);
      if (list) list.push(t);
      else tasksMap.set(t.dueDate, [t]);
    }
    const habitsMap = new Map<string, HabitItem[]>();
    for (const h of habits) {
      for (const iso of h.completedDates ?? []) {
        const list = habitsMap.get(iso);
        if (list) list.push(h);
        else habitsMap.set(iso, [h]);
      }
    }
    return { evtsMap, tasksMap, habitsMap };
  }, [events, tasks, habits]);

  const itemsForDate = (iso: string) => ({
    dayEvts: calendarItemsByDate.evtsMap.get(iso) ?? [],
    dayTasks: calendarItemsByDate.tasksMap.get(iso) ?? [],
    dayHabits: calendarItemsByDate.habitsMap.get(iso) ?? [],
  });

  const openNewEventModal = (dateIso: string = calAnchor) => {
    setEditingEvt(null);
    setETitle('');
    setENotes('');
    setEKind('event');
    setEDomain('life');
    setEDate(dateIso);
    setEAllDay(false);
    setEStart('09:00');
    setEEnd('10:00');
    setEProjectId('');
    setECourseId('');
    setEClientId('');
    setEvtError(null);
    setEvtModalOpen(true);
  };

  const openEditEventModal = (evt: OsCalendarEvent) => {
    setEditingEvt(evt);
    setETitle(evt.title);
    setENotes(evt.notes);
    setEKind(evt.kind);
    setEDomain(evt.domain);
    setEDate(evt.date);
    setEAllDay(evt.allDay);
    setEStart(evt.startTime || '');
    setEEnd(evt.endTime || '');
    setEProjectId(evt.projectId || '');
    setECourseId(evt.courseId || '');
    setEClientId(evt.clientId || '');
    setEvtError(null);
    setEvtModalOpen(true);
  };

  const handleSaveEvent = async () => {
    if (eventSaving || eventDeleting) return;
    const cleanTitle = eTitle.trim();
    if (!cleanTitle) {
      setEvtError('Event title is required.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eDate)) {
      setEvtError('Please choose a valid date.');
      return;
    }
    const rangeErr = validateEventTimeRange(eAllDay, eStart, eEnd);
    if (rangeErr) {
      setEvtError(rangeErr);
      return;
    }
    setEvtError(null);
    setEventSaving(true);
    try {
      const payload = {
        title: cleanTitle,
        notes: eNotes.trim(),
        kind: eKind,
        domain: eDomain,
        date: eDate,
        allDay: eAllDay,
        startTime: eAllDay ? '' : eStart,
        endTime: eAllDay ? '' : eEnd,
        projectId: eProjectId,
        courseId: eCourseId,
        clientId: eClientId,
      };
      const ok = editingEvt
        ? await onUpdateEvent({ ...editingEvt, ...payload })
        : await onCreateEvent(payload);
      if (!ok) return;
      setEvtModalOpen(false);
    } finally {
      setEventSaving(false);
    }
  };

  const handleAddProject = async () => {
    const clean = pTitle.trim();
    if (!clean || projectSaving) return;
    setProjectSaving(true);
    try {
      const steps = pStepsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 15);
      const ok = await onCreateProject({
        kind: pKind,
        title: clean,
        purpose: pPurpose.trim(),
        successCriteria: pCriteria.trim(),
        domain: pDomain,
        areaId: pAreaId,
        quarter: pQuarter,
        status: 'in_progress',
        actionSteps: steps,
        dueDate: pDue,
      });
      if (!ok) return;
      setPTitle('');
      setPPurpose('');
      setPCriteria('');
      setPStepsText('');
      setPDue('');
      setProjectModalOpen(false);
    } finally {
      setProjectSaving(false);
    }
  };

  const handleInlineAddStep = async (proj: ProjectOrGoal) => {
    const existingSteps = proj.actionSteps ?? [];
    const raw = (inlineStepDraft[proj.id] ?? '').trim();
    if (!raw || existingSteps.length >= 25 || savingStepProjId === proj.id) return;
    setSavingStepProjId(proj.id);
    try {
      const existingIds = getProjectActionStepIds(proj);
      const nextId = `${proj.id}-step-${Date.now().toString(36)}`;
      const ok = await onUpdateProject({
        ...proj,
        actionSteps: [...existingSteps, raw],
        actionStepIds: [...existingIds, nextId],
      });
      if (!ok) return;
      setInlineStepDraft((prev) => ({ ...prev, [proj.id]: '' }));
    } finally {
      setSavingStepProjId(null);
    }
  };

  const handleAddTask = async () => {
    const clean = quickTaskTitle.trim();
    if (!clean || taskSaving) return;
    setTaskSaving(true);
    try {
      const ok = await onCreateTask({
        title: clean,
        domain: quickTaskDomain,
        status: 'todo',
        priority: quickTaskPriority,
        dueDate: quickTaskDue,
        areaId:
          quickTaskDomain === 'agency'
            ? 'business_agency'
            : quickTaskDomain === 'student'
            ? 'studies'
            : 'personal_dev',
        projectId: quickTaskProject,
        isExam: quickTaskExam,
        notes: quickTaskAnchor !== 'anytime' ? applyRhythmAnchorToCue('', quickTaskAnchor) : '',
      });
      if (!ok) return;
      setQuickTaskTitle('');
      setQuickTaskExam(false);
      setQuickTaskAnchor('anytime');
    } finally {
      setTaskSaving(false);
    }
  };

  const handleCycleTaskAnchor = (task: TaskItem) => {
    const curr = resolveTaskRhythmAnchor(task, taskAnchors);
    const order: RhythmAnchor[] = ['morning', 'afternoon', 'evening', 'anytime'];
    const next = order[(order.indexOf(curr) + 1) % order.length];
    const nextMap = writeTaskAnchor(safeOwnerId, task.id, next);
    setTaskAnchorBundle({ owner: safeOwnerId, map: nextMap });
  };

  const commitInlineEdit = async (task: TaskItem) => {
    const clean = editingTaskTitle.trim();
    if (!clean || clean === task.title) {
      setEditingTaskId(null);
      return;
    }
    const ok = await onUpdateTask({ ...task, title: clean });
    if (ok) setEditingTaskId(null);
  };

  const shiftAnchor = (dir: -1 | 1) => {
    if (calMode === 'month') {
      const [y, m] = calAnchor.split('-').map(Number);
      setCalAnchor(toLocalIsoDate(new Date(y, m - 1 + dir, 1)));
    } else if (calMode === 'week') {
      setCalAnchor(addDaysIso(calAnchor, dir * 7));
    } else {
      setCalAnchor(addDaysIso(calAnchor, dir));
    }
  };

  const headerTitle = useMemo(() => {
    const dt = new Date(calAnchor + 'T12:00:00');
    if (calMode === 'month') return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    if (calMode === 'week') return `Week of ${weekDays[0]}`;
    if (calMode === 'day') return dt.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    return 'Upcoming Agenda';
  }, [calAnchor, calMode, weekDays]);

  const overdueCount = useMemo(
    () => tasks.filter((t) => t.status !== 'done' && Boolean(t.dueDate) && t.dueDate < todayIso).length,
    [tasks, todayIso]
  );

  const activeAdvancedFilterCount =
    (taskStatusFilter !== 'all' && taskLayout === 'list' ? 1 : 0) +
    (taskDomainFilter !== 'all' ? 1 : 0) +
    (taskProjectFilter !== 'all' ? 1 : 0);

  const handleConfirmDelete = async () => {
    if (!confirmDelete || deletingBusy) return;
    setDeletingBusy(true);
    try {
      const ok =
        confirmDelete.kind === 'project'
          ? await onDeleteProject(confirmDelete.id)
          : await onDeleteTask(confirmDelete.id);
      if (ok) setConfirmDelete(null);
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div>
      <SectionHeading
        eyebrow="Organise"
        title={activeTab === 'projects' ? 'Projects & Goals' : activeTab === 'calendar' ? 'Calendar' : 'Tasks'}
        description="Projects with inline milestones, list & Kanban task execution, and your unified calendar."
        actions={
          hideTabs ? undefined : (
            <div data-tour="work-tabs">
              <SlidingPillTabs
                layoutId="forma-work-tab-pill"
                value={activeTab}
                onChange={onChangeTab}
                options={[
                  { id: 'projects', label: 'Projects', icon: FolderKanban },
                  { id: 'tasks', label: 'Tasks', icon: ListTodo, badge: overdueCount > 0 ? overdueCount : undefined },
                  { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
                ]}
              />
            </div>
          )
        }
      />

        {/* PROJECTS TAB */}
        {activeTab === 'projects' && (
          <div>
            <div data-tour="work-projects" className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <SlidingPillTabs
                layoutId="forma-quarter-pill"
                size="sm"
                value={quarterFilter}
                onChange={setQuarterFilter}
                options={[
                  { id: 'all', label: 'All Quarters' },
                  { id: 'Q1', label: 'Q1' },
                  { id: 'Q2', label: 'Q2' },
                  { id: 'Q3', label: 'Q3' },
                  { id: 'Q4', label: 'Q4' },
                  { id: '2027', label: '2027' },
                ]}
              />
              <Button onClick={() => setProjectModalOpen(true)}>
                <Plus className="w-3.5 h-3.5" />
                New Project / Goal
              </Button>
            </div>

            {filteredProjects.length === 0 ? (
              <EmptyState
                variant="projects"
                title="No projects in this view"
                description="Projects group multi-step outcomes, goals, and milestones so you can see real progress as linked tasks are completed."
                action={<Button onClick={() => setProjectModalOpen(true)}>Create Project</Button>}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                {filteredProjects.map((proj) => {
                  const progress = calculateProjectProgress(proj, tasks) ?? 0;
                  const stepIds = getProjectActionStepIds(proj);
                  const linkedTasksCount = linkedTasksCountByProject.get(proj.id) ?? 0;
                  const dLeft = daysUntilIso(proj.dueDate, todayIso);
                  return (
                    <div key={proj.id}>
                      <SpotlightCard
                        hoverLift
                        className={cn(
                          'rounded-[26px] p-5 sm:p-6 h-full flex flex-col justify-between gap-4',
                          focusedRecordId === proj.id && 'ring-2 ring-[var(--forma-cobalt)]'
                        )}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="text-xs text-ink-muted tabular-nums">
                                {proj.kind} · {proj.domain} · {proj.quarter}
                              </p>
                              <h2 className="mt-1 font-display text-xl font-semibold text-ink">{proj.title}</h2>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <MiniRing percent={progress} size={44} stroke={4} />
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-ink-muted hover:text-danger shrink-0"
                                aria-label={`Delete ${proj.title}`}
                                onClick={() => setConfirmDelete({ kind: 'project', id: proj.id, title: proj.title })}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </div>

                          {proj.purpose && (
                            <p className="mt-2 text-xs text-ink-secondary leading-relaxed">{proj.purpose}</p>
                          )}
                          {proj.successCriteria && (
                            <p className="mt-1.5 text-xs text-ink-muted">
                              Success: {proj.successCriteria}
                            </p>
                          )}

                          <div className="mt-4">
                            <div className="flex items-center justify-between text-xs text-ink-muted mb-1.5">
                              <span>Execution Progress</span>
                              <span className="tabular-nums font-medium text-ink">{progress}%</span>
                            </div>
                            <SpringProgressBar percent={progress} heightClass="h-2" />
                          </div>

                          {(proj.actionSteps ?? []).length > 0 && (
                            <ul className="mt-4 space-y-1.5">
                              {(proj.actionSteps ?? []).map((step, idx) => {
                                const sid = stepIds[idx];
                                const checked = (proj.completedActionStepIds ?? []).includes(sid);
                                return (
                                  <li key={sid}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const current = proj.completedActionStepIds ?? [];
                                        const nextIds = checked
                                          ? current.filter((x) => x !== sid)
                                          : [...current, sid];
                                        void onUpdateProject({
                                          ...proj,
                                          actionStepIds: stepIds,
                                          completedActionStepIds: nextIds,
                                        });
                                      }}
                                      className="w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-xl bg-canvas hover:bg-surface-muted transition-[transform,colors] active:scale-[0.985] cursor-pointer"
                                    >
                                      <span
                                        className={cn(
                                          'w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors',
                                          checked ? 'bg-accent border-accent text-accent-ink' : 'border-rule-strong'
                                        )}
                                      >
                                        <AnimatedCheck checked={checked} className="w-2.5 h-2.5" />
                                      </span>
                                      <span className={cn('text-xs transition-colors', checked ? 'line-through text-ink-muted' : 'text-ink')}>
                                        {step}
                                      </span>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}

                          {/* Inline add action step */}
                          <div className="mt-3 flex items-center gap-1.5">
                            <Input
                              value={inlineStepDraft[proj.id] ?? ''}
                              onChange={(e) =>
                                setInlineStepDraft((prev) => ({ ...prev, [proj.id]: e.target.value }))
                              }
                              onKeyDown={(e) => e.key === 'Enter' && void handleInlineAddStep(proj)}
                              placeholder="Add action step…"
                              className="min-h-0 h-9 py-1.5 text-xs flex-1"
                              aria-label={`Add action step to ${proj.title}`}
                            />
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-9 w-9 shrink-0 rounded-xl"
                              disabled={!(inlineStepDraft[proj.id] ?? '').trim() || savingStepProjId === proj.id}
                              onClick={() => void handleInlineAddStep(proj)}
                              aria-label={`Save step for ${proj.title}`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-rule flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-ink-muted tabular-nums">
                            {linkedTasksCount} linked task{linkedTasksCount === 1 ? '' : 's'}
                            {proj.dueDate ? ` · Due ${proj.dueDate}` : ''}
                            {dLeft !== null && proj.status !== 'completed' && (
                              <span className={cn('ml-1', dLeft < 0 ? 'text-danger font-semibold' : '')}>
                                ({dLeft < 0 ? `${Math.abs(dLeft)}d overdue` : dLeft === 0 ? 'Today' : `${dLeft}d left`})
                              </span>
                            )}
                          </span>
                          <TactileSelect
                            size="sm"
                            className="w-auto min-w-[126px]"
                            ariaLabel={`Status for ${proj.title}`}
                            value={proj.status}
                            onValueChange={(next) =>
                              void onUpdateProject({ ...proj, status: next as ProjectStatus })
                            }
                            options={[
                              { value: 'not_started', label: 'Not Started' },
                              { value: 'in_progress', label: 'In Progress' },
                              { value: 'on_hold', label: 'On Hold' },
                              { value: 'completed', label: 'Completed' },
                            ]}
                          />
                        </div>
                      </SpotlightCard>
                    </div>
                  );
                })}
              </div>
            )}

            <LoadMoreBar
              label="projects"
              loadedCount={projects.length}
              pageState={projectsPage}
              onLoadMore={onLoadMoreProjects}
            />
          </div>
        )}

        {/* TASKS TAB */}
        {activeTab === 'tasks' && (
          <div className="space-y-6">
            <div data-tour="work-tasks">
            <SpotlightCard className="rounded-[26px] p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <Input
                  ref={quickTaskInputRef}
                  id="work-quick-task-input"
                  value={quickTaskTitle}
                  onChange={(e) => setQuickTaskTitle(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddTask()}
                  placeholder="Add a task & press Enter…"
                  className="flex-1 bg-canvas"
                  aria-label="New task title"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setTaskOptionsOpen((v) => !v)}
                    aria-expanded={taskOptionsOpen}
                    className="h-10 px-3.5"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Options
                  </Button>
                  <Button onClick={() => void handleAddTask()} disabled={!quickTaskTitle.trim() || taskSaving} className="h-10">
                    <Plus className="w-3.5 h-3.5" />
                    {taskSaving ? 'Adding…' : 'Add Task'}
                  </Button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {taskOptionsOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={DRAWER_TRANSITION}
                    className="overflow-hidden"
                  >
                    <div className="mt-3 pt-3 border-t border-rule grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <TactileSelect
                        value={quickTaskPriority}
                        onValueChange={(next) => setQuickTaskPriority(next as TaskPriority)}
                        ariaLabel="Task priority"
                        options={[
                          { value: 'now', label: 'Now' },
                          { value: 'high', label: 'High' },
                          { value: 'normal', label: 'Normal' },
                          { value: 'quick', label: 'Quick' },
                        ]}
                      />
                      <TactileSelect
                        value={quickTaskDomain}
                        onValueChange={(next) => setQuickTaskDomain(next as DomainType)}
                        ariaLabel="Task domain"
                        options={[
                          { value: 'life', label: 'Life' },
                          { value: 'student', label: 'Academics' },
                          { value: 'agency', label: 'Agency' },
                        ]}
                      />
                      <Input
                        type="date"
                        value={quickTaskDue}
                        onChange={(e) => setQuickTaskDue(e.target.value)}
                        aria-label="Task due date"
                      />
                      <TactileSelect
                        value={quickTaskProject}
                        onValueChange={setQuickTaskProject}
                        ariaLabel="Link task to project"
                        options={[
                          { value: '', label: 'No project' },
                          ...projects.map((p) => ({ value: p.id, label: p.title })),
                        ]}
                      />
                      <div className="col-span-2 sm:col-span-4 pt-1 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-medium text-ink-muted mr-1">When:</span>
                          {RHYTHM_ANCHOR_OPTIONS.map((opt) => {
                            const active = quickTaskAnchor === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setQuickTaskAnchor(opt.id)}
                                aria-pressed={active}
                                className={cn(
                                  'min-h-[30px] px-2.5 rounded-full border text-[11px] font-medium transition-colors cursor-pointer',
                                  active
                                    ? 'bg-accent text-accent-ink border-accent'
                                    : 'bg-canvas text-ink-secondary border-rule hover:text-ink hover:border-rule-strong'
                                )}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={quickTaskExam}
                          onClick={() => setQuickTaskExam((v) => !v)}
                          className="inline-flex items-center gap-2.5 min-h-[36px] text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                        >
                          <span
                            className={cn(
                              'w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                              quickTaskExam
                                ? 'bg-accent border-accent text-accent-ink'
                                : 'bg-canvas border-rule-strong'
                            )}
                          >
                            <AnimatedCheck checked={quickTaskExam} className="w-2.5 h-2.5" />
                          </span>
                          Mark as Exam
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </SpotlightCard>
            </div>

            {/* Filter + Search + List/Board Switcher */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      value={taskSearch}
                      onChange={(e) => setTaskSearch(e.target.value)}
                      placeholder="Search tasks…"
                      className="h-9 pl-8 w-44 sm:w-52 text-xs"
                      aria-label="Search tasks"
                    />
                  </div>
                  <SlidingPillTabs
                    layoutId="forma-task-quickfilter"
                    size="sm"
                    value={taskQuickFilter}
                    onChange={setTaskQuickFilter}
                    options={[
                      { id: 'all', label: 'All' },
                      { id: 'today', label: 'Today' },
                      { id: 'overdue', label: 'Overdue', badge: overdueCount > 0 ? overdueCount : undefined },
                      { id: 'exams', label: 'Exams' },
                    ]}
                  />
                  <button
                    type="button"
                    onClick={() => setTaskFiltersOpen((v) => !v)}
                    className={cn(
                      'h-9 px-3 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                      taskFiltersOpen || activeAdvancedFilterCount > 0
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'bg-surface text-ink-secondary border-rule hover:text-ink'
                    )}
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    Filters{activeAdvancedFilterCount > 0 ? ` (${activeAdvancedFilterCount})` : ''}
                  </button>
                </div>

                <SlidingPillTabs
                  layoutId="forma-task-layout-pill"
                  size="sm"
                  value={taskLayout}
                  onChange={setTaskLayout}
                  options={[
                    { id: 'list', label: 'List', icon: ListTodo },
                    { id: 'board', label: 'Board', icon: Columns3 },
                  ]}
                />
              </div>

              <AnimatePresence initial={false}>
                {taskFiltersOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={DRAWER_TRANSITION}
                    className="overflow-hidden"
                  >
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {taskLayout === 'list' && (
                        <TactileSelect
                          size="sm"
                          className="w-auto min-w-[136px]"
                          value={taskStatusFilter}
                          onValueChange={(next) => setTaskStatusFilter(next as TaskStatus | 'open' | 'all')}
                          ariaLabel="Filter by task status"
                          options={[
                            { value: 'all', label: 'All Statuses' },
                            { value: 'open', label: 'Open Only' },
                            { value: 'todo', label: 'To Do' },
                            { value: 'doing', label: 'In Progress' },
                            { value: 'done', label: 'Completed' },
                          ]}
                        />
                      )}
                      <TactileSelect
                        size="sm"
                        className="w-auto min-w-[132px]"
                        value={taskDomainFilter}
                        onValueChange={(next) => setTaskDomainFilter(next as DomainType | 'all')}
                        ariaLabel="Filter by task domain"
                        options={[
                          { value: 'all', label: 'All Domains' },
                          { value: 'life', label: 'Life' },
                          { value: 'student', label: 'Academics' },
                          { value: 'agency', label: 'Agency' },
                        ]}
                      />
                      <TactileSelect
                        size="sm"
                        className="w-auto min-w-[144px]"
                        value={taskProjectFilter}
                        onValueChange={setTaskProjectFilter}
                        ariaLabel="Filter by project"
                        options={[
                          { value: 'all', label: 'All Projects' },
                          ...projects.map((p) => ({ value: p.id, label: p.title })),
                        ]}
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

              {taskLayout === 'list' ? (
                <div>
                  {filteredTasks.length === 0 ? (
                    <EmptyState
                      variant="tasks"
                      title={
                        activeAdvancedFilterCount > 0 || taskQuickFilter !== 'all' || taskSearch.trim()
                          ? 'No matching tasks'
                          : 'No tasks yet'
                      }
                      description="Tasks are concrete next actions you can finish or schedule. Clear your filters or add a task above to give your work a clear next step."
                      action={
                        activeAdvancedFilterCount > 0 || taskQuickFilter !== 'all' || taskSearch.trim() ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="min-h-[40px] rounded-full px-5"
                            onClick={() => {
                              setTaskQuickFilter('all');
                              setTaskSearch('');
                              setTaskStatusFilter('all');
                              setTaskDomainFilter('all');
                              setTaskProjectFilter('all');
                            }}
                          >
                            Reset filters
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            className="min-h-[40px] rounded-full px-5"
                            onClick={() => quickTaskInputRef.current?.focus()}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add a task
                          </Button>
                        )
                      }
                    />
                  ) : (
                    <SpotlightCard className="rounded-[26px] divide-y divide-rule overflow-hidden">
                      {filteredTasks.map((t) => {
                        const projName = t.projectId ? projectTitleById.get(t.projectId) ?? null : null;
                        const courseName = t.courseId ? courseCodeById.get(t.courseId) ?? null : null;
                        const clientName = t.clientId ? clientCompanyById.get(t.clientId) ?? null : null;
                        const isOverdue = t.status !== 'done' && Boolean(t.dueDate) && t.dueDate < todayIso;
                        const isEditing = editingTaskId === t.id;
                        const taskAnchor = resolveTaskRhythmAnchor(t, taskAnchors);
                        return (
                          <div
                            key={t.id}
                            className={cn(
                              'p-4 flex items-center justify-between gap-3',
                              focusedRecordId === t.id && 'bg-surface-elevated ring-1 ring-accent/50'
                            )}
                          >
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() =>
                                  void onSetTaskStatus(
                                    t.id,
                                    t.status === 'todo' ? 'doing' : t.status === 'doing' ? 'done' : 'todo'
                                  )
                                }
                                aria-label={`Cycle status for ${t.title}`}
                                className={cn(
                                  'mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition-[transform,colors] active:scale-[0.84]',
                                  t.status === 'done'
                                    ? 'bg-accent border-accent text-accent-ink'
                                    : t.status === 'doing'
                                    ? 'border-accent bg-accent/15'
                                    : 'border-rule-strong hover:border-ink'
                                )}
                              >
                                {t.status === 'done' && <AnimatedCheck checked className="w-3 h-3" />}
                                {t.status === 'doing' && <span className="w-2 h-2 rounded-full bg-accent" />}
                              </button>
                              <div className="min-w-0 flex-1">
                                {isEditing ? (
                                  <Input
                                    autoFocus
                                    value={editingTaskTitle}
                                    onChange={(e) => setEditingTaskTitle(e.target.value)}
                                    onBlur={() => void commitInlineEdit(t)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') void commitInlineEdit(t);
                                      if (e.key === 'Escape') setEditingTaskId(null);
                                    }}
                                    className="h-8 text-sm max-w-md"
                                    aria-label="Edit task title"
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingTaskId(t.id);
                                      setEditingTaskTitle(t.title);
                                    }}
                                    className="group inline-flex items-center gap-1.5 text-left cursor-pointer max-w-full"
                                  >
                                    <span
                                      className={cn(
                                        'text-sm font-medium transition-colors truncate',
                                        t.status === 'done' ? 'line-through text-ink-muted' : 'text-ink'
                                      )}
                                    >
                                      {t.title}
                                    </span>
                                    <Pencil className="w-3 h-3 text-ink-muted opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                                  </button>
                                )}
                                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted tabular-nums">
                                  <span className="capitalize">{t.priority}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="capitalize">{t.domain}</span>
                                  <span aria-hidden="true">·</span>
                                  <button
                                    type="button"
                                    onClick={() => handleCycleTaskAnchor(t)}
                                    title="Cycle time-of-day rhythm anchor"
                                    className={cn(
                                      'inline-flex items-center px-1.5 py-0.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer',
                                      taskAnchor !== 'anytime'
                                        ? 'border-[var(--forma-cobalt-border)] bg-[var(--forma-cobalt-soft)] text-[var(--forma-cobalt)]'
                                        : 'border-rule bg-canvas text-ink-muted hover:text-ink'
                                    )}
                                  >
                                    {formatRhythmAnchorLabel(taskAnchor)}
                                  </button>
                                  {t.isExam && (
                                    <>
                                      <span>·</span>
                                      <span className="text-ink font-semibold">Exam</span>
                                    </>
                                  )}
                                  {t.dueDate && (
                                    <>
                                      <span>·</span>
                                      <span className={cn(isOverdue && 'text-danger font-semibold')}>
                                        {t.dueDate}
                                        {isOverdue ? ' (Overdue)' : ''}
                                      </span>
                                    </>
                                  )}
                                  {projName && (
                                    <>
                                      <span>·</span>
                                      <span>{projName}</span>
                                    </>
                                  )}
                                  {courseName && (
                                    <>
                                      <span>·</span>
                                      <span>{courseName}</span>
                                    </>
                                  )}
                                  {clientName && (
                                    <>
                                      <span>·</span>
                                      <span>{clientName}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  void onSetTaskStatus(
                                    t.id,
                                    t.status === 'todo' ? 'doing' : t.status === 'doing' ? 'done' : 'todo'
                                  )
                                }
                                className={cn(
                                  'min-h-[34px] px-3 rounded-xl text-xs font-medium whitespace-nowrap border cursor-pointer transition-[transform,colors] active:scale-[0.96]',
                                  t.status === 'done'
                                    ? 'bg-accent text-accent-ink border-accent'
                                    : t.status === 'doing'
                                    ? 'bg-surface-elevated border-rule-strong text-ink'
                                    : 'bg-canvas border-rule text-ink-secondary hover:text-ink'
                                )}
                              >
                                {t.status === 'doing' ? 'Doing' : t.status === 'done' ? 'Done' : 'To Do'}
                              </button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-ink-muted hover:text-danger"
                                aria-label={`Delete ${t.title}`}
                                onClick={() => setConfirmDelete({ kind: 'task', id: t.id, title: t.title })}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </SpotlightCard>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {KANBAN_COLUMNS.map((col, colIdx) => {
                    const colTasks = filteredTasks.filter((t) => t.status === col.id);
                    const isOver = dragOverCol === col.id;
                    return (
                      <div
                        key={col.id}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverCol !== col.id) setDragOverCol(col.id);
                        }}
                        onDragLeave={() => setDragOverCol((curr) => (curr === col.id ? null : curr))}
                        onDrop={(e) => {
                          e.preventDefault();
                          const taskId = draggedTaskId || e.dataTransfer.getData('text/plain');
                          setDraggedTaskId(null);
                          setDragOverCol(null);
                          if (taskId) void onSetTaskStatus(taskId, col.id);
                        }}
                        className={cn(
                          'rounded-[26px] border p-5 min-h-[260px] transition-colors flex flex-col gap-3',
                          isOver ? 'bg-surface border-accent' : 'bg-surface-elevated border-rule'
                        )}
                      >
                        <div className="flex items-center justify-between px-1">
                          <h3 className="font-display text-sm font-semibold text-ink">{col.label}</h3>
                          <span className="text-xs font-medium text-ink-muted tabular-nums">
                            {colTasks.length}
                          </span>
                        </div>

                        {colTasks.length === 0 ? (
                          <p className="text-xs text-ink-muted text-center py-8 border border-dashed border-rule rounded-xl">
                            Drop task here
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {colTasks.map((t) => {
                              const prevCol = colIdx > 0 ? KANBAN_COLUMNS[colIdx - 1].id : null;
                              const nextCol = colIdx < KANBAN_COLUMNS.length - 1 ? KANBAN_COLUMNS[colIdx + 1].id : null;
                              const isOverdue = t.status !== 'done' && Boolean(t.dueDate) && t.dueDate < todayIso;
                              const cardAnchor = resolveTaskRhythmAnchor(t, taskAnchors);
                              return (
                                <div
                                  key={t.id}
                                  draggable
                                  onDragStart={(e) => {
                                    setDraggedTaskId(t.id);
                                    if (e.dataTransfer) {
                                      e.dataTransfer.setData('text/plain', t.id);
                                    }
                                  }}
                                  onDragEnd={() => {
                                    setDraggedTaskId(null);
                                    setDragOverCol(null);
                                  }}
                                  className="rounded-xl border border-rule bg-surface p-3.5 forma-card-shadow cursor-grab active:cursor-grabbing space-y-2.5"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <p className={cn('text-xs font-medium leading-snug', t.status === 'done' ? 'line-through text-ink-muted' : 'text-ink')}>
                                      {t.title}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDelete({ kind: 'task', id: t.id, title: t.title })}
                                      aria-label={`Delete ${t.title}`}
                                      className="w-7 h-7 rounded-full flex items-center justify-center text-ink-muted hover:text-danger shrink-0 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-[11px] text-ink-muted capitalize truncate tabular-nums">
                                      {t.priority} · {t.domain}
                                      {cardAnchor !== 'anytime' ? ` · ${formatRhythmAnchorLabel(cardAnchor)}` : ''}
                                      {t.dueDate && (
                                        <span className={cn(isOverdue && 'text-danger font-semibold')}>
                                          {' '}· {t.dueDate.slice(5)}
                                        </span>
                                      )}
                                    </p>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {prevCol && (
                                        <button
                                          type="button"
                                          onClick={() => void onSetTaskStatus(t.id, prevCol)}
                                          aria-label={`Move ${t.title} back to ${prevCol}`}
                                          className="w-8 h-8 rounded-full border border-rule bg-canvas flex items-center justify-center text-ink-secondary hover:text-ink cursor-pointer"
                                        >
                                          <ArrowLeft className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      {nextCol && (
                                        <button
                                          type="button"
                                          onClick={() => void onSetTaskStatus(t.id, nextCol)}
                                          aria-label={`Move ${t.title} forward to ${nextCol}`}
                                          className="w-8 h-8 rounded-full border border-rule bg-canvas flex items-center justify-center text-ink-secondary hover:bg-accent hover:text-accent-ink hover:border-accent transition-colors cursor-pointer"
                                        >
                                          <ArrowRight className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

            <LoadMoreBar label="tasks" loadedCount={tasks.length} pageState={tasksPage} onLoadMore={onLoadMoreTasks} />
          </div>
        )}

        {/* CALENDAR TAB */}
        {activeTab === 'calendar' && (
          <div className="space-y-6">
            <div data-tour="work-calendar" className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" onClick={() => shiftAnchor(-1)} aria-label="Previous period">
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <h2 className="font-display text-lg font-semibold text-ink min-w-[180px] text-center tabular-nums">
                  {headerTitle}
                </h2>
                <Button variant="outline" size="icon" onClick={() => shiftAnchor(1)} aria-label="Next period">
                  <ChevronRight className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setCalAnchor(todayIso)}>
                  Today
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <SlidingPillTabs
                  layoutId="forma-cal-mode-pill"
                  size="sm"
                  value={calMode}
                  onChange={setCalMode}
                  options={[
                    { id: 'month', label: 'Month' },
                    { id: 'week', label: 'Week' },
                    { id: 'day', label: 'Day' },
                    { id: 'agenda', label: 'Agenda' },
                  ]}
                />
                <Button onClick={() => openNewEventModal(calAnchor)}>
                  <Plus className="w-3.5 h-3.5" />
                  New Event
                </Button>
              </div>
            </div>

              <div>
                {calMode === 'month' && (
                  <div className="space-y-6">
                    <SpotlightCard className="rounded-[26px] p-4 sm:p-6 overflow-x-auto">
                      <div className="grid grid-cols-7 gap-1 min-w-[600px]">
                        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                          <div key={d} className="pb-2 text-center text-xs font-medium text-ink-muted">
                            {d}
                          </div>
                        ))}
                        {monthGrid.map((cell) => {
                          const { dayEvts, dayTasks, dayHabits } = itemsForDate(cell.iso);
                          const isToday = cell.iso === todayIso;
                          const isSelected = selectedDayIso === cell.iso;
                          return (
                            <div
                              key={cell.iso}
                              role="button"
                              tabIndex={0}
                              onClick={() => setSelectedDayIso(cell.iso === selectedDayIso ? null : cell.iso)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedDayIso(cell.iso === selectedDayIso ? null : cell.iso);
                                }
                              }}
                              className={cn(
                                'min-h-[92px] rounded-2xl border p-2 flex flex-col gap-1 transition-colors cursor-pointer',
                                cell.inMonth ? 'bg-canvas border-rule hover:border-rule-strong' : 'bg-surface-elevated border-transparent opacity-50',
                                isToday && 'ring-1 ring-accent',
                                isSelected && 'bg-surface border-accent'
                              )}
                            >
                              <div className="flex items-center justify-between">
                                <span className={cn('font-mono text-[11px] tabular-nums', isToday ? 'font-bold text-ink' : 'text-ink-muted')}>
                                  {Number(cell.iso.slice(8))}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openNewEventModal(cell.iso);
                                  }}
                                  aria-label={`Add event on ${cell.iso}`}
                                  className="w-7 h-7 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              {dayEvts.slice(0, 2).map((evt) => (
                                <button
                                  key={evt.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditEventModal(evt);
                                  }}
                                  className="w-full text-left px-2 py-0.5 rounded-full bg-accent text-accent-ink text-[10px] truncate cursor-pointer"
                                >
                                  {evt.startTime ? `${evt.startTime} ` : ''}
                                  {evt.title}
                                </button>
                              ))}
                              {dayTasks.slice(0, 2).map((t) => (
                                <div key={t.id} className="px-2 py-0.5 rounded-full bg-surface border border-rule text-[10px] text-ink truncate">
                                  {t.isExam ? 'Exam: ' : ''}
                                  {t.title}
                                </div>
                              ))}
                              {dayHabits.length > 0 && (
                                <span className="mt-auto font-mono text-[9px] text-ink-muted">
                                  {dayHabits.length} habit{dayHabits.length === 1 ? '' : 's'}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </SpotlightCard>

                    {/* Clickable Day Detail Drawer */}
                    <AnimatePresence>
                      {selectedDayIso && (() => {
                        const { dayEvts, dayTasks, dayHabits } = itemsForDate(selectedDayIso);
                        return (
                          <motion.div
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 6 }}
                            transition={{ duration: 0.18 }}
                          >
                            <SpotlightCard className="rounded-[26px] p-5 sm:p-6 space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <p className="text-xs font-medium text-ink-muted">Day Detail</p>
                                  <h3 className="font-display text-lg font-semibold text-ink">
                                    {new Date(`${selectedDayIso}T12:00:00`).toLocaleDateString('en-US', {
                                      weekday: 'long',
                                      month: 'long',
                                      day: 'numeric',
                                      year: 'numeric',
                                    })}
                                  </h3>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Button size="sm" onClick={() => openNewEventModal(selectedDayIso)}>
                                    <Plus className="w-3.5 h-3.5" />
                                    Schedule Here
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    aria-label="Close day detail"
                                    onClick={() => setSelectedDayIso(null)}
                                  >
                                    <X className="w-4 h-4" />
                                  </Button>
                                </div>
                              </div>
                              {dayEvts.length === 0 && dayTasks.length === 0 && dayHabits.length === 0 ? (
                                <p className="text-xs text-ink-muted">No events, tasks, or habits logged on this date.</p>
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                                  <div className="rounded-xl bg-canvas border border-rule p-3.5 space-y-1.5">
                                    <p className="text-xs font-medium text-ink-muted tabular-nums">Events ({dayEvts.length})</p>
                                    {dayEvts.map((ev) => (
                                      <button
                                        key={ev.id}
                                        type="button"
                                        onClick={() => openEditEventModal(ev)}
                                        className="block w-full text-left font-medium text-ink hover:underline truncate cursor-pointer"
                                      >
                                        {ev.allDay ? 'All day' : ev.startTime} · {ev.title}
                                      </button>
                                    ))}
                                  </div>
                                  <div className="rounded-xl bg-canvas border border-rule p-3.5 space-y-1.5">
                                    <p className="text-xs font-medium text-ink-muted tabular-nums">Tasks ({dayTasks.length})</p>
                                    {dayTasks.map((tk) => (
                                      <p key={tk.id} className={cn('truncate', tk.status === 'done' && 'line-through text-ink-muted')}>
                                        {tk.isExam ? 'Exam: ' : ''}
                                        {tk.title}
                                      </p>
                                    ))}
                                  </div>
                                  <div className="rounded-xl bg-canvas border border-rule p-3.5 space-y-1.5">
                                    <p className="text-xs font-medium text-ink-muted tabular-nums">Habits ({dayHabits.length})</p>
                                    {dayHabits.map((hb) => (
                                      <p key={hb.id} className="truncate text-ink">{hb.title}</p>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </SpotlightCard>
                          </motion.div>
                        );
                      })()}
                    </AnimatePresence>
                  </div>
                )}

                {calMode === 'week' && (
                  <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
                    {weekDays.map((iso) => {
                      const { dayEvts, dayTasks, dayHabits } = itemsForDate(iso);
                      return (
                        <SpotlightCard key={iso} className="rounded-[26px] p-4 flex flex-col gap-2">
                          <div className="flex items-center justify-between border-b border-rule pb-2">
                            <span className="text-xs font-medium text-ink tabular-nums">
                              {new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })}
                            </span>
                            <button
                              type="button"
                              onClick={() => openNewEventModal(iso)}
                              aria-label={`Add event on ${iso}`}
                              className="text-ink-muted hover:text-ink cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {dayEvts.map((e) => (
                            <button
                              key={e.id}
                              type="button"
                              onClick={() => openEditEventModal(e)}
                              className="text-left rounded-xl bg-accent text-accent-ink p-2 text-[11px] cursor-pointer"
                            >
                              <p className="font-medium truncate">{e.title}</p>
                              <p className="text-[10px] opacity-80 tabular-nums">{e.allDay ? 'All day' : `${e.startTime}–${e.endTime || ''}`}</p>
                            </button>
                          ))}
                          {dayTasks.map((t) => (
                            <div key={t.id} className="rounded-xl bg-canvas border border-rule p-2 text-[11px]">
                              <p className="text-ink truncate">{t.title}</p>
                              <p className="text-[10px] text-ink-muted capitalize">{t.isExam ? 'Exam' : t.priority}</p>
                            </div>
                          ))}
                          {dayHabits.length > 0 && (
                            <p className="text-[11px] text-ink-muted mt-auto tabular-nums">{dayHabits.length} habit{dayHabits.length === 1 ? '' : 's'} logged</p>
                          )}
                        </SpotlightCard>
                      );
                    })}
                  </div>
                )}

                {calMode === 'day' && (
                  <SpotlightCard className="rounded-[26px] p-5 sm:p-6 space-y-4">
                    {(() => {
                      const { dayEvts, dayTasks, dayHabits } = itemsForDate(calAnchor);
                      if (dayEvts.length === 0 && dayTasks.length === 0 && dayHabits.length === 0) {
                        return (
                          <EmptyState
                            variant="tasks"
                            title="Clear day"
                            description="No events, tasks, or habits logged for this date."
                            action={
                              <Button
                                variant="outline"
                                size="sm"
                                className="min-h-[40px] rounded-full px-5"
                                onClick={() => openNewEventModal(calAnchor)}
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Schedule event
                              </Button>
                            }
                          />
                        );
                      }
                      return (
                        <div className="space-y-3">
                          {dayEvts.map((e) => (
                            <button
                              key={e.id}
                              type="button"
                              onClick={() => openEditEventModal(e)}
                              className="w-full text-left flex items-center justify-between gap-3 rounded-2xl bg-accent text-accent-ink px-4 py-3 cursor-pointer"
                            >
                              <div>
                                <p className="text-sm font-medium">{e.title}</p>
                                <p className="font-mono text-[10px] opacity-80">
                                  {e.kind} · {e.domain} {e.notes ? `· ${e.notes}` : ''}
                                </p>
                              </div>
                              <span className="font-mono text-xs shrink-0">
                                {e.allDay ? 'All day' : `${e.startTime}${e.endTime ? `–${e.endTime}` : ''}`}
                              </span>
                            </button>
                          ))}
                          {dayTasks.map((t) => (
                            <div key={t.id} className="flex items-center justify-between gap-3 rounded-xl bg-canvas border border-rule px-4 py-3">
                              <div>
                                <p className="text-sm font-medium text-ink">{t.title}</p>
                                <p className="text-xs text-ink-muted capitalize">
                                  {t.isExam ? 'Exam' : 'Task'} · {t.priority}
                                </p>
                              </div>
                              <span className="text-xs text-ink-muted tabular-nums capitalize">{t.dueTime || t.status}</span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </SpotlightCard>
                )}

                {calMode === 'agenda' && (
                  events.length === 0 && tasks.filter((t) => t.dueDate).length === 0 ? (
                    <EmptyState
                      variant="tasks"
                      title="No scheduled items yet"
                      description="Schedule deep work blocks, deadlines, or reviews to see your upcoming agenda here."
                      action={
                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-[40px] rounded-full px-5"
                          onClick={() => openNewEventModal(calAnchor)}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Schedule event
                        </Button>
                      }
                    />
                  ) : (
                    <SpotlightCard className="rounded-[26px] divide-y divide-rule overflow-hidden">
                      {[...events]
                        .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || '').localeCompare(b.startTime || ''))
                        .map((e) => (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => openEditEventModal(e)}
                            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-canvas transition-colors cursor-pointer"
                          >
                            <div>
                              <p className="text-sm font-medium text-ink">{e.title}</p>
                              <p className="text-xs text-ink-muted capitalize">
                                {e.kind} · {e.domain}
                              </p>
                            </div>
                            <span className="text-xs text-ink-secondary tabular-nums shrink-0">
                              {e.date} · {e.allDay ? 'All day' : e.startTime || 'Timed'}
                            </span>
                          </button>
                        ))}
                    </SpotlightCard>
                  )
                )}
              </div>

            <LoadMoreBar
              label="calendar events"
              loadedCount={events.length}
              pageState={eventsPage}
              onLoadMore={onLoadMoreEvents}
            />
          </div>
        )}

      {/* New Project Modal */}
      <Dialog open={projectModalOpen} onOpenChange={setProjectModalOpen}>
        <DialogContent className="p-6 md:p-7">
          <DialogHeader>
            <DialogTitle>Create Project / Goal</DialogTitle>
            <DialogDescription>Tie your outcome to concrete action steps and a target quarter.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 mt-3">
            <div>
              <Label htmlFor="proj-title">Title</Label>
              <Input
                id="proj-title"
                value={pTitle}
                onChange={(e) => setPTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleAddProject()}
                className="mt-1"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <TactileSelect
                value={pKind}
                onValueChange={(next) => setPKind(next as ProjectKind)}
                ariaLabel="Kind"
                options={[
                  { value: 'project', label: 'Project' },
                  { value: 'goal', label: 'Goal' },
                  { value: 'milestone', label: 'Milestone' },
                ]}
              />
              <TactileSelect
                value={pDomain}
                onValueChange={(next) => setPDomain(next as DomainType)}
                ariaLabel="Domain"
                options={[
                  { value: 'life', label: 'Life' },
                  { value: 'student', label: 'Academics' },
                  { value: 'agency', label: 'Agency' },
                ]}
              />
              <TactileSelect
                value={pQuarter}
                onValueChange={(next) => setPQuarter(next as ProjectQuarter)}
                ariaLabel="Quarter"
                options={[
                  { value: 'Q1', label: 'Q1' },
                  { value: 'Q2', label: 'Q2' },
                  { value: 'Q3', label: 'Q3' },
                  { value: 'Q4', label: 'Q4' },
                  { value: '2027', label: '2027' },
                ]}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <TactileSelect
                value={pAreaId}
                onValueChange={setPAreaId}
                ariaLabel="Life Area"
                options={LIFE_AREAS.map((a) => ({ value: a.id, label: a.name }))}
              />
              <Input type="date" value={pDue} onChange={(e) => setPDue(e.target.value)} aria-label="Due date" />
            </div>
            <Input value={pPurpose} onChange={(e) => setPPurpose(e.target.value)} placeholder="Purpose / why this matters" />
            <Input value={pCriteria} onChange={(e) => setPCriteria(e.target.value)} placeholder="Success criteria" />
            <Textarea
              value={pStepsText}
              onChange={(e) => setPStepsText(e.target.value)}
              placeholder="Action steps (one per line)"
              rows={3}
            />
          </div>
          <DialogFooter className="mt-5">
            <Button variant="ghost" onClick={() => setProjectModalOpen(false)} disabled={projectSaving}>Cancel</Button>
            <Button onClick={() => void handleAddProject()} disabled={!pTitle.trim() || projectSaving}>
              {projectSaving ? 'Creating…' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Calendar Event Modal */}
      <Dialog open={evtModalOpen} onOpenChange={setEvtModalOpen}>
        <DialogContent className="p-6 md:p-7">
          <DialogHeader>
            <DialogTitle>{editingEvt ? 'Edit Event' : 'Schedule Event'}</DialogTitle>
            <DialogDescription>Add time-blocked sessions, classes, deadlines, or reviews.</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 mt-3">
            {evtError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-2xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-xs text-danger"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{evtError}</span>
              </div>
            )}

            <div>
              <Label htmlFor="evt-title">Title</Label>
              <Input
                id="evt-title"
                value={eTitle}
                onChange={(e) => setETitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleSaveEvent()}
                placeholder="Deep work block, seminar, client call…"
                className="mt-1"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label htmlFor="evt-date">Date</Label>
                <Input id="evt-date" type="date" value={eDate} onChange={(e) => setEDate(e.target.value)} className="mt-1" />
              </div>
              <div className="grid grid-cols-2 gap-1.5 items-end">
                <TactileSelect
                  value={eKind}
                  onValueChange={(next) => setEKind(next as CalendarEventKind)}
                  ariaLabel="Event kind"
                  options={[
                    { value: 'event', label: 'Event' },
                    { value: 'study', label: 'Study' },
                    { value: 'deadline', label: 'Deadline' },
                    { value: 'review', label: 'Review' },
                  ]}
                />
                <TactileSelect
                  value={eDomain}
                  onValueChange={(next) => setEDomain(next as DomainType)}
                  ariaLabel="Event domain"
                  options={[
                    { value: 'life', label: 'Life' },
                    { value: 'student', label: 'Study' },
                    { value: 'agency', label: 'Agency' },
                  ]}
                />
              </div>
            </div>

            <div>
              <button
                type="button"
                role="checkbox"
                aria-checked={eAllDay}
                onClick={() => setEAllDay((v) => !v)}
                className="inline-flex items-center gap-2.5 min-h-[36px] text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
              >
                <span
                  className={cn(
                    'w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                    eAllDay
                      ? 'bg-accent border-accent text-accent-ink'
                      : 'bg-canvas border-rule-strong'
                  )}
                >
                  <AnimatedCheck checked={eAllDay} className="w-2.5 h-2.5" />
                </span>
                All-day event
              </button>
            </div>

            {!eAllDay && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label htmlFor="evt-start">Start Time</Label>
                  <Input id="evt-start" type="time" value={eStart} onChange={(e) => setEStart(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label htmlFor="evt-end">End Time</Label>
                  <Input id="evt-end" type="time" value={eEnd} onChange={(e) => setEEnd(e.target.value)} className="mt-1" />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <TactileSelect
                value={eProjectId}
                onValueChange={setEProjectId}
                ariaLabel="Linked project"
                options={[
                  { value: '', label: 'No project' },
                  ...projects.map((p) => ({ value: p.id, label: p.title })),
                ]}
              />
              <TactileSelect
                value={eCourseId}
                onValueChange={setECourseId}
                ariaLabel="Linked course"
                options={[
                  { value: '', label: 'No course' },
                  ...courses.map((c) => ({ value: c.id, label: c.code })),
                ]}
              />
              <TactileSelect
                value={eClientId}
                onValueChange={setEClientId}
                ariaLabel="Linked client"
                options={[
                  { value: '', label: 'No client' },
                  ...clients.map((cl) => ({ value: cl.id, label: cl.company })),
                ]}
              />
            </div>

            <Textarea
              value={eNotes}
              onChange={(e) => setENotes(e.target.value)}
              placeholder="Optional notes or location…"
              rows={2}
            />
          </div>

          <DialogFooter className="mt-5">
            {editingEvt ? (
              <Button
                variant="destructiveOutline"
                disabled={eventDeleting || eventSaving}
                onClick={async () => {
                  if (eventDeleting || eventSaving) return;
                  setEventDeleting(true);
                  try {
                    const ok = await onDeleteEvent(editingEvt.id);
                    if (ok) setEvtModalOpen(false);
                  } finally {
                    setEventDeleting(false);
                  }
                }}
              >
                {eventDeleting ? 'Deleting…' : 'Delete'}
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setEvtModalOpen(false)} disabled={eventSaving || eventDeleting}>
                Cancel
              </Button>
              <Button onClick={() => void handleSaveEvent()} disabled={eventSaving || eventDeleting}>
                {eventSaving ? 'Saving…' : editingEvt ? 'Save Event' : 'Create Event'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={Boolean(confirmDelete)}
        title={confirmDelete?.kind === 'project' ? 'Delete project?' : 'Delete task?'}
        description={
          confirmDelete
            ? `Remove "${confirmDelete.title}" permanently from Organise?`
            : ''
        }
        busy={deletingBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
