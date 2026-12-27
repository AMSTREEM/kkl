import { createTimeline, onScroll } from 'animejs';

export type LaptopPhaseId = 'closed_hero' | 'waking_open' | 'os_showcase' | 'exit';

export interface LaptopChoreographyPose {
  /** World X translation of laptop rig (Three.js scene units) */
  posX: number;
  /** World Y translation of laptop rig (Three.js scene units) */
  posY: number;
  /** Global rig scale */
  rigScale: number;
  /** Base chassis forward tilt X (rad) — +0.14 tilts keyboard forward for deck visibility */
  pitch: number;
  /** Base chassis yaw Y (rad) — -0.44 in closed hero, 0 when screen locks orthogonal */
  yaw: number;
  /** Roll Z (rad) */
  roll: number;
  /**
   * Lid opening angle in radians (0 = closed flat flush on base deck,
   * PI/2 + 0.14 = ~98 deg open so inner screen plane faces 100% orthogonal to +Z camera)
   */
  lidAngleRad: number;
  /** 0..1 precision light beam sweeping across the closed outer shell to ignite F+A */
  beamSweep: number;
  /** 0..1 F+A outer insignia wake luminance */
  lidEmblemGlow: number;
  /** 0..1 OLED boot canvas draw-in before handing off to sharp pixel DOM screen */
  oledBootProgress: number;
  /** 0..1 opacity of the pixel-locked crisp DOM FORMA OS screen */
  osScreenOpacity: number;
  /** Global opacity of fixed 3D laptop stage */
  stageOpacity: number;
  /** Normalized scroll progress 0..1 */
  scrollProgress: number;
}

export const OPEN_LOCK_PITCH = 0.145;
export const OPEN_LOCK_LID_RAD = Math.PI / 2 + OPEN_LOCK_PITCH;

export const INITIAL_LAPTOP_POSE: LaptopChoreographyPose = {
  posX: 1.24,
  posY: -0.18,
  rigScale: 0.9,
  pitch: 0.42,
  yaw: -0.44,
  roll: 0.03,
  lidAngleRad: 0,
  beamSweep: 0,
  lidEmblemGlow: 0.22,
  oledBootProgress: 0,
  osScreenOpacity: 0,
  stageOpacity: 1,
  scrollProgress: 0,
};

export interface LaptopScrollSnapshot {
  phase: LaptopPhaseId;
  chapterIndex: number;
  progress: number;
}

export function deriveLaptopScrollSnapshot(progress: number): LaptopScrollSnapshot {
  const p = Math.min(1, Math.max(0, progress));
  if (p < 0.12) {
    return { phase: 'closed_hero', chapterIndex: 0, progress: p };
  }
  if (p < 0.30) {
    return { phase: 'waking_open', chapterIndex: 0, progress: p };
  }
  if (p < 0.88) {
    const chNorm = (p - 0.30) / (0.88 - 0.30);
    const chapterIndex = Math.min(4, Math.max(0, Math.floor(chNorm * 5)));
    return { phase: 'os_showcase', chapterIndex, progress: p };
  }
  return { phase: 'exit', chapterIndex: 4, progress: p };
}

/**
 * Single Anime.js v5 ScrollObserver + Timeline driving the precision Three.js laptop:
 *  1. Closed hero pose on the right flank (0 -> 1200ms)
 *  2. Machine glides to center, precision beam sweeps across lid to wake F+A (1200 -> 2000ms)
 *  3. Hydraulic hinge lifts lid cleanly while OLED draws F+A boot -> pixel OS lock (2000 -> 3000ms)
 *  4. Pinned full-viewport upright showcase across 5 interactive FORMA OS chapters (3000 -> 8800ms)
 *  5. OS dims back to glass, lid closes smoothly, chassis recedes before Pricing (8800 -> 10000ms)
 */
