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
  Download,
  ExternalLink,
  FolderKanban,
  ListTodo,
  Pencil,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { IntelligenceEngineId } from '../../core/billingPlans';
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
  TaskRecurrence,
  TaskStatus,
  VaultEntry,
} from '../../types/os';
import {
  addDaysIso,
  calculateProjectProgress,
  daysUntilIso,
  formatTaskRecurrenceLabel,
  getProjectActionStepIds,
  LIFE_AREAS,
  TASK_RECURRENCE_OPTIONS,
  toLocalIsoDate,
} from '../../core/osEngine';
import {
  buildGoogleCalendarUrl,
  buildIcsCalendar,
  downloadIcsFile,
} from '../../core/calendarSync';
import {
  GYM_STATE_UPDATED_EVENT,
  GymTrainingState,
  readGymState,
} from '../../core/gymTraining';
import {
  applyRhythmAnchorToCue,
  buildRecalibratedPlan,
  buildVisionActionDraft,
  detectWholeLifeCollisions,
  FORMA_ANCHORS_UPDATED_EVENT,
  formatRhythmAnchorLabel,
  readTaskAnchorMap,
  RecoveryEnergyLevel,
  resolveTaskRhythmAnchor,
  RHYTHM_ANCHOR_OPTIONS,
  RhythmAnchor,
  stripRhythmAnchor,
  VisionActionDraft,
  WholeLifeCollision,
  writeTaskAnchor,
} from '../../core/todayMomentum';
import { validateEventTimeRange } from '../../core/osValidation';
import {
  AnimatedCheck,
  SlidingPillTabs,
  SpotlightCard,
  SpringProgressBar,
} from '../MotionPrimitives';
import { useAnimeStagger } from '../../lib/animeMotion';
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
  vault?: VaultEntry[];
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
  onBatchUpdateTaskDates?: (
    updates: Array<{ task: TaskItem; nextDueDate: string }>,
    toastMessage?: string
  ) => Promise<boolean>;
  onSetTaskStatus: (id: string, status: TaskStatus) => Promise<boolean>;
  onDeleteTask: (id: string) => Promise<boolean>;
  onCreateEvent: (input: Omit<OsCalendarEvent, 'id' | 'ownerId'>) => Promise<boolean>;
  onUpdateEvent: (next: OsCalendarEvent) => Promise<boolean>;
  onDeleteEvent: (id: string) => Promise<boolean>;
  canSyncGoogle?: boolean;
  canUseProFeatures?: boolean;
  onOpenBilling?: () => void;
  googleConnected?: boolean;
  googleNeedsReconnect?: boolean;
  syncingGoogle?: boolean;
  lastGoogleSyncAt?: string | null;
  onSyncGoogleCalendar?: () => void;
  onOpenAiEngine?: (engine: IntelligenceEngineId, prompt: string) => void;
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
  vault = [],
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
  onBatchUpdateTaskDates,
  onSetTaskStatus,
  onDeleteTask,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  canSyncGoogle = false,
  canUseProFeatures = true,
  onOpenBilling,
  googleConnected = false,
  googleNeedsReconnect = false,
  syncingGoogle = false,
  lastGoogleSyncAt = null,
  onSyncGoogleCalendar,
  onOpenAiEngine,
}: WorkViewProps) {
  const safeOwnerId = ownerId || 'preview';
  const todayIso = toLocalIsoDate();
  const quickTaskInputRef = useRef<HTMLInputElement>(null);
  const weekGridRef = useRef<HTMLDivElement>(null);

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
  const [quickTaskRecurrence, setQuickTaskRecurrence] = useState<TaskRecurrence>('none');
  const [quickTaskExam, setQuickTaskExam] = useState(false);
  const [quickTaskProject, setQuickTaskProject] = useState('');
  const [quickTaskAnchor, setQuickTaskAnchor] = useState<RhythmAnchor>('anytime');
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState('');
  const [editingDetailsTask, setEditingDetailsTask] = useState<TaskItem | null>(null);
  const [tEditTitle, setTEditTitle] = useState('');
  const [tEditDueDate, setTEditDueDate] = useState('');
  const [tEditPriority, setTEditPriority] = useState<TaskPriority>('normal');
  const [tEditDomain, setTEditDomain] = useState<DomainType>('life');
  const [tEditRecurrence, setTEditRecurrence] = useState<TaskRecurrence>('none');
  const [tEditProjectId, setTEditProjectId] = useState('');
  const [tEditIsExam, setTEditIsExam] = useState(false);
  const [tEditAnchor, setTEditAnchor] = useState<RhythmAnchor>('anytime');
  const [tEditNotes, setTEditNotes] = useState('');
  const [tEditSaving, setTEditSaving] = useState(false);
  const [rollingOverBusy, setRollingOverBusy] = useState(false);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ kind: 'project' | 'task'; id: string; title: string } | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Calendar state
  const [calMode, setCalMode] = useState<CalendarMode>('month');

  useAnimeStagger(weekGridRef, '[data-cal-week-card]', [calMode, activeTab], {
    y: 8,
    duration: 320,
    step: 32,
    startDelay: 30,
  });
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
  const [visionInput, setVisionInput] = useState('');
  const [visionDraft, setVisionDraft] = useState<VisionActionDraft | null>(null);
  const [visionBusy, setVisionBusy] = useState(false);
  const [visionSavedNotice, setVisionSavedNotice] = useState<string | null>(null);
  const [recalibrateOpen, setRecalibrateOpen] = useState(false);
  const [recalibratingBusy, setRecalibratingBusy] = useState(false);
  const [movingCollisionId, setMovingCollisionId] = useState<string | null>(null);
  const [gymBundle, setGymBundle] = useState<{ owner: string; state: GymTrainingState }>(() => ({
    owner: safeOwnerId,
    state: readGymState(safeOwnerId),
  }));

  useEffect(() => {
    const syncGym = () => {
      setGymBundle({ owner: safeOwnerId, state: readGymState(safeOwnerId) });
    };
    window.addEventListener(GYM_STATE_UPDATED_EVENT, syncGym);
    window.addEventListener('storage', syncGym);
    return () => {
      window.removeEventListener(GYM_STATE_UPDATED_EVENT, syncGym);
      window.removeEventListener('storage', syncGym);
    };
  }, [safeOwnerId]);

  const gymState = useMemo(
    () => (gymBundle.owner === safeOwnerId ? gymBundle.state : readGymState(safeOwnerId)),
    [gymBundle, safeOwnerId]
  );

  const wholeLifeCollisions = useMemo(
    () =>
      detectWholeLifeCollisions({
        events,
        gymState,
        gymEnabled: true,
        clients,
        contacts: vault.filter((v) => v.kind === 'contact'),
        todayIso,
      }),
    [events, gymState, clients, vault, todayIso]
  );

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
        ...(editingEvt?.googleEventId ? { googleEventId: editingEvt.googleEventId } : {}),
        ...(editingEvt?.syncSource ? { syncSource: editingEvt.syncSource } : {}),
        ...(editingEvt?.googleUpdatedAt ? { googleUpdatedAt: editingEvt.googleUpdatedAt } : {}),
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
        recurrence: quickTaskRecurrence,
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
      setQuickTaskRecurrence('none');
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

  const handleCycleTaskRecurrence = (task: TaskItem) => {
    const order: TaskRecurrence[] = ['none', 'daily', 'weekdays', 'weekly', 'monthly'];
    const curr = task.recurrence ?? 'none';
    const next = order[(order.indexOf(curr) + 1) % order.length];
    void onUpdateTask({ ...task, recurrence: next });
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

  const openEditTaskModal = (task: TaskItem) => {
    setEditingDetailsTask(task);
    setTEditTitle(task.title);
    setTEditDueDate(task.dueDate || '');
    setTEditPriority(task.priority);
    setTEditDomain(task.domain);
    setTEditRecurrence(task.recurrence ?? 'none');
    setTEditProjectId(task.projectId || '');
    setTEditIsExam(Boolean(task.isExam));
    setTEditAnchor(resolveTaskRhythmAnchor(task, taskAnchors));
    setTEditNotes(stripRhythmAnchor(task.notes));
  };

  const handleSaveTaskDetails = async () => {
    if (!editingDetailsTask || tEditSaving) return;
    const cleanTitle = tEditTitle.trim();
    if (!cleanTitle) return;
    setTEditSaving(true);
    try {
      const cleanNotes = stripRhythmAnchor(tEditNotes);
      const nextNotes =
        tEditAnchor === 'anytime'
          ? cleanNotes
          : cleanNotes
          ? `${formatRhythmAnchorLabel(tEditAnchor)} · ${cleanNotes}`
          : formatRhythmAnchorLabel(tEditAnchor);
      const nextAreaId =
        tEditDomain === 'agency'
          ? 'business_agency'
          : tEditDomain === 'student'
          ? 'studies'
          : editingDetailsTask.areaId === 'business_agency' || editingDetailsTask.areaId === 'studies'
          ? 'personal_dev'
          : editingDetailsTask.areaId;
      const ok = await onUpdateTask({
        ...editingDetailsTask,
        title: cleanTitle,
        dueDate: tEditDueDate,
        priority: tEditPriority,
        domain: tEditDomain,
        areaId: nextAreaId,
        recurrence: tEditRecurrence,
        projectId: tEditProjectId,
        isExam: tEditIsExam,
        notes: nextNotes,
      });
      if (ok) {
        const nextMap = writeTaskAnchor(safeOwnerId, editingDetailsTask.id, tEditAnchor);
        setTaskAnchorBundle({ owner: safeOwnerId, map: nextMap });
        setEditingDetailsTask(null);
      }
    } finally {
      setTEditSaving(false);
    }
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

  const overdueTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'done' && Boolean(t.dueDate) && t.dueDate < todayIso),
    [tasks, todayIso]
  );
  const overdueCount = overdueTasks.length;

  const handleMoveOverdueToToday = async () => {
    if (overdueTasks.length === 0 || rollingOverBusy) return;
    setRollingOverBusy(true);
    try {
      await Promise.all(
        overdueTasks.map((t) => onUpdateTask({ ...t, dueDate: todayIso }))
      );
      setTaskQuickFilter('today');
    } finally {
      setRollingOverBusy(false);
    }
  };

  const handleRecalibrateEarlier = async (energyLevel: RecoveryEnergyLevel) => {
    if (recalibratingBusy) return;
    const plan = buildRecalibratedPlan({ tasks, energyLevel, todayIso });
    if (plan.taskUpdates.length === 0) return;
    setRecalibratingBusy(true);
    try {
      if (onBatchUpdateTaskDates) {
        await onBatchUpdateTaskDates(plan.taskUpdates, plan.summary);
      } else {
        await Promise.all(
          plan.taskUpdates.map(({ task, nextDueDate }) =>
            onUpdateTask({ ...task, dueDate: nextDueDate })
          )
        );
      }
      setRecalibrateOpen(false);
      setTaskQuickFilter('all');
    } finally {
      setRecalibratingBusy(false);
    }
  };

  const handlePreviewVision = () => {
    const clean = visionInput.trim();
    if (!clean) return;
    setVisionSavedNotice(null);
    setVisionDraft(buildVisionActionDraft({ vision: clean, todayIso }));
  };

  const handleCommitVisionDraft = async (includeFocusBlock: boolean) => {
    if (!visionDraft || visionBusy) return;
    setVisionBusy(true);
    try {
      const projOk = await onCreateProject(visionDraft.project);
      if (!projOk) return;
      await Promise.all(
        visionDraft.tasks.map((t) =>
          onCreateTask({
            title: t.title,
            domain: t.domain,
            status: 'todo',
            priority: t.priority,
            dueDate: t.dueDate,
            areaId: visionDraft.project.areaId,
            isExam: false,
            notes: t.notes,
          })
        )
      );
      if (includeFocusBlock) {
        await onCreateEvent({
          title: visionDraft.focusBlock.title,
          notes: visionDraft.focusBlock.notes,
          kind: 'event',
          domain: visionDraft.focusBlock.domain,
          date: visionDraft.focusBlock.date,
          allDay: false,
          startTime: visionDraft.focusBlock.startTime,
          endTime: visionDraft.focusBlock.endTime,
        });
      }
      setVisionSavedNotice(
        includeFocusBlock
          ? `Created "${visionDraft.project.title}", 5 starter tasks, and blocked 45m today.`
          : `Created "${visionDraft.project.title}" with 4 milestones and 5 starter tasks.`
      );
      setVisionInput('');
      setVisionDraft(null);
    } finally {
      setVisionBusy(false);
    }
  };

  const handleShiftCollisionEvent = async (collision: WholeLifeCollision) => {
    if (!collision.eventId || movingCollisionId) return;
    const evt = events.find((e) => e.id === collision.eventId);
    if (!evt) return;
    setMovingCollisionId(collision.id);
    try {
      await onUpdateEvent({ ...evt, date: collision.suggestedDate });
    } finally {
      setMovingCollisionId(null);
    }
  };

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
            {/* Engine C: Single-Line Vision-to-Action Bridge */}
            <SpotlightCard className="rounded-2xl p-4 sm:p-5 mb-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <Input
                  value={visionInput}
                  onChange={(e) => setVisionInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handlePreviewVision()}
                  placeholder="Turn a vision into action — e.g. Launch my freelance studio…"
                  aria-label="Turn a vision into action"
                  className="flex-1 bg-canvas"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    onClick={handlePreviewVision}
                    disabled={!visionInput.trim()}
                    className="h-10 px-4"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Draft plan
                  </Button>
                  {onOpenAiEngine && visionInput.trim() && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        onOpenAiEngine(
                          'project_execution',
                          `Turn this vision into a structured project with milestones, starter tasks, and a calendar focus block: "${visionInput.trim()}"`
                        )
                      }
                      className="h-10 px-3.5"
                    >
                      AI expand
                    </Button>
                  )}
                </div>
              </div>

              {visionSavedNotice && (
                <p className="text-xs font-medium" style={{ color: 'var(--forma-emerald)' }}>
                  {visionSavedNotice}
                </p>
              )}

              {visionDraft && (
                <div className="pt-3 border-t border-rule space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                        Vision-to-Action Preview · {visionDraft.project.quarter}
                      </p>
                      <p className="text-sm font-semibold text-ink mt-0.5">
                        {visionDraft.project.title}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVisionDraft(null)}
                      className="text-xs text-ink-muted hover:text-ink self-start cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-canvas border border-rule p-3 space-y-1">
                      <p className="font-medium text-ink-muted">4 Milestones</p>
                      {(visionDraft.project.actionSteps ?? []).map((step, i) => (
                        <p key={i} className="text-ink truncate">
                          {i + 1}. {step}
                        </p>
                      ))}
                    </div>
                    <div className="rounded-xl bg-canvas border border-rule p-3 space-y-1">
                      <p className="font-medium text-ink-muted">
                        5 Starter Tasks + 45m Block ({visionDraft.focusBlock.startTime}–{visionDraft.focusBlock.endTime})
                      </p>
                      {visionDraft.tasks.map((t, i) => (
                        <p key={i} className="text-ink truncate">
                          · {t.title} ({t.dueDate === todayIso ? 'Today' : t.dueDate.slice(5)})
                        </p>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      disabled={visionBusy}
                      onClick={() => void handleCommitVisionDraft(true)}
                      className="min-h-[36px] px-3.5 text-xs"
                    >
                      {visionBusy ? 'Saving…' : 'Create Project, 5 Tasks & Block 45m Today'}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={visionBusy}
                      onClick={() => void handleCommitVisionDraft(false)}
                      className="min-h-[36px] px-3.5 text-xs"
                    >
                      Save Project & 5 Tasks
                    </Button>
                  </div>
                </div>
              )}
            </SpotlightCard>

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
              <div className="flex flex-wrap items-center gap-2">
                {onOpenAiEngine && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      onOpenAiEngine(
                        'project_execution',
                        'Break my active or stalled projects into concrete next action steps and dates.'
                      )
                    }
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Break down with AI
                  </Button>
                )}
                <Button onClick={() => setProjectModalOpen(true)}>
                  <Plus className="w-3.5 h-3.5" />
                  New Project / Goal
                </Button>
              </div>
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
                  const rawProgress = calculateProjectProgress(proj, tasks);
                  const progress = rawProgress ?? 0;
                  const stepIds = getProjectActionStepIds(proj);
                  const linkedTasksCount = linkedTasksCountByProject.get(proj.id) ?? 0;
                  const dLeft = daysUntilIso(proj.dueDate, todayIso);
                  return (
                    <div key={proj.id}>
                      <SpotlightCard
                        hoverLift
                        className={cn(
                          'rounded-2xl p-5 sm:p-6 h-full flex flex-col justify-between gap-4',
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
                              {rawProgress === null ? (
                                <span className="h-11 w-11 rounded-full border border-rule bg-canvas inline-flex items-center justify-center font-mono text-xs text-ink-muted shrink-0" title="No steps or linked tasks yet">
                                  —
                                </span>
                              ) : (
                                <MiniRing percent={progress} size={44} stroke={4} />
                              )}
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
                              <span className="tabular-nums font-medium text-ink">
                                {rawProgress === null ? 'No steps yet' : `${progress}%`}
                              </span>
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
                              <span className={cn('ml-1', dLeft < 0 ? 'text-ink-secondary font-medium' : '')}>
                                ({dLeft < 0 ? `${Math.abs(dLeft)}d earlier` : dLeft === 0 ? 'Today' : `${dLeft}d left`})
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
            <SpotlightCard className="rounded-2xl p-5 sm:p-6">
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
                <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setTaskOptionsOpen((v) => !v)}
                    aria-expanded={taskOptionsOpen}
                    className="h-11 sm:h-10 px-3.5 justify-center"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Options
                  </Button>
                  <Button onClick={() => void handleAddTask()} disabled={!quickTaskTitle.trim() || taskSaving} className="h-11 sm:h-10 justify-center">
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
                    <div className="mt-3 pt-3 border-t border-rule grid grid-cols-2 sm:grid-cols-5 gap-2.5">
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
                        className="col-span-2 sm:col-span-1"
                      />
                      <TactileSelect
                        value={quickTaskRecurrence}
                        onValueChange={(next) => setQuickTaskRecurrence(next as TaskRecurrence)}
                        ariaLabel="Task repeat cadence"
                        options={TASK_RECURRENCE_OPTIONS.map((opt) => ({
                          value: opt.id,
                          label: opt.id === 'none' ? 'No repeat' : `Repeats ${opt.shortLabel}`,
                        }))}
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
                      <div className="col-span-2 sm:col-span-5 pt-1 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
                        <div className="grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-1.5 w-full sm:w-auto">
                          <span className="col-span-4 sm:col-span-1 text-[11px] font-medium text-ink-muted sm:mr-1">When:</span>
                          {RHYTHM_ANCHOR_OPTIONS.map((opt) => {
                            const active = quickTaskAnchor === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setQuickTaskAnchor(opt.id)}
                                aria-pressed={active}
                                className={cn(
                                  'min-h-[36px] sm:min-h-[30px] px-1.5 sm:px-2.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer text-center',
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
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 min-w-0">
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="relative flex-1 sm:flex-initial">
                      <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        value={taskSearch}
                        onChange={(e) => setTaskSearch(e.target.value)}
                        placeholder="Search tasks…"
                        className="h-10 sm:h-9 pl-8 w-full sm:w-52 text-xs"
                        aria-label="Search tasks"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setTaskFiltersOpen((v) => !v)}
                      className={cn(
                        'h-10 sm:h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors',
                        taskFiltersOpen || activeAdvancedFilterCount > 0
                          ? 'bg-accent text-accent-ink border-accent'
                          : 'bg-surface text-ink-secondary border-rule hover:text-ink'
                      )}
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      Filters{activeAdvancedFilterCount > 0 ? ` (${activeAdvancedFilterCount})` : ''}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 w-full sm:w-auto">
                    <div className="max-w-full overflow-x-auto forma-scroll">
                      <SlidingPillTabs
                        layoutId="forma-task-quickfilter"
                        size="sm"
                        className="flex-nowrap"
                        value={taskQuickFilter}
                        onChange={setTaskQuickFilter}
                        options={[
                          { id: 'all', label: 'All' },
                          { id: 'today', label: 'Today' },
                          { id: 'overdue', label: 'Earlier', badge: overdueCount > 0 ? overdueCount : undefined },
                          { id: 'exams', label: 'Exams' },
                        ]}
                      />
                    </div>
                    <SlidingPillTabs
                      layoutId="forma-task-layout-pill-mobile"
                      size="sm"
                      className="lg:hidden shrink-0"
                      value={taskLayout}
                      onChange={setTaskLayout}
                      options={[
                        { id: 'list', label: 'List', icon: ListTodo },
                        { id: 'board', label: 'Board', icon: Columns3 },
                      ]}
                    />
                  </div>
                </div>

                <div className="hidden lg:flex items-center gap-2 shrink-0">
                  {onOpenAiEngine && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        onOpenAiEngine(
                          'adaptive_planning',
                          'Replan my earlier and upcoming tasks realistically across this week.'
                        )
                      }
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Replan week
                    </Button>
                  )}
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
                    <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 pt-1">
                      {taskLayout === 'list' && (
                        <TactileSelect
                          size="sm"
                          className="w-full sm:w-auto sm:min-w-[136px]"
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
                        className="w-full sm:w-auto sm:min-w-[132px]"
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
                        className="w-full sm:w-auto sm:min-w-[144px]"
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

              {taskQuickFilter === 'overdue' && overdueTasks.length > 0 && (
                <SpotlightCard className="rounded-2xl p-4 sm:px-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-ink">
                        {overdueTasks.length} earlier {overdueTasks.length === 1 ? 'task needs' : 'tasks need'} a home
                      </p>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Recalibrate tomorrow around your current energy or bring them cleanly into today.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        onClick={() => setRecalibrateOpen((v) => !v)}
                        className="h-9"
                      >
                        Recalibrate
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={rollingOverBusy}
                        onClick={() => void handleMoveOverdueToToday()}
                        className="h-9"
                      >
                        {rollingOverBusy ? 'Moving…' : `Move ${overdueTasks.length} to Today`}
                      </Button>
                    </div>
                  </div>
                  {recalibrateOpen && (
                    <div className="pt-3 border-t border-rule flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <p className="text-xs text-ink-secondary">
                        Pick your current energy level to auto-rebuild tomorrow (Low 1 · Medium 2 · High 3):
                      </p>
                      <div className="grid grid-cols-3 gap-1.5 shrink-0">
                        {(['low', 'medium', 'high'] as const).map((lvl) => (
                          <Button
                            key={lvl}
                            variant="outline"
                            size="sm"
                            disabled={recalibratingBusy}
                            onClick={() => void handleRecalibrateEarlier(lvl)}
                            className="h-8 px-3 text-xs capitalize"
                          >
                            {lvl}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                </SpotlightCard>
              )}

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
                            className="min-h-[40px] rounded-lg px-4"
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
                            className="min-h-[40px] rounded-lg px-4"
                            onClick={() => quickTaskInputRef.current?.focus()}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add a task
                          </Button>
                        )
                      }
                    />
                  ) : (
                    <SpotlightCard className="rounded-2xl divide-y divide-rule overflow-hidden">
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
                                        'text-sm font-medium transition-colors line-clamp-2 sm:truncate',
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
                                        ? 'border-rule-strong bg-accent-soft text-ink'
                                        : 'border-rule bg-canvas text-ink-muted hover:text-ink'
                                    )}
                                  >
                                    {formatRhythmAnchorLabel(taskAnchor)}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCycleTaskRecurrence(t)}
                                    title="Cycle repeat schedule"
                                    aria-label={`Repeat schedule for ${t.title}: ${formatTaskRecurrenceLabel(t.recurrence)}`}
                                    className={cn(
                                      'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer',
                                      t.recurrence && t.recurrence !== 'none'
                                        ? 'border-rule-strong bg-surface-elevated text-ink'
                                        : 'border-rule bg-canvas text-ink-muted hover:text-ink'
                                    )}
                                  >
                                    <Repeat className="w-2.5 h-2.5" />
                                    {formatTaskRecurrenceLabel(t.recurrence)}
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
                                      <span className={cn(isOverdue && 'text-ink-secondary font-medium')}>
                                        {t.dueDate}
                                        {isOverdue ? ' (Earlier)' : ''}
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
                                className="h-8 w-8 text-ink-muted hover:text-ink"
                                aria-label={`Edit details for ${t.title}`}
                                onClick={() => openEditTaskModal(t)}
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                              </Button>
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
                          'rounded-2xl border p-4 sm:p-5 min-h-[260px] transition-colors flex flex-col gap-3',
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
                          <p className="text-xs text-ink-muted text-center py-8 border border-rule rounded-xl">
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
                                  className="rounded-xl border border-rule bg-surface p-3.5 cursor-grab active:cursor-grabbing space-y-2.5 transition-colors hover:border-rule-strong"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openEditTaskModal(t)}
                                      className={cn(
                                        'text-left text-xs font-medium leading-snug hover:underline cursor-pointer min-w-0 flex-1',
                                        t.status === 'done' ? 'line-through text-ink-muted' : 'text-ink'
                                      )}
                                    >
                                      {t.title}
                                    </button>
                                    <div className="flex items-center gap-0.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => openEditTaskModal(t)}
                                        aria-label={`Edit details for ${t.title}`}
                                        className="w-7 h-7 rounded-full flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
                                      >
                                        <SlidersHorizontal className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDelete({ kind: 'task', id: t.id, title: t.title })}
                                        aria-label={`Delete ${t.title}`}
                                        className="w-7 h-7 rounded-full flex items-center justify-center text-ink-muted hover:text-danger cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-[11px] text-ink-muted capitalize truncate tabular-nums">
                                      {t.priority} · {t.domain}
                                      {cardAnchor !== 'anytime' ? ` · ${formatRhythmAnchorLabel(cardAnchor)}` : ''}
                                      {t.recurrence && t.recurrence !== 'none'
                                        ? ` · ${formatTaskRecurrenceLabel(t.recurrence)}`
                                        : ''}
                                      {t.dueDate && (
                                        <span className={cn(isOverdue && 'text-ink-secondary font-medium')}>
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
          <div className="space-y-5 sm:space-y-6">
            <div data-tour="work-calendar" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center justify-between sm:justify-start gap-2 w-full lg:w-auto">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 sm:flex-initial">
                  <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={() => shiftAnchor(-1)} aria-label="Previous period">
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <h2 className="font-display text-base sm:text-lg font-semibold text-ink flex-1 sm:flex-initial sm:min-w-[180px] text-center truncate tabular-nums">
                    {headerTitle}
                  </h2>
                  <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={() => shiftAnchor(1)} aria-label="Next period">
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
                <Button variant="outline" size="sm" className="h-10 px-3 shrink-0" onClick={() => setCalAnchor(todayIso)}>
                  Today
                </Button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
                <SlidingPillTabs
                  layoutId="forma-cal-mode-pill"
                  size="sm"
                  className="w-full sm:w-auto grid grid-cols-4 sm:inline-flex [&>button]:justify-center"
                  value={calMode}
                  onChange={setCalMode}
                  options={[
                    { id: 'month', label: 'Month' },
                    { id: 'week', label: 'Week' },
                    { id: 'day', label: 'Day' },
                    { id: 'agenda', label: 'Agenda' },
                  ]}
                />
                <div className="flex flex-wrap items-center gap-2">
                  {onSyncGoogleCalendar && (
                    <Button
                      variant="outline"
                      className="h-10 justify-center"
                      disabled={syncingGoogle}
                      onClick={
                        canSyncGoogle && !canUseProFeatures && onOpenBilling
                          ? onOpenBilling
                          : onSyncGoogleCalendar
                      }
                      title={
                        !canSyncGoogle
                          ? 'Sign in with Google to enable live two-way sync'
                          : !canUseProFeatures
                          ? 'Upgrade to FORMA Pro ($9/mo or $79/yr) for live two-way Google Calendar sync'
                          : lastGoogleSyncAt
                          ? `Last synced at ${lastGoogleSyncAt}`
                          : 'Sync events both ways with Google Calendar'
                      }
                    >
                      <RefreshCw className={cn('w-3.5 h-3.5', syncingGoogle && 'animate-spin')} />
                      <span>
                        {canSyncGoogle && !canUseProFeatures
                          ? 'Google Sync · Pro'
                          : syncingGoogle
                          ? 'Syncing…'
                          : googleNeedsReconnect
                          ? 'Reconnect Google'
                          : googleConnected
                          ? 'Sync Google'
                          : 'Google Sync'}
                      </span>
                    </Button>
                  )}
                  {onOpenAiEngine && (
                    <Button
                      variant="outline"
                      className="h-10 justify-center"
                      onClick={() =>
                        onOpenAiEngine(
                          'adaptive_planning',
                          'Replan my week around open calendar slots, deadlines, and priority tasks.'
                        )
                      }
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Replan week
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    className="h-10 justify-center"
                    onClick={() => {
                      const ics = buildIcsCalendar(events, tasks);
                      downloadIcsFile(`forma-schedule-${todayIso}.ics`, ics);
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export .ics
                  </Button>
                  <Button className="h-10 justify-center" onClick={() => openNewEventModal(calAnchor)}>
                    <Plus className="w-3.5 h-3.5" />
                    New Event
                  </Button>
                </div>
              </div>
            </div>

              {wholeLifeCollisions.length > 0 && (
                <SpotlightCard className="rounded-2xl p-4 sm:px-5 space-y-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                    Whole-Life Collision Guard
                  </p>
                  {wholeLifeCollisions.slice(0, 2).map((col) => (
                    <div
                      key={col.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-rule first:border-t-0 first:pt-0"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-ink">{col.headline}</p>
                        <p className="text-xs text-ink-muted mt-0.5">{col.detail}</p>
                      </div>
                      {col.eventId && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={movingCollisionId === col.id}
                          onClick={() => void handleShiftCollisionEvent(col)}
                          className="h-8 px-3 text-xs shrink-0 self-start sm:self-center"
                        >
                          {movingCollisionId === col.id
                            ? 'Shifting…'
                            : `Move block to ${col.suggestedDate.slice(5)}`}
                        </Button>
                      )}
                    </div>
                  ))}
                </SpotlightCard>
              )}

              <div>
                {calMode === 'month' && (
                  <div className="space-y-5 sm:space-y-6">
                    <SpotlightCard className="rounded-2xl p-2.5 sm:p-6">
                      <div className="grid grid-cols-7 gap-1">
                        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                          <div key={d} className="pb-1.5 sm:pb-2 text-center text-[11px] sm:text-xs font-medium text-ink-muted">
                            <span className="sm:hidden">{d.slice(0, 1)}</span>
                            <span className="hidden sm:inline">{d}</span>
                          </div>
                        ))}
                        {monthGrid.map((cell) => {
                          const { dayEvts, dayTasks, dayHabits } = itemsForDate(cell.iso);
                          const isToday = cell.iso === todayIso;
                          const isSelected = selectedDayIso === cell.iso;
                          const totalItems = dayEvts.length + dayTasks.length;
                          return (
                            <div
                              key={cell.iso}
                              role="button"
                              tabIndex={0}
                              aria-label={`${cell.iso}: ${dayEvts.length} events, ${dayTasks.length} tasks, ${dayHabits.length} habits`}
                              onClick={() => setSelectedDayIso(cell.iso === selectedDayIso ? null : cell.iso)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedDayIso(cell.iso === selectedDayIso ? null : cell.iso);
                                }
                              }}
                              className={cn(
                                'min-h-[58px] sm:min-h-[92px] rounded-xl sm:rounded-2xl border p-1 sm:p-2 flex flex-col items-center sm:items-stretch gap-1 transition-colors cursor-pointer min-w-0',
                                cell.inMonth ? 'bg-canvas border-rule hover:border-rule-strong' : 'bg-surface-elevated border-transparent opacity-50',
                                isToday && 'ring-1 ring-accent',
                                isSelected && 'bg-surface border-accent'
                              )}
                            >
                              <div className="flex items-center justify-center sm:justify-between w-full">
                                <span
                                  className={cn(
                                    'font-mono text-[11px] tabular-nums w-5 h-5 sm:w-auto sm:h-auto inline-flex items-center justify-center rounded-full',
                                    isToday ? 'font-bold bg-accent text-accent-ink sm:bg-transparent sm:text-ink' : 'text-ink-muted'
                                  )}
                                >
                                  {Number(cell.iso.slice(8))}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openNewEventModal(cell.iso);
                                  }}
                                  aria-label={`Add event on ${cell.iso}`}
                                  className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {/* Mobile compact indicator dots + count */}
                              {(totalItems > 0 || dayHabits.length > 0) && (
                                <div className="sm:hidden mt-auto flex flex-wrap items-center justify-center gap-0.5 pb-0.5">
                                  {dayEvts.slice(0, 2).map((evt) => (
                                    <span key={evt.id} className="w-1.5 h-1.5 rounded-full bg-accent" />
                                  ))}
                                  {dayTasks.slice(0, 2).map((t) => (
                                    <span
                                      key={t.id}
                                      className={cn(
                                        'w-1.5 h-1.5 rounded-full border',
                                        t.status === 'done'
                                          ? 'border-ink-muted/40 bg-ink-muted/40'
                                          : 'border-ink bg-surface'
                                      )}
                                    />
                                  ))}
                                  {dayHabits.length > 0 && (
                                    <span
                                      className="w-1.5 h-1.5 rounded-full"
                                      style={{ backgroundColor: 'var(--forma-emerald)' }}
                                    />
                                  )}
                                  {totalItems > 4 && (
                                    <span className="font-mono text-[8px] leading-none text-ink-muted">
                                      +{totalItems - 4}
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* Desktop rich pills */}
                              {dayEvts.slice(0, 2).map((evt) => (
                                <button
                                  key={evt.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditEventModal(evt);
                                  }}
                                  className="hidden sm:block w-full text-left px-2 py-0.5 rounded-md bg-accent text-accent-ink text-[10px] truncate cursor-pointer"
                                >
                                  {evt.startTime ? `${evt.startTime} ` : ''}
                                  {evt.title}
                                </button>
                              ))}
                              {dayTasks.slice(0, 2).map((t) => (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditTaskModal(t);
                                  }}
                                  className={cn(
                                    'hidden sm:block w-full text-left px-2 py-0.5 rounded-md bg-surface border border-rule text-[10px] truncate cursor-pointer hover:border-rule-strong transition-colors',
                                    t.status === 'done' ? 'line-through text-ink-muted' : 'text-ink'
                                  )}
                                >
                                  {t.isExam ? 'Exam: ' : ''}
                                  {t.title}
                                </button>
                              ))}
                              {dayHabits.length > 0 && (
                                <span className="hidden sm:inline mt-auto font-mono text-[9px] text-ink-muted">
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
                            <SpotlightCard className="rounded-2xl p-4 sm:p-6 space-y-3">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-ink-muted">Day Detail</p>
                                  <h3 className="font-display text-base sm:text-lg font-semibold text-ink">
                                    {new Date(`${selectedDayIso}T12:00:00`).toLocaleDateString('en-US', {
                                      weekday: 'long',
                                      month: 'long',
                                      day: 'numeric',
                                      year: 'numeric',
                                    })}
                                  </h3>
                                </div>
                                <div className="flex items-center justify-between sm:justify-end gap-2">
                                  <Button size="sm" onClick={() => openNewEventModal(selectedDayIso)}>
                                    <Plus className="w-3.5 h-3.5" />
                                    Schedule Here
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-9 w-9"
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
                                      <div key={tk.id} className="flex items-center justify-between gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => void onSetTaskStatus(tk.id, tk.status === 'done' ? 'todo' : 'done')}
                                          aria-label={`Toggle ${tk.title}`}
                                          className="flex items-center gap-2 min-w-0 flex-1 text-left py-1 rounded-lg hover:bg-surface px-1.5 -mx-1.5 transition-colors cursor-pointer"
                                        >
                                          <span
                                            className={cn(
                                              'w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors',
                                              tk.status === 'done'
                                                ? 'bg-accent border-accent text-accent-ink'
                                                : 'border-rule-strong'
                                            )}
                                          >
                                            {tk.status === 'done' && <AnimatedCheck checked className="w-2.5 h-2.5" />}
                                          </span>
                                          <span className={cn('truncate', tk.status === 'done' ? 'line-through text-ink-muted' : 'text-ink')}>
                                            {tk.isExam ? 'Exam: ' : ''}
                                            {tk.title}
                                          </span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => openEditTaskModal(tk)}
                                          aria-label={`Edit details for ${tk.title}`}
                                          className="w-6 h-6 rounded-full flex items-center justify-center text-ink-muted hover:text-ink shrink-0 cursor-pointer"
                                        >
                                          <SlidersHorizontal className="w-3 h-3" />
                                        </button>
                                      </div>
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
                  <div ref={weekGridRef} className="grid grid-cols-1 md:grid-cols-7 gap-3">
                    {weekDays.map((iso) => {
                      const { dayEvts, dayTasks, dayHabits } = itemsForDate(iso);
                      return (
                        <div key={iso} data-cal-week-card="">
                          <SpotlightCard className="rounded-2xl p-4 flex flex-col gap-2 h-full">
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
                            <div key={t.id} className="rounded-xl bg-canvas border border-rule p-2 text-[11px] flex items-start gap-2">
                              <button
                                type="button"
                                onClick={() => void onSetTaskStatus(t.id, t.status === 'done' ? 'todo' : 'done')}
                                aria-label={`Toggle ${t.title}`}
                                className={cn(
                                  'mt-0.5 w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition-colors',
                                  t.status === 'done'
                                    ? 'bg-accent border-accent text-accent-ink'
                                    : 'border-rule-strong hover:border-ink'
                                )}
                              >
                                {t.status === 'done' && <AnimatedCheck checked className="w-2.5 h-2.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditTaskModal(t)}
                                className="min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <p className={cn('truncate', t.status === 'done' ? 'line-through text-ink-muted' : 'text-ink')}>
                                  {t.title}
                                </p>
                                <p className="text-[10px] text-ink-muted capitalize">{t.isExam ? 'Exam' : t.priority}</p>
                              </button>
                            </div>
                          ))}
                          {dayHabits.length > 0 && (
                            <p className="text-[11px] text-ink-muted mt-auto tabular-nums">{dayHabits.length} habit{dayHabits.length === 1 ? '' : 's'} logged</p>
                          )}
                          </SpotlightCard>
                        </div>
                      );
                    })}
                  </div>
                )}

                {calMode === 'day' && (
                  <SpotlightCard className="rounded-2xl p-5 sm:p-6 space-y-4">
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
                                className="min-h-[40px] rounded-lg px-4"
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
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => void onSetTaskStatus(t.id, t.status === 'done' ? 'todo' : 'done')}
                                  aria-label={`Toggle ${t.title}`}
                                  className={cn(
                                    'w-5 h-5 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition-colors',
                                    t.status === 'done'
                                      ? 'bg-accent border-accent text-accent-ink'
                                      : 'border-rule-strong hover:border-ink'
                                  )}
                                >
                                  {t.status === 'done' && <AnimatedCheck checked className="w-3 h-3" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditTaskModal(t)}
                                  className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <p className={cn('text-sm font-medium truncate', t.status === 'done' ? 'line-through text-ink-muted' : 'text-ink')}>
                                    {t.title}
                                  </p>
                                  <p className="text-xs text-ink-muted capitalize">
                                    {t.isExam ? 'Exam' : 'Task'} · {t.priority}
                                  </p>
                                </button>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-xs text-ink-muted tabular-nums capitalize">{t.dueTime || t.status}</span>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-ink-muted hover:text-ink"
                                  aria-label={`Edit details for ${t.title}`}
                                  onClick={() => openEditTaskModal(t)}
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                </Button>
                              </div>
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
                          className="min-h-[40px] rounded-lg px-4"
                          onClick={() => openNewEventModal(calAnchor)}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Schedule event
                        </Button>
                      }
                    />
                  ) : (
                    <SpotlightCard className="rounded-2xl divide-y divide-rule overflow-hidden">
                      {[...events]
                        .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || '').localeCompare(b.startTime || ''))
                        .map((e) => (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => openEditEventModal(e)}
                            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-canvas transition-colors cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-medium text-ink truncate">{e.title}</p>
                                {e.googleEventId && (
                                  <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-rule text-ink-muted">
                                    Google
                                  </span>
                                )}
                              </div>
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
            <div className="space-y-1.5">
              <Label htmlFor="proj-title">Title</Label>
              <Input
                id="proj-title"
                value={pTitle}
                onChange={(e) => setPTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleAddProject()}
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
            <DialogDescription>
              {editingEvt?.googleEventId
                ? 'Synced with Google Calendar. Save edits locally and sync to update remotely.'
                : 'Add time-blocked sessions, classes, deadlines, or reviews.'}
            </DialogDescription>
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <Label htmlFor="evt-date">Date</Label>
                <Input id="evt-date" type="date" value={eDate} onChange={(e) => setEDate(e.target.value)} className="mt-1" />
              </div>
              <div className="grid grid-cols-2 gap-2 items-end">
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

          <DialogFooter className="mt-5 flex-wrap gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {editingEvt && (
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
              )}
              {eTitle.trim() && (
                <a
                  href={buildGoogleCalendarUrl({
                    title: eTitle.trim(),
                    date: eDate,
                    allDay: eAllDay,
                    startTime: eStart,
                    endTime: eEnd,
                    notes: eNotes.trim(),
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-rule bg-canvas text-xs font-medium text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Google Calendar
                </a>
              )}
            </div>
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

      {/* Edit Task Details Modal */}
      <Dialog
        open={Boolean(editingDetailsTask)}
        onOpenChange={(open) => {
          if (!open && !tEditSaving) setEditingDetailsTask(null);
        }}
      >
        <DialogContent className="p-6 md:p-7">
          <DialogHeader>
            <DialogTitle>Edit Task</DialogTitle>
            <DialogDescription>Refine scheduling, priority, repeat rhythm, or context notes.</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 mt-3">
            <div>
              <Label htmlFor="edit-task-title">Title</Label>
              <Input
                id="edit-task-title"
                value={tEditTitle}
                onChange={(e) => setTEditTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSaveTaskDetails();
                }}
                className="mt-1"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="edit-task-due">Due Date</Label>
                  <button
                    type="button"
                    onClick={() => setTEditDueDate(todayIso)}
                    className="text-[11px] font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer"
                  >
                    Set Today
                  </button>
                </div>
                <Input
                  id="edit-task-due"
                  type="date"
                  value={tEditDueDate}
                  onChange={(e) => setTEditDueDate(e.target.value)}
                  className="mt-1"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 items-end">
                <div>
                  <Label className="block mb-1">Priority</Label>
                  <TactileSelect
                    value={tEditPriority}
                    onValueChange={(next) => setTEditPriority(next as TaskPriority)}
                    ariaLabel="Edit task priority"
                    options={[
                      { value: 'now', label: 'Now' },
                      { value: 'high', label: 'High' },
                      { value: 'normal', label: 'Normal' },
                      { value: 'quick', label: 'Quick' },
                    ]}
                  />
                </div>
                <div>
                  <Label className="block mb-1">Domain</Label>
                  <TactileSelect
                    value={tEditDomain}
                    onValueChange={(next) => setTEditDomain(next as DomainType)}
                    ariaLabel="Edit task domain"
                    options={[
                      { value: 'life', label: 'Life' },
                      { value: 'student', label: 'Academics' },
                      { value: 'agency', label: 'Agency' },
                    ]}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <TactileSelect
                value={tEditRecurrence}
                onValueChange={(next) => setTEditRecurrence(next as TaskRecurrence)}
                ariaLabel="Edit task repeat cadence"
                options={TASK_RECURRENCE_OPTIONS.map((opt) => ({
                  value: opt.id,
                  label: opt.id === 'none' ? 'No repeat' : `Repeats ${opt.shortLabel}`,
                }))}
              />
              <TactileSelect
                value={tEditProjectId}
                onValueChange={setTEditProjectId}
                ariaLabel="Edit linked project"
                options={[
                  { value: '', label: 'No project' },
                  ...projects.map((p) => ({ value: p.id, label: p.title })),
                ]}
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
              <div className="grid grid-cols-4 sm:flex items-center gap-1.5">
                {RHYTHM_ANCHOR_OPTIONS.map((opt) => {
                  const active = tEditAnchor === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTEditAnchor(opt.id)}
                      aria-pressed={active}
                      className={cn(
                        'min-h-[34px] px-2 rounded-md border text-[11px] font-medium transition-colors cursor-pointer text-center',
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
                aria-checked={tEditIsExam}
                onClick={() => setTEditIsExam((v) => !v)}
                className="inline-flex items-center gap-2 min-h-[34px] text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
              >
                <span
                  className={cn(
                    'w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                    tEditIsExam
                      ? 'bg-accent border-accent text-accent-ink'
                      : 'bg-canvas border-rule-strong'
                  )}
                >
                  <AnimatedCheck checked={tEditIsExam} className="w-2.5 h-2.5" />
                </span>
                Mark as Exam
              </button>
            </div>

            <div>
              <Label htmlFor="edit-task-notes">Notes</Label>
              <Textarea
                id="edit-task-notes"
                value={tEditNotes}
                onChange={(e) => setTEditNotes(e.target.value)}
                placeholder="Context, links, or next detail…"
                rows={3}
                className="mt-1"
              />
            </div>
          </div>

          <DialogFooter className="mt-5">
            <Button variant="ghost" onClick={() => setEditingDetailsTask(null)} disabled={tEditSaving}>
              Cancel
            </Button>
            <Button onClick={() => void handleSaveTaskDetails()} disabled={!tEditTitle.trim() || tEditSaving}>
              {tEditSaving ? 'Saving…' : 'Save Changes'}
            </Button>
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
