import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { NodeId } from '../types/api';
import { buildMultimeterAndProbe, type MultimeterHandle } from './multimeterBuilder';
import { buildSallenKeyPcb, type PcbHandle } from './pcbBuilder';
import {
  getAmbiguousComponentIds,
  getRevealedFaultHypothesis,
  NOMINAL_PART_INFO,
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
}

const CAMERA_WELCOME = {
  pos: new THREE.Vector3(1.15, 5.15, 7.65),
  target: new THREE.Vector3(0.45, 0.28, 0.08),
};

const CAMERA_ACTIVE = {
  pos: new THREE.Vector3(0.28, 6.25, 5.55),
  target: new THREE.Vector3(0.35, 0.24, 0.12),
};

const PROBE_REST_POS = new THREE.Vector3(1.9, 0.09, 1.48);

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl')),
    );
  } catch {
    return false;
  }
}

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
  private readonly pcb: PcbHandle;
  private readonly dmm: MultimeterHandle;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.58);
  private readonly dragPoint = new THREE.Vector3();

  private snapshot: Workbench3DSnapshot;
  private disposed = false;
  private rafId: number | null = null;
  private lastTime = performance.now();
  private animClock = 0;

  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;
  private probePos = PROBE_REST_POS.clone();
  private probeGoal = PROBE_REST_POS.clone();
  private isDraggingProbe = false;
  private pointerDownPos = new THREE.Vector2();
  private lastOutcomeKey: string | null = null;

  // Lightweight rolling performance telemetry
  private frameSamples: number[] = [];
  private pixelRatio = 1;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialSnapshot: Workbench3DSnapshot,
    callbacks: WorkbenchEngineCallbacks = {},
  ) {
    this.container = container;
    this.snapshot = initialSnapshot;
    this.callbacks = callbacks;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'default',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('aria-label', 'Interactive 3D Sallen-Key Electronics Workbench');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdad4c8);
    this.scene.fog = new THREE.Fog(0xdad4c8, 18, 34);

    // Offline studio lighting via RoomEnvironment (zero HDR CDN downloads)
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.52;

    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.2, 60);
    const startCam = initialSnapshot.stage === 'welcome' ? CAMERA_WELCOME : CAMERA_ACTIVE;
    this.camera.position.copy(startCam.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(startCam.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 14.5;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.14;
    this.controls.minAzimuthAngle = -0.95;
    this.controls.maxAzimuthAngle = 0.95;
    this.controls.update();

    // Daylight bench illumination
    const hemi = new THREE.HemisphereLight(0xf6f9fc, 0xbab3a4, 0.95);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ea, 1.45);
    keyLight.position.set(5.5, 9.5, 6.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 24;
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd7e7f5, 0.45);
    fillLight.position.set(-6, 4.5, -3);
    this.scene.add(fillLight);

    // Drafting desk + ESD anti-static cutting mat
    const desk = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 24),
      new THREE.MeshStandardMaterial({ color: 0xddd6c9, roughness: 0.9, metalness: 0.0 }),
    );
    desk.rotation.x = -Math.PI / 2;
    desk.position.y = -0.025;
    desk.receiveShadow = true;
    this.scene.add(desk);

    this.matTexture = createCuttingMatTexture();
    const matMesh = new THREE.Mesh(
      new THREE.BoxGeometry(11.8, 0.028, 7.2),
      new THREE.MeshStandardMaterial({ map: this.matTexture, roughness: 0.86, metalness: 0.0 }),
    );
    matMesh.position.set(0.5, -0.014, 0.15);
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
    dom.addEventListener('pointerleave', this.handlePointerLeave);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.requestRender();
  }

  private getTargetProbeWorld(snap: Workbench3DSnapshot): THREE.Vector3 {
    if (snap.stage === 'welcome') {
      return PROBE_REST_POS.clone();
    }
    return snap.selectedNode === 'A' ? this.pcb.tpAWorld.clone() : this.pcb.tpOutWorld.clone();
  }

  public updateSnapshot(next: Workbench3DSnapshot): void {
    const prevStage = this.snapshot.stage;
    this.snapshot = next;

    // Smooth camera swoop on Welcome → Active transition
    if (prevStage === 'welcome' && next.stage === 'active') {
      this.transitionCamera(CAMERA_ACTIVE.pos, CAMERA_ACTIVE.target);
    } else if (prevStage === 'active' && next.stage === 'welcome') {
      this.transitionCamera(CAMERA_WELCOME.pos, CAMERA_WELCOME.target);
    }

    // Gentle focus on revealed fault component strictly AFTER outcome !== null
    const outcomeKey = next.session.outcome ? `${next.session.session_id}:${next.session.outcome.true_hypothesis_id}` : null;
    if (outcomeKey && outcomeKey !== this.lastOutcomeKey) {
      this.lastOutcomeKey = outcomeKey;
      const hyp = next.session.outcome!.true_hypothesis_id;
      const faultTarget =
        hyp === 'H1'
          ? this.pcb.faultTargetsWorld.R1
          : hyp === 'H2'
            ? this.pcb.faultTargetsWorld.R2
            : hyp === 'H3'
              ? this.pcb.faultTargetsWorld.C1
              : hyp === 'H4'
                ? this.pcb.faultTargetsWorld.C2
                : null;
      if (faultTarget) {
        this.transitionCamera(
          new THREE.Vector3(faultTarget.x + 0.55, 3.85, faultTarget.z + 3.45),
          new THREE.Vector3(faultTarget.x + 0.35, 0.3, faultTarget.z),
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
    const goal = this.snapshot.stage === 'welcome' ? CAMERA_WELCOME : CAMERA_ACTIVE;
    this.transitionCamera(goal.pos, goal.target);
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

  private syncVisualState(): void {
    const snap = this.snapshot;
    const recNode: NodeId | null = snap.session.recommendation
      ? (snap.catalog.measurements.find((m) => m.id === snap.session.recommendation!.measurement_id)?.node ?? null)
      : null;

    // Last reading strictly for the selected node (or most recent overall if none yet on that node)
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
              ? 'DIAGNOSED'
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
      recommendedNode: snap.stage === 'active' ? recNode : null,
      ambiguousParts: snap.stage === 'active' ? getAmbiguousComponentIds(snap.session) : [],
      revealedFault: getRevealedFaultHypothesis(snap.session),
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

  private handlePointerMove = (event: PointerEvent) => {
    if (this.disposed) return;
    this.setPointerFromEvent(event);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // Probe drag across horizontal plane with live flexible cable + auto-snap preview
    if (this.isDraggingProbe) {
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragPoint)) {
        this.probePos.set(
          THREE.MathUtils.clamp(this.dragPoint.x, -3.2, 2.2),
          0.62,
          THREE.MathUtils.clamp(this.dragPoint.z, -1.6, 1.8),
        );
        this.dmm.probeGroup.position.copy(this.probePos);
        this.dmm.updateRedCable(this.probePos);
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
    if (data.partId && NOMINAL_PART_INFO[data.partId]) {
      this.renderer.domElement.style.cursor =
        data.partId === 'TP_A' || data.partId === 'TP_OUT' ? 'pointer' : 'help';
      this.callbacks.onHover?.({
        ...NOMINAL_PART_INFO[data.partId],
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
        this.controls.enabled = false;
        this.renderer.domElement.style.cursor = 'grabbing';
        this.callbacks.onHover?.(null);
      }
    }
  };

  private handlePointerUp = (event: PointerEvent) => {
    if (this.disposed) return;

    if (this.isDraggingProbe) {
      this.isDraggingProbe = false;
      this.controls.enabled = true;
      this.renderer.domElement.style.cursor = 'grab';

      // Auto-snap to nearest valid test turret (TP-A or TP-OUT)
      const distA = this.probePos.distanceTo(this.pcb.tpAWorld);
      const distOut = this.probePos.distanceTo(this.pcb.tpOutWorld);
      const snapped: NodeId = distA < distOut ? 'A' : 'VOUT';
      this.probeGoal = snapped === 'A' ? this.pcb.tpAWorld.clone() : this.pcb.tpOutWorld.clone();
      this.callbacks.onSelectNode?.(snapped);
      this.requestRender();
      return;
    }

    // Ignore drags that rotated the camera
    const moved = Math.hypot(event.clientX - this.pointerDownPos.x, event.clientY - this.pointerDownPos.y);
    if (moved > 6) return;

    this.setPointerFromEvent(event);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects([...this.pcb.interactables, ...this.dmm.interactables], false);
    if (hits.length === 0) return;

    const data = hits[0].object.userData as {
      testNode?: NodeId;
      dmmAction?: string;
      freqHz?: number;
    };
    if (data.testNode && this.snapshot.stage === 'active') {
      this.callbacks.onSelectNode?.(data.testNode);
    } else if (data.dmmAction === 'freq' && typeof data.freqHz === 'number' && this.snapshot.stage === 'active') {
      this.callbacks.onSelectFrequency?.(data.freqHz);
    } else if (data.dmmAction === 'toggle-power-or-measure' && this.snapshot.stage === 'active') {
      this.callbacks.onQuickMeasure?.();
    }
  };

  private handlePointerLeave = () => {
    this.callbacks.onHover?.(null);
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.requestRender();
  }

  private requestRender(): void {
    if (this.disposed || this.rafId !== null) return;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.rafId = null;
    if (this.disposed) return;

    const rawDt = (now - this.lastTime) / 1000;
    const dt = Math.min(rawDt, 0.05);
    this.lastTime = now;
    this.animClock += dt;

    let keepRunning = false;

    // Smooth camera preset transition
    if (this.camGoalPos && this.camGoalTarget) {
      const k = Math.min(1, dt * 4.5);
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
        keepRunning = true;
      }
    }

    // DMM rotary selector dial + power LED animation
    this.dmm.setPowered(this.snapshot.stage === 'active', dt);

    // Smooth lifted probe arc transition + live cable update
    if (!this.isDraggingProbe) {
      const dist = this.probePos.distanceTo(this.probeGoal);
      if (dist > 0.01) {
        if (this.snapshot.reducedMotion) {
          this.probePos.copy(this.probeGoal);
        } else {
          const t = Math.min(1, dt * 7.0);
          this.probePos.lerp(this.probeGoal, t);
          if (dist > 0.4) {
            this.probePos.y += Math.sin(Math.min(Math.PI, dist)) * dt * 2.2;
          }
        }
        this.dmm.probeGroup.position.copy(this.probePos);
        this.dmm.updateRedCable(this.probePos);
        keepRunning = true;
      }
    }

    // Pulse recommendation / ambiguity rings gently on-demand
    const hasPulse =
      !this.snapshot.reducedMotion &&
      this.snapshot.stage === 'active' &&
      (Boolean(this.snapshot.session.recommendation) || this.snapshot.session.ambiguity_groups.length > 0);
    if (hasPulse) {
      this.syncPulseOnly();
      keepRunning = true;
    }

    const dampingChanged = this.controls.update();
    if (dampingChanged) keepRunning = true;

    const frameStart = performance.now();
    this.renderer.render(this.scene, this.camera);
    const frameMs = performance.now() - frameStart;
    this.recordMetrics(frameMs, rawDt * 1000);

    if (keepRunning) {
      this.rafId = requestAnimationFrame(this.tick);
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
      recommendedNode: recNode,
      ambiguousParts: getAmbiguousComponentIds(this.snapshot.session),
      revealedFault: getRevealedFaultHypothesis(this.snapshot.session),
      pulsePhase: this.animClock,
      contactNode: this.snapshot.selectedNode,
    });
  }

  private recordMetrics(renderMs: number, intervalMs: number): void {
    if (intervalMs > 1 && intervalMs < 250) {
      this.frameSamples.push(intervalMs);
      if (this.frameSamples.length > 60) this.frameSamples.shift();
    }
    const avg =
      this.frameSamples.length > 0
        ? this.frameSamples.reduce((a, b) => a + b, 0) / this.frameSamples.length
        : renderMs;
    const fps = avg > 0 ? Math.min(120, Math.round(1000 / avg)) : 0;

    // Gentle adaptive DPR downscale on sustained slow frames (e.g., integrated GPU)
    if (this.frameSamples.length >= 30 && avg > 42 && this.pixelRatio > 1.0) {
      this.pixelRatio = 1.0;
      this.renderer.setPixelRatio(this.pixelRatio);
    }

    const gl = this.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererInfo = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'WebGL';

    window.__CIRCUITMEDIC_3D_METRICS__ = {
      fps,
      avgFrameMs: Number(avg.toFixed(2)),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      pixelRatio: this.pixelRatio,
      rendererInfo,
      renderMode: 'on-demand',
    };
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    this.controls.removeEventListener('change', this.handleControlChange);
    this.controls.removeEventListener('start', this.handleUserOrbitStart);
    this.controls.dispose();
    this.pcb.dispose();
    this.dmm.dispose();
    this.matTexture.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