export function attachLaptopScrollChoreography(opts: {
  scrollTrackEl: HTMLElement | null;
  poseRef: { current: LaptopChoreographyPose };
  onSnapshotChange: (snap: LaptopScrollSnapshot) => void;
  reducedMotion?: boolean;
}): () => void {
  const { scrollTrackEl, poseRef, onSnapshotChange, reducedMotion = false } = opts;
  if (!scrollTrackEl || typeof window === 'undefined') return () => {};

  const pose = poseRef.current;
  Object.assign(pose, INITIAL_LAPTOP_POSE);

  let lastPhase: LaptopPhaseId = 'closed_hero';
  let lastChapter = 0;

  const emitIfChanged = (p: number) => {
    pose.scrollProgress = p;
    const snap = deriveLaptopScrollSnapshot(p);
    if (snap.phase !== lastPhase || snap.chapterIndex !== lastChapter) {
      lastPhase = snap.phase;
      lastChapter = snap.chapterIndex;
      onSnapshotChange(snap);
    }
  };

  if (reducedMotion) {
    let raf = 0;
    const updateStatic = () => {
      raf = 0;
      const rect = scrollTrackEl.getBoundingClientRect();
      const total = Math.max(1, rect.height - window.innerHeight);
      const p = Math.min(1, Math.max(0, -rect.top / total));
      const snap = deriveLaptopScrollSnapshot(p);
      if (snap.phase === 'closed_hero') {
        Object.assign(pose, INITIAL_LAPTOP_POSE);
      } else if (snap.phase === 'waking_open') {
        Object.assign(pose, {
          posX: 0.16,
          posY: -0.58,
          rigScale: 1.0,
          pitch: OPEN_LOCK_PITCH,
          yaw: 0,
          roll: 0,
          lidAngleRad: OPEN_LOCK_LID_RAD * 0.72,
          beamSweep: 1,
          lidEmblemGlow: 1,
          oledBootProgress: 0.7,
          osScreenOpacity: 0,
          stageOpacity: 1,
        });
      } else if (snap.phase === 'os_showcase') {
        Object.assign(pose, {
          posX: 0.16,
          posY: -0.66,
          rigScale: 1.06,
          pitch: OPEN_LOCK_PITCH,
          yaw: 0,
          roll: 0,
          lidAngleRad: OPEN_LOCK_LID_RAD,
          beamSweep: 1,
          lidEmblemGlow: 0.35,
          oledBootProgress: 1,
          osScreenOpacity: 1,
          stageOpacity: 1,
        });
      } else {
        Object.assign(pose, {
          posX: 0.16,
          posY: -1.1,
          rigScale: 0.88,
          pitch: 0.34,
          yaw: 0,
          roll: 0,
          lidAngleRad: 0.08,
          beamSweep: 0,
          lidEmblemGlow: 0.15,
          oledBootProgress: 0,
          osScreenOpacity: 0,
          stageOpacity: 0,
        });
      }
      emitIfChanged(p);
    };
    const onScrollSimple = () => {
      if (!raf) raf = window.requestAnimationFrame(updateStatic);
    };
    window.addEventListener('scroll', onScrollSimple, { passive: true });
    updateStatic();
    return () => {
      window.removeEventListener('scroll', onScrollSimple);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }

  const tl = createTimeline({
    autoplay: false,
    defaults: { ease: 'linear' },
  });

  // Phase 1: Closed hero glides smoothly toward centered studio spot + squares yaw (0 -> 1350ms)
  tl.add(
    pose,
    {
      posX: [1.24, 0.16],
      posY: [-0.18, -0.34],
      rigScale: [0.9, 0.98],
      pitch: [0.42, 0.32],
      yaw: [-0.44, 0],
      roll: [0.03, 0],
      lidAngleRad: 0,
      duration: 1350,
      ease: 'inOutCubic',
    },
    0
  );

  // Precision Beam Sweeps across closed outer shell & ignites etched F+A vector insignia (750 -> 1900ms)
  tl.add(
    pose,
    {
      beamSweep: [0, 1],
      lidEmblemGlow: [0.22, 1],
      duration: 1150,
      ease: 'inOutSine',
    },
    750
  );

  // Phase 2: Hydraulic hinge lifts lid smoothly + OLED F+A boot trace sweeps in (1450 -> 2850ms)
  tl.add(
    pose,
    {
      posY: [-0.34, -0.66],
      rigScale: [0.98, 1.06],
      pitch: [0.32, OPEN_LOCK_PITCH],
      lidAngleRad: [0, OPEN_LOCK_LID_RAD],
      oledBootProgress: [0, 1],
      lidEmblemGlow: [1, 0.3],
      duration: 1400,
      ease: 'outCubic',
    },
    1450
  );

  // Crisp pixel-locked FORMA OS fades cleanly in right as lid seats upright (2750 -> 3050ms)
  tl.add(
    pose,
    {
      osScreenOpacity: [0, 1],
      duration: 300,
      ease: 'outQuad',
    },
    2750
  );

  // Phase 3: Pinned full-viewport stage across 5 FORMA OS chapters (3050 -> 8800ms)
  // Keep yaw/pitch/lid steady at orthogonal lock so DOM screen never blurs or skews
  tl.add(
    pose,
    {
      posX: 0.16,
      posY: -0.66,
      rigScale: 1.06,
      pitch: OPEN_LOCK_PITCH,
      yaw: 0,
      roll: 0,
      lidAngleRad: OPEN_LOCK_LID_RAD,
      osScreenOpacity: 1,
      duration: 5750,
    },
    3050
  );

  // Phase 4: Fade pixel screen cleanly -> close lid -> lower out of frame before Modules/Plans (8800 -> 10000ms)
  tl.add(
    pose,
    {
      osScreenOpacity: [1, 0],
      duration: 240,
      ease: 'inQuad',
    },
    8800
  );

  tl.add(
    pose,
    {
      lidAngleRad: [OPEN_LOCK_LID_RAD, 0.04],
      oledBootProgress: [1, 0],
      pitch: [OPEN_LOCK_PITCH, 0.34],
      posY: [-0.66, -1.12],
      rigScale: [1.06, 0.88],
      stageOpacity: [1, 0],
      duration: 1050,
      ease: 'inCubic',
    },
    8950
  );

  const observer = onScroll({
    target: scrollTrackEl,
    enter: 'top top',
    leave: 'bottom bottom',
    sync: 0.22,
    onUpdate: (self) => {
      emitIfChanged(self.progress);
    },
  });

  observer.link(tl);

  return () => {
    observer.revert();
    tl.cancel();
  };
}
