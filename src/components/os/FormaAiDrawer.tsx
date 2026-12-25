import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  History,
  Loader2,
  Lock,
  LogIn,
  Maximize2,
  Minimize2,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AiAuditEntry,
  AiDiscoveryTurn,
  AiProposedAction,
  CheckInMomentId,
  EnvironmentConfig,
  PrimaryDestination,
  UserLifeProfile,
  WorkspaceView,
} from '../../types/os';
import {
  getIntelligenceEngineMeta,
  INTELLIGENCE_ENGINES,
  IntelligenceEngineId,
} from '../../core/billingPlans';
import type { AiQuotaUsage } from '../../lib/billingClient';
import { AiClientError, requestFormaAssist } from '../../core/aiClient';
import { buildLifeProfileAiContext, getAreaMeta } from '../../core/lifeProfile';
import { MOTION_SPRING } from '../MotionPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { cn } from '../../lib/utils';

export interface AiActionExecutionResult {
  ok: boolean;
  error?: string;
  undo?: () => Promise<boolean>;
}

type StepStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  planSummary?: string;
  actions?: AiProposedAction[];
  stepStatuses?: Record<number, StepStatus>;
  stepErrors?: Record<number, string>;
  undoMap?: Record<number, () => Promise<boolean>>;
  undoneIndices?: number[];
  error?: boolean;
  authRequired?: boolean;
  proRequired?: boolean;
}

interface FormaAiDrawerProps {
  open: boolean;
  onClose: () => void;
  destination: PrimaryDestination;
  activeView: WorkspaceView;
  config: EnvironmentConfig;
  userLifeProfile?: UserLifeProfile;
  lightDayActive?: boolean;
  freshStartActive?: boolean;
  activeMoment?: CheckInMomentId;
  contextSummary: string;
  auditLog: AiAuditEntry[];
  onUndoAuditEntry: (id: string) => Promise<void>;
  onOpenArchitect: () => void;
  onStartTour?: () => void;
  isAuthenticated?: boolean;
  hasProAccess?: boolean;
  trialActive?: boolean;
  trialDaysRemaining?: number;
  aiUsage?: AiQuotaUsage;
  onUsageUpdated?: (usage: AiQuotaUsage) => void;
  onOpenBilling?: () => void;
  onOpenAuth?: () => void;
  handoffPrompt?: { id: number; text: string; engine?: IntelligenceEngineId } | null;
  onExecuteAction: (action: AiProposedAction) => Promise<AiActionExecutionResult>;
}

const SUGGESTIONS_BY_DEST: Record<PrimaryDestination, string[]> = {
  overview: [
    'What deserves my focus first today?',
    'Help me turn a messy thought into clear tasks',
    'Simplify my Overview so it feels calmer',
  ],
  organise: [
    'Break a big project into concrete steps and dates',
    'Plan a focused work block tomorrow morning',
    'Reschedule anything that does not fit this week',
  ],
  knowledge: [
    'I am not sure where this belongs — help me organise it',
    'Turn loose notes into a structured reference note',
    'Capture a few quick ideas into my Inbox',
  ],
  create: [
    'Start a clean draft outline from a rough idea',
    'Turn this draft into concrete next actions in Organise',
    'Suggest realistic next steps to finish what I started',
  ],
  growth: [
    'Suggest one simple, sustainable daily habit',
    'Log today’s completed habit check-in',
    'Give me 3 calm weekly review questions',
  ],
};

