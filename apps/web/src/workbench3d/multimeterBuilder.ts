import * as THREE from 'three';
import { createDmmLcdTexture, paintDmmLcd, type DmmLcdParams } from './textures';

export interface MultimeterHandle {
  group: THREE.Group;
  probeGroup: THREE.Group;
  redCable: THREE.Mesh;
  blackCable: THREE.Mesh;
  interactables: THREE.Object3D[];
  updateLcd: (params: DmmLcdParams) => void;
  setPowered: (powered: boolean, delta: number) => void;
  updateRedCable: (probeTipWorld: THREE.Vector3) => void;
  updateBlackCable: (gndClipWorld: THREE.Vector3) => void;
  dispose: () => void;
}

export function buildMultimeterAndProbe(): MultimeterHandle {
  const group = new THREE.Group();
  group.position.set(3.22, 0.0, 0.14);
  group.rotation.y = -0.26;

  const interactables: THREE.Object3D[] = [];

  // Realistic matte cream / charcoal Braun-Fluke materials
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xeae5da, roughness: 0.56, metalness: 0.04 });
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xc8c2b4, roughness: 0.65, metalness: 0.05 });
  const bezelMat = new THREE.MeshStandardMaterial({ color: 0x262b2a, roughness: 0.42, metalness: 0.1 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x3b4942,
    emissive: 0x16a34a,
    emissiveIntensity: 0.0,
    roughness: 0.3,
  });

  // Base resting plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.24, 3.05), sideMat);
  base.position.y = 0.12;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // Sloped top housing tilted slightly toward the user
  const faceGroup = new THREE.Group();
  faceGroup.position.set(0, 0.52, -0.05);
  faceGroup.rotation.x = 0.22;
  group.add(faceGroup);

  const housing = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.54, 3.12), bodyMat);
  housing.castShadow = true;
  housing.receiveShadow = true;
  faceGroup.add(housing);

  // Power LED
  const led = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 16), ledMat);
  led.position.set(-0.92, 0.275, -1.32);
  faceGroup.add(led);

  // Recessed dark LCD bezel + dynamic CanvasTexture screen
  const lcdBezel = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.06, 0.96), bezelMat);
  lcdBezel.position.set(0, 0.265, -0.78);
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
    new THREE.PlaneGeometry(1.9, 0.78),
    new THREE.MeshBasicMaterial({ map: lcdTex }),
  );
  lcdScreen.rotation.x = -Math.PI / 2;
  lcdScreen.position.set(0, 0.298, -0.78);
  faceGroup.add(lcdScreen);

  // Functional Rotary Selector Dial (turns from OFF to V~ AC when powered!)
  const dialRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.54, 0.04, 32),
    new THREE.MeshStandardMaterial({ color: 0x3b403e, roughness: 0.55 }),
  );
  dialRing.position.set(0, 0.28, 0.34);
  faceGroup.add(dialRing);

  const dialKnob = new THREE.Group();
  dialKnob.position.set(0, 0.3, 0.34);
  const knobBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.14, 32), bezelMat);
  knobBody.castShadow = true;
  const knobPointer = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.18, 0.62),
    new THREE.MeshStandardMaterial({ color: 0xd9d4c9, roughness: 0.4 }),
  );
  knobPointer.position.set(0, 0.03, -0.06);
  const knobStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.19, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xc8432b, roughness: 0.35 }),
  );
  knobStripe.position.set(0, 0.032, -0.24);
  const dialHit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.52, 0.28, 16),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  dialHit.position.y = 0.08;
  dialHit.userData = { dmmAction: 'toggle-power-or-measure' };
  dialKnob.add(knobBody, knobPointer, knobStripe, dialHit);
  faceGroup.add(dialKnob);
  interactables.push(dialHit);

  // Tactile frequency pushbuttons on the instrument (500 Hz, 1.59 kHz, 5 kHz)
  const keyColors = [0xd6d2c8, 0x155448, 0xd6d2c8];
  const freqs = [500, 1591.549431, 5000];
  freqs.forEach((f, idx) => {
    const key = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.09, 0.28),
      new THREE.MeshStandardMaterial({ color: keyColors[idx], roughness: 0.45 }),
    );
    key.position.set(-0.66 + idx * 0.66, 0.295, -0.14);
    key.castShadow = true;
    key.userData = { dmmAction: 'freq', freqHz: f };
    faceGroup.add(key);
    interactables.push(key);
  });

  // Black COM and Red VΩ banana jacks on lower front edge
  const comJack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.1, 20),
    new THREE.MeshStandardMaterial({ color: 0x1d2221, roughness: 0.4 }),
  );
  comJack.position.set(-0.56, 0.28, 1.18);
  const comHole = new THREE.Object3D();
  comHole.position.set(-0.56, 0.34, 1.18);
  faceGroup.add(comJack, comHole);

  const vJack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.1, 20),
    new THREE.MeshStandardMaterial({ color: 0xb83520, roughness: 0.38 }),
  );
  vJack.position.set(0.56, 0.28, 1.18);
  const vHole = new THREE.Object3D();
  vHole.position.set(0.56, 0.34, 1.18);
  faceGroup.add(vJack, vHole);

  // Interactive Red Test Probe (origin at exact sharp stainless needle tip!)
  const probeGroup = new THREE.Group();
  const probeInner = new THREE.Group();
  // Tilt back-right slightly so needle contacts brass turret clearly without hiding silkscreen
  probeInner.rotation.set(0.24, 0, -0.44);
  probeGroup.add(probeInner);

  const tipMat = new THREE.MeshStandardMaterial({ color: 0xd9dfdd, roughness: 0.16, metalness: 0.94 });
  const guardMat = new THREE.MeshStandardMaterial({ color: 0xc8432b, roughness: 0.38, metalness: 0.08 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x262d2c, roughness: 0.56, metalness: 0.12 });

  const needle = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.34, 16), tipMat);
  needle.rotation.x = Math.PI; // point straight down to local (0,0,0)
  needle.position.y = 0.17;
  needle.castShadow = true;

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.065, 0.2, 20), guardMat);
  collar.position.y = 0.44;
  collar.castShadow = true;

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 1.38, 20), handleMat);
  handle.position.y = 1.22;
  handle.castShadow = true;

  const gripRingGeo = new THREE.TorusGeometry(0.095, 0.015, 8, 20);
  const rA = new THREE.Mesh(gripRingGeo, guardMat);
  rA.rotation.x = Math.PI / 2;
  rA.position.y = 0.85;
  const rB = new THREE.Mesh(gripRingGeo, guardMat);
  rB.rotation.x = Math.PI / 2;
  rB.position.y = 1.02;

  const probeTail = new THREE.Object3D();
  probeTail.position.set(0, 1.92, 0);

  const probeHit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.16, 1.8, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  probeHit.position.y = 1.0;
  probeHit.userData = { isProbeHandle: true };

  probeInner.add(needle, collar, handle, rA, rB, probeTail, probeHit);
  interactables.push(probeHit);

  // Flexible silicone cables (rebuilt cleanly via CatmullRomCurve3)
  const blackCableMat = new THREE.MeshStandardMaterial({ color: 0x1e2423, roughness: 0.62 });
  const redCableMat = new THREE.MeshStandardMaterial({ color: 0xb93822, roughness: 0.52 });

  const blackCable = new THREE.Mesh(new THREE.BufferGeometry(), blackCableMat);
  blackCable.castShadow = true;
  const redCable = new THREE.Mesh(new THREE.BufferGeometry(), redCableMat);
  redCable.castShadow = true;

  let dialAngle = 0; // 0 = OFF, -0.78 = V~ AC
  let lastLcdHash = '';

  function updateLcd(params: DmmLcdParams) {
    const hash = `${params.powered}|${params.nodeLabel}|${params.frequencyHz}|${params.valueV}|${params.statusLine}|${params.isMeasuring}|${params.budgetRemaining}`;
    if (hash === lastLcdHash) return;
    lastLcdHash = hash;
    paintDmmLcd(lcdCanvas, params);
    lcdTex.needsUpdate = true;
  }

  function setPowered(powered: boolean, delta: number) {
    const targetAngle = powered ? 0.85 : 0.0;
    dialAngle = THREE.MathUtils.lerp(dialAngle, targetAngle, Math.min(1, delta * 8));
    dialKnob.rotation.y = dialAngle;
    ledMat.emissiveIntensity = THREE.MathUtils.lerp(
      ledMat.emissiveIntensity,
      powered ? 1.8 : 0.0,
      Math.min(1, delta * 8),
    );
  }

  function updateBlackCable(gndClipWorld: THREE.Vector3) {
    group.updateMatrixWorld(true);
    const start = new THREE.Vector3();
    comHole.getWorldPosition(start);
    const curve = new THREE.CatmullRomCurve3([
      start,
      new THREE.Vector3(start.x - 0.12, 0.25, start.z + 0.65),
      new THREE.Vector3(1.15, 0.055, 2.28),
      new THREE.Vector3(-0.35, 0.055, 1.98),
      new THREE.Vector3(gndClipWorld.x, 0.2, gndClipWorld.z + 0.28),
      gndClipWorld.clone(),
    ]);
    blackCable.geometry.dispose();
    blackCable.geometry = new THREE.TubeGeometry(curve, 36, 0.036, 8, false);
  }

  function updateRedCable(probeTipWorld: THREE.Vector3) {
    group.updateMatrixWorld(true);
    probeGroup.updateMatrixWorld(true);
    const start = new THREE.Vector3();
    vHole.getWorldPosition(start);
    const end = new THREE.Vector3();
    probeTail.getWorldPosition(end);

    const midX = (start.x + end.x) * 0.5 + 0.35;
    const curve = new THREE.CatmullRomCurve3([
      start,
      new THREE.Vector3(start.x + 0.15, 0.24, start.z + 0.78),
      new THREE.Vector3(Math.max(1.8, midX), 0.16, 2.45),
      new THREE.Vector3(end.x + 0.55, Math.max(0.75, end.y * 0.85), Math.max(probeTipWorld.z + 0.85, 0.9)),
      new THREE.Vector3(end.x + 0.18, end.y + 0.25, end.z + 0.15),
      end,
    ]);
    redCable.geometry.dispose();
    redCable.geometry = new THREE.TubeGeometry(curve, 32, 0.036, 8, false);
  }

  function dispose() {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    probeGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    redCable.geometry.dispose();
    blackCable.geometry.dispose();
    redCableMat.dispose();
    blackCableMat.dispose();
    lcdTex.dispose();
  }

  return {
    group,
    probeGroup,
    redCable,
    blackCable,
    interactables,
    updateLcd,
    setPowered,
    updateRedCable,
    updateBlackCable,
    dispose,
  };
}
