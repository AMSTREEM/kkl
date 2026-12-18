import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Maximize2, Minimize2, RotateCcw, X } from 'lucide-react';
import { dispatchCanvasRipple } from './AmbientConstellationCanvas';
import { isReducedMotionActive } from '../utils/motionConfig';

export const SHOCKWAVE_EVENT = 'oryn:shockwave';

export interface ShockwavePayload {
  x: number;
  y: number;
  color?: string;
  count?: number;
  tone?: 'accent' | 'success' | 'danger' | 'neutral';
}

export function dispatchShockwave(payload: ShockwavePayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ShockwavePayload>(SHOCKWAVE_EVENT, { detail: payload }));
  dispatchCanvasRipple({
    x: payload.x,
    y: payload.y,
    tone:
      payload.tone === 'success'
        ? 'sage'
        : payload.tone === 'accent'
          ? 'amber'
          : 'ivory',
  });
}

export function dispatchShockwaveFromElement(
  el: HTMLElement | SVGElement | null | undefined,
  options: Omit<ShockwavePayload, 'x' | 'y'> = {},
): void {
  if (typeof window === 'undefined') return;
  if (!el) {
    dispatchShockwave({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
      ...options,
    });
    return;
  }
  const rect = el.getBoundingClientRect();
  dispatchShockwave({
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    ...options,
  });
}

interface BurstParticle {
  id: string;
  angle: number;
  distance: number;
  size: number;
  delay: number;
}

interface ActiveShockwave {
  id: string;
  x: number;
  y: number;
  color: string;
  particles: BurstParticle[];
}

