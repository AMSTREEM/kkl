import React, { useMemo, useState } from 'react';
import { Check, CheckSquare, Flame, Pencil, Plus, Trash2 } from 'lucide-react';
import { HabitItem, HabitPolarity } from '../types/os';
import {
  addDaysIso,
  calculateHabitBehaviorInsights,
  computeHabitStreak,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { HeroMetricsRow, SlideOverDrawer, ViewHeader } from './DesignSystem';
import { AnimatedSvgPath } from './MotionPrimitives';
import { HabitStreakNodeChain } from './PrecisionInstruments';

type Range = 7 | 14 | 30;
type PolarityFilter = 'all' | HabitPolarity;

interface HabitMatrixViewProps {
  habits: HabitItem[];
  onToggleHabitDate: (habitId: string, dateIso: string) => void;
  onAddHabit: (habit: HabitItem) => void;
  onUpdateHabit: (habitId: string, patch: Partial<HabitItem>) => void;
  onDeleteHabit: (habitId: string) => void;
}

const CATEGORY_OPTIONS = [
  'Deen',
  'Health',
  'Fitness',
  'Study',
  'Productivity',
  'Sleep',
  'Career',
  'Personal',
];

export const HabitMatrixView: React.FC<HabitMatrixViewProps> = ({
  habits,
  onToggleHabitDate,
  onAddHabit,
  onUpdateHabit,
  onDeleteHabit,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const [range, setRange] = useState<Range>(14);
  const [polarityFilter, setPolarityFilter] = useState<PolarityFilter>('all');
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [hoveredSplineIdx, setHoveredSplineIdx] = useState<number | null>(null);

  // Create form
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Health');
  const [newPolarity, setNewPolarity] = useState<HabitPolarity>('good');
  const [newTarget, setNewTarget] = useState('25');

  const daysWindow = useMemo(
    () => Array.from({ length: range }, (_, idx) => addDaysIso(todayIso, -(range - 1 - idx))),
    [range, todayIso],
  );

  const days30 = useMemo(
    () => Array.from({ length: 30 }, (_, idx) => addDaysIso(todayIso, -(29 - idx))),
    [todayIso],
  );

  const visibleHabits = useMemo(
    () =>
      habits.filter((h) => (polarityFilter === 'all' ? true : h.polarity === polarityFilter)),
    [habits, polarityFilter],
  );

  const goodHabits = useMemo(() => habits.filter((h) => h.polarity === 'good'), [habits]);
  const todayCompletedCount = useMemo(
    () => goodHabits.filter((h) => h.completedDates.includes(todayIso)).length,
    [goodHabits, todayIso],
  );
  const bestStreak = useMemo(
    () =>
      goodHabits.reduce(
        (best, h) => Math.max(best, computeHabitStreak(h.completedDates, todayIso)),
        0,
      ),
    [goodHabits, todayIso],
  );
  const insights = useMemo(
    () => calculateHabitBehaviorInsights(habits, todayIso, 28),
    [habits, todayIso],
  );

  const editingHabit = useMemo(
    () => habits.find((h) => h.id === editingHabitId) ?? null,
    [editingHabitId, habits],
  );

  // 30-day solid spline consistency series
  const consistencySeries = useMemo(() => {
    const tracked = goodHabits.length > 0 ? goodHabits : visibleHabits;
    return days30.map((iso) => {
      const done = tracked.filter((h) => h.completedDates.includes(iso)).length;
      const pct = tracked.length > 0 ? Math.round((done / tracked.length) * 100) : 0;
      return { iso, done, total: tracked.length, pct };
    });
  }, [days30, goodHabits, visibleHabits]);

  const avg30Rate = useMemo(() => {
    if (consistencySeries.length === 0) return 0;
    return Math.round(
      consistencySeries.reduce((sum, p) => sum + p.pct, 0) / consistencySeries.length,
    );
  }, [consistencySeries]);

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    onAddHabit({
      id: makeSafeId('habit'),
      title,
      category: newCategory,
      polarity: newPolarity,
      targetDaysPerMonth: Math.max(1, Math.min(31, Number(newTarget) || 25)),
      completedDates: [],
    });
    setNewTitle('');
    setCreateOpen(false);
  };

  // Spline SVG geometry
  const splineW = 860;
  const splineH = 124;
  const padX = 16;
  const padY = 14;
  const splineCoords = consistencySeries.map((pt, idx) => {
    const x =
      padX + (idx / Math.max(1, consistencySeries.length - 1)) * (splineW - padX * 2);
    const y = padY + (1 - pt.pct / 100) * (splineH - padY * 2);
    return { ...pt, x, y };
  });
  const splineLine =
    splineCoords.length > 1
      ? splineCoords.reduce((acc, pt, idx, arr) => {
          if (idx === 0) return `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
          const prev = arr[idx - 1];
          const cx = ((prev.x + pt.x) / 2).toFixed(1);
          return `${acc} C ${cx} ${prev.y.toFixed(1)}, ${cx} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
        }, '')
      : '';
  const splineArea =
    splineCoords.length > 1
      ? `${splineLine} L ${splineCoords[splineCoords.length - 1].x.toFixed(1)} ${splineH - padY} L ${splineCoords[0].x.toFixed(1)} ${splineH - padY} Z`
      : '';

  const activeSplinePoint =
    hoveredSplineIdx !== null ? splineCoords[hoveredSplineIdx] : splineCoords[splineCoords.length - 1];

  return (
    <div className="oryn-module oryn-module--habits space-y-6">
      <ViewHeader
        entity="life"
        icon={<CheckSquare className="h-5 w-5" strokeWidth={1.6} />}
        title="Habits"
        subtitle="Contribution adherence matrix and 30-day protocol consistency telemetry."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
              {(['all', 'good', 'bad'] as PolarityFilter[]).map((pol) => (
                <button
                  key={pol}
                  type="button"
                  onClick={() => setPolarityFilter(pol)}
                  className={`h-6 rounded-[3px] px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] cursor-pointer ${
                    polarityFilter === pol
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {pol === 'all' ? 'All' : pol === 'good' ? 'Build' : 'Avoid'}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
              {([7, 14, 30] as Range[]).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setRange(days)}
                  className={`h-6 rounded-[3px] px-2 font-mono text-[10px] tabular-nums cursor-pointer ${
                    range === days
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex h-7 items-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-3 text-[12px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              New Habit
            </button>
          </div>
        }
      />

      <HeroMetricsRow
        items={[
          { label: 'Logged Today', value: `${todayCompletedCount}/${goodHabits.length}` },
          { label: 'Peak Streak', value: `${bestStreak}d` },
          { label: '30d Rate', value: `${avg30Rate}%` },
          {
            label: 'Top Anchor',
            value: insights.mostConsistent
              ? `${insights.mostConsistent.completionRate ?? 0}%`
              : '—',
          },
        ]}
      />

      {/* GitHub/Linear-Style Architectural Contribution Matrix */}
      <section
        aria-label="Habit contribution matrix"
        className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
              Contribution Matrix
            </h2>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              Last {range} days
            </span>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)]">
            Click any cell to toggle completion
          </span>
        </div>

        {visibleHabits.length === 0 ? (
          <div className="p-10 text-center text-[13px] text-[var(--text-muted)]">
            No habits match this filter. Click <strong>New Habit</strong> to track a protocol.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
                  <th className="py-2.5 pl-5 pr-3 text-left font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] min-w-[210px]">
                    Protocol
                  </th>
                  <th className="px-3 py-2.5 text-right font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] whitespace-nowrap">
                    Streak
                  </th>
                  <th className="px-5 py-2.5 text-left font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    <div className="flex items-center justify-between gap-2">
                      <span>{daysWindow[0]?.slice(5)}</span>
                      <span>Today ({todayIso.slice(5)})</span>
                    </div>
                  </th>
                  <th className="w-16 pr-5 text-right font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Hit
                  </th>
                </tr>
              </thead>
              <tbody className="oryn-stagger-rows divide-y divide-[var(--border-subtle)]">
                {visibleHabits.map((habit, idx) => {
                  const streak = computeHabitStreak(habit.completedDates, todayIso);
                  const isBad = habit.polarity === 'bad';
                  const todayDone = habit.completedDates.includes(todayIso);
                  const hitCount = daysWindow.filter((iso) =>
                    habit.completedDates.includes(iso),
                  ).length;

                  return (
                    <tr
                      key={habit.id}
                      style={{ '--index': idx } as React.CSSProperties}
                      className="group transition-colors hover:bg-[var(--bg-hover)]"
                    >
                      <td className="py-3 pl-5 pr-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            type="button"
                            data-checked={todayDone ? 'true' : 'false'}
                            onClick={() => onToggleHabitDate(habit.id, todayIso)}
                            aria-label={`Toggle today for ${habit.title}`}
                            className={`oryn-check-pop grid h-5 w-5 shrink-0 place-items-center rounded-[4px] border cursor-pointer ${
                              todayDone
                                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                                : 'border-[var(--border-strong)] text-transparent hover:border-[var(--text-primary)]'
                            }`}
                          >
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingHabitId(habit.id)}
                                className="truncate text-[13px] font-medium text-[var(--text-primary)] hover:underline cursor-pointer"
                              >
                                {habit.title}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingHabitId(habit.id)}
                                aria-label={`Edit ${habit.title}`}
                                className="opacity-0 group-hover:opacity-100 text-[var(--text-faint)] hover:text-[var(--text-primary)] transition-opacity cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            </div>
                            <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                              {habit.category} · {isBad ? 'Avoid' : `${habit.targetDaysPerMonth}d/mo`}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3 text-right font-mono text-[12px] font-semibold tabular-nums whitespace-nowrap text-[var(--text-primary)]">
                        <span className="inline-flex items-center gap-1">
                          <Flame className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          {streak}d
                        </span>
                      </td>

                      <td className="px-5 py-3">
                        <div className="flex items-center gap-1">
                          {daysWindow.map((iso) => {
                            const done = habit.completedDates.includes(iso);
                            const isTodayCell = iso === todayIso;
                            return (
                              <button
                                key={iso}
                                type="button"
                                data-checked={done ? 'true' : 'false'}
                                onClick={() => onToggleHabitDate(habit.id, iso)}
                                title={`${habit.title} · ${iso}: ${done ? 'Logged' : 'Open'}`}
                                aria-label={`${habit.title} on ${iso}${done ? ' logged' : ''}`}
                                className={`oryn-check-pop h-4 flex-1 min-w-[12px] max-w-[24px] rounded-[2px] border cursor-pointer ${
                                  done
                                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]'
                                    : isTodayCell
                                      ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-active)]'
                                      : 'border-[var(--border-subtle)] bg-[var(--bg-sunken)] hover:border-[var(--border-default)]'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </td>

                      <td className="pr-5 text-right font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        {hitCount}/{range}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Node-Chain 14-Day Streak Pulses */}
      <HabitStreakNodeChain
        habits={visibleHabits}
        daysWindow={daysWindow}
        todayIso={todayIso}
        onToggleDate={onToggleHabitDate}
      />

      {/* Solid-Stroke 30-Day Consistency Spline Chart */}
      <section
        aria-label="30-day habit consistency spline"
        className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
              30-Day Consistency Trajectory
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Daily adherence percentage across active build habits
            </p>
          </div>
          {activeSplinePoint && (
            <div className="font-mono text-[11.5px] tabular-nums text-[var(--text-secondary)]">
              {activeSplinePoint.iso} ·{' '}
              <strong className="text-[var(--text-primary)]">{activeSplinePoint.pct}%</strong>{' '}
              ({activeSplinePoint.done}/{activeSplinePoint.total})
            </div>
          )}
        </div>

        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${splineW} ${splineH}`}
            className="h-32 w-full"
            role="img"
            aria-label="30-day habit consistency chart"
            onMouseLeave={() => setHoveredSplineIdx(null)}
          >
            <defs>
              <linearGradient id="oryn-habit-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.16" />
                <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal solid gridlines */}
            {[0, 50, 100].map((pct) => {
              const y = padY + (1 - pct / 100) * (splineH - padY * 2);
              return (
                <g key={pct}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={splineW - padX}
                    y2={y}
                    stroke="var(--border-subtle)"
                    strokeWidth={1}
                  />
                  <text
                    x={2}
                    y={y + 3}
                    fill="var(--text-faint)"
                    fontSize="9"
                    fontFamily="var(--font-mono)"
                  >
                    {pct}%
                  </text>
                </g>
              );
            })}

            {splineArea && <path d={splineArea} fill="url(#oryn-habit-area)" />}
            {splineLine && (
              <AnimatedSvgPath
                revealKey={`${range}-${polarityFilter}-${visibleHabits.length}-${Math.round(splineCoords.reduce((s, p) => s + p.pct, 0))}`}
                d={splineLine}
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth={1.5}
              />
            )}

            {/* Hover crosshair */}
            {hoveredSplineIdx !== null && splineCoords[hoveredSplineIdx] && (
              <g pointerEvents="none">
                <line
                  x1={splineCoords[hoveredSplineIdx].x}
                  y1={padY}
                  x2={splineCoords[hoveredSplineIdx].x}
                  y2={splineH - padY}
                  stroke="var(--border-strong)"
                  strokeWidth={1}
                />
                <circle
                  cx={splineCoords[hoveredSplineIdx].x}
                  cy={splineCoords[hoveredSplineIdx].y}
                  r={3.5}
                  fill="var(--accent-primary)"
                  stroke="var(--bg-canvas)"
                  strokeWidth={1.5}
                />
              </g>
            )}

            {/* Interactive vertical hit zones */}
            {splineCoords.map((pt, idx) => (
              <rect
                key={pt.iso}
                x={pt.x - (splineW - padX * 2) / 60}
                y={0}
                width={(splineW - padX * 2) / 30}
                height={splineH}
                fill="transparent"
                onMouseEnter={() => setHoveredSplineIdx(idx)}
              />
            ))}
          </svg>
        </div>
      </section>

      {/* Edit Habit Drawer */}
      <SlideOverDrawer
        open={Boolean(editingHabit)}
        onClose={() => setEditingHabitId(null)}
        title={editingHabit?.title ?? 'Habit Settings'}
        subtitle={editingHabit ? `${editingHabit.category} · ${editingHabit.polarity}` : undefined}
        footer={
          editingHabit ? (
            <button
              type="button"
              onClick={() => {
                onDeleteHabit(editingHabit.id);
                setEditingHabitId(null);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[var(--border-default)] px-3 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete Habit
            </button>
          ) : null
        }
      >
        {editingHabit && (
          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Habit Title
              </span>
              <input
                value={editingHabit.title}
                onChange={(event) =>
                  onUpdateHabit(editingHabit.id, {
                    title: event.target.value,
                  })
                }
                className="ui-input w-full px-3 py-2 text-[13.5px]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Category
                </span>
                <select
                  value={editingHabit.category}
                  onChange={(event) =>
                    onUpdateHabit(editingHabit.id, { category: event.target.value })
                  }
                  className="ui-input w-full px-3 py-2 text-[12.5px] bg-[var(--bg-floating)]"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Target Days / Mo
                </span>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={editingHabit.targetDaysPerMonth}
                  onChange={(event) =>
                    onUpdateHabit(editingHabit.id, {
                      targetDaysPerMonth: Math.max(1, Math.min(31, Number(event.target.value) || 20)),
                    })
                  }
                  className="ui-input w-full px-3 py-2 font-mono text-[12.5px]"
                />
              </label>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* New Habit Drawer */}
      <SlideOverDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Habit Protocol"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Habit Name
            </span>
            <input
              autoFocus
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              placeholder="Morning deep work, 10k steps, no late screens..."
              className="ui-input w-full px-3 py-2 text-[13.5px]"
            />
          </label>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Category
              </span>
              <select
                value={newCategory}
                onChange={(event) => setNewCategory(event.target.value)}
                className="ui-input w-full px-2.5 py-2 text-[12px] bg-[var(--bg-floating)]"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Polarity
              </span>
              <select
                value={newPolarity}
                onChange={(event) => setNewPolarity(event.target.value as HabitPolarity)}
                className="ui-input w-full px-2.5 py-2 text-[12px] bg-[var(--bg-floating)]"
              >
                <option value="good">Build</option>
                <option value="bad">Avoid</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Days / Mo
              </span>
              <input
                type="number"
                min={1}
                max={31}
                value={newTarget}
                onChange={(event) => setNewTarget(event.target.value)}
                className="ui-input w-full px-2.5 py-2 font-mono text-[12px]"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={!newTitle.trim()}
            className="w-full h-9 rounded-[4px] bg-[var(--accent-primary)] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer"
          >
            Create Habit
          </button>
        </form>
      </SlideOverDrawer>
    </div>
  );
};
