import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { NodeId } from '../types/api';
import { buildMultimeterAndProbe, type MultimeterHandle } from './multimeterBuilder';
import { buildSallenKeyPcb, type PcbHandle } from './pcbBuilder';
import {
  getAmbiguousComponentIds,
  getHoverPartInfo,
  getRevealedFaultHypothesis,
  HYPOTHESIS_TO_COMPONENT,
  isDiagnosableComponentId,
  type DiagnosableComponentId,
  type HoverInfo,
  type InspectablePartId,
  type Workbench3DMetrics,
  type Workbench3DSnapshot,
} from './sceneTypes';
import { createCuttingMatTexture } from './textures';

declare global {
  interface Window {
    __CIRCUITMEDIC_3D_METRICS__?: Workbench3DMetrics;
  }
}

export interface WorkbenchEngineCallbacks {
  onHover?: (info: HoverInfo | null) => void;
  onSelectNode?: (node: NodeId) => void;
  onSelectFrequency?: (freqHz: number) => void;
  onQuickMeasure?: () => void;
  onSelectComponent?: (partId: DiagnosableComponentId) => void;
  onMetrics?: (metrics: Workbench3DMetrics) => void;
}

const CAMERA_WELCOME = {
  pos: new THREE.Vector3(0.24, 5.75, 11.4),
  target: new THREE.Vector3(0.05, 0.25, -0.82),
};

const CAMERA_ACTIVE = {
  pos: new THREE.Vector3(0.08, 7.85, 8.2),
  target: new THREE.Vector3(0.08, 0.2, 0.22),
};

const PROBE_REST_POS = new THREE.Vector3(0.55, 0.09, 2.38);
const CATALOG_FREQS = [500, 1591.549431, 5000] as const;

