import * as THREE from 'three';
import type { HypothesisId, NodeId } from '../types/api';
import type { InspectablePartId } from './sceneTypes';
import { createCapacitorDiscTexture, createOpAmpTopTexture, createSilkscreenTexture } from './textures';

export const PCB_WORLD_POS = new THREE.Vector3(-1.32, 0.0, 0.04);
export const PCB_TOP_Y = 0.24;

// PCB local test point coordinates (exact Sallen-Key topology)
export const PCB_TP_A_LOCAL = new THREE.Vector3(-0.75, 0.52, 0.02);
export const PCB_TP_OUT_LOCAL = new THREE.Vector3(2.16, 0.52, 0.18);
export const PCB_GND_CLIP_LOCAL = new THREE.Vector3(0.85, 0.42, 1.32);

export interface PcbHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  tpAWorld: THREE.Vector3;
  tpOutWorld: THREE.Vector3;
  gndClipWorld: THREE.Vector3;
  faultTargetsWorld: Record<'R1' | 'R2' | 'C1' | 'C2', THREE.Vector3>;
  updateState: (params: {
    selectedNode: NodeId;
    recommendedNode: NodeId | null;
    ambiguousParts: Array<'R1' | 'R2' | 'C1' | 'C2'>;
    revealedFault: HypothesisId | null;
    pulsePhase: number;
    contactNode: NodeId | null;
  }) => void;
  dispose: () => void;
}

function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function addTraceSegment(
  parent: THREE.Group,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  material: THREE.Material,
  width = 0.068,
) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) return;
  const geo = new THREE.BoxGeometry(len + width * 0.65, 0.014, width);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set((x1 + x2) / 2, PCB_TOP_Y + 0.007, (z1 + z2) / 2);
  mesh.rotation.y = -Math.atan2(dz, dx);
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function createAxialResistor(
  partId: 'R1' | 'R2',
  x: number,
  z: number,
  goldMat: THREE.Material,
  leadMat: THREE.Material,
): { group: THREE.Group; band1Mat: THREE.MeshStandardMaterial; halo: THREE.Mesh } {
  const g = new THREE.Group();
  g.position.set(x, PCB_TOP_Y, z);

  // Solder pads
  const padGeo = new THREE.CylinderGeometry(0.095, 0.105, 0.018, 20);
  const padL = new THREE.Mesh(padGeo, goldMat);
  padL.position.set(-0.5, 0.009, 0);
  const padR = new THREE.Mesh(padGeo, goldMat);
  padR.position.set(0.5, 0.009, 0);
  g.add(padL, padR);

  // Bent metallic wire leads
  const leadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.5, 0.01, 0),
    new THREE.Vector3(-0.5, 0.17, 0),
    new THREE.Vector3(-0.34, 0.19, 0),
    new THREE.Vector3(0.34, 0.19, 0),
    new THREE.Vector3(0.5, 0.17, 0),
    new THREE.Vector3(0.5, 0.01, 0),
  ]);
  const leadMesh = new THREE.Mesh(new THREE.TubeGeometry(leadCurve, 24, 0.024, 8, false), leadMat);
  leadMesh.castShadow = true;
  g.add(leadMesh);

  // Cylindrical tan resistor body
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xdab87c,
    roughness: 0.42,
    metalness: 0.05,
  });
  const bodyGeo = new THREE.CapsuleGeometry(0.115, 0.42, 10, 24);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.rotation.z = Math.PI / 2;
  body.position.set(0, 0.19, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  body.userData = { partId };
  g.add(body);

  // 4 nominal color bands: Brown (1), Black (0), Orange (×1k), Gold (±5%) = 10 kΩ
  const bandGeo = new THREE.CylinderGeometry(0.119, 0.119, 0.052, 24, 1, true);
  const band1Mat = new THREE.MeshStandardMaterial({ color: 0x6b3d1e, roughness: 0.35 });
  const band2Mat = new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.35 });
  const band3Mat = new THREE.MeshStandardMaterial({ color: 0xd95f18, roughness: 0.35 });
  const band4Mat = new THREE.MeshStandardMaterial({ color: 0xc9a236, roughness: 0.25, metalness: 0.72 });

  const positions = [-0.18, -0.07, 0.04, 0.18];
  const mats = [band1Mat, band2Mat, band3Mat, band4Mat];
  positions.forEach((px, idx) => {
    const band = new THREE.Mesh(bandGeo, mats[idx]);
    band.rotation.z = Math.PI / 2;
    band.position.set(px, 0.19, 0);
    g.add(band);
  });

  // Translucent highlight ring for ambiguity or revealed fault
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.36, 32),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.scale.set(1.85, 0.9, 1);
  halo.position.set(0, 0.028, 0);
  g.add(halo);

  // Generous invisible collider for hover
  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(0.98, 0.42, 0.42),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.position.set(0, 0.2, 0);
  hit.userData = { partId };
  g.add(hit);

  return { group: g, band1Mat, halo };
}

