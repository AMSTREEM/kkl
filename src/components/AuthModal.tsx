import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ShieldCheck, X } from 'lucide-react';
import { FormaMark } from './FormaMark';
import { MOTION_EASE, MOTION_SPRING } from './MotionPrimitives';

interface AuthModalProps {
  open: boolean;
  signingIn: boolean;
  error: string | null;
  onClose: () => void;
  onGoogleSignIn: () => void;
  onEnterPreview: () => void;
}

export function AuthModal({
  open,
  signingIn,
  error,
  onClose,
  onGoogleSignIn,
  onEnterPreview,
}: AuthModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: MOTION_EASE }}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={MOTION_SPRING}
            role="dialog"
            aria-modal="true"
            aria-labelledby="forma-auth-title"
            className="w-full max-w-md bg-surface border border-rule-strong rounded-[28px] p-7 md:p-8 shadow-2xl"
            style={{ backgroundImage: 'var(--forma-hero-ambient)' }}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2 text-ink">
                <FormaMark className="w-[18px] h-[18px] text-accent" />
                <span className="font-display text-sm font-semibold tracking-[0.06em]">
                  FORMA
                </span>
                <span className="font-mono text-[10px] text-ink-muted tracking-[0.08em] uppercase">
                  by Amstreem
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close sign-in dialog"
                className="h-11 w-11 sm:h-9 sm:w-9 rounded-full text-ink-muted hover:text-ink hover:bg-surface-muted inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h2
              id="forma-auth-title"
              className="mt-6 font-display text-2xl font-semibold tracking-[-0.025em] text-ink"
            >
              Enter your workspace
            </h2>
            <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
              Sign in with Google to sync your tasks, habits, projects, courses, clients, ledger, vault, and calendar privately in the cloud.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 px-4 py-3 text-xs text-ink bg-surface-muted border border-rule-strong rounded-2xl"
              >
                {error}
              </div>
            )}

            <div className="mt-6 space-y-3">
              <motion.button
                type="button"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.975 }}
                onClick={onGoogleSignIn}
                disabled={signingIn}
                className="w-full min-h-[46px] py-3 px-5 text-sm font-medium bg-accent text-accent-ink forma-cta-glow rounded-full hover:bg-accent-hover disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{signingIn ? 'Signing in…' : 'Continue with Google'}</span>
                {!signingIn && <ArrowRight className="w-4 h-4" />}
              </motion.button>

              <div className="relative py-2 flex items-center gap-3">
                <span className="flex-1 h-px bg-rule" />
                <span className="text-[11px] font-mono text-ink-muted">or</span>
                <span className="flex-1 h-px bg-rule" />
              </div>

              <motion.button
                type="button"
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.975 }}
                onClick={() => {
                  onClose();
                  onEnterPreview();
                }}
                className="w-full min-h-[46px] py-3 px-5 text-sm font-medium bg-canvas border border-rule-strong text-ink hover:bg-surface-muted rounded-full transition-colors cursor-pointer"
              >
                Explore local preview workspace
              </motion.button>
            </div>

            <div className="mt-6 pt-4 border-t border-rule flex items-start gap-2.5 text-xs text-ink-muted leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-ink-muted shrink-0 mt-0.5" />
              <span>
                Cloud records are strictly scoped to your account UID. Local preview saves solely in this browser with example Folios.
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
