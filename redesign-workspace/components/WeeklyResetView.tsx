import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  CalendarClock,
  Check,
  Inbox,
  Plus,
  RotateCcw,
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
import { HeroMetricsRow, SlideOverDrawer, ViewHeader } from './DesignSystem';
import { PerformanceDomainFilter, PerformanceStudio } from './PerformanceStudio';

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
  onNavigate,
  onToggleTask,
  onRescheduleTask,
  onDeleteTask,
  onUpdateProjectStatus,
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
  const [domainFilter, setDomainFilter] = useState<PerformanceDomainFilter>('all');
  const [hoveredAxisId, setHoveredAxisId] = useState<string | null>(null);
  const [debriefOpen, setDebriefOpen] = useState(false);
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
        domainFilter,
      }),
    [analytics, bounds, currencyCode, data, domainFilter, enabledModules, focusTelemetry, prevBounds, prevFocusTelemetry],
  );

  const habitAdherence = useMemo(
    () => computeHabitPeriodAdherence(data, bounds.startDate, bounds.endDate, todayIso),
    [bounds.endDate, bounds.startDate, data, todayIso],
  );

  const unfinishedTasks = useMemo(
    () =>
      data.tasks.filter(
        (t) =>
          t.status !== 'done' &&
          (!t.dueDate || t.dueDate <= bounds.endDate),
      ),
    [bounds.endDate, data.tasks],
  );

  const executeTriage = (
    task: TaskItem,
    pocket: 'next_week' | 'backlog' | 'archive',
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

  // Solid 1px Radar Geometry
  const radarSize = 310;
  const rCenter = radarSize / 2;
  const rMax = 104;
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
  const completedStepsCount = checklist.filter((s) =>
    activeReview.stepDoneIds.includes(s.id),
  ).length;

  return (
    <div className="oryn-module oryn-module--review space-y-6">
      <ViewHeader
        entity="accent"
        icon={<RotateCcw className="h-5 w-5" strokeWidth={1.6} />}
        title={`Review Studio · ${bounds.periodLabel}`}
        subtitle={`Period comparison, carry-over triage, and ${horizon} debrief ritual.`}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            {/* Period Stepper */}
            <div className="inline-flex items-center rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <button
                type="button"
                onClick={() => setAnchorIso(bounds.previousAnchorIso)}
                aria-label="Previous period"
                className="grid h-7 w-7 place-items-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setAnchorIso(todayIso)}
                className="h-7 border-x border-[var(--border-subtle)] px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Current
              </button>
              <button
                type="button"
                onClick={() => setAnchorIso(bounds.nextAnchorIso)}
                aria-label="Next period"
                className="grid h-7 w-7 place-items-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Horizon Cadence Switcher */}
            <div className="inline-flex rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
              {HORIZON_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHorizon(tab.id)}
                  className={`h-6 rounded-[3px] px-2 font-mono text-[10px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                    horizon === tab.id
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {onOpenAssistant && (
              <button
                type="button"
                onClick={onOpenAssistant}
                className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Sparkles className="h-3 w-3" /> Audit
              </button>
            )}

            <button
              type="button"
              onClick={() => setDebriefOpen(true)}
              className="inline-flex h-7 items-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-3 text-[12px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookmarkCheck className="h-3.5 w-3.5" />
              Debrief ({completedStepsCount}/{checklist.length})
            </button>
          </div>
        }
      />

      <HeroMetricsRow
        items={[
          {
            label: 'Tasks Done',
            value: `${analytics.current.tasksCompleted}/${analytics.current.tasksDue}`,
            subtext: `prev ${analytics.previous.tasksCompleted}`,
          },
          {
            label: 'Completion',
            value:
              analytics.current.completionRate !== null
                ? `${analytics.current.completionRate}%`
                : '—',
          },
          {
            label: 'Habit Adherence',
            value:
              analytics.current.habitAdherenceRate !== null
                ? `${analytics.current.habitAdherenceRate}%`
                : '—',
            subtext: `${habitAdherence.length} habits`,
          },
          {
            label: 'Focus Volume',
            value: `${(Math.round((focusTelemetry.loggedMinutes / 60) * 10) / 10).toFixed(1)}h`,
            subtext: `${unfinishedTasks.length} carry-over`,
          },
        ]}
      />

      {/* Primary Executive Grid: Solid Multi-Axis Radar + Period Comparison + Carry-Over Triage Table */}
      <div className="oryn-view-enter grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Solid 1px Multi-Axis Performance Chart & Delta Bars */}
        <section
          aria-label="Multi-axis performance comparison"
          className="lg:col-span-5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                Execution Balance
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                {bounds.shortLabel} vs {prevBounds.shortLabel}
              </p>
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-3 bg-[var(--accent-primary)]" /> Current
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-px w-3 bg-[var(--text-muted)]" /> Prior
              </span>
            </div>
          </div>

          <div className="flex justify-center">
            <svg viewBox={`0 0 ${radarSize} ${radarSize}`} className="w-full max-w-[300px]">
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
                    stroke="var(--border-subtle)"
                    strokeWidth={1}
                  />
                );
              })}

              {axes.map((ax, i) => {
                const angle = -Math.PI / 2 + (i / axes.length) * Math.PI * 2;
                const x2 = rCenter + Math.cos(angle) * rMax;
                const y2 = rCenter + Math.sin(angle) * rMax;
                const lx = rCenter + Math.cos(angle) * (rMax + 24);
                const ly = rCenter + Math.sin(angle) * (rMax + 20);
                const active = hoveredAxisId === ax.id;
                return (
                  <g key={ax.id}>
                    <line
                      x1={rCenter}
                      y1={rCenter}
                      x2={x2}
                      y2={y2}
                      stroke="var(--border-subtle)"
                      strokeWidth={1}
                    />
                    <text
                      x={lx}
                      y={ly}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      className="font-mono text-[9.5px] uppercase"
                      fill={active ? 'var(--accent-primary)' : 'var(--text-secondary)'}
                    >
                      {ax.label.split(' ')[0]}
                    </text>
                  </g>
                );
              })}

              {/* Prior Period Morphing Solid Polygon */}
              <motion.polygon
                initial={false}
                animate={{ points: priorPolygonPoints }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                fill="rgba(243,240,234,0.03)"
                stroke="var(--border-strong)"
                strokeWidth={1}
              />

              {/* Current Execution Morphing Solid Polygon */}
              <motion.polygon
                initial={false}
                animate={{ points: currentPolygonPoints }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                fill="rgba(243,240,234,0.14)"
                stroke="var(--accent-primary)"
                strokeWidth={1.5}
              />

              {axes.map((ax, i) => {
                const angle = -Math.PI / 2 + (i / axes.length) * Math.PI * 2;
                const dist = (Math.max(8, ax.currentScore) / 100) * rMax;
                const vx = rCenter + Math.cos(angle) * dist;
                const vy = rCenter + Math.sin(angle) * dist;
                return (
                  <motion.circle
                    key={`pt-${ax.id}`}
                    initial={false}
                    animate={{ cx: vx, cy: vy, r: hoveredAxisId === ax.id ? 4.5 : 3 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    fill="var(--accent-primary)"
                    onMouseEnter={() => setHoveredAxisId(ax.id)}
                    onMouseLeave={() => setHoveredAxisId(null)}
                    className="cursor-pointer"
                  />
                );
              })}
            </svg>
          </div>

          {/* Executive Period Comparison Delta Bars */}
          <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-2">
            {axes.map((ax) => {
              const delta = ax.currentScore - ax.previousScore;
              return (
                <div
                  key={ax.id}
                  onMouseEnter={() => setHoveredAxisId(ax.id)}
                  onMouseLeave={() => setHoveredAxisId(null)}
                  className={`flex items-center justify-between gap-3 py-2 px-1 transition-colors ${
                    hoveredAxisId === ax.id ? 'bg-[var(--bg-hover)]' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="truncate font-medium text-[var(--text-primary)]">{ax.label}</span>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                        {ax.currentScore}%{' '}
                        <span className="text-[var(--text-faint)]">
                          ({delta > 0 ? `+${delta}` : delta})
                        </span>
                      </span>
                    </div>
                    <div className="mt-1 h-[2px] w-full bg-[var(--bg-sunken)]">
                      <div
                        className="oryn-progress-fill h-full bg-[var(--accent-primary)]"
                        style={{ width: `${Math.max(4, ax.currentScore)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Interactive Carry-Over Triage Table */}
        <section
          aria-label="Carry-over triage table"
          className="lg:col-span-7 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
            <div>
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                Carry-Over Triage
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Resolve open items scheduled through {bounds.endDate} before sealing review.
              </p>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {unfinishedTasks.length} open
            </span>
          </div>

          {unfinishedTasks.length === 0 ? (
            <div className="p-10 text-center text-[13px] text-[var(--text-muted)]">
              Zero open carry-over tasks for {bounds.periodLabel}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
                    <th className="py-2 pl-5 pr-3 text-left font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      Task
                    </th>
                    <th className="px-3 py-2 text-left font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      Due
                    </th>
                    <th className="py-2 pr-5 text-right font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      Triage Action
                    </th>
                  </tr>
                </thead>
                <tbody className="oryn-stagger-rows divide-y divide-[var(--border-subtle)]">
                  {unfinishedTasks.slice(0, 16).map((task, idx) => {
                    const isOverdue = Boolean(task.dueDate && task.dueDate < todayIso);
                    return (
                      <tr key={task.id} style={{ '--index': idx } as React.CSSProperties} className="hover:bg-[var(--bg-hover)] transition-colors">
                        <td className="py-2.5 pl-5 pr-3">
                          <p className="truncate max-w-[260px] text-[13px] font-medium text-[var(--text-primary)]">
                            {task.title}
                          </p>
                          <p className="font-mono text-[10px] uppercase text-[var(--text-faint)]">
                            {task.domain} · {task.priority}
                          </p>
                        </td>
                        <td
                          className={`px-3 py-2.5 font-mono text-[11px] tabular-nums whitespace-nowrap ${
                            isOverdue ? 'text-[var(--semantic-danger)]' : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {task.dueDate || 'Unscheduled'}
                        </td>
                        <td className="py-2.5 pr-5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => executeTriage(task, 'next_week')}
                              title={`Reschedule to ${nextMondayIso}`}
                              className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-sunken)] px-2 text-[11px] text-[var(--text-primary)] hover:bg-[var(--bg-active)] cursor-pointer whitespace-nowrap"
                            >
                              <CalendarClock className="h-3 w-3" /> Next Week
                            </button>
                            <button
                              type="button"
                              onClick={() => executeTriage(task, 'backlog')}
                              title="Move to Inbox backlog"
                              className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] px-2 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer whitespace-nowrap"
                            >
                              <Inbox className="h-3 w-3" /> Backlog
                            </button>
                            <button
                              type="button"
                              onClick={() => executeTriage(task, 'archive')}
                              title="Mark complete"
                              className="inline-flex h-7 items-center gap-1 rounded-[4px] bg-[var(--accent-primary)] px-2 text-[11px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] cursor-pointer whitespace-nowrap"
                            >
                              <Archive className="h-3 w-3" /> Done
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Period Audit & Telemetry Studio */}
      <PerformanceStudio
        data={data}
        currencyCode={currencyCode}
        enabledModules={enabledModules}
        bounds={bounds}
        prevBounds={prevBounds}
        analytics={analytics}
        habitAdherence={habitAdherence}
        focusTelemetry={focusTelemetry}
        prevFocusTelemetry={prevFocusTelemetry}
        domainFilter={domainFilter}
        onChangeDomainFilter={setDomainFilter}
        sectionMode="audit"
        onUpdateProjectStatus={onUpdateProjectStatus}
        onNavigate={onNavigate}
      />

      {/* Debrief & Review Persistence SlideOverDrawer */}
      <SlideOverDrawer
        open={debriefOpen}
        onClose={() => setDebriefOpen(false)}
        title={`${bounds.periodLabel} Debrief`}
        subtitle={`${horizon.toUpperCase()} REVIEW · ${activeReview.status.toUpperCase()}`}
        footer={
          <button
            type="button"
            onClick={() => {
              persistReviewPatch(
                { status: 'completed' },
                `Saved ${bounds.periodLabel} review.`,
              );
              setDebriefOpen(false);
            }}
            className="w-full h-9 rounded-[4px] bg-[var(--accent-primary)] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
          >
            Seal &amp; Save Review
          </button>
        }
      >
        <div className="space-y-5">
          {/* Cadence Checklist */}
          <div className="space-y-1.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Cadence Checklist ({completedStepsCount}/{checklist.length})
            </p>
            <div className="divide-y divide-[var(--border-subtle)] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
              {checklist.map((step) => {
                const done = activeReview.stepDoneIds.includes(step.id);
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => {
                      if (horizon === 'weekly' && bounds.isCurrentPeriod) {
                        onToggleResetStep(step.id);
                      }
                      const nextSteps = done
                        ? activeReview.stepDoneIds.filter((id) => id !== step.id)
                        : [...activeReview.stepDoneIds, step.id];
                      persistReviewPatch({ stepDoneIds: nextSteps });
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12.5px] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <span
                      data-checked={done ? 'true' : 'false'}
                      className={`oryn-check-pop grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border ${
                        done
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                          : 'border-[var(--border-strong)] text-transparent'
                      }`}
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
                    </span>
                    <span
                      data-struck={done ? 'true' : 'false'}
                      className={`oryn-strike-line ${done ? 'text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}
                    >
                      {step.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reflection Summary */}
          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              {promptSpec.summaryTitle}
            </span>
            <textarea
              rows={4}
              value={activeReview.reflectionSummary}
              onChange={(event) => persistReviewPatch({ reflectionSummary: event.target.value })}
              placeholder="Synthesize wins, bottlenecks, and key adjustments..."
              className="ui-input w-full p-3 text-[13px]"
            />
          </label>

          {/* Wins */}
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Key Wins ({activeReview.wins.length})
            </p>
            {activeReview.wins.map((w, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-3 py-2 text-[12.5px]"
              >
                <span className="text-[var(--text-primary)]">{w}</span>
                <button
                  type="button"
                  onClick={() =>
                    persistReviewPatch({ wins: activeReview.wins.filter((_, i) => i !== idx) })
                  }
                  className="text-[var(--text-faint)] hover:text-[var(--semantic-danger)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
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
                placeholder="Log key win..."
                className="ui-input flex-1 px-3 py-1.5 text-[12px]"
              />
              <button
                type="submit"
                disabled={!newWinDraft.trim()}
                className="grid h-8 w-8 place-items-center rounded-[4px] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>

          {/* Next Period Priorities */}
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Next Period Priorities ({activeReview.nextPriorities.length})
            </p>
            {activeReview.nextPriorities.map((p, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-3 py-2 text-[12.5px]"
              >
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
                  <Trash2 className="h-3.5 w-3.5" />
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
                placeholder="Commit next period priority..."
                className="ui-input flex-1 px-3 py-1.5 text-[12px]"
              />
              <button
                type="submit"
                disabled={!newPriorityDraft.trim()}
                className="grid h-8 w-8 place-items-center rounded-[4px] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      </SlideOverDrawer>
    </div>
  );
};
