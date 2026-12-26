import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, CheckCircle2, Dumbbell, SlidersHorizontal, Sparkles } from 'lucide-react';
import type { IntelligenceEngineId } from '../../core/billingPlans';
import { AgencyClient, HabitItem, OsCalendarEvent, ProjectOrGoal, TaskItem, UserLifeProfile, VaultEntry, WorkspaceView } from '../../types/os';
import {
  build30DayGymHeatmap,
  calculateWeeklyTrainingAdherence,
  GYM_STATE_UPDATED_EVENT,
  GymTrainingState,
  readGymState,
} from '../../core/gymTraining';
import {
  calculateAreaBalance,
  calculateProjectProgress,
  calculateWeeklySnapshot,
  toLocalIsoDate,
  WEEKLY_RESET_STEPS,
} from '../../core/osEngine';
import {
  buildRoomStarterAction,
  computeWeeklyAdaptationSuggestion,
  dismissWeeklySuggestion,
  isWeeklySuggestionDismissed,
  readWorkspaceUsageLog,
} from '../../core/lifeProfile';
import {
  build30DayHabitHeatmap,
  buildWeeklyFocusSeries,
  calculateIdentityLedger,
  formatWeeklyReflectionPrompts,
  GuidedReflectionPrompts,
  isWeekendDate,
  parseWeeklyReflectionPrompts,
  readFocusHistoryMap,
} from '../../core/reviewAnalytics';
import {
  FreshWeekLockRecord,
  getIsoWeekKey,
  readFreshWeekLock,
  writeFreshWeekLock,
} from '../../core/todayMomentum';
import { AnimatedCheck, AnimatedCounter, SlidingPillTabs } from '../MotionPrimitives';
import { HabitConsistencyHeatmap30, WeeklyFocusHoursChart } from '../workspace/AnalyticsCharts';
import { LifeBalanceRadar } from './LifeBalanceRadar';
import { EmptyState, MiniRing, RoomCard, RoomMetaLine, SectionHeading } from './OsPrimitives';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import { cn } from '../../lib/utils';

interface ReviewViewProps {
  ownerId?: string;
  doneIds: string[];
  onToggleStep: (id: string) => void;
  reflection: string;
  onChangeReflection: (value: string) => void;
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  habits?: HabitItem[];
  events: OsCalendarEvent[];
  clients?: AgencyClient[];
  vault?: VaultEntry[];
  userLifeProfile?: UserLifeProfile;
  gymEnabled?: boolean;
  onOpenArchitect?: () => void;
  onNavigate?: (view: WorkspaceView) => void;
  onLockInFreshWeek?: (nextOneThing: string) => Promise<boolean | void> | boolean | void;
  onOpenAiEngine?: (engine: IntelligenceEngineId, prompt: string) => void;
}

const QUIET_TRANSITION = { duration: 0.18, ease: [0.16, 1, 0.3, 1] as const };

const REFLECTION_FIELDS: Array<{
  key: keyof GuidedReflectionPrompts;
  label: string;
  helper: string;
  placeholder: string;
  rows: number;
}> = [
  {
    key: 'biggestWin',
    label: 'Biggest Win',
    helper: 'What shipped, trained, or stayed consistent this week?',
    placeholder: 'A deliverable shipped, training block kept, or habit held…',
    rows: 3,
  },
  {
    key: 'whatSlipped',
    label: 'What Slipped',
    helper: 'Without guilt — where did friction, overload, or drift show up?',
    placeholder: 'A stalled draft, overbooked day, or recovery boundary that bent…',
    rows: 2,
  },
  {
    key: 'nextOneThing',
    label: "Next Week's One Thing",
    helper: 'If only one build or discipline goal moves next week, what is it?',
    placeholder: 'The single milestone or habit anchor that makes next week count…',
    rows: 2,
  },
];

