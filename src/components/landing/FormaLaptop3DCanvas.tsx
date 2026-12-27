import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { LaptopChoreographyPose, LaptopPhaseId } from '../../lib/animeScrollEngine';
import {
  createBrushedMetalMaps,
  createContactShadowTexture,
  createOledBootController,
  createOuterLidEmblemController,
  createSpeakerGrilleTexture,
} from './laptopTextures';

export interface FormaLaptop3DCanvasProps {
  poseRef: { current: LaptopChoreographyPose };
  phase: LaptopPhaseId;
  screenOverlayRef: { current: HTMLDivElement | null };
  reducedMotion?: boolean;
  onClosedLidClick?: () => void;
  onContextLostFallback?: () => void;
}

const scratchTL = new THREE.Vector3();
const scratchTR = new THREE.Vector3();
const scratchBL = new THREE.Vector3();
const scratchRayPtr = new THREE.Vector2();

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function FormaLaptop3DCanvas({
  poseRef,
  phase,
  screenOverlayRef,
  reducedMotion = false,
  onClosedLidClick,
  onContextLostFallback,
}: FormaLaptop3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<LaptopPhaseId>(phase);
  const clickCbRef = useRef(onClosedLidClick);
  const fallbackCbRef = useRef(onContextLostFallback);

  useEffect(() => {
    phaseRef.current = phase;
    clickCbRef.current = onClosedLidClick;
    fallbackCbRef.current = onContextLostFallback;
  }, [phase, onClosedLidClick, onContextLostFallback]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || typeof window === 'undefined') return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      fallbackCbRef.current?.();
      return;
    }

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy?.() ?? 4;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const domCanvas = renderer.domElement;
    domCanvas.style.width = '100%';
    domCanvas.style.height = '100%';
    domCanvas.style.display = 'block';
    container.appendChild(domCanvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      32,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      40
    );
    camera.position.set(0, 0.28, 5.45);
    camera.lookAt(0, 0.16, 0);

    // Studio environment reflection (RoomEnvironment + PMREMGenerator)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3-Point Studio Lighting + Overhead Area Softbox
    const hemiLight = new THREE.HemisphereLight(0xdbe8ff, 0x161412, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.2);
    keyLight.position.set(3.8, 5.4, 4.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    const sd = 3.2;
    keyLight.shadow.camera.left = -sd;
    keyLight.shadow.camera.right = sd;
    keyLight.shadow.camera.top = sd;
    keyLight.shadow.camera.bottom = -sd;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xa5c4ff, 0.9);
    fillLight.position.set(-4.2, 2.2, 3.0);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xeef5ff, 1.85);
    rimLight.position.set(-1.5, 4.0, -4.6);
    scene.add(rimLight);

    let areaLight: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      areaLight = new THREE.RectAreaLight(0xffffff, 3.2, 5.2, 1.4);
      areaLight.position.set(0, 3.8, 1.8);
      areaLight.lookAt(0, 0.1, 0);
      scene.add(areaLight);
    }

    // Procedural Material & Texture Suite (Disposed cleanly on unmount)
    const disposables: Array<{ dispose: () => void }> = [];
    const register = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const metalMaps = register(createBrushedMetalMaps(maxAnisotropy));
    const speakerTex = register(createSpeakerGrilleTexture(maxAnisotropy));
    const shadowTex = register(createContactShadowTexture());
    const outerLidCtrl = register(createOuterLidEmblemController(maxAnisotropy));
    const oledBootCtrl = register(createOledBootController(maxAnisotropy));

    const anodizedAluminumMat = register(
      new THREE.MeshPhysicalMaterial({
        color: 0x24262c,
        map: metalMaps.map,
        roughnessMap: metalMaps.roughnessMap,
        metalness: 0.92,
        roughness: 0.28,
        anisotropy: 0.72,
        envMapIntensity: 1.25,
      })
    );

    const chamferTrimMat = register(
      new THREE.MeshPhysicalMaterial({
        color: 0x3b3e48,
        metalness: 0.95,
        roughness: 0.16,
        envMapIntensity: 1.4,
      })
    );

    const matteDeckWellMat = register(
      new THREE.MeshStandardMaterial({
        color: 0x0b0b0e,
        metalness: 0.15,
        roughness: 0.78,
      })
    );

    const keycapMat = register(
      new THREE.MeshStandardMaterial({
        color: 0x16171c,
        metalness: 0.08,
        roughness: 0.64,
      })
    );

    const trackpadGlassMat = register(
      new THREE.MeshPhysicalMaterial({
        color: 0x17181e,
        metalness: 0.18,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.3,
      })
    );

    const speakerMat = register(
      new THREE.MeshStandardMaterial({
        map: speakerTex,
        metalness: 0.65,
        roughness: 0.45,
      })
    );

    const outerLidInlayMat = register(
      new THREE.MeshPhysicalMaterial({
        map: outerLidCtrl.texture,
        roughness: 0.25,
        metalness: 0.85,
        anisotropy: 0.6,
        envMapIntensity: 1.25,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );

    const bezelGlassMat = register(
      new THREE.MeshPhysicalMaterial({
        color: 0x050507,
        metalness: 0.05,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
      })
    );

    const oledScreenMat = register(
      new THREE.MeshStandardMaterial({
        map: oledBootCtrl.texture,
        emissiveMap: oledBootCtrl.texture,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.92,
        roughness: 0.12,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );

    const lensRingMat = register(
      new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: new THREE.Color(0x1e3a8a),
        emissiveIntensity: 0.35,
        metalness: 0.8,
        roughness: 0.2,
      })
    );

    const rubberFeetMat = register(
      new THREE.MeshStandardMaterial({
        color: 0x09090b,
        metalness: 0.0,
        roughness: 0.95,
      })
    );

    // Dimensions in scene units (refined ultrabook scale)
    const W = 3.24;
    const D = 2.08;
    const baseThick = 0.068;
    const lidThick = 0.036;

    const rigGroup = new THREE.Group();
    scene.add(rigGroup);

    // Contact shadow plane grounded quietly beneath chassis
    const shadowGeo = register(new THREE.PlaneGeometry(W * 1.48, D * 1.48));
    const shadowMat = register(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, -0.028, 0.04);
    rigGroup.add(contactShadow);

    // PART 1: Machined CNC Lower Unibody Chassis (ExtrudeGeometry with smooth bevel)
    const baseShape = createRoundedRectShape(W, D, 0.12);
    const baseGeo = register(
      new THREE.ExtrudeGeometry(baseShape, {
        depth: baseThick,
        bevelEnabled: true,
        bevelThickness: 0.011,
        bevelSize: 0.013,
        bevelSegments: 4,
        curveSegments: 16,
      })
    );
    baseGeo.rotateX(-Math.PI / 2);
    const baseMesh = new THREE.Mesh(baseGeo, anodizedAluminumMat);
    baseMesh.castShadow = !isSoftwareGl;
    baseMesh.receiveShadow = !isSoftwareGl;
    rigGroup.add(baseMesh);

    const baseTopY = baseThick + 0.011;

    // PART 2: Machined Chamfer Perimeter Rim Strip around top lip
    const rimGeo = register(new THREE.BoxGeometry(W - 0.18, 0.004, 0.018));
    const frontThumbNotch = new THREE.Mesh(
      register(new THREE.BoxGeometry(0.46, 0.012, 0.06)),
      matteDeckWellMat
    );
    frontThumbNotch.position.set(0, baseTopY - 0.002, D / 2 - 0.015);
    rigGroup.add(frontThumbNotch);

    const hingeTrim = new THREE.Mesh(rimGeo, chamferTrimMat);
    hingeTrim.position.set(0, baseTopY, -D / 2 + 0.025);
    rigGroup.add(hingeTrim);

    // PART 3: Recessed Matte Keyboard Well
    const wellW = 2.28;
    const wellD = 0.86;
    const wellShape = createRoundedRectShape(wellW, wellD, 0.04);
    const wellGeo = register(
      new THREE.ExtrudeGeometry(wellShape, {
        depth: 0.004,
        bevelEnabled: false,
        curveSegments: 8,
      })
    );
    wellGeo.rotateX(-Math.PI / 2);
    const wellMesh = new THREE.Mesh(wellGeo, matteDeckWellMat);
    wellMesh.position.set(0, baseTopY - 0.001, -0.26);
    wellMesh.receiveShadow = !isSoftwareGl;
    rigGroup.add(wellMesh);

    // PART 4: InstancedMesh Sculpted Tactile Keycaps (5 staggered rows, 65 keys)
    const rowConfigs: number[][] = [
      Array(14).fill(1),
      [1.35, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.35],
      [1.65, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.75],
      [2.05, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.05],
      [1.2, 1.2, 1.35, 5.2, 1.35, 1.15, 1.15],
    ];
    const totalKeys = rowConfigs.reduce((sum, r) => sum + r.length, 0);
    const unitKeyGeo = register(new THREE.BoxGeometry(1, 0.012, 1));
    const keysInstanced = new THREE.InstancedMesh(unitKeyGeo, keycapMat, totalKeys);
    keysInstanced.receiveShadow = !isSoftwareGl;

    const dummy = new THREE.Object3D();
    const keyAreaW = wellW - 0.07;
    const keyAreaD = wellD - 0.06;
    const rowGap = 0.018;
    const keyGap = 0.017;
    const rowH = (keyAreaD - rowGap * (rowConfigs.length - 1)) / rowConfigs.length;

    let keyIdx = 0;
    for (let r = 0; r < rowConfigs.length; r++) {
      const weights = rowConfigs[r];
      const weightSum = weights.reduce((a, b) => a + b, 0);
      const totalGapsW = keyGap * (weights.length - 1);
      const unitW = (keyAreaW - totalGapsW) / weightSum;
      let cursorX = -keyAreaW / 2;
      const zCenter = -0.26 - keyAreaD / 2 + rowH / 2 + r * (rowH + rowGap);

      for (let c = 0; c < weights.length; c++) {
        const kw = weights[c] * unitW;
        dummy.position.set(cursorX + kw / 2, baseTopY + 0.005, zCenter);
        dummy.scale.set(kw, 1, rowH);
        dummy.updateMatrix();
        keysInstanced.setMatrixAt(keyIdx++, dummy.matrix);
        cursorX += kw + keyGap;
      }
    }
    keysInstanced.instanceMatrix.needsUpdate = true;
    keysInstanced.computeBoundingSphere();
    rigGroup.add(keysInstanced);

    // PART 5: Left & Right Perforated CNC Acoustic Speaker Grilles
    const speakerGeo = register(new THREE.PlaneGeometry(0.26, 0.84));
    const leftSpeaker = new THREE.Mesh(speakerGeo, speakerMat);
    leftSpeaker.rotation.x = -Math.PI / 2;
    leftSpeaker.position.set(-1.36, baseTopY + 0.002, -0.26);
    rigGroup.add(leftSpeaker);

    const rightSpeaker = new THREE.Mesh(speakerGeo, speakerMat);
    rightSpeaker.rotation.x = -Math.PI / 2;
    rightSpeaker.position.set(1.36, baseTopY + 0.002, -0.26);
    rigGroup.add(rightSpeaker);

    // PART 6: Glass Force-Touch Trackpad
    const padShape = createRoundedRectShape(1.18, 0.68, 0.04);
    const padGeo = register(
      new THREE.ExtrudeGeometry(padShape, {
        depth: 0.004,
        bevelEnabled: false,
        curveSegments: 8,
      })
    );
    padGeo.rotateX(-Math.PI / 2);
    const trackpadMesh = new THREE.Mesh(padGeo, trackpadGlassMat);
    trackpadMesh.position.set(0, baseTopY + 0.001, 0.56);
    rigGroup.add(trackpadMesh);

    // PART 7: Rear Dual Hinge Clutch Barrel
    const hingeGeo = register(new THREE.CylinderGeometry(0.025, 0.025, 2.15, 20));
    hingeGeo.rotateZ(Math.PI / 2);
    const hingeMesh = new THREE.Mesh(hingeGeo, matteDeckWellMat);
    hingeMesh.position.set(0, baseTopY + 0.008, -D / 2 + 0.032);
    rigGroup.add(hingeMesh);

    // PART 8: 4 Corner Anti-Slip Chassis Feet
    const footGeo = register(new THREE.CylinderGeometry(0.065, 0.072, 0.01, 16));
    const footOffsets: [number, number][] = [
      [-W / 2 + 0.22, -D / 2 + 0.22],
      [W / 2 - 0.22, -D / 2 + 0.22],
      [-W / 2 + 0.22, D / 2 - 0.22],
      [W / 2 - 0.22, D / 2 - 0.22],
    ];
    for (const [fx, fz] of footOffsets) {
      const foot = new THREE.Mesh(footGeo, rubberFeetMat);
      foot.position.set(fx, -0.015, fz);
      rigGroup.add(foot);
    }

    // =========================================================================
    // ARTICULATED CLAMSHELL LID GROUP (Pivots smoothly from 0 closed -> open)
    // =========================================================================
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, baseTopY + 0.012, -D / 2 + 0.02);
    rigGroup.add(lidPivot);

    // Offset so local z = 0 sits at the hinge and local z = D sits at front lip
    const lidCenterZ = D / 2 - 0.02;

    // PART 9: Anodized Machined Display Housing
    const lidShape = createRoundedRectShape(W, D, 0.12);
    const lidGeo = register(
      new THREE.ExtrudeGeometry(lidShape, {
        depth: lidThick,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.01,
        bevelSegments: 4,
        curveSegments: 16,
      })
    );
    lidGeo.rotateX(-Math.PI / 2);
    const lidBodyMesh = new THREE.Mesh(lidGeo, anodizedAluminumMat);
    lidBodyMesh.position.set(0, 0, lidCenterZ);
    lidBodyMesh.castShadow = !isSoftwareGl;
    lidBodyMesh.layers.enable(1); // Raycast clickable in closed hero pose
    lidPivot.add(lidBodyMesh);

    // PART 10: Outer Aluminum Lid Inlay Plate carrying beam-wake F+A canvas
    const outerPlateGeo = register(new THREE.PlaneGeometry(W - 0.05, D - 0.05));
    const outerPlateMesh = new THREE.Mesh(outerPlateGeo, outerLidInlayMat);
    outerPlateMesh.rotation.x = -Math.PI / 2;
    outerPlateMesh.position.set(0, lidThick + 0.009, lidCenterZ);
    outerPlateMesh.layers.enable(1);
    lidPivot.add(outerPlateMesh);

    // PART 11: Recessed Inner Retina Bezel Glass + Micro-Camera + OLED Screen Plane
    const bezelW = W - 0.08;
    const bezelD = D - 0.08;
    const bezelPlaneGeo = register(new THREE.PlaneGeometry(bezelW, bezelD));
    const bezelMesh = new THREE.Mesh(bezelPlaneGeo, bezelGlassMat);
    bezelMesh.rotation.x = Math.PI / 2;
    bezelMesh.position.set(0, -0.007, lidCenterZ);
    lidPivot.add(bezelMesh);

    // Inner OLED Display Area (16:10 precision aspect)
    const screenW = W - 0.22; // 3.02
    const screenH = D - 0.22; // 1.86 (~16:9.85 crisp ultrabook viewport)
    const oledGeo = register(new THREE.PlaneGeometry(screenW, screenH));
    const oledMesh = new THREE.Mesh(oledGeo, oledScreenMat);
    oledMesh.rotation.x = Math.PI / 2;
    oledMesh.position.set(0, -0.009, lidCenterZ - 0.015);
    lidPivot.add(oledMesh);

    // Subtle Micro-Camera Notch Housing & Sapphire Ring
    const camHousing = new THREE.Mesh(
      register(new THREE.BoxGeometry(0.24, 0.003, 0.036)),
      matteDeckWellMat
    );
    camHousing.position.set(0, -0.0095, lidCenterZ + bezelD / 2 - 0.032);
    lidPivot.add(camHousing);

    const camRingGeo = register(new THREE.RingGeometry(0.008, 0.014, 24));
    const camRing = new THREE.Mesh(camRingGeo, lensRingMat);
    camRing.rotation.x = Math.PI / 2;
    camRing.position.set(0, -0.0112, lidCenterZ + bezelD / 2 - 0.032);
    lidPivot.add(camRing);

    // 3 Corner Projector Markers locked strictly to OLED inner bounds
    const cornerTL = new THREE.Object3D();
    const cornerTR = new THREE.Object3D();
    const cornerBL = new THREE.Object3D();
    const screenCenterZ = lidCenterZ - 0.015;
    cornerTL.position.set(-screenW / 2, -0.009, screenCenterZ + screenH / 2);
    cornerTR.position.set(screenW / 2, -0.009, screenCenterZ + screenH / 2);
    cornerBL.position.set(-screenW / 2, -0.009, screenCenterZ - screenH / 2);
    lidPivot.add(cornerTL, cornerTR, cornerBL);

    // Compile shaders upfront on capable GPUs so first scroll frame never stalls
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Interaction & Resize Hooks
    let disposed = false;
    let rafId = 0;
    let timeoutId = 0;
    let ptrTargetX = 0;
    let ptrTargetY = 0;
    let ptrCurX = 0;
    let ptrCurY = 0;

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    let hoverCheckAccum = 0;

    const updateSize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    updateSize();

    const onResize = () => updateSize();
    window.addEventListener('resize', onResize);

    const onPointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      ptrTargetX = Math.max(-1, Math.min(1, (e.clientX / w) * 2 - 1));
      ptrTargetY = Math.max(-1, Math.min(1, -(e.clientY / h) * 2 + 1));

      if (phaseRef.current === 'closed_hero') {
        const rect = domCanvas.getBoundingClientRect();
        scratchRayPtr.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        scratchRayPtr.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      }
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onWindowClick = (e: MouseEvent) => {
      if (phaseRef.current !== 'closed_hero') return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('button, a, input, select, textarea, [role="button"]')) return;
      const rect = domCanvas.getBoundingClientRect();
      scratchRayPtr.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      scratchRayPtr.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(scratchRayPtr, camera);
      const hits = raycaster.intersectObjects([lidBodyMesh, outerPlateMesh], false);
      if (hits.length > 0) {
        clickCbRef.current?.();
      }
    };
    window.addEventListener('click', onWindowClick);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      fallbackCbRef.current?.();
    };
    domCanvas.addEventListener('webglcontextlost', onContextLost);

    // Continuous Exponential-Damped State
    let dPosX = poseRef.current.posX;
    let dPosY = poseRef.current.posY;
    let dScale = poseRef.current.rigScale;
    let dPitch = poseRef.current.pitch;
    let dYaw = poseRef.current.yaw;
    let dRoll = poseRef.current.roll;
    let dLid = poseRef.current.lidAngleRad;
    let dBeam = poseRef.current.beamSweep;
    let dGlow = poseRef.current.lidEmblemGlow;
    let dBoot = poseRef.current.oledBootProgress;
    let dOsOp = poseRef.current.osScreenOpacity;
    let dStageOp = poseRef.current.stageOpacity;

    let prevMs = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        timeoutId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timeoutId = window.setTimeout(cb, 80);
        }
      };
      timeoutId = window.setTimeout(poll, 5);
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - prevMs) / 1000));
      prevMs = now;

      const viewW = container.clientWidth || window.innerWidth || 1440;
      const viewH = container.clientHeight || window.innerHeight || 900;
      const t = poseRef.current;

      // Adapt scale & offsets cleanly across mobile, laptop & ultrawide viewports
      const isDesktop = viewW >= 1024;
      const closedHeroDesktopScale = isDesktop ? Math.min(1.05, viewW / 1400) : 0;
      const mobileHeroDrop = !isDesktop && t.scrollProgress < 0.12 ? -0.42 : 0;
      const responsiveRigMult =
        viewW < 640
          ? 0.48
          : viewW < 768
          ? 0.66
          : viewW < 1024
          ? 0.82
          : Math.min(1.12, Math.max(0.84, (viewW / 1440) * 1.04)) *
            (viewH < 780 ? 0.88 : 1);

      // Keep open screen slightly offset right on desktop for the minimal left chapter rail
      const targetPosX =
        t.scrollProgress < 0.12
          ? t.posX * closedHeroDesktopScale
          : isDesktop
          ? t.posX
          : 0;
      const targetPosY = t.posY + mobileHeroDrop;
      const targetScale = t.rigScale * responsiveRigMult;

      dPosX = THREE.MathUtils.damp(dPosX, targetPosX, 11, dt);
      dPosY = THREE.MathUtils.damp(dPosY, targetPosY, 11, dt);
      dScale = THREE.MathUtils.damp(dScale, targetScale, 11, dt);
      dPitch = THREE.MathUtils.damp(dPitch, t.pitch, 12, dt);
      dYaw = THREE.MathUtils.damp(dYaw, t.yaw, 12, dt);
      dRoll = THREE.MathUtils.damp(dRoll, t.roll, 12, dt);
      dLid = THREE.MathUtils.damp(dLid, t.lidAngleRad, 12, dt);
      dBeam = THREE.MathUtils.damp(dBeam, t.beamSweep, 14, dt);
      dGlow = THREE.MathUtils.damp(dGlow, t.lidEmblemGlow, 12, dt);
      dBoot = THREE.MathUtils.damp(dBoot, t.oledBootProgress, 12, dt);
      dOsOp = THREE.MathUtils.damp(dOsOp, t.osScreenOpacity, 16, dt);
      dStageOp = THREE.MathUtils.damp(dStageOp, t.stageOpacity, 12, dt);

      ptrCurX = THREE.MathUtils.damp(ptrCurX, ptrTargetX, 5, dt);
      ptrCurY = THREE.MathUtils.damp(ptrCurY, ptrTargetY, 5, dt);

      // Damp subtle pointer parallax to zero whenever OS UI approaches crisp pixel lock
      const parallaxGain = reducedMotion ? 0 : Math.max(0, 1 - dOsOp * 2.5) * 0.045;

      domCanvas.style.opacity = dStageOp <= 0.01 ? '0' : dStageOp.toFixed(3);
      domCanvas.style.visibility = dStageOp <= 0.01 ? 'hidden' : 'visible';

      if (dStageOp > 0.01) {
        rigGroup.position.set(dPosX, dPosY, 0);
        rigGroup.scale.setScalar(dScale);
        rigGroup.rotation.set(
          dPitch - ptrCurY * parallaxGain * 0.65,
          dYaw + ptrCurX * parallaxGain,
          dRoll,
          'YXZ'
        );

        lidPivot.rotation.x = -dLid;

        outerLidCtrl.update(dBeam, dGlow);
        oledBootCtrl.update(dBoot);

        rigGroup.updateMatrixWorld(true);

        // Throttled raycast hover check while closed hero laptop sits idle (zero React re-renders)
        if (phaseRef.current === 'closed_hero') {
          hoverCheckAccum += dt;
          if (hoverCheckAccum > 0.08) {
            hoverCheckAccum = 0;
            raycaster.setFromCamera(scratchRayPtr, camera);
            const hits = raycaster.intersectObjects([lidBodyMesh, outerPlateMesh], false);
            document.body.style.cursor = hits.length > 0 ? 'pointer' : '';
          }
        } else if (document.body.style.cursor === 'pointer') {
          document.body.style.cursor = '';
        }

        // Project 3D OLED screen corners into crisp device pixel coordinates (zero CSS blur)
        const overlayEl = screenOverlayRef.current;
        if (overlayEl) {
          if (dOsOp > 0.02 && dStageOp > 0.05) {
            cornerTL.getWorldPosition(scratchTL).project(camera);
            cornerTR.getWorldPosition(scratchTR).project(camera);
            cornerBL.getWorldPosition(scratchBL).project(camera);

            const leftPx = Math.round((scratchTL.x * 0.5 + 0.5) * viewW);
            const rightPx = Math.round((scratchTR.x * 0.5 + 0.5) * viewW);
            const topPx = Math.round((-scratchTL.y * 0.5 + 0.5) * viewH);
            const bottomPx = Math.round((-scratchBL.y * 0.5 + 0.5) * viewH);

            const widthPx = Math.max(0, rightPx - leftPx);
            const heightPx = Math.max(0, bottomPx - topPx);

            overlayEl.style.left = `${leftPx}px`;
            overlayEl.style.top = `${topPx}px`;
            overlayEl.style.width = `${widthPx}px`;
            overlayEl.style.height = `${heightPx}px`;
            overlayEl.style.opacity = dOsOp.toFixed(3);
            overlayEl.style.visibility = 'visible';
            overlayEl.style.pointerEvents = dOsOp > 0.85 ? 'auto' : 'none';
          } else {
            overlayEl.style.opacity = '0';
            overlayEl.style.visibility = 'hidden';
            overlayEl.style.pointerEvents = 'none';
          }
        }

        renderer.render(scene, camera);
      } else if (screenOverlayRef.current) {
        screenOverlayRef.current.style.opacity = '0';
        screenOverlayRef.current.style.visibility = 'hidden';
        screenOverlayRef.current.style.pointerEvents = 'none';
      }

      if (isSoftwareGl) {
        afterDraw(() => tick(performance.now()));
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timeoutId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('click', onWindowClick);
      domCanvas.removeEventListener('webglcontextlost', onContextLost);
      if (document.body.style.cursor === 'pointer') {
        document.body.style.cursor = '';
      }
      envTarget.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (domCanvas.parentNode === container) {
        container.removeChild(domCanvas);
      }
    };
  }, [poseRef, screenOverlayRef, reducedMotion]);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 z-10 pointer-events-none"
      aria-hidden="true"
    />
  );
}