function createCeramicCapacitor(
  partId: 'C1' | 'C2',
  x: number,
  z: number,
  rotationY: number,
  goldMat: THREE.Material,
  leadMat: THREE.Material,
  capTex103: THREE.Texture,
): { group: THREE.Group; discFaces: THREE.MeshStandardMaterial; halo: THREE.Mesh } {
  const g = new THREE.Group();
  g.position.set(x, PCB_TOP_Y, z);
  g.rotation.y = rotationY;

  const padGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.018, 16);
  const padL = new THREE.Mesh(padGeo, goldMat);
  padL.position.set(-0.1, 0.009, 0);
  const padR = new THREE.Mesh(padGeo, goldMat);
  padR.position.set(0.1, 0.009, 0);
  g.add(padL, padR);

  const leadGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8);
  const l1 = new THREE.Mesh(leadGeo, leadMat);
  l1.position.set(-0.1, 0.11, 0);
  const l2 = new THREE.Mesh(leadGeo, leadMat);
  l2.position.set(0.1, 0.11, 0);
  l1.castShadow = true;
  l2.castShadow = true;
  g.add(l1, l2);

  const discSideMat = new THREE.MeshStandardMaterial({
    color: 0xb86228,
    roughness: 0.32,
    metalness: 0.04,
  });
  const discFaceMat = new THREE.MeshStandardMaterial({
    map: capTex103,
    roughness: 0.3,
    metalness: 0.04,
  });
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.21, 0.09, 28),
    [discSideMat, discFaceMat, discFaceMat],
  );
  disc.rotation.x = Math.PI / 2;
  disc.position.set(0, 0.33, 0);
  disc.castShadow = true;
  disc.receiveShadow = true;
  g.add(disc);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.32, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.set(0, 0.028, 0);
  g.add(halo);

  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.6, 0.38),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.position.set(0, 0.3, 0);
  hit.userData = { partId };
  g.add(hit);

  return { group: g, discFaces: discFaceMat, halo };
}

function createBrassTurret(
  partId: 'TP_A' | 'TP_OUT',
  x: number,
  z: number,
  brassMat: THREE.Material,
): { group: THREE.Group; ring: THREE.Mesh; hit: THREE.Mesh } {
  const g = new THREE.Group();
  g.position.set(x, PCB_TOP_Y, z);

  // Turned brass turret profile using LatheGeometry
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.145, 0.0),
    new THREE.Vector2(0.145, 0.04),
    new THREE.Vector2(0.075, 0.06),
    new THREE.Vector2(0.075, 0.21),
    new THREE.Vector2(0.135, 0.23),
    new THREE.Vector2(0.135, 0.28),
    new THREE.Vector2(0.01, 0.28),
  ];
  const turret = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), brassMat);
  turret.castShadow = true;
  turret.receiveShadow = true;
  g.add(turret);

  // Contact / recommendation halo ring on PCB top
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.25, 32),
    new THREE.MeshBasicMaterial({
      color: 0x0f766e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.028, 0);
  g.add(ring);

  const hit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.62, 16),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.position.set(0, 0.28, 0);
  hit.userData = { partId, testNode: partId === 'TP_A' ? 'A' : 'VOUT' };
  g.add(hit);

  return { group: g, ring, hit };
}

