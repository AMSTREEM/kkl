import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Flame,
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
import type { IntelligenceEngineId } from '../../core/billingPlans';
import { CollectionPageState, HabitItem, HabitPolarity, TaskItem, UserLifeProfile, VaultEntry } from '../../types/os';
import {
  addDaysIso,
  calculateActivityHeatmap,
  calculateHabitBehaviorInsights,
  computeHabitStreak,
  toLocalIsoDate,
} from '../../core/osEngine';
import { buildRoomStarterAction } from '../../core/lifeProfile';
import {
  applyRhythmAnchorToCue,
  evaluateGoalGradient,
  FORMA_ANCHORS_UPDATED_EVENT,
  formatRhythmAnchorLabel,
  readHabitAnchorMap,
  resolveHabitRhythmAnchor,
  RHYTHM_ANCHOR_OPTIONS,
  RHYTHM_GROUP_ORDER,
  RhythmAnchor,
  stripRhythmAnchor,
  writeHabitAnchor,
} from '../../core/todayMomentum';
import { AnimatedCheck, SlidingPillTabs, SpotlightCard } from '../MotionPrimitives';
import { ANIME_EASE, prefersReducedMotion } from '../../lib/animeMotion';
import { animate, stagger } from 'animejs';
import { ConfirmActionDialog, EmptyState, LightDaySwitch, LoadMoreBar, MiniRing, RoomCard, RoomMetaLine, SectionHeading } from './OsPrimitives';
import { GymTrainingPanel } from './GymTrainingPanel';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { cn } from '../../lib/utils';

type HabitsTab = 'habits' | 'health';
type MatrixRange = '14' | '28';

