import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { SlidersHorizontal, Sparkles } from 'lucide-react';
import { HabitItem, OsCalendarEvent, ProjectOrGoal, TaskItem, UserLifeProfile } from '../../types/os';
import {
  calculateAreaBalance,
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
import { AnimatedCheck, AnimatedCounter, SlidingPillTabs } from '../MotionPrimitives';
import { LifeBalanceRadar } from './LifeBalanceRadar';
import { MiniRing, RoomCard, RoomMetaLine, SectionHeading } from './OsPrimitives';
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
  userLifeProfile?: UserLifeProfile;
  onOpenArchitect?: () => void;
}

const QUIET_TRANSITION = { duration: 0.18, ease: [0.16, 1, 0.3, 1] as const };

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
  userLifeProfile,
  onOpenArchitect,
}: ReviewViewProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [balanceView, setBalanceView] = useState<'radar' | 'bars'>('radar');
  const [dismissedWeek, setDismissedWeek] = useState<string | null>(null);
  const todayIso = toLocalIsoDate();
  const safeDoneIds = Array.isArray(doneIds) ? doneIds : [];
  const completedCount = WEEKLY_RESET_STEPS.filter((s) => safeDoneIds.includes(s.id)).length;
  const pct = Math.round((completedCount / WEEKLY_RESET_STEPS.length) * 100);
  const allComplete = completedCount === WEEKLY_RESET_STEPS.length;
  const balance = useMemo(() => calculateAreaBalance(projects, tasks, events), [projects, tasks, events]);
  const snapshot = useMemo(
    () => calculateWeeklySnapshot(tasks, habits, projects, events, todayIso),
    [tasks, habits, projects, events, todayIso]
  );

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

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Weekly Calibration"
        title="Weekly Review"
        description={starterAction.description}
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
                  className="min-h-[44px] px-4 rounded-full"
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
                    className="min-h-[44px] px-4 rounded-full"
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

      {/* Auto-Generated Weekly Snapshot */}
      <RoomCard>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 lg:divide-x divide-rule">
          <div className="pt-1 sm:pt-0 lg:pr-4">
            <p className="text-xs text-ink-muted">Tasks completed</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">
              <AnimatedCounter value={snapshot.completedTasks} />
              <span className="ml-2 text-xs font-sans font-normal text-ink-muted">{snapshot.openTasks} open</span>
            </p>
          </div>
          <div className="pt-1 sm:pt-0 lg:px-4">
            <p className="text-xs text-ink-muted">7-day habits</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">
              <AnimatedCounter value={snapshot.habitCompletionPercent} suffix="%" />
            </p>
          </div>
          <div className="pt-3 lg:pt-0 lg:px-4">
            <p className="text-xs text-ink-muted">Active projects</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">
              <AnimatedCounter value={snapshot.activeProjects} />
              {snapshot.overdueTasks > 0 && (
                <span className="ml-2 text-xs font-sans font-normal text-ink-muted">
                  {snapshot.overdueTasks} carried forward
                </span>
              )}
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div data-tour="review-checklist" className="lg:col-span-6">
          <RoomCard className="h-full">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-display text-xl font-semibold text-ink">Reset Checklist</h2>
                <RoomMetaLine
                  items={[`${completedCount} of ${WEEKLY_RESET_STEPS.length} complete`]}
                  className="mt-0.5"
                />
              </div>
              <MiniRing percent={pct} size={58} stroke={5} />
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

        <div className="lg:col-span-6 space-y-5">
          <RoomCard>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-xl font-semibold text-ink">Weekly Reflection</h2>
              <span className="text-xs text-ink-muted">Autosaved</span>
            </div>
            <Textarea
              value={reflection}
              onChange={(e) => onChangeReflection(e.target.value)}
              placeholder={starterAction.presetTitle}
              rows={7}
              className="rounded-2xl bg-canvas text-xs leading-relaxed"
              aria-label="Weekly reflection notes"
            />
          </RoomCard>

          <RoomCard>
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
                <div className="py-10 text-center">
                  <p className="text-xs text-ink-muted max-w-[34ch] mx-auto leading-relaxed">
                    Add tasks, projects, or events across your areas to map where your time and energy go.
                  </p>
                </div>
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
        </div>
      </div>
    </div>
  );
}
