import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Procedural FORMA chronometer. The dial is a 20-hour retainer: each tick is half
 * an hour, and time past the limit lights a second ring outside the case.
 */

export const INCLUDED_HOURS = 20;
export const MAX_HOURS = 25;
const LIMIT_TICKS = INCLUDED_HOURS * 2;
const EXTRA_TICKS = MAX_HOURS * 2 - LIMIT_TICKS;

export interface ChronoPose {
  yaw: number;
  pitch: number;
  /** 0 = assembled, 1 = fully separated layers */
  explode: number;
  /** 0 = brushed metal, 1 = ink line drawing on paper */
  draft: number;
  hours: number;
}

const BLUE = new THREE.Color('#3B82F6');
const AMBER = new THREE.Color('#F5A524');
const RED = new THREE.Color('#E5484D');
const DIM = new THREE.Color('#34343C');
const PAPER = new THREE.Color('#ECECE8');

export function createChronometer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const key = new THREE.DirectionalLight('#ffffff', 1.6);
  key.position.set(-4, 5, 6);
  const rim = new THREE.DirectionalLight('#3B82F6', 2.4);
  rim.position.set(5, -2, -3);
  scene.add(key, rim);

  const watch = new THREE.Group();
  scene.add(watch);

  const solids: { material: THREE.MeshStandardMaterial; color: THREE.Color; opacity: number }[] = [];
  const lineMaterial = new THREE.LineBasicMaterial({ color: '#1B1B20', transparent: true, opacity: 0 });
  const metal = (color: string, roughness = 0.32, metalness = 0.9, opacity = 1) => {
    const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, opacity, transparent: true });
    solids.push({ material, color: new THREE.Color(color), opacity });
    return material;
  };
  const steel = metal('#9DA0A8');
  const dark = metal('#17171C', 0.45, 0.7);
  const cobalt = metal('#2563EB', 0.3, 0.8);
  const paperWhite = metal('#F2EFE9', 0.5, 0.1);

  const part = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 28), lineMaterial));
    parent.add(mesh);
    return mesh;
  };
  const layer = (z: number, spread: number) => {
    const group = new THREE.Group();
    group.userData = { z, spread };
    watch.add(group);
    return group;
  };
  const disc = (radius: number, depth: number, segments = 72) =>
    new THREE.CylinderGeometry(radius, radius, depth, segments).rotateX(Math.PI / 2);
  const ring = (outer: number, inner: number, depth: number) => {
    const shape = new THREE.Shape().absarc(0, 0, outer, 0, Math.PI * 2, false);
    shape.holes.push(new THREE.Path().absarc(0, 0, inner, 0, Math.PI * 2, true));
    return new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSize: 0.025,
      bevelThickness: 0.025,
      bevelSegments: 2,
      curveSegments: 72,
    }).translate(0, 0, -depth / 2);
  };
  const gear = (radius: number, teeth: number) => {
    const shape = new THREE.Shape();
    for (let i = 0; i < teeth * 4; i++) {
      const a = (i / (teeth * 4)) * Math.PI * 2;
      const r = i % 4 < 2 ? radius : radius * 0.86;
      if (i === 0) shape.moveTo(r, 0);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.holes.push(new THREE.Path().absarc(0, 0, radius * 0.3, 0, Math.PI * 2, true));
    return new THREE.ExtrudeGeometry(shape, { depth: 0.09, bevelEnabled: false });
  };

  // Back case
  const back = layer(-0.34, -2.1);
  part(back, disc(1.86, 0.12), dark);
  part(back, ring(2.02, 1.82, 0.26), steel);

  // Movement
  const movement = layer(-0.16, -1.15);
  const gears = [
    { r: 0.82, t: 28, x: -0.45, y: 0.35, speed: 0.25, material: steel },
    { r: 0.56, t: 20, x: 0.72, y: -0.3, speed: -0.37, material: cobalt },
    { r: 0.4, t: 14, x: -0.05, y: -0.88, speed: 0.55, material: steel },
    { r: 0.3, t: 12, x: 0.78, y: 0.82, speed: -0.7, material: steel },
  ].map(({ r, t, x, y, speed, material }) => {
    const mesh = part(movement, gear(r, t), material);
    mesh.position.set(x, y, 0);
    return { mesh, speed };
  });

  // Dial and hour ticks
  const dial = layer(0, 0);
  part(dial, ring(1.84, 1.02, 0.05), dark);
  const tickGeometry = new THREE.BoxGeometry(0.05, 0.3, 0.05);
  const makeTick = (i: number, total: number, radius: number) => {
    const material = new THREE.MeshBasicMaterial({ color: DIM, transparent: true });
    const mesh = part(dial, tickGeometry, material);
    const a = (i / total) * Math.PI * 2;
    mesh.position.set(Math.sin(a) * radius, Math.cos(a) * radius, 0.08);
    mesh.rotation.z = -a;
    return { mesh, material };
  };
  const ticks = Array.from({ length: LIMIT_TICKS }, (_, i) => makeTick(i, LIMIT_TICKS, 1.55));
  const extra = Array.from({ length: EXTRA_TICKS }, (_, i) => makeTick(i, LIMIT_TICKS, 2.32));

  // Hands
  const hands = layer(0.18, 0.75);
  const hand = new THREE.Group();
  part(hand, new THREE.BoxGeometry(0.07, 1.5, 0.05).translate(0, 0.55, 0), paperWhite);
  hands.add(hand);
  part(hands, disc(0.14, 0.14, 32), cobalt);

  // Glass, bezel, crown
  const glass = layer(0.32, 1.55);
  part(glass, disc(1.84, 0.03), metal('#9FC1FF', 0.05, 0.2, 0.09));
  const bezel = layer(0.3, 2.25);
  part(bezel, ring(2.08, 1.84, 0.2), steel);
  part(bezel, ring(1.9, 1.86, 0.28), cobalt);
  const crown = layer(0, 0);
  for (const [angle, size] of [[0, 0.24], [0.62, 0.14], [-0.62, 0.14]] as const) {
    const stem = new THREE.Group();
    stem.rotation.z = angle - Math.PI / 2;
    const knob = part(stem, new THREE.CylinderGeometry(size, size, 0.34, 24), steel);
    knob.position.y = 2.2;
    crown.add(stem);
  }

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  const render = (pose: ChronoPose, time: number) => {
    watch.rotation.set(pose.pitch, pose.yaw, 0);
    for (const group of watch.children) {
      const { z, spread } = group.userData as { z: number; spread: number };
      group.position.z = z + spread * pose.explode;
    }
    crown.position.x = pose.explode * 0.7;
    gears.forEach(({ mesh, speed }) => (mesh.rotation.z = time * speed));
    hand.rotation.z = -(pose.hours / INCLUDED_HOURS) * Math.PI * 2;

    const lit = Math.round(pose.hours * 2);
    const tone = lit > LIMIT_TICKS ? RED : pose.hours >= INCLUDED_HOURS * 0.8 ? AMBER : BLUE;
    ticks.forEach(({ material }, i) => material.color.copy(i < lit ? tone : DIM));
    extra.forEach(({ mesh, material }, i) => {
      mesh.visible = i < lit - LIMIT_TICKS;
      material.color.copy(RED);
    });

    for (const { material, color, opacity } of solids) {
      material.color.copy(color).lerp(PAPER, pose.draft);
      material.metalness = material === paperWhite ? 0.1 : 0.9 * (1 - pose.draft);
      material.opacity = opacity * (1 - pose.draft * 0.85);
    }
    lineMaterial.opacity = pose.draft;

    // Keep the whole instrument in frame on narrow and exploded views.
    const fit = Math.max(1, 1 / camera.aspect);
    camera.position.set(0, 0, (10.2 + pose.explode * 5) * fit);
    renderer.render(scene, camera);
  };

  const dispose = () => {
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    env.dispose();
    pmrem.dispose();
    renderer.dispose();
  };

  return { resize, render, dispose };
}
