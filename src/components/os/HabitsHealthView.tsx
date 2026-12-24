import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  HeartPulse,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CollectionPageState, HabitItem, HabitPolarity, TaskItem, UserLifeProfile, VaultEntry } from '../../types/os';
import {
  addDaysIso,
  calculateActivityHeatmap,
  calculateHabitBehaviorInsights,
  computeHabitStreak,
  toLocalIsoDate,
} from '../../core/osEngine';
import { buildRoomStarterAction } from '../../core/lifeProfile';
import { SlidingPillTabs, SpotlightCard } from '../MotionPrimitives';
import { ConfirmActionDialog, EmptyState, LightDaySwitch, LoadMoreBar, RoomCard, RoomMetaLine, SectionHeading } from './OsPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { cn } from '../../lib/utils';

type HabitsTab = 'habits' | 'health';
type MatrixRange = '14' | '28';

interface HabitsHealthViewProps {
  activeTab: HabitsTab;
  onChangeTab: (tab: HabitsTab) => void;
  hideTabs?: boolean;
  focusedRecordId?: string | null;
  habits: HabitItem[];
  tasks: TaskItem[];
  vault: VaultEntry[];
  habitsPage: CollectionPageState;
  onLoadMoreHabits: () => void;
  onCreateHabit: (input: Omit<HabitItem, 'id' | 'ownerId'>) => Promise<boolean>;
  onCycleHabitDate: (habitId: string, iso: string, mode?: 'toggle' | 'tri') => Promise<boolean>;
  onDeleteHabit: (id: string) => Promise<boolean>;
  onCreateVaultEntry: (input: Omit<VaultEntry, 'id' | 'ownerId'>) => Promise<{ ok: boolean; entry: VaultEntry }>;
  onDeleteVaultEntry: (id: string) => Promise<boolean>;
  userLifeProfile?: UserLifeProfile;
  lightDayActive?: boolean;
  onToggleLightDay?: () => void;
}

interface HabitRecoveryState {
  doneToday: boolean;
  skippedYesterday: boolean;
  needsRecovery: boolean;
  recoveredToday: boolean;
  recent7Count: number;
  streak: number;
  statusLabel: string;
}

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--forma-invert-bg)',
  borderColor: 'var(--forma-invert-rule)',
  borderRadius: '14px',
  fontSize: '12px',
  color: 'var(--forma-invert-ink)',
  padding: '6px 12px',
};

const HEATMAP_TONE: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-canvas border-rule',
  1: 'bg-accent/20 border-accent/25',
  2: 'bg-accent/45 border-accent/50',
  3: 'bg-accent/72 border-accent/75',
  4: 'bg-accent border-accent',
};

const DRAWER_TRANSITION = { duration: 0.22, ease: [0.16, 1, 0.3, 1] as const };

function getStreakMilestone(streak: number): string | null {
  if (streak >= 30) return '30d+';
  if (streak >= 14) return '14d+';
  if (streak >= 7) return '7d+';
  if (streak >= 3) return '3d';
  return null;
}

function getHabitRecoveryState(
  habit: HabitItem,
  todayIso: string,
  optimisticDoneToday?: boolean
): HabitRecoveryState {
  const baseDates = habit.completedDates ?? [];
  const doneSet = new Set(baseDates);
  if (optimisticDoneToday === true) doneSet.add(todayIso);
  else if (optimisticDoneToday === false) doneSet.delete(todayIso);

  const missedSet = new Set(habit.missedDates ?? []);
  const yesterdayIso = addDaysIso(todayIso, -1);
  const doneToday = doneSet.has(todayIso);
  const doneYesterday = doneSet.has(yesterdayIso);

  let recent7Count = 0;
  for (let i = 0; i < 7; i += 1) {
    if (doneSet.has(addDaysIso(todayIso, -i))) recent7Count += 1;
  }

  let hadPriorMomentum = false;
  for (let i = 2; i <= 15; i += 1) {
    if (doneSet.has(addDaysIso(todayIso, -i))) {
      hadPriorMomentum = true;
      break;
    }
  }

  const skippedYesterday = !doneYesterday && (missedSet.has(yesterdayIso) || hadPriorMomentum);
  const needsRecovery = !doneToday && skippedYesterday;
  const recoveredToday = doneToday && skippedYesterday;
  const streak = computeHabitStreak(Array.from(doneSet), todayIso);

  let statusLabel: string;
  if (recoveredToday) {
    statusLabel = 'Back on track';
  } else if (needsRecovery) {
    statusLabel = 'Never miss twice';
  } else if (streak >= 2) {
    statusLabel = `${streak}d rhythm`;
  } else if (streak === 1) {
    statusLabel = 'Day 1';
  } else if (recent7Count > 0) {
    statusLabel = `${recent7Count}/7 this week`;
  } else {
    statusLabel = 'Fresh start';
  }

  return {
    doneToday,
    skippedYesterday,
    needsRecovery,
    recoveredToday,
    recent7Count,
    streak,
    statusLabel,
  };
}

