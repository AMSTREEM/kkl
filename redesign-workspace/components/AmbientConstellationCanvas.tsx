import React, { useEffect, useRef } from 'react';
import { isReducedMotionActive } from '../utils/motionConfig';

interface MicroPoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  depth: number;
  isBrass: boolean;
}

function readTokenColor(varName: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const raw = window.getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return raw || fallback;
}

function parseHexToRgb(color: string): [number, number, number] {
  const hex = color.replace('#', '').trim();
  if (hex.length === 3) {
    const r = parseInt(hex[0] + hex[0], 16);
    const g = parseInt(hex[1] + hex[1], 16);
    const b = parseInt(hex[2] + hex[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  if (hex.length === 6) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return [196, 169, 98];
}

export const AmbientConstellationCanvas: React.FC<{ className?: string }> = ({
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let targetPx = 0;
    let targetPy = 0;
    let smoothPx = 0;
    let smoothPy = 0;

    const points: MicroPoint[] = [];
    const COUNT = 34;

    const initPoints = (w: number, h: number) => {
      points.length = 0;
      for (let i = 0; i < COUNT; i += 1) {
        // Deterministic-looking calibrated distribution using golden-ratio steps
        const seedX = ((i * 0.61803398875) % 1) * w;
        const seedY = (((i * 0.38196601125) + 0.17) % 1) * h;
        const angle = (i * 2.399963) % (Math.PI * 2);
        const speed = 0.045 + (i % 4) * 0.015;
        points.push({
          x: seedX,
          y: seedY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: i % 5 === 0 ? 1.35 : 0.9,
          alpha: i % 5 === 0 ? 0.18 : 0.12,
          depth: 0.4 + (i % 3) * 0.35,
          isBrass: i % 4 === 0,
        });
      }
    };

    const resize = () => {
      const parent = canvas.parentElement;
      const rect = parent ? parent.getBoundingClientRect() : canvas.getBoundingClientRect();
      width = Math.max(320, Math.floor(rect.width || window.innerWidth));
      height = Math.max(320, Math.floor(rect.height || window.innerHeight));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      if (points.length === 0) initPoints(width, height);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (width === 0 || height === 0) return;
      const nx = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      targetPx = nx * 14;
      targetPy = ny * 10;
    };

    const onPointerLeave = () => {
      targetPx = 0;
      targetPy = 0;
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });

    let accentRgb = parseHexToRgb(readTokenColor('--accent-primary', '#C4A962'));
    let mutedRgb = parseHexToRgb(readTokenColor('--text-muted', '#8C8881'));
    let frameCount = 0;

    const drawFrame = (animateMotion: boolean) => {
      frameCount += 1;
      if (frameCount % 90 === 0) {
        accentRgb = parseHexToRgb(readTokenColor('--accent-primary', '#C4A962'));
        mutedRgb = parseHexToRgb(readTokenColor('--text-muted', '#8C8881'));
      }

      if (animateMotion) {
        smoothPx += (targetPx - smoothPx) * 0.04;
        smoothPy += (targetPy - smoothPy) * 0.04;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const projected: Array<{ x: number; y: number; pt: MicroPoint }> = [];

      for (let i = 0; i < points.length; i += 1) {
        const pt = points[i];
        if (animateMotion) {
          pt.x += pt.vx;
          pt.y += pt.vy;
          if (pt.x < -20) pt.x = width + 20;
          if (pt.x > width + 20) pt.x = -20;
          if (pt.y < -20) pt.y = height + 20;
          if (pt.y > height + 20) pt.y = -20;
        }
        projected.push({
          x: pt.x + smoothPx * pt.depth,
          y: pt.y + smoothPy * pt.depth,
          pt,
        });
      }

      // Whisper-quiet 0.6px constellation filaments between close neighboring micro-points
      ctx.lineWidth = 0.6;
      const linkDistSq = 128 * 128;
      for (let i = 0; i < projected.length; i += 1) {
        for (let j = i + 1; j < projected.length; j += 1) {
          const a = projected[i];
          const b = projected[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < linkDistSq) {
            const strength = (1 - d2 / linkDistSq) * 0.075;
            const rgb = a.pt.isBrass || b.pt.isBrass ? accentRgb : mutedRgb;
            ctx.strokeStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${strength.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Machined micro-points (max opacity 0.18) and tiny calibration crosshairs on anchor points
      for (let i = 0; i < projected.length; i += 1) {
        const { x, y, pt } = projected[i];
        const rgb = pt.isBrass ? accentRgb : mutedRgb;
        ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${pt.alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, pt.r, 0, Math.PI * 2);
        ctx.fill();

        if (i % 7 === 0) {
          ctx.strokeStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.11)`;
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(x - 3.5, y);
          ctx.lineTo(x + 3.5, y);
          ctx.moveTo(x, y - 3.5);
          ctx.lineTo(x, y + 3.5);
          ctx.stroke();
        }
      }
    };

    const tick = () => {
      const reduced = isReducedMotionActive();
      drawFrame(!reduced);
      if (!reduced) {
        animId = window.requestAnimationFrame(tick);
      }
    };

    if (isReducedMotionActive()) {
      drawFrame(false);
    } else {
      animId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (animId) window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 opacity-90 ${className}`}
    />
  );
};
