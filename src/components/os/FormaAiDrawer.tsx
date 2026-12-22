import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Loader2,
  Send,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AiProposedAction,
  EnvironmentConfig,
  PrimaryDestination,
  WorkspaceView,
} from '../../types/os';
import { requestFormaAssist } from '../../core/aiClient';
import { MOTION_SPRING } from '../MotionPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { cn } from '../../lib/utils';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: AiProposedAction[];
  appliedIndices?: number[];
  error?: boolean;
}

interface FormaAiDrawerProps {
  open: boolean;
  onClose: () => void;
  destination: PrimaryDestination;
  activeView: WorkspaceView;
  config: EnvironmentConfig;
  contextSummary: string;
  onOpenArchitect: () => void;
  onExecuteAction: (action: AiProposedAction) => Promise<boolean>;
}

const SUGGESTIONS_BY_DEST: Record<PrimaryDestination, string[]> = {
  overview: [
    'What should I focus on first today?',
    'Help me simplify my Overview',
    'Turn my loose thoughts into a clear plan',
  ],
  organise: [
    'Break a big goal into 3 next actions',
    'I don’t need Finance right now',
    'Suggest a realistic plan for this week',
  ],
  knowledge: [
    'How should I organise my research notes?',
    'Add academic organisation for my courses',
    'Draft a note outline for a topic I am learning',
  ],
  create: [
    'Help me outline a creative project draft',
    'Turn an idea into a project with milestones',
    'Suggest next steps to finish my current draft',
  ],
  growth: [
    'Suggest one realistic daily habit to build',
    'I want to track my training and recovery',
    'Give me 3 calm weekly review prompts',
  ],
};

function actionLabel(action: AiProposedAction): string {
  switch (action.type) {
    case 'create_task':
      return `Add task: ${action.title}`;
    case 'create_inbox':
      return `Capture to Inbox: ${action.title}`;
    case 'create_project':
      return `Create ${action.kind || 'project'}: ${action.title}`;
    case 'create_note':
      return `Save note: ${action.title}`;
    case 'create_habit':
      return `Track habit: ${action.title}`;
    case 'update_environment':
      return action.summary;
    case 'navigate':
      return action.label ? `Open ${action.label}` : `Go to ${action.view}`;
  }
}

export function FormaAiDrawer({
  open,
  onClose,
  destination,
  activeView,
  config,
  contextSummary,
  onOpenArchitect,
  onExecuteAction,
}: FormaAiDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [busyActionKey, setBusyActionKey] = useState<string | null>(null);

  const sendMessage = async (textInput?: string) => {
    const clean = (textInput ?? draft).trim();
    if (!clean || sending) return;
    setDraft('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);
    try {
      const res = await requestFormaAssist({
        message: clean,
        destination,
        activeView,
        enabledCapabilities: config.enabledCapabilities,
        contextSummary,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          actions: res.actions,
          appliedIndices: [],
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to reach FORMA AI right now.',
          error: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleApplyAction = async (msgId: string, actionIdx: number, action: AiProposedAction) => {
    const key = `${msgId}:${actionIdx}`;
    if (busyActionKey) return;
    setBusyActionKey(key);
    try {
      const ok = await onExecuteAction(action);
      if (ok) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? { ...m, appliedIndices: [...(m.appliedIndices ?? []), actionIdx] }
              : m
          )
        );
      }
    } finally {
      setBusyActionKey(null);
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
            className="fixed inset-0 z-40 bg-black/45"
            aria-hidden="true"
          />
          <motion.aside
            role="dialog"
            aria-label="FORMA AI assistant"
            initial={{ y: '100%', opacity: 0.9 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.9 }}
            transition={MOTION_SPRING}
            className="fixed inset-x-0 bottom-0 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:top-4 z-50 sm:w-[400px] max-h-[86svh] sm:max-h-none rounded-t-[28px] sm:rounded-[28px] bg-surface border border-rule-strong forma-float-shadow flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-rule flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3" />
                  FORMA AI · {destination}
                </p>
                <p className="font-display text-base font-semibold text-ink truncate">
                  Context assistant
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenArchitect();
                  }}
                  title="Open Environment Architect"
                  aria-label="Open Environment Architect"
                  className="h-9 px-3 rounded-full bg-canvas border border-rule text-[11px] font-medium text-ink-secondary hover:text-ink inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Architect</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close FORMA AI"
                  className="h-9 w-9 rounded-full hover:bg-canvas text-ink-muted hover:text-ink inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto forma-scroll p-5 space-y-4">
              {messages.length === 0 ? (
                <div className="space-y-4">
                  <p className="text-xs text-ink-secondary leading-relaxed">
                    Ask FORMA AI to help organise work, develop a draft, plan your day, or adapt
                    your workspace. Every proposed action waits for your confirmation.
                  </p>
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                      Suggested for {destination}
                    </p>
                    {suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void sendMessage(s)}
                        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-canvas border border-rule text-left text-xs text-ink hover:border-rule-strong transition-colors cursor-pointer"
                      >
                        <span>{s}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      'space-y-2',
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
                      <span>{msg.text}</span>
                    </div>

                    {msg.actions && msg.actions.length > 0 && (
                      <div className="w-full space-y-1.5 pt-0.5">
                        <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                          Proposed actions (approve to apply)
                        </p>
                        {msg.actions.map((act, idx) => {
                          const applied = msg.appliedIndices?.includes(idx);
                          const isBusy = busyActionKey === `${msg.id}:${idx}`;
                          return (
                            <button
                              key={`${msg.id}-${idx}`}
                              type="button"
                              disabled={applied || Boolean(busyActionKey)}
                              onClick={() => void handleApplyAction(msg.id, idx, act)}
                              className={cn(
                                'w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border text-left text-xs transition-colors cursor-pointer',
                                applied
                                  ? 'bg-accent/10 border-accent/30 text-ink-secondary cursor-default'
                                  : 'bg-surface border-rule-strong text-ink hover:bg-canvas'
                              )}
                            >
                              <span className="truncate font-medium">{actionLabel(act)}</span>
                              <span className="font-mono text-[10px] uppercase shrink-0 flex items-center gap-1">
                                {applied ? (
                                  <>
                                    <Check className="w-3 h-3" /> Done
                                  </>
                                ) : isBusy ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  'Apply'
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))
              )}

              {sending && (
                <div className="flex items-center gap-2 text-xs text-ink-muted">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Thinking…</span>
                </div>
              )}
            </div>

            {/* Composer */}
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
                placeholder="Ask FORMA AI anything…"
                className="flex-1 h-10 text-xs"
                disabled={sending}
              />
              <Button
                type="submit"
                size="icon"
                className="h-10 w-10 rounded-full shrink-0"
                disabled={!draft.trim() || sending}
                aria-label="Send message to FORMA AI"
              >
                <Send className="w-3.5 h-3.5" />
              </Button>
            </form>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