interface HabitsHealthViewProps {
  ownerId?: string;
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
  onOpenAiEngine?: (engine: IntelligenceEngineId, prompt: string) => void;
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
  ownerId = 'preview',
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
  onOpenAiEngine,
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
  const [optimisticDone, setOptimisticDone] = useState<Record<string, boolean>>({});
  const [busyCells, setBusyCells] = useState<Record<string, boolean>>({});
  const inFlightCellsRef = useRef<Set<string>>(new Set());
  const [habitSaving, setHabitSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'habit' | 'health'; id: string; title: string } | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const heatmapGridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeTab !== 'habits' || prefersReducedMotion()) return;
    const grid = heatmapGridRef.current;
    if (!grid) return;
    const cells = Array.from(grid.querySelectorAll<HTMLElement>('[data-habit-cell]'));
    if (!cells.length) return;
    const anim = animate(cells, {
      opacity: [0, 1],
      scale: [0.84, 1],
      duration: 280,
      delay: stagger(8, { from: 'first' }),
      ease: ANIME_EASE.outQuart,
      onComplete: () => {
        for (const el of cells) {
          el.style.removeProperty('opacity');
          el.style.removeProperty('transform');
        }
      },
    });
    return () => {
      anim.cancel();
      for (const el of cells) {
        el.style.removeProperty('opacity');
        el.style.removeProperty('transform');
      }
    };
  }, [activeTab]);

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
  const [newHabitAnchor, setNewHabitAnchor] = useState<RhythmAnchor>('anytime');

  const safeOwnerId = ownerId || 'preview';
  const [habitAnchorBundle, setHabitAnchorBundle] = useState<{
    owner: string;
    map: Record<string, RhythmAnchor>;
  }>(() => ({
    owner: safeOwnerId,
    map: readHabitAnchorMap(safeOwnerId),
  }));

  useEffect(() => {
    const syncAnchors = () => {
      setHabitAnchorBundle({ owner: safeOwnerId, map: readHabitAnchorMap(safeOwnerId) });
    };
    window.addEventListener(FORMA_ANCHORS_UPDATED_EVENT, syncAnchors);
    window.addEventListener('storage', syncAnchors);
    return () => {
      window.removeEventListener(FORMA_ANCHORS_UPDATED_EVENT, syncAnchors);
      window.removeEventListener('storage', syncAnchors);
    };
  }, [safeOwnerId]);

  const habitAnchors = useMemo(
    () => (habitAnchorBundle.owner === safeOwnerId ? habitAnchorBundle.map : readHabitAnchorMap(safeOwnerId)),
    [habitAnchorBundle, safeOwnerId]
  );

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

  const groupedDisplayedHabits = useMemo(() => {
    const buckets: Record<RhythmAnchor, HabitItem[]> = {
      morning: [],
      afternoon: [],
      evening: [],
      anytime: [],
    };
    for (const h of displayedHabits) {
      const anchor = resolveHabitRhythmAnchor(h, habitAnchors);
      buckets[anchor].push(h);
    }
    const hasSpecificAnchors =
      buckets.morning.length > 0 || buckets.afternoon.length > 0 || buckets.evening.length > 0;
    return {
      hasSpecificAnchors,
      groups: RHYTHM_GROUP_ORDER.filter((anchor) => buckets[anchor].length > 0).map((anchor) => ({
        anchor,
        label: formatRhythmAnchorLabel(anchor),
        items: buckets[anchor],
      })),
    };
  }, [displayedHabits, habitAnchors]);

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
      pct: total > 0 ? Math.round((completedToday / total) * 100) : 0,
      allDone: total > 0 && completedToday === total,
      recoveringCount,
      recoveredTodayCount,
      activeDaysLast7,
      totalCheckinsLast7,
    };
  }, [displayedHabits, habits, recoveryById, todayIso, optimisticDone]);

  const habitGoalGradient = useMemo(
    () =>
      evaluateGoalGradient({
        momentumPct: dailySummary.pct,
        todayHasActivePillar: dailySummary.total > 0,
        habitsDone: dailySummary.completedToday,
        habitsTotal: dailySummary.total,
        oneThingDone: true,
        hasOneThing: false,
        gymDoneToday: true,
        gymScheduledToday: false,
        gymIsRestDayToday: true,
        gymCompletedWeek: 0,
        gymScheduledWeek: 0,
      }),
    [dailySummary]
  );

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



  const handleAddHabit = async (preset?: { title: string; category: string; cue: string }) => {
    const clean = (preset?.title ?? title).trim();
    if (!clean || habitSaving) return;
    setHabitSaving(true);
    try {
      const resolvedCue = applyRhythmAnchorToCue(
        preset?.cue ?? cue,
        preset ? 'anytime' : newHabitAnchor
      );
      const ok = await onCreateHabit({
        title: clean,
        category: (preset?.category ?? category).trim() || 'Personal',
        polarity: preset ? 'good' : polarity,
        targetDaysPerMonth: 20,
        completedDates: [],
        missedDates: [],
        scheduleDays: [1, 2, 3, 4, 5],
        trackingStartDate: todayIso,
        cue: resolvedCue,
      });
      if (!ok || preset) return;
      setTitle('');
      setCue('');
      setNewHabitAnchor('anytime');
    } finally {
      setHabitSaving(false);
    }
  };

  const handleCycleHabitAnchor = (h: HabitItem) => {
    const curr = resolveHabitRhythmAnchor(h, habitAnchors);
    const order: RhythmAnchor[] = ['morning', 'afternoon', 'evening', 'anytime'];
    const next = order[(order.indexOf(curr) + 1) % order.length];
    const nextMap = writeHabitAnchor(safeOwnerId, h.id, next);
    setHabitAnchorBundle({ owner: safeOwnerId, map: nextMap });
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
        title={activeTab === 'habits' ? 'Habits & Routines' : 'Gym & Training'}
        description={
          activeTab === 'habits'
            ? 'One calm tap a day. Rest days stay neutral — never miss twice.'
            : 'Build your custom weekly split, check off exercises, and protect recovery days.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {onOpenAiEngine && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  onOpenAiEngine(
                    'consistency',
                    'Check my habit consistency and gym split rhythm, and suggest practical recovery steps.'
                  )
                }
              >
                <Sparkles className="w-3.5 h-3.5" />
                Recovery check
              </Button>
            )}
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
                  { id: 'health', label: 'Gym & Training', icon: Dumbbell },
                ]}
              />
            )}
          </div>
        }
      />

      {activeTab === 'habits' && (
        <div className="space-y-6">
          {/* Quick add habit */}
          <SpotlightCard className="rounded-2xl p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleAddHabit()}
                placeholder="Add a daily habit & press Enter…"
                className="flex-1"
                aria-label="New habit title"
              />
              <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setHabitOptionsOpen((v) => !v)}
                  className="h-11 sm:h-10 px-3.5 justify-center"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Options
                </Button>
                <Button onClick={() => void handleAddHabit()} disabled={!title.trim() || habitSaving} className="h-11 sm:h-10 justify-center">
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
                      placeholder="Category (e.g., Gym, Study)"
                      aria-label="Habit category"
                    />
                    <SlidingPillTabs
                      layoutId="forma-habit-polarity-pill"
                      size="sm"
                      className="w-full justify-between bg-canvas"
                      value={polarity}
                      onChange={setPolarity}
                      options={[
                        { id: 'good', label: 'Build' },
                        { id: 'bad', label: 'Break' },
                      ]}
                    />
                    <Input
                      value={cue}
                      onChange={(e) => setCue(e.target.value)}
                      placeholder="Cue / trigger (e.g., After coffee)"
                      aria-label="Habit cue"
                    />
                  </div>
                  <div className="mt-2.5 grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-1.5">
                    <span className="col-span-4 sm:col-span-1 text-[11px] font-medium text-ink-muted sm:mr-1">When:</span>
                    {RHYTHM_ANCHOR_OPTIONS.map((opt) => {
                      const active = newHabitAnchor === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setNewHabitAnchor(opt.id)}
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
                </motion.div>
              )}
            </AnimatePresence>
          </SpotlightCard>

          {/* Daily Check-Off List — Front & Center */}
          {habits.length === 0 ? (
            <div data-tour="habit-matrix">
              <EmptyState
                variant="habits"
                title={starterAction.title}
                description={starterAction.description}
                action={
                  <Button
                    size="sm"
                    disabled={habitSaving}
                    className="min-h-[40px] px-4 rounded-lg"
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
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <RoomMetaLine
                      items={[
                        lightDayActive ? 'Light Day check-in' : "Today's check-in",
                        `${dailySummary.completedToday}/${dailySummary.total} logged today`,
                        dailySummary.activeDaysLast7 > 0 ? `${dailySummary.activeDaysLast7}/7 active days` : undefined,
                      ]}
                    />
                    {habitGoalGradient.habitsCue && (
                      <p
                        className="text-xs font-medium tabular-nums"
                        style={{ color: 'var(--forma-cobalt)' }}
                      >
                        {habitGoalGradient.habitsCue}
                      </p>
                    )}
                    {lightDayActive && habits.length > 1 && (
                      <p className="text-xs text-ink-muted">
                        {habits.length - 1} other habit{habits.length - 1 === 1 ? '' : 's'} resting quietly
                      </p>
                    )}
                  </div>
                  <MiniRing percent={dailySummary.pct} size={42} stroke={4} brighten />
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

                <div className="space-y-4">
                  {groupedDisplayedHabits.groups.map((group) => (
                    <div key={group.anchor} className="space-y-2">
                      {groupedDisplayedHabits.hasSpecificAnchors && (
                        <p className="px-1 text-[11px] font-mono uppercase tracking-[0.06em] text-ink-muted">
                          {group.label}
                        </p>
                      )}
                      <ul className="space-y-2">
                        {group.items.map((h) => {
                          const recovery = recoveryById.get(h.id) ?? getHabitRecoveryState(h, todayIso);
                          const isCellBusy = Boolean(busyCells[`checkin:${h.id}:${todayIso}`]);
                          const anchor = resolveHabitRhythmAnchor(h, habitAnchors);
                          const cleanCue = stripRhythmAnchor(h.cue);
                          return (
                            <li
                              key={h.id}
                              className={cn(
                                'w-full min-h-[58px] px-4 py-3 rounded-xl border flex items-center justify-between gap-3 transition-colors duration-150',
                                recovery.doneToday
                                  ? 'bg-accent text-accent-ink border-accent'
                                  : recovery.needsRecovery
                                  ? 'bg-surface border-rule-strong hover:bg-surface-elevated'
                                  : 'bg-canvas text-ink border-rule hover:border-rule-strong',
                                focusedRecordId === h.id && 'ring-2 ring-accent/70'
                              )}
                            >
                              <button
                                type="button"
                                disabled={isCellBusy}
                                onClick={() => void handleToggleTodayCheckin(h, recovery.doneToday)}
                                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer disabled:opacity-75"
                              >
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
                                  <AnimatedCheck checked={recovery.doneToday} className="w-3.5 h-3.5" />
                                </span>
                                <span className="min-w-0">
                                  <span className="block text-sm font-medium truncate">{h.title}</span>
                                  {cleanCue && (
                                    <span
                                      className={cn(
                                        'block text-[11px] truncate mt-0.5',
                                        recovery.doneToday ? 'opacity-75' : 'text-ink-muted'
                                      )}
                                    >
                                      {cleanCue}
                                    </span>
                                  )}
                                </span>
                              </button>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleCycleHabitAnchor(h)}
                                  title="Cycle time-of-day rhythm"
                                  className={cn(
                                    'min-h-[26px] px-2 rounded-md border text-[10px] font-medium transition-colors cursor-pointer',
                                    recovery.doneToday
                                      ? 'border-accent-ink/25 bg-accent-ink/10 text-accent-ink/90 hover:bg-accent-ink/20'
                                      : anchor !== 'anytime'
                                      ? 'border-rule-strong bg-accent-soft text-ink'
                                      : 'border-rule bg-surface text-ink-muted hover:text-ink'
                                  )}
                                >
                                  {formatRhythmAnchorLabel(anchor)}
                                </button>
                                <span
                                  className={cn(
                                    'shrink-0 inline-flex items-center gap-1.5 font-mono text-[10px] tabular-nums',
                                    recovery.doneToday
                                      ? recovery.recoveredToday
                                        ? 'text-accent-ink font-medium'
                                        : 'opacity-80'
                                      : recovery.needsRecovery
                                      ? 'text-ink font-medium'
                                      : 'text-ink-muted'
                                  )}
                                >
                                  {recovery.needsRecovery && <RotateCcw className="w-3 h-3" />}
                                  {recovery.recoveredToday && <Sparkles className="w-3 h-3" />}
                                  {recovery.statusLabel}
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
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
                          className="min-h-[38px] px-3.5 rounded-lg border border-invert-rule bg-invert-chip text-xs font-medium text-invert-ink hover:bg-invert-rule transition-colors cursor-pointer shrink-0 self-start"
                        >
                          View history
                        </button>
                      </div>

                      <div className="pt-3 border-t border-invert-rule grid grid-cols-3 gap-3">
                        <div>
                          <p className="text-xs text-invert-muted">Today</p>
                          <p className="mt-0.5 font-display text-lg font-semibold text-invert-ink tabular-nums">
                            {dailySummary.completedToday}/{dailySummary.total}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-invert-muted">Active (7d)</p>
                          <p className="mt-0.5 font-display text-lg font-semibold text-invert-ink tabular-nums">
                            {dailySummary.activeDaysLast7}/7 days
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-invert-muted">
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
                      className="overflow-hidden space-y-6"
                    >
                      {/* Rolling Matrix */}
                      <SpotlightCard className="p-5 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-medium text-ink-muted tabular-nums">
                            {matrixRange}-day rolling matrix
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
                                <th className="text-left text-xs font-medium text-ink-muted pb-1 pr-4">Habit</th>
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
                                <th className="text-xs font-medium text-ink-muted pb-1 text-right pl-3">Rhythm</th>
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
                                  <td className="pr-4 pt-2 text-[11px] font-medium text-ink-muted">Daily %</td>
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
                        <SpotlightCard className="p-5 sm:p-6 space-y-3">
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
                            <div ref={heatmapGridRef} className="inline-grid grid-flow-col grid-rows-7 gap-1.5">
                              {heatmap.map((cell) => (
                                <div
                                  key={cell.iso}
                                  data-habit-cell=""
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
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                          <SpotlightCard className="lg:col-span-7 p-5 sm:p-6 h-full">
                            <h2 className="font-display text-lg font-semibold text-ink mb-1">28-Day Rhythm Breakdown</h2>
                            <p className="text-xs text-ink-muted mb-4">
                              Rest days and unlogged dates stay neutral instead of penalizing your progress.
                            </p>
                            <div className="w-full h-[220px]">
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={chartData}>
                                  <CartesianGrid vertical={false} stroke="var(--forma-rule)" />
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

                          <SpotlightCard className="lg:col-span-5 p-5 sm:p-6 space-y-3 h-full">
                            <h2 className="font-display text-lg font-semibold text-ink">Rhythm Signals</h2>
                            <div className="rounded-xl bg-canvas border border-rule p-4">
                              <p className="text-xs font-medium text-ink-muted">Most consistent</p>
                              <p className="mt-1 text-sm font-semibold text-ink tabular-nums">
                                {insights.mostConsistent
                                  ? `${insights.mostConsistent.title} (${insights.mostConsistent.completionRate}%)`
                                  : 'Need ≥3 logged days'}
                              </p>
                            </div>
                            <div className="rounded-xl bg-canvas border border-rule p-4">
                              <p className="text-xs font-medium text-ink-muted">Gentle recovery focus</p>
                              <p className="mt-1 text-sm font-semibold text-ink tabular-nums">
                                {insights.needsAttention
                                  ? `${insights.needsAttention.title} — try a smaller cue`
                                  : insights.mostConsistent
                                  ? 'All logged rhythms feel steady'
                                  : 'Need ≥3 logged days'}
                              </p>
                            </div>
                            <div className="rounded-xl bg-canvas border border-rule p-4">
                              <p className="text-xs font-medium text-ink-muted">Weekly shift</p>
                              <p className="mt-1 text-sm font-semibold text-ink tabular-nums">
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
        <GymTrainingPanel
          ownerId={ownerId}
          todayIso={todayIso}
          focusedRecordId={focusedRecordId}
          vault={vault}
          tasks={tasks}
          onCreateVaultEntry={onCreateVaultEntry}
          onRequestDeleteLog={(id, logTitle) => setDeleteTarget({ kind: 'health', id, title: logTitle })}
        />
      )}

      <ConfirmActionDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.kind === 'habit' ? 'Delete habit?' : 'Delete training log?'}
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
