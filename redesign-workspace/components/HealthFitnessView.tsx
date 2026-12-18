import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Plus,
  Save,
  Settings2,
  X,
} from 'lucide-react';
import { HabitItem, ProjectOrGoal, TaskItem, VaultEntry } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { HeroMetricsRow, SlideOverDrawer, ViewHeader } from './DesignSystem';

const AREA_ID = 'health_fitness';
const PLAN_TOPIC = 'Gym Programme';
const SESSION_TOPIC = 'Gym Session';
type GymDay = { day: number; title: string; focus: string; exercises: string[]; rest: boolean };
type GymPlan = { days: GymDay[]; updatedAt: string };
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SHORT_DAY_NAMES = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const DEFAULT_PLAN: GymPlan = {
  updatedAt: '',
  days: DAY_NAMES.map((_, i) => ({
    day: i,
    title: i === 6 ? 'Rest & recover' : 'Workout',
    focus: i === 6 ? 'Recovery' : 'Strength',
    exercises: [],
    rest: i === 6,
  })),
};

const parseDate = (iso: string) => new Date(iso + 'T12:00:00');
const labelDate = (
  iso: string,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
) => parseDate(iso).toLocaleDateString(undefined, options);
const monthKey = (iso: string) => iso.slice(0, 7);
const monthLabel = (iso: string) =>
  parseDate(iso.slice(0, 7) + '-01').toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
const parsePlan = (entry?: VaultEntry): GymPlan => {
  if (!entry) return DEFAULT_PLAN;
  try {
    const parsed = JSON.parse(entry.body) as GymPlan;
    if (Array.isArray(parsed.days) && parsed.days.length === 7) {
      return {
        ...parsed,
        days: parsed.days.map((d, i) => ({ ...DEFAULT_PLAN.days[i], ...d, day: i })),
      };
    }
  } catch {
    /* ignore legacy non-JSON notes */
  }
  return DEFAULT_PLAN;
};
const isSession = (entry: VaultEntry) =>
  entry.kind === 'health' &&
  entry.areaId === AREA_ID &&
  entry.topic === SESSION_TOPIC &&
  entry.status !== 'archived';

interface Props {
  tasks: TaskItem[];
  habits: HabitItem[];
  projects: ProjectOrGoal[];
  entries: VaultEntry[];
  onAddTask: (task: TaskItem) => void;
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => void;
  onToggleHabitDate: (id: string, date: string) => void;
  onAddHealthEntry: (entry: VaultEntry) => void;
  onUpdateHealthEntry: (id: string, patch: Partial<VaultEntry>) => void;
  onNavigate: (view: 'habits' | 'projects' | 'vault') => void;
}