export function HabitsHealthView({
  activeTab,
  onChangeTab,
  hideTabs = false,
  focusedRecordId,
  habits,
  tasks,
  vault,
  habitsPage,
  onLoadMoreHabits,
  onCreateHabit,
  onCycleHabitDate,
  onDeleteHabit,
  onCreateVaultEntry,
  onDeleteVaultEntry,
  userLifeProfile,
  lightDayActive = false,
  onToggleLightDay,
}: HabitsHealthViewProps) {
  const todayIso = toLocalIsoDate();
  const [isEvening, setIsEvening] = useState(() => new Date().getHours() >= 17);

  useEffect(() => {
    const sync = () => setIsEvening(new Date().getHours() >= 17);
    const id = window.setInterval(sync, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const [matrixRange, setMatrixRange] = useState<MatrixRange>('14');
  const [habitOptionsOpen, setHabitOptionsOpen] = useState(false);
  const [detailsDrawerOpen, setDetailsDrawerOpen] = useState(false);
  const [healthOptionsOpen, setHealthOptionsOpen] = useState(false);
  const [healthDetailsOpen, setHealthDetailsOpen] = useState(false);
  const [optimisticDone, setOptimisticDone] = useState<Record<string, boolean>>({});
  const [busyCells, setBusyCells] = useState<Record<string, boolean>>({});
  const inFlightCellsRef = useRef<Set<string>>(new Set());
  const [habitSaving, setHabitSaving] = useState(false);
  const [healthSaving, setHealthSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'habit' | 'health'; id: string; title: string } | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const starterAction = useMemo(
    () => buildRoomStarterAction('habits', userLifeProfile),
    [userLifeProfile]
  );

  const recentDays = useMemo(() => {
    const count = matrixRange === '28' ? 28 : 14;
    return Array.from({ length: count }, (_, idx) => addDaysIso(todayIso, idx - (count - 1)));
  }, [todayIso, matrixRange]);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Personal');
  const [polarity, setPolarity] = useState<HabitPolarity>('good');
  const [cue, setCue] = useState('');

  // Health log entry form
  const [healthTitle, setHealthTitle] = useState('');
  const [healthBody, setHealthBody] = useState('');
  const [healthTopic, setHealthTopic] = useState('Training');

  const recoveryById = useMemo(() => {
    const map = new Map<string, HabitRecoveryState>();
    for (const h of habits) {
      map.set(h.id, getHabitRecoveryState(h, todayIso, h.id in optimisticDone ? optimisticDone[h.id] : undefined));
    }
    return map;
  }, [habits, todayIso, optimisticDone]);

  const displayedHabits = useMemo(
    () => (lightDayActive ? habits.slice(0, 1) : habits),
    [habits, lightDayActive]
  );

  const dailySummary = useMemo(() => {
    const total = displayedHabits.length;
    let completedToday = 0;
    let recoveringCount = 0;
    let recoveredTodayCount = 0;
    for (const h of displayedHabits) {
      const state = recoveryById.get(h.id);
      if (!state) continue;
      if (state.doneToday) completedToday += 1;
      if (state.needsRecovery) recoveringCount += 1;
      if (state.recoveredToday) recoveredTodayCount += 1;
    }

    const last7Isos = Array.from({ length: 7 }, (_, i) => addDaysIso(todayIso, -i));
    let activeDaysLast7 = 0;
    let totalCheckinsLast7 = 0;
    for (const iso of last7Isos) {
      let dayAny = false;
      for (const h of habits) {
        const doneSet = new Set(h.completedDates ?? []);
        if (iso === todayIso && h.id in optimisticDone) {
          if (optimisticDone[h.id]) {
            dayAny = true;
            totalCheckinsLast7 += 1;
          }
        } else if (doneSet.has(iso)) {
          dayAny = true;
          totalCheckinsLast7 += 1;
        }
      }
      if (dayAny) activeDaysLast7 += 1;
    }

    return {
      total,
      completedToday,
      allDone: total > 0 && completedToday === total,
      recoveringCount,
      recoveredTodayCount,
      activeDaysLast7,
      totalCheckinsLast7,
    };
  }, [displayedHabits, habits, recoveryById, todayIso, optimisticDone]);

  const insights = useMemo(
    () => (detailsDrawerOpen ? calculateHabitBehaviorInsights(habits, todayIso, 28) : null),
    [detailsDrawerOpen, habits, todayIso]
  );

  const heatmap = useMemo(
    () => (detailsDrawerOpen ? calculateActivityHeatmap(habits, todayIso, 70) : []),
    [detailsDrawerOpen, habits, todayIso]
  );

  const goodHabitsCount = useMemo(() => habits.filter((h) => h.polarity === 'good').length, [habits]);

  const chartData = useMemo(
    () =>
      insights
        ? insights.records.map((r) => ({
            name: r.title.length > 14 ? `${r.title.slice(0, 14)}…` : r.title,
            completed: r.completed,
            skipped: r.missed,
            unlogged: r.unknown,
          }))
        : [],
    [insights]
  );

  const healthLogs = useMemo(
    () => vault.filter((v) => v.kind === 'health' || v.areaId === 'health_fitness'),
    [vault]
  );
  const healthTasks = useMemo(
    () => tasks.filter((t) => t.areaId === 'health_fitness'),
    [tasks]
  );
  const healthLogsThisWeek = useMemo(() => {
    const cutoff = addDaysIso(todayIso, -6);
    return healthLogs.filter((l) => Boolean(l.createdDate) && l.createdDate >= cutoff).length;
  }, [healthLogs, todayIso]);

  const handleAddHabit = async (preset?: { title: string; category: string; cue: string }) => {
    const clean = (preset?.title ?? title).trim();
    if (!clean || habitSaving) return;
    setHabitSaving(true);
    try {
      const ok = await onCreateHabit({
        title: clean,
        category: (preset?.category ?? category).trim() || 'Personal',
        polarity: preset ? 'good' : polarity,
        targetDaysPerMonth: 20,
        completedDates: [],
        missedDates: [],
        scheduleDays: [1, 2, 3, 4, 5],
        trackingStartDate: todayIso,
        cue: (preset?.cue ?? cue).trim(),
      });
      if (!ok || preset) return;
      setTitle('');
      setCue('');
    } finally {
      setHabitSaving(false);
    }
  };

  const handleAddHealthLog = async () => {
    const clean = healthTitle.trim();
    if (!clean || healthSaving) return;
    setHealthSaving(true);
    try {
      const res = await onCreateVaultEntry({
        kind: 'health',
        title: clean,
        body: healthBody.trim(),
        topic: healthTopic.trim() || 'Training',
        areaId: 'health_fitness',
        favorite: false,
        status: 'active',
        createdDate: todayIso,
      });
      if (!res.ok) return;
      setHealthTitle('');
      setHealthBody('');
    } finally {
      setHealthSaving(false);
    }
  };

  const handleToggleTodayCheckin = async (h: HabitItem, done: boolean) => {
    const cellKey = `checkin:${h.id}:${todayIso}`;
    if (inFlightCellsRef.current.has(cellKey)) return;
    inFlightCellsRef.current.add(cellKey);
    setBusyCells((prev) => ({ ...prev, [cellKey]: true }));
    const nextVal = !done;
    setOptimisticDone((prev) => ({ ...prev, [h.id]: nextVal }));
    try {
      await onCycleHabitDate(h.id, todayIso, 'toggle');
    } finally {
      inFlightCellsRef.current.delete(cellKey);
      setBusyCells((prev) => {
        const copy = { ...prev };
        delete copy[cellKey];
        return copy;
      });
      setOptimisticDone((prev) => {
        const copy = { ...prev };
        delete copy[h.id];
        return copy;
      });
    }
  };

  const handleMatrixCellClick = async (habitId: string, iso: string) => {
    const cellKey = `matrix:${habitId}:${iso}`;
    if (inFlightCellsRef.current.has(cellKey)) return;
    inFlightCellsRef.current.add(cellKey);
    setBusyCells((prev) => ({ ...prev, [cellKey]: true }));
    try {
      await onCycleHabitDate(habitId, iso, 'tri');
    } finally {
      inFlightCellsRef.current.delete(cellKey);
      setBusyCells((prev) => {
        const copy = { ...prev };
        delete copy[cellKey];
        return copy;
      });
    }
  };

  return (
    <div>
      <SectionHeading
        eyebrow="Growth"
        title={activeTab === 'habits' ? 'Habits & Routines' : 'Health & Training'}
        description={
          activeTab === 'habits'
            ? 'One calm tap a day. Rest days stay neutral — never miss twice.'
            : 'Quick recovery and training logs, with extra metrics tucked neatly out of the way.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'habits' && onToggleLightDay && (
              <LightDaySwitch active={lightDayActive} onToggle={onToggleLightDay} />
            )}
            {!hideTabs && (
              <SlidingPillTabs
                layoutId="forma-habits-tab-pill"
                value={activeTab}
                onChange={onChangeTab}
                options={[
                  { id: 'habits', label: 'Daily Habits', icon: Activity },
                  { id: 'health', label: 'Health & Fitness', icon: HeartPulse },
                ]}
              />
            )}
          </div>
        }
      />

      {activeTab === 'habits' && (
        <div className="space-y-5">
          {/* Quick add habit */}
          <SpotlightCard className="p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleAddHabit()}
                placeholder="Add a daily habit & press Enter…"
                className="flex-1"
                aria-label="New habit title"
              />
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setHabitOptionsOpen((v) => !v)}
                  className="h-10 px-3.5"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Options
                </Button>
                <Button onClick={() => void handleAddHabit()} disabled={!title.trim() || habitSaving} className="h-10">
                  <Plus className="w-3.5 h-3.5" />
                  {habitSaving ? 'Saving…' : 'Track Habit'}
                </Button>
              </div>
            </div>
            <AnimatePresence initial={false}>
              {habitOptionsOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={DRAWER_TRANSITION}
                  className="overflow-hidden"
                >
                  <div className="mt-3 pt-3 border-t border-rule grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <Input
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder="Category (e.g., Health, Study)"
                      aria-label="Habit category"
                    />
                    <select
                      value={polarity}
                      onChange={(e) => setPolarity(e.target.value as HabitPolarity)}
                      className="h-10 rounded-full border border-input bg-surface px-3.5 text-xs text-ink"
                      aria-label="Habit polarity"
                    >
                      <option value="good">Build (Good)</option>
                      <option value="bad">Break (Avoid)</option>
                    </select>
                    <Input
                      value={cue}
                      onChange={(e) => setCue(e.target.value)}
                      placeholder="Cue / trigger (e.g., After coffee)"
                      aria-label="Habit cue"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </SpotlightCard>

          {/* Daily Check-Off List — Front & Center */}
          {habits.length === 0 ? (
            <div data-tour="habit-matrix">
              <EmptyState
                title={starterAction.title}
                description={starterAction.description}
                action={
                  <Button
                    size="sm"
                    disabled={habitSaving}
                    className="min-h-[44px] px-5 rounded-full"
                    onClick={() =>
                      void handleAddHabit({
                        title: starterAction.presetTitle,
                        category: starterAction.category || 'Daily',
                        cue: starterAction.cue || '',
                      })
                    }
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {habitSaving ? 'Saving…' : starterAction.ctaLabel}
                  </Button>
                }
              />
            </div>
          ) : (
            <div data-tour="habit-matrix" className="space-y-4">
              <RoomCard className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <RoomMetaLine
                    items={[
                      lightDayActive ? 'Light Day check-in' : "Today's check-in",
                      `${dailySummary.completedToday}/${dailySummary.total} logged today`,
                      dailySummary.activeDaysLast7 > 0 ? `${dailySummary.activeDaysLast7}/7 active days` : undefined,
                    ]}
                  />
                  {lightDayActive && habits.length > 1 && (
                    <span className="text-xs text-ink-muted">
                      {habits.length - 1} other habit{habits.length - 1 === 1 ? '' : 's'} resting quietly
                    </span>
                  )}
                </div>

                {/* Supportive "Never miss twice" prompt (only shown when returning after a skipped day) */}
                <AnimatePresence initial={false}>
                  {dailySummary.recoveringCount > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={DRAWER_TRANSITION}
                      className="rounded-xl bg-surface-muted/70 border border-rule px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-ink-secondary"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-ink shrink-0" />
                      <span>
                        <span className="font-medium text-ink">Yesterday slipped—keep your momentum alive today.</span>{' '}
                        {dailySummary.recoveringCount === 1
                          ? 'One habit paused yesterday — a single tap brings it back.'
                          : `${dailySummary.recoveringCount} habits paused yesterday — even one small check-in helps.`}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>

                <ul className="space-y-2">
                  {displayedHabits.map((h) => {
                    const recovery = recoveryById.get(h.id) ?? getHabitRecoveryState(h, todayIso);
                    const isCellBusy = Boolean(busyCells[`checkin:${h.id}:${todayIso}`]);
                    return (
                      <li key={h.id}>
                        <button
                          type="button"
                          disabled={isCellBusy}
                          onClick={() => void handleToggleTodayCheckin(h, recovery.doneToday)}
                          className={cn(
                            'w-full min-h-[58px] px-4 py-3 rounded-xl border flex items-center justify-between gap-3 text-left transition-[transform,colors] duration-150 active:scale-[0.99] cursor-pointer disabled:opacity-75',
                            recovery.doneToday
                              ? 'bg-accent text-accent-ink border-accent'
                              : recovery.needsRecovery
                              ? 'bg-surface border-rule-strong hover:bg-surface-elevated'
                              : 'bg-canvas text-ink border-rule hover:border-rule-strong',
                            focusedRecordId === h.id && 'ring-2 ring-accent/70'
                          )}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <span
                              className={cn(
                                'w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                                recovery.doneToday
                                  ? 'border-accent-ink/60 bg-accent-ink/15'
                                  : recovery.needsRecovery
                                  ? 'border-ink/40 bg-surface-muted'
                                  : 'border-rule-strong'
                              )}
                            >
                              {recovery.doneToday && <Check className="w-3.5 h-3.5" />}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-sm font-medium truncate">{h.title}</span>
                              {h.cue && (
                                <span
                                  className={cn(
                                    'block text-[11px] truncate mt-0.5',
                                    recovery.doneToday ? 'opacity-75' : 'text-ink-muted'
                                  )}
                                >
                                  {h.cue}
                                </span>
                              )}
                            </span>
                          </span>

                          <span
                            className={cn(
                              'shrink-0 inline-flex items-center gap-1.5 font-mono text-[10px] tabular-nums',
                              recovery.doneToday
                                ? recovery.recoveredToday
                                  ? 'px-2.5 py-1 rounded-full bg-accent-ink/15 text-accent-ink font-medium'
                                  : 'opacity-80'
                                : recovery.needsRecovery
                                ? 'px-2.5 py-1 rounded-full bg-surface-muted border border-rule-strong text-ink font-medium'
                                : 'text-ink-muted'
                            )}
                          >
                            {recovery.needsRecovery && <RotateCcw className="w-3 h-3" />}
                            {recovery.recoveredToday && <Sparkles className="w-3 h-3" />}
                            {recovery.statusLabel}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </RoomCard>

              {/* Subtle, rewarding end-of-day check-in summary when all daily habits are complete */}
              <AnimatePresence initial={false}>
                {dailySummary.allDone && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.99 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.99 }}
                    transition={DRAWER_TRANSITION}
                  >
                    <RoomCard inverted className="p-5 sm:p-6 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <RoomMetaLine
                            inverted
                            items={[
                              isEvening ? 'End-of-day check-in' : 'Daily check-in complete',
                              lightDayActive ? 'Light Day' : 'All habits logged',
                            ]}
                          />
                          <h2 className="font-display text-lg sm:text-xl font-semibold tracking-[-0.02em] text-invert-ink flex items-center gap-2">
                            <CheckCircle2 className="w-5 h-5 shrink-0" />
                            {lightDayActive ? 'Light Day Complete' : 'Day Complete'}
                          </h2>
                          <p className="text-sm text-invert-muted max-w-[56ch]">
                            {dailySummary.recoveredTodayCount > 0
                              ? 'You came right back after a skipped day. Rest well — see you tomorrow.'
                              : 'Quiet consistency adds up. Rest well — see you tomorrow.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDetailsDrawerOpen(true)}
                          className="min-h-[40px] px-4 rounded-full border border-invert-rule bg-invert-chip text-xs font-medium text-invert-ink hover:bg-invert-rule transition-colors cursor-pointer shrink-0 self-start"
                        >
                          View history
                        </button>
                      </div>

                      <div className="pt-3 border-t border-invert-rule grid grid-cols-3 gap-3">
                        <div>
                          <p className="font-mono text-[10px] uppercase text-invert-muted">Today</p>
                          <p className="mt-0.5 font-display text-lg font-semibold text-invert-ink tabular-nums">
                            {dailySummary.completedToday}/{dailySummary.total}
                          </p>
                        </div>
                        <div>
                          <p className="font-mono text-[10px] uppercase text-invert-muted">Active (7d)</p>
                          <p className="mt-0.5 font-display text-lg font-semibold text-invert-ink tabular-nums">
                            {dailySummary.activeDaysLast7}/7 days
                          </p>
                        </div>
                        <div>
                          <p className="font-mono text-[10px] uppercase text-invert-muted">
                            {dailySummary.recoveredTodayCount > 0 ? 'Recovered' : 'Check-ins (7d)'}
                          </p>
                          <p className="mt-0.5 font-display text-lg font-semibold text-invert-ink tabular-nums">
                            {dailySummary.recoveredTodayCount > 0
                              ? dailySummary.recoveredTodayCount
                              : dailySummary.totalCheckinsLast7}
                          </p>
                        </div>
                      </div>
                    </RoomCard>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Expandable details drawer for rolling matrix, heatmap, charts & habit management */}
              <div className="space-y-4 pt-1">
                <button
                  type="button"
                  onClick={() => setDetailsDrawerOpen((v) => !v)}
                  aria-expanded={detailsDrawerOpen}
                  className="w-full min-h-[48px] rounded-xl border border-rule bg-surface px-4 py-3 flex items-center justify-between gap-3 text-left hover:border-rule-strong hover:bg-surface-elevated transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <BarChart3 className="w-4 h-4 text-ink-muted shrink-0" />
                    <span className="text-xs sm:text-sm font-medium text-ink">
                      {detailsDrawerOpen ? 'Hide history, matrix & metrics' : 'History, matrix & metrics'}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-ink-muted tabular-nums">
                    <span className="hidden sm:inline">
                      {habits.length} habit{habits.length === 1 ? '' : 's'} · {matrixRange}d matrix
                    </span>
                    {detailsDrawerOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {detailsDrawerOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={DRAWER_TRANSITION}
                      className="overflow-hidden space-y-5"
                    >
                      {/* Rolling Matrix */}
                      <SpotlightCard className="p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                            {matrixRange}-Day Rolling Matrix
                          </p>
                          <SlidingPillTabs
                            layoutId="forma-habit-range-pill"
                            size="sm"
                            value={matrixRange}
                            onChange={setMatrixRange}
                            options={[
                              { id: '14', label: '14 days' },
                              { id: '28', label: '28 days' },
                            ]}
                          />
                        </div>

                        <div className="overflow-x-auto forma-scroll">
                          <table className={cn('w-full border-separate border-spacing-y-2', matrixRange === '28' ? 'min-w-[1080px]' : 'min-w-[700px]')}>
                            <thead>
                              <tr>
                                <th className="text-left font-mono text-[10px] uppercase text-ink-muted pb-1 pr-4">Habit</th>
                                {recentDays.map((iso) => {
                                  const isToday = iso === todayIso;
                                  return (
                                    <th
                                      key={iso}
                                      className={cn(
                                        'font-mono text-[10px] pb-1 text-center w-8 tabular-nums',
                                        isToday ? 'text-ink font-bold' : 'text-ink-muted'
                                      )}
                                    >
                                      {iso.slice(8)}
                                    </th>
                                  );
                                })}
                                <th className="font-mono text-[10px] uppercase text-ink-muted pb-1 text-right pl-3">Rhythm</th>
                                <th className="w-8" />
                              </tr>
                            </thead>
                            <tbody>
                              {habits.map((h) => {
                                const doneDates = h.completedDates ?? [];
                                const recovery = recoveryById.get(h.id) ?? getHabitRecoveryState(h, todayIso);
                                const milestone = getStreakMilestone(recovery.streak);
                                const doneSet = new Set(doneDates);
                                const missedSet = new Set(h.missedDates ?? []);
                                const rhythmCellLabel = recovery.streak > 0
                                  ? `${recovery.streak}d`
                                  : recovery.needsRecovery
                                  ? 'Recover'
                                  : recovery.recent7Count > 0
                                  ? `${recovery.recent7Count}/7d`
                                  : '—';
                                return (
                                  <tr key={h.id}>
                                    <td className="pr-4 py-1">
                                      <div className="flex items-center gap-2">
                                        <p className="text-xs font-semibold text-ink whitespace-nowrap">{h.title}</p>
                                        {milestone && (
                                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-surface-muted font-mono text-[9px] font-medium text-ink">
                                            <Flame className="w-2.5 h-2.5" />
                                            {milestone}
                                          </span>
                                        )}
                                      </div>
                                      <p className="font-mono text-[10px] text-ink-muted">
                                        {h.polarity === 'bad' ? 'Avoid' : 'Build'} · {h.category}
                                      </p>
                                    </td>
                                    {recentDays.map((iso) => {
                                      const isDone = doneSet.has(iso);
                                      const isSkipped = missedSet.has(iso);
                                      const isCellBusy = Boolean(busyCells[`matrix:${h.id}:${iso}`]);
                                      return (
                                        <td key={iso} className="text-center">
                                          <button
                                            type="button"
                                            disabled={isCellBusy}
                                            onClick={() => void handleMatrixCellClick(h.id, iso)}
                                            title={isSkipped ? 'Rest / skipped — never miss twice' : isDone ? 'Completed' : 'Unlogged (neutral)'}
                                            aria-label={`${h.title} on ${iso}: ${isDone ? 'completed' : isSkipped ? 'rest day or skipped' : 'unlogged'}`}
                                            className={cn(
                                              'w-8 h-8 rounded-lg inline-flex items-center justify-center border transition-[transform,colors] duration-150 hover:scale-[1.06] active:scale-[0.88] cursor-pointer disabled:opacity-65',
                                              isDone
                                                ? 'bg-accent text-accent-ink border-accent'
                                                : isSkipped
                                                ? 'bg-surface-muted text-ink-muted border-rule-strong'
                                                : 'bg-canvas text-transparent border-rule hover:border-rule-strong'
                                            )}
                                          >
                                            {isDone ? (
                                              <Check className="w-3.5 h-3.5" />
                                            ) : isSkipped ? (
                                              <Minus className="w-3.5 h-3.5" />
                                            ) : null}
                                          </button>
                                        </td>
                                      );
                                    })}
                                    <td
                                      className={cn(
                                        'text-right pl-3 font-mono text-[11px] tabular-nums whitespace-nowrap',
                                        recovery.needsRecovery ? 'text-ink font-medium' : 'text-ink-secondary'
                                      )}
                                    >
                                      {rhythmCellLabel}
                                    </td>
                                    <td className="text-right">
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 text-ink-muted hover:text-danger"
                                        aria-label={`Delete ${h.title}`}
                                        onClick={() => setDeleteTarget({ kind: 'habit', id: h.id, title: h.title })}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </Button>
                                    </td>
                                  </tr>
                                );
                              })}
                              {/* Daily Completion Sparkbar Row */}
                              {goodHabitsCount > 0 && (
                                <tr>
                                  <td className="pr-4 pt-2 font-mono text-[9px] uppercase text-ink-muted">Daily %</td>
                                  {recentDays.map((iso) => {
                                    const doneCount = habits.filter(
                                      (h) => h.polarity === 'good' && (h.completedDates ?? []).includes(iso)
                                    ).length;
                                    const pct = Math.round((doneCount / goodHabitsCount) * 100);
                                    return (
                                      <td key={iso} className="pt-2 text-center align-bottom">
                                        <div
                                          title={`${iso}: ${doneCount}/${goodHabitsCount} (${pct}%)`}
                                          className="mx-auto w-2 h-7 rounded-full bg-surface-muted overflow-hidden flex items-end"
                                        >
                                          <div
                                            style={{ transform: `scaleY(${pct / 100})` }}
                                            className="w-full h-full bg-accent origin-bottom rounded-full transition-transform duration-200"
                                          />
                                        </div>
                                      </td>
                                    );
                                  })}
                                  <td colSpan={2} />
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>

                        <p className="pt-3 border-t border-rule text-xs text-ink-muted flex flex-wrap items-center gap-4">
                          <span>Legend:</span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded bg-accent inline-block" /> Done
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded bg-surface-muted border border-rule-strong inline-block" /> Rest / skipped (never miss twice)
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded bg-canvas border border-rule inline-block" /> Unlogged (neutral)
                          </span>
                        </p>
                      </SpotlightCard>

                      {/* 10-Week Activity Heatmap */}
                      {goodHabitsCount > 0 && (
                        <SpotlightCard className="p-6 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <h2 className="font-display text-lg font-semibold text-ink">10-Week Activity Heatmap</h2>
                              <p className="text-xs text-ink-muted">Steady completion pattern across all build habits.</p>
                            </div>
                            <div className="flex items-center gap-1.5 font-mono text-[9px] text-ink-muted">
                              <span>Less</span>
                              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                                <span key={lvl} className={cn('w-3 h-3 rounded-[4px] border', HEATMAP_TONE[lvl])} />
                              ))}
                              <span>More</span>
                            </div>
                          </div>
                          <div className="overflow-x-auto forma-scroll pb-1">
                            <div className="inline-grid grid-flow-col grid-rows-7 gap-1.5">
                              {heatmap.map((cell) => (
                                <div
                                  key={cell.iso}
                                  title={`${cell.iso}: ${cell.completedCount}/${cell.totalGoodHabits} habits`}
                                  className={cn(
                                    'w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] border transition-[transform,colors] duration-150 hover:scale-[1.18] shrink-0',
                                    HEATMAP_TONE[cell.intensity]
                                  )}
                                />
                              ))}
                            </div>
                          </div>
                        </SpotlightCard>
                      )}

                      {/* 28-Day Classification + Supportive Behavior Signals */}
                      {insights && insights.records.length > 0 && (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                          <SpotlightCard className="lg:col-span-7 p-6">
                            <h2 className="font-display text-lg font-semibold text-ink mb-1">28-Day Rhythm Breakdown</h2>
                            <p className="text-xs text-ink-muted mb-4">
                              Rest days and unlogged dates stay neutral instead of penalizing your progress.
                            </p>
                            <div className="w-full h-[220px]">
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={chartData}>
                                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--forma-rule)" />
                                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--forma-ink-muted)' }} axisLine={false} tickLine={false} />
                                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--forma-ink-muted)' }} axisLine={false} tickLine={false} />
                                  <Tooltip
                                    contentStyle={TOOLTIP_STYLE}
                                    formatter={(value: unknown, name: unknown) => [
                                      String(value),
                                      name === 'completed'
                                        ? 'Completed'
                                        : name === 'skipped'
                                        ? 'Rest / skipped'
                                        : 'Unlogged (neutral)',
                                    ]}
                                  />
                                  <Bar dataKey="completed" stackId="a" fill="var(--forma-chart-1)" radius={[0, 0, 0, 0]} />
                                  <Bar dataKey="skipped" stackId="a" fill="var(--forma-chart-3)" />
                                  <Bar dataKey="unlogged" stackId="a" fill="var(--forma-chart-4)" radius={[6, 6, 0, 0]} />
                                </BarChart>
                              </ResponsiveContainer>
                            </div>
                          </SpotlightCard>

                          <SpotlightCard className="lg:col-span-5 p-6 space-y-3">
                            <h2 className="font-display text-lg font-semibold text-ink">Rhythm Signals</h2>
                            <div className="rounded-xl bg-canvas border border-rule p-4">
                              <p className="font-mono text-[10px] uppercase text-ink-muted">Most Consistent</p>
                              <p className="mt-1 text-sm font-semibold text-ink">
                                {insights.mostConsistent
                                  ? `${insights.mostConsistent.title} (${insights.mostConsistent.completionRate}%)`
                                  : 'Need ≥3 logged days'}
                              </p>
                            </div>
                            <div className="rounded-xl bg-canvas border border-rule p-4">
                              <p className="font-mono text-[10px] uppercase text-ink-muted">Gentle Recovery Focus</p>
                              <p className="mt-1 text-sm font-semibold text-ink">
                                {insights.needsAttention
                                  ? `${insights.needsAttention.title} — try a smaller cue`
                                  : insights.mostConsistent
                                  ? 'All logged rhythms feel steady'
                                  : 'Need ≥3 logged days'}
                              </p>
                            </div>
                            <div className="rounded-xl bg-canvas border border-rule p-4">
                              <p className="font-mono text-[10px] uppercase text-ink-muted">Weekly Shift</p>
                              <p className="mt-1 text-sm font-semibold text-ink">
                                {insights.improving
                                  ? `${insights.improving.title} (+${insights.improving.trendDelta}% this week)`
                                  : insights.declining
                                  ? `${insights.declining.title} — lighter week, easy restart`
                                  : 'Keep checking in to surface trends'}
                              </p>
                            </div>
                          </SpotlightCard>
                        </div>
                      )}

                      <LoadMoreBar
                        label="habits"
                        loadedCount={habits.length}
                        pageState={habitsPage}
                        onLoadMore={onLoadMoreHabits}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'health' && (
        <div className="space-y-5">
          {/* Minimal 1-line quick health check-in */}
          <SpotlightCard className="p-4 sm:p-5 space-y-2.5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <Input
                value={healthTitle}
                onChange={(e) => setHealthTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleAddHealthLog()}
                placeholder="Quick log: walk, sleep, energy, workout…"
                className="flex-1"
                aria-label="New health log title"
              />
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setHealthOptionsOpen((v) => !v)}
                  className="h-10 px-3.5"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Metrics
                </Button>
                <Button
                  onClick={() => void handleAddHealthLog()}
                  disabled={!healthTitle.trim() || healthSaving}
                  className="h-10"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {healthSaving ? 'Saving…' : 'Save Log'}
                </Button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {healthOptionsOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={DRAWER_TRANSITION}
                  className="overflow-hidden"
                >
                  <div className="pt-2.5 border-t border-rule space-y-2.5">
                    <Input
                      value={healthTopic}
                      onChange={(e) => setHealthTopic(e.target.value)}
                      placeholder="Tag (Training, Sleep, Recovery…)"
                      aria-label="Health log tag"
                    />
                    <Textarea
                      value={healthBody}
                      onChange={(e) => setHealthBody(e.target.value)}
                      placeholder="Optional metrics: distance, duration, resting HR, energy notes…"
                      rows={2}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </SpotlightCard>

          {/* Primary clean log list */}
          <SpotlightCard className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-lg font-semibold text-ink">Training &amp; Recovery Logs</h2>
              {healthLogsThisWeek > 0 && (
                <span className="font-mono text-[10px] uppercase text-ink-muted tabular-nums">
                  {healthLogsThisWeek} this week
                </span>
              )}
            </div>
            {healthLogs.length === 0 ? (
              <p className="text-xs text-ink-muted py-6 text-center">No health entries logged yet.</p>
            ) : (
              <div className="space-y-2.5">
                {healthLogs.map((log) => (
                  <div
                    key={log.id}
                    className={cn(
                      'rounded-xl border border-rule bg-canvas p-4 flex items-start justify-between gap-3',
                      focusedRecordId === log.id && 'ring-2 ring-accent'
                    )}
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase text-ink-muted">
                        {log.topic || 'Health'} {log.createdDate ? `· ${log.createdDate}` : ''}
                      </p>
                      <p className="text-sm font-semibold text-ink mt-0.5">{log.title}</p>
                      {log.body && <p className="text-xs text-ink-secondary mt-1">{log.body}</p>}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-ink-muted hover:text-danger shrink-0"
                      aria-label={`Delete ${log.title}`}
                      onClick={() => setDeleteTarget({ kind: 'health', id: log.id, title: log.title })}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </SpotlightCard>

          {/* Expandable secondary health details & linked actions drawer */}
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setHealthDetailsOpen((v) => !v)}
              aria-expanded={healthDetailsOpen}
              className="w-full min-h-[48px] rounded-xl border border-rule bg-surface px-4 py-3 flex items-center justify-between gap-3 text-left hover:border-rule-strong hover:bg-surface-elevated transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <HeartPulse className="w-4 h-4 text-ink-muted shrink-0" />
                <span className="text-xs sm:text-sm font-medium text-ink">
                  {healthDetailsOpen ? 'Hide health summary & linked actions' : 'Health summary & linked actions'}
                </span>
              </span>
              <span className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-ink-muted tabular-nums">
                <span className="hidden sm:inline">
                  {healthTasks.length} linked task{healthTasks.length === 1 ? '' : 's'}
                </span>
                {healthDetailsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </span>
            </button>

            <AnimatePresence initial={false}>
              {healthDetailsOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={DRAWER_TRANSITION}
                  className="overflow-hidden"
                >
                  <SpotlightCard className="p-5 sm:p-6 space-y-5">
                    <div className="grid grid-cols-3 gap-3 pb-4 border-b border-rule">
                      <div>
                        <p className="font-mono text-[10px] uppercase text-ink-muted">Total logs</p>
                        <p className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
                          {healthLogs.length}
                        </p>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] uppercase text-ink-muted">Past 7 days</p>
                        <p className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
                          {healthLogsThisWeek}
                        </p>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] uppercase text-ink-muted">Open actions</p>
                        <p className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
                          {healthTasks.filter((t) => t.status !== 'done').length}
                        </p>
                      </div>
                    </div>

                    <div>
                      <h3 className="font-display text-base font-semibold text-ink mb-3">Linked Health Actions</h3>
                      {healthTasks.length === 0 ? (
                        <p className="text-xs text-ink-muted py-3">
                          Assign a task to Health &amp; Fitness to see it here.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {healthTasks.map((t) => (
                            <li key={t.id} className="rounded-xl bg-canvas border border-rule px-3.5 py-2.5">
                              <p className="text-xs font-medium text-ink">{t.title}</p>
                              <p className="font-mono text-[10px] uppercase text-ink-muted">
                                {t.status} {t.dueDate ? `· ${t.dueDate}` : ''}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </SpotlightCard>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}

      <ConfirmActionDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.kind === 'habit' ? 'Delete habit?' : 'Delete health log?'}
        description={deleteTarget ? `Remove "${deleteTarget.title}" permanently from Growth?` : ''}
        busy={deletingBusy}
        onConfirm={async () => {
          if (!deleteTarget || deletingBusy) return;
          setDeletingBusy(true);
          try {
            const ok =
              deleteTarget.kind === 'habit'
                ? await onDeleteHabit(deleteTarget.id)
                : await onDeleteVaultEntry(deleteTarget.id);
            if (ok) setDeleteTarget(null);
          } finally {
            setDeletingBusy(false);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
