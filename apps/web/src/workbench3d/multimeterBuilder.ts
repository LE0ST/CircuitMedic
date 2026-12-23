import * as THREE from 'three';
import type { ResolvedTheme } from '../theme/theme';
import {
  createDmmFaceplateTexture,
  createDmmLcdTexture,
  createSoftShadowTexture,
  paintDmmLcd,
  type DmmLcdParams,
} from './textures';

export interface MultimeterHandle {
  group: THREE.Group;
  probeGroup: THREE.Group;
  redCable: THREE.Mesh;
  blackCable: THREE.Mesh;
  interactables: THREE.Object3D[];
  updateLcd: (params: DmmLcdParams) => void;
  setControlState: (powered: boolean, freqHz: number, delta: number, instant?: boolean) => void;
  updateRedCable: (probeTipWorld: THREE.Vector3) => void;
  updateBlackCable: (gndClipWorld: THREE.Vector3) => void;
  setThemeStyle?: (theme: ResolvedTheme, isPerf: boolean) => void;
  dispose: () => void;
}

const CATALOG_FREQS = [500, 1591.549431, 5000] as const;

function dialAngleForState(powered: boolean, freqHz: number): number {
  if (!powered) return 1.1; // OFF (upper-left mark)
  if (Math.abs(freqHz - 500) < 20) return 0.45;
  if (Math.abs(freqHz - 5000) < 50) return -0.55;
  return 0.0; // f0 = 1,591.55 Hz (straight up)
}

