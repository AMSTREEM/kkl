import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, Check, Flame, HeartPulse, Plus, Trash2, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CollectionPageState, HabitItem, HabitPolarity, TaskItem, VaultEntry } from '../../types/os';
import {
  addDaysIso,
  calculateActivityHeatmap,
  calculateHabitBehaviorInsights,
  computeHabitStreak,
  toLocalIsoDate,
} from '../../core/osEngine';
import { MOTION_EASE, SlidingPillTabs, SpotlightCard, TACTILE_SPRING } from '../MotionPrimitives';
import { EmptyState, LoadMoreBar, SectionHeading } from './OsPrimitives';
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
}: HabitsHealthViewProps) {
  const [todayIso] = useState(() => toLocalIsoDate());
  const [matrixRange, setMatrixRange] = useState<MatrixRange>('14');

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
    () => calculateHabitBehaviorInsights(habits, todayIso, 28),
    [habits, todayIso]
  );

  const heatmap = useMemo(
    () => calculateActivityHeatmap(habits, todayIso, 70),
    [habits, todayIso]
  );

  const goodHabitsCount = useMemo(() => habits.filter((h) => h.polarity === 'good').length, [habits]);

  const chartData = useMemo(
    () =>
      insights.records.map((r) => ({
        name: r.title.length > 14 ? `${r.title.slice(0, 14)}…` : r.title,
        completed: r.completed,
        missed: r.missed,
        unknown: r.unknown,
      })),
    [insights.records]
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
    if (!clean) return;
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
  };

  const handleAddHealthLog = async () => {
    const clean = healthTitle.trim();
    if (!clean) return;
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
  };

  return (
    <div>
      <SectionHeading
        eyebrow="Growth"
        title={activeTab === 'habits' ? 'Habits & Routines' : 'Health & Training'}
        description={
          activeTab === 'habits'
            ? 'Cycle cells Completed → Missed → Unlogged. Unknown days remain neutral and never distort your score.'
            : 'Track training blocks, recovery notes, nutrition cues, and linked fitness actions.'
        }
        actions={
          hideTabs ? undefined : (
            <SlidingPillTabs
              layoutId="forma-habits-tab-pill"
              value={activeTab}
              onChange={onChangeTab}
              options={[
                { id: 'habits', label: 'Habit Matrix', icon: Activity },
                { id: 'health', label: 'Health & Fitness', icon: HeartPulse },
              ]}
            />
          )
        }
      />

      <AnimatePresence mode="wait" initial={false}>
        {activeTab === 'habits' && (
          <motion.div
            key="tab-habits"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
            className="space-y-5"
          >
            {/* Quick add habit */}
            <SpotlightCard className="p-5">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddHabit()}
                  placeholder="New habit (e.g., 40m Morning Reading)…"
                  className="md:col-span-4"
                  aria-label="New habit title"
                />
                <Input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Category"
                  className="md:col-span-2"
                  aria-label="Habit category"
                />
                <select
                  value={polarity}
                  onChange={(e) => setPolarity(e.target.value as HabitPolarity)}
                  className="h-10 rounded-full border border-input bg-surface px-3.5 text-xs text-ink md:col-span-2"
                  aria-label="Habit polarity"
                >
                  <option value="good">Build (Good)</option>
                  <option value="bad">Break (Avoid)</option>
                </select>
                <Input
                  value={cue}
                  onChange={(e) => setCue(e.target.value)}
                  placeholder="Cue / trigger"
                  className="md:col-span-2"
                  aria-label="Habit cue"
                />
                <Button onClick={() => void handleAddHabit()} disabled={!title.trim()} className="md:col-span-2">
                  <Plus className="w-3.5 h-3.5" />
                  Track Habit
                </Button>
              </div>
            </SpotlightCard>

            {/* Tri-State Matrix with 14d / 28d toggle & Daily Completion Sparkbar */}
            {habits.length === 0 ? (
              <div data-tour="habit-matrix">
                <EmptyState
                  title="No habits tracked yet"
                  description="Add a habit above or click a calm starter routine below to open your rolling matrix."
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      {[
                        { title: '20m Deep Reading', category: 'Learning', cue: 'After morning coffee' },
                        { title: '15m Outside Walk', category: 'Health', cue: 'After lunch' },
                        { title: 'Plan Next 3 Actions', category: 'Focus', cue: 'Before closing laptop' },
                      ].map((preset) => (
                        <Button
                          key={preset.title}
                          variant="outline"
                          size="sm"
                          onClick={() => void handleAddHabit(preset)}
                        >
                          <Plus className="w-3 h-3" />
                          {preset.title}
                        </Button>
                      ))}
                    </div>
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
                        const streak = computeHabitStreak(h.completedDates, todayIso);
                        const milestone = getStreakMilestone(streak);
                        return (
                          <motion.tr key={h.id} layout transition={TACTILE_SPRING}>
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
                              const isDone = h.completedDates.includes(iso);
                              const isMissed = (h.missedDates ?? []).includes(iso);
                              return (
                                <td key={iso} className="text-center">
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.78 }}
                                    whileHover={{ scale: 1.08 }}
                                    transition={TACTILE_SPRING}
                                    onClick={() => void onCycleHabitDate(h.id, iso, 'tri')}
                                    aria-label={`${h.title} on ${iso}: ${isDone ? 'completed' : isMissed ? 'missed' : 'unlogged'}`}
                                    className={cn(
                                      'w-7 h-7 rounded-lg inline-flex items-center justify-center border transition-colors cursor-pointer',
                                      isDone
                                        ? 'bg-accent text-accent-ink border-accent'
                                        : isMissed
                                        ? 'bg-danger/15 text-danger border-danger/40'
                                        : 'bg-canvas text-transparent border-rule hover:border-rule-strong'
                                    )}
                                  >
                                    {isDone ? (
                                      <Check className="w-3.5 h-3.5" />
                                    ) : isMissed ? (
                                      <X className="w-3.5 h-3.5" />
                                    ) : null}
                                  </motion.button>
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
                                onClick={() => void onDeleteHabit(h.id)}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </td>
                          </motion.tr>
                        );
                      })}
                      {/* Daily Completion Sparkbar Row */}
                      {goodHabitsCount > 0 && (
                        <tr>
                          <td className="pr-4 pt-2 font-mono text-[9px] uppercase text-ink-muted">Daily %</td>
                          {recentDays.map((iso) => {
                            const doneCount = habits.filter(
                              (h) => h.polarity === 'good' && h.completedDates.includes(iso)
                            ).length;
                            const pct = Math.round((doneCount / goodHabitsCount) * 100);
                            return (
                              <td key={iso} className="pt-2 text-center align-bottom">
                                <div
                                  title={`${iso}: ${doneCount}/${goodHabitsCount} (${pct}%)`}
                                  className="mx-auto w-2 h-7 rounded-full bg-surface-muted overflow-hidden flex items-end"
                                >
                                  <motion.div
                                    initial={{ scaleY: 0 }}
                                    animate={{ scaleY: pct / 100 }}
                                    transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                                    className="w-full h-full bg-accent origin-bottom rounded-full"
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

                <p className="pt-3 border-t border-rule font-mono text-[10px] text-ink-muted flex flex-wrap items-center gap-4">
                  <span>Legend:</span>
                  <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-accent inline-block" /> Completed</span>
                  <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-danger/25 border border-danger/40 inline-block" /> Missed</span>
                  <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-canvas border border-rule inline-block" /> Unlogged (neutral)</span>
                </p>
              </SpotlightCard>
              </div>
            )}

            {/* 10-Week Aggregated Contribution Heatmap */}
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
                      <motion.div
                        key={cell.iso}
                        whileHover={{ scale: 1.2 }}
                        transition={{ duration: 0.12 }}
                        title={`${cell.iso}: ${cell.completedCount}/${cell.totalGoodHabits} habits`}
                        className={cn(
                          'w-5 h-5 sm:w-6 sm:h-6 rounded-[6px] border transition-colors shrink-0',
                          HEATMAP_TONE[cell.intensity]
                        )}
                      />
                    ))}
                  </div>
                </div>
              </SpotlightCard>
            )}

            {/* 28-Day Behavior Insights */}
            {insights.records.length > 0 && (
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

            <LoadMoreBar
              label="habits"
              loadedCount={habits.length}
              pageState={habitsPage}
              onLoadMore={onLoadMoreHabits}
            />
          </motion.div>
        )}

        {activeTab === 'health' && (
          <motion.div
            key="tab-health"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
            className="space-y-5"
          >
            <SpotlightCard className="p-5 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <Input
                  value={healthTitle}
                  onChange={(e) => setHealthTitle(e.target.value)}
                  placeholder="Log workout, recovery check, sleep note…"
                  className="sm:col-span-6"
                />
                <Input
                  value={healthTopic}
                  onChange={(e) => setHealthTopic(e.target.value)}
                  placeholder="Tag (Training, Sleep…)"
                  className="sm:col-span-3"
                />
                <Button onClick={() => void handleAddHealthLog()} disabled={!healthTitle.trim()} className="sm:col-span-3">
                  <Plus className="w-3.5 h-3.5" />
                  Save Log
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
                      <motion.div
                        key={log.id}
                        layout
                        transition={TACTILE_SPRING}
                        className="rounded-2xl border border-rule bg-canvas p-4 flex items-start justify-between gap-3"
                      >
                        <div>
                          <p className="font-mono text-[10px] uppercase text-ink-muted">
                            {log.topic} · {log.createdDate}
                          </p>
                          <p className="text-sm font-semibold text-ink mt-0.5">{log.title}</p>
                          {log.body && <p className="text-xs text-ink-secondary mt-1">{log.body}</p>}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-ink-muted hover:text-danger shrink-0"
                          aria-label={`Delete ${log.title}`}
                          onClick={() => void onDeleteVaultEntry(log.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </motion.div>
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
