import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Flame,
  Link2,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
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
  isModuleEnabled,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { getTimeOfDayGreeting } from '../utils/commandCenterOverview';
import { DEFAULT_PREFERENCES, readPreferences, WorkspacePreferences } from '../utils/preferences';
import { QuickCaptureTab } from './QuickCaptureModal';
import { CommandCenterSchedulePanel } from './CommandCenterSchedulePanel';
import {
  dispatchShockwave,
  dispatchShockwaveFromElement,
  GlassHudDrawer,
  PhysicsBodySeed,
  RadialActionRing,
  SpatialViewportStage,
  useSpatialPhysics,
} from './SpatialPhysicsEngine';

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

const DOMAIN_COLOR: Record<DomainType, string> = {
  life: 'var(--entity-life)',
  student: 'var(--entity-student)',
  agency: 'var(--entity-agency)',
};

const PRIORITY_RING_RADIUS: Record<TaskPriority, number> = {
  now: 148,
  high: 215,
  normal: 278,
  quick: 326,
};

const DOMAIN_AREA: Record<DomainType, string> = {
  life: 'personal_dev',
  student: 'studies',
  agency: 'business_agency',
};

function formatTimerClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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
  const [showCompletedOrbs, setShowCompletedOrbs] = useState(false);

  // Singularity Plasma Focus Timer state
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const [focusDurationMin, setFocusDurationMin] = useState(resolvedPrefs.focusMinutes || 25);
  const [secondsLeft, setSecondsLeft] = useState((resolvedPrefs.focusMinutes || 25) * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [coreHovered, setCoreHovered] = useState(false);

  // Radial Ring + Glass HUD Inspector
  const [radialState, setRadialState] = useState<{
    taskId: string;
    x: number;
    y: number;
  } | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [spawnerOpen, setSpawnerOpen] = useState(false);

  // Draft Task Form (for Glass HUD)
  const [newTitle, setNewTitle] = useState('');
  const [newDomain, setNewDomain] = useState<DomainType>('life');
  const [newPriority, setNewPriority] = useState<TaskPriority>('now');
  const [newDuration, setNewDuration] = useState('45');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageDims, setStageDims] = useState({ width: 1080, height: 610 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 120) {
        setStageDims({
          width: Math.round(rect.width),
          height: Math.max(560, Math.round(rect.height)),
        });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Countdown tick
  useEffect(() => {
    if (!timerRunning) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          dispatchShockwave({
            x: window.innerWidth / 2,
            y: window.innerHeight / 2.6,
            tone: 'success',
            count: 20,
          });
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
        if (!showCompletedOrbs && task.status === 'done') return false;
        if (task.dueDate && task.dueDate > addDaysIso(todayIso, 2) && task.priority !== 'now') {
          return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => {
        const order: Record<TaskPriority, number> = { now: 0, high: 1, normal: 2, quick: 3 };
        return order[a.priority] - order[b.priority];
      })
      .slice(0, 18);
  }, [academicsEnabled, agencyEnabled, data.tasks, domainFilter, showCompletedOrbs, todayIso]);

  const focusTask = useMemo(
    () => data.tasks.find((task) => task.id === focusTaskId) ?? null,
    [data.tasks, focusTaskId],
  );

  const editingTask = useMemo(
    () => data.tasks.find((task) => task.id === editingTaskId) ?? null,
    [data.tasks, editingTaskId],
  );

  const radialTask = useMemo(
    () => (radialState ? data.tasks.find((t) => t.id === radialState.taskId) ?? null : null),
    [data.tasks, radialState],
  );

  const progress = useMemo(
    () => calculateDailyProgress(data.tasks, data.habits, selectedDate),
    [data.habits, data.tasks, selectedDate],
  );

  const momentum = useMemo(
    () => calculateDailyMomentum(data.tasks, data.habits, selectedDate),
    [data.habits, data.tasks, selectedDate],
  );

  const centerX = stageDims.width / 2;
  const centerY = stageDims.height / 2;
  const scaleFactor = Math.min(1, Math.max(0.66, stageDims.width / 960));

  const bodySeeds: PhysicsBodySeed[] = useMemo(() => {
    const byPriority: Record<TaskPriority, TaskItem[]> = {
      now: [],
      high: [],
      normal: [],
      quick: [],
    };
    activeTasks.forEach((task) => byPriority[task.priority].push(task));

    return activeTasks.map((task, idx) => {
      const bucket = byPriority[task.priority];
      const bucketIdx = Math.max(0, bucket.findIndex((t) => t.id === task.id));
      const baseRing = PRIORITY_RING_RADIUS[task.priority] * scaleFactor;
      const angleOffset =
        task.priority === 'now'
          ? -Math.PI / 2
          : task.priority === 'high'
            ? -Math.PI / 4
            : 0.4;
      const angle = angleOffset + (bucketIdx / Math.max(1, bucket.length)) * Math.PI * 2;
      const radius = task.priority === 'now' ? 30 : task.priority === 'high' ? 25 : 21;

      return {
        id: task.id,
        anchorX: centerX + Math.cos(angle) * baseRing,
        anchorY: centerY + Math.sin(angle) * (baseRing * 0.72),
        radius,
        orbitRadius: task.status === 'done' ? 4 : 9,
        orbitSpeed: 0.42 + (idx % 4) * 0.11,
        phase: idx * 1.15,
        mass: task.priority === 'now' ? 1.25 : 1,
      };
    });
  }, [activeTasks, centerX, centerY, scaleFactor]);

  const { positions, setPointer, pinBody, releaseBody, impulseAll } = useSpatialPhysics({
    bodies: bodySeeds,
    width: stageDims.width,
    height: stageDims.height,
    attractCursor: true,
    magneticRadius: 190,
    magneticForce: 0.052,
    springStiffness: 0.058,
    damping: 0.85,
  });

  const dragRef = useRef<{
    taskId: string;
    startClientX: number;
    startClientY: number;
    moved: boolean;
    lastX: number;
    lastY: number;
    vx: number;
    vy: number;
  } | null>(null);

  const igniteSingularity = (task: TaskItem, clientX?: number, clientY?: number) => {
    setFocusTaskId(task.id);
    const mins =
      task.durationMinutes && task.durationMinutes >= 5
        ? Math.min(90, task.durationMinutes)
        : resolvedPrefs.focusMinutes || 25;
    setFocusDurationMin(mins);
    setSecondsLeft(mins * 60);
    setTimerRunning(true);
    if (task.status === 'todo') {
      onUpdateTask(task.id, { status: 'doing' });
    }
    dispatchShockwave({
      x: clientX ?? window.innerWidth / 2,
      y: clientY ?? window.innerHeight / 2.4,
      tone: 'accent',
      count: 18,
    });
    impulseAll(centerX, centerY, 18);
  };

  const handleCreateOrb = (event: React.FormEvent) => {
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
    setSpawnerOpen(false);
    dispatchShockwave({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2.5,
      tone: 'accent',
      count: 12,
    });
  };

  const goodHabits = useMemo(
    () => data.habits.filter((h) => h.polarity === 'good'),
    [data.habits],
  );

  const greeting = getTimeOfDayGreeting(new Date().getHours(), displayName);

  return (
    <div className="oryn-module oryn-module--today space-y-6">
      {/* Gravitational Singularity Stage */}
      <div ref={stageRef} className="w-full">
        <SpatialViewportStage
          minHeight={600}
          enablePanZoom={false}
          ariaLabel="Gravitational Singularity Overview"
          topLeftHud={
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl bg-[rgba(10,10,15,0.68)] px-4 py-2.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.07)]">
                <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                  00 / SINGULARITY
                </p>
                <h1 className="mt-0.5 text-[16px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  {greeting}
                </h1>
              </div>

              <div className="hidden sm:flex items-center gap-4 rounded-2xl bg-[rgba(10,10,15,0.58)] px-4 py-2.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.06)] font-mono text-[11px] tabular-nums">
                <div>
                  <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                    Momentum
                  </span>
                  <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                    {progress.overallPercent}%
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                    Tasks
                  </span>
                  <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                    {progress.tasksCompletedToday}/{progress.tasksTotalToday}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                    Streak
                  </span>
                  <span className="inline-flex items-center gap-1 text-[14px] font-semibold text-[var(--accent-primary)]">
                    <Flame className="h-3.5 w-3.5" />
                    {momentum.streakDays}d
                  </span>
                </div>
              </div>
            </div>
          }
          topRightHud={
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-full bg-[rgba(10,10,15,0.68)] p-1 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.06)]">
                {(['all', 'life', ...(academicsEnabled ? ['student'] : []), ...(agencyEnabled ? ['agency'] : [])] as Array<
                  'all' | DomainType
                >).map((dom) => (
                  <button
                    key={dom}
                    type="button"
                    onClick={() => setDomainFilter(dom)}
                    className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors cursor-pointer ${
                      domainFilter === dom
                        ? 'bg-[rgba(200,155,110,0.2)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {dom === 'all' ? 'All' : dom}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowCompletedOrbs((v) => !v)}
                className={`rounded-full px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em] backdrop-blur-xl transition-colors cursor-pointer ${
                  showCompletedOrbs
                    ? 'bg-[rgba(107,158,126,0.22)] text-[var(--semantic-success)]'
                    : 'bg-[rgba(10,10,15,0.68)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {showCompletedOrbs ? 'Showing Done' : 'Active Orbs'}
              </button>

              <button
                type="button"
                onClick={() => setSpawnerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] shadow-[0_0_24px_rgba(200,155,110,0.45)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
                Spawn Orb
              </button>
            </div>
          }
          bottomHud={
            goodHabits.length > 0 ? (
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-full bg-[rgba(10,10,15,0.72)] px-3.5 py-1.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.07)]">
                <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  Habits
                </span>
                {goodHabits.slice(0, 6).map((habit) => {
                  const done = habit.completedDates.includes(todayIso);
                  return (
                    <button
                      key={habit.id}
                      type="button"
                      onClick={(event) => {
                        onToggleHabitToday(habit.id);
                        if (!done) {
                          dispatchShockwaveFromElement(event.currentTarget, {
                            tone: 'success',
                            count: 10,
                          });
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] transition-all cursor-pointer ${
                        done
                          ? 'bg-[rgba(107,158,126,0.2)] text-[var(--semantic-success)] shadow-[0_0_16px_rgba(107,158,126,0.22)]'
                          : 'bg-[rgba(255,248,238,0.05)] text-[var(--text-secondary)] hover:bg-[rgba(255,248,238,0.1)]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          done
                            ? 'bg-[var(--semantic-success)] shadow-[0_0_8px_var(--semantic-success)]'
                            : 'bg-[var(--text-faint)]'
                        }`}
                      />
                      <span className="max-w-[120px] truncate">{habit.title}</span>
                    </button>
                  );
                })}
              </div>
            ) : null
          }
        >
          {({ width, height }) => {
            const cx = width / 2;
            const cy = height / 2;
            const totalFocusSec = Math.max(60, focusDurationMin * 60);
            const focusRatio = 1 - secondsLeft / totalFocusSec;

            return (
              <div
                className="relative h-full w-full"
                style={{ minHeight: height }}
                onPointerMove={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  const localX = event.clientX - rect.left;
                  const localY = event.clientY - rect.top;
                  setPointer(localX, localY, true);

                  if (dragRef.current) {
                    const d = dragRef.current;
                    const distFromStart = Math.hypot(
                      event.clientX - d.startClientX,
                      event.clientY - d.startClientY,
                    );
                    if (distFromStart > 5) d.moved = true;
                    d.vx = localX - d.lastX;
                    d.vy = localY - d.lastY;
                    d.lastX = localX;
                    d.lastY = localY;
                    pinBody(d.taskId, localX, localY);
                    setCoreHovered(Math.hypot(localX - cx, localY - cy) < 96);
                  }
                }}
                onPointerLeave={() => {
                  setPointer(cx, cy, false);
                }}
                onPointerUp={(event) => {
                  const activeDrag = dragRef.current;
                  if (!activeDrag) return;
                  dragRef.current = null;
                  setCoreHovered(false);

                  const rect = event.currentTarget.getBoundingClientRect();
                  const localX = event.clientX - rect.left;
                  const localY = event.clientY - rect.top;
                  const droppedTask = activeTasks.find((t) => t.id === activeDrag.taskId);

                  if (
                    activeDrag.moved &&
                    droppedTask &&
                    Math.hypot(localX - cx, localY - cy) < 96
                  ) {
                    igniteSingularity(droppedTask, event.clientX, event.clientY);
                    releaseBody(activeDrag.taskId, 0, 0);
                    return;
                  }

                  releaseBody(activeDrag.taskId, activeDrag.vx * 0.4, activeDrag.vy * 0.4);
                }}
              >
                {/* SVG Gravitational Rings & Filaments */}
                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox={`0 0 ${width} ${height}`}
                  aria-hidden="true"
                >
                  <defs>
                    <radialGradient id="oryn-core-plasma" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.42" />
                      <stop offset="55%" stopColor="var(--accent-primary)" stopOpacity="0.10" />
                      <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0" />
                    </radialGradient>
                  </defs>

                  <circle cx={cx} cy={cy} r={190 * scaleFactor} fill="url(#oryn-core-plasma)" />

                  {/* Concentric Orbital Well Rings */}
                  {[148, 215, 278].map((ringR, idx) => (
                    <ellipse
                      key={ringR}
                      cx={cx}
                      cy={cy}
                      rx={ringR * scaleFactor}
                      ry={ringR * scaleFactor * 0.72}
                      fill="none"
                      stroke="rgba(255, 248, 238, 0.055)"
                      strokeWidth={idx === 0 ? 1.1 : 0.8}
                      strokeDasharray={idx === 0 ? '4 6' : '2 10'}
                    />
                  ))}

                  {/* Gravity Filaments connecting Orbs -> Singularity */}
                  {activeTasks.map((task) => {
                    const pos = positions[task.id];
                    if (!pos) return null;
                    const isFocus = focusTaskId === task.id;
                    const color = DOMAIN_COLOR[task.domain];
                    const midX = (cx + pos.x) / 2;
                    const midY = (cy + pos.y) / 2 - 14;
                    return (
                      <path
                        key={`fil-${task.id}`}
                        d={`M ${cx} ${cy} Q ${midX} ${midY} ${pos.x} ${pos.y}`}
                        fill="none"
                        stroke={isFocus ? 'var(--accent-primary)' : color}
                        strokeOpacity={isFocus ? 0.65 : task.status === 'done' ? 0.08 : 0.24}
                        strokeWidth={isFocus ? 1.8 : 1}
                        className={isFocus || task.priority === 'now' ? 'oryn-filament-flow' : undefined}
                      />
                    );
                  })}
                </svg>

                {/* Central Breathing Focus Singularity */}
                <div
                  data-spatial-interactive="true"
                  style={{ left: cx, top: cy }}
                  className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
                >
                  <div
                    className={`relative flex h-[176px] w-[176px] flex-col items-center justify-center rounded-full bg-[rgba(10,10,16,0.82)] backdrop-blur-2xl transition-all duration-300 ${
                      coreHovered
                        ? 'scale-110 shadow-[0_0_80px_rgba(200,155,110,0.55),inset_0_0_32px_rgba(200,155,110,0.28)]'
                        : timerRunning
                          ? 'shadow-[0_0_64px_rgba(200,155,110,0.36),inset_0_1px_0_rgba(255,248,238,0.14)]'
                          : 'shadow-[0_0_46px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,248,238,0.09)]'
                    }`}
                  >
                    {/* Animated Plasma Ring */}
                    <svg
                      viewBox="0 0 180 180"
                      className={`pointer-events-none absolute inset-0 h-full w-full -rotate-90 ${
                        timerRunning ? 'oryn-plasma-ring' : 'oryn-orb-breathe'
                      }`}
                    >
                      <circle
                        cx="90"
                        cy="90"
                        r="82"
                        fill="none"
                        stroke="rgba(255,248,238,0.08)"
                        strokeWidth="2.5"
                      />
                      <circle
                        cx="90"
                        cy="90"
                        r="82"
                        fill="none"
                        stroke="var(--accent-primary)"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 82}
                        strokeDashoffset={
                          2 * Math.PI * 82 * (1 - (timerRunning || focusTask ? focusRatio : progress.overallPercent / 100))
                        }
                      />
                    </svg>

                    <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--accent-primary)]">
                      {coreHovered
                        ? 'DROP TO IGNITE'
                        : timerRunning
                          ? 'PLASMA FOCUS'
                          : focusTask
                            ? 'LOCKED TARGET'
                            : 'FOCUS CORE'}
                    </span>

                    <p
                      data-num=""
                      className="mt-1 font-mono text-[28px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--text-primary)]"
                    >
                      {formatTimerClock(secondsLeft)}
                    </p>

                    <p className="mt-1 max-w-[132px] truncate text-center text-[11px] text-[var(--text-muted)]">
                      {focusTask ? focusTask.title : 'Drag any orb here'}
                    </p>

                    <div className="mt-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTimerRunning((r) => !r)}
                        aria-label={timerRunning ? 'Pause plasma timer' : 'Start plasma timer'}
                        className="grid h-7 w-7 place-items-center rounded-full bg-[var(--accent-primary)] text-[var(--text-on-accent)] shadow-[0_0_16px_rgba(200,155,110,0.45)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
                      >
                        {timerRunning ? <Pause size={12} /> : <Play size={12} className="ml-0.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTimerRunning(false);
                          setSecondsLeft(focusDurationMin * 60);
                        }}
                        aria-label="Reset timer"
                        className="grid h-7 w-7 place-items-center rounded-full bg-[rgba(255,248,238,0.06)] text-[var(--text-muted)] hover:bg-[rgba(255,248,238,0.12)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <RotateCcw size={11} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Orbiting Priority Task Orbs */}
                {activeTasks.map((task) => {
                  const pos = positions[task.id] ?? { x: cx, y: cy };
                  const isDone = task.status === 'done';
                  const isFocused = focusTaskId === task.id;
                  const domainColor = DOMAIN_COLOR[task.domain];
                  const orbSize =
                    task.priority === 'now' ? 68 : task.priority === 'high' ? 58 : 50;

                  return (
                    <div
                      key={task.id}
                      data-spatial-interactive="true"
                      style={{
                        left: pos.x,
                        top: pos.y,
                        width: orbSize,
                        height: orbSize,
                      }}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        dragRef.current = {
                          taskId: task.id,
                          startClientX: event.clientX,
                          startClientY: event.clientY,
                          moved: false,
                          lastX: pos.x,
                          lastY: pos.y,
                          vx: 0,
                          vy: 0,
                        };
                      }}
                      onClick={(event) => {
                        event.stopPropagation();
                        if (dragRef.current?.moved) return;
                        const rect = event.currentTarget.getBoundingClientRect();
                        setRadialState({
                          taskId: task.id,
                          x: rect.left + rect.width / 2,
                          y: rect.top + rect.height / 2,
                        });
                      }}
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        onToggleTask(task.id);
                        dispatchShockwaveFromElement(event.currentTarget, {
                          tone: isDone ? 'neutral' : 'success',
                          count: 16,
                        });
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          const rect = event.currentTarget.getBoundingClientRect();
                          setRadialState({
                            taskId: task.id,
                            x: rect.left + rect.width / 2,
                            y: rect.top + rect.height / 2,
                          });
                        }
                      }}
                      aria-label={`${task.title} (${task.priority}) — Click for radial menu, double-click to complete, drag into core to focus`}
                      className={`group/orb absolute z-20 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center rounded-full backdrop-blur-xl transition-transform hover:scale-110 cursor-grab active:cursor-grabbing ${
                        isDone ? 'opacity-45' : ''
                      }`}
                    >
                      <div
                        className="relative grid h-full w-full place-items-center rounded-full transition-shadow"
                        style={{
                          background: isFocused
                            ? 'radial-gradient(circle at 32% 28%, rgba(200,155,110,0.45), rgba(14,14,22,0.88) 72%)'
                            : `radial-gradient(circle at 32% 28%, color-mix(in oklab, ${domainColor} 28%, transparent), rgba(12,12,18,0.86) 76%)`,
                          boxShadow: isFocused
                            ? '0 0 32px rgba(200,155,110,0.52), inset 0 1px 0 rgba(255,248,238,0.22)'
                            : `0 10px 26px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,248,238,0.14)`,
                        }}
                      >
                        {isDone ? (
                          <Check className="h-4 w-4 text-[var(--semantic-success)]" strokeWidth={2.4} />
                        ) : task.priority === 'now' ? (
                          <Sparkles className="h-3.5 w-3.5" style={{ color: domainColor }} />
                        ) : (
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{
                              backgroundColor: domainColor,
                              boxShadow: `0 0 12px ${domainColor}`,
                            }}
                          />
                        )}
                      </div>

                      <span
                        className={`pointer-events-none mt-1.5 max-w-[136px] truncate rounded-full bg-[rgba(8,8,12,0.78)] px-2 py-0.5 text-center text-[10.5px] font-medium backdrop-blur-md ${
                          isDone
                            ? 'line-through text-[var(--text-faint)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {task.title}
                      </span>
                    </div>
                  );
                })}

                {!isLoading && activeTasks.length === 0 && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-20 text-center">
                    <p className="text-[12.5px] text-[var(--text-muted)]">
                      Space is clear. Click <strong className="text-[var(--accent-primary)]">Spawn Orb</strong> to place an active priority into orbit.
                    </p>
                  </div>
                )}
              </div>
            );
          }}
        </SpatialViewportStage>
      </div>

      {/* Borderless 7-Day Horizon Stream */}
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

      {/* Radial Quick-Action Ring */}
      <RadialActionRing
        open={Boolean(radialState && radialTask)}
        x={radialState?.x ?? 0}
        y={radialState?.y ?? 0}
        title={radialTask?.title}
        subtitle={radialTask ? `${radialTask.priority} · ${radialTask.domain}` : undefined}
        onClose={() => setRadialState(null)}
        actions={
          radialTask
            ? [
                {
                  id: 'complete',
                  label: radialTask.status === 'done' ? 'Reopen' : 'Complete',
                  icon: <Check className="h-4 w-4" />,
                  tone: 'success',
                  onSelect: () => {
                    onToggleTask(radialTask.id);
                    if (radialState) {
                      dispatchShockwave({
                        x: radialState.x,
                        y: radialState.y,
                        tone: radialTask.status === 'done' ? 'neutral' : 'success',
                        count: 16,
                      });
                    }
                  },
                },
                {
                  id: 'focus',
                  label: 'Focus Core',
                  icon: <Timer className="h-4 w-4" />,
                  tone: 'accent',
                  onSelect: () => igniteSingularity(radialTask, radialState?.x, radialState?.y),
                },
                {
                  id: 'edit',
                  label: 'Inspect',
                  icon: <Pencil className="h-4 w-4" />,
                  onSelect: () => setEditingTaskId(radialTask.id),
                },
                {
                  id: 'priority',
                  label: 'Boost',
                  icon: <Target className="h-4 w-4" />,
                  onSelect: () => onCycleTaskPriority(radialTask.id),
                },
                {
                  id: 'link',
                  label: 'Tomorrow',
                  icon: <Link2 className="h-4 w-4" />,
                  onSelect: () => onRescheduleTask(radialTask.id, addDaysIso(todayIso, 1)),
                },
              ]
            : []
        }
      />

      {/* Glass HUD Task Inspector */}
      <GlassHudDrawer
        open={Boolean(editingTask)}
        onClose={() => setEditingTaskId(null)}
        badge="Orb Telemetry"
        title={editingTask?.title ?? 'Task Orb'}
        subtitle={editingTask ? `Due ${editingTask.dueDate || 'Unscheduled'}` : undefined}
        headerActions={
          editingTask ? (
            <button
              type="button"
              onClick={() => {
                onDeleteTask(editingTask.id);
                setEditingTaskId(null);
              }}
              aria-label="Delete orb"
              className="grid h-8 w-8 place-items-center rounded-full bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger)] hover:opacity-90 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ) : null
        }
      >
        {editingTask && (
          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Title
              </span>
              <input
                value={editingTask.title}
                onChange={(event) => onUpdateTask(editingTask.id, { title: event.target.value })}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.05)] px-3.5 py-2.5 text-[13.5px] text-[var(--text-primary)] outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Priority Orbit
                </span>
                <select
                  value={editingTask.priority}
                  onChange={(event) =>
                    onUpdateTask(editingTask.id, { priority: event.target.value as TaskPriority })
                  }
                  className="w-full rounded-xl bg-[rgba(255,248,238,0.05)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none"
                >
                  <option value="now" className="bg-[#101014]">Now (Inner Core)</option>
                  <option value="high" className="bg-[#101014]">High</option>
                  <option value="normal" className="bg-[#101014]">Normal</option>
                  <option value="low" className="bg-[#101014]">Low (Outer)</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Status
                </span>
                <select
                  value={editingTask.status}
                  onChange={(event) =>
                    onUpdateTask(editingTask.id, { status: event.target.value as TaskStatus })
                  }
                  className="w-full rounded-xl bg-[rgba(255,248,238,0.05)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none"
                >
                  <option value="todo" className="bg-[#101014]">Todo</option>
                  <option value="doing" className="bg-[#101014]">In Progress</option>
                  <option value="done" className="bg-[#101014]">Completed</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Due Date
                </span>
                <input
                  type="date"
                  value={editingTask.dueDate || ''}
                  onChange={(event) => onRescheduleTask(editingTask.id, event.target.value)}
                  className="w-full rounded-xl bg-[rgba(255,248,238,0.05)] px-3 py-2 font-mono text-[12.5px] text-[var(--text-primary)] outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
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
                  className="w-full rounded-xl bg-[rgba(255,248,238,0.05)] px-3 py-2 font-mono text-[12.5px] text-[var(--text-primary)] outline-none"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => {
                igniteSingularity(editingTask);
                setEditingTaskId(null);
              }}
              className="w-full rounded-full bg-[var(--accent-primary)] py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
            >
              Ignite in Focus Singularity
            </button>
          </div>
        )}
      </GlassHudDrawer>

      {/* Spawn Orb Drawer */}
      <GlassHudDrawer
        open={spawnerOpen}
        onClose={() => setSpawnerOpen(false)}
        badge="Gravitational Injector"
        title="Spawn Priority Orb"
        subtitle="Launches directly into today's orbital field"
      >
        <form onSubmit={handleCreateOrb} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Orb Directive
            </span>
            <input
              autoFocus
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              placeholder="Ship proposal, deep study block, review..."
              className="w-full rounded-xl bg-[rgba(255,248,238,0.05)] px-3.5 py-2.5 text-[13.5px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-faint)]"
            />
          </label>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Domain
              </span>
              <select
                value={newDomain}
                onChange={(event) => setNewDomain(event.target.value as DomainType)}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.05)] px-2.5 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
              >
                <option value="life" className="bg-[#101014]">Personal</option>
                {academicsEnabled && <option value="student" className="bg-[#101014]">Study</option>}
                {agencyEnabled && <option value="agency" className="bg-[#101014]">Agency</option>}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Orbit
              </span>
              <select
                value={newPriority}
                onChange={(event) => setNewPriority(event.target.value as TaskPriority)}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.05)] px-2.5 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
              >
                <option value="now" className="bg-[#101014]">Now</option>
                <option value="high" className="bg-[#101014]">High</option>
                <option value="normal" className="bg-[#101014]">Normal</option>
                <option value="low" className="bg-[#101014]">Low</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Min
              </span>
              <input
                type="number"
                min={5}
                max={180}
                value={newDuration}
                onChange={(event) => setNewDuration(event.target.value)}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.05)] px-2.5 py-2 font-mono text-[12.5px] text-[var(--text-primary)] outline-none"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={!newTitle.trim()}
            className="w-full rounded-full bg-[var(--accent-primary)] py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer"
          >
            Launch into Orbit
          </button>
        </form>
      </GlassHudDrawer>
    </div>
  );
};
