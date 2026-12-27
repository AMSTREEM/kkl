import * as THREE from 'three';

export interface ProceduralTextureController {
  texture: THREE.CanvasTexture;
  dispose: () => void;
}

export function createBrushedMetalMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const w = 512;
  const h = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d');

  if (cCtx && rCtx) {
    cCtx.fillStyle = '#1d1e23';
    cCtx.fillRect(0, 0, w, h);

    rCtx.fillStyle = '#4c4c4c';
    rCtx.fillRect(0, 0, w, h);

    // Deterministic micro-anisotropic brushed aluminum grain (no frame-to-frame flicker)
    for (let y = 0; y < h; y++) {
      const seed = Math.sin(y * 12.9898) * 43758.5453;
      const frac = seed - Math.floor(seed);
      const tone = Math.round(25 + frac * 11);
      cCtx.fillStyle = `rgb(${tone}, ${tone + 1}, ${tone + 5})`;
      cCtx.fillRect(0, y, w, 1);

      const roughTone = Math.round(58 + frac * 28);
      rCtx.fillStyle = `rgb(${roughTone}, ${roughTone}, ${roughTone})`;
      rCtx.fillRect(0, y, w, 1);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return {
    map,
    roughnessMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createSpeakerGrilleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#16171b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#050507';
    const cols = 10;
    const rows = 44;
    const padX = 18;
    const padY = 24;
    const stepX = (canvas.width - padX * 2) / (cols - 1);
    const stepY = (canvas.height - padY * 2) / (rows - 1);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = padX + c * stepX + (r % 2 === 0 ? 0 : stepX * 0.25);
        const y = padY + r * stepY;
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      size * 0.08,
      size * 0.5,
      size * 0.5,
      size * 0.5
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
    grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.36)');
    grad.addColorStop(0.75, 'rgba(0, 0, 0, 0.10)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Draws the geometric FORMA F+A emblem onto an HTML5 Canvas context centered at (cx, cy).
 */
function drawFormaMonogram(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  strokeStyle: string,
  fillStyle: string,
  lineWidth: number,
  drawRatio = 1
) {
  const s = size / 100;
  ctx.save();
  ctx.translate(cx - 50 * s, cy - 50 * s);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = strokeStyle;
  ctx.fillStyle = fillStyle;
  ctx.lineWidth = lineWidth / s;

  // Outer bevel squircle frame
  const totalPerimeter = 320;
  ctx.setLineDash([totalPerimeter * drawRatio, totalPerimeter]);
  ctx.beginPath();
  ctx.roundRect(10, 10, 80, 80, 16);
  ctx.stroke();

  // Horizontal precision crossbar
  ctx.setLineDash([60 * drawRatio, 60]);
  ctx.beginPath();
  ctx.moveTo(26, 48);
  ctx.lineTo(74, 48);
  ctx.stroke();

  // Architectural F + A apex geometry
  ctx.setLineDash([180 * drawRatio, 180]);
  ctx.beginPath();
  // Left upright pillar (F stem)
  ctx.moveTo(31, 73);
  ctx.lineTo(31, 27);
  ctx.lineTo(57, 27);
  // Diagonal A crest
  ctx.moveTo(50, 73);
  ctx.lineTo(62, 27);
  ctx.lineTo(74, 73);
  ctx.stroke();

  if (drawRatio > 0.72) {
    ctx.setLineDash([]);
    ctx.globalAlpha = Math.min(1, (drawRatio - 0.72) / 0.28);
    ctx.beginPath();
    ctx.arc(62, 27, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export interface LidShellController extends ProceduralTextureController {
  update: (beamSweep: number, glow: number) => void;
}

/**
 * Outer brushed aluminum lid texture with precision hairline border, laser beam wake sweep,
 * and etched F+A vector insignia. Dirty-checked to prevent redundant GPU uploads.
 */
export function createOuterLidEmblemController(maxAnisotropy: number): LidShellController {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  let lastBeam = -1;
  let lastGlow = -1;

  const draw = (beamSweep: number, glow: number) => {
    if (!ctx) return;
    const b = Math.round(beamSweep * 200) / 200;
    const g = Math.round(glow * 100) / 100;
    if (b === lastBeam && g === lastGlow) return;
    lastBeam = b;
    lastGlow = g;

    const w = canvas.width;
    const h = canvas.height;

    // Anodized space-black matte brushed finish
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#22242b');
    bgGrad.addColorStop(0.5, '#17181d');
    bgGrad.addColorStop(1, '#101115');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Micro horizontal brushed grain
    ctx.fillStyle = 'rgba(255,255,255,0.015)';
    for (let y = 0; y < h; y += 3) {
      ctx.fillRect(0, y, w, 1);
    }

    // Perimeter recessed chamfer hairline
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 22, w - 52, h - 44);

    // Beam wake sweep (precision laser line sweeping smoothly horizontally across closed lid)
    if (b > 0.01 && b < 0.99) {
      const beamX = -120 + b * (w + 240);
      const beamGrad = ctx.createLinearGradient(beamX - 110, 0, beamX + 110, 0);
      beamGrad.addColorStop(0, 'rgba(59, 130, 246, 0)');
      beamGrad.addColorStop(0.45, 'rgba(59, 130, 246, 0.22)');
      beamGrad.addColorStop(0.5, 'rgba(220, 238, 255, 0.72)');
      beamGrad.addColorStop(0.55, 'rgba(59, 130, 246, 0.22)');
      beamGrad.addColorStop(1, 'rgba(59, 130, 246, 0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(beamX - 110, 0, 220, h);
    }

    // Radial cobalt-pearl wake halo behind etched F+A badge
    const cx = w * 0.5;
    const cy = h * 0.49;
    const halo = ctx.createRadialGradient(cx, cy, 8, cx, cy, 175);
    halo.addColorStop(0, `rgba(96, 165, 250, ${0.26 * g})`);
    halo.addColorStop(0.55, `rgba(59, 130, 246, ${0.09 * g})`);
    halo.addColorStop(1, 'rgba(59, 130, 246, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - 190, cy - 190, 380, 380);

    // Machined badge inset shadow + chrome specular F+A
    ctx.save();
    ctx.shadowColor = `rgba(96, 165, 250, ${0.65 * g})`;
    ctx.shadowBlur = 18 * g;
    const strokeAlpha = 0.45 + 0.52 * g;
    drawFormaMonogram(
      ctx,
      cx,
      cy,
      116,
      `rgba(242, 239, 233, ${strokeAlpha})`,
      `rgba(96, 165, 250, ${0.6 + 0.4 * g})`,
      3.5,
      1
    );
    ctx.restore();

    // Subtle wordmark etched right below emblem
    ctx.font = '500 17px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(214, 212, 206, ${0.32 + 0.46 * g})`;
    ctx.fillText('F O R M A', cx, cy + 92);

    texture.needsUpdate = true;
  };

  draw(0, 0.22);

  return {
    texture,
    update: draw,
    dispose: () => texture.dispose(),
  };
}

export interface OledScreenController extends ProceduralTextureController {
  update: (bootProgress: number) => void;
}

/**
 * Renders the crisp WebGL OLED glass state during lid-lift & shutdown transitions
 * before handing off smoothly to the zero-blur pixel-locked DOM FORMA OS layer.
 */
export function createOledBootController(maxAnisotropy: number): OledScreenController {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  let lastProgress = -1;

  const draw = (bootProgress: number) => {
    if (!ctx) return;
    const p = Math.round(bootProgress * 150) / 150;
    if (p === lastProgress) return;
    lastProgress = p;

    const w = canvas.width;
    const h = canvas.height;

    // Deep obsidian OLED base with delicate top glass sheen
    ctx.fillStyle = '#070709';
    ctx.fillRect(0, 0, w, h);

    const sheen = ctx.createLinearGradient(0, 0, w * 0.7, h * 0.8);
    sheen.addColorStop(0, 'rgba(255,255,255,0.032)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.006)');
    sheen.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    if (p > 0.03) {
      const cx = w * 0.5;
      const cy = h * 0.46;
      const traceRatio = Math.min(1, p / 0.52);
      const glowAlpha = Math.min(1, p * 1.4);

      const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 160);
      halo.addColorStop(0, `rgba(59, 130, 246, ${0.18 * glowAlpha})`);
      halo.addColorStop(1, 'rgba(59, 130, 246, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(cx - 170, cy - 170, 340, 340);

      drawFormaMonogram(
        ctx,
        cx,
        cy,
        102,
        `rgba(242, 239, 233, ${0.88 * glowAlpha})`,
        `rgba(59, 130, 246, ${0.95 * glowAlpha})`,
        3.2,
        traceRatio
      );

      // Precision hairline progress sweep
      const barW = 240;
      const barX = cx - barW / 2;
      const barY = cy + 88;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fillRect(barX, barY, barW, 2);

      const fillPct = Math.min(1, Math.max(0, (p - 0.12) / 0.72));
      ctx.fillStyle = '#3B82F6';
      ctx.fillRect(barX, barY, barW * fillPct, 2);

      ctx.font = '500 13px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(142, 140, 134, ${0.85 * glowAlpha})`;
      ctx.fillText('F O R M A   O S', cx, barY + 26);
    }

    texture.needsUpdate = true;
  };

  draw(0);

  return {
    texture,
    update: draw,
    dispose: () => texture.dispose(),
  };
}
