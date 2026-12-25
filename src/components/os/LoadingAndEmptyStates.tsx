import React, { useEffect, useRef } from 'react';
import { animate, stagger } from 'animejs';
import { CloudOff, RefreshCw, Sparkles, X, ArrowRight } from 'lucide-react';
import { FormaMark } from '../FormaMark';
import { ANIME_EASE, prefersReducedMotion } from '../../lib/animeMotion';

export function PendingSyncBanner({
  syncing,
  onRetry,
}: {
  syncing?: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="status"
      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-rule bg-surface px-4 py-3 text-sm"
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <CloudOff size={16} strokeWidth={1.75} className="text-ink-muted shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-ink font-medium leading-snug">
            Environment saved on this device
          </p>
          <p className="text-xs text-ink-secondary leading-relaxed mt-0.5">
            Cloud sync is waiting to complete. Retry anytime — nothing has been lost.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onRetry}
        disabled={syncing}
        className="min-h-[40px] shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-rule bg-canvas px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted transition-colors disabled:opacity-60 cursor-pointer"
      >
        <RefreshCw size={13} strokeWidth={1.75} className={syncing ? 'animate-spin' : ''} aria-hidden="true" />
        {syncing ? 'Retrying…' : 'Retry sync'}
      </button>
    </div>
  );
}

export function TourInviteBanner({
  onStartTour,
  onDismiss,
}: {
  onStartTour: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-accent/25 bg-surface px-4 sm:px-5 py-3.5">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink leading-snug">
            Your workspace is ready — want a quick 1-minute tour?
          </p>
          <p className="text-xs text-ink-secondary leading-relaxed mt-0.5">
            Tailored strictly to the areas you chose. Skip anytime.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onStartTour}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-accent-ink hover:bg-accent-hover transition-colors cursor-pointer"
        >
          Take tour
          <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss tour invitation"
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-rule text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
        >
          <X size={15} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function PersonalSetupBanner({
  onStartSetup,
  onDismiss,
}: {
  onStartSetup: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-rule bg-surface px-4 sm:px-5 py-3.5">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-canvas border border-rule text-ink">
          <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink leading-snug">
            Want FORMA tailored to your week?
          </p>
          <p className="text-xs text-ink-secondary leading-relaxed mt-0.5">
            Take two quiet minutes to show or hide areas, or start right here at your own pace.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onStartSetup}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-medium text-accent-ink hover:bg-accent-hover transition-colors cursor-pointer"
        >
          Personalise
          <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss setup invitation"
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-rule text-ink-secondary hover:text-ink hover:bg-canvas transition-colors cursor-pointer"
        >
          <X size={15} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function WorkspaceSkeleton() {
  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-2xl space-y-6 animate-pulse" aria-busy="true" aria-label="Loading workspace">
        <div className="flex items-center justify-between">
          <div className="h-5 w-24 rounded bg-surface-muted" />
          <div className="h-8 w-20 rounded-lg bg-surface-muted" />
        </div>
        <div className="h-10 w-64 rounded-lg bg-surface-muted" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="h-28 rounded-2xl border border-rule bg-surface" />
          <div className="h-28 rounded-2xl border border-rule bg-surface" />
        </div>
        <div className="h-44 rounded-2xl border border-rule bg-surface" />
      </div>
    </div>
  );
}

const FORMA_LETTERS = ['F', 'O', 'R', 'M', 'A'] as const;

export function BootSplashScreen({ isDark = true }: { isDark?: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const shuttleRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const shuttle = shuttleRef.current;
    const halo = haloRef.current;
    if (!root || prefersReducedMotion()) return;

    const letters = Array.from(root.querySelectorAll<HTMLElement>('[data-boot-letter]'));
    const statusEl = root.querySelector<HTMLElement>('[data-boot-status]');
    const markFrame = root.querySelector<HTMLElement>('[data-boot-mark]');

    const markAnim = markFrame
      ? animate(markFrame, {
          opacity: [0, 1],
          scale: [0.9, 1],
          duration: 520,
          ease: ANIME_EASE.outExpo,
        })
      : null;

    const lettersAnim = letters.length
      ? animate(letters, {
          translateY: ['115%', '0%'],
          opacity: [0, 1],
          duration: 540,
          delay: stagger(55, { start: 110 }),
          ease: ANIME_EASE.outExpo,
        })
      : null;

    const statusAnim = statusEl
      ? animate(statusEl, {
          opacity: [0, 1],
          translateY: [5, 0],
          duration: 460,
          delay: 320,
          ease: ANIME_EASE.outQuart,
        })
      : null;

    const haloAnim = halo
      ? animate(halo, {
          scale: [0.96, 1.06],
          opacity: [0.35, 0.7],
          duration: 1800,
          loop: true,
          alternate: true,
          ease: ANIME_EASE.inOutQuad,
        })
      : null;

    const shuttleAnim = shuttle
      ? animate(shuttle, {
          translateX: ['-56px', '160px'],
          duration: 1300,
          loop: true,
          alternate: true,
          ease: ANIME_EASE.inOutQuad,
        })
      : null;

    return () => {
      markAnim?.cancel();
      lettersAnim?.cancel();
      statusAnim?.cancel();
      haloAnim?.cancel();
      shuttleAnim?.cancel();
    };
  }, []);

  return (
    <div
      ref={rootRef}
      role="status"
      aria-live="polite"
      className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6 select-none"
    >
      <div className="flex flex-col items-center text-center gap-4">
        <div className="relative flex items-center justify-center">
          <div
            ref={haloRef}
            aria-hidden="true"
            className="pointer-events-none absolute -inset-2 rounded-[22px] border border-rule/70 opacity-45"
          />
          <div
            data-boot-mark=""
            className="relative flex items-center justify-center w-14 h-14 rounded-2xl border border-rule bg-surface shadow-sm"
          >
            <FormaMark variant="chrome" isDark={isDark} className="w-7 h-7" />
          </div>
        </div>

        <div className="space-y-2">
          <p
            aria-label="FORMA"
            className="font-display text-2xl font-semibold tracking-[0.14em] text-ink inline-flex items-center justify-center pl-[0.14em]"
          >
            {FORMA_LETTERS.map((ch, idx) => (
              <span key={`${ch}-${idx}`} className="inline-block overflow-hidden leading-tight">
                <span data-boot-letter="" className="inline-block">
                  {ch}
                </span>
              </span>
            ))}
          </p>
          <p data-boot-status="" className="text-xs font-mono text-ink-muted">
            Loading personal operating environment…
          </p>
        </div>

        <div
          aria-hidden="true"
          className="w-40 h-[2px] rounded-full bg-rule/80 overflow-hidden mt-0.5"
        >
          <div
            ref={shuttleRef}
            className="w-14 h-full rounded-full bg-ink/75"
          />
        </div>
      </div>
    </div>
  );
}

