import { FeedbackTone } from '../types/os';

export type FeedbackEvent =
  | 'taskCompleted'
  | 'habitLogged'
  | 'habitMilestone'
  | 'successfulDay'
  | 'missedTask'
  | 'missedHabit'
  | 'tourComplete';

export interface FeedbackOption {
  title: string;
  body?: string;
}

export const FEEDBACK_TONE_OPTIONS: Array<{
  id: FeedbackTone;
  label: string;
  description: string;
}> = [
  {
    id: 'gentle',
    label: 'Gentle encouragement',
    description: 'Warm, reassuring acknowledgement with calm prompts when plans slip.',
  },
  {
    id: 'direct',
    label: 'Direct accountability',
    description: 'Clear, grounded check-ins that focus plainly on what is next.',
  },
  {
    id: 'quiet',
    label: 'Quiet feedback',
    description: 'Minimal confirmations that let your workspace stay mostly silent.',
  },
];

const COPY_POOLS: Record<FeedbackTone, Record<FeedbackEvent, string[]>> = {
  gentle: {
    taskCompleted: [
      'Checked off. One step lighter.',
      'Nice follow-through — that is out of the way.',
      'Done. Steady progress counts.',
      'Completed and cleared from your plate.',
      'Handled. Keep the pace comfortable.',
    ],
    habitLogged: [
      'Logged for today. Showing up builds the rhythm.',
      'Recorded. Small repetitions add up quietly.',
      'Checked in — nice care for your routine.',
      'Done for today. Continuity beats intensity.',
    ],
    habitMilestone: [
      'A meaningful stretch of consistency — well kept.',
      'Your rhythm is taking hold. Quietly impressive.',
      'Steady days stacked together. Keep it easy and sustainable.',
    ],
    successfulDay: [
      'You moved things forward today. Rest well.',
      'Solid day of follow-through across your priorities.',
      'A calm, productive day — everything recorded cleanly.',
    ],
    missedTask: [
      'This slipped past its date. Would you like to reschedule or lighten it?',
      'Plans shift. Choose what makes sense for this item now.',
    ],
    missedHabit: [
      'Missed yesterday — no guilt needed. Pick it up gently today or pause it.',
      'A skipped day is just information. Keep it light or adjust the cue.',
    ],
    tourComplete: [
      'You have seen how your space fits together. Make it yours at your own pace.',
      'All set. Your environment is ready whenever you want to begin.',
    ],
  },
  direct: {
    taskCompleted: [
      'Task completed.',
      'Marked done. Next priority is ready.',
      'Cleared from your active queue.',
      'Done. Momentum noted.',
    ],
    habitLogged: [
      'Habit logged for today.',
      'Check-in recorded.',
      'Logged. Back on rhythm.',
    ],
    habitMilestone: [
      'Milestone reached. Consistency confirmed.',
      'Strong streak recorded. Maintain the cadence.',
    ],
    successfulDay: [
      'Strong day completed. Core items closed.',
      'Key priorities handled today.',
    ],
    missedTask: [
      'Past due. Reschedule, lower priority, or remove it.',
      'Slipped item needs a decision — recalibrate or reschedule.',
    ],
    missedHabit: [
      'Unlogged recently. Resume today or pause the habit.',
      'Rhythm interrupted. Decide whether to continue or adjust.',
    ],
    tourComplete: [
      'Walkthrough complete. Your workspace is ready to use.',
    ],
  },
  quiet: {
    taskCompleted: ['Done.', 'Saved.', 'Cleared.'],
    habitLogged: ['Logged.', 'Recorded.'],
    habitMilestone: ['Milestone logged.'],
    successfulDay: ['Day complete.'],
    missedTask: ['Past due.'],
    missedHabit: ['Unlogged.'],
    tourComplete: ['Ready.'],
  },
};

export interface PickFeedbackResult {
  message: string;
  index: number;
}

