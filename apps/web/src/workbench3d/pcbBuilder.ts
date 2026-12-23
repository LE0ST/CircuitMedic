import * as THREE from 'three';
import type { ResolvedTheme } from '../theme/theme';
import type { HypothesisId, NodeId } from '../types/api';
import {
  HYPOTHESIS_TO_COMPONENT,
  type DiagnosableComponentId,
  type GuidedHighlight,
  type InspectablePartId,
} from './sceneTypes';
import {
  createCapacitorDiscTexture,
  createOpAmpTopTexture,
  createSilkscreenTexture,
  createSoftShadowTexture,
} from './textures';

export const PCB_WORLD_POS = new THREE.Vector3(-1.45, 0.0, -0.04);
export const PCB_TOP_Y = 0.24;

// PCB local test point coordinates (exact Sallen-Key topology)
export const PCB_TP_A_LOCAL = new THREE.Vector3(-0.75, 0.52, 0.02);
export const PCB_TP_OUT_LOCAL = new THREE.Vector3(2.16, 0.52, 0.18);
export const PCB_GND_CLIP_LOCAL = new THREE.Vector3(0.85, 0.43, 1.32);

export interface PcbUpdateParams {
  selectedNode: NodeId;
  availableNodes: NodeId[];
  dragHoverNode: NodeId | null;
  recommendedNode: NodeId | null;
  ambiguousParts: DiagnosableComponentId[];
  stagedComponent: DiagnosableComponentId | null;
  revealedFault: HypothesisId | null;
  selectedOutcomeComponent: DiagnosableComponentId | null;
  outcomeIsCorrect: boolean | null;
  pulsePhase: number;
  contactNode: NodeId | null;
  guidedHighlight?: GuidedHighlight;
  theme?: ResolvedTheme;
  disableVisualEffects?: boolean;
}

export interface PcbHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  tpAWorld: THREE.Vector3;
  tpOutWorld: THREE.Vector3;
  gndClipWorld: THREE.Vector3;
  faultTargetsWorld: Record<DiagnosableComponentId, THREE.Vector3>;
  updateState: (params: PcbUpdateParams) => void;
  setEffectsEnabled?: (enabled: boolean) => void;
  setPerformanceCompensation?: (enabled: boolean) => void;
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

function addHighlightStrip(
  parent: THREE.Group,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  material: THREE.Material,
  width = 0.14,
) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) return;
  const geo = new THREE.PlaneGeometry(len + width * 0.7, width);
  const mesh = new THREE.Mesh(geo, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = -Math.atan2(dz, dx);
  mesh.position.set((x1 + x2) / 2, PCB_TOP_Y + 0.0155, (z1 + z2) / 2);
  mesh.renderOrder = 1;
  parent.add(mesh);
}

interface SharedPcbResources {
  goldMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  leadMat: THREE.MeshStandardMaterial;
  solderMat: THREE.MeshStandardMaterial;
  screwMat: THREE.MeshStandardMaterial;
  resBodyGeo: THREE.LatheGeometry;
  resBandGeo: THREE.CylinderGeometry;
  resBandEndGeo: THREE.CylinderGeometry;
  padGeo: THREE.CylinderGeometry;
  filletGeo: THREE.CylinderGeometry;
  capPadGeo: THREE.CylinderGeometry;
  capFilletGeo: THREE.CylinderGeometry;
  capHitGeo: THREE.BoxGeometry;
  resHitGeo: THREE.BoxGeometry;
  band2Mat: THREE.MeshStandardMaterial;
  band3Mat: THREE.MeshStandardMaterial;
  band4Mat: THREE.MeshStandardMaterial;
  invisibleMat: THREE.MeshBasicMaterial;
}

function createResistorBodyGeometry(): THREE.LatheGeometry {
  // Subtle dog-bone axial resistor profile rotated around +Y (placed horizontally via rotation.z = PI/2)
  const pts = [
    new THREE.Vector2(0.01, -0.31),
    new THREE.Vector2(0.118, -0.29),
    new THREE.Vector2(0.128, -0.2),
    new THREE.Vector2(0.113, -0.11),
    new THREE.Vector2(0.113, 0.11),
    new THREE.Vector2(0.128, 0.2),
    new THREE.Vector2(0.118, 0.29),
    new THREE.Vector2(0.01, 0.31),
  ];
  return new THREE.LatheGeometry(pts, 24);
}

