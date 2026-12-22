import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Loader2, Sparkles } from 'lucide-react';
import {
  AiEnvironmentProposal,
  CapabilityId,
  EnvironmentConfig,
  OverviewSectionId,
} from '../../types/os';
import {
  CAPABILITY_CATALOG,
  OVERVIEW_SECTION_CATALOG,
} from '../../core/environment';
import { requestEnvironmentArchitecture } from '../../core/aiClient';
import { MOTION_EASE } from '../MotionPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { cn } from '../../lib/utils';

interface EnvironmentArchitectDialogProps {
  open: boolean;
  onClose: () => void;
  config: EnvironmentConfig;
  initialMode?: 'discover' | 'customise';
  onApplyEnvironment: (patch: {
    enableCapabilities?: CapabilityId[];
    disableCapabilities?: CapabilityId[];
    overviewSections?: OverviewSectionId[];
    pace?: 'simple' | 'full';
    summary?: string;
    markArchitectCompleted?: boolean;
  }) => void;
  onCaptureSuggested?: (title: string) => Promise<boolean>;
}

const QUICK_PROMPTS = [
  'I am a student balancing classes, study notes, and workouts',
  'I am a creator writing essays, managing projects, and researching',
  'I run client work, track finances, and want a clear daily plan',
  'Keep things very simple — just tasks, calendar, and habits',
];