export const HealthFitnessView: React.FC<Props> = ({
  projects,
  entries,
  onAddHealthEntry,
  onUpdateHealthEntry,
  onNavigate,
}) => {
  const today = useMemo(() => toLocalIsoDate(), []);
  const todayDayIndex = (parseDate(today).getDay() + 6) % 7;

  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(todayDayIndex);
  const [editingPlan, setEditingPlan] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);
  const [draftPlan, setDraftPlan] = useState<GymPlan>(DEFAULT_PLAN);
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');
  const [sessionSavedFlash, setSessionSavedFlash] = useState(false);
  const [quickExercise, setQuickExercise] = useState('');

  const planEntry = entries.find(
    (e) =>
      e.kind === 'health' &&
      e.areaId === AREA_ID &&
      e.topic === PLAN_TOPIC &&
      e.status !== 'archived',
  );
  const plan = useMemo(() => parsePlan(planEntry), [planEntry]);
  const sessions = useMemo(
    () => entries.filter(isSession).sort((a, b) => b.createdDate.localeCompare(a.createdDate)),
    [entries],
  );
  const activeGoals = projects.filter((p) => p.areaId === AREA_ID && p.status !== 'completed');

  const monthDate = new Date(
    parseDate(today).getFullYear(),
    parseDate(today).getMonth() + monthOffset,
    1,
    12,
  );
  const currentMonth =
    monthDate.getFullYear() + '-' + String(monthDate.getMonth() + 1).padStart(2, '0');
  const monthSessions = sessions.filter((s) => monthKey(s.createdDate) === currentMonth);
  const activeDays = new Set(monthSessions.map((s) => s.createdDate)).size;
  const monthPlanned =
    (plan.days.filter((d) => !d.rest).length *
      new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate()) /
    7;
  const completion =
    monthPlanned > 0 ? Math.min(100, Math.round((activeDays / monthPlanned) * 100)) : 0;

  const recentMonths = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(monthDate.getFullYear(), monthDate.getMonth() - 5 + i, 1, 12);
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    const records = sessions.filter((s) => monthKey(s.createdDate) === key);
    return {
      key,
      label: d.toLocaleDateString(undefined, { month: 'short' }),
      count: records.length,
    };
  });
  const maxMonthly = Math.max(1, ...recentMonths.map((m) => m.count));

  const selectedDay = plan.days[selectedDayIndex] ?? plan.days[0];
  const trainingDaysCount = plan.days.filter((d) => !d.rest).length;
  const restDaysCount = 7 - trainingDaysCount;
  const loggedToday = sessions.some((s) => s.createdDate === today);

  const persistPlan = (nextPlan: GymPlan) => {
    const payload: VaultEntry = {
      id: planEntry?.id || makeSafeId('gym-plan'),
      kind: 'health',
      title: 'Weekly gym split',
      body: JSON.stringify(nextPlan),
      topic: PLAN_TOPIC,
      areaId: AREA_ID,
      favorite: true,
      status: 'active',
      createdDate: planEntry?.createdDate || today,
    };
    if (planEntry) onUpdateHealthEntry(planEntry.id, payload);
    else onAddHealthEntry(payload);
  };

  const handleQuickAddExercise = (e: React.FormEvent) => {
    e.preventDefault();
    const label = quickExercise.trim();
    if (!label) return;
    const next: GymPlan = {
      updatedAt: today,
      days: plan.days.map((d, i) =>
        i === selectedDayIndex
          ? {
              ...d,
              rest: false,
              title:
                d.rest && (d.title === 'Rest & recover' || d.title === 'Rest day')
                  ? 'Workout'
                  : d.title,
              focus: d.rest && d.focus === 'Recovery' ? 'Strength' : d.focus,
              exercises: [...d.exercises, label],
            }
          : d,
      ),
    };
    persistPlan(next);
    setQuickExercise('');
  };

  const handleQuickRemoveExercise = (exerciseIndex: number) => {
    const next: GymPlan = {
      updatedAt: today,
      days: plan.days.map((d, i) =>
        i === selectedDayIndex
          ? { ...d, exercises: d.exercises.filter((_, idx) => idx !== exerciseIndex) }
          : d,
      ),
    };
    persistPlan(next);
  };

  const handleLogSession = (e?: React.FormEvent) => {
    e?.preventDefault();
    const resolvedTitle =
      sessionTitle.trim() ||
      (selectedDay.rest ? 'Active recovery session' : `${selectedDay.title} session`);
    onAddHealthEntry({
      id: makeSafeId('gym-session'),
      kind: 'health',
      title: resolvedTitle,
      body: sessionNotes.trim(),
      topic: SESSION_TOPIC,
      areaId: AREA_ID,
      favorite: false,
      status: 'active',
      createdDate: today,
    });
    setSessionTitle('');
    setSessionNotes('');
    setSessionSavedFlash(true);
    window.setTimeout(() => setSessionSavedFlash(false), 1800);
  };

  const startEditing = () => {
    setDraftPlan({
      days: plan.days.map((d) => ({ ...d, exercises: [...d.exercises] })),
      updatedAt: plan.updatedAt,
    });
    setEditingPlan(true);
  };

  const updateDay = (index: number, patch: Partial<GymDay>) =>
    setDraftPlan((prev) => ({
      ...prev,
      days: prev.days.map((d, i) =>
        i === index ? { ...d, ...patch, rest: patch.rest ?? d.rest } : d,
      ),
    }));

  const savePlan = () => {
    persistPlan({ ...draftPlan, updatedAt: today });
    setEditingPlan(false);
  };

  return (
    <div className="oryn-module oryn-module--gym space-y-6">
      <ViewHeader
        entity="health"
        icon={<Dumbbell className="h-5 w-5" strokeWidth={1.6} />}
        title="Gym & Training"
        subtitle="7-day architectural training split, exercise prescriptions, and session history."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('habits')}
              className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Habits <ArrowRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={startEditing}
              className="inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5" /> Edit Split
            </button>
            <button
              type="button"
              onClick={() => handleLogSession()}
              className="inline-flex h-7 items-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-3 text-[12px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
            >
              {sessionSavedFlash ? (
                <>
                  <Check className="h-3.5 w-3.5" /> Logged Today
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" /> {loggedToday ? '+ Session' : 'Log Today'}
                </>
              )}
            </button>
          </div>
        }
      />

      <HeroMetricsRow
        items={[
          { label: 'Total Sessions', value: sessions.length },
          { label: 'Month Sessions', value: monthSessions.length, subtext: monthLabel(currentMonth + '-01') },
          { label: 'Month Adherence', value: `${completion}%`, subtext: `${activeDays} active days` },
          { label: 'Weekly Split', value: `${trainingDaysCount}T · ${restDaysCount}R` },
        ]}
      />

      {/* 7-Day Architectural Split Matrix */}
      <section
        aria-label="7-day training split matrix"
        className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
          {plan.days.map((day, i) => {
            const isToday = i === todayDayIndex;
            const isSelected = i === selectedDayIndex;
            return (
              <button
                key={day.day}
                type="button"
                onClick={() => setSelectedDayIndex(i)}
                className={`oryn-magnetic-lift relative flex flex-col justify-between gap-2 px-3.5 py-3.5 text-left cursor-pointer min-h-[116px] ${
                  isSelected
                    ? 'bg-[var(--bg-elevated)]'
                    : 'hover:bg-[var(--bg-hover)]'
                }`}
              >
                {isToday && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[2px] bg-[var(--accent-primary)]"
                  />
                )}
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    {SHORT_DAY_NAMES[i]}
                  </span>
                  {isToday && (
                    <span className="font-mono text-[9.5px] uppercase text-[var(--accent-primary)]">
                      Today
                    </span>
                  )}
                </div>

                <div>
                  <p className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                    {day.rest ? 'Rest & Recover' : day.title}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] uppercase text-[var(--text-faint)] truncate">
                    {day.focus}
                  </p>
                </div>

                <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-secondary)]">
                  {day.rest ? 'Recovery day' : `${day.exercises.length} exercises`}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Split Detail: Prescribed Movements & Session Logger + Volume Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Selected Day Movements & Quick Log */}
        <section className="lg:col-span-7 space-y-4">
          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  {DAY_NAMES[selectedDayIndex]} · {selectedDay.focus}
                </p>
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {selectedDay.rest ? 'Rest & Recovery' : selectedDay.title}
                </h2>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {selectedDay.exercises.length} movements
              </span>
            </div>

            {selectedDay.exercises.length === 0 ? (
              <p className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-3.5 py-3 text-[12.5px] text-[var(--text-muted)]">
                {selectedDay.rest
                  ? 'Scheduled recovery day. Keep mobility, hydration, and light steps steady.'
                  : 'No exercises prescribed for this day yet. Add one below.'}
              </p>
            ) : (
              <ul key={selectedDay.day} className="oryn-stagger-rows divide-y divide-[var(--border-subtle)] rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
                {selectedDay.exercises.map((ex, idx) => (
                  <li key={idx} style={{ '--index': idx } as React.CSSProperties} className="flex items-center justify-between gap-2 px-3 py-2 text-[12.5px]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-faint)]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate font-medium text-[var(--text-primary)]">{ex}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleQuickRemoveExercise(idx)}
                      aria-label={`Remove ${ex}`}
                      className="text-[var(--text-faint)] hover:text-[var(--semantic-danger)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handleQuickAddExercise} className="flex gap-2">
              <input
                type="text"
                value={quickExercise}
                onChange={(e) => setQuickExercise(e.target.value)}
                placeholder={`Add exercise to ${SHORT_DAY_NAMES[selectedDayIndex]}...`}
                className="ui-input flex-1 px-3 py-1.5 text-[12.5px]"
              />
              <button
                type="submit"
                disabled={!quickExercise.trim()}
                className="h-8 rounded-[4px] border border-[var(--border-default)] px-3 font-mono text-[10.5px] uppercase text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Add
              </button>
            </form>
          </div>

          <form
            onSubmit={handleLogSession}
            className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3"
          >
            <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
              Log Training Session ({labelDate(today)})
            </h3>
            <input
              type="text"
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
              placeholder={selectedDay.rest ? 'Active recovery / mobility' : `${selectedDay.title} session`}
              className="ui-input w-full px-3 py-2 text-[13px]"
            />
            <textarea
              rows={2}
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
              placeholder="Top sets, PRs, RPE, or energy notes..."
              className="ui-input w-full px-3 py-2 text-[12.5px]"
            />
            <button
              type="submit"
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-3.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-on-accent)] cursor-pointer"
            >
              {sessionSavedFlash ? (
                <>
                  <Check className="h-3.5 w-3.5" /> Logged Today
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" /> Log Session
                </>
              )}
            </button>
          </form>
        </section>

        {/* Right: 6-Month Volume & Session History */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                6-Month Volume
              </h2>
              <div className="flex items-center gap-1 font-mono text-[10.5px]">
                <button
                  type="button"
                  onClick={() => setMonthOffset((v) => v - 1)}
                  className="grid h-6 w-6 place-items-center rounded-[3px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <span className="px-2 text-[var(--text-secondary)]">
                  {monthLabel(currentMonth + '-01')}
                </span>
                <button
                  type="button"
                  disabled={monthOffset >= 0}
                  onClick={() => setMonthOffset((v) => v + 1)}
                  className="grid h-6 w-6 place-items-center rounded-[3px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div className="grid h-28 grid-cols-6 items-end gap-2 pt-2">
              {recentMonths.map((m, idx) => (
                <div key={`${currentMonth}-${m.key}`} className="flex h-full flex-col items-center justify-end gap-1">
                  <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-secondary)]">
                    {m.count}
                  </span>
                  <div className="flex h-16 w-full items-end overflow-hidden rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
                    <div
                      className="oryn-bar-rise w-full bg-[var(--accent-primary)] transition-[height] duration-[400ms] ease-out"
                      style={{
                        height: `${m.count ? Math.max(10, (m.count / maxMonthly) * 100) : 4}%`,
                        opacity: m.count ? 0.85 : 0.2,
                        animationDelay: `${idx * 45}ms`,
                      }}
                    />
                  </div>
                  <span className="font-mono text-[9.5px] uppercase text-[var(--text-muted)]">
                    {m.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                Recent Sessions
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('vault')}
                className="font-mono text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Vault →
              </button>
            </div>
            {sessions.length === 0 ? (
              <p className="p-5 text-[12.5px] text-[var(--text-muted)]">
                No gym sessions logged yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {sessions.slice(0, 7).map((s) => (
                  <div key={s.id} className="flex items-start justify-between gap-2 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">
                        {s.title}
                      </p>
                      {s.body && (
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-muted)]">
                          {s.body}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[var(--text-faint)]">
                      {labelDate(s.createdDate)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {activeGoals.length > 0 && (
            <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Health Goals
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="font-mono text-[10px] text-[var(--accent-primary)] hover:underline cursor-pointer"
                >
                  Open Goals →
                </button>
              </div>
              {activeGoals.slice(0, 3).map((g) => (
                <div key={g.id} className="flex items-center justify-between text-[12px]">
                  <span className="truncate text-[var(--text-primary)]">{g.title}</span>
                  <span className="font-mono text-[10.5px] text-[var(--text-muted)]">{g.dueDate}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Edit 7-Day Split Drawer */}
      <SlideOverDrawer
        open={editingPlan}
        onClose={() => setEditingPlan(false)}
        title="Configure 7-Day Split"
        footer={
          <button
            type="button"
            onClick={savePlan}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" /> Save Split
          </button>
        }
      >
        <div className="space-y-3">
          {draftPlan.days.map((day, i) => (
            <div
              key={i}
              className="space-y-2 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                  {DAY_NAMES[i]}
                </span>
                <label className="inline-flex cursor-pointer items-center gap-2 text-[11.5px] text-[var(--text-muted)]">
                  <input
                    type="checkbox"
                    checked={day.rest}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      updateDay(i, {
                        rest: checked,
                        title: checked
                          ? 'Rest & recover'
                          : day.title === 'Rest & recover' || day.title === 'Rest day'
                            ? 'Workout'
                            : day.title,
                        focus: checked
                          ? 'Recovery'
                          : day.focus === 'Recovery'
                            ? 'Strength'
                            : day.focus,
                      });
                    }}
                    className="accent-[var(--accent-primary)]"
                  />
                  <span>Rest day</span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  disabled={day.rest}
                  value={day.title}
                  onChange={(e) => updateDay(i, { title: e.target.value })}
                  placeholder="Session name"
                  className="ui-input px-2.5 py-1.5 text-[12px] disabled:opacity-40"
                />
                <input
                  value={day.focus}
                  onChange={(e) => updateDay(i, { focus: e.target.value })}
                  placeholder="Focus"
                  className="ui-input px-2.5 py-1.5 text-[12px]"
                />
              </div>
              <textarea
                disabled={day.rest}
                rows={2}
                value={day.exercises.join('\n')}
                onChange={(e) =>
                  updateDay(i, {
                    exercises: e.target.value
                      .split('\n')
                      .map((x) => x.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="Exercises (one per line)"
                className="ui-input w-full px-2.5 py-1.5 text-[12px] disabled:opacity-40"
              />
            </div>
          ))}
        </div>
      </SlideOverDrawer>
    </div>
  );
};