export function buildSallenKeyPcb(): PcbHandle {
  const group = new THREE.Group();
  group.position.copy(PCB_WORLD_POS);

  const interactables: THREE.Object3D[] = [];
  const capTex103 = createCapacitorDiscTexture('103');
  const capTex203 = createCapacitorDiscTexture('203');
  const silkTex = createSilkscreenTexture();
  const opAmpTex = createOpAmpTopTexture();

  // Shared realistic materials
  const solderMaskMat = new THREE.MeshStandardMaterial({
    color: 0x155448,
    roughness: 0.48,
    metalness: 0.08,
  });
  const fiberglassEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x9b8c61,
    roughness: 0.72,
    metalness: 0.0,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xdfbd67,
    roughness: 0.24,
    metalness: 0.85,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9ad46,
    roughness: 0.22,
    metalness: 0.9,
  });
  const leadMat = new THREE.MeshStandardMaterial({
    color: 0xd4dad8,
    roughness: 0.2,
    metalness: 0.92,
  });
  const screwMat = new THREE.MeshStandardMaterial({
    color: 0xc9d0ce,
    roughness: 0.26,
    metalness: 0.88,
  });

  // FR-4 substrate with beveled edges (5.8 × 3.4 × 0.14)
  const boardGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(5.8, 3.4, 0.2), {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  boardGeo.rotateX(Math.PI / 2);
  const board = new THREE.Mesh(boardGeo, [solderMaskMat, fiberglassEdgeMat]);
  // ExtrudeGeometry bevelThickness (0.015) rises above position.y, so offset down
  // to make the true solder-mask top surface exactly PCB_TOP_Y (0.24).
  board.position.y = PCB_TOP_Y - 0.015;
  board.castShadow = true;
  board.receiveShadow = true;
  group.add(board);

  // Corner brass standoffs & Phillips screws
  const standoffGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.12, 16);
  const screwHeadGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.045, 20);
  const corners: Array<[number, number]> = [
    [-2.62, -1.42],
    [2.62, -1.42],
    [-2.62, 1.42],
    [2.62, 1.42],
  ];
  for (const [cx, cz] of corners) {
    const so = new THREE.Mesh(standoffGeo, brassMat);
    so.position.set(cx, 0.055, cz);
    so.castShadow = true;
    const head = new THREE.Mesh(screwHeadGeo, screwMat);
    head.position.set(cx, PCB_TOP_Y + 0.032, cz);
    head.castShadow = true;
    group.add(so, head);
  }

  // White silkscreen top overlay
  const silk = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 3.4),
    new THREE.MeshBasicMaterial({ map: silkTex, transparent: true, depthWrite: false }),
  );
  silk.rotation.x = -Math.PI / 2;
  silk.position.y = PCB_TOP_Y + 0.016;
  group.add(silk);

  // Exact Sallen-Key gold copper traces:
  // Vin -> R1 -> TP-A -> R2 -> Node B -> Op-Amp (+)
  addTraceSegment(group, -2.42, 0.02, -2.1, 0.02, goldMat);
  addTraceSegment(group, -1.1, 0.02, -0.75, 0.02, goldMat);
  addTraceSegment(group, -0.75, 0.02, -0.45, 0.02, goldMat);
  addTraceSegment(group, 0.55, 0.02, 0.85, 0.02, goldMat);
  addTraceSegment(group, 0.85, 0.02, 1.15, 0.02, goldMat);

  // C1 feedback bridge: TP-A (-0.75, 0.02) -> (-0.75, -1.04) -> C1 -> (2.16, -1.04) -> TP-OUT (2.16, 0.18)
  addTraceSegment(group, -0.75, 0.02, -0.75, -1.04, goldMat);
  addTraceSegment(group, -0.75, -1.04, 0.65, -1.04, goldMat);
  addTraceSegment(group, 0.85, -1.04, 2.16, -1.04, goldMat);
  addTraceSegment(group, 2.16, -1.04, 2.16, 0.18, goldMat);

  // C2 shunt branch: Node B (0.85, 0.02) -> C2 -> GND (0.85, 1.32)
  addTraceSegment(group, 0.85, 0.02, 0.85, 0.68, goldMat);
  addTraceSegment(group, 0.85, 0.88, 0.85, 1.32, goldMat);

  // Op-Amp output -> TP-OUT -> Vout
  addTraceSegment(group, 1.88, 0.18, 2.52, 0.18, goldMat);

  // Explicit Unity-gain feedback: TP-OUT (2.16, 0.18) -> (2.16, 1.00) -> (1.02, 1.00) -> (1.02, 0.34) -> Op-Amp (-)
  addTraceSegment(group, 2.16, 0.18, 2.16, 1.0, goldMat, 0.056);
  addTraceSegment(group, 2.16, 1.0, 1.02, 1.0, goldMat, 0.056);
  addTraceSegment(group, 1.02, 1.0, 1.02, 0.34, goldMat, 0.056);
  addTraceSegment(group, 1.02, 0.34, 1.15, 0.34, goldMat, 0.056);

  // Terminal pins: Vin, Vout, Node B (flush via), GND lug + black reference clip
  const termGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 20);
  const vinPin = new THREE.Mesh(termGeo, brassMat);
  vinPin.position.set(-2.42, PCB_TOP_Y + 0.04, 0.02);
  vinPin.userData = { partId: 'VIN' as InspectablePartId };
  const vinHit = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 12), new THREE.MeshBasicMaterial({ visible: false }));
  vinHit.position.set(-2.42, PCB_TOP_Y + 0.15, 0.02);
  vinHit.userData = { partId: 'VIN' as InspectablePartId };
  group.add(vinPin, vinHit);
  interactables.push(vinHit);

  const voutPin = new THREE.Mesh(termGeo, brassMat);
  voutPin.position.set(2.52, PCB_TOP_Y + 0.04, 0.18);
  group.add(voutPin);

  // Flush internal via Node B (clearly non-turret!)
  const nodeBVia = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 18), goldMat);
  nodeBVia.position.set(0.85, PCB_TOP_Y + 0.012, 0.02);
  const nodeBHit = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.25, 12), new THREE.MeshBasicMaterial({ visible: false }));
  nodeBHit.position.set(0.85, PCB_TOP_Y + 0.12, 0.02);
  nodeBHit.userData = { partId: 'NODE_B' as InspectablePartId };
  group.add(nodeBVia, nodeBHit);
  interactables.push(nodeBHit);

  // GND reference lug + attached black clip
  const gndLug = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 18), leadMat);
  gndLug.position.set(0.85, PCB_TOP_Y + 0.07, 1.32);
  const gndClipMat = new THREE.MeshStandardMaterial({ color: 0x1e2224, roughness: 0.55 });
  const gndClip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.18), gndClipMat);
  gndClip.position.set(0.85, PCB_TOP_Y + 0.18, 1.32);
  gndClip.castShadow = true;
  const gndHit = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, 0.36), new THREE.MeshBasicMaterial({ visible: false }));
  gndHit.position.set(0.85, PCB_TOP_Y + 0.18, 1.32);
  gndHit.userData = { partId: 'GND' as InspectablePartId };
  group.add(gndLug, gndClip, gndHit);
  interactables.push(gndHit);

  // Axial Resistors R1 & R2
  const r1 = createAxialResistor('R1', -1.6, 0.02, goldMat, leadMat);
  const r2 = createAxialResistor('R2', 0.05, 0.02, goldMat, leadMat);
  group.add(r1.group, r2.group);
  interactables.push(r1.group.children[r1.group.children.length - 1], r2.group.children[r2.group.children.length - 1]);

  // Ceramic Disc Capacitors C1 & C2
  const c1 = createCeramicCapacitor('C1', 0.75, -1.04, 0, goldMat, leadMat, capTex103);
  const c2 = createCeramicCapacitor('C2', 0.85, 0.78, Math.PI / 2, goldMat, leadMat, capTex103);
  group.add(c1.group, c2.group);
  interactables.push(c1.group.children[c1.group.children.length - 1], c2.group.children[c2.group.children.length - 1]);

  // DIP-8 Op-Amp Follower IC
  const opGroup = new THREE.Group();
  opGroup.position.set(1.5, PCB_TOP_Y, 0.18);
  const icBodyMat = new THREE.MeshStandardMaterial({ color: 0x222625, roughness: 0.46, metalness: 0.08 });
  const icTopMat = new THREE.MeshStandardMaterial({ map: opAmpTex, roughness: 0.44, metalness: 0.05 });
  const icBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.22, 0.72),
    [icBodyMat, icBodyMat, icTopMat, icBodyMat, icBodyMat, icBodyMat],
  );
  icBody.position.y = 0.16;
  icBody.castShadow = true;
  icBody.receiveShadow = true;
  opGroup.add(icBody);

  const pinGeo = new THREE.BoxGeometry(0.11, 0.16, 0.055);
  for (let i = 0; i < 4; i += 1) {
    const pz = -0.24 + i * 0.16;
    const pL = new THREE.Mesh(pinGeo, leadMat);
    pL.position.set(-0.37, 0.08, pz);
    const pR = new THREE.Mesh(pinGeo, leadMat);
    pR.position.set(0.37, 0.08, pz);
    pL.castShadow = true;
    pR.castShadow = true;
    opGroup.add(pL, pR);
  }
  const opHit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.38, 0.84), new THREE.MeshBasicMaterial({ visible: false }));
  opHit.position.y = 0.18;
  opHit.userData = { partId: 'OPAMP' as InspectablePartId };
  opGroup.add(opHit);
  group.add(opGroup);
  interactables.push(opHit);

  // Brass Turret Test Points TP-A & TP-OUT
  const tpA = createBrassTurret('TP_A', -0.75, 0.02, brassMat);
  const tpOut = createBrassTurret('TP_OUT', 2.16, 0.18, brassMat);
  group.add(tpA.group, tpOut.group);
  interactables.push(tpA.hit, tpOut.hit);

  group.updateMatrixWorld(true);
  const tpAWorld = PCB_TP_A_LOCAL.clone().applyMatrix4(group.matrixWorld);
  const tpOutWorld = PCB_TP_OUT_LOCAL.clone().applyMatrix4(group.matrixWorld);
  const gndClipWorld = PCB_GND_CLIP_LOCAL.clone().applyMatrix4(group.matrixWorld);

  const faultTargetsWorld: Record<'R1' | 'R2' | 'C1' | 'C2', THREE.Vector3> = {
    R1: new THREE.Vector3(-1.6, 0.42, 0.02).applyMatrix4(group.matrixWorld),
    R2: new THREE.Vector3(0.05, 0.42, 0.02).applyMatrix4(group.matrixWorld),
    C1: new THREE.Vector3(0.75, 0.56, -1.04).applyMatrix4(group.matrixWorld),
    C2: new THREE.Vector3(0.85, 0.56, 0.78).applyMatrix4(group.matrixWorld),
  };

  const partMeshes = { R1: r1, R2: r2, C1: c1, C2: c2 };

  function updateState(params: {
    selectedNode: NodeId;
    recommendedNode: NodeId | null;
    ambiguousParts: Array<'R1' | 'R2' | 'C1' | 'C2'>;
    revealedFault: HypothesisId | null;
    pulsePhase: number;
    contactNode: NodeId | null;
  }) {
    const pulse = 0.48 + 0.35 * Math.sin(params.pulsePhase * 4.2);

    // STRICT HIDDEN-TRUTH PROTECTION:
    // Show nominal 10 kΩ (Brown band) and 10 nF (103) unless outcome has revealed truth.
    r1.band1Mat.color.setHex(params.revealedFault === 'H1' ? 0xc8231c : 0x6b3d1e);
    r2.band1Mat.color.setHex(params.revealedFault === 'H2' ? 0xc8231c : 0x6b3d1e);
    c1.discFaces.map = params.revealedFault === 'H3' ? capTex203 : capTex103;
    c2.discFaces.map = params.revealedFault === 'H4' ? capTex203 : capTex103;
    c1.discFaces.needsUpdate = true;
    c2.discFaces.needsUpdate = true;

    // Reset all halos first
    (['R1', 'R2', 'C1', 'C2'] as const).forEach((id) => {
      const m = partMeshes[id].halo.material as THREE.MeshBasicMaterial;
      m.opacity = 0;
    });

    // Ambiguity highlights (strictly from server ambiguity_groups)
    for (const partId of params.ambiguousParts) {
      const m = partMeshes[partId].halo.material as THREE.MeshBasicMaterial;
      m.color.setHex(0xf59e0b);
      m.opacity = 0.62 + 0.26 * Math.sin(params.pulsePhase * 3.2);
    }

    // Revealed fault highlight ONLY after outcome !== null
    if (params.revealedFault && params.revealedFault !== 'H0') {
      const revealedKey =
        params.revealedFault === 'H1'
          ? 'R1'
          : params.revealedFault === 'H2'
            ? 'R2'
            : params.revealedFault === 'H3'
              ? 'C1'
              : 'C2';
      const m = partMeshes[revealedKey].halo.material as THREE.MeshBasicMaterial;
      m.color.setHex(0x10b981);
      m.opacity = 0.72;
    }

    // Test point turret rings
    const updateRing = (ring: THREE.Mesh, node: NodeId) => {
      const mat = ring.material as THREE.MeshBasicMaterial;
      if (params.recommendedNode === node) {
        mat.color.setHex(0xd97706);
        mat.opacity = pulse;
        const sc = 1.0 + 0.22 * Math.sin(params.pulsePhase * 4.2);
        ring.scale.set(sc, sc, 1);
      } else if (params.contactNode === node) {
        mat.color.setHex(0x0f766e);
        mat.opacity = 0.85;
        ring.scale.set(1.05, 1.05, 1);
      } else if (params.selectedNode === node) {
        mat.color.setHex(0x2563eb);
        mat.opacity = 0.52;
        ring.scale.set(1, 1, 1);
      } else {
        mat.opacity = 0;
        ring.scale.set(1, 1, 1);
      }
    };

    updateRing(tpA.ring, 'A');
    updateRing(tpOut.ring, 'VOUT');
  }

  function dispose() {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    capTex103.dispose();
    capTex203.dispose();
    silkTex.dispose();
    opAmpTex.dispose();
  }

  return {
    group,
    interactables,
    tpAWorld,
    tpOutWorld,
    gndClipWorld,
    faultTargetsWorld,
    updateState,
    dispose,
  };
}
