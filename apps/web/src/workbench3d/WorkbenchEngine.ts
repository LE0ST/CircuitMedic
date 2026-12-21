import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { GraphicsQuality, ResolvedGraphicsQuality } from '../preferences/preferences';
import type { ResolvedTheme } from '../theme/theme';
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
  onResolvedQualityChange?: (quality: ResolvedGraphicsQuality) => void;
}

const CAMERA_ACTIVE_TARGET = new THREE.Vector3(-0.08, 0.25, 0.15);
const CAMERA_ACTIVE_DIR = new THREE.Vector3(0.0, 7.65, 7.98).normalize();
const CAMERA_WELCOME_DIR = new THREE.Vector3(0.19, 5.5, 12.22).normalize();
const CAMERA_FOV_DEG = 36;
const BENCH_HALF_W = 4.65;
const BENCH_HALF_H = 2.65;
const BENCH_FRONT_DEPTH_PAD = 1.35;

interface ThemePalette {
  bg: THREE.Color;
  desk: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  keyColor: THREE.Color;
  keyIntensity: number;
  fillColor: THREE.Color;
  fillIntensity: number;
  envIntensity: number;
}

const THEME_PALETTES: Record<ResolvedTheme, ThemePalette> = {
  light: {
    bg: new THREE.Color(0xdad4c8),
    desk: new THREE.Color(0xddd6c9),
    hemiSky: new THREE.Color(0xf6f9fc),
    hemiGround: new THREE.Color(0xbab3a4),
    hemiIntensity: 0.96,
    keyColor: new THREE.Color(0xfff7ea),
    keyIntensity: 1.42,
    fillColor: new THREE.Color(0xd7e7f5),
    fillIntensity: 0.44,
    envIntensity: 0.5,
  },
  dark: {
    bg: new THREE.Color(0x111716),
    desk: new THREE.Color(0x141b1a),
    hemiSky: new THREE.Color(0x9bb7be),
    hemiGround: new THREE.Color(0x1e2826),
    hemiIntensity: 0.68,
    keyColor: new THREE.Color(0xf4efe4),
    keyIntensity: 1.28,
    fillColor: new THREE.Color(0x5d8d9e),
    fillIntensity: 0.52,
    envIntensity: 0.42,
  },
};

interface QualityProfileConfig {
  maxDpr: number;
  shadows: boolean;
  shadowMapSize: number;
  ibl: boolean;
  fillLight: boolean;
  idlePulseMs: number;
  hemiBoost: number;
  keyBoost: number;
}

const QUALITY_PROFILES: Record<ResolvedGraphicsQuality, QualityProfileConfig> = {
  quality: {
    maxDpr: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    ibl: true,
    fillLight: true,
    idlePulseMs: 40,
    hemiBoost: 0,
    keyBoost: 0,
  },
  balanced: {
    maxDpr: 1.15,
    shadows: true,
    shadowMapSize: 512,
    ibl: true,
    fillLight: true,
    idlePulseMs: 80,
    hemiBoost: 0,
    keyBoost: 0,
  },
  performance: {
    maxDpr: 0.85,
    shadows: false,
    shadowMapSize: 512,
    ibl: false,
    fillLight: false,
    idlePulseMs: 0,
    hemiBoost: 0.28,
    keyBoost: 0.25,
  },
};

