/**
 * The month as a machine, drawn flat on a 2D canvas. Layers, outside in:
 * day scale, status arcs, retainer hour ticks (half an hour each), meshing gear
 * train, hairspring and a dot display that changes with the chapter.
 */

export const INCLUDED_HOURS = 20;
export const MAX_HOURS = 25;
const LIMIT_TICKS = INCLUDED_HOURS * 2;

export interface MachinePose {
  /** 0 = face on, 1 = tipped into an isometric plate */
  tilt: number;
  /** 0 = one dial, 1 = layers separated into an exploded drawing */
  explode: number;
  /** 0 = light lines on black, 1 = ink on paper */
  draft: number;
  hours: number;
  /** Which centre display, fractional values morph between neighbours */
  screen: number;
}

const BLUE = '#3B82F6';
const AMBER = '#F5A524';
const RED = '#E5484D';
const GREEN = '#3DD68C';
const TAU = Math.PI * 2;
const GRID = 17;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const rgb = (a: number[], b: number[], t: number, alpha = 1) =>
  `rgba(${a.map((v, i) => Math.round(mix(v, b[i], t))).join(',')},${alpha})`;

/** Brightness (0..1) of the dot at (x, y), both in -1..1, for each centre display. */
function dot(screen: number, x: number, y: number, hours: number, time: number): number {
  const r = Math.hypot(x, y);
  switch (screen) {
    case 0: // idle ripple
      return 0.2 + 0.8 * Math.max(0, Math.sin(r * 9 - time * 2)) ** 3;
    case 1: // hours logged, filling from the bottom
      return (1 - y) / 2 < hours / INCLUDED_HOURS ? 1 : 0.12;
    case 2: {
      // burn line climbing towards the dashed limit
      const line = 0.62 - 1.2 * ((x + 1) / 2) ** 1.4;
      if (Math.abs(y - line) < 0.1) return 1;
      return Math.abs(y + 0.62) < 0.06 && Math.round((x + 1) * 8) % 2 === 0 ? 0.8 : 0.1;
    }
    case 3: {
      // approval tick
      const left = x >= -0.55 && x <= -0.12 && Math.abs(y - (x + 0.55) - 0.02) < 0.14;
      const right = x > -0.12 && x <= 0.6 && Math.abs(y - (0.45 - (x + 0.12))) < 0.14;
      return left || right ? 1 : 0.1;
    }
    default: {
      // receipt lines
      const row = Math.abs(((y + 1) * 4) % 1 - 0.5) < 0.2;
      return row && x > -0.6 && x < (y > 0.4 ? 0.15 : 0.55) ? 1 : 0.08;
    }
  }
}

