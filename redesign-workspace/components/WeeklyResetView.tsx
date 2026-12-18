import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  CalendarClock,
  Check,
  Inbox,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  CurrencyCode,
  OptionalModuleId,
  ProjectOrGoal,
  ProjectStatus,
  ReviewHorizon,
  ReviewRecord,
  TaskItem,
  VaultEntry,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import {
  addDaysIso,
  DEFAULT_ENABLED_MODULES,
  getWeekDaysIso,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { readPreferences } from '../utils/preferences';
import { listArchivedReviews, readLegacyWeeklyReflection, readReviewArchive } from '../utils/reviewStudio';
import {
  aggregatePeriodAnalytics,
  buildDefaultReviewRecord,
  computeHabitPeriodAdherence,
  computePeriodFocusTelemetry,
  getHorizonChecklist,
  getHorizonPromptSpec,
  getReviewPeriodBounds,
  mergeReviewsWithLegacyArchive,
} from '../utils/reviewStudioLogic';
import { buildExecutionRadarModel } from '../utils/visualDiagrams';
import { readPlannerOverrides } from '../utils/weeklyPlanner';
import {
  dispatchShockwave,
  dispatchShockwaveFromElement,
  GlassHudDrawer,
  PhysicsBodySeed,
  SpatialViewportStage,
  useSpatialPhysics,
} from './SpatialPhysicsEngine';

interface WeeklyResetViewProps {
  data: WorkspaceData;
  currencyCode: CurrencyCode;
  enabledModules?: OptionalModuleId[];
  storageScope?: string | null;
  isSignedIn?: boolean;
  onToggleResetStep: (stepId: string) => void;
  onClearResetSteps: () => void;
  onSaveReview: (review: ReviewRecord, toastMessage?: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onToggleTask?: (taskId: string) => void;
  onRescheduleTask?: (taskId: string, nextDueDate: string) => void;
  onUpdateTask?: (taskId: string, patch: Partial<TaskItem>) => void;
  onAddTask?: (task: TaskItem) => void;
  onDeleteTask?: (taskId: string) => void;
  onUpdateProjectStatus?: (projectId: string, status: ProjectStatus) => void;
  onUpdateProject?: (projectId: string, patch: Partial<ProjectOrGoal>) => void;
  onAddProject?: (project: ProjectOrGoal) => void;
  onAddVault?: (entry: VaultEntry) => void;
  onOpenAssistant?: () => void;
}

const HORIZON_TABS: Array<{ id: ReviewHorizon; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'quarterly', label: 'Quarterly' },
  { id: 'annual', label: 'Annual' },
];

export const WeeklyResetView: React.FC<WeeklyResetViewProps> = ({
  data,
  currencyCode,
  enabledModules = DEFAULT_ENABLED_MODULES,
  storageScope = null,
  onToggleResetStep,
  onSaveReview,
  onToggleTask,
  onRescheduleTask,
  onDeleteTask,
  onAddVault,
  onOpenAssistant,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const weekStartsOn = useMemo(() => readPreferences(storageScope).weekStartsOn, [storageScope]);
  const nextMondayIso = useMemo(() => {
    const thisWeek = getWeekDaysIso(todayIso, weekStartsOn);
    return addDaysIso(thisWeek[0].iso, 7);
  }, [todayIso, weekStartsOn]);

  const [horizon, setHorizon] = useState<ReviewHorizon>('weekly');
  const [anchorIso, setAnchorIso] = useState<string>(todayIso);
  const [hoveredAxisId, setHoveredAxisId] = useState<string | null>(null);
  const [debriefOpen, setDebriefOpen] = useState(false);
  const [selectedOrbId, setSelectedOrbId] = useState<string | null>(null);
  const [hoveredWell, setHoveredWell] = useState<'next_week' | 'backlog' | 'archive' | null>(null);
  const [newWinDraft, setNewWinDraft] = useState('');
  const [newPriorityDraft, setNewPriorityDraft] = useState('');

  const bounds = useMemo(
    () => getReviewPeriodBounds(horizon, anchorIso, weekStartsOn, todayIso),
    [horizon, anchorIso, weekStartsOn, todayIso],
  );
  const prevBounds = useMemo(
    () => getReviewPeriodBounds(horizon, bounds.previousAnchorIso, weekStartsOn, todayIso),
    [horizon, bounds.previousAnchorIso, weekStartsOn, todayIso],
  );

  const mergedReviews = useMemo(() => {
    const store = readReviewArchive(storageScope);
    const legacyArchived = listArchivedReviews(store);
    const legacyWeek = readLegacyWeeklyReflection(bounds.startDate);
    const extraLegacy = legacyWeek
      ? [
          {
            horizon: 'weekly' as const,
            periodKey: `weekly:${bounds.startDate}`,
            periodTitle: bounds.periodLabel,
            wins: legacyWeek.wins,
            lessons: '',
            bottleneck: legacyWeek.bottleneck,
            nextFocus: legacyWeek.nextFocus,
            updatedAt: todayIso,
          },
        ]
      : [];
    return mergeReviewsWithLegacyArchive(
      data.reviews,
      [...legacyArchived, ...extraLegacy],
      todayIso,
    );
  }, [data.reviews, storageScope, bounds.startDate, bounds.periodLabel, todayIso]);

  const activeReview: ReviewRecord = useMemo(() => {
    const found = mergedReviews.find((r) => r.periodKey === bounds.periodKey);
    if (found) {
      if (
        horizon === 'weekly' &&
        bounds.isCurrentPeriod &&
        found.stepDoneIds.length === 0 &&
        data.weeklyResetDoneIds.length > 0
      ) {
        return { ...found, stepDoneIds: data.weeklyResetDoneIds };
      }
      return found;
    }
    const base = buildDefaultReviewRecord(bounds, todayIso);
    if (horizon === 'weekly' && bounds.isCurrentPeriod && data.weeklyResetDoneIds.length > 0) {
      return { ...base, stepDoneIds: data.weeklyResetDoneIds };
    }
    return base;
  }, [mergedReviews, bounds, horizon, data.weeklyResetDoneIds, todayIso]);

  const plannerOverrides = useMemo(() => readPlannerOverrides(storageScope), [storageScope]);
  const analytics = useMemo(
    () => aggregatePeriodAnalytics(data, bounds, prevBounds, enabledModules, todayIso),
    [data, bounds, prevBounds, enabledModules, todayIso],
  );
  const focusTelemetry = useMemo(
    () => computePeriodFocusTelemetry(data, bounds.startDate, bounds.endDate, plannerOverrides.focusBlocks),
    [data, bounds.startDate, bounds.endDate, plannerOverrides.focusBlocks],
  );
  const prevFocusTelemetry = useMemo(
    () =>
      computePeriodFocusTelemetry(
        data,
        prevBounds.startDate,
        prevBounds.endDate,
        plannerOverrides.focusBlocks,
      ),
    [data, prevBounds.startDate, prevBounds.endDate, plannerOverrides.focusBlocks],
  );

  const radarModel = useMemo(
    () =>
      buildExecutionRadarModel({
        data,
        bounds,
        prevBounds,
        analytics,
        focusTelemetry,
        prevFocusTelemetry,
        enabledModules,
        currencyCode,
      }),
    [analytics, bounds, currencyCode, data, enabledModules, focusTelemetry, prevBounds, prevFocusTelemetry],
  );

  const habitAdherence = useMemo(
    () => computeHabitPeriodAdherence(data, bounds.startDate, bounds.endDate, todayIso),
    [bounds.endDate, bounds.startDate, data, todayIso],
  );

  const unfinishedTasks = useMemo(
    () =>
      data.tasks
        .filter(
          (t) =>
            t.status !== 'done' &&
            (!t.dueDate || t.dueDate <= bounds.endDate),
        )
        .slice(0, 14),
    [bounds.endDate, data.tasks],
  );

  // Spatial physics for Flick-to-Triage Gravity Well
  const wellHostRef = useRef<HTMLDivElement | null>(null);
  const [wellDims, setWellDims] = useState({ width: 640, height: 480 });

  useEffect(() => {
    const el = wellHostRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 120) {
        setWellDims({ width: Math.round(r.width), height: Math.max(460, Math.round(r.height)) });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const orbSeeds: PhysicsBodySeed[] = useMemo(
    () =>
      unfinishedTasks.map((task, idx) => {
        const cols = Math.max(2, Math.min(4, Math.ceil(unfinishedTasks.length / 2)));
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        return {
          id: task.id,
          anchorX: (wellDims.width / (cols + 1)) * (col + 1),
          anchorY: 96 + row * 72,
          radius: 26,
          orbitRadius: 8,
          orbitSpeed: 0.45 + (idx % 4) * 0.12,
          phase: idx * 1.1,
        };
      }),
    [unfinishedTasks, wellDims.width],
  );

  const { positions, setPointer, pinBody, releaseBody } = useSpatialPhysics({
    bodies: orbSeeds,
    width: wellDims.width,
    height: wellDims.height,
    attractCursor: true,
    magneticRadius: 145,
    magneticForce: 0.036,
  });

  const dragRef = useRef<{
    taskId: string;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    vx: number;
    vy: number;
    moved: boolean;
  } | null>(null);

  const executeTriage = (
    task: TaskItem,
    pocket: 'next_week' | 'backlog' | 'archive',
    clientX?: number,
    clientY?: number,
  ) => {
    if (pocket === 'next_week') {
      onRescheduleTask?.(task.id, nextMondayIso);
    } else if (pocket === 'backlog') {
      onAddVault?.({
        id: makeSafeId('vault'),
        kind: 'inbox',
        title: task.title,
        body: `Deferred from ${bounds.periodLabel} review.`,
        topic: 'Carry-over Triage',
        areaId: task.areaId || 'personal_dev',
        favorite: false,
        status: 'to_review',
        createdDate: todayIso,
      });
      onDeleteTask?.(task.id);
    } else {
      onToggleTask?.(task.id);
    }

    dispatchShockwave({
      x: clientX ?? window.innerWidth * 0.68,
      y: clientY ?? window.innerHeight * 0.7,
      tone: pocket === 'archive' ? 'success' : pocket === 'backlog' ? 'neutral' : 'accent',
      count: 16,
    });
    setSelectedOrbId(null);
  };

  const detectPocketFromY = (localX: number, localY: number, width: number, height: number) => {
    if (localY < height - 115) return null;
    if (localX < width / 3) return 'next_week' as const;
    if (localX < (width * 2) / 3) return 'backlog' as const;
    return 'archive' as const;
  };

  const persistReviewPatch = (patch: Partial<ReviewRecord>, toastMsg?: string) => {
    onSaveReview(
      {
        ...activeReview,
        ...patch,
        updatedDate: todayIso,
      },
      toastMsg,
    );
  };

  const selectedOrb = useMemo(
    () => unfinishedTasks.find((t) => t.id === selectedOrbId) ?? null,
    [selectedOrbId, unfinishedTasks],
  );

  // Morphing Radar Geometry (320x320 SVG)
  const radarSize = 330;
  const rCenter = radarSize / 2;
  const rMax = 112;
  const axes = radarModel.axes;
  const currentPolygonPoints = axes
    .map((ax, i) => {
      const angle = -Math.PI / 2 + (i / axes.length) * Math.PI * 2;
      const dist = (Math.max(8, ax.currentScore) / 100) * rMax;
      return `${(rCenter + Math.cos(angle) * dist).toFixed(1)},${(rCenter + Math.sin(angle) * dist).toFixed(1)}`;
    })
    .join(' ');
  const priorPolygonPoints = axes
    .map((ax, i) => {
      const angle = -Math.PI / 2 + (i / axes.length) * Math.PI * 2;
      const dist = (Math.max(8, ax.previousScore) / 100) * rMax;
      return `${(rCenter + Math.cos(angle) * dist).toFixed(1)},${(rCenter + Math.sin(angle) * dist).toFixed(1)}`;
    })
    .join(' ');

  const promptSpec = getHorizonPromptSpec(horizon);
  const checklist = getHorizonChecklist(horizon, enabledModules);

  return (
    <div className="oryn-module oryn-module--review mx-auto max-w-[1260px] space-y-6">
      {/* Top Floating Cadence Bar */}
      <header className="flex flex-col gap-3 rounded-2xl bg-[rgba(10,10,15,0.66)] px-5 py-3.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.07)] lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
              06 / EXECUTION RADAR &amp; TRIAGE
            </p>
            <h1 className="mt-0.5 text-[17px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              {bounds.periodLabel}
            </h1>
          </div>

          <div className="inline-flex items-center rounded-full bg-[rgba(255,248,238,0.05)] p-0.5">
            <button
              type="button"
              onClick={() => setAnchorIso(bounds.previousAnchorIso)}
              aria-label="Previous period"
              className="grid h-7 w-7 place-items-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ArrowLeft size={13} />
            </button>
            <button
              type="button"
              onClick={() => setAnchorIso(todayIso)}
              className="px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)] cursor-pointer"
            >
              Current
            </button>
            <button
              type="button"
              onClick={() => setAnchorIso(bounds.nextAnchorIso)}
              aria-label="Next period"
              className="grid h-7 w-7 place-items-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ArrowRight size={13} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-[rgba(255,248,238,0.05)] p-0.5">
            {HORIZON_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHorizon(tab.id)}
                className={`rounded-full px-3 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors cursor-pointer ${
                  horizon === tab.id
                    ? 'bg-[rgba(200,155,110,0.22)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setDebriefOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-4 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
          >
            <BookmarkCheck size={13} /> Debrief &amp; Save
          </button>
        </div>
      </header>

      {/* Main Split Void: Morphing Radar + Flick-to-Triage Gravity Well */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Morphing Multi-Domain Execution Radar */}
        <section
          aria-label="Multi-domain execution radar"
          className="lg:col-span-5 flex flex-col items-center rounded-3xl bg-[rgba(10,10,15,0.44)] px-5 py-6 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.06)]"
        >
          <div className="flex w-full items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
              5-Domain Radar
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--accent-primary)]">
              {analytics.current.tasksCompleted}/{analytics.current.tasksDue} tasks ·{' '}
              {Math.round((focusTelemetry.loggedMinutes / 60) * 10) / 10}h focus
            </span>
          </div>

          <svg viewBox={`0 0 ${radarSize} ${radarSize}`} className="mt-2 w-full max-w-[330px]">
            {[0.25, 0.5, 0.75, 1].map((ring) => {
              const pts = axes
                .map((_, i) => {
                  const angle = -Math.PI / 2 + (i / axes.length) * Math.PI * 2;
                  const dist = ring * rMax;
                  return `${(rCenter + Math.cos(angle) * dist).toFixed(1)},${(rCenter + Math.sin(angle) * dist).toFixed(1)}`;
                })
                .join(' ');
              return (
                <polygon
                  key={ring}
                  points={pts}
                  fill="none"
                  stroke="rgba(255,248,238,0.07)"
                  strokeWidth={1}
                />
              );
            })}

            {axes.map((ax, i) => {
              const angle = -Math.PI / 2 + (i / axes.length) * Math.PI * 2;
              const x2 = rCenter + Math.cos(angle) * rMax;
              const y2 = rCenter + Math.sin(angle) * rMax;
              const lx = rCenter + Math.cos(angle) * (rMax + 28);
              const ly = rCenter + Math.sin(angle) * (rMax + 24);
              const active = hoveredAxisId === ax.id;
              return (
                <g key={ax.id}>
                  <line
                    x1={rCenter}
                    y1={rCenter}
                    x2={x2}
                    y2={y2}
                    stroke="rgba(255,248,238,0.09)"
                  />
                  <text
                    x={lx}
                    y={ly}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="fill-[var(--text-secondary)] font-mono text-[9.5px] uppercase"
                    style={{ fill: active ? 'var(--accent-primary)' : undefined }}
                  >
                    {ax.label}
                  </text>
                </g>
              );
            })}

            {/* Prior Period Ghost Polygon */}
            <motion.polygon
              animate={{ points: priorPolygonPoints }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              fill="rgba(255,248,238,0.04)"
              stroke="rgba(255,248,238,0.22)"
              strokeDasharray="4 4"
              strokeWidth={1.2}
            />

            {/* Current Morphing Execution Polygon */}
            <motion.polygon
              animate={{ points: currentPolygonPoints }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              fill="rgba(200,155,110,0.24)"
              stroke="var(--accent-primary)"
              strokeWidth={2}
            />

            {/* Vertex Stars */}
            {axes.map((ax, i) => {
              const angle = -Math.PI / 2 + (i / axes.length) * Math.PI * 2;
              const dist = (Math.max(8, ax.currentScore) / 100) * rMax;
              const vx = rCenter + Math.cos(angle) * dist;
              const vy = rCenter + Math.sin(angle) * dist;
              return (
                <circle
                  key={`star-${ax.id}`}
                  cx={vx}
                  cy={vy}
                  r={hoveredAxisId === ax.id ? 6 : 4}
                  fill="var(--accent-primary)"
                  onMouseEnter={() => setHoveredAxisId(ax.id)}
                  onMouseLeave={() => setHoveredAxisId(null)}
                  className="cursor-pointer transition-all"
                />
              );
            })}
          </svg>

          {/* Compact Axis Telemetry */}
          <div className="mt-2 grid w-full grid-cols-5 gap-1.5 text-center font-mono text-[10px] tabular-nums">
            {axes.map((ax) => (
              <div
                key={ax.id}
                onMouseEnter={() => setHoveredAxisId(ax.id)}
                onMouseLeave={() => setHoveredAxisId(null)}
                className={`rounded-xl px-1.5 py-2 transition-colors ${
                  hoveredAxisId === ax.id ? 'bg-[rgba(200,155,110,0.16)]' : 'bg-[rgba(255,248,238,0.03)]'
                }`}
              >
                <span className="block truncate text-[8.5px] uppercase text-[var(--text-faint)]">
                  {ax.label.split(' ')[0]}
                </span>
                <span className="mt-0.5 block text-[13px] font-semibold text-[var(--text-primary)]">
                  {ax.currentScore}%
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 flex w-full items-center justify-between font-mono text-[10.5px] text-[var(--text-muted)]">
            <span>Habits tracked: {habitAdherence.length}</span>
            {onOpenAssistant && (
              <button
                type="button"
                onClick={onOpenAssistant}
                className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                <Sparkles size={12} /> Ask Assistant
              </button>
            )}
          </div>
        </section>

        {/* Right: Flick-to-Triage Gravity Well */}
        <section ref={wellHostRef} className="lg:col-span-7">
          <SpatialViewportStage
            minHeight={480}
            enablePanZoom={false}
            ariaLabel="Flick-to-Triage Gravity Well"
            topLeftHud={
              <div className="rounded-2xl bg-[rgba(10,10,15,0.68)] px-4 py-2 backdrop-blur-xl">
                <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                  FLICK-TO-TRIAGE WELL
                </p>
                <p className="text-[12.5px] font-medium text-[var(--text-primary)]">
                  {unfinishedTasks.length} unfinished orbs · Flick downward into a gravity pocket
                </p>
              </div>
            }
          >
            {({ width, height }) => (
              <div
                className="relative h-full w-full"
                style={{ minHeight: height }}
                onPointerMove={(event) => {
                  const r = event.currentTarget.getBoundingClientRect();
                  const lx = event.clientX - r.left;
                  const ly = event.clientY - r.top;
                  setPointer(lx, ly, true);

                  if (dragRef.current) {
                    const d = dragRef.current;
                    if (Math.hypot(event.clientX - d.startX, event.clientY - d.startY) > 5) {
                      d.moved = true;
                    }
                    d.vx = lx - d.lastX;
                    d.vy = ly - d.lastY;
                    d.lastX = lx;
                    d.lastY = ly;
                    pinBody(d.taskId, lx, ly);
                    setHoveredWell(detectPocketFromY(lx, ly, width, height));
                  }
                }}
                onPointerLeave={() => setPointer(width / 2, height / 2, false)}
                onPointerUp={(event) => {
                  const active = dragRef.current;
                  if (!active) return;
                  dragRef.current = null;

                  const r = event.currentTarget.getBoundingClientRect();
                  const lx = event.clientX - r.left;
                  const ly = event.clientY - r.top;
                  const projectedY = ly + active.vy * 4.5;
                  const projectedX = lx + active.vx * 4.5;
                  const pocket =
                    detectPocketFromY(lx, ly, width, height) ??
                    (active.vy > 4 ? detectPocketFromY(projectedX, projectedY, width, height) : null);
                  const task = unfinishedTasks.find((t) => t.id === active.taskId);

                  if (active.moved && pocket && task) {
                    executeTriage(task, pocket, event.clientX, event.clientY);
                  } else {
                    releaseBody(active.taskId, active.vx * 0.5, active.vy * 0.5);
                  }
                  setHoveredWell(null);
                }}
              >
                {/* Floating Unfinished Task Orbs */}
                {unfinishedTasks.map((task) => {
                  const pos = positions[task.id] ?? { x: width / 2, y: 120 };
                  return (
                    <div
                      key={task.id}
                      data-spatial-interactive="true"
                      style={{ left: pos.x, top: pos.y }}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        dragRef.current = {
                          taskId: task.id,
                          startX: event.clientX,
                          startY: event.clientY,
                          lastX: pos.x,
                          lastY: pos.y,
                          vx: 0,
                          vy: 0,
                          moved: false,
                        };
                      }}
                      onClick={(event) => {
                        event.stopPropagation();
                        if (dragRef.current?.moved) return;
                        setSelectedOrbId(task.id);
                      }}
                      className="absolute z-20 -translate-x-1/2 -translate-y-1/2 flex max-w-[180px] items-center gap-2 rounded-full bg-[rgba(16,16,24,0.86)] px-3.5 py-2 backdrop-blur-xl shadow-[0_12px_28px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,248,238,0.14)] hover:scale-105 cursor-grab active:cursor-grabbing"
                    >
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-primary)] shadow-[0_0_8px_var(--accent-primary)]" />
                      <span className="truncate text-[12px] font-medium text-[var(--text-primary)]">
                        {task.title}
                      </span>
                    </div>
                  );
                })}

                {unfinishedTasks.length === 0 && (
                  <div className="pointer-events-none absolute inset-x-0 top-36 text-center">
                    <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--semantic-success)]">
                      Zero carry-over orbs · Gravity well balanced
                    </p>
                  </div>
                )}

                {/* Bottom 3 Gravity Pockets */}
                <div className="absolute inset-x-3 bottom-3 grid grid-cols-3 gap-3">
                  {[
                    {
                      id: 'next_week' as const,
                      label: 'Next Week',
                      sub: nextMondayIso,
                      icon: <CalendarClock size={16} />,
                      color: 'var(--accent-primary)',
                    },
                    {
                      id: 'backlog' as const,
                      label: 'Backlog',
                      sub: 'Move to Inbox',
                      icon: <Inbox size={16} />,
                      color: 'var(--entity-life)',
                    },
                    {
                      id: 'archive' as const,
                      label: 'Archive',
                      sub: 'Complete orb',
                      icon: <Archive size={16} />,
                      color: 'var(--semantic-success)',
                    },
                  ].map((pocket) => {
                    const active = hoveredWell === pocket.id;
                    return (
                      <div
                        key={pocket.id}
                        className={`flex flex-col items-center justify-center rounded-2xl py-4 backdrop-blur-xl transition-all ${
                          active
                            ? 'scale-105 bg-[rgba(200,155,110,0.2)]'
                            : 'bg-[rgba(12,12,18,0.68)]'
                        }`}
                        style={{
                          boxShadow: active
                            ? `0 0 36px ${pocket.color}, inset 0 1px 0 rgba(255,248,238,0.2)`
                            : 'inset 0 1px 0 rgba(255,248,238,0.06)',
                        }}
                      >
                        <span style={{ color: pocket.color }}>{pocket.icon}</span>
                        <span className="mt-1 font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-primary)]">
                          {pocket.label}
                        </span>
                        <span className="text-[10px] text-[var(--text-faint)]">{pocket.sub}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </SpatialViewportStage>
        </section>
      </div>

      {/* Accessible Orb Triage Drawer */}
      <GlassHudDrawer
        open={Boolean(selectedOrb)}
        onClose={() => setSelectedOrbId(null)}
        badge="Gravity Triage"
        title={selectedOrb?.title ?? ''}
        subtitle={`Due ${selectedOrb?.dueDate || 'Unscheduled'}`}
      >
        {selectedOrb && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => executeTriage(selectedOrb, 'next_week')}
              className="w-full rounded-full bg-[var(--accent-primary)] py-2.5 font-mono text-[11px] font-semibold uppercase text-[var(--text-on-accent)] cursor-pointer"
            >
              Shift to Next Week ({nextMondayIso})
            </button>
            <button
              type="button"
              onClick={() => executeTriage(selectedOrb, 'backlog')}
              className="w-full rounded-full bg-[rgba(255,248,238,0.08)] py-2.5 font-mono text-[11px] uppercase text-[var(--text-primary)] cursor-pointer"
            >
              Move to Inbox Backlog
            </button>
            <button
              type="button"
              onClick={() => executeTriage(selectedOrb, 'archive')}
              className="w-full rounded-full bg-[rgba(107,158,126,0.22)] py-2.5 font-mono text-[11px] uppercase text-[var(--semantic-success)] cursor-pointer"
            >
              Archive &amp; Mark Done
            </button>
          </div>
        )}
      </GlassHudDrawer>

      {/* Debrief & Review Persistence Drawer */}
      <GlassHudDrawer
        open={debriefOpen}
        onClose={() => setDebriefOpen(false)}
        badge={`${horizon} review`}
        title={bounds.periodLabel}
        widthClassName="max-w-[520px]"
      >
        <div className="space-y-5">
          {/* Cadence Checklist */}
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Cadence Ritual
            </p>
            {checklist.map((step) => {
              const done = activeReview.stepDoneIds.includes(step.id);
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={(e) => {
                    if (horizon === 'weekly' && bounds.isCurrentPeriod) {
                      onToggleResetStep(step.id);
                    }
                    const nextSteps = done
                      ? activeReview.stepDoneIds.filter((id) => id !== step.id)
                      : [...activeReview.stepDoneIds, step.id];
                    persistReviewPatch({ stepDoneIds: nextSteps });
                    if (!done) dispatchShockwaveFromElement(e.currentTarget, { tone: 'success', count: 10 });
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl bg-[rgba(255,248,238,0.04)] px-3 py-2 text-left text-[12.5px] cursor-pointer"
                >
                  <span
                    className={`grid h-4 w-4 place-items-center rounded-full ${
                      done
                        ? 'bg-[var(--semantic-success)] text-[var(--text-on-accent)]'
                        : 'bg-[rgba(255,248,238,0.1)] text-transparent'
                    }`}
                  >
                    <Check size={10} strokeWidth={2.5} />
                  </span>
                  <span className={done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}>
                    {step.title}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Reflection Summary */}
          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              {promptSpec.summaryTitle}
            </span>
            <textarea
              rows={4}
              value={activeReview.reflectionSummary}
              onChange={(event) => persistReviewPatch({ reflectionSummary: event.target.value })}
              placeholder="Synthesize signal vs noise..."
              className="w-full rounded-xl bg-[rgba(255,248,238,0.05)] p-3 text-[13px] text-[var(--text-primary)] outline-none"
            />
          </label>

          {/* Wins */}
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Key Wins ({activeReview.wins.length})
            </p>
            {activeReview.wins.map((w, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 rounded-xl bg-[rgba(255,248,238,0.04)] px-3 py-2 text-[12.5px]">
                <span className="text-[var(--text-primary)]">{w}</span>
                <button
                  type="button"
                  onClick={() =>
                    persistReviewPatch({ wins: activeReview.wins.filter((_, i) => i !== idx) })
                  }
                  className="text-[var(--text-faint)] hover:text-[var(--semantic-danger)] cursor-pointer"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!newWinDraft.trim()) return;
                persistReviewPatch({ wins: [...activeReview.wins, newWinDraft.trim()] });
                setNewWinDraft('');
              }}
              className="flex gap-2"
            >
              <input
                value={newWinDraft}
                onChange={(e) => setNewWinDraft(e.target.value)}
                placeholder="Log win..."
                className="flex-1 rounded-full bg-[rgba(255,248,238,0.05)] px-3.5 py-1.5 text-[12px] text-[var(--text-primary)] outline-none"
              />
              <button
                type="submit"
                disabled={!newWinDraft.trim()}
                className="rounded-full bg-[rgba(255,248,238,0.1)] px-3 py-1.5 font-mono text-[10px] uppercase text-[var(--text-primary)] cursor-pointer"
              >
                <Plus size={12} />
              </button>
            </form>
          </div>

          {/* Next Commitments */}
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Next Period Priorities ({activeReview.nextPriorities.length})
            </p>
            {activeReview.nextPriorities.map((p, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 rounded-xl bg-[rgba(255,248,238,0.04)] px-3 py-2 text-[12.5px]">
                <span className="text-[var(--text-primary)]">{p}</span>
                <button
                  type="button"
                  onClick={() =>
                    persistReviewPatch({
                      nextPriorities: activeReview.nextPriorities.filter((_, i) => i !== idx),
                    })
                  }
                  className="text-[var(--text-faint)] hover:text-[var(--semantic-danger)] cursor-pointer"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!newPriorityDraft.trim()) return;
                persistReviewPatch({
                  nextPriorities: [...activeReview.nextPriorities, newPriorityDraft.trim()],
                });
                setNewPriorityDraft('');
              }}
              className="flex gap-2"
            >
              <input
                value={newPriorityDraft}
                onChange={(e) => setNewPriorityDraft(e.target.value)}
                placeholder="Lock next commitment..."
                className="flex-1 rounded-full bg-[rgba(255,248,238,0.05)] px-3.5 py-1.5 text-[12px] text-[var(--text-primary)] outline-none"
              />
              <button
                type="submit"
                disabled={!newPriorityDraft.trim()}
                className="rounded-full bg-[rgba(255,248,238,0.1)] px-3 py-1.5 font-mono text-[10px] uppercase text-[var(--text-primary)] cursor-pointer"
              >
                <Plus size={12} />
              </button>
            </form>
          </div>

          <button
            type="button"
            onClick={() => {
              persistReviewPatch(
                { status: 'completed' },
                `Saved ${bounds.periodLabel} review.`,
              );
              setDebriefOpen(false);
              dispatchShockwave({
                x: window.innerWidth / 2,
                y: window.innerHeight / 2,
                tone: 'success',
                count: 18,
              });
            }}
            className="w-full rounded-full bg-[var(--accent-primary)] py-2.5 font-mono text-[11px] font-semibold uppercase text-[var(--text-on-accent)] cursor-pointer"
          >
            Seal &amp; Persist Review
          </button>
        </div>
      </GlassHudDrawer>
    </div>
  );
};