export function EnvironmentArchitectDialog({
  open,
  onClose,
  config,
  initialMode = 'discover',
  onApplyEnvironment,
  onCaptureSuggested,
}: EnvironmentArchitectDialogProps) {
  const [stage, setStage] = useState<'form' | 'review' | 'done'>('form');
  const [mode, setMode] = useState<'discover' | 'customise'>(initialMode);
  const [roles, setRoles] = useState('');
  const [priorities, setPriorities] = useState('');
  const [friction, setFriction] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<AiEnvironmentProposal | null>(null);
  const [capturedFirst, setCapturedFirst] = useState(false);
  const [capturingFirst, setCapturingFirst] = useState(false);

  const resetAndClose = () => {
    setStage('form');
    setError(null);
    setProposal(null);
    setCapturedFirst(false);
    onClose();
  };

  const handleGenerate = async () => {
    const hasDiscoverInput = Boolean(roles.trim() || priorities.trim() || friction.trim() || customPrompt.trim());
    if (!hasDiscoverInput || loading) return;
    setLoading(true);
    setError(null);
    try {
      const rec = await requestEnvironmentArchitecture({
        mode,
        prompt: customPrompt.trim() || undefined,
        answers:
          mode === 'discover'
            ? {
                roles: roles.trim(),
                priorities: priorities.trim(),
                friction: friction.trim(),
              }
            : undefined,
        currentCapabilities: config.enabledCapabilities,
        currentOverviewSections: config.overviewSections,
      });
      setProposal(rec);
      setStage('review');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate recommendation.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmBuild = () => {
    if (!proposal) return;
    const allCaps = CAPABILITY_CATALOG.map((c) => c.id);
    const disableCapabilities = allCaps.filter((id) => !proposal.recommendedCapabilities.includes(id));
    onApplyEnvironment({
      enableCapabilities: proposal.recommendedCapabilities,
      disableCapabilities,
      overviewSections: proposal.recommendedOverviewSections,
      pace: proposal.pace,
      summary: proposal.summary,
      markArchitectCompleted: true,
    });
    setStage('done');
  };

  const handleCaptureFirst = async () => {
    if (!proposal?.suggestedFirstCapture || !onCaptureSuggested || capturingFirst) return;
    setCapturingFirst(true);
    try {
      const ok = await onCaptureSuggested(proposal.suggestedFirstCapture);
      if (ok) setCapturedFirst(true);
    } finally {
      setCapturingFirst(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && resetAndClose()}>
      <DialogContent className="max-w-xl p-5 sm:p-7">
        <DialogHeader>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted flex items-center gap-1.5">
            <Sparkles className="w-3 h-3" />
            FORMA Environment Architect
          </p>
          <DialogTitle className="text-xl sm:text-2xl font-display font-semibold tracking-[-0.03em]">
            {stage === 'form' &&
              (mode === 'customise'
                ? 'Adapt your environment.'
                : 'Build FORMA around your life.')}
            {stage === 'review' && 'Recommended environment'}
            {stage === 'done' && 'Your environment is ready.'}
          </DialogTitle>
          <DialogDescription>
            {stage === 'form' &&
              (mode === 'customise'
                ? 'Describe what you want to add, simplify, or focus on. Nothing is changed until you confirm.'
                : 'Answer as much or as little as you like. FORMA will propose a calm, tailored setup you can approve or adjust anytime.')}
            {stage === 'review' &&
              'Disabling a capability only hides it — your saved records always stay intact.'}
            {stage === 'done' &&
              'Your workspace configuration has been applied across navigation, Overview, search, and capture.'}
          </DialogDescription>
        </DialogHeader>

        <AnimatePresence mode="wait">
          {stage === 'form' && (
            <motion.div
              key="arch-form"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              className="mt-4 space-y-4"
            >
              <div className="flex items-center gap-1.5 p-1 rounded-full bg-canvas border border-rule w-fit">
                <button
                  type="button"
                  onClick={() => setMode('discover')}
                  className={cn(
                    'px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer',
                    mode === 'discover' ? 'bg-accent text-accent-ink' : 'text-ink-secondary hover:text-ink'
                  )}
                >
                  Guided setup
                </button>
                <button
                  type="button"
                  onClick={() => setMode('customise')}
                  className={cn(
                    'px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer',
                    mode === 'customise' ? 'bg-accent text-accent-ink' : 'text-ink-secondary hover:text-ink'
                  )}
                >
                  Quick adjust
                </button>
              </div>

              {mode === 'discover' ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-ink">
                      What does your everyday life focus on right now?
                    </label>
                    <Input
                      value={roles}
                      onChange={(e) => setRoles(e.target.value)}
                      placeholder="e.g., University student, designer, founder, writer…"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-ink">
                      What are your top priorities or things you want to improve?
                    </label>
                    <Input
                      value={priorities}
                      onChange={(e) => setPriorities(e.target.value)}
                      placeholder="e.g., Stay on top of deadlines, write more, build training consistency"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-ink">
                      What feels hardest to keep organised?
                    </label>
                    <Input
                      value={friction}
                      onChange={(e) => setFriction(e.target.value)}
                      placeholder="e.g., Ideas scattered across apps, finances, client follow-ups"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <Textarea
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    placeholder='e.g., "I don’t need Finance anymore. Add Academics and give me a simpler Overview."'
                    className="min-h-[110px] rounded-2xl text-sm"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {['I don’t need Finance', 'Add Academics', 'Give me a simpler Overview', 'I want to track training'].map(
                      (chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setCustomPrompt(chip)}
                          className="px-3 py-1 rounded-full bg-canvas border border-rule text-[11px] text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors cursor-pointer"
                        >
                          {chip}
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}

              {mode === 'discover' && (
                <div className="space-y-1.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                    Or pick a starting point
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PROMPTS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setRoles(q)}
                        className="px-3 py-1.5 rounded-full bg-canvas border border-rule text-[11px] text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors cursor-pointer text-left"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-2xl border border-danger/35 bg-danger/10 p-3 flex items-start gap-2 text-xs text-danger"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-rule">
                <Button variant="ghost" onClick={resetAndClose} disabled={loading}>
                  Cancel
                </Button>
                <Button
                  onClick={() => void handleGenerate()}
                  disabled={
                    loading ||
                    (mode === 'discover'
                      ? !roles.trim() && !priorities.trim() && !friction.trim()
                      : !customPrompt.trim())
                  }
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Designing setup…
                    </>
                  ) : (
                    <>
                      Generate recommendation
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </Button>
              </div>
            </motion.div>
          )}

          {stage === 'review' && proposal && (
            <motion.div
              key="arch-review"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              className="mt-4 space-y-4"
            >
              <div className="rounded-2xl bg-invert text-invert-ink p-4 space-y-1.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-invert-muted">
                  Proposed pace · {proposal.pace === 'simple' ? 'Calm & Focused' : 'Full Environment'}
                </p>
                <p className="text-sm leading-relaxed">{proposal.summary}</p>
              </div>

              <div className="space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  Capabilities ({proposal.recommendedCapabilities.length} enabled)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CAPABILITY_CATALOG.map((cap) => {
                    const enabled = proposal.recommendedCapabilities.includes(cap.id);
                    const reason = proposal.reasoning.find((r) => r.capability === cap.id)?.reason;
                    return (
                      <div
                        key={cap.id}
                        className={cn(
                          'rounded-2xl border p-3 text-left',
                          enabled
                            ? 'bg-canvas border-rule-strong text-ink'
                            : 'bg-surface border-rule text-ink-muted opacity-65'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">{cap.label}</span>
                          <span className="font-mono text-[10px] uppercase">
                            {enabled ? 'Include' : 'Off'}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-snug">
                          {reason || cap.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  Overview sections
                </p>
                <p className="text-xs text-ink-secondary">
                  {OVERVIEW_SECTION_CATALOG.filter((s) =>
                    proposal.recommendedOverviewSections.includes(s.id)
                  )
                    .map((s) => s.label)
                    .join(' · ')}
                </p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-rule">
                <Button variant="ghost" onClick={() => setStage('form')}>
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Refine answers
                </Button>
                <Button onClick={handleConfirmBuild}>
                  <Check className="w-3.5 h-3.5" />
                  Apply this environment
                </Button>
              </div>
            </motion.div>
          )}

          {stage === 'done' && proposal && (
            <motion.div
              key="arch-done"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              className="mt-4 space-y-4"
            >
              <div className="rounded-2xl bg-canvas border border-rule p-4 space-y-2">
                <p className="text-xs text-ink-secondary leading-relaxed">
                  You can revisit the Environment Architect anytime from <strong>FORMA AI</strong> or <strong>Settings</strong> as your life changes.
                </p>
              </div>

              {proposal.suggestedFirstCapture && onCaptureSuggested && (
                <div className="rounded-2xl border border-rule-strong bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                      Optional first capture
                    </p>
                    <p className="text-xs font-medium text-ink truncate mt-0.5">
                      {proposal.suggestedFirstCapture}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={capturedFirst ? 'outline' : 'default'}
                    disabled={capturedFirst || capturingFirst}
                    onClick={() => void handleCaptureFirst()}
                  >
                    {capturedFirst ? 'Captured' : capturingFirst ? 'Saving…' : 'Capture to Inbox'}
                  </Button>
                </div>
              )}

              <div className="flex justify-end pt-3 border-t border-rule">
                <Button onClick={resetAndClose}>Go to my workspace</Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
