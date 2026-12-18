import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Flame,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  CurrencyCode,
  DomainType,
  HabitItem,
  OptionalModuleId,
  TaskItem,
  TaskPriority,
  TaskStatus,
  VaultEntry,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import {
  addDaysIso,
  calculateDailyMomentum,
  calculateDailyProgress,
  getWeekDaysIso,
  isModuleEnabled,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { getTimeOfDayGreeting } from '../utils/commandCenterOverview';
import { DEFAULT_PREFERENCES, readPreferences, WorkspacePreferences } from '../utils/preferences';
import { buildWeeklyPlannerItems, readPlannerOverrides } from '../utils/weeklyPlanner';
import { readScopedScratchpad, writeScopedScratchpad } from '../utils/workspaceUiHelpers';
import { QuickCaptureTab } from './QuickCaptureModal';
import { CommandCenterSchedulePanel } from './CommandCenterSchedulePanel';
import { SlideOverDrawer } from './DesignSystem';

interface CommandCenterViewProps {
  data: WorkspaceData;
  currencyCode: CurrencyCode;
  enabledModules: OptionalModuleId[];
  preferences?: WorkspacePreferences;
  isLoading?: boolean;
  storageScope?: string | null;
  onToggleTask: (taskId: string) => void;
  onCycleTaskPriority: (taskId: string) => void;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onRescheduleTask: (taskId: string, nextDueDate: string) => void;
  onAddTask: (task: TaskItem) => void;
  onAddVault?: (entry: VaultEntry) => void;
  onAddHabit?: (habit: HabitItem) => void;
  displayName?: string;
  onUpdateDisplayName?: (name: string) => void;
  onDeleteTask: (taskId: string) => void;
  onToggleHabitToday: (habitId: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onOpenQuickCapture: (tab: QuickCaptureTab) => void;
  onOpenDataModal?: () => void;
}

const DOMAIN_AREA: Record<DomainType, string> = {
  life: 'personal_dev',
  student: 'studies',
  agency: 'business_agency',
};

const DOMAIN_LABEL: Record<DomainType, string> = {
  life: 'Personal',
  student: 'Study',
  agency: 'Agency',
};

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  now: 'NOW',
  high: 'HIGH',
  normal: 'STD',
  quick: 'QUICK',
};

function formatTimerClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatMinuteClock(totalMinutes: number, timeFormat: '12h' | '24h' = '24h'): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60) % 24;
  const m = clamped % 60;
  if (timeFormat === '24h') {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const suffix = h >= 12 ? 'PM' : 'AM';
  const displayH = h % 12 || 12;
  return `${displayH}:${String(m).padStart(2, '0')} ${suffix}`;
}

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  data,
  enabledModules,
  preferences,
  isLoading = false,
  storageScope = null,
  onToggleTask,
  onCycleTaskPriority,
  onUpdateTask,
  onRescheduleTask,
  onAddTask,
  displayName = data.displayName,
  onDeleteTask,
  onToggleHabitToday,
  onNavigate,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const resolvedPrefs = useMemo(
    () => preferences ?? readPreferences(storageScope ?? null) ?? DEFAULT_PREFERENCES,
    [preferences, storageScope],
  );
  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');

  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [domainFilter, setDomainFilter] = useState<'all' | DomainType>('all');
  const [showCompleted, setShowCompleted] = useState(false);

  // Executive Focus Timer state
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const [focusDurationMin, setFocusDurationMin] = useState(resolvedPrefs.focusMinutes || 25);
  const [secondsLeft, setSecondsLeft] = useState((resolvedPrefs.focusMinutes || 25) * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // Interactive 24h Strip scrub state
  const stripRef = useRef<HTMLDivElement | null>(null);
  const [scrubMinutes, setScrubMinutes] = useState<number | null>(null);
  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  // Slide-over Inspector & Add Priority Drawer
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);

  // Inline / Drawer Create Task form
  const [newTitle, setNewTitle] = useState('');
  const [newDomain, setNewDomain] = useState<DomainType>('life');
  const [newPriority, setNewPriority] = useState<TaskPriority>('now');
  const [newDuration, setNewDuration] = useState('45');

  // Persisted Daily Scratchpad
  const [scratchpadState, setScratchpadState] = useState(() => ({
    scope: storageScope,
    value: readScopedScratchpad(storageScope),
  }));
  const scratchpad =
    scratchpadState.scope === storageScope
      ? scratchpadState.value
      : readScopedScratchpad(storageScope);
  const setScratchpad = (next: string) =>
    setScratchpadState({ scope: storageScope, value: next });

  useEffect(() => {
    const clockTimer = window.setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => window.clearInterval(clockTimer);
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timerRunning]);

  const activeTasks = useMemo(() => {
    return data.tasks
      .filter((task) => {
        if (task.domain === 'student' && !academicsEnabled) return false;
        if (task.domain === 'agency' && !agencyEnabled) return false;
        if (domainFilter !== 'all' && task.domain !== domainFilter) return false;
        if (!showCompleted && task.status === 'done') return false;
        if (task.dueDate && task.dueDate > addDaysIso(todayIso, 2) && task.priority !== 'now') {
          return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => {
        if (a.status === 'done' && b.status !== 'done') return 1;
        if (b.status === 'done' && a.status !== 'done') return -1;
        const order: Record<TaskPriority, number> = { now: 0, high: 1, normal: 2, quick: 3 };
        return order[a.priority] - order[b.priority];
      });
  }, [academicsEnabled, agencyEnabled, data.tasks, domainFilter, showCompleted, todayIso]);

  const focusTask = useMemo(
    () => data.tasks.find((task) => task.id === focusTaskId) ?? null,
    [data.tasks, focusTaskId],
  );

  const editingTask = useMemo(
    () => data.tasks.find((task) => task.id === editingTaskId) ?? null,
    [data.tasks, editingTaskId],
  );

  const progress = useMemo(
    () => calculateDailyProgress(data.tasks, data.habits, selectedDate),
    [data.habits, data.tasks, selectedDate],
  );

  const momentum = useMemo(
    () => calculateDailyMomentum(data.tasks, data.habits, selectedDate),
    [data.habits, data.tasks, selectedDate],
  );

  // Build real 24-hour blocks for the selected day from planner items
  const dayTimeline = useMemo(() => {
    const overrides = readPlannerOverrides(storageScope);
    const weekDays = getWeekDaysIso(selectedDate, resolvedPrefs.weekStartsOn);
    const plannerItems = buildWeeklyPlannerItems({
      data,
      weekDays,
      enabledModules,
      overrides,
    }).filter((item) => item.date === selectedDate);

    let cursorMorning = 9 * 60;
    let cursorAfternoon = 13 * 60 + 30;
    let cursorEvening = 19 * 60;

    const blocks: Array<{
      id: string;
      sourceId?: string;
      title: string;
      category: string;
      startMin: number;
      endMin: number;
      completed: boolean;
    }> = [];

    plannerItems
      .slice()
      .sort((a, b) => (a.startMinutes ?? 9999) - (b.startMinutes ?? 9999))
      .forEach((item) => {
        const dur = Math.max(25, Math.min(240, item.durationMin || 45));
        let start = item.startMinutes;
        if (typeof start !== 'number') {
          if (item.period === 'morning' || item.period === 'all-day') {
            start = cursorMorning;
            cursorMorning += dur + 15;
          } else if (item.period === 'afternoon') {
            start = cursorAfternoon;
            cursorAfternoon += dur + 15;
          } else {
            start = cursorEvening;
            cursorEvening += dur + 15;
          }
        }
        const clampedStart = Math.max(0, Math.min(23 * 60 + 30, start));
        const clampedEnd = Math.min(24 * 60, clampedStart + dur);
        blocks.push({
          id: item.id,
          sourceId: item.sourceId,
          title: item.title,
          category: item.scheduleCategory.toUpperCase(),
          startMin: clampedStart,
          endMin: clampedEnd,
          completed: item.completed,
        });
      });

    blocks.sort((a, b) => a.startMin - b.startMin);

    // Compute open deep-work windows between 08:00 and 21:00
    const openWindows: Array<{ startMin: number; endMin: number; minutes: number }> = [];
    let scan = 8 * 60;
    const dayEnd = 21 * 60;
    for (const blk of blocks) {
      if (blk.endMin <= scan) continue;
      if (blk.startMin > scan) {
        const end = Math.min(dayEnd, blk.startMin);
        if (end - scan >= 30) {
          openWindows.push({ startMin: scan, endMin: end, minutes: end - scan });
        }
      }
      scan = Math.max(scan, blk.endMin);
      if (scan >= dayEnd) break;
    }
    if (dayEnd - scan >= 30) {
      openWindows.push({ startMin: scan, endMin: dayEnd, minutes: dayEnd - scan });
    }

    const totalScheduledMin = blocks.reduce((sum, b) => sum + (b.endMin - b.startMin), 0);
    const totalFreeMin = openWindows.reduce((sum, w) => sum + w.minutes, 0);

    return { blocks, openWindows, totalScheduledMin, totalFreeMin };
  }, [data, enabledModules, resolvedPrefs.weekStartsOn, selectedDate, storageScope]);

  const scrubbedBlock = useMemo(() => {
    if (scrubMinutes === null) return null;
    return (
      dayTimeline.blocks.find((b) => scrubMinutes >= b.startMin && scrubMinutes <= b.endMin) ?? null
    );
  }, [dayTimeline.blocks, scrubMinutes]);

  const scrubbedWindow = useMemo(() => {
    if (scrubMinutes === null || scrubbedBlock) return null;
    return (
      dayTimeline.openWindows.find(
        (w) => scrubMinutes >= w.startMin && scrubMinutes <= w.endMin,
      ) ?? null
    );
  }, [dayTimeline.openWindows, scrubbedBlock, scrubMinutes]);

  const startFocusSession = (task?: TaskItem | null, overrideMinutes?: number) => {
    if (task) {
      setFocusTaskId(task.id);
      if (task.status === 'todo') {
        onUpdateTask(task.id, { status: 'doing' });
      }
    }
    const mins =
      overrideMinutes ??
      (task?.durationMinutes && task.durationMinutes >= 5
        ? Math.min(90, task.durationMinutes)
        : resolvedPrefs.focusMinutes || 25);
    setFocusDurationMin(mins);
    setSecondsLeft(mins * 60);
    setTimerRunning(true);
  };

  const handleCreateTask = (event: React.FormEvent) => {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    onAddTask({
      id: makeSafeId('task'),
      title,
      domain: newDomain,
      areaId: DOMAIN_AREA[newDomain],
      priority: newPriority,
      status: 'todo',
      dueDate: selectedDate,
      durationMinutes: Number(newDuration) || 30,
      isExam: false,
    });
    setNewTitle('');
    setComposerOpen(false);
  };

  const goodHabits = useMemo(
    () => data.habits.filter((h) => h.polarity === 'good'),
    [data.habits],
  );

  const greeting = getTimeOfDayGreeting(new Date().getHours(), displayName);
  const timerPercent =
    focusDurationMin > 0
      ? Math.max(0, Math.min(100, ((focusDurationMin * 60 - secondsLeft) / (focusDurationMin * 60)) * 100))
      : 0;

  return (
    <div className="oryn-module oryn-module--today space-y-6">
      {/* 1. Monochrome Executive Header + Focus Session Control */}
      <section className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Overview · {selectedDate}
          </p>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            {greeting}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Domain Segmented Filter */}
          <div className="inline-flex items-center rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
            {(
              ['all', 'life', ...(academicsEnabled ? ['student'] : []), ...(agencyEnabled ? ['agency'] : [])] as Array<
                'all' | DomainType
              >
            ).map((dom) => (
              <button
                key={dom}
                type="button"
                onClick={() => setDomainFilter(dom)}
                className={`h-7 rounded-[3px] px-2.5 text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  domainFilter === dom
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {dom === 'all' ? 'All' : DOMAIN_LABEL[dom]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-3 text-[12.5px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            Add Priority
          </button>
        </div>
      </section>

      {/* 2. Uniform KPI Telemetry Strip + Live Focus Timer */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Momentum
            </span>
            <p data-num="" className="mt-1 font-mono text-[22px] font-semibold tabular-nums text-[var(--text-primary)]">
              {progress.overallPercent}%
            </p>
          </div>
          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Tasks Today
            </span>
            <p data-num="" className="mt-1 font-mono text-[22px] font-semibold tabular-nums text-[var(--text-primary)]">
              {progress.tasksCompletedToday}/{progress.tasksTotalToday}
            </p>
          </div>
          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Streak
            </span>
            <p data-num="" className="mt-1 flex items-center gap-1.5 font-mono text-[22px] font-semibold tabular-nums text-[var(--text-primary)]">
              <Flame className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.6} />
              {momentum.streakDays}d
            </p>
          </div>
          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Open Capacity
            </span>
            <p data-num="" className="mt-1 font-mono text-[22px] font-semibold tabular-nums text-[var(--text-primary)]">
              {(dayTimeline.totalFreeMin / 60).toFixed(1)}h
            </p>
          </div>
        </div>

        {/* Precision Focus Timer Control */}
        <div className="flex flex-col justify-between rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 lg:col-span-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Focus Session
              </span>
              <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                {focusTask ? focusTask.title : 'Deep Work Block'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                data-num=""
                className="font-mono text-[22px] font-semibold tabular-nums tracking-[-0.02em] text-[var(--text-primary)]"
              >
                {formatTimerClock(secondsLeft)}
              </span>
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                aria-label={timerRunning ? 'Pause focus timer' : 'Start focus timer'}
                className="grid h-7 w-7 place-items-center rounded-[4px] bg-[var(--accent-primary)] text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer"
              >
                {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setSecondsLeft(focusDurationMin * 60);
                }}
                aria-label="Reset focus timer"
                className="grid h-7 w-7 place-items-center rounded-[4px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-2.5 space-y-1.5">
            <div className="h-[2px] w-full overflow-hidden bg-[var(--border-subtle)]">
              <div
                className="h-full bg-[var(--accent-primary)] transition-[width] duration-300"
                style={{ width: `${timerPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                {[15, 25, 45, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setFocusDurationMin(m);
                      setSecondsLeft(m * 60);
                      setTimerRunning(false);
                    }}
                    className={`rounded-[3px] px-1.5 py-0.5 font-mono text-[10px] tabular-nums transition-colors cursor-pointer ${
                      focusDurationMin === m
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-faint)] hover:text-[var(--text-secondary)]'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
              {focusTask && (
                <button
                  type="button"
                  onClick={() => setFocusTaskId(null)}
                  className="font-mono text-[10px] text-[var(--text-faint)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Clear task
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Full-Width Interactive 24-Hour Scrubbable Focus & Allocation Strip */}
      <section
        aria-label="24-hour focus allocation strip"
        className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.6} />
            <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">
              24h Focus Allocation
            </h2>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              · {Math.round(dayTimeline.totalScheduledMin)}m allocated · {dayTimeline.openWindows.length} open windows
            </span>
          </div>

          <div className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
            {scrubMinutes !== null ? (
              scrubbedBlock ? (
                <span>
                  {formatMinuteClock(scrubMinutes, resolvedPrefs.timeFormat)} ·{' '}
                  <strong className="text-[var(--text-primary)]">{scrubbedBlock.title}</strong> ({scrubbedBlock.endMin - scrubbedBlock.startMin}m)
                </span>
              ) : scrubbedWindow ? (
                <span>
                  {formatMinuteClock(scrubMinutes, resolvedPrefs.timeFormat)} · Open window{' '}
                  <strong className="text-[var(--text-primary)]">{scrubbedWindow.minutes}m</strong> (click to focus)
                </span>
              ) : (
                <span>{formatMinuteClock(scrubMinutes, resolvedPrefs.timeFormat)} · Off-hours</span>
              )
            ) : (
              <span className="text-[var(--text-faint)]">Scrub timeline to inspect capacity</span>
            )}
          </div>
        </div>

        {/* 24h Scrubbable Horizontal Track */}
        <div
          ref={stripRef}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            setScrubMinutes(Math.round(pct * 24 * 60));
          }}
          onPointerLeave={() => setScrubMinutes(null)}
          onClick={() => {
            if (scrubbedBlock?.sourceId) {
              const matched = data.tasks.find((t) => t.id === scrubbedBlock.sourceId);
              if (matched) startFocusSession(matched);
              return;
            }
            if (scrubbedWindow) {
              startFocusSession(null, Math.min(60, Math.max(15, scrubbedWindow.minutes)));
            }
          }}
          className="relative h-12 w-full rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] overflow-hidden cursor-crosshair select-none"
        >
          {/* Hour Grid Hairlines */}
          {[0, 3, 6, 9, 12, 15, 18, 21].map((hr) => (
            <div
              key={hr}
              style={{ left: `${(hr / 24) * 100}%` }}
              className="pointer-events-none absolute inset-y-0 w-px bg-[var(--border-subtle)]"
            />
          ))}

          {/* Open Deep-Work Windows */}
          {dayTimeline.openWindows.map((win, idx) => (
            <div
              key={`win-${idx}`}
              style={{
                left: `${(win.startMin / (24 * 60)) * 100}%`,
                width: `${(win.minutes / (24 * 60)) * 100}%`,
              }}
              title={`Open window ${formatMinuteClock(win.startMin, resolvedPrefs.timeFormat)}–${formatMinuteClock(win.endMin, resolvedPrefs.timeFormat)} (${win.minutes}m)`}
              className="pointer-events-none absolute inset-y-2 bg-[rgba(243,240,234,0.03)] border-y border-[var(--border-subtle)]"
            />
          ))}

          {/* Allocated Blocks */}
          {dayTimeline.blocks.map((blk) => {
            const left = (blk.startMin / (24 * 60)) * 100;
            const width = Math.max(1.2, ((blk.endMin - blk.startMin) / (24 * 60)) * 100);
            return (
              <div
                key={blk.id}
                style={{ left: `${left}%`, width: `${width}%` }}
                title={`${blk.title} (${formatMinuteClock(blk.startMin, resolvedPrefs.timeFormat)}–${formatMinuteClock(blk.endMin, resolvedPrefs.timeFormat)})`}
                className={`absolute inset-y-1.5 rounded-[3px] border px-1.5 flex items-center overflow-hidden transition-colors ${
                  blk.completed
                    ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-faint)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-active)] text-[var(--text-primary)]'
                }`}
              >
                <span className="truncate font-mono text-[10px] font-medium">{blk.title}</span>
              </div>
            );
          })}

          {/* Live Current-Time Hairline */}
          {selectedDate === todayIso && (
            <div
              aria-hidden="true"
              style={{ left: `${(nowMinutes / (24 * 60)) * 100}%` }}
              className="pointer-events-none absolute inset-y-0 z-10 w-[1.5px] bg-[var(--accent-primary)]"
            >
              <span className="absolute -left-[2.5px] top-0 h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
            </div>
          )}

          {/* Hover Scrub Hairline */}
          {scrubMinutes !== null && (
            <div
              aria-hidden="true"
              style={{ left: `${(scrubMinutes / (24 * 60)) * 100}%` }}
              className="pointer-events-none absolute inset-y-0 z-20 w-px bg-[var(--text-secondary)]"
            />
          )}
        </div>

        {/* Scale Ticks */}
        <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>24:00</span>
        </div>
      </section>

      {/* 4. Editorial Priorities Queue + Daily Habits & Scratchpad */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Priorities List */}
        <div className="lg:col-span-8 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">Priorities</h2>
              <span data-num="" className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {activeTasks.length}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCompleted((v) => !v)}
                className="rounded-[4px] border border-[var(--border-subtle)] px-2 py-1 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {showCompleted ? 'Hide Done' : 'Show Done'}
              </button>
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="inline-flex h-6 items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] px-2 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Plus className="h-3 w-3" /> New
              </button>
            </div>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {isLoading && activeTasks.length === 0 ? (
              <div className="p-6 text-[13px] text-[var(--text-muted)]">Syncing priorities…</div>
            ) : activeTasks.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-[13px] text-[var(--text-muted)]">
                  Queue is clear for {selectedDate}.
                </p>
                <button
                  type="button"
                  onClick={() => setComposerOpen(true)}
                  className="mt-2 inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-default)] px-3 py-1.5 text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Priority
                </button>
              </div>
            ) : (
              activeTasks.slice(0, 14).map((task) => {
                const isDone = task.status === 'done';
                const isFocused = focusTaskId === task.id;
                return (
                  <div
                    key={task.id}
                    className={`group flex items-center justify-between gap-3 px-5 py-2.5 transition-colors hover:bg-[var(--bg-hover)] ${
                      isFocused ? 'bg-[var(--bg-elevated)]' : ''
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isDone}
                        aria-label={isDone ? `Mark ${task.title} incomplete` : `Mark ${task.title} complete`}
                        onClick={() => onToggleTask(task.id)}
                        className={`grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border transition-colors cursor-pointer ${
                          isDone
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                            : 'border-[var(--border-strong)] text-transparent hover:border-[var(--text-primary)]'
                        }`}
                      >
                        <Check className="h-2.5 w-2.5" strokeWidth={2.6} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingTaskId(task.id)}
                        className={`min-w-0 flex-1 truncate text-left text-[13.5px] font-medium cursor-pointer ${
                          isDone ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {task.title}
                      </button>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="hidden sm:inline font-mono text-[10px] uppercase text-[var(--text-faint)]">
                        {DOMAIN_LABEL[task.domain]}
                      </span>
                      <button
                        type="button"
                        onClick={() => onCycleTaskPriority(task.id)}
                        title="Cycle priority"
                        className={`rounded-[3px] border px-1.5 py-0.5 font-mono text-[10px] tabular-nums transition-colors cursor-pointer ${
                          task.priority === 'now'
                            ? 'border-[var(--border-strong)] bg-[var(--bg-active)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {PRIORITY_LABEL[task.priority]}
                      </button>
                      {task.durationMinutes && (
                        <span data-num="" className="hidden md:inline font-mono text-[10.5px] tabular-nums text-[var(--text-faint)]">
                          {task.durationMinutes}m
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => startFocusSession(task)}
                        title="Focus on task"
                        aria-label={`Focus on ${task.title}`}
                        className="grid h-6 w-6 place-items-center rounded-[4px] text-[var(--text-muted)] opacity-0 group-hover:opacity-100 hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] transition-opacity cursor-pointer"
                      >
                        <Play className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTaskId(task.id)}
                        aria-label={`Inspect ${task.title}`}
                        className="grid h-6 w-6 place-items-center rounded-[4px] text-[var(--text-muted)] opacity-0 group-hover:opacity-100 hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] transition-opacity cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Stack: Daily Protocol Habits + Scratchpad */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                Daily Habits
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('habits')}
                className="font-mono text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Matrix →
              </button>
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {goodHabits.length === 0 ? (
                <p className="px-4 py-5 text-[12px] text-[var(--text-muted)]">No active habits configured.</p>
              ) : (
                goodHabits.slice(0, 6).map((habit) => {
                  const done = habit.completedDates.includes(todayIso);
                  return (
                    <button
                      key={habit.id}
                      type="button"
                      onClick={() => onToggleHabitToday(habit.id)}
                      className="flex w-full items-center justify-between gap-2.5 px-4 py-2 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[3px] border ${
                            done
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                              : 'border-[var(--border-strong)] text-transparent'
                          }`}
                        >
                          <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
                        </span>
                        <span
                          className={`truncate text-[12.5px] ${
                            done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {habit.title}
                        </span>
                      </span>
                      <span className="font-mono text-[10px] uppercase text-[var(--text-faint)] shrink-0">
                        {done ? 'Done' : 'Open'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="border-b border-[var(--border-subtle)] px-4 py-2.5">
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Executive Scratchpad
              </span>
            </div>
            <textarea
              value={scratchpad}
              onChange={(e) => {
                const next = e.target.value;
                setScratchpad(next);
                writeScopedScratchpad(storageScope, next);
              }}
              rows={4}
              placeholder="Fast notes, blockers, next action..."
              className="w-full resize-none bg-transparent px-4 py-3 text-[12.5px] leading-relaxed text-[var(--text-primary)] outline-none placeholder:text-[var(--text-faint)]"
            />
          </div>
        </div>
      </section>

      {/* 5. 7-Day Architectural Schedule Matrix */}
      <CommandCenterSchedulePanel
        data={data}
        enabledModules={enabledModules}
        storageScope={storageScope}
        timeFormat={resolvedPrefs.timeFormat}
        weekStartsOn={resolvedPrefs.weekStartsOn}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        onNavigate={onNavigate}
        onToggleTask={onToggleTask}
        onRescheduleTask={onRescheduleTask}
        onAddTask={onAddTask}
      />

      {/* Slide-Over Task Inspector */}
      <SlideOverDrawer
        open={Boolean(editingTask)}
        onClose={() => setEditingTaskId(null)}
        title={editingTask?.title ?? 'Task Inspector'}
        subtitle={editingTask ? `Due ${editingTask.dueDate || 'Unscheduled'}` : undefined}
        footer={
          editingTask ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onDeleteTask(editingTask.id);
                  setEditingTaskId(null);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[var(--border-default)] px-3 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
              <button
                type="button"
                onClick={() => {
                  startFocusSession(editingTask);
                  setEditingTaskId(null);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-3.5 text-[12px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" /> Start Focus
              </button>
            </>
          ) : null
        }
      >
        {editingTask && (
          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Title
              </span>
              <input
                value={editingTask.title}
                onChange={(event) => onUpdateTask(editingTask.id, { title: event.target.value })}
                className="ui-input w-full px-3 py-2 text-[13.5px]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Priority
                </span>
                <select
                  value={editingTask.priority}
                  onChange={(event) =>
                    onUpdateTask(editingTask.id, { priority: event.target.value as TaskPriority })
                  }
                  className="ui-input w-full px-3 py-2 text-[13px] bg-[var(--bg-floating)]"
                >
                  <option value="now">Now</option>
                  <option value="high">High</option>
                  <option value="normal">Normal</option>
                  <option value="quick">Quick</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Status
                </span>
                <select
                  value={editingTask.status}
                  onChange={(event) =>
                    onUpdateTask(editingTask.id, { status: event.target.value as TaskStatus })
                  }
                  className="ui-input w-full px-3 py-2 text-[13px] bg-[var(--bg-floating)]"
                >
                  <option value="todo">Todo</option>
                  <option value="doing">In Progress</option>
                  <option value="done">Completed</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Due Date
                </span>
                <input
                  type="date"
                  value={editingTask.dueDate || ''}
                  onChange={(event) => onRescheduleTask(editingTask.id, event.target.value)}
                  className="ui-input w-full px-3 py-2 font-mono text-[12.5px]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Duration (min)
                </span>
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={editingTask.durationMinutes ?? 30}
                  onChange={(event) =>
                    onUpdateTask(editingTask.id, {
                      durationMinutes: Math.max(5, Number(event.target.value) || 30),
                    })
                  }
                  className="ui-input w-full px-3 py-2 font-mono text-[12.5px]"
                />
              </label>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* Slide-Over Add Priority Drawer */}
      <SlideOverDrawer
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        title="Add Priority"
        subtitle={`Scheduled for ${selectedDate}`}
      >
        <form onSubmit={handleCreateTask} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Title
            </span>
            <input
              autoFocus
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              placeholder="Ship proposal, deep study block, review..."
              className="ui-input w-full px-3 py-2 text-[13.5px]"
            />
          </label>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Domain
              </span>
              <select
                value={newDomain}
                onChange={(event) => setNewDomain(event.target.value as DomainType)}
                className="ui-input w-full px-2.5 py-2 text-[12.5px] bg-[var(--bg-floating)]"
              >
                <option value="life">Personal</option>
                {academicsEnabled && <option value="student">Study</option>}
                {agencyEnabled && <option value="agency">Agency</option>}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Priority
              </span>
              <select
                value={newPriority}
                onChange={(event) => setNewPriority(event.target.value as TaskPriority)}
                className="ui-input w-full px-2.5 py-2 text-[12.5px] bg-[var(--bg-floating)]"
              >
                <option value="now">Now</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="quick">Quick</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Min
              </span>
              <input
                type="number"
                min={5}
                max={180}
                value={newDuration}
                onChange={(event) => setNewDuration(event.target.value)}
                className="ui-input w-full px-2.5 py-2 font-mono text-[12.5px]"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={!newTitle.trim()}
            className="w-full h-9 rounded-[4px] bg-[var(--accent-primary)] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer"
          >
            Create Priority
          </button>
        </form>
      </SlideOverDrawer>
    </div>
  );
};