export class WorkbenchEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: WorkbenchEngineCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly matTexture: THREE.CanvasTexture;
  private readonly deskGeo: THREE.PlaneGeometry;
  private readonly deskMat: THREE.MeshStandardMaterial;
  private readonly matGeo: THREE.BoxGeometry;
  private readonly matMat: THREE.MeshStandardMaterial;
  private readonly pcb: PcbHandle;
  private readonly dmm: MultimeterHandle;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.58);
  private readonly dragPoint = new THREE.Vector3();

  private snapshot: Workbench3DSnapshot;
  private disposed = false;
  private rafId: number | null = null;
  private idlePulseTimer: number | null = null;
  private resizeTimer: number | null = null;
  private lastSize = { width: 0, height: 0 };
  private lastTime = performance.now();
  private animClock = 0;

  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;
  private probePos = PROBE_REST_POS.clone();
  private probeGoal = PROBE_REST_POS.clone();
  private isDraggingProbe = false;
  private dragPointerId: number | null = null;
  private dragHoverNode: NodeId | null = null;
  private pointerDownPos = new THREE.Vector2();
  private lastOutcomeKey: string | null = null;
  private lastSessionId: string;

  // Rolling telemetry (pushed to window + callback at ~400ms cadence)
  private frameSamples: number[] = [];
  private lastMetricsPush = 0;
  private pixelRatio = 1;
  private rendererInfo = 'WebGL';
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialSnapshot: Workbench3DSnapshot,
    callbacks: WorkbenchEngineCallbacks = {},
  ) {
    this.container = container;
    this.snapshot = initialSnapshot;
    this.lastSessionId = initialSnapshot.session.session_id;
    this.callbacks = callbacks;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);
    this.lastSize = { width, height };

    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'default',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.97;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute(
      'aria-label',
      'Interactive 3D Sallen-Key Electronics Workbench',
    );
    container.appendChild(this.renderer.domElement);

    const gl = this.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.rendererInfo = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'WebGL';

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdad4c8);
    this.scene.fog = new THREE.Fog(0xdad4c8, 19, 36);

    // Offline studio lighting via RoomEnvironment (zero CDN HDR downloads)
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.5;

    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.2, 60);
    const startCam = this.computeFramedCamera(
      initialSnapshot.stage === 'welcome' ? CAMERA_WELCOME : CAMERA_ACTIVE,
      width / height,
    );
    this.camera.position.copy(startCam.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(startCam.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 4.0;
    this.controls.maxDistance = 15.5;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.14;
    this.controls.minAzimuthAngle = -0.95;
    this.controls.maxAzimuthAngle = 0.95;
    this.controls.update();

    // Daylight bench illumination
    const hemi = new THREE.HemisphereLight(0xf6f9fc, 0xbab3a4, 0.96);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ea, 1.42);
    keyLight.position.set(5.4, 9.6, 6.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 24;
    keyLight.shadow.camera.left = -7.2;
    keyLight.shadow.camera.right = 7.2;
    keyLight.shadow.camera.top = 5.2;
    keyLight.shadow.camera.bottom = -5.2;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd7e7f5, 0.44);
    fillLight.position.set(-6, 4.5, -3);
    this.scene.add(fillLight);

    // Drafting desk + ESD anti-static cutting mat
    this.deskGeo = new THREE.PlaneGeometry(36, 24);
    this.deskMat = new THREE.MeshStandardMaterial({
      color: 0xddd6c9,
      roughness: 0.9,
      metalness: 0.0,
    });
    const desk = new THREE.Mesh(this.deskGeo, this.deskMat);
    desk.rotation.x = -Math.PI / 2;
    desk.position.y = -0.025;
    desk.receiveShadow = true;
    this.scene.add(desk);

    this.matTexture = createCuttingMatTexture();
    this.matGeo = new THREE.BoxGeometry(12.2, 0.028, 7.2);
    this.matMat = new THREE.MeshStandardMaterial({
      map: this.matTexture,
      roughness: 0.86,
      metalness: 0.0,
    });
    const matMesh = new THREE.Mesh(this.matGeo, this.matMat);
    matMesh.position.set(0.15, -0.014, 0.14);
    matMesh.receiveShadow = true;
    this.scene.add(matMesh);

    // Assemble PCB + DMM + Probe + Cables
    this.pcb = buildSallenKeyPcb();
    this.scene.add(this.pcb.group);

    this.dmm = buildMultimeterAndProbe();
    this.scene.add(this.dmm.group, this.dmm.probeGroup, this.dmm.redCable, this.dmm.blackCable);

    this.probeGoal = this.getTargetProbeWorld(initialSnapshot);
    this.probePos.copy(this.probeGoal);
    this.dmm.probeGroup.position.copy(this.probePos);
    this.dmm.setControlState(
      initialSnapshot.stage === 'active',
      initialSnapshot.selectedFrequencyHz,
      0.016,
      true,
    );
    this.dmm.updateBlackCable(this.pcb.gndClipWorld);
    this.dmm.updateRedCable(this.probePos);
    this.syncVisualState();

    // Events
    this.controls.addEventListener('change', this.handleControlChange);
    this.controls.addEventListener('start', this.handleUserOrbitStart);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointercancel', this.handlePointerCancel);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
    window.addEventListener('blur', this.handleWindowBlur);

    this.resizeObserver = new ResizeObserver(() => this.scheduleResize());
    this.resizeObserver.observe(container);

    this.requestRender();
  }

  private computeFramedCamera(
    base: { pos: THREE.Vector3; target: THREE.Vector3 },
    aspect: number,
  ): { pos: THREE.Vector3; target: THREE.Vector3 } {
    // Gently pull camera back on narrower viewports so R1/Vin and full DMM never clip
    const scale = Math.max(1.0, Math.min(1.85, 1.48 / Math.max(aspect, 0.72)));
    const offset = base.pos.clone().sub(base.target).multiplyScalar(scale);
    return {
      pos: base.target.clone().add(offset),
      target: base.target.clone(),
    };
  }

  private getTargetProbeWorld(snap: Workbench3DSnapshot): THREE.Vector3 {
    if (snap.stage === 'welcome') {
      return PROBE_REST_POS.clone();
    }
    return snap.selectedNode === 'A' ? this.pcb.tpAWorld.clone() : this.pcb.tpOutWorld.clone();
  }

  public updateSnapshot(next: Workbench3DSnapshot): void {
    const prevStage = this.snapshot.stage;
    const prevHadOutcome = Boolean(this.lastOutcomeKey);
    const sessionChanged = next.session.session_id !== this.lastSessionId;
    this.snapshot = next;
    this.lastSessionId = next.session.session_id;

    const aspect = Math.max(this.lastSize.width, 320) / Math.max(this.lastSize.height, 240);

    // Smooth camera swoop only on explicit stage transitions or reset after outcome
    if (prevStage === 'welcome' && next.stage === 'active') {
      const framed = this.computeFramedCamera(CAMERA_ACTIVE, aspect);
      this.transitionCamera(framed.pos, framed.target);
    } else if (prevStage === 'active' && next.stage === 'welcome') {
      const framed = this.computeFramedCamera(CAMERA_WELCOME, aspect);
      this.transitionCamera(framed.pos, framed.target);
    } else if (sessionChanged && prevHadOutcome && next.stage === 'active') {
      const framed = this.computeFramedCamera(CAMERA_ACTIVE, aspect);
      this.transitionCamera(framed.pos, framed.target);
    }

    // Gentle focus on revealed fault component strictly AFTER outcome !== null
    const outcomeKey = next.session.outcome
      ? `${next.session.session_id}:${next.session.outcome.true_hypothesis_id}`
      : null;
    if (outcomeKey && outcomeKey !== this.lastOutcomeKey) {
      this.lastOutcomeKey = outcomeKey;
      const hyp = next.session.outcome!.true_hypothesis_id;
      const comp = HYPOTHESIS_TO_COMPONENT[hyp];
      const faultTarget = comp ? this.pcb.faultTargetsWorld[comp] : null;
      if (faultTarget) {
        this.transitionCamera(
          new THREE.Vector3(faultTarget.x + 0.6, 4.15, faultTarget.z + 3.85),
          new THREE.Vector3(faultTarget.x + 0.35, 0.28, faultTarget.z),
        );
      }
    } else if (!outcomeKey) {
      this.lastOutcomeKey = null;
    }

    if (!this.isDraggingProbe) {
      this.probeGoal = this.getTargetProbeWorld(next);
    }

    this.syncVisualState();
    this.requestRender();
  }

  public resetView(): void {
    const aspect = Math.max(this.lastSize.width, 320) / Math.max(this.lastSize.height, 240);
    const base = this.snapshot.stage === 'welcome' ? CAMERA_WELCOME : CAMERA_ACTIVE;
    const framed = this.computeFramedCamera(base, aspect);
    this.transitionCamera(framed.pos, framed.target);
  }

  private transitionCamera(pos: THREE.Vector3, target: THREE.Vector3): void {
    if (this.snapshot.reducedMotion) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
      this.camGoalPos = null;
      this.camGoalTarget = null;
      this.requestRender();
      return;
    }
    this.camGoalPos = pos.clone();
    this.camGoalTarget = target.clone();
    this.requestRender();
  }

  private getAvailableNodes(): NodeId[] {
    const set = new Set<NodeId>();
    for (const id of this.snapshot.session.available_measurements) {
      const def = this.snapshot.catalog.measurements.find((m) => m.id === id);
      if (def) set.add(def.node);
    }
    return Array.from(set);
  }

  private getStagedComponent(): DiagnosableComponentId | null {
    if (!this.snapshot.stagedHypothesis) return null;
    return HYPOTHESIS_TO_COMPONENT[this.snapshot.stagedHypothesis] ?? null;
  }

  private getOutcomeSelectedComponent(): DiagnosableComponentId | null {
    const sel = this.snapshot.session.outcome?.selected_hypothesis_id;
    if (!sel) return null;
    return HYPOTHESIS_TO_COMPONENT[sel] ?? null;
  }

  private syncVisualState(): void {
    const snap = this.snapshot;
    const recNode: NodeId | null = snap.session.recommendation
      ? (snap.catalog.measurements.find((m) => m.id === snap.session.recommendation!.measurement_id)
          ?.node ?? null)
      : null;

    const nodeReadings = snap.session.history.filter((h) => h.node === snap.selectedNode);
    const latest =
      nodeReadings.length > 0
        ? nodeReadings[nodeReadings.length - 1]
        : snap.session.history.length > 0
          ? snap.session.history[snap.session.history.length - 1]
          : null;

    const statusLine =
      snap.session.status === 'ambiguous'
        ? 'TIED · SYMMETRY'
        : snap.session.status === 'ready'
          ? 'READY TO DIAGNOSE'
          : snap.session.status === 'insufficient_evidence'
            ? 'LOW EVIDENCE'
            : snap.session.status === 'diagnosed'
              ? snap.session.outcome?.is_correct
                ? 'CORRECT DIAG.'
                : 'INCORRECT DIAG.'
              : snap.session.status === 'abstained'
                ? 'ABSTAINED'
                : 'READY';

    this.dmm.updateLcd({
      powered: snap.stage === 'active',
      nodeLabel: snap.selectedNode === 'A' ? 'TP-A · NODE A' : 'TP-OUT · VOUT',
      frequencyHz: snap.selectedFrequencyHz,
      valueV: latest ? latest.value_v : null,
      statusLine,
      isMeasuring: snap.isMeasuring,
      budgetRemaining: snap.session.budget_remaining,
      budgetInitial: snap.session.budget_initial,
    });

    this.pcb.updateState({
      selectedNode: snap.selectedNode,
      availableNodes: snap.stage === 'active' ? this.getAvailableNodes() : [],
      dragHoverNode: this.dragHoverNode,
      recommendedNode: snap.stage === 'active' ? recNode : null,
      ambiguousParts: snap.stage === 'active' ? getAmbiguousComponentIds(snap.session) : [],
      stagedComponent: snap.stage === 'active' ? this.getStagedComponent() : null,
      revealedFault: getRevealedFaultHypothesis(snap.session),
      selectedOutcomeComponent: this.getOutcomeSelectedComponent(),
      outcomeIsCorrect: snap.session.outcome ? snap.session.outcome.is_correct : null,
      pulsePhase: this.animClock,
      contactNode: snap.stage === 'active' ? snap.selectedNode : null,
    });
  }

  private handleControlChange = () => {
    this.requestRender();
  };

  private handleUserOrbitStart = () => {
    this.camGoalPos = null;
    this.camGoalTarget = null;
  };

  private setPointerFromEvent(event: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private releaseProbeDrag(): void {
    if (!this.isDraggingProbe) return;
    if (this.dragPointerId !== null) {
      try {
        this.renderer.domElement.releasePointerCapture(this.dragPointerId);
      } catch {
        // Ignore if pointer already released
      }
      this.dragPointerId = null;
    }
    this.isDraggingProbe = false;
    this.dragHoverNode = null;
    this.controls.enabled = true;
    this.renderer.domElement.style.cursor = 'grab';
  }

  private handlePointerMove = (event: PointerEvent) => {
    if (this.disposed) return;
    this.setPointerFromEvent(event);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.isDraggingProbe) {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragPoint)) {
        this.probePos.set(
          THREE.MathUtils.clamp(this.dragPoint.x, -3.5, 2.3),
          0.62,
          THREE.MathUtils.clamp(this.dragPoint.z, -1.7, 2.1),
        );
        const distA = this.probePos.distanceTo(this.pcb.tpAWorld);
        const distOut = this.probePos.distanceTo(this.pcb.tpOutWorld);
        const nearestDist = Math.min(distA, distOut);
        this.dragHoverNode = nearestDist <= 1.6 ? (distA < distOut ? 'A' : 'VOUT') : null;

        this.dmm.probeGroup.position.copy(this.probePos);
        this.dmm.updateRedCable(this.probePos);
        this.renderer.shadowMap.needsUpdate = true;
        this.syncVisualState();
        this.requestRender();
      }
      return;
    }

    const targets = [...this.pcb.interactables, ...this.dmm.interactables];
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) {
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onHover?.(null);
      return;
    }

    const data = hits[0].object.userData as {
      partId?: InspectablePartId;
      isProbeHandle?: boolean;
      dmmAction?: string;
    };

    if (data.isProbeHandle && this.snapshot.stage === 'active') {
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onHover?.(null);
      return;
    }
    if (data.partId) {
      const { info, actionHint } = getHoverPartInfo(data.partId, this.snapshot.session);
      const isClickable =
        data.partId === 'TP_A' ||
        data.partId === 'TP_OUT' ||
        (this.snapshot.stage === 'active' &&
          !this.snapshot.session.outcome &&
          isDiagnosableComponentId(data.partId));
      this.renderer.domElement.style.cursor = isClickable ? 'pointer' : 'help';
      this.callbacks.onHover?.({
        ...info,
        actionHint: this.snapshot.stage === 'active' ? actionHint : undefined,
        screenX: event.clientX,
        screenY: event.clientY,
      });
      return;
    }
    if (data.dmmAction) {
      this.renderer.domElement.style.cursor = 'pointer';
      this.callbacks.onHover?.(null);
      return;
    }
    this.renderer.domElement.style.cursor = 'grab';
    this.callbacks.onHover?.(null);
  };

  private handlePointerDown = (event: PointerEvent) => {
    if (this.disposed || event.button !== 0) return;
    this.pointerDownPos.set(event.clientX, event.clientY);
    this.setPointerFromEvent(event);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.snapshot.stage === 'active') {
      const probeHits = this.raycaster.intersectObjects(this.dmm.interactables, false);
      if (probeHits.length > 0 && probeHits[0].object.userData.isProbeHandle) {
        this.isDraggingProbe = true;
        this.dragPointerId = event.pointerId;
        try {
          this.renderer.domElement.setPointerCapture(event.pointerId);
        } catch {
          // Ignore if unsupported
        }
        this.controls.enabled = false;
        this.renderer.domElement.style.cursor = 'grabbing';
        this.callbacks.onHover?.(null);
      }
    }
  };

  private handlePointerUp = (event: PointerEvent) => {
    if (this.disposed) return;

    if (this.isDraggingProbe) {
      const distA = this.probePos.distanceTo(this.pcb.tpAWorld);
      const distOut = this.probePos.distanceTo(this.pcb.tpOutWorld);
      const nearestDist = Math.min(distA, distOut);
      this.releaseProbeDrag();

      if (nearestDist <= 2.1) {
        const snapped: NodeId = distA < distOut ? 'A' : 'VOUT';
        this.probeGoal =
          snapped === 'A' ? this.pcb.tpAWorld.clone() : this.pcb.tpOutWorld.clone();
        this.callbacks.onSelectNode?.(snapped);
      } else {
        // Released away from turrets: glide safely back to current selected node
        this.probeGoal = this.getTargetProbeWorld(this.snapshot);
      }
      this.syncVisualState();
      this.requestRender();
      return;
    }

    // Ignore drags that orbited the camera
    const moved = Math.hypot(
      event.clientX - this.pointerDownPos.x,
      event.clientY - this.pointerDownPos.y,
    );
    if (moved > 6 || this.snapshot.stage !== 'active') return;

    this.setPointerFromEvent(event);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(
      [...this.pcb.interactables, ...this.dmm.interactables],
      false,
    );
    if (hits.length === 0) return;

    const data = hits[0].object.userData as {
      partId?: InspectablePartId;
      testNode?: NodeId;
      dmmAction?: string;
      freqHz?: number;
    };

    if (data.testNode) {
      this.callbacks.onSelectNode?.(data.testNode);
    } else if (
      data.partId &&
      isDiagnosableComponentId(data.partId) &&
      !this.snapshot.session.outcome
    ) {
      this.callbacks.onSelectComponent?.(data.partId);
    } else if (data.dmmAction === 'freq' && typeof data.freqHz === 'number') {
      this.callbacks.onSelectFrequency?.(data.freqHz);
    } else if (data.dmmAction === 'cycle-freq') {
      const idx = CATALOG_FREQS.findIndex(
        (f) => Math.abs(f - this.snapshot.selectedFrequencyHz) < 50,
      );
      const nextFreq = CATALOG_FREQS[(idx + 1) % CATALOG_FREQS.length];
      this.callbacks.onSelectFrequency?.(nextFreq);
    } else if (data.dmmAction === 'measure') {
      this.callbacks.onQuickMeasure?.();
    }
  };

  private handlePointerCancel = () => {
    if (!this.isDraggingProbe) return;
    this.releaseProbeDrag();
    this.probeGoal = this.getTargetProbeWorld(this.snapshot);
    this.syncVisualState();
    this.requestRender();
  };

  private handleWindowBlur = () => {
    if (!this.isDraggingProbe) return;
    this.releaseProbeDrag();
    this.probeGoal = this.getTargetProbeWorld(this.snapshot);
    this.syncVisualState();
    this.requestRender();
  };

  private handlePointerLeave = () => {
    if (!this.isDraggingProbe) {
      this.callbacks.onHover?.(null);
    }
  };

  private scheduleResize(): void {
    if (this.resizeTimer !== null) {
      window.clearTimeout(this.resizeTimer);
    }
    this.resizeTimer = window.setTimeout(() => {
      this.resizeTimer = null;
      this.handleResize();
    }, 80);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    if (width === this.lastSize.width && height === this.lastSize.height) {
      return;
    }
    this.lastSize = { width, height };
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.needsUpdate = true;
    this.requestRender();
  }

  private requestRender(): void {
    if (this.disposed) return;
    if (this.idlePulseTimer !== null) {
      window.clearTimeout(this.idlePulseTimer);
      this.idlePulseTimer = null;
    }
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.rafId = null;
    if (this.disposed) return;

    const rawDt = (now - this.lastTime) / 1000;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.08);
    this.lastTime = now;
    this.animClock += dt;

    let activeMotion = false;

    // Smooth camera preset transition
    if (this.camGoalPos && this.camGoalTarget) {
      const k = Math.min(1, dt * 4.8);
      this.camera.position.lerp(this.camGoalPos, k);
      this.controls.target.lerp(this.camGoalTarget, k);
      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.02 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.02
      ) {
        this.camera.position.copy(this.camGoalPos);
        this.controls.target.copy(this.camGoalTarget);
        this.camGoalPos = null;
        this.camGoalTarget = null;
      } else {
        activeMotion = true;
      }
    }

    // Smooth DMM rotary selector dial + frequency button + LED state
    this.dmm.setControlState(
      this.snapshot.stage === 'active',
      this.snapshot.selectedFrequencyHz,
      dt,
      this.snapshot.reducedMotion,
    );

    // Smooth lifted probe arc transition + live cable update
    if (!this.isDraggingProbe) {
      const dist = this.probePos.distanceTo(this.probeGoal);
      if (dist > 0.01) {
        if (this.snapshot.reducedMotion) {
          this.probePos.copy(this.probeGoal);
        } else {
          const t = Math.min(1, dt * 7.2);
          this.probePos.lerp(this.probeGoal, t);
          if (dist > 0.4) {
            this.probePos.y += Math.sin(Math.min(Math.PI, dist)) * dt * 2.0;
          }
          activeMotion = true;
        }
        this.dmm.probeGroup.position.copy(this.probePos);
        this.dmm.updateRedCable(this.probePos);
        this.renderer.shadowMap.needsUpdate = true;
      }
    }

    const dampingChanged = this.controls.update();
    if (dampingChanged) activeMotion = true;

    const hasPulse =
      !this.snapshot.reducedMotion &&
      this.snapshot.stage === 'active' &&
      !this.snapshot.session.outcome &&
      (Boolean(this.snapshot.session.recommendation) ||
        this.snapshot.session.ambiguity_groups.length > 0);
    if (hasPulse) {
      this.syncPulseOnly();
    }

    const frameStart = performance.now();
    this.renderer.render(this.scene, this.camera);
    const renderMs = performance.now() - frameStart;
    this.recordMetrics(renderMs, rawDt * 1000, now, activeMotion);

    if (activeMotion) {
      this.rafId = requestAnimationFrame(this.tick);
    } else if (hasPulse) {
      // Gentle ~24-30 Hz idle pulse loop keeps low-power CPUs cool
      this.idlePulseTimer = window.setTimeout(() => {
        this.idlePulseTimer = null;
        this.requestRender();
      }, 40);
    }
  };

  private syncPulseOnly(): void {
    const recNode: NodeId | null = this.snapshot.session.recommendation
      ? (this.snapshot.catalog.measurements.find(
          (m) => m.id === this.snapshot.session.recommendation!.measurement_id,
        )?.node ?? null)
      : null;

    this.pcb.updateState({
      selectedNode: this.snapshot.selectedNode,
      availableNodes: this.getAvailableNodes(),
      dragHoverNode: this.dragHoverNode,
      recommendedNode: recNode,
      ambiguousParts: getAmbiguousComponentIds(this.snapshot.session),
      stagedComponent: this.getStagedComponent(),
      revealedFault: getRevealedFaultHypothesis(this.snapshot.session),
      selectedOutcomeComponent: this.getOutcomeSelectedComponent(),
      outcomeIsCorrect: this.snapshot.session.outcome
        ? this.snapshot.session.outcome.is_correct
        : null,
      pulsePhase: this.animClock,
      contactNode: this.snapshot.selectedNode,
    });
  }

  private recordMetrics(
    renderMs: number,
    intervalMs: number,
    now: number,
    isActiveMotion: boolean,
  ): void {
    // Only sample intervals during continuous motion so on-demand idle pauses do not skew FPS.
    if (isActiveMotion && intervalMs > 4 && intervalMs < 120) {
      this.frameSamples.push(intervalMs);
      if (this.frameSamples.length > 60) this.frameSamples.shift();
    }
    const avg =
      this.frameSamples.length > 0
        ? this.frameSamples.reduce((a, b) => a + b, 0) / this.frameSamples.length
        : Math.max(renderMs, 16.7);
    const fps = avg > 0 ? Math.min(60, Math.round(1000 / avg)) : 0;

    // Gentle adaptive DPR downscale on sustained slow frames
    if (this.frameSamples.length >= 24 && avg > 36 && this.pixelRatio > 1.0) {
      this.pixelRatio = 1.0;
      this.renderer.setPixelRatio(this.pixelRatio);
    }

    const metrics: Workbench3DMetrics = {
      fps,
      avgFrameMs: Number(renderMs.toFixed(2)),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      pixelRatio: this.pixelRatio,
      rendererInfo: this.rendererInfo,
      renderMode: 'on-demand',
    };
    window.__CIRCUITMEDIC_3D_METRICS__ = metrics;

    if (now - this.lastMetricsPush >= 400) {
      this.lastMetricsPush = now;
      this.callbacks.onMetrics?.(metrics);
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.idlePulseTimer !== null) {
      window.clearTimeout(this.idlePulseTimer);
      this.idlePulseTimer = null;
    }
    if (this.resizeTimer !== null) {
      window.clearTimeout(this.resizeTimer);
      this.resizeTimer = null;
    }
    this.releaseProbeDrag();
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointercancel', this.handlePointerCancel);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.controls.removeEventListener('change', this.handleControlChange);
    this.controls.removeEventListener('start', this.handleUserOrbitStart);
    this.controls.dispose();
    this.pcb.dispose();
    this.dmm.dispose();
    this.deskGeo.dispose();
    this.deskMat.dispose();
    this.matGeo.dispose();
    this.matMat.dispose();
    this.matTexture.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
