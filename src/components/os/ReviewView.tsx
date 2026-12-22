import { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HabitItem, OsCalendarEvent, ProjectOrGoal, TaskItem } from '../../types/os';
import {
  calculateAreaBalance,
  calculateWeeklySnapshot,
  toLocalIsoDate,
  WEEKLY_RESET_STEPS,
} from '../../core/osEngine';
import { AnimatedCheck, AnimatedCounter, MOTION_EASE, SpotlightCard } from '../MotionPrimitives';
import { MiniRing, SectionHeading } from './OsPrimitives';
import { Textarea } from '../ui/textarea';
import { cn } from '../../lib/utils';

interface ReviewViewProps {
  doneIds: string[];
  onToggleStep: (id: string) => void;
  reflection: string;
  onChangeReflection: (value: string) => void;
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  habits?: HabitItem[];
  events: OsCalendarEvent[];
}

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--forma-invert-bg)',
  borderColor: 'var(--forma-invert-rule)',
  borderRadius: '14px',
  fontSize: '12px',
  color: 'var(--forma-invert-ink)',
  padding: '6px 12px',
};

export function ReviewView({
  doneIds,
  onToggleStep,
  reflection,
  onChangeReflection,
  projects,
  tasks,
  habits = [],
  events,
}: ReviewViewProps) {
  const todayIso = toLocalIsoDate();
  const completedCount = WEEKLY_RESET_STEPS.filter((s) => doneIds.includes(s.id)).length;
  const pct = Math.round((completedCount / WEEKLY_RESET_STEPS.length) * 100);
  const allComplete = completedCount === WEEKLY_RESET_STEPS.length;
  const balance = useMemo(() => calculateAreaBalance(projects, tasks, events), [projects, tasks, events]);
  const snapshot = useMemo(
    () => calculateWeeklySnapshot(tasks, habits, projects, events, todayIso),
    [tasks, habits, projects, events, todayIso]
  );

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Weekly Calibration"
        title="Weekly Review"
        description="Close open loops, inspect your auto-generated snapshot across all 8 domains, and record your reflection."
      />

      {/* Auto-Generated Weekly Snapshot */}
      <SpotlightCard className="p-4 sm:p-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 lg:divide-x divide-rule">
          <div className="pt-1 sm:pt-0 lg:pr-4">
            <p className="font-mono text-[10px] uppercase text-ink-muted">Tasks Completed</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">
              <AnimatedCounter value={snapshot.completedTasks} />
              <span className="ml-2 text-xs font-sans font-normal text-ink-muted">{snapshot.openTasks} open</span>
            </p>
          </div>
          <div className="pt-1 sm:pt-0 lg:px-4">
            <p className="font-mono text-[10px] uppercase text-ink-muted">7-Day Habits</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">
              <AnimatedCounter value={snapshot.habitCompletionPercent} suffix="%" />
            </p>
          </div>
          <div className="pt-3 lg:pt-0 lg:px-4">
            <p className="font-mono text-[10px] uppercase text-ink-muted">Active Projects</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">
              <AnimatedCounter value={snapshot.activeProjects} />
              {snapshot.overdueTasks > 0 && (
                <span className="ml-2 text-xs font-sans font-normal text-ink-muted">
                  {snapshot.overdueTasks} overdue
                </span>
              )}
            </p>
          </div>
          <div className="pt-3 lg:pt-0 lg:pl-4">
            <p className="font-mono text-[10px] uppercase text-ink-muted">Next 7 Days</p>
            <p className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">
              <AnimatedCounter value={snapshot.upcomingEvents7d} />
              <span className="ml-2 text-xs font-sans font-normal text-ink-muted">events</span>
            </p>
          </div>
        </div>
      </SpotlightCard>

      <AnimatePresence>
        {allComplete && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25, ease: MOTION_EASE }}
          >
            <SpotlightCard inverted className="px-6 py-4 flex items-center gap-3">
              <Sparkles className="w-4 h-4 shrink-0" />
              <p className="text-xs font-medium">
                Weekly reset complete — every loop has been reviewed and calibrated for the week ahead.
              </p>
            </SpotlightCard>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div data-tour="review-checklist" className="lg:col-span-6">
          <SpotlightCard className="h-full p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-ink">Reset Checklist</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                {completedCount} of {WEEKLY_RESET_STEPS.length} complete
              </p>
            </div>
            <MiniRing percent={pct} size={58} stroke={5} />
          </div>

          <ul className="space-y-2.5">
            {WEEKLY_RESET_STEPS.map((step) => {
              const checked = doneIds.includes(step.id);
              return (
                <li key={step.id}>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.985 }}
                    onClick={() => onToggleStep(step.id)}
                    className={cn(
                      'w-full flex items-start gap-3 rounded-2xl border px-4 py-3 text-left transition-colors cursor-pointer',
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
                  </motion.button>
                </li>
              );
            })}
          </ul>
        </SpotlightCard>
        </div>

        <div className="lg:col-span-6 space-y-5">
          <SpotlightCard className="p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-xl font-semibold text-ink">Weekly Reflection</h2>
              <span className="font-mono text-[10px] uppercase text-ink-muted">Autosaved</span>
            </div>
            <Textarea
              value={reflection}
              onChange={(e) => onChangeReflection(e.target.value)}
              placeholder="What compounded this week? What friction will you eliminate next week?"
              rows={7}
              className="rounded-2xl bg-canvas text-xs leading-relaxed"
              aria-label="Weekly reflection notes"
            />
          </SpotlightCard>

          <SpotlightCard className="p-6">
            <h2 className="font-display text-lg font-semibold text-ink mb-3">Execution Balance</h2>
            <div className="w-full h-[210px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={balance}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--forma-rule)" />
                  <XAxis
                    dataKey="area"
                    interval={0}
                    tickFormatter={(v: string) => (v.length > 9 ? `${v.slice(0, 8)}…` : v)}
                    tick={{ fontSize: 9.5, fill: 'var(--forma-ink-muted)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: 'var(--forma-ink-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="score" fill="var(--forma-chart-1)" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SpotlightCard>
        </div>
      </div>
    </div>
  );
}