function pickInitialAutoQuality(): ResolvedGraphicsQuality {
  if (typeof window === 'undefined') {
    return 'balanced';
  }
  const dpr = window.devicePixelRatio || 1;
  const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency ?? 4) : 4;
  return dpr >= 1.25 && cores >= 6 ? 'quality' : 'balanced';
}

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
  private readonly matTextureLight: THREE.CanvasTexture;
  private readonly matTextureDark: THREE.CanvasTexture;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;
  private readonly fog: THREE.Fog;
  private readonly deskGeo: THREE.PlaneGeometry;
  private readonly deskMat: THREE.MeshStandardMaterial;
  private readonly desk: THREE.Mesh;
  private readonly matGeo: THREE.BoxGeometry;
  private readonly matMat: THREE.MeshStandardMaterial;
  private readonly matMesh: THREE.Mesh;
  private readonly pcb: PcbHandle;
  private readonly dmm: MultimeterHandle;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.58);
  private readonly dragPoint = new THREE.Vector3();

  private snapshot: Workbench3DSnapshot;
  private disposed = false;
  private rafId: number | null = null;
  private isTicking = false;
  private idlePulseTimer: number | null = null;
  private lastSize = { width: 0, height: 0 };
  private lastTime = performance.now();
  private animClock = 0;

  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;
  private currentRightInsetPx = 0;
  private targetRightInsetPx = 0;
  private probePos = PROBE_REST_POS.clone();
  private probeGoal = PROBE_REST_POS.clone();
  private isDraggingProbe = false;
  private dragPointerId: number | null = null;
  private dragHoverNode: NodeId | null = null;
  private pointerDownPos = new THREE.Vector2();
  private lastOutcomeKey: string | null = null;
  private lastSessionId: string;
  private userHasOrbited = false;
  private appliedTheme: ResolvedTheme;
  private themeSettled = true;

  // Quality & visual effects state
  private qualityPref: GraphicsQuality;
  private resolvedQuality: ResolvedGraphicsQuality;
  private effectsDisabled: boolean;
  private shadowsEnabled = true;
  private idleRenderActive = false;
  private autoFrameSamples: number[] = [];
  private autoSwitchCount = 0;
  private lastAutoSwitchTime = 0;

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

    this.qualityPref = initialSnapshot.graphicsQuality ?? 'auto';
    this.resolvedQuality =
      this.qualityPref === 'auto' ? pickInitialAutoQuality() : this.qualityPref;
    this.effectsDisabled = Boolean(initialSnapshot.disableVisualEffects);
    this.targetRightInsetPx = Math.max(0, initialSnapshot.rightInsetPx ?? 0);
    this.currentRightInsetPx = this.targetRightInsetPx;

    const initialProfile = QUALITY_PROFILES[this.resolvedQuality];
    this.shadowsEnabled = initialProfile.shadows && !this.effectsDisabled;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, initialProfile.maxDpr);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'default',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = this.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = this.shadowsEnabled;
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

    this.appliedTheme = initialSnapshot.theme ?? 'light';
    const initialPalette = THEME_PALETTES[this.appliedTheme];

    this.scene = new THREE.Scene();
    this.scene.background = initialPalette.bg.clone();
    this.fog = new THREE.Fog(initialPalette.bg.getHex(), 28, 52);
    this.scene.fog = this.fog;

    // Offline studio lighting via RoomEnvironment (zero CDN HDR downloads)
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = initialPalette.envIntensity;

    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, width / height, 0.2, 70);
    this.applyCameraViewOffset(width, height);
    const startCam = this.computeFramedCamera(
      initialSnapshot.stage,
      this.getVisibleAspect(width, height),
    );
    this.camera.position.copy(startCam.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(startCam.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 4.0;
    this.controls.maxDistance = 24.0;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.14;
    this.controls.minAzimuthAngle = -0.95;
    this.controls.maxAzimuthAngle = 0.95;
    this.controls.update();

    // Bench illumination (light / dark parity, PCB materials remain invariant)
    this.hemiLight = new THREE.HemisphereLight(
      initialPalette.hemiSky,
      initialPalette.hemiGround,
      initialPalette.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(
      initialPalette.keyColor,
      initialPalette.keyIntensity,
    );
    this.keyLight.position.set(5.4, 9.6, 6.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 24;
    this.keyLight.shadow.camera.left = -7.2;
    this.keyLight.shadow.camera.right = 7.2;
    this.keyLight.shadow.camera.top = 5.2;
    this.keyLight.shadow.camera.bottom = -5.2;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(
      initialPalette.fillColor,
      initialPalette.fillIntensity,
    );
    this.fillLight.position.set(-6, 4.5, -3);
    this.scene.add(this.fillLight);

    // Drafting desk + ESD anti-static cutting mat (both light/dark textures cached)
    this.deskGeo = new THREE.PlaneGeometry(42, 28);
    this.deskMat = new THREE.MeshStandardMaterial({
      color: initialPalette.desk.clone(),
      roughness: 0.9,
      metalness: 0.0,
    });
    const desk = new THREE.Mesh(this.deskGeo, this.deskMat);
    desk.rotation.x = -Math.PI / 2;
    desk.position.y = -0.025;
    desk.receiveShadow = this.shadowsEnabled;
    this.desk = desk;
    this.scene.add(this.desk);

    this.matTextureLight = createCuttingMatTexture('light');
    this.matTextureDark = createCuttingMatTexture('dark');
    this.matGeo = new THREE.BoxGeometry(12.2, 0.028, 7.2);
    this.matMat = new THREE.MeshStandardMaterial({
      map: this.appliedTheme === 'dark' ? this.matTextureDark : this.matTextureLight,
      roughness: 0.86,
      metalness: 0.0,
    });
    const matMesh = new THREE.Mesh(this.matGeo, this.matMat);
    matMesh.position.set(0.15, -0.014, 0.14);
    matMesh.receiveShadow = this.shadowsEnabled;
    this.matMesh = matMesh;
    this.scene.add(this.matMesh);

    // Assemble PCB + DMM + Probe + Cables
    this.pcb = buildSallenKeyPcb();
    this.scene.add(this.pcb.group);

    this.dmm = buildMultimeterAndProbe();
    this.scene.add(this.dmm.group, this.dmm.probeGroup, this.dmm.redCable, this.dmm.blackCable);

    this.applyQualityProfile(this.resolvedQuality, true, false);
    this.callbacks.onResolvedQualityChange?.(this.resolvedQuality);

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

    this.resizeObserver = new ResizeObserver(() => this.syncContainerSize(true));
    this.resizeObserver.observe(container);

    this.requestRender();
  }

  private getVisibleAspect(width: number, height: number): number {
    const visibleWidth = Math.max(320, width - this.targetRightInsetPx);
    return visibleWidth / Math.max(240, height);
  }

  private applyCameraViewOffset(width: number, height: number): void {
    if (this.currentRightInsetPx > 0.5) {
      this.camera.setViewOffset(width, height, this.currentRightInsetPx / 2, 0, width, height);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  private getTargetLightIntensities(theme: ResolvedTheme): {
    hemi: number;
    key: number;
    fill: number;
    env: number;
  } {
    const p = THEME_PALETTES[theme];
    const profile = QUALITY_PROFILES[this.resolvedQuality];
    return {
      hemi: p.hemiIntensity + profile.hemiBoost,
      key: p.keyIntensity + profile.keyBoost,
      fill: profile.fillLight ? p.fillIntensity : 0,
      env: profile.ibl ? p.envIntensity : 0,
    };
  }

  private applyQualityProfile(
    target: ResolvedGraphicsQuality,
    force = false,
    notify = true,
  ): void {
    const prevResolved = this.resolvedQuality;
    const prevShadows = this.shadowsEnabled;
    const profile = QUALITY_PROFILES[target];
    const nextShadows = profile.shadows && !this.effectsDisabled;
    const nextDpr = Math.min(window.devicePixelRatio || 1, profile.maxDpr);

    if (
      !force &&
      target === prevResolved &&
      nextShadows === prevShadows &&
      nextDpr === this.pixelRatio
    ) {
      return;
    }

    this.resolvedQuality = target;
    this.shadowsEnabled = nextShadows;
    this.pixelRatio = nextDpr;

    this.renderer.setPixelRatio(this.pixelRatio);
    if (this.lastSize.width >= 10 && this.lastSize.height >= 10) {
      this.renderer.setSize(this.lastSize.width, this.lastSize.height, false);
    }

    this.renderer.shadowMap.enabled = nextShadows;
    this.keyLight.castShadow = nextShadows;
    this.desk.receiveShadow = nextShadows;
    this.matMesh.receiveShadow = nextShadows;

    if (nextShadows) {
      if (
        this.keyLight.shadow.mapSize.x !== profile.shadowMapSize ||
        this.keyLight.shadow.mapSize.y !== profile.shadowMapSize
      ) {
        this.keyLight.shadow.map?.dispose();
        this.keyLight.shadow.map = null;
        this.keyLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
      }
      this.renderer.shadowMap.needsUpdate = true;
    } else {
      this.renderer.shadowMap.needsUpdate = false;
    }

    if (prevShadows !== nextShadows) {
      this.deskMat.needsUpdate = true;
      this.matMat.needsUpdate = true;
    }

    this.scene.environment = profile.ibl ? this.envRT.texture : null;
    this.fillLight.visible = profile.fillLight;

    if (this.themeSettled) {
      const targetLights = this.getTargetLightIntensities(this.appliedTheme);
      this.hemiLight.intensity = targetLights.hemi;
      this.keyLight.intensity = targetLights.key;
      this.fillLight.intensity = targetLights.fill;
      this.scene.environmentIntensity = targetLights.env;
    }

    this.pcb.setEffectsEnabled?.(!this.effectsDisabled);

    if (notify && target !== prevResolved) {
      this.callbacks.onResolvedQualityChange?.(target);
    }
    if (notify) {
      this.pushCurrentMetrics();
    }
  }

  private computeFramedCamera(
    stage: 'welcome' | 'active',
    aspect: number,
  ): { pos: THREE.Vector3; target: THREE.Vector3 } {
    const safeAspect = Math.max(aspect, 0.55);
    const vFovRad = THREE.MathUtils.degToRad(CAMERA_FOV_DEG);
    const tanHalfV = Math.tan(vFovRad / 2);
    const tanHalfH = tanHalfV * safeAspect;
    const hFov = 2 * Math.atan(tanHalfH);
    const tanHalfHReal = Math.tan(hFov / 2);
    const margin = 1.12;

    if (stage === 'welcome') {
      // Shift target slightly left on wide screens so PCB+DMM sit gracefully in the right ~58% behind the headline.
      const shiftT = THREE.MathUtils.clamp((safeAspect - 1.0) / 0.25, 0, 1);
      const targetX = THREE.MathUtils.lerp(-0.08, -1.75, shiftT);
      const target = new THREE.Vector3(targetX, 0.25, -0.45);
      const effectiveHalfW = BENCH_HALF_W + Math.abs(targetX - -0.08) * 0.55;
      const distH = (effectiveHalfW * margin) / tanHalfHReal;
      const distV = (BENCH_HALF_H * margin) / tanHalfV;
      const dist = THREE.MathUtils.clamp(Math.max(distH, distV) + BENCH_FRONT_DEPTH_PAD, 11.2, 22.0);
      return {
        pos: target.clone().addScaledVector(CAMERA_WELCOME_DIR, dist),
        target,
      };
    }

    // Active / Compare view: fit full PCB + DMM LCD bounding box with ~10-12% margin across all widths.
    const distH = (BENCH_HALF_W * margin) / tanHalfHReal;
    const distV = (BENCH_HALF_H * margin) / tanHalfV;
    const dist = THREE.MathUtils.clamp(Math.max(distH, distV) + BENCH_FRONT_DEPTH_PAD, 9.8, 22.0);
    const target = CAMERA_ACTIVE_TARGET.clone();
    return {
      pos: target.clone().addScaledVector(CAMERA_ACTIVE_DIR, dist),
      target,
    };
  }

  private applyThemeTarget(nextTheme: ResolvedTheme, instant: boolean): void {
    if (nextTheme === this.appliedTheme && this.themeSettled) {
      return;
    }
    this.appliedTheme = nextTheme;
    const nextMap = nextTheme === 'dark' ? this.matTextureDark : this.matTextureLight;
    if (this.matMat.map !== nextMap) {
      this.matMat.map = nextMap;
      this.matMat.needsUpdate = true;
    }

    if (instant) {
      const p = THEME_PALETTES[nextTheme];
      const lights = this.getTargetLightIntensities(nextTheme);
      (this.scene.background as THREE.Color).copy(p.bg);
      this.fog.color.copy(p.bg);
      this.deskMat.color.copy(p.desk);
      this.hemiLight.color.copy(p.hemiSky);
      this.hemiLight.groundColor.copy(p.hemiGround);
      this.hemiLight.intensity = lights.hemi;
      this.keyLight.color.copy(p.keyColor);
      this.keyLight.intensity = lights.key;
      this.fillLight.color.copy(p.fillColor);
      this.fillLight.intensity = lights.fill;
      this.scene.environmentIntensity = lights.env;
      this.themeSettled = true;
    } else {
      this.themeSettled = false;
    }
  }

  private stepThemeLerp(dt: number): boolean {
    if (this.themeSettled) return false;
    const p = THEME_PALETTES[this.appliedTheme];
    const lights = this.getTargetLightIntensities(this.appliedTheme);
    const k = Math.min(1, dt * 9.5);
    const bg = this.scene.background as THREE.Color;
    bg.lerp(p.bg, k);
    this.fog.color.copy(bg);
    this.deskMat.color.lerp(p.desk, k);
    this.hemiLight.color.lerp(p.hemiSky, k);
    this.hemiLight.groundColor.lerp(p.hemiGround, k);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, lights.hemi, k);
    this.keyLight.color.lerp(p.keyColor, k);
    this.keyLight.intensity = THREE.MathUtils.lerp(this.keyLight.intensity, lights.key, k);
    this.fillLight.color.lerp(p.fillColor, k);
    this.fillLight.intensity = THREE.MathUtils.lerp(this.fillLight.intensity, lights.fill, k);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(
      this.scene.environmentIntensity,
      lights.env,
      k,
    );

    const diff =
      Math.abs(bg.r - p.bg.r) +
      Math.abs(bg.g - p.bg.g) +
      Math.abs(bg.b - p.bg.b) +
      Math.abs(this.hemiLight.intensity - lights.hemi) +
      Math.abs(this.keyLight.intensity - lights.key);
    if (diff < 0.004) {
      this.applyThemeTarget(this.appliedTheme, true);
      return false;
    }
    return true;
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

    // Graphics quality & visual effects updates (never recreates WebGL context)
    const nextQualityPref = next.graphicsQuality ?? 'auto';
    const nextEffectsDisabled = Boolean(next.disableVisualEffects);
    const qualityPrefChanged = nextQualityPref !== this.qualityPref;
    const effectsChanged = nextEffectsDisabled !== this.effectsDisabled;
    this.qualityPref = nextQualityPref;
    this.effectsDisabled = nextEffectsDisabled;

    if (qualityPrefChanged || effectsChanged) {
      if (qualityPrefChanged) {
        this.autoFrameSamples = [];
        if (nextQualityPref === 'auto') {
          this.autoSwitchCount = 0;
          this.lastAutoSwitchTime = performance.now();
          this.applyQualityProfile(pickInitialAutoQuality(), true, true);
        } else {
          this.applyQualityProfile(nextQualityPref, true, true);
        }
      } else {
        this.applyQualityProfile(this.resolvedQuality, true, true);
      }
    }

    // Update right inset before computing framing so welcome -> active lands in unobstructed space
    const nextInset = Math.max(0, next.rightInsetPx ?? 0);
    const insetChanged = Math.abs(nextInset - this.targetRightInsetPx) > 0.5;
    if (insetChanged) {
      this.targetRightInsetPx = nextInset;
      if (next.reducedMotion) {
        this.currentRightInsetPx = nextInset;
        this.applyCameraViewOffset(this.lastSize.width, this.lastSize.height);
      }
    }

    const visibleAspect = this.getVisibleAspect(this.lastSize.width, this.lastSize.height);

    // Apply light/dark theme parity cleanly without touching PCB material colors
    const nextTheme = next.theme ?? 'light';
    if (nextTheme !== this.appliedTheme) {
      this.applyThemeTarget(nextTheme, Boolean(next.reducedMotion));
    }

    // Smooth camera swoop only on explicit stage transitions, inset changes, or reset after outcome
    if (prevStage === 'welcome' && next.stage === 'active') {
      this.userHasOrbited = false;
      const framed = this.computeFramedCamera('active', visibleAspect);
      this.transitionCamera(framed.pos, framed.target);
    } else if (prevStage === 'active' && next.stage === 'welcome') {
      this.userHasOrbited = false;
      const framed = this.computeFramedCamera('welcome', visibleAspect);
      this.transitionCamera(framed.pos, framed.target);
    } else if (sessionChanged && prevHadOutcome && next.stage === 'active') {
      this.userHasOrbited = false;
      const framed = this.computeFramedCamera('active', visibleAspect);
      this.transitionCamera(framed.pos, framed.target);
    } else if (insetChanged && !this.userHasOrbited && !this.lastOutcomeKey) {
      const framed = this.computeFramedCamera(next.stage, visibleAspect);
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
    this.userHasOrbited = false;
    const visibleAspect = this.getVisibleAspect(this.lastSize.width, this.lastSize.height);
    const framed = this.computeFramedCamera(this.snapshot.stage, visibleAspect);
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

  private resolveRecommendedNode(snap: Workbench3DSnapshot): NodeId | null {
    if (snap.stage !== 'active') return null;
    if (snap.recommendedNodeOverride !== undefined) {
      return snap.recommendedNodeOverride;
    }
    if (snap.suppressDominantSignals) {
      return null;
    }
    return snap.session.recommendation
      ? (snap.catalog.measurements.find((m) => m.id === snap.session.recommendation!.measurement_id)
          ?.node ?? null)
      : null;
  }

  private syncVisualState(): void {
    const snap = this.snapshot;
    const recNode = this.resolveRecommendedNode(snap);

    const nodeReadings = snap.session.history.filter((h) => h.node === snap.selectedNode);
    const latest =
      nodeReadings.length > 0
        ? nodeReadings[nodeReadings.length - 1]
        : snap.session.history.length > 0
          ? snap.session.history[snap.session.history.length - 1]
          : null;

    let statusLine: string;
    if (snap.suppressDominantSignals) {
      if (snap.session.status === 'diagnosed') {
        statusLine = snap.session.outcome?.is_correct ? 'CORRECT DIAG.' : 'INCORRECT DIAG.';
      } else if (snap.session.status === 'abstained') {
        statusLine = 'ABSTAINED';
      } else if (snap.dmmStatusOverride) {
        statusLine = snap.dmmStatusOverride;
      } else {
        statusLine = snap.session.history.length > 0 ? 'RECORDED' : 'READY';
      }
    } else if (snap.dmmStatusOverride) {
      statusLine = snap.dmmStatusOverride;
    } else {
      statusLine =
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
    }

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
      recommendedNode: recNode,
      ambiguousParts: snap.stage === 'active' ? getAmbiguousComponentIds(snap.session) : [],
      stagedComponent: snap.stage === 'active' ? this.getStagedComponent() : null,
      revealedFault: getRevealedFaultHypothesis(snap.session),
      selectedOutcomeComponent: this.getOutcomeSelectedComponent(),
      outcomeIsCorrect: snap.session.outcome ? snap.session.outcome.is_correct : null,
      pulsePhase: this.animClock,
      contactNode: snap.stage === 'active' ? snap.selectedNode : null,
      guidedHighlight: snap.stage === 'active' ? (snap.guidedHighlight ?? null) : null,
      theme: snap.theme ?? 'light',
      disableVisualEffects: this.effectsDisabled,
    });
  }

  private handleControlChange = () => {
    if (!this.isTicking) {
      this.requestRender();
    }
  };

  private handleUserOrbitStart = () => {
    this.userHasOrbited = true;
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
        if (this.shadowsEnabled) {
          this.renderer.shadowMap.needsUpdate = true;
        }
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
      const allowStaging = this.snapshot.allowComponentStaging ?? true;
      const { info, actionHint } = getHoverPartInfo(data.partId, this.snapshot.session, {
        suppressActionHint: this.snapshot.stage !== 'active',
        allowComponentStaging: allowStaging,
      });
      const isClickable =
        data.partId === 'TP_A' ||
        data.partId === 'TP_OUT' ||
        (this.snapshot.stage === 'active' &&
          allowStaging &&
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
      (this.snapshot.allowComponentStaging ?? true) &&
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

  private syncContainerSize(renderImmediately: boolean): boolean {
    if (this.disposed) return false;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width < 10 || height < 10) {
      return false;
    }
    if (width === this.lastSize.width && height === this.lastSize.height) {
      return false;
    }

    this.lastSize = { width, height };
    this.camera.aspect = width / height;
    this.applyCameraViewOffset(width, height);
    this.renderer.setSize(width, height, false);

    if (!this.userHasOrbited && !this.lastOutcomeKey) {
      const visibleAspect = this.getVisibleAspect(width, height);
      const framed = this.computeFramedCamera(this.snapshot.stage, visibleAspect);
      if (this.snapshot.reducedMotion) {
        this.camera.position.copy(framed.pos);
        this.controls.target.copy(framed.target);
        this.controls.update();
        this.camGoalPos = null;
        this.camGoalTarget = null;
      } else {
        this.camGoalPos = framed.pos.clone();
        this.camGoalTarget = framed.target.clone();
      }
    }

    if (this.shadowsEnabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    if (renderImmediately && !this.snapshot.isHidden) {
      const frameStart = performance.now();
      this.renderer.render(this.scene, this.camera);
      const renderMs = performance.now() - frameStart;
      this.recordMetrics(renderMs, 0, frameStart, false, true);
      this.requestRender();
    } else if (!this.snapshot.isHidden) {
      this.requestRender();
    }
    return true;
  }

  private requestRender(): void {
    if (this.disposed || this.snapshot.isHidden) return;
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
    if (this.disposed || this.snapshot.isHidden) return;

    this.isTicking = true;
    try {
      this.syncContainerSize(false);

      const rawDt = (now - this.lastTime) / 1000;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.08);
      this.lastTime = now;
      this.animClock += dt;

      let activeMotion = false;
      if (this.stepThemeLerp(dt)) {
        activeMotion = true;
      }

      // Smooth right inset frustum shift (zero-stretch camera offset for side panel)
      const insetDiff = this.targetRightInsetPx - this.currentRightInsetPx;
      if (Math.abs(insetDiff) > 0.5) {
        if (this.snapshot.reducedMotion) {
          this.currentRightInsetPx = this.targetRightInsetPx;
        } else {
          this.currentRightInsetPx = THREE.MathUtils.lerp(
            this.currentRightInsetPx,
            this.targetRightInsetPx,
            Math.min(1, dt * 8.5),
          );
          if (Math.abs(this.targetRightInsetPx - this.currentRightInsetPx) <= 0.5) {
            this.currentRightInsetPx = this.targetRightInsetPx;
          } else {
            activeMotion = true;
          }
        }
        this.applyCameraViewOffset(this.lastSize.width, this.lastSize.height);
      }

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
          let settledNow = false;
          if (this.snapshot.reducedMotion) {
            this.probePos.copy(this.probeGoal);
            settledNow = true;
          } else {
            const t = Math.min(1, dt * 7.2);
            this.probePos.lerp(this.probeGoal, t);
            if (dist > 0.4) {
              this.probePos.y += Math.sin(Math.min(Math.PI, dist)) * dt * 2.0;
            }
            if (this.probePos.distanceTo(this.probeGoal) <= 0.01) {
              this.probePos.copy(this.probeGoal);
              settledNow = true;
            } else {
              activeMotion = true;
            }
          }
          this.dmm.probeGroup.position.copy(this.probePos);
          this.dmm.updateRedCable(this.probePos);
          if (settledNow && this.shadowsEnabled) {
            this.renderer.shadowMap.needsUpdate = true;
          }
        }
      }

      const dampingChanged = this.controls.update();
      if (dampingChanged) activeMotion = true;

      const recNode = this.resolveRecommendedNode(this.snapshot);
      const profile = QUALITY_PROFILES[this.resolvedQuality];
      const hasPulse =
        !this.snapshot.isHidden &&
        !this.snapshot.reducedMotion &&
        !this.effectsDisabled &&
        profile.idlePulseMs > 0 &&
        this.snapshot.stage === 'active' &&
        !this.snapshot.session.outcome &&
        (Boolean(recNode) ||
          this.snapshot.session.ambiguity_groups.length > 0 ||
          Boolean(this.snapshot.guidedHighlight));
      this.idleRenderActive = hasPulse;
      if (hasPulse) {
        this.syncPulseOnly();
      }

      const frameStart = performance.now();
      this.renderer.render(this.scene, this.camera);
      const renderMs = performance.now() - frameStart;
      this.recordMetrics(renderMs, rawDt * 1000, now, activeMotion);

      if (activeMotion) {
        if (this.rafId === null) {
          this.rafId = requestAnimationFrame(this.tick);
        }
      } else if (hasPulse && profile.idlePulseMs > 0) {
        if (this.rafId === null && this.idlePulseTimer === null) {
          this.idlePulseTimer = window.setTimeout(() => {
            this.idlePulseTimer = null;
            this.requestRender();
          }, profile.idlePulseMs);
        }
      }
    } finally {
      this.isTicking = false;
    }
  };

  private syncPulseOnly(): void {
    const recNode = this.resolveRecommendedNode(this.snapshot);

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
      guidedHighlight: this.snapshot.stage === 'active' ? (this.snapshot.guidedHighlight ?? null) : null,
      theme: this.snapshot.theme ?? 'light',
      disableVisualEffects: this.effectsDisabled,
    });
  }

  private pushCurrentMetrics(): void {
    const avg =
      this.frameSamples.length > 0
        ? this.frameSamples.reduce((a, b) => a + b, 0) / this.frameSamples.length
        : 16.7;
    const fps = avg > 0 ? Math.min(60, Math.round(1000 / avg)) : 0;
    const profile = QUALITY_PROFILES[this.resolvedQuality];
    const recNode = this.resolveRecommendedNode(this.snapshot);
    this.idleRenderActive =
      !this.snapshot.isHidden &&
      !this.snapshot.reducedMotion &&
      !this.effectsDisabled &&
      profile.idlePulseMs > 0 &&
      this.snapshot.stage === 'active' &&
      !this.snapshot.session.outcome &&
      (Boolean(recNode) ||
        this.snapshot.session.ambiguity_groups.length > 0 ||
        Boolean(this.snapshot.guidedHighlight));

    const metrics: Workbench3DMetrics = {
      fps,
      avgFrameMs: Number(
        (window.__CIRCUITMEDIC_3D_METRICS__?.avgFrameMs ?? 0).toFixed(2),
      ),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      pixelRatio: this.pixelRatio,
      rendererInfo: this.rendererInfo,
      renderMode: 'on-demand',
      resolvedQuality: this.resolvedQuality,
      bufferWidth: this.renderer.domElement.width,
      bufferHeight: this.renderer.domElement.height,
      shadowsEnabled: this.shadowsEnabled,
      idleRenderActive: this.idleRenderActive,
    };
    window.__CIRCUITMEDIC_3D_METRICS__ = metrics;
    this.lastMetricsPush = performance.now();
    this.callbacks.onMetrics?.(metrics);
  }

  private recordMetrics(
    renderMs: number,
    intervalMs: number,
    now: number,
    isActiveMotion: boolean,
    forcePush = false,
  ): void {
    // Only sample intervals during continuous motion so on-demand idle pauses do not skew FPS.
    if (isActiveMotion && intervalMs > 4 && intervalMs < 120) {
      this.frameSamples.push(intervalMs);
      if (this.frameSamples.length > 60) this.frameSamples.shift();

      if (this.qualityPref === 'auto') {
        this.autoFrameSamples.push(intervalMs);
        if (this.autoFrameSamples.length > 24) this.autoFrameSamples.shift();

        if (
          this.autoFrameSamples.length >= 24 &&
          this.autoSwitchCount < 2 &&
          now - this.lastAutoSwitchTime >= 8000
        ) {
          const autoAvg =
            this.autoFrameSamples.reduce((a, b) => a + b, 0) / this.autoFrameSamples.length;
          let nextQuality: ResolvedGraphicsQuality | null = null;
          if (autoAvg > 30 && this.resolvedQuality === 'quality') {
            nextQuality = 'balanced';
          } else if (autoAvg > 44 && this.resolvedQuality === 'balanced') {
            nextQuality = 'performance';
          } else if (autoAvg < 13 && this.resolvedQuality === 'balanced') {
            nextQuality = 'quality';
          }
          if (nextQuality) {
            this.autoSwitchCount += 1;
            this.lastAutoSwitchTime = now;
            this.autoFrameSamples = [];
            this.applyQualityProfile(nextQuality, false, true);
          }
        }
      }
    }
    const avg =
      this.frameSamples.length > 0
        ? this.frameSamples.reduce((a, b) => a + b, 0) / this.frameSamples.length
        : Math.max(renderMs, 16.7);
    const fps = avg > 0 ? Math.min(60, Math.round(1000 / avg)) : 0;

    const metrics: Workbench3DMetrics = {
      fps,
      avgFrameMs: Number(renderMs.toFixed(2)),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      pixelRatio: this.pixelRatio,
      rendererInfo: this.rendererInfo,
      renderMode: 'on-demand',
      resolvedQuality: this.resolvedQuality,
      bufferWidth: this.renderer.domElement.width,
      bufferHeight: this.renderer.domElement.height,
      shadowsEnabled: this.shadowsEnabled,
      idleRenderActive: this.idleRenderActive,
    };
    window.__CIRCUITMEDIC_3D_METRICS__ = metrics;

    if (forcePush || now - this.lastMetricsPush >= 400) {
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
    this.matTextureLight.dispose();
    this.matTextureDark.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