export const ShockwaveBurstOverlay: React.FC = () => {
  const [bursts, setBursts] = useState<ActiveShockwave[]>([]);

  useEffect(() => {
    const onBurst = (event: Event) => {
      if (isReducedMotionActive()) return;
      const custom = event as CustomEvent<ShockwavePayload>;
      const detail = custom.detail;
      if (!detail) return;
      const id = `sw-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const count = Math.min(20, Math.max(8, detail.count ?? 14));
      const color =
        detail.color ??
        (detail.tone === 'success'
          ? 'var(--semantic-success)'
          : detail.tone === 'danger'
            ? 'var(--semantic-danger)'
            : 'var(--accent-primary)');

      const particles: BurstParticle[] = Array.from({ length: count }, (_, idx) => {
        const angle = (idx / count) * Math.PI * 2 + (idx % 2 === 0 ? 0.14 : -0.14);
        const distance = 36 + ((idx * 17) % 58);
        const size = 2 + (idx % 3);
        return {
          id: `${id}-p-${idx}`,
          angle,
          distance,
          size,
          delay: (idx % 4) * 0.018,
        };
      });

      setBursts((prev) => [...prev.slice(-5), { id, x: detail.x, y: detail.y, color, particles }]);
      window.setTimeout(() => {
        setBursts((prev) => prev.filter((item) => item.id !== id));
      }, 900);
    };

    window.addEventListener(SHOCKWAVE_EVENT, onBurst);
    return () => window.removeEventListener(SHOCKWAVE_EVENT, onBurst);
  }, []);

  if (bursts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[90] overflow-hidden" aria-hidden="true">
      {bursts.map((burst) => (
        <div
          key={burst.id}
          className="absolute"
          style={{ left: burst.x, top: burst.y, transform: 'translate(-50%, -50%)' }}
        >
          <span
            className="oryn-shockwave-ring absolute left-1/2 top-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full border"
            style={{ borderColor: burst.color }}
          />
          <span
            className="oryn-shockwave-ring-secondary absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border"
            style={{ borderColor: burst.color }}
          />
          {burst.particles.map((particle) => {
            const tx = Math.cos(particle.angle) * particle.distance;
            const ty = Math.sin(particle.angle) * particle.distance;
            return (
              <motion.span
                key={particle.id}
                initial={{ x: 0, y: 0, scale: 1.2, opacity: 0.95 }}
                animate={{ x: tx, y: ty, scale: 0.1, opacity: 0 }}
                transition={{
                  duration: 0.72,
                  delay: particle.delay,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="absolute left-1/2 top-1/2 rounded-full"
                style={{
                  width: particle.size,
                  height: particle.size,
                  marginLeft: -particle.size / 2,
                  marginTop: -particle.size / 2,
                  backgroundColor: burst.color,
                  boxShadow: `0 0 10px ${burst.color}`,
                }}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
};

export interface PhysicsBodySeed {
  id: string;
  anchorX: number;
  anchorY: number;
  radius?: number;
  orbitRadius?: number;
  orbitSpeed?: number;
  phase?: number;
  mass?: number;
}

export interface PhysicsBodyState {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  anchorX: number;
  anchorY: number;
  radius: number;
  orbitRadius: number;
  orbitSpeed: number;
  phase: number;
  mass: number;
  pinned: boolean;
}

interface UseSpatialPhysicsOptions {
  bodies: PhysicsBodySeed[];
  width: number;
  height: number;
  attractCursor?: boolean;
  magneticRadius?: number;
  magneticForce?: number;
  springStiffness?: number;
  damping?: number;
  driftAmplitude?: number;
  collide?: boolean;
  paused?: boolean;
}

export function useSpatialPhysics({
  bodies,
  width,
  height,
  attractCursor = true,
  magneticRadius = 175,
  magneticForce = 0.045,
  springStiffness = 0.055,
  damping = 0.86,
  driftAmplitude = 8,
  collide = true,
  paused = false,
}: UseSpatialPhysicsOptions) {
  const statesRef = useRef<Map<string, PhysicsBodyState>>(new Map());
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: width / 2,
    y: height / 2,
    active: false,
  });
  const [positions, setPositions] = useState<Record<string, { x: number; y: number; vx: number; vy: number }>>({});

  useEffect(() => {
    const map = statesRef.current;
    const incomingIds = new Set(bodies.map((b) => b.id));
    for (const existingId of map.keys()) {
      if (!incomingIds.has(existingId)) {
        map.delete(existingId);
      }
    }
    bodies.forEach((seed, index) => {
      const existing = map.get(seed.id);
      if (existing) {
        existing.anchorX = seed.anchorX;
        existing.anchorY = seed.anchorY;
        existing.radius = seed.radius ?? existing.radius;
        existing.orbitRadius = seed.orbitRadius ?? existing.orbitRadius;
        existing.orbitSpeed = seed.orbitSpeed ?? existing.orbitSpeed;
        existing.mass = seed.mass ?? existing.mass;
      } else {
        map.set(seed.id, {
          id: seed.id,
          x: seed.anchorX,
          y: seed.anchorY,
          vx: 0,
          vy: 0,
          anchorX: seed.anchorX,
          anchorY: seed.anchorY,
          radius: seed.radius ?? 22,
          orbitRadius: seed.orbitRadius ?? driftAmplitude,
          orbitSpeed: seed.orbitSpeed ?? 0.55 + (index % 5) * 0.14,
          phase: seed.phase ?? index * 1.37,
          mass: seed.mass ?? 1,
          pinned: false,
        });
      }
    });
  }, [bodies, driftAmplitude]);

  useEffect(() => {
    const reduced = isReducedMotionActive();
    if (reduced || paused) {
      const snap: Record<string, { x: number; y: number; vx: number; vy: number }> = {};
      statesRef.current.forEach((body, id) => {
        if (!body.pinned) {
          body.x = body.anchorX;
          body.y = body.anchorY;
          body.vx = 0;
          body.vy = 0;
        }
        snap[id] = { x: body.x, y: body.y, vx: 0, vy: 0 };
      });
      const rafSnap = window.requestAnimationFrame(() => setPositions(snap));
      return () => window.cancelAnimationFrame(rafSnap);
    }

    let rafId = 0;
    let frameCount = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = (now - startTime) / 1000;
      const list = Array.from(statesRef.current.values());

      for (let i = 0; i < list.length; i++) {
        const body = list[i];
        if (body.pinned) continue;

        const targetX =
          body.anchorX + Math.cos(t * body.orbitSpeed + body.phase) * body.orbitRadius;
        const targetY =
          body.anchorY + Math.sin(t * body.orbitSpeed * 0.88 + body.phase * 1.1) * body.orbitRadius * 0.78;

        const dx = targetX - body.x;
        const dy = targetY - body.y;
        body.vx += dx * springStiffness;
        body.vy += dy * springStiffness;

        if (attractCursor && pointerRef.current.active) {
          const pdx = pointerRef.current.x - body.x;
          const pdy = pointerRef.current.y - body.y;
          const dist = Math.hypot(pdx, pdy);
          if (dist > 8 && dist < magneticRadius) {
            const pull = ((1 - dist / magneticRadius) * magneticForce) / body.mass;
            body.vx += (pdx / dist) * pull * 16;
            body.vy += (pdy / dist) * pull * 16;
          }
        }
      }

      if (collide && list.length > 1 && list.length <= 48) {
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) {
            const a = list[i];
            const b = list[j];
            if (a.pinned && b.pinned) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDist = a.radius + b.radius + 10;
            const dist = Math.hypot(dx, dy);
            if (dist > 0.01 && dist < minDist) {
              const overlap = (minDist - dist) * 0.08;
              const nx = dx / dist;
              const ny = dy / dist;
              if (!a.pinned) {
                a.vx -= nx * overlap;
                a.vy -= ny * overlap;
              }
              if (!b.pinned) {
                b.vx += nx * overlap;
                b.vy += ny * overlap;
              }
            }
          }
        }
      }

      const nextSnapshot: Record<string, { x: number; y: number; vx: number; vy: number }> = {};
      const pad = 28;

      for (let i = 0; i < list.length; i++) {
        const body = list[i];
        if (!body.pinned) {
          body.vx *= damping;
          body.vy *= damping;
          body.x += body.vx;
          body.y += body.vy;

          if (width > pad * 2) {
            if (body.x < pad) {
              body.x = pad;
              body.vx *= -0.45;
            } else if (body.x > width - pad) {
              body.x = width - pad;
              body.vx *= -0.45;
            }
          }
          if (height > pad * 2) {
            if (body.y < pad) {
              body.y = pad;
              body.vy *= -0.45;
            } else if (body.y > height - pad) {
              body.y = height - pad;
              body.vy *= -0.45;
            }
          }
        }

        nextSnapshot[body.id] = {
          x: body.x,
          y: body.y,
          vx: body.vx,
          vy: body.vy,
        };
      }

      frameCount += 1;
      if (frameCount % 1 === 0) {
        setPositions(nextSnapshot);
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    attractCursor,
    collide,
    damping,
    height,
    magneticForce,
    magneticRadius,
    paused,
    springStiffness,
    width,
  ]);

  const setPointer = useCallback((x: number, y: number, active: boolean) => {
    pointerRef.current = { x, y, active };
  }, []);

  const pinBody = useCallback((id: string, x: number, y: number) => {
    const body = statesRef.current.get(id);
    if (!body) return;
    body.pinned = true;
    body.x = x;
    body.y = y;
    body.vx = 0;
    body.vy = 0;
    setPositions((prev) => ({
      ...prev,
      [id]: { x, y, vx: 0, vy: 0 },
    }));
  }, []);

  const releaseBody = useCallback((id: string, vx = 0, vy = 0, nextAnchor?: { x: number; y: number }) => {
    const body = statesRef.current.get(id);
    if (!body) return;
    body.pinned = false;
    body.vx = vx;
    body.vy = vy;
    if (nextAnchor) {
      body.anchorX = nextAnchor.x;
      body.anchorY = nextAnchor.y;
    }
  }, []);

  const impulseAll = useCallback((cx: number, cy: number, strength = 14) => {
    statesRef.current.forEach((body) => {
      if (body.pinned) return;
      const dx = body.x - cx;
      const dy = body.y - cy;
      const dist = Math.max(24, Math.hypot(dx, dy));
      body.vx += (dx / dist) * strength;
      body.vy += (dy / dist) * strength;
    });
  }, []);

  return {
    positions,
    setPointer,
    pinBody,
    releaseBody,
    impulseAll,
  };
}

export interface RadialRingAction {
  id: string;
  label: string;
  icon: React.ReactNode;
  tone?: 'default' | 'accent' | 'success' | 'danger';
  onSelect: () => void;
}

export const RadialActionRing: React.FC<{
  open: boolean;
  x: number;
  y: number;
  title?: string;
  subtitle?: string;
  actions: RadialRingAction[];
  onClose: () => void;
}> = ({ open, x, y, title, subtitle, actions, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const radius = 74;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[75]" onClick={onClose}>
          <motion.div
            initial={{ opacity: 0, scale: 0.72 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.78 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            style={{ left: x, top: y }}
            className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-auto"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative h-[196px] w-[196px]">
              {/* Orbit halo ring */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 rounded-full border border-[rgba(255,248,238,0.12)] bg-[rgba(8,8,12,0.52)] backdrop-blur-xl shadow-[0_0_48px_rgba(0,0,0,0.65)]"
              />
              {/* Center label + close */}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close radial quick actions"
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full bg-[rgba(16,16,22,0.88)] px-2 text-center backdrop-blur-xl shadow-[0_0_24px_rgba(0,0,0,0.6)] hover:bg-[rgba(28,28,36,0.92)] transition-colors cursor-pointer"
              >
                {title ? (
                  <>
                    <span className="line-clamp-2 text-[10.5px] font-medium leading-tight text-[var(--text-primary)]">
                      {title}
                    </span>
                    {subtitle && (
                      <span className="mt-0.5 truncate max-w-full font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                        {subtitle}
                      </span>
                    )}
                  </>
                ) : (
                  <X className="h-4 w-4 text-[var(--text-muted)]" />
                )}
              </button>

              {actions.map((action, index) => {
                const angle =
                  -Math.PI / 2 + (index / Math.max(1, actions.length)) * Math.PI * 2;
                const ax = 98 + Math.cos(angle) * radius;
                const ay = 98 + Math.sin(angle) * radius;
                const toneCls =
                  action.tone === 'success'
                    ? 'text-[var(--semantic-success)] hover:bg-[var(--semantic-success-soft)]'
                    : action.tone === 'danger'
                      ? 'text-[var(--semantic-danger)] hover:bg-[var(--semantic-danger-soft)]'
                      : action.tone === 'accent'
                        ? 'text-[var(--accent-primary)] hover:bg-[var(--accent-primary-soft)]'
                        : 'text-[var(--text-primary)] hover:bg-[rgba(255,248,238,0.1)]';

                return (
                  <motion.button
                    key={action.id}
                    type="button"
                    initial={{ opacity: 0, scale: 0.4, x: 98 - ax, y: 98 - ay }}
                    animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                    transition={{
                      type: 'spring',
                      stiffness: 440,
                      damping: 26,
                      delay: index * 0.03,
                    }}
                    whileHover={{ scale: 1.14 }}
                    whileTap={{ scale: 0.92 }}
                    onClick={() => {
                      action.onSelect();
                      onClose();
                    }}
                    style={{ left: ax, top: ay }}
                    aria-label={action.label}
                    title={action.label}
                    className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 cursor-pointer`}
                  >
                    <span
                      className={`grid h-10 w-10 place-items-center rounded-full bg-[rgba(14,14,20,0.88)] backdrop-blur-xl shadow-[0_8px_24px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,248,238,0.12)] transition-colors ${toneCls}`}
                    >
                      {action.icon}
                    </span>
                    <span className="rounded-full bg-[rgba(8,8,12,0.84)] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)] backdrop-blur-md whitespace-nowrap">
                      {action.label}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export const GlassHudDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  badge?: string;
  widthClassName?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}> = ({
  open,
  onClose,
  title,
  subtitle,
  badge,
  widthClassName = 'max-w-[440px]',
  headerActions,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex justify-end pointer-events-none">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="pointer-events-auto fixed inset-0 bg-[rgba(4,4,7,0.45)] backdrop-blur-[2px]"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ x: 48, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 48, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className={`pointer-events-auto relative z-10 m-3 sm:m-5 flex w-full ${widthClassName} flex-col overflow-hidden rounded-[18px] bg-[rgba(12,12,18,0.78)] backdrop-blur-2xl shadow-[0_32px_90px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,248,238,0.08)]`}
          >
            <header className="flex items-start justify-between gap-3 px-6 pt-5 pb-4">
              <div className="min-w-0">
                {badge && (
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                    {badge}
                  </p>
                )}
                <h2 className="mt-1 truncate text-[17px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">{subtitle}</p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {headerActions}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={`Close ${title}`}
                  className="grid h-8 w-8 place-items-center rounded-full bg-[rgba(255,248,238,0.05)] text-[var(--text-muted)] hover:bg-[rgba(255,248,238,0.12)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>
            <div className="flex-1 overflow-y-auto px-6 pb-6 space-y-5">{children}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};

export const SpatialViewportStage: React.FC<{
  children: (ctx: {
    width: number;
    height: number;
    zoom: number;
    pan: { x: number; y: number };
    resetTransform: () => void;
  }) => React.ReactNode;
  minHeight?: number;
  className?: string;
  enablePanZoom?: boolean;
  topLeftHud?: React.ReactNode;
  topRightHud?: React.ReactNode;
  bottomHud?: React.ReactNode;
  ariaLabel?: string;
}> = ({
  children,
  minHeight = 560,
  className = '',
  enablePanZoom = true,
  topLeftHud,
  topRightHud,
  bottomHud,
  ariaLabel = 'Spatial workspace canvas',
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 1120, height: minHeight });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panStateRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    const node = hostRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 120) {
        setSize({
          width: Math.round(rect.width),
          height: Math.max(minHeight, Math.round(rect.height)),
        });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [minHeight]);

  const resetTransform = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!enablePanZoom || !event.ctrlKey && !event.metaKey && !event.shiftKey) return;
    event.preventDefault();
    const delta = event.deltaY > 0 ? -0.08 : 0.08;
    setZoom((prev) => Math.min(1.8, Math.max(0.62, Number((prev + delta).toFixed(2)))));
  };

  const stageContext = useMemo(
    () => ({
      width: size.width,
      height: size.height,
      zoom,
      pan,
      resetTransform,
    }),
    [pan, resetTransform, size.height, size.width, zoom],
  );

  return (
    <section
      ref={hostRef}
      aria-label={ariaLabel}
      onWheel={handleWheel}
      onPointerDown={(event) => {
        if (!enablePanZoom) return;
        const target = event.target as HTMLElement;
        if (target.closest('[data-spatial-interactive="true"], button, input, select, textarea, a')) {
          return;
        }
        panStateRef.current = {
          active: true,
          startX: event.clientX,
          startY: event.clientY,
          origX: pan.x,
          origY: pan.y,
        };
      }}
      onPointerMove={(event) => {
        if (!panStateRef.current.active) return;
        const dx = event.clientX - panStateRef.current.startX;
        const dy = event.clientY - panStateRef.current.startY;
        setPan({
          x: Math.max(-420, Math.min(420, panStateRef.current.origX + dx)),
          y: Math.max(-280, Math.min(280, panStateRef.current.origY + dy)),
        });
      }}
      onPointerUp={() => {
        panStateRef.current.active = false;
      }}
      onPointerCancel={() => {
        panStateRef.current.active = false;
      }}
      style={{ minHeight }}
      className={`relative w-full overflow-hidden select-none touch-pan-y ${className}`}
    >
      {/* Top Floating Glass HUD Strip */}
      {(topLeftHud || topRightHud || enablePanZoom) && (
        <div
          data-spatial-interactive="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-3 px-2 sm:px-4 pt-1"
        >
          <div className="pointer-events-auto flex flex-wrap items-center gap-2.5">
            {topLeftHud}
          </div>
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {topRightHud}
            {enablePanZoom && (
              <div className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[rgba(12,12,18,0.68)] px-2 py-1 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.06)]">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.62, Number((z - 0.12).toFixed(2))))}
                  aria-label="Zoom out spatial canvas"
                  className="grid h-6 w-6 place-items-center rounded-full text-[var(--text-muted)] hover:bg-[rgba(255,248,238,0.08)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Minimize2 className="h-3 w-3" />
                </button>
                <span className="min-w-[36px] text-center font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.12).toFixed(2))))}
                  aria-label="Zoom in spatial canvas"
                  className="grid h-6 w-6 place-items-center rounded-full text-[var(--text-muted)] hover:bg-[rgba(255,248,238,0.08)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Maximize2 className="h-3 w-3" />
                </button>
                {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
                  <button
                    type="button"
                    onClick={resetTransform}
                    aria-label="Reset spatial camera"
                    className="grid h-6 w-6 place-items-center rounded-full text-[var(--accent-primary)] hover:bg-[rgba(255,248,238,0.08)] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Transformable Physics Canvas */}
      <div
        className="relative h-full w-full transition-transform duration-75 ease-out"
        style={{
          minHeight,
          transform: enablePanZoom
            ? `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`
            : undefined,
          transformOrigin: 'center center',
        }}
      >
        {children(stageContext)}
      </div>

      {/* Bottom Floating HUD */}
      {bottomHud && (
        <div
          data-spatial-interactive="true"
          className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3"
        >
          <div className="pointer-events-auto">{bottomHud}</div>
        </div>
      )}
    </section>
  );
};
