import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Plus, X } from 'lucide-react';
import {
  DomainType,
  OptionalModuleId,
  TaskItem,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import { getWeekDaysIso, isModuleEnabled, makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { LivePulseDot } from './MotionPrimitives';
import {
  buildWeeklyPlannerItems,
  formatWeekRangeLabel,
  PlannerItem,
  PlannerOverrides,
  PlannerPeriod,
  readPlannerOverrides,
  shiftWeekAnchor,
  summarizeWeekLoad,
  writePlannerOverrides,
} from '../utils/weeklyPlanner';

interface CommandCenterSchedulePanelProps {
  data: WorkspaceData;
  enabledModules: OptionalModuleId[];
  storageScope?: string | null;
  timeFormat?: '12h' | '24h';
  weekStartsOn?: 'mon' | 'sun';
  selectedDate?: string;
  onSelectDate?: (iso: string) => void;
  onNavigate?: (view: WorkspaceView) => void;
  onToggleTask: (taskId: string) => void;
  onRescheduleTask: (taskId: string, nextDueDate: string) => void;
  onAddTask: (task: TaskItem) => void;
}

const AREA_BY_DOMAIN: Record<DomainType, string> = {
  life: 'personal_dev',
  student: 'studies',
  agency: 'business_agency',
};

const PERIOD_SORT_ORDER: Record<PlannerPeriod, number> = {
  'all-day': 0,
  morning: 1,
  afternoon: 2,
  evening: 3,
};

function itemCategoryLabel(item: PlannerItem): string {
  switch (item.scheduleCategory) {
    case 'event':
      return item.kind === 'exam' ? 'EXAM' : item.kind === 'project' ? 'MILESTONE' : 'EVENT';
    case 'appointment':
      return item.kind === 'gym' ? 'SESSION' : 'APPT';
    case 'focus':
      return 'FOCUS';
    default:
      return 'TASK';
  }
}

function itemStripeTone(item: PlannerItem): string {
  if (item.scheduleCategory === 'focus') return 'var(--accent-primary)';
  if (item.scheduleCategory === 'event') return 'var(--text-primary)';
  if (item.scheduleCategory === 'appointment') return 'var(--text-secondary)';
  return 'var(--text-muted)';
}

function formatItemTime(item: PlannerItem, timeFormat: '12h' | '24h'): string {
  if (item.period === 'all-day') return 'ANYTIME';
  if (typeof item.startMinutes !== 'number') {
    const periodLabel =
      item.period === 'morning' ? 'AM' : item.period === 'afternoon' ? 'PM' : 'EVE';
    return item.durationMin > 0 ? `${periodLabel} · ${item.durationMin}m` : periodLabel;
  }
  const formatClock = (minutes: number) => {
    const hour = Math.floor(minutes / 60);
    const minute = minutes % 60;
    if (timeFormat === '24h') {
      return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    }
    const suffix = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${String(minute).padStart(2, '0')} ${suffix}`;
  };
  return item.durationMin > 0
    ? `${formatClock(item.startMinutes)} · ${item.durationMin}m`
    : formatClock(item.startMinutes);
}

export const CommandCenterSchedulePanel: React.FC<CommandCenterSchedulePanelProps> = ({
  data,
  enabledModules,
  storageScope = null,
  timeFormat = '12h',
  weekStartsOn = 'mon',
  selectedDate,
  onSelectDate,
  onNavigate,
  onToggleTask,
  onRescheduleTask,
  onAddTask,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const [weekAnchor, setWeekAnchor] = useState(todayIso);
  const [composerDate, setComposerDate] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDomain, setDraftDomain] = useState<DomainType>('life');
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverDateIso, setDragOverDateIso] = useState<string | null>(null);
  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const [overridesState, setOverridesState] = useState(() => ({
    scope: storageScope,
    value: readPlannerOverrides(storageScope),
  }));

  const overrides = useMemo(
    () =>
      overridesState.scope === storageScope
        ? overridesState.value
        : readPlannerOverrides(storageScope),
    [overridesState, storageScope],
  );

  const commitOverrides = (updater: (previous: PlannerOverrides) => PlannerOverrides) => {
    const base =
      overridesState.scope === storageScope
        ? overridesState.value
        : readPlannerOverrides(storageScope);
    const next = updater(base);
    writePlannerOverrides(storageScope, next);
    setOverridesState({ scope: storageScope, value: next });
  };

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');

  const weekDays = useMemo(
    () => getWeekDaysIso(weekAnchor, weekStartsOn),
    [weekAnchor, weekStartsOn],
  );
  const items = useMemo(
    () => buildWeeklyPlannerItems({ data, weekDays, enabledModules, overrides }),
    [data, weekDays, enabledModules, overrides],
  );
  const summaries = useMemo(() => summarizeWeekLoad(weekDays, items), [weekDays, items]);
  const rangeLabel = useMemo(() => formatWeekRangeLabel(weekDays), [weekDays]);

  const activeGoals = useMemo(
    () =>
      data.projects
        .filter((project) => {
          if (project.status === 'completed') return false;
          if (project.domain === 'student' && !academicsEnabled) return false;
          if (project.domain === 'agency' && !agencyEnabled) return false;
          return true;
        })
        .slice()
        .sort((a, b) => (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99'))
        .slice(0, 3),
    [data.projects, academicsEnabled, agencyEnabled],
  );

  const totalDone = items.filter((item) => item.completed).length;
  const totalOpen = items.length - totalDone;
  const committedHours =
    Math.round((items.reduce((sum, item) => sum + Math.max(0, item.durationMin), 0) / 60) * 10) / 10;

  const itemById = useMemo(() => new Map(items.map((item) => [item.id, item] as const)), [items]);

  const effectiveDraftDomain: DomainType =
    draftDomain === 'student' && !academicsEnabled
      ? 'life'
      : draftDomain === 'agency' && !agencyEnabled
        ? 'life'
        : draftDomain;

  const addTaskForDay = (date: string) => {
    const title = draftTitle.trim();
    if (!title) return;
    onAddTask({
      id: makeSafeId('task'),
      title,
      domain: effectiveDraftDomain,
      status: 'todo',
      priority: 'normal',
      dueDate: date,
      areaId: AREA_BY_DOMAIN[effectiveDraftDomain],
      isExam: false,
    });
    setDraftTitle('');
    setComposerDate(null);
  };

  const rescheduleItem = (item: PlannerItem, date: string) => {
    if (!item.canReschedule) return;
    if ((item.kind === 'task' || item.kind === 'exam') && item.sourceId && item.date !== date) {
      onRescheduleTask(item.sourceId, date);
    }

    if (item.kind === 'focus' && item.sourceId) {
      commitOverrides((previous) => ({
        ...previous,
        focusBlocks: previous.focusBlocks.map((block) =>
          block.id === item.sourceId ? { ...block, date } : block,
        ),
      }));
      return;
    }

    commitOverrides((previous) => ({
      ...previous,
      slots: {
        ...previous.slots,
        [item.id]: {
          ...previous.slots[item.id],
          period: item.period,
          startMinutes: item.startMinutes,
          durationMin: item.durationMin,
        },
      },
    }));
  };

  const handleDrop = (event: React.DragEvent<HTMLElement>, date: string) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain') || draggedItemId;
    const item = id ? itemById.get(id) : undefined;
    if (item) {
      rescheduleItem(item, date);
    }
    setDraggedItemId(null);
    setDragOverDateIso(null);
  };

  const handleToggle = (item: PlannerItem) => {
    if ((item.kind === 'task' || item.kind === 'exam') && item.sourceId) {
      onToggleTask(item.sourceId);
      return;
    }
    if (item.kind === 'focus' && item.sourceId) {
      commitOverrides((previous) => ({
        ...previous,
        focusBlocks: previous.focusBlocks.map((block) =>
          block.id === item.sourceId ? { ...block, done: !block.done } : block,
        ),
      }));
    }
  };

  const nowPercent = Math.max(8, Math.min(88, ((nowMinutes - 6 * 60) / (17 * 60)) * 80 + 8));

  return (
    <section
      className="w-full min-w-0 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
      aria-label="7-Day Schedule Matrix"
    >
      {/* Top Architectural Control Bar */}
      <header className="flex flex-col gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
            <button
              type="button"
              aria-label="Previous week"
              onClick={() => setWeekAnchor((date) => shiftWeekAnchor(date, -1))}
              className="grid h-7 w-7 place-items-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <ArrowLeft size={13} />
            </button>
            <button
              type="button"
              onClick={() => setWeekAnchor(todayIso)}
              className="h-7 border-x border-[var(--border-subtle)] px-2.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Next week"
              onClick={() => setWeekAnchor((date) => shiftWeekAnchor(date, 1))}
              className="grid h-7 w-7 place-items-center text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[13.5px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Weekly Matrix
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {rangeLabel}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-faint)]">
              Drag scheduled items between lanes to reschedule
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {activeGoals.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {activeGoals.map((goal) => (
                <button
                  key={goal.id}
                  type="button"
                  onClick={() => onNavigate?.('projects')}
                  className="inline-flex max-w-[165px] items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span className="truncate">{goal.title}</span>
                  <ArrowUpRight className="h-3 w-3 shrink-0 opacity-60" />
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-4 font-mono text-[11px] tabular-nums">
            <span className="text-[var(--text-muted)]">
              OPEN <strong className="ml-1 text-[var(--text-primary)]">{totalOpen}</strong>
            </span>
            <span className="text-[var(--text-muted)]">
              DONE <strong className="ml-1 text-[var(--text-primary)]">{totalDone}</strong>
            </span>
            <span className="text-[var(--text-muted)]">
              LOAD <strong className="ml-1 text-[var(--text-secondary)]">{committedHours}h</strong>
            </span>
          </div>
        </div>
      </header>

      {/* 7-Column Architectural Matrix */}
      <div className="overflow-x-auto overscroll-x-contain">
        <div className="grid min-w-[980px] grid-cols-7 divide-x divide-[var(--border-subtle)]">
          {weekDays.map((day) => {
            const dayItems = items
              .filter((item) => item.date === day.iso)
              .slice()
              .sort((a, b) => {
                if (a.period !== b.period) {
                  return PERIOD_SORT_ORDER[a.period] - PERIOD_SORT_ORDER[b.period];
                }
                if (a.startMinutes !== undefined && b.startMinutes !== undefined) {
                  return a.startMinutes - b.startMinutes;
                }
                if (a.startMinutes !== undefined) return -1;
                if (b.startMinutes !== undefined) return 1;
                if (a.completed !== b.completed) return a.completed ? 1 : -1;
                return a.title.localeCompare(b.title);
              });

            const summary = summaries.find((entry) => entry.iso === day.iso);
            const isToday = day.iso === todayIso;
            const isSelected = selectedDate === day.iso;
            const isDragTarget = dragOverDateIso === day.iso && Boolean(draggedItemId);
            const dayOpen = dayItems.filter((item) => !item.completed).length;
            const dayDone = dayItems.length - dayOpen;
            const hoursForDay = summary?.committedMinutes
              ? Math.round((summary.committedMinutes / 60) * 10) / 10
              : 0;

            return (
              <article
                key={day.iso}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (draggedItemId && dragOverDateIso !== day.iso) {
                    setDragOverDateIso(day.iso);
                  }
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                    setDragOverDateIso((prev) => (prev === day.iso ? null : prev));
                  }
                }}
                onDrop={(event) => handleDrop(event, day.iso)}
                className={`group/day relative flex min-h-[320px] min-w-0 flex-col transition-colors ${
                  isDragTarget
                    ? 'bg-[var(--bg-active)]'
                    : isToday
                      ? 'bg-[var(--bg-elevated)]/55'
                      : isSelected
                        ? 'bg-[var(--bg-hover)]'
                        : 'bg-transparent'
                }`}
              >
                {/* Sharp 2px Top Bar for Today */}
                {isToday && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[2px] bg-[var(--accent-primary)]"
                  />
                )}

                {/* Live Current-Time Hairline */}
                {isToday && (
                  <div
                    aria-hidden="true"
                    style={{ top: `${Math.round(nowPercent)}%` }}
                    className="pointer-events-none absolute inset-x-0 z-0 flex items-center opacity-85 transition-[top] duration-500 ease-out"
                  >
                    <span className="-ml-[4px] flex items-center justify-center">
                      <LivePulseDot size="xs" />
                    </span>
                    <span
                      className="h-px flex-1"
                      style={{
                        background:
                          'linear-gradient(90deg, var(--accent-primary) 0%, color-mix(in srgb, var(--accent-primary) 35%, transparent) 100%)',
                      }}
                    />
                  </div>
                )}

                {/* Day Column Header */}
                <button
                  type="button"
                  onClick={() => onSelectDate?.(day.iso)}
                  className="relative z-10 flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] px-3 py-2.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <div>
                    <span
                      className={`block font-mono text-[10px] font-medium uppercase tracking-[0.1em] ${
                        isToday ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {day.label}
                    </span>
                    <span className="mt-0.5 block font-mono text-[18px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
                      {day.dayNum}
                    </span>
                  </div>
                  <div className="text-right font-mono text-[10px] tabular-nums">
                    <span className="block text-[var(--text-muted)]">
                      {dayOpen}·{dayDone}
                    </span>
                    {hoursForDay > 0 && (
                      <span className="mt-0.5 block text-[var(--text-faint)]">{hoursForDay}h</span>
                    )}
                  </div>
                </button>

                {/* Structured Lane Items */}
                <div className="oryn-stagger-rows relative z-10 flex-1 space-y-1.5 p-2">
                  {dayItems.length > 0 ? (
                    dayItems.map((item, idx) => {
                      const stripe = itemStripeTone(item);
                      const timeText = formatItemTime(item, timeFormat);
                      const catLabel = itemCategoryLabel(item);
                      return (
                        <div
                          key={item.id}
                          draggable={item.canReschedule}
                          onDragStart={
                            item.canReschedule
                              ? (event) => {
                                  setDraggedItemId(item.id);
                                  event.dataTransfer?.setData('text/plain', item.id);
                                }
                              : undefined
                          }
                          onDragEnd={() => {
                            setDraggedItemId(null);
                            setDragOverDateIso(null);
                          }}
                          style={{ borderLeft: `2px solid ${stripe}`, '--index': idx } as React.CSSProperties}
                          className={`oryn-magnetic-lift group/item relative rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 hover:border-[var(--border-default)] hover:bg-[var(--bg-hover)] ${
                            item.canReschedule ? 'cursor-grab active:cursor-grabbing' : ''
                          } ${item.completed ? 'opacity-50' : ''} ${
                            draggedItemId === item.id ? 'opacity-30' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-mono text-[9px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                              {catLabel}
                            </span>
                            {item.canToggle && (
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={item.completed}
                                aria-label={
                                  item.completed
                                    ? `Mark ${item.title} incomplete`
                                    : `Mark ${item.title} complete`
                                }
                                onClick={() => handleToggle(item)}
                                className={`oryn-check-pop grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[3px] border cursor-pointer ${
                                  item.completed
                                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                                    : 'border-[var(--border-default)] text-transparent hover:border-[var(--border-strong)]'
                                }`}
                              >
                                <Check size={9} strokeWidth={2.5} />
                              </button>
                            )}
                          </div>
                          <p
                            data-struck={item.completed ? 'true' : 'false'}
                            className={`oryn-strike-line mt-1 break-words text-[12px] font-medium leading-snug text-[var(--text-primary)] ${
                              item.completed ? 'text-[var(--text-muted)]' : ''
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.04em] tabular-nums text-[var(--text-faint)]">
                            {timeText}
                          </p>
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-10 text-center font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)]">
                      Clear
                    </div>
                  )}
                </div>

                {/* Inline Day Composer */}
                <div className="relative z-10 border-t border-[var(--border-subtle)] p-2">
                  {composerDate === day.iso ? (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        addTaskForDay(day.iso);
                      }}
                      className="space-y-2 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-floating)] p-2"
                    >
                      <input
                        autoFocus
                        value={draftTitle}
                        onChange={(event) => setDraftTitle(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') {
                            event.preventDefault();
                            setComposerDate(null);
                            setDraftTitle('');
                          }
                        }}
                        placeholder="Add item..."
                        aria-label={`New task for ${day.label}`}
                        className="w-full bg-transparent py-0.5 text-[12px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-faint)]"
                      />
                      <div className="flex items-center justify-between gap-1">
                        <select
                          aria-label={`Domain for ${day.label} task`}
                          value={effectiveDraftDomain}
                          onChange={(event) => setDraftDomain(event.target.value as DomainType)}
                          className="bg-transparent font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)] outline-none cursor-pointer"
                        >
                          <option value="life" className="bg-[var(--bg-floating)]">
                            Personal
                          </option>
                          {academicsEnabled && (
                            <option value="student" className="bg-[var(--bg-floating)]">
                              Study
                            </option>
                          )}
                          {agencyEnabled && (
                            <option value="agency" className="bg-[var(--bg-floating)]">
                              Agency
                            </option>
                          )}
                        </select>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setComposerDate(null);
                              setDraftTitle('');
                            }}
                            aria-label="Cancel new task"
                            className="grid h-6 w-6 place-items-center rounded-[4px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X size={11} />
                          </button>
                          <button
                            type="submit"
                            disabled={!draftTitle.trim()}
                            aria-label="Save task"
                            className="inline-flex h-6 items-center gap-1 rounded-[4px] bg-[var(--accent-primary)] px-2 font-mono text-[10px] font-semibold uppercase text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                          >
                            <Check size={10} /> Add
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setComposerDate(day.iso);
                        setDraftTitle('');
                      }}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-[4px] py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)] opacity-75 group-hover/day:opacity-100 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus size={11} /> Add
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
