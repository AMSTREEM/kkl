import { useMemo, useRef, useState } from 'react';
import { Activity, BarChart3, Check, ChevronDown, ChevronUp, Flame, HeartPulse, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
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

function getStreakMilestone(streak: number): string | null {
  if (streak >= 30) return '30d+';
  if (streak >= 14) return '14d+';
  if (streak >= 7) return '7d+';
  if (streak >= 3) return '3d';
  return null;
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
  const [matrixRange, setMatrixRange] = useState<MatrixRange>('14');
  const [habitOptionsOpen, setHabitOptionsOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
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

  const insights = useMemo(
    () => (insightsOpen ? calculateHabitBehaviorInsights(habits, todayIso, 28) : null),
    [insightsOpen, habits, todayIso]
  );

  const heatmap = useMemo(
    () => (insightsOpen ? calculateActivityHeatmap(habits, todayIso, 70) : []),
    [insightsOpen, habits, todayIso]
  );

  const goodHabitsCount = useMemo(() => habits.filter((h) => h.polarity === 'good').length, [habits]);

  const chartData = useMemo(
    () =>
      insights
        ? insights.records.map((r) => ({
            name: r.title.length > 14 ? `${r.title.slice(0, 14)}…` : r.title,
            completed: r.completed,
            missed: r.missed,
            unknown: r.unknown,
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
            ? 'Tap once to log today. Blank days stay neutral and never break your progress.'
            : 'Track training blocks, recovery notes, nutrition cues, and linked fitness actions.'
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
                  { id: 'habits', label: 'Habit Matrix', icon: Activity },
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
              {habitOptionsOpen && (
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
              )}
            </SpotlightCard>

            {/* 1-Tap Today's Check-in (optimistic instant flip, narrows to 1 core habit on Light Day) */}
            {habits.length > 0 && (
              <RoomCard className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <RoomMetaLine
                    items={[
                      lightDayActive ? 'Light Day check-in' : "Today's check-in",
                      lightDayActive
                        ? '1 core habit shown'
                        : `${habits.filter((h) => (h.id in optimisticDone ? optimisticDone[h.id] : (h.completedDates ?? []).includes(todayIso))).length}/${habits.length} done today`,
                    ]}
                  />
                  {lightDayActive && habits.length > 1 && (
                    <span className="text-xs text-ink-muted">
                      {habits.length - 1} other habit{habits.length - 1 === 1 ? '' : 's'} resting quietly
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {(lightDayActive ? habits.slice(0, 1) : habits).map((h) => {
                    const doneDates = h.completedDates ?? [];
                    const done =
                      h.id in optimisticDone
                        ? optimisticDone[h.id]
                        : doneDates.includes(todayIso);
                    const streak = computeHabitStreak(doneDates, todayIso);
                    const isCellBusy = Boolean(busyCells[`checkin:${h.id}:${todayIso}`]);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        disabled={isCellBusy}
                        onClick={() => void handleToggleTodayCheckin(h, done)}
                        className={cn(
                          'min-h-[52px] px-4 py-3 rounded-2xl border flex items-center justify-between gap-2.5 text-left transition-[transform,colors] duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-75',
                          done
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-canvas text-ink border-rule hover:border-rule-strong',
                          focusedRecordId === h.id && 'ring-2 ring-accent/70'
                        )}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={cn(
                              'w-5 h-5 rounded-md border flex items-center justify-center shrink-0',
                              done ? 'border-accent-ink/60 bg-accent-ink/15' : 'border-rule-strong'
                            )}
                          >
                            {done && <Check className="w-3 h-3" />}
                          </span>
                          <span className="text-xs font-medium truncate">{h.title}</span>
                        </span>
                        <span className={cn('font-mono text-[10px] shrink-0 tabular-nums', done ? 'opacity-80' : 'text-ink-muted')}>
                          {streak}d
                        </span>
                      </button>
                    );
                  })}
                </div>
              </RoomCard>
            )}

            {/* Tri-State Matrix with 14d / 28d toggle & Daily Completion Sparkbar */}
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
              <div data-tour="habit-matrix">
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
                        <th className="font-mono text-[10px] uppercase text-ink-muted pb-1 text-right pl-3">Streak</th>
                        <th className="w-8" />
                      </tr>
                    </thead>
                    <tbody>
                      {habits.map((h) => {
                        const doneDates = h.completedDates ?? [];
                        const streak = computeHabitStreak(doneDates, todayIso);
                        const milestone = getStreakMilestone(streak);
                        const doneSet = new Set(doneDates);
                        const missedSet = new Set(h.missedDates ?? []);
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
                              const isMissed = missedSet.has(iso);
                              const isCellBusy = Boolean(busyCells[`matrix:${h.id}:${iso}`]);
                              return (
                                <td key={iso} className="text-center">
                                  <button
                                    type="button"
                                    disabled={isCellBusy}
                                    onClick={() => void handleMatrixCellClick(h.id, iso)}
                                    aria-label={`${h.title} on ${iso}: ${isDone ? 'completed' : isMissed ? 'skipped' : 'unlogged'}`}
                                    className={cn(
                                      'w-8 h-8 rounded-lg inline-flex items-center justify-center border transition-[transform,colors] duration-150 hover:scale-[1.06] active:scale-[0.88] cursor-pointer disabled:opacity-65',
                                      isDone
                                        ? 'bg-accent text-accent-ink border-accent'
                                        : isMissed
                                        ? 'bg-surface-muted text-ink-secondary border-rule-strong'
                                        : 'bg-canvas text-transparent border-rule hover:border-rule-strong'
                                    )}
                                  >
                                    {isDone ? (
                                      <Check className="w-3.5 h-3.5" />
                                    ) : isMissed ? (
                                      <X className="w-3.5 h-3.5" />
                                    ) : null}
                                  </button>
                                </td>
                              );
                            })}
                            <td className="text-right pl-3 font-mono text-xs text-ink tabular-nums">{streak}d</td>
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
                  <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-accent inline-block" /> Done</span>
                  <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-surface-muted border border-rule-strong inline-block" /> Skipped</span>
                  <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-canvas border border-rule inline-block" /> Unlogged (neutral)</span>
                </p>
              </SpotlightCard>
              </div>
            )}

            {habits.length > 0 && (
              <div className="space-y-4">
                <div className="flex justify-start">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setInsightsOpen((v) => !v)}
                    className="rounded-full"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    {insightsOpen ? 'Hide insights & history' : 'Show insights & 10-week history'}
                    {insightsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </Button>
                </div>

                {insightsOpen && (
                  <div className="space-y-5">
                    {goodHabitsCount > 0 && (
                      <SpotlightCard className="p-6 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h2 className="font-display text-lg font-semibold text-ink">10-Week Activity Heatmap</h2>
                            <p className="text-xs text-ink-muted">Aggregated completion intensity across all build habits.</p>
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

                    {insights && insights.records.length > 0 && (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                        <SpotlightCard className="lg:col-span-7 p-6">
                          <h2 className="font-display text-lg font-semibold text-ink mb-1">28-Day Classification</h2>
                          <p className="text-xs text-ink-muted mb-4">
                            Unlogged dates remain explicitly separated as Unknown instead of lowering your score.
                          </p>
                          <div className="w-full h-[220px]">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={chartData}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--forma-rule)" />
                                <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--forma-ink-muted)' }} axisLine={false} tickLine={false} />
                                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--forma-ink-muted)' }} axisLine={false} tickLine={false} />
                                <Tooltip contentStyle={TOOLTIP_STYLE} />
                                <Bar dataKey="completed" stackId="a" fill="var(--forma-chart-1)" radius={[0, 0, 0, 0]} />
                                <Bar dataKey="missed" stackId="a" fill="var(--forma-danger)" />
                                <Bar dataKey="unknown" stackId="a" fill="var(--forma-chart-4)" radius={[6, 6, 0, 0]} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </SpotlightCard>

                        <SpotlightCard className="lg:col-span-5 p-6 space-y-3">
                          <h2 className="font-display text-lg font-semibold text-ink">Behavior Signals</h2>
                          <div className="rounded-2xl bg-canvas border border-rule p-4">
                            <p className="font-mono text-[10px] uppercase text-ink-muted">Most Consistent</p>
                            <p className="mt-1 text-sm font-semibold text-ink">
                              {insights.mostConsistent ? `${insights.mostConsistent.title} (${insights.mostConsistent.completionRate}%)` : 'Need ≥3 logged days'}
                            </p>
                          </div>
                          <div className="rounded-2xl bg-canvas border border-rule p-4">
                            <p className="font-mono text-[10px] uppercase text-ink-muted">Needs Attention</p>
                            <p className="mt-1 text-sm font-semibold text-ink">
                              {insights.needsAttention
                                ? `${insights.needsAttention.title} (${insights.needsAttention.completionRate}%)`
                                : insights.mostConsistent
                                ? 'All logged habits on track'
                                : 'Need ≥3 logged days'}
                            </p>
                          </div>
                          <div className="rounded-2xl bg-canvas border border-rule p-4">
                            <p className="font-mono text-[10px] uppercase text-ink-muted">Momentum Shift</p>
                            <p className="mt-1 text-sm font-semibold text-ink">
                              {insights.improving
                                ? `↑ ${insights.improving.title} (+${insights.improving.trendDelta}%)`
                                : insights.declining
                                ? `↓ ${insights.declining.title} (${insights.declining.trendDelta}%)`
                                : 'Keep logging to detect trend'}
                            </p>
                          </div>
                        </SpotlightCard>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <LoadMoreBar
              label="habits"
              loadedCount={habits.length}
              pageState={habitsPage}
              onLoadMore={onLoadMoreHabits}
            />
          </div>
        )}

        {activeTab === 'health' && (
          <div className="space-y-5">
            <SpotlightCard className="p-5 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <Input
                  value={healthTitle}
                  onChange={(e) => setHealthTitle(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddHealthLog()}
                  placeholder="Log workout, recovery check, sleep note…"
                  className="sm:col-span-6"
                />
                <Input
                  value={healthTopic}
                  onChange={(e) => setHealthTopic(e.target.value)}
                  placeholder="Tag (Training, Sleep…)"
                  className="sm:col-span-3"
                />
                <Button
                  onClick={() => void handleAddHealthLog()}
                  disabled={!healthTitle.trim() || healthSaving}
                  className="sm:col-span-3"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {healthSaving ? 'Saving…' : 'Save Log'}
                </Button>
              </div>
              <Textarea
                value={healthBody}
                onChange={(e) => setHealthBody(e.target.value)}
                placeholder="Metrics, distance, weight, resting HR, energy…"
                rows={2}
              />
            </SpotlightCard>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <SpotlightCard className="lg:col-span-7 p-6">
                <h2 className="font-display text-lg font-semibold text-ink mb-4">Training &amp; Recovery Logs</h2>
                {healthLogs.length === 0 ? (
                  <p className="text-xs text-ink-muted py-6 text-center">No health entries logged yet.</p>
                ) : (
                  <div className="space-y-3">
                    {healthLogs.map((log) => (
                      <div
                        key={log.id}
                        className={cn(
                          'rounded-2xl border border-rule bg-canvas p-4 flex items-start justify-between gap-3',
                          focusedRecordId === log.id && 'ring-2 ring-accent'
                        )}
                      >
                        <div>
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

              <SpotlightCard className="lg:col-span-5 p-6">
                <h2 className="font-display text-lg font-semibold text-ink mb-4">Linked Health Actions</h2>
                {healthTasks.length === 0 ? (
                  <p className="text-xs text-ink-muted py-6 text-center">Assign a task to Health &amp; Fitness to see it here.</p>
                ) : (
                  <ul className="space-y-2">
                    {healthTasks.map((t) => (
                      <li key={t.id} className="rounded-2xl bg-canvas border border-rule px-3.5 py-2.5">
                        <p className="text-xs font-medium text-ink">{t.title}</p>
                        <p className="font-mono text-[10px] uppercase text-ink-muted">
                          {t.status} {t.dueDate ? `· ${t.dueDate}` : ''}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </SpotlightCard>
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
