import React, { useMemo, useState } from 'react';
import { Flame, Pencil, Plus, ShieldAlert, Sparkles, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { HabitItem, HabitPolarity } from '../types/os';
import {
  addDaysIso,
  calculateHabitBehaviorInsights,
  computeHabitStreak,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import {
  dispatchShockwave,
  dispatchShockwaveFromElement,
  GlassHudDrawer,
} from './SpatialPhysicsEngine';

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
  const [pulsingHabitId, setPulsingHabitId] = useState<string | null>(null);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Create form
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Health');
  const [newPolarity, setNewPolarity] = useState<HabitPolarity>('good');
  const [newTarget, setNewTarget] = useState('25');

  const daysWindow = useMemo(
    () => Array.from({ length: range }, (_, idx) => addDaysIso(todayIso, -(range - 1 - idx))),
    [range, todayIso],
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

  const triggerChainPulse = (habit: HabitItem, dateIso: string, el: HTMLElement | null) => {
    const wasDone = habit.completedDates.includes(dateIso);
    onToggleHabitDate(habit.id, dateIso);
    if (!wasDone) {
      setPulsingHabitId(habit.id);
      dispatchShockwaveFromElement(el, {
        tone: habit.polarity === 'bad' ? 'danger' : 'accent',
        count: 16,
      });
      window.setTimeout(() => {
        setPulsingHabitId((prev) => (prev === habit.id ? null : prev));
      }, 950);
    }
  };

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
    dispatchShockwave({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2.5,
      tone: 'accent',
      count: 14,
    });
  };

  return (
    <div className="oryn-module oryn-module--habits mx-auto max-w-[1160px] space-y-6">
      {/* Floating Top Neural Telemetry Bar */}
      <header className="flex flex-col gap-3 rounded-2xl bg-[rgba(10,10,15,0.64)] px-5 py-3.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.07)] lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-5">
          <div>
            <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
              04 / NEURAL STREAK CHAINS
            </p>
            <h1 className="mt-0.5 text-[17px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              Synaptic Habit Filaments
            </h1>
          </div>

          <div className="flex items-center gap-5 font-mono text-[11px] tabular-nums">
            <div>
              <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                Today Pulse
              </span>
              <span className="text-[15px] font-semibold text-[var(--text-primary)]">
                {todayCompletedCount}/{goodHabits.length}
              </span>
            </div>
            <div>
              <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                Peak Chain
              </span>
              <span className="inline-flex items-center gap-1 text-[15px] font-semibold text-[var(--accent-primary)]">
                <Flame className="h-3.5 w-3.5" />
                {bestStreak}d
              </span>
            </div>
            {insights.mostConsistent?.completionRate !== null &&
              insights.mostConsistent?.completionRate !== undefined && (
                <div className="hidden sm:block">
                  <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                    Anchor
                  </span>
                  <span className="text-[13px] font-semibold text-[var(--semantic-success)]">
                    {insights.mostConsistent.title} ({insights.mostConsistent.completionRate}%)
                  </span>
                </div>
              )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-[rgba(255,248,238,0.05)] p-0.5">
            {(['all', 'good', 'bad'] as PolarityFilter[]).map((pol) => (
              <button
                key={pol}
                type="button"
                onClick={() => setPolarityFilter(pol)}
                className={`rounded-full px-3 py-1 font-mono text-[10px] uppercase tracking-[0.08em] cursor-pointer ${
                  polarityFilter === pol
                    ? 'bg-[rgba(200,155,110,0.2)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {pol === 'all' ? 'All' : pol === 'good' ? 'Build' : 'Avoid'}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-full bg-[rgba(255,248,238,0.05)] p-0.5">
            {([7, 14, 30] as Range[]).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setRange(days)}
                className={`rounded-full px-2.5 py-1 font-mono text-[10px] tabular-nums cursor-pointer ${
                  range === days
                    ? 'bg-[rgba(200,155,110,0.2)] text-[var(--text-primary)]'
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
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] shadow-[0_0_20px_rgba(200,155,110,0.38)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            New Chain
          </button>
        </div>
      </header>

      {/* Borderless Neural Streak Chains in Open Void */}
      {visibleHabits.length === 0 ? (
        <div className="py-24 text-center">
          <p className="text-[14px] text-[var(--text-muted)]">
            No neural chains in this filter. Click <strong className="text-[var(--accent-primary)]">New Chain</strong> to ignite one.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleHabits.map((habit) => {
            const streak = computeHabitStreak(habit.completedDates, todayIso);
            const isBad = habit.polarity === 'bad';
            const isPulsing = pulsingHabitId === habit.id;
            const todayDone = habit.completedDates.includes(todayIso);
            const accent = isBad ? 'var(--semantic-danger)' : 'var(--accent-primary)';

            return (
              <div
                key={habit.id}
                className={`group relative rounded-2xl px-5 py-4 transition-all backdrop-blur-xl ${
                  isPulsing
                    ? 'bg-[rgba(200,155,110,0.12)] shadow-[0_0_48px_rgba(200,155,110,0.28)]'
                    : 'bg-[rgba(10,10,15,0.46)] hover:bg-[rgba(14,14,20,0.64)] shadow-[inset_0_1px_0_rgba(255,248,238,0.05)]'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  {/* Left: Habit Identity + Morphing Streak */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <button
                      type="button"
                      onClick={(event) => triggerChainPulse(habit, todayIso, event.currentTarget)}
                      aria-label={`Fire today pulse for ${habit.title}`}
                      className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-full transition-all cursor-pointer ${
                        todayDone
                          ? isBad
                            ? 'bg-[var(--semantic-danger)] text-white shadow-[0_0_24px_var(--semantic-danger)]'
                            : 'bg-[var(--accent-primary)] text-[var(--text-on-accent)] shadow-[0_0_26px_rgba(200,155,110,0.58)]'
                          : 'bg-[rgba(255,248,238,0.06)] text-[var(--text-muted)] hover:bg-[rgba(200,155,110,0.18)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {isBad ? <ShieldAlert size={16} /> : <Sparkles size={16} />}
                    </button>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingHabitId(habit.id)}
                          className="truncate text-[14.5px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
                        >
                          {habit.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingHabitId(habit.id)}
                          aria-label={`Edit ${habit.title}`}
                          className="opacity-0 group-hover:opacity-100 text-[var(--text-faint)] hover:text-[var(--text-primary)] transition-opacity cursor-pointer"
                        >
                          <Pencil size={12} />
                        </button>
                      </div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                        {habit.category} · {isBad ? 'Avoid slip' : `Target ${habit.targetDaysPerMonth}d/mo`}
                      </p>
                    </div>
                  </div>

                  {/* Right: Morphing Streak Counter */}
                  <div className="flex items-center gap-4 shrink-0">
                    <motion.div
                      key={`${habit.id}-${streak}`}
                      initial={{ scale: 0.85, opacity: 0.6 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(255,248,238,0.05)] px-3 py-1 font-mono text-[12px] font-semibold tabular-nums"
                      style={{ color: streak > 0 ? accent : 'var(--text-muted)' }}
                    >
                      <Flame className="h-3.5 w-3.5" />
                      <span>{streak}d chain</span>
                    </motion.div>
                  </div>
                </div>

                {/* Neural Filament + Star Nodes */}
                <div className="mt-4 overflow-x-auto pb-1">
                  <div className="relative flex min-w-[520px] items-center justify-between px-2 py-2">
                    {/* Background Synaptic Track */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-4 top-1/2 h-[1.5px] -translate-y-1/2 bg-[rgba(255,248,238,0.07)]"
                    />
                    {/* Animated Energy Surge Filament when tapped */}
                    {isPulsing && (
                      <motion.div
                        aria-hidden="true"
                        initial={{ scaleX: 0, opacity: 1 }}
                        animate={{ scaleX: 1, opacity: 0 }}
                        transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
                        style={{
                          transformOrigin: 'right center',
                          background: `linear-gradient(90deg, transparent, ${accent}, white)`,
                        }}
                        className="pointer-events-none absolute inset-x-4 top-1/2 h-[3px] -translate-y-1/2 rounded-full"
                      />
                    )}

                    {daysWindow.map((iso, idx) => {
                      const done = habit.completedDates.includes(iso);
                      const prevIso = idx > 0 ? daysWindow[idx - 1] : null;
                      const prevDone = prevIso ? habit.completedDates.includes(prevIso) : false;
                      const isTodayNode = iso === todayIso;

                      return (
                        <div key={iso} className="relative z-10 flex flex-col items-center gap-1.5">
                          {/* Illuminated Synaptic Link to previous star */}
                          {idx > 0 && done && prevDone && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute right-1/2 top-[11px] h-[2px] w-[calc(100%+18px)] -z-10"
                              style={{
                                backgroundColor: accent,
                                boxShadow: `0 0 10px ${accent}`,
                                opacity: 0.65,
                              }}
                            />
                          )}

                          <button
                            type="button"
                            onClick={(event) => triggerChainPulse(habit, iso, event.currentTarget)}
                            title={`${iso}${done ? ' · Completed' : ''}`}
                            aria-label={`${habit.title} on ${iso}${done ? ' completed' : ''}`}
                            className={`relative grid h-6 w-6 place-items-center rounded-full transition-all cursor-pointer ${
                              done
                                ? 'scale-105'
                                : isTodayNode
                                  ? 'bg-[rgba(255,248,238,0.08)] ring-1 ring-[var(--accent-primary)]/60 hover:scale-110'
                                  : 'bg-[rgba(255,248,238,0.04)] hover:bg-[rgba(255,248,238,0.12)] hover:scale-110'
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full transition-all"
                              style={{
                                backgroundColor: done
                                  ? accent
                                  : isTodayNode
                                    ? 'rgba(255,248,238,0.45)'
                                    : 'rgba(255,248,238,0.16)',
                                boxShadow: done ? `0 0 14px ${accent}` : 'none',
                              }}
                            />
                          </button>

                          {(idx === 0 || idx === daysWindow.length - 1 || idx % Math.ceil(range / 5) === 0) && (
                            <span
                              className={`font-mono text-[8.5px] tabular-nums ${
                                isTodayNode ? 'text-[var(--accent-primary)]' : 'text-[var(--text-faint)]'
                              }`}
                            >
                              {isTodayNode ? 'TODAY' : iso.slice(5)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Glass HUD Habit Inspector */}
      <GlassHudDrawer
        open={Boolean(editingHabit)}
        onClose={() => setEditingHabitId(null)}
        badge="Synaptic Habit"
        title={editingHabit?.title ?? ''}
        subtitle={editingHabit ? `${editingHabit.category} · ${editingHabit.polarity}` : undefined}
        headerActions={
          editingHabit ? (
            <button
              type="button"
              onClick={() => {
                onDeleteHabit(editingHabit.id);
                setEditingHabitId(null);
              }}
              aria-label="Delete habit"
              className="grid h-8 w-8 place-items-center rounded-full bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ) : null
        }
      >
        {editingHabit && (
          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Habit Title
              </span>
              <input
                value={editingHabit.title}
                onChange={(event) =>
                  onUpdateHabit(editingHabit.id, { title: event.target.value })
                }
                className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3.5 py-2.5 text-[13.5px] text-[var(--text-primary)] outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Category
                </span>
                <select
                  value={editingHabit.category}
                  onChange={(event) =>
                    onUpdateHabit(editingHabit.id, { category: event.target.value })
                  }
                  className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c} className="bg-[#101014]">{c}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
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
                  className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 font-mono text-[12.5px] text-[var(--text-primary)] outline-none"
                />
              </label>
            </div>
          </div>
        )}
      </GlassHudDrawer>

      {/* New Neural Chain Drawer */}
      <GlassHudDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        badge="Synaptic Forge"
        title="Ignite Neural Habit Chain"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Habit Name
            </span>
            <input
              autoFocus
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              placeholder="Morning deep work, 10k steps, no late screens..."
              className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3.5 py-2.5 text-[13.5px] text-[var(--text-primary)] outline-none"
            />
          </label>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Category
              </span>
              <select
                value={newCategory}
                onChange={(event) => setNewCategory(event.target.value)}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-2.5 py-2 text-[12px] text-[var(--text-primary)] outline-none"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c} className="bg-[#101014]">{c}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Polarity
              </span>
              <select
                value={newPolarity}
                onChange={(event) => setNewPolarity(event.target.value as HabitPolarity)}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-2.5 py-2 text-[12px] text-[var(--text-primary)] outline-none"
              >
                <option value="good" className="bg-[#101014]">Build</option>
                <option value="bad" className="bg-[#101014]">Avoid</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Days / Mo
              </span>
              <input
                type="number"
                min={1}
                max={31}
                value={newTarget}
                onChange={(event) => setNewTarget(event.target.value)}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-2.5 py-2 font-mono text-[12px] text-[var(--text-primary)] outline-none"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={!newTitle.trim()}
            className="w-full rounded-full bg-[var(--accent-primary)] py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer"
          >
            Ignite Chain
          </button>
        </form>
      </GlassHudDrawer>
    </div>
  );
};