export function ReviewView({
  ownerId = 'preview',
  doneIds,
  onToggleStep,
  reflection,
  onChangeReflection,
  projects,
  tasks,
  habits = [],
  events,
  clients = [],
  vault = [],
  userLifeProfile,
  gymEnabled = true,
  onOpenArchitect,
  onNavigate,
  onLockInFreshWeek,
  onOpenAiEngine,
}: ReviewViewProps) {
  const todayIso = toLocalIsoDate();
  const safeOwnerId = ownerId || 'preview';
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [balanceView, setBalanceView] = useState<'radar' | 'bars'>('radar');
  const [heatmapTab, setHeatmapTab] = useState<'habits' | 'gym'>('habits');
  const [dismissedWeek, setDismissedWeek] = useState<string | null>(null);
  const [lockingWeek, setLockingWeek] = useState(false);
  const [freshWeekBundle, setFreshWeekBundle] = useState<{
    owner: string;
    record: FreshWeekLockRecord | null;
  }>(() => ({
    owner: safeOwnerId,
    record: readFreshWeekLock(safeOwnerId, todayIso),
  }));
  const [promptDraft, setPromptDraft] = useState<{
    serialized: string;
    prompts: GuidedReflectionPrompts;
  }>(() => ({
    serialized: reflection,
    prompts: parseWeeklyReflectionPrompts(reflection),
  }));

  const [gymBundle, setGymBundle] = useState<{ owner: string; state: GymTrainingState }>(() => ({
    owner: safeOwnerId,
    state: readGymState(safeOwnerId),
  }));

  const gymState = useMemo(
    () => (gymBundle.owner === safeOwnerId ? gymBundle.state : readGymState(safeOwnerId)),
    [gymBundle, safeOwnerId]
  );

  const freshWeekLock = useMemo(
    () =>
      freshWeekBundle.owner === safeOwnerId
        ? freshWeekBundle.record
        : readFreshWeekLock(safeOwnerId, todayIso),
    [freshWeekBundle, safeOwnerId, todayIso]
  );

  useEffect(() => {
    const sync = () => {
      setGymBundle({ owner: safeOwnerId, state: readGymState(safeOwnerId) });
    };
    window.addEventListener(GYM_STATE_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(GYM_STATE_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [safeOwnerId]);
  const isWeekend = useMemo(() => isWeekendDate(), []);
  const safeDoneIds = Array.isArray(doneIds) ? doneIds : [];
  const completedCount = WEEKLY_RESET_STEPS.filter((s) => safeDoneIds.includes(s.id)).length;
  const pct = Math.round((completedCount / WEEKLY_RESET_STEPS.length) * 100);
  const allComplete = completedCount === WEEKLY_RESET_STEPS.length;

  const balance = useMemo(() => calculateAreaBalance(projects, tasks, events), [projects, tasks, events]);
  const snapshot = useMemo(
    () => calculateWeeklySnapshot(tasks, habits, projects, events, todayIso),
    [tasks, habits, projects, events, todayIso]
  );

  const heatmapCells = useMemo(
    () => build30DayHabitHeatmap(habits, todayIso),
    [habits, todayIso]
  );

  const gymHeatmapCells = useMemo(
    () => build30DayGymHeatmap(gymState, todayIso),
    [gymState, todayIso]
  );

  const gymAdherence = useMemo(
    () => calculateWeeklyTrainingAdherence(gymState, todayIso),
    [gymState, todayIso]
  );

  const weeklyFocusSeries = useMemo(() => {
    const focusHistory = readFocusHistoryMap(ownerId);
    return buildWeeklyFocusSeries(focusHistory, events, todayIso);
  }, [ownerId, events, todayIso]);

  const weeklyFocusTotalHours = useMemo(
    () => weeklyFocusSeries.reduce((sum, pt) => sum + pt.totalHours, 0),
    [weeklyFocusSeries]
  );

  const identityLedger = useMemo(
    () =>
      calculateIdentityLedger({
        tasks,
        habits,
        gymLogs: gymEnabled ? gymState.logs : undefined,
        todayIso,
      }),
    [tasks, habits, gymEnabled, gymState.logs, todayIso]
  );

  const activeGoals = useMemo(
    () =>
      projects
        .filter((p) => p.status !== 'completed')
        .map((proj) => ({
          proj,
          progress: calculateProjectProgress(proj, tasks),
        }))
        .slice(0, 6),
    [projects, tasks]
  );

  const currentPrompts =
    promptDraft.serialized === reflection
      ? promptDraft.prompts
      : parseWeeklyReflectionPrompts(reflection);

  const handlePromptChange = (key: keyof GuidedReflectionPrompts, nextVal: string) => {
    const nextPrompts: GuidedReflectionPrompts = {
      ...currentPrompts,
      [key]: nextVal,
    };
    const nextSerialized = formatWeeklyReflectionPrompts(nextPrompts);
    setPromptDraft({ serialized: nextSerialized, prompts: nextPrompts });
    onChangeReflection(nextSerialized);
  };

  const starterAction = useMemo(
    () => buildRoomStarterAction('review', userLifeProfile),
    [userLifeProfile]
  );

  const weeklySuggestion = useMemo(() => {
    const usage = readWorkspaceUsageLog(ownerId, todayIso);
    const suggestion = computeWeeklyAdaptationSuggestion(userLifeProfile, usage, todayIso);
    if (!suggestion) return null;
    if (dismissedWeek === suggestion.weekKey || isWeeklySuggestionDismissed(ownerId, suggestion.weekKey)) {
      return null;
    }
    return suggestion;
  }, [ownerId, todayIso, userLifeProfile, dismissedWeek]);

  const filledPromptCount = [
    currentPrompts.biggestWin,
    currentPrompts.whatSlipped,
    currentPrompts.nextOneThing,
  ].filter((v) => v.trim().length > 0).length;

  const handleLockInFreshWeek = async () => {
    if (lockingWeek) return;
    setLockingWeek(true);
    try {
      const nextOneThing = currentPrompts.nextOneThing.trim();
      onChangeReflection(formatWeeklyReflectionPrompts(currentPrompts));
      const res = onLockInFreshWeek ? await onLockInFreshWeek(nextOneThing) : true;
      if (res !== false) {
        const record: FreshWeekLockRecord = {
          weekKey: getIsoWeekKey(todayIso),
          lockedAtIso: todayIso,
          oneThingTitle: nextOneThing,
        };
        writeFreshWeekLock(safeOwnerId, record);
        setFreshWeekBundle({ owner: safeOwnerId, record });
      }
    } finally {
      setLockingWeek(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Weekly Calibration"
        title="Weekly Review"
        description={starterAction.description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {onOpenAiEngine && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  onOpenAiEngine(
                    'reflection',
                    'Analyse my completed tasks, habit rhythm, and training this week to surface wins, friction, and next week’s focus.'
                  )
                }
              >
                <Sparkles className="w-3.5 h-3.5" />
                Analyse my week
              </Button>
            )}
            {isWeekend && (
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary font-medium">
                <CalendarDays className="w-3.5 h-3.5" />
                Sunday Ritual
              </span>
            )}
          </div>
        }
      />

      {/* Gentle, dismissible weekly adaptation suggestion driven by local 7-day usage */}
      <AnimatePresence>
        {weeklySuggestion && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={QUIET_TRANSITION}
          >
            <RoomCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <RoomMetaLine items={['Gentle suggestion', 'Based on the last 7 days']} />
                <h2 className="font-display text-base sm:text-lg font-semibold text-ink">
                  {weeklySuggestion.title}
                </h2>
                <p className="text-sm text-ink-secondary max-w-[60ch]">
                  {weeklySuggestion.body}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-[40px] px-4 rounded-lg"
                  onClick={() => {
                    dismissWeeklySuggestion(ownerId, weeklySuggestion.weekKey);
                    setDismissedWeek(weeklySuggestion.weekKey);
                  }}
                >
                  Keep layout
                </Button>
                {onOpenArchitect && (
                  <Button
                    size="sm"
                    className="min-h-[40px] px-4 rounded-lg"
                    onClick={onOpenArchitect}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Adjust setup
                  </Button>
                )}
              </div>
            </RoomCard>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Auto-Generated Weekly Snapshot & Identity Ledger */}
      <RoomCard>
        <div className="mb-4 pb-3.5 border-b border-rule flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
              Identity Ledger · {identityLedger.toneLabel}
            </p>
            <p className="text-sm sm:text-base font-medium text-ink mt-0.5">
              {identityLedger.headline}
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-ink-secondary">
            {identityLedger.executedCount}/{identityLedger.scheduledCount} non-negotiables · {identityLedger.activeDays30d} active days (30d)
          </span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 lg:divide-x divide-rule">
          <div className="pt-1 sm:pt-0 lg:pr-4">
            <p className="text-xs text-ink-muted">30d Consistency</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">
              <AnimatedCounter value={identityLedger.consistencyPct} suffix="%" />
              <span className="ml-2 text-xs font-sans font-normal text-ink-muted">
                {snapshot.completedTasks} done
              </span>
            </p>
          </div>
          <div className="pt-1 sm:pt-0 lg:px-4">
            <p className="text-xs text-ink-muted">7-day habits</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">
              <AnimatedCounter value={snapshot.habitCompletionPercent} suffix="%" />
            </p>
          </div>
          <div className="pt-3 lg:pt-0 lg:px-4">
            <p className="text-xs text-ink-muted">Focus + scheduled</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">
              {weeklyFocusTotalHours.toFixed(1)}
              <span className="ml-1 text-sm font-sans font-normal text-ink-muted">h</span>
            </p>
          </div>
          <div className="pt-3 lg:pt-0 lg:pl-4">
            <p className="text-xs text-ink-muted">Next 7 days</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">
              <AnimatedCounter value={snapshot.upcomingEvents7d} />
              <span className="ml-2 text-xs font-sans font-normal text-ink-muted">events</span>
            </p>
          </div>
        </div>
        {(() => {
          const crmDueCount =
            clients.filter((c) => c.stage !== 'completed' && Boolean(c.nextActionDate) && c.nextActionDate <= todayIso).length +
            vault.filter((v) => v.kind === 'contact' && Boolean(v.contactFollowUpDate) && v.contactFollowUpDate! <= todayIso).length;
          const notesCount = vault.filter((v) => v.kind !== 'contact' && v.kind !== 'inbox').length;
          const inboxPending = vault.filter((v) => v.kind === 'inbox' && v.status === 'to_review').length;
          const parts: string[] = [];
          if (activeGoals.length > 0) parts.push(`${activeGoals.length} active project${activeGoals.length === 1 ? '' : 's'}`);
          if (crmDueCount > 0) parts.push(`${crmDueCount} CRM follow-up${crmDueCount === 1 ? '' : 's'} due`);
          if (notesCount > 0) parts.push(`${notesCount} Vault note${notesCount === 1 ? '' : 's'}`);
          if (inboxPending > 0) parts.push(`${inboxPending} Inbox item${inboxPending === 1 ? '' : 's'} to triage`);
          if (parts.length === 0) return null;
          return (
            <div className="mt-4 pt-3.5 border-t border-rule flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted tabular-nums">
              <span>{parts.join(' · ')}</span>
              {crmDueCount > 0 && onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate(clients.length > 0 ? 'agency' : 'contacts')}
                  className="font-medium text-ink hover:underline underline-offset-4 cursor-pointer"
                >
                  Open follow-ups
                </button>
              )}
            </div>
          );
        })()}
      </RoomCard>

      <AnimatePresence>
        {allComplete && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={QUIET_TRANSITION}
          >
            <RoomCard inverted className="px-6 py-4 flex items-center gap-3">
              <Sparkles className="w-4 h-4 shrink-0" />
              <p className="text-xs font-medium">
                Weekly reset complete — every loop has been reviewed calmly for the week ahead.
              </p>
            </RoomCard>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2x2 Visual Momentum & Balance Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* 1. 8-Domain Life Balance Radar */}
        <RoomCard className="h-full flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">Life Balance</h2>
              {balanceView === 'bars' && hoveredIdx !== null && balance[hoveredIdx] ? (
                <p className="text-xs font-mono tabular-nums text-ink-secondary">
                  {balance[hoveredIdx].area}: {balance[hoveredIdx].score}%
                </p>
              ) : (
                <p className="text-xs text-ink-muted">8 domains across your workspace</p>
              )}
            </div>
            <SlidingPillTabs
              layoutId="forma-review-balance-pill"
              size="sm"
              className="bg-canvas"
              value={balanceView}
              onChange={setBalanceView}
              options={[
                { id: 'radar', label: 'Radar' },
                { id: 'bars', label: 'Bars' },
              ]}
            />
          </div>

          {balanceView === 'radar' ? (
            balance.some((item) => item.score > 0) ? (
              <div data-tour="life-radar">
                <LifeBalanceRadar data={balance} />
              </div>
            ) : (
              <EmptyState
                variant="review"
                title="Map your 8 life domains"
                description="Add tasks, projects, or events across your focus areas to visualize balance here."
                action={
                  onNavigate ? (
                    <Button variant="outline" size="sm" className="min-h-[40px] rounded-lg px-4" onClick={() => onNavigate('tasks')}>
                      Open Work
                    </Button>
                  ) : undefined
                }
              />
            )
          ) : (
            <div
              className="relative w-full h-[210px] flex flex-col justify-between pt-2 select-none"
              role="img"
              aria-label="Execution Balance across 8 domains"
            >
              <div className="relative flex-1 flex items-end gap-2 sm:gap-3 pl-7 pb-1 border-b border-rule">
                {[25, 50, 75, 100].map((tick) => (
                  <div
                    key={tick}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 right-0 flex items-center"
                    style={{ bottom: `${tick}%` }}
                  >
                    <span className="w-6 text-right pr-1.5 font-mono text-[9px] text-ink-muted tabular-nums">
                      {tick}
                    </span>
                    <span className="flex-1 border-t border-dashed border-rule" />
                  </div>
                ))}
                {balance.map((item, idx) => {
                  const pctScore = Math.max(0, Math.min(100, item.score));
                  return (
                    <button
                      key={item.area}
                      type="button"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx((c) => (c === idx ? null : c))}
                      onFocus={() => setHoveredIdx(idx)}
                      onBlur={() => setHoveredIdx((c) => (c === idx ? null : c))}
                      aria-label={`${item.area}: ${pctScore}%`}
                      className="relative z-10 flex-1 h-full flex items-end justify-center group cursor-pointer outline-none"
                    >
                      <span
                        className="w-full max-w-[28px] rounded-t-lg bg-accent transition-[opacity,transform] duration-150 group-hover:opacity-85"
                        style={{
                          height: `${Math.max(pctScore > 0 ? 4 : 1, pctScore)}%`,
                        }}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 sm:gap-3 pl-7 pt-2">
                {balance.map((item) => (
                  <span
                    key={`${item.area}-lbl`}
                    className="flex-1 text-center font-sans text-[9.5px] text-ink-muted truncate"
                    title={item.area}
                  >
                    {item.area.length > 9 ? `${item.area.slice(0, 8)}…` : item.area}
                  </span>
                ))}
              </div>
            </div>
          )}
        </RoomCard>

        {/* 2. Weekly Focus Hours Bar Chart */}
        <RoomCard className="h-full flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">Weekly Focus Hours</h2>
              <p className="text-xs text-ink-muted">Focus timer sessions plus timed calendar blocks</p>
            </div>
            <span className="font-mono text-xs tabular-nums text-ink-secondary shrink-0">
              {weeklyFocusTotalHours.toFixed(1)}h total
            </span>
          </div>
          <WeeklyFocusHoursChart data={weeklyFocusSeries} />
        </RoomCard>

        {/* 3. 30-Day Habit & Gym Consistency Heatmap */}
        <RoomCard className="h-full flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                {gymEnabled && heatmapTab === 'gym'
                  ? '30-Day Training Consistency'
                  : '30-Day Habit Consistency'}
              </h2>
              <p className="text-xs text-ink-muted">
                {gymEnabled && heatmapTab === 'gym'
                  ? 'Trained and planned rest days both protect your momentum.'
                  : 'Steady days build quiet momentum — rest days stay neutral.'}
              </p>
            </div>
            {gymEnabled && (
              <SlidingPillTabs
                layoutId="forma-review-heatmap-pill"
                size="sm"
                className="bg-canvas"
                value={heatmapTab}
                onChange={setHeatmapTab}
                options={[
                  { id: 'habits', label: 'Habits' },
                  { id: 'gym', label: 'Gym' },
                ]}
              />
            )}
          </div>

          {gymEnabled && (
            <div className="mb-4 rounded-xl bg-canvas border border-rule px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-surface border border-rule flex items-center justify-center shrink-0 text-ink">
                  <Dumbbell className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink">
                    Weekly Training Adherence
                  </p>
                  <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                    {gymAdherence.completed} / {gymAdherence.scheduled} workouts
                    {gymAdherence.consistencyStreak > 0
                      ? ` · ${gymAdherence.consistencyStreak}d streak`
                      : ''}
                    {gymAdherence.restLogged > 0
                      ? ` · ${gymAdherence.restLogged} rest`
                      : ''}
                  </p>
                </div>
              </div>
              <MiniRing percent={gymAdherence.pct} size={42} stroke={4} brighten />
            </div>
          )}

          {gymEnabled && heatmapTab === 'gym' ? (
            <HabitConsistencyHeatmap30
              cells={gymHeatmapCells}
              defaultCaption="Last 30 training days · hover any day"
              formatCellLabel={(cell) => {
                const statusLabel =
                  cell.level === 4
                    ? 'Trained'
                    : cell.level === 2
                    ? 'Rest day'
                    : cell.level === 1
                    ? 'Missed'
                    : 'Unlogged';
                return `${cell.label} · ${statusLabel}`;
              }}
              legendItems={[
                { level: 0, label: 'Unlogged' },
                { level: 1, label: 'Missed' },
                { level: 2, label: 'Rest' },
                { level: 4, label: 'Done' },
              ]}
            />
          ) : habits.some((h) => h.polarity !== 'bad') ? (
            <HabitConsistencyHeatmap30 cells={heatmapCells} />
          ) : (
            <EmptyState
              variant="habits"
              title="No habits tracked yet"
              description="Add a tiny daily habit to illuminate your 30-day consistency grid."
              action={
                onNavigate ? (
                  <Button variant="outline" size="sm" className="min-h-[40px] rounded-lg px-4" onClick={() => onNavigate('habits')}>
                    Add a habit
                  </Button>
                ) : undefined
              }
            />
          )}
        </RoomCard>

        {/* 4. Goal Completion Rings */}
        <RoomCard className="h-full flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">Goal Completion</h2>
              <p className="text-xs text-ink-muted">Progress across active projects and goals</p>
            </div>
            <span className="font-mono text-xs tabular-nums text-ink-secondary shrink-0">
              {activeGoals.length} active
            </span>
          </div>
          {activeGoals.length === 0 ? (
            <EmptyState
              variant="projects"
              title="No active goals yet"
              description="Create a project or quarterly goal in Work to track completion rings here."
              action={
                onNavigate ? (
                  <Button variant="outline" size="sm" className="min-h-[40px] rounded-lg px-4" onClick={() => onNavigate('projects')}>
                    Create a project
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="space-y-2.5">
              {activeGoals.map(({ proj, progress }) => (
                <li
                  key={proj.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-canvas border border-rule px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-medium text-ink truncate">{proj.title}</p>
                    <p className="text-xs text-ink-muted tabular-nums mt-0.5 truncate">
                      {proj.quarter}
                      {proj.dueDate ? ` · Due ${proj.dueDate}` : ''}
                    </p>
                  </div>
                  {progress === null ? (
                    <span className="h-11 w-11 rounded-full border border-rule bg-surface inline-flex items-center justify-center font-mono text-xs text-ink-muted shrink-0" title="No steps or linked tasks yet">
                      —
                    </span>
                  ) : (
                    <MiniRing percent={progress} size={44} stroke={4.5} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </RoomCard>
      </div>

      {/* Bottom Ritual Row: Reset Checklist + 3-Prompt Guided Sunday Reflection */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div data-tour="review-checklist" className="lg:col-span-5">
          <RoomCard className="h-full">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-display text-xl font-semibold text-ink">Reset Checklist</h2>
                <RoomMetaLine
                  items={[`${completedCount} of ${WEEKLY_RESET_STEPS.length} complete`]}
                  className="mt-0.5"
                />
              </div>
              <MiniRing percent={pct} size={58} stroke={5} brighten />
            </div>

            <ul className="space-y-2.5">
              {WEEKLY_RESET_STEPS.map((step) => {
                const checked = safeDoneIds.includes(step.id);
                return (
                  <li key={step.id}>
                    <button
                      type="button"
                      onClick={() => onToggleStep(step.id)}
                      className={cn(
                        'w-full min-h-[52px] flex items-start gap-3 rounded-2xl border px-4 py-3 text-left transition-[transform,colors] duration-150 active:scale-[0.985] cursor-pointer',
                        checked
                          ? 'bg-accent text-accent-ink border-accent'
                          : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors',
                          checked ? 'border-invert-ink bg-invert-ink text-invert' : 'border-rule-strong'
                        )}
                      >
                        <AnimatedCheck checked={checked} className="w-2.5 h-2.5" />
                      </span>
                      <div>
                        <p className="text-xs font-semibold">{step.title}</p>
                        <p className={cn('text-[11px] mt-0.5', checked ? 'opacity-80' : 'text-ink-muted')}>
                          {step.detail}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </RoomCard>
        </div>

        <div className="lg:col-span-7">
          <RoomCard className="h-full space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-semibold text-ink">Guided Reflection</h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Build your life—don’t just manage it. Close the week cleanly without guilt.
                </p>
              </div>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                {filledPromptCount}/3 written · Autosaved
              </span>
            </div>

            <div className="space-y-4">
              {REFLECTION_FIELDS.map((field) => (
                <div key={field.key} className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-1">
                    <label
                      htmlFor={`reflection-${field.key}`}
                      className="text-xs font-semibold text-ink"
                    >
                      {field.label}
                    </label>
                    <span className="text-[11px] text-ink-muted">{field.helper}</span>
                  </div>
                  <Textarea
                    id={`reflection-${field.key}`}
                    value={currentPrompts[field.key]}
                    onChange={(e) => handlePromptChange(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    rows={field.rows}
                    className="rounded-xl bg-canvas text-xs sm:text-sm leading-relaxed"
                  />
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-rule flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {freshWeekLock ? (
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--forma-emerald-soft)',
                      color: 'var(--forma-emerald)',
                    }}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">
                      Fresh Week Locked In — Monday is primed
                    </p>
                    <p className="text-[11px] text-ink-muted truncate">
                      {freshWeekLock.oneThingTitle
                        ? `Today's One Thing: ${freshWeekLock.oneThingTitle}`
                        : "Reflection saved and week reset complete."}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink">Ready for a clean slate?</p>
                  <p className="text-[11px] text-ink-muted truncate">
                    {currentPrompts.nextOneThing.trim()
                      ? `Promotes "${currentPrompts.nextOneThing.trim()}" to Today's One Thing.`
                      : 'Saves your weekly reflection and primes your fresh week.'}
                  </p>
                </div>
              )}

              <Button
                onClick={() => void handleLockInFreshWeek()}
                disabled={lockingWeek}
                variant={freshWeekLock ? 'outline' : 'default'}
                className="min-h-[42px] px-5 shrink-0 whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {lockingWeek
                  ? 'Locking in…'
                  : freshWeekLock
                  ? 'Update Fresh Week'
                  : 'Lock In Fresh Week'}
              </Button>
            </div>
          </RoomCard>
        </div>
      </div>
    </div>
  );
}