function createAxialResistor(
  partId: 'R1' | 'R2',
  x: number,
  z: number,
  res: SharedPcbResources,
): { group: THREE.Group; band1Mat: THREE.MeshStandardMaterial; halo: THREE.Mesh; hit: THREE.Mesh } {
  const g = new THREE.Group();
  g.position.set(x, PCB_TOP_Y, z);

  // Solder pads + conical silver solder fillets
  const padL = new THREE.Mesh(res.padGeo, res.goldMat);
  padL.position.set(-0.5, 0.009, 0);
  const padR = new THREE.Mesh(res.padGeo, res.goldMat);
  padR.position.set(0.5, 0.009, 0);
  const filL = new THREE.Mesh(res.filletGeo, res.solderMat);
  filL.position.set(-0.5, 0.036, 0);
  const filR = new THREE.Mesh(res.filletGeo, res.solderMat);
  filR.position.set(0.5, 0.036, 0);
  g.add(padL, padR, filL, filR);

  // Bent tinned wire leads
  const leadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.5, 0.01, 0),
    new THREE.Vector3(-0.5, 0.165, 0),
    new THREE.Vector3(-0.34, 0.19, 0),
    new THREE.Vector3(0.34, 0.19, 0),
    new THREE.Vector3(0.5, 0.165, 0),
    new THREE.Vector3(0.5, 0.01, 0),
  ]);
  const leadMesh = new THREE.Mesh(
    new THREE.TubeGeometry(leadCurve, 20, 0.024, 8, false),
    res.leadMat,
  );
  leadMesh.castShadow = true;
  g.add(leadMesh);

  // Tan dog-bone resistor body
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xd9b77c,
    roughness: 0.42,
    metalness: 0.04,
  });
  const body = new THREE.Mesh(res.resBodyGeo, bodyMat);
  body.rotation.z = Math.PI / 2;
  body.position.set(0, 0.19, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  body.userData = { partId };
  g.add(body);

  // IEC 4-band nominal color code: Brown (1), Black (0), Orange (×1k), Gold (±5%) = 10 kΩ
  const band1Mat = new THREE.MeshStandardMaterial({ color: 0x6b3d1e, roughness: 0.34 });
  const bandConfigs = [
    { px: -0.195, geo: res.resBandEndGeo, mat: band1Mat },
    { px: -0.072, geo: res.resBandGeo, mat: res.band2Mat },
    { px: 0.048, geo: res.resBandGeo, mat: res.band3Mat },
    { px: 0.195, geo: res.resBandEndGeo, mat: res.band4Mat },
  ];
  bandConfigs.forEach((cfg) => {
    const band = new THREE.Mesh(cfg.geo, cfg.mat);
    band.rotation.z = Math.PI / 2;
    band.position.set(cfg.px, 0.19, 0);
    g.add(band);
  });

  // Translucent highlight ring for ambiguity, staged selection, or revealed outcome
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.37, 32),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.scale.set(1.88, 0.92, 1);
  halo.position.set(0, 0.029, 0);
  g.add(halo);

  const hit = new THREE.Mesh(res.resHitGeo, res.invisibleMat);
  hit.position.set(0, 0.2, 0);
  hit.userData = { partId };
  g.add(hit);

  return { group: g, band1Mat, halo, hit };
}