export function buildMultimeterAndProbe(): MultimeterHandle {
  const group = new THREE.Group();
  group.position.set(2.96, 0.0, 0.06);
  group.rotation.y = -0.24;

  const interactables: THREE.Object3D[] = [];
  const softShadowTex = createSoftShadowTexture();
  const faceplateTex = createDmmFaceplateTexture();

  // Realistic matte cream / charcoal Braun-Fluke materials
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe3ddd0, roughness: 0.54, metalness: 0.04 });
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xc0b9aa, roughness: 0.65, metalness: 0.05 });
  const bezelMat = new THREE.MeshStandardMaterial({ color: 0x242a28, roughness: 0.42, metalness: 0.1 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x3b4942,
    emissive: 0x16a34a,
    emissiveIntensity: 0.0,
    roughness: 0.3,
  });

  // Soft AO contact shadow beneath DMM base plinth
  const dmmShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 3.85),
    new THREE.MeshBasicMaterial({ map: softShadowTex, transparent: true, depthWrite: false }),
  );
  dmmShadow.rotation.x = -Math.PI / 2;
  dmmShadow.position.set(0.06, 0.004, 0.08);
  group.add(dmmShadow);

  // Base resting plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.24, 3.05), sideMat);
  base.position.y = 0.12;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // Sloped top housing tilted gently toward the user
  const faceGroup = new THREE.Group();
  faceGroup.position.set(0, 0.52, -0.04);
  faceGroup.rotation.x = 0.22;
  group.add(faceGroup);

  const housing = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.54, 3.12), bodyMat);
  housing.castShadow = true;
  housing.receiveShadow = true;
  faceGroup.add(housing);

  // Crisp printed faceplate overlay
  const faceplate = new THREE.Mesh(
    new THREE.PlaneGeometry(2.42, 3.12),
    new THREE.MeshBasicMaterial({ map: faceplateTex, transparent: true, depthWrite: false }),
  );
  faceplate.rotation.x = -Math.PI / 2;
  faceplate.position.y = 0.273;
  faceGroup.add(faceplate);

  // Power LED
  const led = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 16), ledMat);
  led.position.set(-0.94, 0.275, -1.36);
  faceGroup.add(led);

  // Recessed dark LCD bezel + dynamic CanvasTexture screen
  const lcdBezel = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.058, 0.84), bezelMat);
  lcdBezel.position.set(0, 0.268, -0.82);
  faceGroup.add(lcdBezel);

  const initialLcd: DmmLcdParams = {
    powered: false,
    nodeLabel: 'STANDBY',
    frequencyHz: 1591.549431,
    valueV: null,
    statusLine: 'OFF',
    isMeasuring: false,
    budgetRemaining: 6,
    budgetInitial: 6,
  };
  const { canvas: lcdCanvas, texture: lcdTex } = createDmmLcdTexture(initialLcd);
  const lcdScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.94, 0.69),
    new THREE.MeshBasicMaterial({ map: lcdTex }),
  );
  lcdScreen.rotation.x = -Math.PI / 2;
  lcdScreen.position.set(0, 0.301, -0.82);
  faceGroup.add(lcdScreen);

  // Tactile frequency pushbuttons (500 Hz, f0 1.59 kHz, 5 kHz)
  const keyMeshes: THREE.Mesh[] = [];
  const keyMats: THREE.MeshStandardMaterial[] = [];
  CATALOG_FREQS.forEach((f, idx) => {
    const mat = new THREE.MeshStandardMaterial({ color: 0xd6d2c8, roughness: 0.44 });
    const key = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.085, 0.22), mat);
    key.position.set(-0.66 + idx * 0.66, 0.3, -0.22);
    key.castShadow = true;
    key.userData = { dmmAction: 'freq', freqHz: f };
    faceGroup.add(key);
    interactables.push(key);
    keyMeshes.push(key);
    keyMats.push(mat);
  });

  // Functional Rotary Selector Dial (cycles OFF / 500 Hz / 1.59 kHz / 5 kHz — never spends credits)
  const dialRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.42, 0.04, 32),
    new THREE.MeshStandardMaterial({ color: 0x3b403e, roughness: 0.55 }),
  );
  dialRing.position.set(-0.28, 0.282, 0.56);
  faceGroup.add(dialRing);

  const dialKnob = new THREE.Group();
  dialKnob.position.set(-0.28, 0.305, 0.56);
  const knobBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.14, 32), bezelMat);
  knobBody.castShadow = true;
  const knobPointer = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.17, 0.48),
    new THREE.MeshStandardMaterial({ color: 0xd9d4c9, roughness: 0.4 }),
  );
  knobPointer.position.set(0, 0.03, -0.04);
  const knobStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.18, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xc8432b, roughness: 0.35 }),
  );
  knobStripe.position.set(0, 0.034, -0.18);
  const dialHit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.44, 0.44, 0.28, 16),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  dialHit.position.y = 0.08;
  dialHit.userData = { dmmAction: 'cycle-freq' };
  dialKnob.add(knobBody, knobPointer, knobStripe, dialHit);
  faceGroup.add(dialKnob);
  interactables.push(dialHit);

  // Explicit tactile MEAS button (ONLY button on the 3D DMM that submits a measurement)
  const measBtnMat = new THREE.MeshStandardMaterial({ color: 0xc8432b, roughness: 0.38 });
  const measBtnBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.045, 0.42), bezelMat);
  measBtnBase.position.set(0.72, 0.285, 0.5);
  const measBtnCap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.095, 0.34), measBtnMat);
  measBtnCap.position.set(0.72, 0.32, 0.5);
  measBtnCap.castShadow = true;
  measBtnCap.userData = { dmmAction: 'measure' };
  faceGroup.add(measBtnBase, measBtnCap);
  interactables.push(measBtnCap);

  // Molded COM (black) and VΩ (red) banana jacks + plugs with strain-relief boots
  const comJack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.135, 0.135, 0.09, 20),
    new THREE.MeshStandardMaterial({ color: 0x1d2221, roughness: 0.42 }),
  );
  comJack.position.set(-0.56, 0.285, 1.18);
  const comPlug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.098, 0.16, 16),
    new THREE.MeshStandardMaterial({ color: 0x171b1a, roughness: 0.48 }),
  );
  comPlug.position.set(-0.56, 0.36, 1.18);
  const comHole = new THREE.Object3D();
  comHole.position.set(-0.56, 0.44, 1.18);
  faceGroup.add(comJack, comPlug, comHole);

  const vJack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.135, 0.135, 0.09, 20),
    new THREE.MeshStandardMaterial({ color: 0xa62e1b, roughness: 0.4 }),
  );
  vJack.position.set(0.56, 0.285, 1.18);
  const vPlug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.098, 0.16, 16),
    new THREE.MeshStandardMaterial({ color: 0xc8432b, roughness: 0.44 }),
  );
  vPlug.position.set(0.56, 0.36, 1.18);
  const vHole = new THREE.Object3D();
  vHole.position.set(0.56, 0.44, 1.18);
  faceGroup.add(vJack, vPlug, vHole);

  // Interactive Red Test Probe (origin at exact sharp stainless needle tip!)
  const probeGroup = new THREE.Group();
  const probeInner = new THREE.Group();
  probeInner.rotation.set(0.24, 0, -0.32);
  probeGroup.add(probeInner);

  const tipMat = new THREE.MeshStandardMaterial({ color: 0xd9dfdd, roughness: 0.16, metalness: 0.94 });
  const guardMat = new THREE.MeshStandardMaterial({ color: 0xc8432b, roughness: 0.38, metalness: 0.08 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x242b2a, roughness: 0.56, metalness: 0.12 });

  const needle = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.34, 16), tipMat);
  needle.rotation.x = Math.PI;
  needle.position.y = 0.17;
  needle.castShadow = true;

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.064, 0.2, 20), guardMat);
  collar.position.y = 0.44;
  collar.castShadow = true;

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.084, 1.36, 20), handleMat);
  handle.position.y = 1.21;
  handle.castShadow = true;

  const gripRingGeo = new THREE.TorusGeometry(0.095, 0.015, 8, 20);
  const rA = new THREE.Mesh(gripRingGeo, guardMat);
  rA.rotation.x = Math.PI / 2;
  rA.position.y = 0.84;
  const rB = new THREE.Mesh(gripRingGeo, guardMat);
  rB.rotation.x = Math.PI / 2;
  rB.position.y = 1.01;

  const probeTail = new THREE.Object3D();
  probeTail.position.set(0, 1.9, 0);

  // Larger forgiving collider for mouse/touch dragging
  const probeHit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.2, 1.88, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  probeHit.position.y = 0.98;
  probeHit.userData = { isProbeHandle: true };

  probeInner.add(needle, collar, handle, rA, rB, probeTail, probeHit);
  interactables.push(probeHit);

  // Flexible silicone cables routed strictly along the front/right mat perimeter (never covering PCB parts!)
  const blackCableMat = new THREE.MeshStandardMaterial({ color: 0x1e2423, roughness: 0.62 });
  const redCableMat = new THREE.MeshStandardMaterial({ color: 0xb93822, roughness: 0.52 });

  const blackCable = new THREE.Mesh(new THREE.BufferGeometry(), blackCableMat);
  blackCable.castShadow = true;
  const redCable = new THREE.Mesh(new THREE.BufferGeometry(), redCableMat);
  redCable.castShadow = true;

  let dialAngle = 1.1;
  let lastLcdHash = '';

  function updateLcd(params: DmmLcdParams) {
    const hash = `${params.powered}|${params.nodeLabel}|${params.frequencyHz}|${params.valueV}|${params.statusLine}|${params.isMeasuring}|${params.budgetRemaining}`;
    if (hash === lastLcdHash) return;
    lastLcdHash = hash;
    paintDmmLcd(lcdCanvas, params);
    lcdTex.needsUpdate = true;
  }

  function setControlState(powered: boolean, freqHz: number, delta: number, instant = false) {
    const targetAngle = dialAngleForState(powered, freqHz);
    if (instant) {
      dialAngle = targetAngle;
      ledMat.emissiveIntensity = powered ? 1.8 : 0.0;
    } else {
      const k = Math.min(1, delta * 9);
      dialAngle = THREE.MathUtils.lerp(dialAngle, targetAngle, k);
      ledMat.emissiveIntensity = THREE.MathUtils.lerp(
        ledMat.emissiveIntensity,
        powered ? 1.8 : 0.0,
        k,
      );
    }
    dialKnob.rotation.y = dialAngle;

    CATALOG_FREQS.forEach((f, idx) => {
      const active = powered && Math.abs(freqHz - f) < 50;
      keyMats[idx].color.setHex(active ? 0x155448 : 0xd6d2c8);
      keyMeshes[idx].position.y = active ? 0.282 : 0.3;
    });
  }

  function updateBlackCable(gndClipWorld: THREE.Vector3) {
    group.updateMatrixWorld(true);
    const start = new THREE.Vector3();
    comHole.getWorldPosition(start);
    const curve = new THREE.CatmullRomCurve3([
      start,
      new THREE.Vector3(start.x - 0.14, 0.2, start.z + 0.72),
      new THREE.Vector3(1.1, 0.055, 2.38),
      new THREE.Vector3(-0.6, 0.055, 2.18),
      new THREE.Vector3(gndClipWorld.x, 0.16, gndClipWorld.z + 0.44),
      new THREE.Vector3(gndClipWorld.x, gndClipWorld.y - 0.03, gndClipWorld.z + 0.22),
    ]);
    blackCable.geometry.dispose();
    blackCable.geometry = new THREE.TubeGeometry(curve, 32, 0.034, 8, false);
  }

  function updateRedCable(probeTipWorld: THREE.Vector3) {
    group.updateMatrixWorld(true);
    probeGroup.updateMatrixWorld(true);
    const start = new THREE.Vector3();
    vHole.getWorldPosition(start);
    const end = new THREE.Vector3();
    probeTail.getWorldPosition(end);

    const sweepZ = Math.max(2.35, probeTipWorld.z + 1.15);
    const curve = new THREE.CatmullRomCurve3([
      start,
      new THREE.Vector3(start.x + 0.14, 0.22, start.z + 0.76),
      new THREE.Vector3(Math.max(1.9, (start.x + end.x) * 0.5 + 0.4), 0.16, sweepZ),
      new THREE.Vector3(end.x + 0.58, Math.max(0.85, end.y * 0.78), Math.max(probeTipWorld.z + 0.9, 1.2)),
      new THREE.Vector3(end.x + 0.16, end.y + 0.22, end.z + 0.14),
      end,
    ]);
    redCable.geometry.dispose();
    redCable.geometry = new THREE.TubeGeometry(curve, 28, 0.034, 8, false);
    redCable.geometry.computeBoundingSphere();
    redCable.updateMatrixWorld(true);
  }

  function dispose() {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    [group, probeGroup].forEach((root) => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          geos.add(obj.geometry);
          if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
          else mats.add(obj.material);
        }
      });
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    redCable.geometry.dispose();
    blackCable.geometry.dispose();
    redCableMat.dispose();
    blackCableMat.dispose();
    lcdTex.dispose();
    faceplateTex.dispose();
    softShadowTex.dispose();
  }

  function setThemeStyle(theme: ResolvedTheme, isPerf: boolean) {
    if (theme === 'dark') {
      blackCableMat.color.setHex(0x354240);
      blackCableMat.roughness = isPerf ? 0.56 : 0.36;
      blackCableMat.metalness = isPerf ? 0.08 : 0.16;
      blackCableMat.envMapIntensity = isPerf ? 0.0 : 1.0;
    } else {
      blackCableMat.color.setHex(0x1f2524);
      blackCableMat.roughness = 0.5;
      blackCableMat.metalness = 0.06;
      blackCableMat.envMapIntensity = isPerf ? 0.0 : 0.4;
    }
    tipMat.metalness = isPerf ? 0.28 : 0.94;
    tipMat.roughness = isPerf ? 0.38 : 0.16;
  }

  return {
    group,
    probeGroup,
    redCable,
    blackCable,
    interactables,
    updateLcd,
    setControlState,
    updateRedCable,
    updateBlackCable,
    setThemeStyle,
    dispose,
  };
}