/**
 * Picks a varied message for the given tone and event while avoiding repeating
 * the exact same message consecutively when multiple options exist.
 */
export function pickFeedbackMessage(
  tone: FeedbackTone | undefined,
  event: FeedbackEvent,
  lastIndex?: number,
  seed?: number
): PickFeedbackResult {
  const safeTone: FeedbackTone =
    tone === 'direct' || tone === 'quiet' || tone === 'gentle' ? tone : 'gentle';
  const pool = COPY_POOLS[safeTone][event];
  if (pool.length === 1) {
    return { message: pool[0], index: 0 };
  }
  const raw = typeof seed === 'number' && Number.isFinite(seed)
    ? Math.abs(Math.floor(seed))
    : Math.floor(Math.random() * pool.length);
  let idx = raw % pool.length;
  if (typeof lastIndex === 'number' && idx === lastIndex) {
    idx = (idx + 1) % pool.length;
  }
  return { message: pool[idx], index: idx };
}

export function isHabitMilestoneCount(streak: number): boolean {
  return streak === 3 || streak === 7 || streak === 14 || streak === 21 || streak === 30 || streak === 60 || streak === 100;
}

export function evaluateDayStatus(params: {
  completedTodayCount: number;
  habitsLoggedTodayCount: number;
  focusMinutesToday?: number;
}): { isStrongDay: boolean; summary: string } {
  const { completedTodayCount, habitsLoggedTodayCount, focusMinutesToday = 0 } = params;
  const isStrongDay =
    completedTodayCount >= 3 ||
    (completedTodayCount >= 2 && habitsLoggedTodayCount >= 1) ||
    (completedTodayCount >= 1 && focusMinutesToday >= 45);
  if (!isStrongDay) {
    return { isStrongDay: false, summary: '' };
  }
  const parts: string[] = [];
  if (completedTodayCount > 0) {
    parts.push(`${completedTodayCount} ${completedTodayCount === 1 ? 'task' : 'tasks'} done`);
  }
  if (habitsLoggedTodayCount > 0) {
    parts.push(`${habitsLoggedTodayCount} ${habitsLoggedTodayCount === 1 ? 'habit' : 'habits'} logged`);
  }
  if (focusMinutesToday >= 25) {
    parts.push(`${focusMinutesToday} min focused`);
  }
  return { isStrongDay: true, summary: parts.join(' · ') };
}

export type SafeErrorKind =
  | 'ai_unavailable'
  | 'auth_required'
  | 'rate_limited'
  | 'load_failed'
  | 'save_failed'
  | 'sync_pending'
  | 'render_error';

const SAFE_ERROR_COPY: Record<SafeErrorKind, { title: string; body: string }> = {
  ai_unavailable: {
    title: 'FORMA AI is taking a pause',
    body: 'The assistant is temporarily unavailable. Your workspace, notes, and tasks continue working normally.',
  },
  auth_required: {
    title: 'Sign in to use live FORMA AI',
    body: 'Connect with Google to run AI setup or live workspace commands. You can still organise manually in preview.',
  },
  rate_limited: {
    title: 'Pause for a moment',
    body: 'Several requests arrived quickly. Give it a few seconds and try again.',
  },
  load_failed: {
    title: 'Could not refresh this view',
    body: 'Your saved data is safe. Try reloading this view or check your connection.',
  },
  save_failed: {
    title: 'Changes could not be saved yet',
    body: 'Please verify your connection and retry. Nothing has been discarded silently.',
  },
  sync_pending: {
    title: 'Saved on this device — cloud sync pending',
    body: 'Your environment layout is stored locally and waiting to sync to your account.',
  },
  render_error: {
    title: 'This view hit a snag',
    body: 'Something unexpected interrupted rendering. Your records remain intact.',
  },
};

export function getSafeErrorCopy(kind: SafeErrorKind): { title: string; body: string } {
  return SAFE_ERROR_COPY[kind];
}