function createCeramicCapacitor(
  partId: 'C1' | 'C2',
  x: number,
  z: number,
  rotationY: number,
  res: SharedPcbResources,
  capTex103: THREE.Texture,
  faceCamera = false,
): { group: THREE.Group; discFaces: THREE.MeshStandardMaterial; halo: THREE.Mesh; hit: THREE.Mesh } {
  const g = new THREE.Group();
  g.position.set(x, PCB_TOP_Y, z);
  g.rotation.y = rotationY;

  const padL = new THREE.Mesh(res.capPadGeo, res.goldMat);
  padL.position.set(-0.11, 0.009, 0);
  const padR = new THREE.Mesh(res.capPadGeo, res.goldMat);
  padR.position.set(0.11, 0.009, 0);
  const filL = new THREE.Mesh(res.capFilletGeo, res.solderMat);
  filL.position.set(-0.11, 0.032, 0);
  const filR = new THREE.Mesh(res.capFilletGeo, res.solderMat);
  filR.position.set(0.11, 0.032, 0);
  g.add(padL, padR, filL, filR);

  // Splayed metallic leads rising into epoxy neck droplets.
  // When faceCamera is true (C2), pads remain vertical along B -> GND while leads twist gently into the camera-facing disc neck.
  const leadCurveL = faceCamera
    ? new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.11, 0.01, 0),
        new THREE.Vector3(-0.09, 0.09, 0.03),
        new THREE.Vector3(-0.02, 0.19, 0.068),
      ])
    : new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.11, 0.01, 0),
        new THREE.Vector3(-0.11, 0.09, 0),
        new THREE.Vector3(-0.08, 0.2, 0),
      ]);
  const leadCurveR = faceCamera
    ? new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.11, 0.01, 0),
        new THREE.Vector3(0.09, 0.09, -0.03),
        new THREE.Vector3(0.02, 0.19, -0.068),
      ])
    : new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.11, 0.01, 0),
        new THREE.Vector3(0.11, 0.09, 0),
        new THREE.Vector3(0.08, 0.2, 0),
      ]);
  const l1 = new THREE.Mesh(new THREE.TubeGeometry(leadCurveL, 10, 0.018, 6, false), res.leadMat);
  const l2 = new THREE.Mesh(new THREE.TubeGeometry(leadCurveR, 10, 0.018, 6, false), res.leadMat);
  l1.castShadow = true;
  l2.castShadow = true;
  g.add(l1, l2);

  const discGroup = new THREE.Group();
  if (faceCamera) {
    // Cancel group rotationY so the ceramic disc stamp (103/203) faces the camera upright.
    discGroup.rotation.y = -rotationY;
  }
  g.add(discGroup);

  const discSideMat = new THREE.MeshStandardMaterial({
    color: 0xb86228,
    roughness: 0.3,
    metalness: 0.04,
  });
  // Epoxy neck droplets covering top of leads
  const neckGeo = new THREE.SphereGeometry(0.048, 12, 10);
  const neckL = new THREE.Mesh(neckGeo, discSideMat);
  neckL.position.set(-0.075, 0.17, 0);
  const neckR = new THREE.Mesh(neckGeo, discSideMat);
  neckR.position.set(0.075, 0.17, 0);
  discGroup.add(neckL, neckR);

  const discFaceMat = new THREE.MeshStandardMaterial({
    map: capTex103,
    roughness: 0.28,
    metalness: 0.04,
  });
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.215, 0.215, 0.095, 28),
    [discSideMat, discFaceMat, discFaceMat],
  );
  disc.rotation.x = Math.PI / 2;
  disc.position.set(0, 0.34, 0);
  disc.castShadow = true;
  disc.receiveShadow = true;
  discGroup.add(disc);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.33, 28),
    new THREE.MeshBasicMaterial({
      color: 0x4f46e5,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.set(0, 0.029, 0);
  g.add(halo);

  const hit = new THREE.Mesh(res.capHitGeo, res.invisibleMat);
  hit.position.set(0, 0.3, 0);
  hit.userData = { partId };
  discGroup.add(hit);

  return { group: g, discFaces: discFaceMat, halo, hit };
}

function createBrassTurret(
  partId: 'TP_A' | 'TP_OUT',
  x: number,
  z: number,
  res: SharedPcbResources,
): { group: THREE.Group; ring: THREE.Mesh; hit: THREE.Mesh } {
  const g = new THREE.Group();
  g.position.set(x, PCB_TOP_Y, z);

  // Turned brass turret profile using LatheGeometry + solder base ring
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.15, 0.0),
    new THREE.Vector2(0.15, 0.042),
    new THREE.Vector2(0.075, 0.062),
    new THREE.Vector2(0.075, 0.21),
    new THREE.Vector2(0.14, 0.232),
    new THREE.Vector2(0.14, 0.285),
    new THREE.Vector2(0.01, 0.285),
  ];
  const turret = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), res.brassMat);
  turret.castShadow = true;
  turret.receiveShadow = true;
  g.add(turret);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.185, 0.265, 32),
    new THREE.MeshBasicMaterial({
      color: 0x0f766e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.03, 0);
  g.add(ring);

  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.64, 16), res.invisibleMat);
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
  const softShadowTex = createSoftShadowTexture();

  // Shared lightweight materials & geometries
  const res: SharedPcbResources = {
    goldMat: new THREE.MeshStandardMaterial({ color: 0xdfbd67, roughness: 0.24, metalness: 0.85 }),
    brassMat: new THREE.MeshStandardMaterial({ color: 0xd9ad46, roughness: 0.22, metalness: 0.9 }),
    leadMat: new THREE.MeshStandardMaterial({ color: 0xd4dad8, roughness: 0.2, metalness: 0.92 }),
    solderMat: new THREE.MeshStandardMaterial({ color: 0xdde3e2, roughness: 0.16, metalness: 0.94 }),
    screwMat: new THREE.MeshStandardMaterial({ color: 0xc9d0ce, roughness: 0.26, metalness: 0.88 }),
    resBodyGeo: createResistorBodyGeometry(),
    resBandGeo: new THREE.CylinderGeometry(0.118, 0.118, 0.058, 24, 1, true),
    resBandEndGeo: new THREE.CylinderGeometry(0.132, 0.132, 0.064, 24, 1, true),
    padGeo: new THREE.CylinderGeometry(0.098, 0.108, 0.018, 18),
    filletGeo: new THREE.CylinderGeometry(0.032, 0.082, 0.044, 14),
    capPadGeo: new THREE.CylinderGeometry(0.082, 0.092, 0.018, 16),
    capFilletGeo: new THREE.CylinderGeometry(0.028, 0.068, 0.038, 12),
    capHitGeo: new THREE.BoxGeometry(0.58, 0.62, 0.42),
    resHitGeo: new THREE.BoxGeometry(1.06, 0.46, 0.46),
    band2Mat: new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.35 }),
    band3Mat: new THREE.MeshStandardMaterial({ color: 0xd95f18, roughness: 0.35 }),
    band4Mat: new THREE.MeshStandardMaterial({ color: 0xc9a236, roughness: 0.24, metalness: 0.72 }),
    invisibleMat: new THREE.MeshBasicMaterial({ visible: false }),
  };

  // Soft AO contact shadow beneath PCB on cutting mat
  const pcbShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(6.7, 4.3),
    new THREE.MeshBasicMaterial({ map: softShadowTex, transparent: true, depthWrite: false }),
  );
  pcbShadow.rotation.x = -Math.PI / 2;
  pcbShadow.position.set(0.04, 0.004, 0.06);
  group.add(pcbShadow);

  // FR-4 substrate with beveled edges
  const solderMaskMat = new THREE.MeshStandardMaterial({
    color: 0x155448,
    roughness: 0.46,
    metalness: 0.08,
  });
  const fiberglassEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x9b8c61,
    roughness: 0.72,
    metalness: 0.0,
  });
  const boardGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(5.8, 3.4, 0.2), {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  boardGeo.rotateX(Math.PI / 2);
  const board = new THREE.Mesh(boardGeo, [solderMaskMat, fiberglassEdgeMat]);
  board.position.y = PCB_TOP_Y - 0.015;
  board.castShadow = true;
  board.receiveShadow = true;
  group.add(board);

  // Corner hex brass standoffs, annular rings & Phillips cross-slotted screws
  const standoffGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.12, 6);
  const annularGeo = new THREE.RingGeometry(0.115, 0.165, 22);
  const screwHeadGeo = new THREE.CylinderGeometry(0.112, 0.112, 0.046, 20);
  const slotGeoA = new THREE.BoxGeometry(0.13, 0.014, 0.028);
  const slotGeoB = new THREE.BoxGeometry(0.028, 0.014, 0.13);
  const slotMat = new THREE.MeshStandardMaterial({ color: 0x3b403e, roughness: 0.7 });
  const corners: Array<[number, number]> = [
    [-2.62, -1.42],
    [2.62, -1.42],
    [-2.62, 1.42],
    [2.62, 1.42],
  ];
  for (const [cx, cz] of corners) {
    const so = new THREE.Mesh(standoffGeo, res.brassMat);
    so.position.set(cx, 0.055, cz);
    so.castShadow = true;
    const ring = new THREE.Mesh(annularGeo, res.goldMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx, PCB_TOP_Y + 0.004, cz);
    const head = new THREE.Mesh(screwHeadGeo, res.screwMat);
    head.position.set(cx, PCB_TOP_Y + 0.032, cz);
    head.castShadow = true;
    const sA = new THREE.Mesh(slotGeoA, slotMat);
    sA.position.set(cx, PCB_TOP_Y + 0.056, cz);
    const sB = new THREE.Mesh(slotGeoB, slotMat);
    sB.position.set(cx, PCB_TOP_Y + 0.056, cz);
    group.add(so, ring, head, sA, sB);
  }

  // White silkscreen top overlay
  const silk = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 3.4),
    new THREE.MeshBasicMaterial({ map: silkTex, transparent: true, depthWrite: false }),
  );
  silk.rotation.x = -Math.PI / 2;
  silk.position.y = PCB_TOP_Y + 0.016;
  group.add(silk);

  // Exact Sallen-Key gold copper traces
  addTraceSegment(group, -2.42, 0.02, -2.1, 0.02, res.goldMat);
  addTraceSegment(group, -1.1, 0.02, -0.75, 0.02, res.goldMat);
  addTraceSegment(group, -0.75, 0.02, -0.45, 0.02, res.goldMat);
  addTraceSegment(group, 0.55, 0.02, 0.85, 0.02, res.goldMat);
  addTraceSegment(group, 0.85, 0.02, 1.15, 0.02, res.goldMat);

  // C1 feedback bridge: TP-A -> C1 -> TP-OUT
  addTraceSegment(group, -0.75, 0.02, -0.75, -1.04, res.goldMat);
  addTraceSegment(group, -0.75, -1.04, 0.64, -1.04, res.goldMat);
  addTraceSegment(group, 0.86, -1.04, 2.16, -1.04, res.goldMat);
  addTraceSegment(group, 2.16, -1.04, 2.16, 0.18, res.goldMat);

  // C2 shunt branch: Node B -> C2 -> GND
  addTraceSegment(group, 0.85, 0.02, 0.85, 0.67, res.goldMat);
  addTraceSegment(group, 0.85, 0.89, 0.85, 1.32, res.goldMat);

  // Op-Amp output -> TP-OUT -> Vout
  addTraceSegment(group, 1.88, 0.18, 2.52, 0.18, res.goldMat);

  // Unity-gain feedback: TP-OUT -> Op-Amp (-)
  addTraceSegment(group, 2.16, 0.18, 2.16, 1.0, res.goldMat, 0.056);
  addTraceSegment(group, 2.16, 1.0, 1.02, 1.0, res.goldMat, 0.056);
  addTraceSegment(group, 1.02, 1.0, 1.02, 0.34, res.goldMat, 0.056);
  addTraceSegment(group, 1.02, 0.34, 1.15, 0.34, res.goldMat, 0.056);

  // Terminal pins: Vin, Vout, Node B (flush via), GND lug + black insulated alligator clip
  const termGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 20);
  const vinPin = new THREE.Mesh(termGeo, res.brassMat);
  vinPin.position.set(-2.42, PCB_TOP_Y + 0.04, 0.02);
  const vinFil = new THREE.Mesh(res.filletGeo, res.solderMat);
  vinFil.position.set(-2.42, PCB_TOP_Y + 0.02, 0.02);
  const vinHit = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 12), res.invisibleMat);
  vinHit.position.set(-2.42, PCB_TOP_Y + 0.15, 0.02);
  vinHit.userData = { partId: 'VIN' as InspectablePartId };
  group.add(vinPin, vinFil, vinHit);
  interactables.push(vinHit);

  const voutPin = new THREE.Mesh(termGeo, res.brassMat);
  voutPin.position.set(2.52, PCB_TOP_Y + 0.04, 0.18);
  const voutFil = new THREE.Mesh(res.filletGeo, res.solderMat);
  voutFil.position.set(2.52, PCB_TOP_Y + 0.02, 0.18);
  group.add(voutPin, voutFil);

  // Flush internal via Node B (clearly non-turret)
  const nodeBVia = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 18), res.goldMat);
  nodeBVia.position.set(0.85, PCB_TOP_Y + 0.012, 0.02);
  const nodeBHit = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.25, 12), res.invisibleMat);
  nodeBHit.position.set(0.85, PCB_TOP_Y + 0.12, 0.02);
  nodeBHit.userData = { partId: 'NODE_B' as InspectablePartId };
  group.add(nodeBVia, nodeBHit);
  interactables.push(nodeBHit);

  // GND reference lug + metallic alligator jaw + insulated black boot
  const gndLug = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.14, 18), res.leadMat);
  gndLug.position.set(0.85, PCB_TOP_Y + 0.07, 1.32);
  const gndJaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), res.solderMat);
  gndJaw.position.set(0.85, PCB_TOP_Y + 0.16, 1.32);
  const gndBootMat = new THREE.MeshStandardMaterial({ color: 0x1a1e20, roughness: 0.56 });
  const gndBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.28, 12), gndBootMat);
  gndBoot.rotation.x = Math.PI / 2 - 0.18;
  gndBoot.position.set(0.85, PCB_TOP_Y + 0.19, 1.48);
  gndBoot.castShadow = true;
  const gndHit = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.48), res.invisibleMat);
  gndHit.position.set(0.85, PCB_TOP_Y + 0.18, 1.36);
  gndHit.userData = { partId: 'GND' as InspectablePartId };
  group.add(gndLug, gndJaw, gndBoot, gndHit);
  interactables.push(gndHit);

  // Axial Resistors R1 & R2
  const r1 = createAxialResistor('R1', -1.6, 0.02, res);
  const r2 = createAxialResistor('R2', 0.05, 0.02, res);
  group.add(r1.group, r2.group);
  interactables.push(r1.hit, r2.hit);

  // Guided Stage 1 translucent cyan highlight overlays (opacity 0 unless guidedHighlight is active)
  const makeHighlightMat = () =>
    new THREE.MeshBasicMaterial({
      color: 0x0e7490,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  const pathHighlightMat = makeHighlightMat();
  const c1HighlightMat = makeHighlightMat();
  const c2HighlightMat = makeHighlightMat();
  const followerHighlightMat = makeHighlightMat();

  addHighlightStrip(group, -2.42, 0.02, -2.1, 0.02, pathHighlightMat);
  addHighlightStrip(group, -1.1, 0.02, -0.45, 0.02, pathHighlightMat);
  addHighlightStrip(group, 0.55, 0.02, 1.15, 0.02, pathHighlightMat);
  addHighlightStrip(group, 1.88, 0.18, 2.52, 0.18, pathHighlightMat);

  addHighlightStrip(group, -0.75, 0.02, -0.75, -1.04, c1HighlightMat);
  addHighlightStrip(group, -0.75, -1.04, 0.64, -1.04, c1HighlightMat);
  addHighlightStrip(group, 0.86, -1.04, 2.16, -1.04, c1HighlightMat);
  addHighlightStrip(group, 2.16, -1.04, 2.16, 0.18, c1HighlightMat);

  addHighlightStrip(group, 0.85, 0.02, 0.85, 0.67, c2HighlightMat);
  addHighlightStrip(group, 0.85, 0.89, 0.85, 1.32, c2HighlightMat);

  addHighlightStrip(group, 2.16, 0.18, 2.16, 1.0, followerHighlightMat, 0.13);
  addHighlightStrip(group, 2.16, 1.0, 1.02, 1.0, followerHighlightMat, 0.13);
  addHighlightStrip(group, 1.02, 1.0, 1.02, 0.34, followerHighlightMat, 0.13);
  addHighlightStrip(group, 1.02, 0.34, 1.15, 0.34, followerHighlightMat, 0.13);

  // Ceramic Disc Capacitors C1 & C2 (C2 disc faces camera upright while leads stay vertical on B -> GND)
  const c1 = createCeramicCapacitor('C1', 0.75, -1.04, 0, res, capTex103, false);
  const c2 = createCeramicCapacitor('C2', 0.85, 0.78, Math.PI / 2, res, capTex103, true);
  group.add(c1.group, c2.group);
  interactables.push(c1.hit, c2.hit);

  // DIP-8 Op-Amp Follower IC with contact shadow, physical notch & gull-wing pins
  const opGroup = new THREE.Group();
  opGroup.position.set(1.5, PCB_TOP_Y, 0.18);

  const icShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 1.0),
    new THREE.MeshBasicMaterial({ map: softShadowTex, transparent: true, depthWrite: false }),
  );
  icShadow.rotation.x = -Math.PI / 2;
  icShadow.position.y = 0.017;
  opGroup.add(icShadow);

  const icBodyMat = new THREE.MeshStandardMaterial({ color: 0x202524, roughness: 0.46, metalness: 0.08 });
  const icTopMat = new THREE.MeshStandardMaterial({ map: opAmpTex, roughness: 0.42, metalness: 0.05 });
  const icBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.22, 0.72),
    [icBodyMat, icBodyMat, icTopMat, icBodyMat, icBodyMat, icBodyMat],
  );
  icBody.position.y = 0.15;
  icBody.castShadow = true;
  icBody.receiveShadow = true;
  opGroup.add(icBody);

  // Physical pin-1 semicircular notch on left edge of DIP-8
  const notch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.23, 14),
    new THREE.MeshStandardMaterial({ color: 0x101312, roughness: 0.8 }),
  );
  notch.position.set(-0.325, 0.152, 0);
  opGroup.add(notch);

  const pinGeo = new THREE.BoxGeometry(0.11, 0.15, 0.048);
  for (let i = 0; i < 4; i += 1) {
    const pz = -0.24 + i * 0.16;
    const pL = new THREE.Mesh(pinGeo, res.leadMat);
    pL.position.set(-0.37, 0.075, pz);
    const pR = new THREE.Mesh(pinGeo, res.leadMat);
    pR.position.set(0.37, 0.075, pz);
    const fL = new THREE.Mesh(res.capFilletGeo, res.solderMat);
    fL.position.set(-0.39, 0.02, pz);
    const fR = new THREE.Mesh(res.capFilletGeo, res.solderMat);
    fR.position.set(0.39, 0.02, pz);
    pL.castShadow = true;
    pR.castShadow = true;
    opGroup.add(pL, pR, fL, fR);
  }
  const opHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.49, 0.59, 32),
    followerHighlightMat,
  );
  opHalo.rotation.x = -Math.PI / 2;
  opHalo.position.set(0, 0.029, 0);
  opGroup.add(opHalo);

  const opHit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.38, 0.84), res.invisibleMat);
  opHit.position.y = 0.18;
  opHit.userData = { partId: 'OPAMP' as InspectablePartId };
  opGroup.add(opHit);
  group.add(opGroup);
  interactables.push(opHit);

  // Brass Turret Test Points TP-A & TP-OUT
  const tpA = createBrassTurret('TP_A', -0.75, 0.02, res);
  const tpOut = createBrassTurret('TP_OUT', 2.16, 0.18, res);
  group.add(tpA.group, tpOut.group);
  interactables.push(tpA.hit, tpOut.hit);

  group.updateMatrixWorld(true);
  const tpAWorld = PCB_TP_A_LOCAL.clone().applyMatrix4(group.matrixWorld);
  const tpOutWorld = PCB_TP_OUT_LOCAL.clone().applyMatrix4(group.matrixWorld);
  const gndClipWorld = PCB_GND_CLIP_LOCAL.clone().applyMatrix4(group.matrixWorld);

  const faultTargetsWorld: Record<DiagnosableComponentId, THREE.Vector3> = {
    R1: new THREE.Vector3(-1.6, 0.42, 0.02).applyMatrix4(group.matrixWorld),
    R2: new THREE.Vector3(0.05, 0.42, 0.02).applyMatrix4(group.matrixWorld),
    C1: new THREE.Vector3(0.75, 0.56, -1.04).applyMatrix4(group.matrixWorld),
    C2: new THREE.Vector3(0.85, 0.56, 0.78).applyMatrix4(group.matrixWorld),
  };

  const partMeshes = { R1: r1, R2: r2, C1: c1, C2: c2 };
  let effectsEnabled = true;

  function setEffectsEnabled(enabled: boolean) {
    effectsEnabled = enabled;
    pcbShadow.visible = enabled;
  }

  function updateState(params: PcbUpdateParams) {
    if (typeof params.disableVisualEffects === 'boolean') {
      const nextEnabled = !params.disableVisualEffects;
      if (nextEnabled !== effectsEnabled) {
        setEffectsEnabled(nextEnabled);
      }
    }

    const pulse = effectsEnabled
      ? 0.54 + 0.32 * Math.sin(params.pulsePhase * 4.2)
      : 0.72;

    // STRICT HIDDEN-TRUTH PROTECTION:
    // Show nominal 10 kΩ (Brown band) and 10 nF (103) unless outcome has revealed truth.
    r1.band1Mat.color.setHex(params.revealedFault === 'H1' ? 0xc8231c : 0x6b3d1e);
    r2.band1Mat.color.setHex(params.revealedFault === 'H2' ? 0xc8231c : 0x6b3d1e);
    const c1TargetMap = params.revealedFault === 'H3' ? capTex203 : capTex103;
    const c2TargetMap = params.revealedFault === 'H4' ? capTex203 : capTex103;
    if (c1.discFaces.map !== c1TargetMap) {
      c1.discFaces.map = c1TargetMap;
      c1.discFaces.needsUpdate = true;
    }
    if (c2.discFaces.map !== c2TargetMap) {
      c2.discFaces.map = c2TargetMap;
      c2.discFaces.needsUpdate = true;
    }

    // Reset all halos
    (['R1', 'R2', 'C1', 'C2'] as const).forEach((id) => {
      const m = partMeshes[id].halo.material as THREE.MeshBasicMaterial;
      m.opacity = 0;
    });

    const isDark = params.theme === 'dark';
    const ambiguityHex = isDark ? 0x8b90f8 : 0x4f46e5;
    const guidedHex = isDark ? 0x38b2ce : 0x0e7490;
    const guidedPulse = effectsEnabled
      ? 0.42 + 0.14 * Math.sin(params.pulsePhase * 2.8)
      : 0.46;
    const activeGuided = !params.revealedFault ? (params.guidedHighlight ?? null) : null;

    pathHighlightMat.color.setHex(guidedHex);
    c1HighlightMat.color.setHex(guidedHex);
    c2HighlightMat.color.setHex(guidedHex);
    followerHighlightMat.color.setHex(guidedHex);
    pathHighlightMat.opacity = activeGuided === 'path' ? guidedPulse : 0;
    c1HighlightMat.opacity = activeGuided === 'c1' ? guidedPulse : 0;
    c2HighlightMat.opacity = activeGuided === 'c2' ? guidedPulse : 0;
    followerHighlightMat.opacity = activeGuided === 'follower' ? guidedPulse : 0;

    if (activeGuided === 'path') {
      (['R1', 'R2'] as const).forEach((id) => {
        const m = partMeshes[id].halo.material as THREE.MeshBasicMaterial;
        m.color.setHex(guidedHex);
        m.opacity = guidedPulse;
      });
    } else if (activeGuided === 'c1') {
      const m = partMeshes.C1.halo.material as THREE.MeshBasicMaterial;
      m.color.setHex(guidedHex);
      m.opacity = guidedPulse + 0.12;
    } else if (activeGuided === 'c2') {
      const m = partMeshes.C2.halo.material as THREE.MeshBasicMaterial;
      m.color.setHex(guidedHex);
      m.opacity = guidedPulse + 0.12;
    }

    // Ambiguity highlights (identical neutral indigo pulse on tied parts, e.g., R1 & R2)
    for (const partId of params.ambiguousParts) {
      const m = partMeshes[partId].halo.material as THREE.MeshBasicMaterial;
      m.color.setHex(ambiguityHex);
      m.opacity = effectsEnabled
        ? 0.65 + 0.25 * Math.sin(params.pulsePhase * 3.4)
        : 0.72;
    }

    // Staged board-click candidate highlight (cyan ring prior to confirmation)
    if (params.stagedComponent && !params.revealedFault) {
      const m = partMeshes[params.stagedComponent].halo.material as THREE.MeshBasicMaterial;
      m.color.setHex(0x0284c7);
      m.opacity = 0.85;
    }

    // Revealed outcome highlights ONLY after outcome !== null
    if (params.revealedFault) {
      const trueComp = HYPOTHESIS_TO_COMPONENT[params.revealedFault];
      if (trueComp) {
        const m = partMeshes[trueComp].halo.material as THREE.MeshBasicMaterial;
        m.color.setHex(params.outcomeIsCorrect === false ? 0xf59e0b : 0x10b981);
        m.opacity = 0.85;
      }
      if (
        params.outcomeIsCorrect === false &&
        params.selectedOutcomeComponent &&
        params.selectedOutcomeComponent !== trueComp
      ) {
        const m = partMeshes[params.selectedOutcomeComponent].halo.material as THREE.MeshBasicMaterial;
        m.color.setHex(0xdc2626);
        m.opacity = 0.85;
      }
    }

    // Test point turret rings
    const updateRing = (ring: THREE.Mesh, node: NodeId) => {
      const mat = ring.material as THREE.MeshBasicMaterial;
      const isAvail = params.availableNodes.includes(node);
      if (params.dragHoverNode === node) {
        mat.color.setHex(0x0284c7);
        mat.opacity = 0.92;
        ring.scale.set(1.24, 1.24, 1);
      } else if (params.recommendedNode === node) {
        mat.color.setHex(0xd97706);
        mat.opacity = pulse;
        const sc = effectsEnabled ? 1.04 + 0.2 * Math.sin(params.pulsePhase * 4.2) : 1.1;
        ring.scale.set(sc, sc, 1);
      } else if (params.contactNode === node) {
        mat.color.setHex(0x0f766e);
        mat.opacity = 0.88;
        ring.scale.set(1.06, 1.06, 1);
      } else if (params.selectedNode === node) {
        mat.color.setHex(0x2563eb);
        mat.opacity = 0.56;
        ring.scale.set(1, 1, 1);
      } else if (isAvail) {
        mat.color.setHex(0x0f766e);
        mat.opacity = 0.34;
        ring.scale.set(0.98, 0.98, 1);
      } else {
        mat.opacity = 0;
        ring.scale.set(1, 1, 1);
      }
    };

    updateRing(tpA.ring, 'A');
    updateRing(tpOut.ring, 'VOUT');
  }

  function dispose() {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        geos.add(obj.geometry);
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => mats.add(m));
        } else {
          mats.add(obj.material);
        }
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    capTex103.dispose();
    capTex203.dispose();
    silkTex.dispose();
    opAmpTex.dispose();
    softShadowTex.dispose();
  }

  const origMetallics = [
    { mat: res.goldMat, metalness: res.goldMat.metalness, roughness: res.goldMat.roughness },
    { mat: res.brassMat, metalness: res.brassMat.metalness, roughness: res.brassMat.roughness },
    { mat: res.leadMat, metalness: res.leadMat.metalness, roughness: res.leadMat.roughness },
    { mat: res.solderMat, metalness: res.solderMat.metalness, roughness: res.solderMat.roughness },
    { mat: res.screwMat, metalness: res.screwMat.metalness, roughness: res.screwMat.roughness },
    { mat: res.band4Mat, metalness: res.band4Mat.metalness, roughness: res.band4Mat.roughness },
  ];

  function setPerformanceCompensation(enabled: boolean) {
    for (const entry of origMetallics) {
      entry.mat.metalness = enabled ? 0.28 : entry.metalness;
      entry.mat.roughness = enabled ? Math.max(entry.roughness, 0.4) : entry.roughness;
    }
  }

  return {
    group,
    interactables,
    tpAWorld,
    tpOutWorld,
    gndClipWorld,
    faultTargetsWorld,
    updateState,
    setEffectsEnabled,
    setPerformanceCompensation,
    dispose,
  };
}