function actionLabel(action: AiProposedAction): string {
  switch (action.type) {
    case 'create_task':
      return `Add task: ${action.title}`;
    case 'complete_task':
      return `Complete task: ${action.title}`;
    case 'update_task':
      return `Update task: ${action.title}`;
    case 'delete_task':
      return `Delete task: ${action.title}`;
    case 'create_event':
      return `Schedule event: ${action.title} (${action.date})`;
    case 'create_inbox':
      return `Capture to Inbox: ${action.title}`;
    case 'create_note':
      return `Create note: ${action.title}`;
    case 'update_note':
      return `Append to note: ${action.title}`;
    case 'delete_note':
      return `Delete note: ${action.title}`;
    case 'create_draft':
      return `Start draft: ${action.title}`;
    case 'create_project':
      return `Create ${action.kind || 'project'}: ${action.title}`;
    case 'update_project_status':
      return `Set project status (${action.status.replace('_', ' ')}): ${action.title}`;
    case 'create_habit':
      return `Track habit: ${action.title}`;
    case 'toggle_habit_today':
      return `Toggle habit today: ${action.title}`;
    case 'delete_habit':
      return `Delete habit: ${action.title}`;
    case 'create_course':
      return `Add course: ${action.code} — ${action.name}`;
    case 'create_client':
      return `Add client: ${action.company} (${action.name})`;
    case 'create_finance_entry':
      return `Log ${action.txType}: ${action.title} (${action.amount})`;
    case 'update_environment':
      return action.summary;
    case 'navigate':
      return action.label ? `Open ${action.label}` : `Go to ${action.view}`;
  }
}

function isConsequential(action: AiProposedAction): boolean {
  if (action.risk === 'consequential') return true;
  return (
    action.type === 'delete_task' ||
    action.type === 'delete_note' ||
    action.type === 'delete_habit' ||
    action.type === 'create_finance_entry' ||
    action.type === 'update_environment'
  );
}