export function createMonthMachine(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas unavailable');
  const ctx = context;
  let width = 0;
  let height = 0;
  let ratio = 1;

  const resize = () => {
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  };

  /** `reveal` runs 0..1 as the machine assembles; `turn` follows the scroll. */
  const render = (pose: MachinePose, turn: number, time: number, reveal: number) => {
    if (!width || !height) return;
    const { tilt, explode, draft, hours, screen } = pose;
    const ink = (alpha: number) => rgb([242, 239, 233], [20, 20, 26], draft, alpha);
    const unit = Math.min(width / 2.78, height / 2.78) / (1 + explode * 0.75);
    const cx = width / 2 - explode * width * 0.09;
    const cy = height / 2;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const px = (n: number) => n / unit; // screen pixels in layer units
    const circle = (r: number, style: string, w = 1, from = 0, to = TAU) => {
      ctx.beginPath();
      ctx.arc(0, 0, r, from, to);
      ctx.strokeStyle = style;
      ctx.lineWidth = px(w);
      ctx.stroke();
    };
    const spoke = (angle: number, r1: number, r2: number, style: string, w = 1) => {
      const s = Math.sin(angle);
      const c = -Math.cos(angle);
      ctx.beginPath();
      ctx.moveTo(s * r1, c * r1);
      ctx.lineTo(s * r2, c * r2);
      ctx.strokeStyle = style;
      ctx.lineWidth = px(w);
      ctx.stroke();
    };

    /** Draw one plate. `level` sets how far it travels when exploded. */
    const layer = (level: number, label: string, edge: number, draw: () => void) => {
      const y = cy + level * explode * unit * 0.66;
      ctx.save();
      ctx.translate(cx, y);
      ctx.scale(unit, unit * (1 - 0.6 * tilt));
      draw();
      ctx.restore();
      if (explode > 0.55) {
        const x = cx + edge * unit;
        ctx.globalAlpha = clamp((explode - 0.55) * 2.5);
        ctx.strokeStyle = ink(0.45);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(cx + unit * 1.32, y);
        ctx.stroke();
        ctx.fillStyle = ink(0.9);
        ctx.font = `${width < 500 ? 10 : 13}px "DM Sans", sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx + unit * 1.37, y);
        ctx.globalAlpha = 1;
      }
    };

    // 1. Day scale: fine ticks and the days of a month.
    layer(-2, 'Month', 1.22, () => {
      ctx.rotate(turn * 0.12);
      circle(1.22, ink(0.3));
      circle(1.13, ink(0.14));
      for (let i = 0; i < 248 * reveal; i++) {
        spoke((i / 248) * TAU, i % 8 === 0 ? 1.15 : 1.19, 1.22, ink(i % 8 === 0 ? 0.7 : 0.28));
      }
      ctx.fillStyle = ink(0.55);
      ctx.font = `${0.045}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let d = 0; d < 31; d++) {
        ctx.save();
        ctx.rotate((d / 31) * TAU);
        ctx.fillText(String(d + 1), 0, -1.095);
        ctx.restore();
      }
    });

    // 2. Status arcs, counter-rotating.
    layer(-1, 'Pipeline', 1.04, () => {
      ctx.rotate(-turn * 0.35 - time * 0.03);
      [BLUE, GREEN, AMBER, BLUE, GREEN].forEach((colour, i) => {
        const from = (i / 5) * TAU;
        circle(1.04, colour, 3, from, from + (TAU / 5 - 0.12) * reveal);
        circle(0.995, ink(0.18), 1, from + 0.3, from + 0.3 + (TAU / 9) * reveal);
      });
    });

    // 3. Retainer hours: the part that means something.
    layer(0, 'Hours', 0.96, () => {
      const lit = Math.round(hours * 2);
      const tone = lit > LIMIT_TICKS ? RED : hours >= INCLUDED_HOURS * 0.8 ? AMBER : BLUE;
      circle(0.96, ink(0.2));
      circle(0.78, ink(0.2));
      ctx.lineCap = 'round';
      for (let i = 0; i < LIMIT_TICKS * reveal; i++) {
        spoke((i / LIMIT_TICKS) * TAU, i % 10 === 0 ? 0.79 : 0.83, 0.93, i < lit ? tone : ink(0.14), Math.max(2, unit * 0.022));
      }
      for (let i = LIMIT_TICKS; i < lit; i++) {
        spoke((i / LIMIT_TICKS) * TAU, 1.26, 1.36, RED, Math.max(2, unit * 0.022));
      }
      // vernier caliper riding the latest entry
      const a = (hours / INCLUDED_HOURS) * TAU;
      spoke(a, 0.7, 1.0, tone, 2);
      circle(0.96, tone, 5, a - Math.PI / 2 - 0.05, a - Math.PI / 2 + 0.05);
    });

    // 4. Gear train. Equal tooth pitch, so speeds follow the tooth counts.
    const drive = turn * 1.4 + time * 0.12;
    const gear = (x: number, y: number, teeth: number, angle: number, style: string) => {
      const pitch = teeth * 0.0085;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      for (let i = 0; i <= teeth; i++) {
        const step = TAU / teeth;
        [[0, -0.014], [0.18, 0.014], [0.42, 0.014], [0.6, -0.014]].forEach(([at, d]) => {
          const a = (i + at) * step;
          ctx.lineTo(Math.cos(a) * (pitch + d), Math.sin(a) * (pitch + d));
        });
      }
      ctx.strokeStyle = style;
      ctx.lineWidth = px(1.2);
      ctx.stroke();
      circle(pitch * 0.72, ink(0.2));
      circle(pitch * 0.16, style, 1.2);
      for (let s = 0; s < 5; s++) spoke((s / 5) * TAU, pitch * 0.16, pitch * 0.72, style);
      ctx.restore();
    };
    layer(1, 'Work, approvals, receipts', 0.75, () => {
      const main = 48;
      gear(0, 0, main, drive, ink(0.5 * reveal));
      [
        { teeth: 20, at: 0.5, colour: BLUE },
        { teeth: 16, at: 2.6, colour: GREEN },
        { teeth: 24, at: 4.45, colour: AMBER },
      ].forEach(({ teeth, at, colour }) => {
        const distance = (main + teeth) * 0.0085;
        // Counter-rotates at main/teeth, phased so a tooth meets a gap.
        const angle = -(drive - at) * (main / teeth) + at + Math.PI + Math.PI / teeth;
        ctx.globalAlpha = reveal;
        gear(Math.cos(at) * distance, Math.sin(at) * distance, teeth, angle, colour);
        ctx.globalAlpha = 1;
      });
    });

    // 5. Hairspring that breathes, inside a slow cage.
    layer(2, 'Three moves', 0.4, () => {
      const breathe = 1 + Math.sin(time * 2.4) * 0.06;
      ctx.beginPath();
      for (let i = 0; i <= 420 * reveal; i++) {
        const a = (i / 420) * TAU * 6 + turn;
        const r = (0.05 + (i / 420) * 0.34) * breathe;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.strokeStyle = ink(0.22 + explode * 0.4);
      ctx.lineWidth = px(1);
      ctx.stroke();
      ctx.rotate(time * 0.25);
      for (let i = 0; i < 3; i++) {
        spoke((i / 3) * TAU, 0.34, 0.4, ink(0.8), 2);
        circle(0.4, ink(0.4), 1, (i / 3) * TAU, (i / 3) * TAU + 1.5);
      }
    });

    // 6. Dot display.
    layer(3, 'Your record', 0.36, () => {
      ctx.beginPath();
      ctx.arc(0, 0, 0.36, 0, TAU);
      ctx.fillStyle = rgb([12, 12, 14], [236, 236, 232], draft, 0.9);
      ctx.fill();
      circle(0.36, ink(0.4));
      const over = hours > INCLUDED_HOURS;
      const i0 = Math.floor(screen);
      for (let row = 0; row < GRID; row++) {
        for (let col = 0; col < GRID; col++) {
          const x = (col / (GRID - 1)) * 2 - 1;
          const y = (row / (GRID - 1)) * 2 - 1;
          const r = Math.hypot(x, y);
          if (r > 1.02) continue;
          // Stagger the morph from the centre outwards.
          const t = clamp((screen - i0) * 1.8 - r * 0.8);
          const v = mix(dot(i0, x, y, hours, time), dot(Math.min(4, i0 + 1), x, y, hours, time), t) * reveal;
          ctx.beginPath();
          ctx.arc(x * 0.3, y * 0.3, 0.004 + v * 0.011, 0, TAU);
          ctx.fillStyle = v > 0.45 ? (screen > 2.5 && screen < 3.5 ? GREEN : over ? RED : BLUE) : ink(0.22);
          ctx.fill();
        }
      }
    });
  };

  return { resize, render };
}