export function FormaAiDrawer({
  open,
  onClose,
  destination,
  activeView,
  config,
  userLifeProfile,
  lightDayActive = false,
  freshStartActive = false,
  activeMoment,
  contextSummary,
  auditLog,
  onUndoAuditEntry,
  onOpenArchitect,
  onStartTour,
  isAuthenticated = true,
  hasProAccess = true,
  trialActive = false,
  trialDaysRemaining = 0,
  aiUsage,
  onUsageUpdated,
  onOpenBilling,
  onOpenAuth,
  handoffPrompt,
  onExecuteAction,
}: FormaAiDrawerProps) {
  const effectiveLifeProfile = userLifeProfile ?? config.userLifeProfile;
  const lifeProfileContext = buildLifeProfileAiContext(effectiveLifeProfile, {
    lightDay: lightDayActive,
    activeMoment,
    freshStart: freshStartActive,
  });
  const [selectedEngine, setSelectedEngine] = useState<IntelligenceEngineId>('personal');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [consumedHandoffId, setConsumedHandoffId] = useState(0);
  const [sending, setSending] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'activity'>('chat');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  if (handoffPrompt && handoffPrompt.id !== consumedHandoffId) {
    setConsumedHandoffId(handoffPrompt.id);
    if (handoffPrompt.engine) {
      setSelectedEngine(handoffPrompt.engine);
    }
    if (handoffPrompt.text.trim()) {
      setDraft(handoffPrompt.text.trim());
      setActiveTab('chat');
    }
  }

  const engineMeta = getIntelligenceEngineMeta(selectedEngine);
  const engineLockedForFree = isAuthenticated && !hasProAccess && engineMeta.tier === 'pro';
  const freeQuotaExhausted =
    isAuthenticated && !hasProAccess && Boolean(aiUsage && aiUsage.remaining <= 0);
  const aiLocked = engineLockedForFree || freeQuotaExhausted;

  const sendMessage = async (textInput?: string) => {
    const clean = (textInput ?? draft).trim();
    if (!clean || sending) return;
    setDraft('');
    setActiveTab('chat');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };
    const historyPayload: AiDiscoveryTurn[] = [...messages, userMsg]
      .filter((m) => !m.error)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setSending(true);
    try {
      const mergedContext = [contextSummary, lifeProfileContext].filter(Boolean).join('\n');
      const res = await requestFormaAssist({
        message: clean,
        engine: selectedEngine,
        destination,
        activeView,
        enabledCapabilities: config.enabledCapabilities,
        contextSummary: mergedContext,
        history: historyPayload,
      });
      if (res.usage) {
        onUsageUpdated?.(res.usage);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          planSummary: res.planSummary,
          actions: res.actions,
          stepStatuses: {},
          stepErrors: {},
          undoMap: {},
          undoneIndices: [],
        },
      ]);
    } catch (err) {
      const isAuthErr = err instanceof AiClientError && err.code === 'auth_required';
      const isProErr = err instanceof AiClientError && err.code === 'pro_required';
      if (err instanceof AiClientError && err.aiUsage) {
        onUsageUpdated?.(err.aiUsage);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: isAuthErr
            ? 'Sign in with Google to use live FORMA AI across your workspace.'
            : isProErr
            ? err.message ||
              'Upgrade to FORMA Pro ($2/mo or $19.99/yr) to unlock all 8 Intelligence Engines and 250 monthly runs.'
            : err instanceof Error
            ? err.message
            : 'FORMA AI is temporarily unavailable right now.',
          error: true,
          authRequired: isAuthErr,
          proRequired: isProErr,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const applySingleStep = async (msgId: string, idx: number, action: AiProposedAction) => {
    const key = `${msgId}:${idx}`;
    setBusyKey(key);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? { ...m, stepStatuses: { ...(m.stepStatuses || {}), [idx]: 'running' } }
          : m
      )
    );
    try {
      const res = await onExecuteAction(action);
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== msgId) return m;
          const nextUndo = { ...(m.undoMap || {}) };
          if (res.ok && res.undo) nextUndo[idx] = res.undo;
          return {
            ...m,
            stepStatuses: { ...(m.stepStatuses || {}), [idx]: res.ok ? 'done' : 'failed' },
            stepErrors: {
              ...(m.stepErrors || {}),
              ...(res.ok ? {} : { [idx]: res.error || 'Could not complete this step.' }),
            },
            undoMap: nextUndo,
          };
        })
      );
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                stepStatuses: { ...(m.stepStatuses || {}), [idx]: 'failed' },
                stepErrors: {
                  ...(m.stepErrors || {}),
                  [idx]: err instanceof Error ? err.message : 'Execution failed.',
                },
              }
            : m
        )
      );
    } finally {
      setBusyKey(null);
    }
  };

  const applyLowRiskBatch = async (msg: ChatMessage) => {
    if (!msg.actions || busyKey) return;
    for (let idx = 0; idx < msg.actions.length; idx += 1) {
      const act = msg.actions[idx];
      const st = msg.stepStatuses?.[idx] || 'pending';
      if (st === 'pending' && !isConsequential(act)) {
        await applySingleStep(msg.id, idx, act);
      }
    }
  };

  const skipStep = (msgId: string, idx: number) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? { ...m, stepStatuses: { ...(m.stepStatuses || {}), [idx]: 'skipped' } }
          : m
      )
    );
  };

  const undoStep = async (msgId: string, idx: number, undoFn: () => Promise<boolean>) => {
    if (busyKey) return;
    setBusyKey(`${msgId}:undo:${idx}`);
    try {
      const ok = await undoFn();
      if (ok) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? { ...m, undoneIndices: [...(m.undoneIndices || []), idx] }
              : m
          )
        );
      }
    } finally {
      setBusyKey(null);
    }
  };

  const suggestions = SUGGESTIONS_BY_DEST[destination];

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[55] bg-black/45"
            aria-hidden="true"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="FORMA AI workspace"
            initial={{ y: '100%', opacity: 0.92 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.92 }}
            transition={MOTION_SPRING}
            className={cn(
              'fixed inset-0 sm:inset-auto sm:right-4 sm:bottom-4 sm:top-4 z-[60] sm:rounded-[28px] bg-surface border border-rule-strong forma-float-shadow flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] transition-[width] duration-300',
              expanded ? 'sm:w-[min(860px,92vw)]' : 'sm:w-[440px]'
            )}
          >
            {/* Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-rule flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3" />
                  FORMA AI · {destination}
                </p>
                <p className="font-display text-base font-semibold text-ink truncate">
                  Operational assistant
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenArchitect();
                  }}
                  className="h-8 px-3 rounded-full bg-canvas border border-rule text-[11px] font-medium text-ink-secondary hover:text-ink hover:border-rule-strong inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span className="hidden sm:inline">Personalise my FORMA</span>
                  <span className="sm:hidden">Personalise</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-label={expanded ? 'Compact AI panel' : 'Expand AI workspace'}
                  className="hidden sm:inline-flex h-8 w-8 rounded-full hover:bg-canvas text-ink-muted hover:text-ink items-center justify-center cursor-pointer"
                >
                  {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close FORMA AI"
                  className="h-10 w-10 sm:h-8 sm:w-8 rounded-full hover:bg-canvas text-ink-muted hover:text-ink inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Mode tabs + quota */}
            <div className="px-4 sm:px-5 pt-2.5 pb-2 border-b border-rule/70 flex items-center justify-between gap-2 shrink-0 bg-canvas/40">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className={cn(
                    'px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer',
                    activeTab === 'chat'
                      ? 'bg-accent text-accent-ink'
                      : 'text-ink-secondary hover:text-ink'
                  )}
                >
                  Assistant
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('activity')}
                  className={cn(
                    'px-3 py-1 rounded-full text-xs font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer',
                    activeTab === 'activity'
                      ? 'bg-accent text-accent-ink'
                      : 'text-ink-secondary hover:text-ink'
                  )}
                >
                  <History className="w-3 h-3" />
                  Activity ({auditLog.length})
                </button>
              </div>
              <div className="flex items-center gap-2.5">
                {isAuthenticated && aiUsage && (
                  <span
                    className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted tabular-nums"
                    title="Monthly AI fair-use allowance"
                  >
                    {aiUsage.used}/{aiUsage.limit} runs
                  </span>
                )}
                {onStartTour && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartTour();
                    }}
                    className="text-[11px] text-ink-muted hover:text-ink transition-colors cursor-pointer"
                  >
                    Guide
                  </button>
                )}
              </div>
            </div>

            {/* 8 Intelligence Engines mode selector */}
            {activeTab === 'chat' && (
              <div className="px-4 sm:px-5 py-2 border-b border-rule/60 bg-canvas/25 shrink-0">
                <div className="flex items-center gap-1.5 overflow-x-auto forma-scroll pb-0.5">
                  {INTELLIGENCE_ENGINES.map((eng) => {
                    const active = selectedEngine === eng.id;
                    const locked = isAuthenticated && !hasProAccess && eng.tier === 'pro';
                    return (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() => setSelectedEngine(eng.id)}
                        title={eng.description}
                        aria-pressed={active}
                        className={cn(
                          'shrink-0 h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer',
                          active
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-surface text-ink-secondary border-rule hover:text-ink hover:border-rule-strong'
                        )}
                      >
                        {locked && <Lock className="w-2.5 h-2.5 opacity-75" />}
                        <span>{eng.shortName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Body */}
            <div className="flex-1 overflow-y-auto forma-scroll p-4 sm:p-5 space-y-4">
              {activeTab === 'activity' ? (
                auditLog.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <History className="w-6 h-6 mx-auto text-ink-muted" />
                    <p className="text-xs font-medium text-ink">No AI actions yet this session.</p>
                    <p className="text-[11px] text-ink-muted max-w-xs mx-auto">
                      Every approved step is logged here with status, destination, and Undo when
                      available.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {auditLog.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-2xl bg-canvas border border-rule p-3.5 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-ink">{entry.label}</p>
                          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted mt-1">
                            {entry.destination} · {entry.status} · {entry.timestamp}
                          </p>
                          {entry.error && (
                            <p className="text-[11px] text-danger mt-1">{entry.error}</p>
                          )}
                        </div>
                        {entry.canUndo && entry.status === 'done' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void onUndoAuditEntry(entry.id)}
                            className="shrink-0 h-7 text-[11px] px-2.5"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Undo
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )
              ) : messages.length === 0 ? (
                <div className="space-y-5">
                  <div className="rounded-2xl bg-canvas border border-rule p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-ink font-medium">
                        {!isAuthenticated
                          ? 'Sign in for live FORMA AI.'
                          : engineLockedForFree
                          ? `${engineMeta.name} requires FORMA Pro.`
                          : freeQuotaExhausted
                          ? 'Free monthly AI allowance reached.'
                          : engineMeta.name}
                      </p>
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                        {engineMeta.tier === 'free' ? 'Free + Pro' : 'Pro'}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary leading-relaxed">
                      {!isAuthenticated
                        ? 'Live AI requests require a signed-in Google account. You can keep organising manually in preview, or open Personalise my FORMA to adjust your layout directly.'
                        : engineLockedForFree
                        ? `${engineMeta.description} Switch to Personal Intelligence (12 free runs/mo) or upgrade to FORMA Pro ($2/mo or $19.99/yr) to unlock all 8 engines.`
                        : freeQuotaExhausted
                        ? 'You have used all 12 free Personal Intelligence runs this month. Upgrade to FORMA Pro ($2/mo or $19.99/yr) for 250 monthly runs across all 8 engines.'
                        : `${engineMeta.description} You always review and approve every change before it executes.`}
                    </p>
                    {isAuthenticated && !hasProAccess && !aiLocked && (
                      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted tabular-nums">
                        Personal AI · {aiUsage ? `${aiUsage.remaining}/${aiUsage.limit} free runs left this month` : '12 runs/mo free'}
                      </p>
                    )}
                    {isAuthenticated && hasProAccess && trialActive && trialDaysRemaining > 0 && (
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted tabular-nums">
                        7-Day Pro trial · {trialDaysRemaining} {trialDaysRemaining === 1 ? 'day' : 'days'} left
                      </p>
                    )}
                    {!isAuthenticated && onOpenAuth && (
                      <Button
                        size="sm"
                        onClick={() => {
                          onClose();
                          onOpenAuth();
                        }}
                        className="min-h-[40px] rounded-full mt-1"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        Sign in with Google
                      </Button>
                    )}
                    {aiLocked && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {onOpenBilling && (
                          <Button
                            size="sm"
                            onClick={() => {
                              onClose();
                              onOpenBilling();
                            }}
                            className="min-h-[38px] rounded-full"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Upgrade ($2/mo)
                          </Button>
                        )}
                        {engineLockedForFree && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedEngine('personal')}
                            className="min-h-[38px] rounded-full"
                          >
                            Use Personal (Free)
                          </Button>
                        )}
                      </div>
                    )}
                    {(lightDayActive || freshStartActive || (effectiveLifeProfile && effectiveLifeProfile.selectedAreas.length > 0)) && (
                      <p className="text-[11px] text-ink-muted pt-2 border-t border-rule/70">
                        {lightDayActive && 'Light Day is on — keeping plans to 1 core habit & 1 priority. '}
                        {!lightDayActive && freshStartActive && 'Fresh start active — picking 1 calm step forward. '}
                        {effectiveLifeProfile && effectiveLifeProfile.selectedAreas.length > 0 && (
                          <>
                            Aware of:{' '}
                            {effectiveLifeProfile.selectedAreas.map((id) => getAreaMeta(id).shortLabel).join(', ')}
                            {effectiveLifeProfile.rhythm.energyWindow
                              ? ` · peak ${effectiveLifeProfile.rhythm.energyWindow.replace('_', ' ')}`
                              : ''}
                          </>
                        )}
                      </p>
                    )}
                  </div>

                  {isAuthenticated && !aiLocked && (
                    <div className="space-y-2">
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                        Suggested for {engineMeta.shortName} · {destination}
                      </p>
                      {[engineMeta.defaultPrompt, ...suggestions].slice(0, 4).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => void sendMessage(s)}
                          className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-canvas border border-rule text-left text-xs text-ink hover:border-rule-strong transition-colors cursor-pointer"
                        >
                          <span>{s}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                messages.map((msg) => {
                  const hasLowRiskPending = Boolean(
                    msg.actions?.some(
                      (a, idx) =>
                        !isConsequential(a) && (msg.stepStatuses?.[idx] || 'pending') === 'pending'
                    )
                  );
                  return (
                    <div
                      key={msg.id}
                      className={cn(
                        'space-y-2.5',
                        msg.role === 'user' ? 'flex flex-col items-end' : 'flex flex-col items-start'
                      )}
                    >
                      <div
                        className={cn(
                          'max-w-[92%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-wrap',
                          msg.role === 'user'
                            ? 'bg-accent text-accent-ink'
                            : msg.error
                            ? 'bg-danger/10 border border-danger/35 text-danger flex items-start gap-2'
                            : 'bg-canvas border border-rule text-ink'
                        )}
                      >
                        {msg.error && <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                        <div className="space-y-2">
                          <span>{msg.text}</span>
                          {msg.authRequired && onOpenAuth && (
                            <div>
                              <Button
                                size="sm"
                                onClick={() => {
                                  onClose();
                                  onOpenAuth();
                                }}
                                className="min-h-[36px] rounded-full"
                              >
                                <LogIn className="w-3.5 h-3.5" />
                                Sign in with Google
                              </Button>
                            </div>
                          )}
                          {msg.proRequired && onOpenBilling && (
                            <div>
                              <Button
                                size="sm"
                                onClick={() => {
                                  onClose();
                                  onOpenBilling();
                                }}
                                className="min-h-[36px] rounded-full"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                Upgrade to FORMA Pro
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>

                      {msg.actions && msg.actions.length > 0 && (
                        <div className="w-full rounded-[22px] border border-rule-strong bg-canvas/70 p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                                Proposed plan ({msg.actions.length}{' '}
                                {msg.actions.length === 1 ? 'step' : 'steps'})
                              </p>
                              {msg.planSummary && (
                                <p className="text-xs text-ink mt-0.5">{msg.planSummary}</p>
                              )}
                            </div>
                            {hasLowRiskPending && (
                              <Button
                                size="sm"
                                disabled={Boolean(busyKey)}
                                onClick={() => void applyLowRiskBatch(msg)}
                                className="h-7 text-[11px] px-3 shrink-0"
                              >
                                Apply low-risk steps
                              </Button>
                            )}
                          </div>

                          <div className="space-y-2">
                            {msg.actions.map((act, idx) => {
                              const st = msg.stepStatuses?.[idx] || 'pending';
                              const errText = msg.stepErrors?.[idx];
                              const consequential = isConsequential(act);
                              const undoFn = msg.undoMap?.[idx];
                              const undone = msg.undoneIndices?.includes(idx);

                              return (
                                <div
                                  key={act.id || `${msg.id}-${idx}`}
                                  className={cn(
                                    'rounded-2xl border p-3 space-y-2',
                                    st === 'done'
                                      ? 'bg-accent/5 border-accent/30'
                                      : st === 'failed'
                                      ? 'bg-danger/10 border-danger/35'
                                      : consequential
                                      ? 'bg-surface border-ink/40'
                                      : 'bg-surface border-rule'
                                  )}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-ink">
                                        {actionLabel(act)}
                                      </p>
                                      {act.description && (
                                        <p className="text-[11px] text-ink-secondary mt-0.5">
                                          {act.description}
                                        </p>
                                      )}
                                      <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted mt-1 flex items-center gap-1.5">
                                        <span>{act.destination || destination}</span>
                                        {consequential && (
                                          <span className="inline-flex items-center gap-1 text-ink font-semibold">
                                            <ShieldAlert className="w-3 h-3" />
                                            Needs approval
                                          </span>
                                        )}
                                      </p>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {st === 'running' ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin text-ink" />
                                      ) : st === 'done' ? (
                                        undone ? (
                                          <span className="font-mono text-[10px] uppercase text-ink-muted">
                                            Undone
                                          </span>
                                        ) : undoFn ? (
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            disabled={Boolean(busyKey)}
                                            onClick={() => void undoStep(msg.id, idx, undoFn)}
                                            className="h-7 text-[11px] px-2.5"
                                          >
                                            <RotateCcw className="w-3 h-3" />
                                            Undo
                                          </Button>
                                        ) : (
                                          <span className="font-mono text-[10px] uppercase text-ink inline-flex items-center gap-1">
                                            <Check className="w-3 h-3" />
                                            Done
                                          </span>
                                        )
                                      ) : st === 'skipped' ? (
                                        <span className="font-mono text-[10px] uppercase text-ink-muted">
                                          Skipped
                                        </span>
                                      ) : (
                                        <>
                                          <button
                                            type="button"
                                            disabled={Boolean(busyKey)}
                                            onClick={() => skipStep(msg.id, idx)}
                                            className="h-7 px-2.5 rounded-full text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                                          >
                                            Skip
                                          </button>
                                          <Button
                                            size="sm"
                                            variant={consequential ? 'default' : 'outline'}
                                            disabled={Boolean(busyKey)}
                                            onClick={() => void applySingleStep(msg.id, idx, act)}
                                            className="h-7 text-[11px] px-3"
                                          >
                                            {consequential ? 'Approve' : 'Apply'}
                                          </Button>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                  {errText && <p className="text-[11px] text-danger">{errText}</p>}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              {sending && (
                <div className="flex items-center gap-2 text-xs text-ink-muted">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Thinking through your workspace…</span>
                </div>
              )}
            </div>

            {/* Composer */}
            {activeTab === 'chat' && (
              aiLocked && onOpenBilling ? (
                <div className="p-3.5 border-t border-rule flex flex-wrap items-center justify-between gap-2.5 shrink-0 bg-surface">
                  <span className="text-xs text-ink-secondary">
                    {engineLockedForFree
                      ? `${engineMeta.shortName} engine requires FORMA Pro ($2/mo).`
                      : 'Free AI allowance reached (12/12). Upgrade for $2/mo.'}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {engineLockedForFree && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedEngine('personal')}
                        className="rounded-full"
                      >
                        Personal (Free)
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={() => {
                        onClose();
                        onOpenBilling();
                      }}
                      className="rounded-full"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Upgrade
                    </Button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendMessage();
                  }}
                  className="p-3.5 border-t border-rule flex items-center gap-2 shrink-0 bg-surface"
                >
                  <Input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    autoFocus={open && isAuthenticated}
                    placeholder={
                      isAuthenticated
                        ? 'Ask FORMA AI to plan, draft, organise, or adapt…'
                        : draft.trim()
                        ? `Sign in with Google to ask: “${draft.trim()}”`
                        : 'Sign in with Google to send live AI requests'
                    }
                    className="flex-1 h-11 text-xs"
                    disabled={sending || !isAuthenticated}
                  />
                  <Button
                    type="submit"
                    size="icon"
                    className="h-11 w-11 rounded-full shrink-0"
                    disabled={!draft.trim() || sending || !isAuthenticated}
                    aria-label="Send message to FORMA AI"
                  >
                    <Send className="w-4 h-4" />
                  </Button>
                </form>
              )
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
