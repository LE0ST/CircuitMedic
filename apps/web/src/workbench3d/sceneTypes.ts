import type { GraphicsQuality, ResolvedGraphicsQuality } from '../preferences/preferences';
import type { ResolvedTheme } from '../theme/theme';
import type { CatalogResponse, HypothesisId, NodeId, SessionState } from '../types/api';

export type WorkbenchStage = 'welcome' | 'active';

export type GuidedHighlight = 'path' | 'c1' | 'c2' | 'follower' | null;

export type DiagnosableComponentId = 'R1' | 'R2' | 'C1' | 'C2';

export type InspectablePartId =
  | DiagnosableComponentId
  | 'OPAMP'
  | 'TP_A'
  | 'TP_OUT'
  | 'NODE_B'
  | 'VIN'
  | 'GND';

export const COMPONENT_FAULT_LABEL: Record<DiagnosableComponentId, string> = {
  R1: 'R1 doubled',
  R2: 'R2 doubled',
  C1: 'C1 doubled',
  C2: 'C2 doubled',
};

export const COMPONENT_TO_HYPOTHESIS: Record<DiagnosableComponentId, HypothesisId> = {
  R1: 'H1',
  R2: 'H2',
  C1: 'H3',
  C2: 'H4',
};

export const HYPOTHESIS_TO_COMPONENT: Partial<Record<HypothesisId, DiagnosableComponentId>> = {
  H1: 'R1',
  H2: 'R2',
  H3: 'C1',
  H4: 'C2',
};

export interface PhysicalValueSummary {
  partName: string;
  nominalValue: string;
  actualValue: string;
}

// Pure display-only lookup rendered strictly AFTER session.outcome !== null.
export const HYPOTHESIS_PHYSICAL_SUMMARY: Record<HypothesisId, PhysicalValueSummary> = {
  H0: {
    partName: 'All components (Healthy)',
    nominalValue: 'R1/R2 = 10 kΩ · C1/C2 = 10 nF',
    actualValue: 'All components at nominal values',
  },
  H1: {
    partName: 'Resistor R1',
    nominalValue: '10 kΩ (Brown–Black–Orange–Gold)',
    actualValue: '20 kΩ (Red–Black–Orange–Gold, 2× nominal)',
  },
  H2: {
    partName: 'Resistor R2',
    nominalValue: '10 kΩ (Brown–Black–Orange–Gold)',
    actualValue: '20 kΩ (Red–Black–Orange–Gold, 2× nominal)',
  },
  H3: {
    partName: 'Capacitor C1',
    nominalValue: '10 nF (stamped 103)',
    actualValue: '20 nF (stamped 203, 2× nominal)',
  },
  H4: {
    partName: 'Capacitor C2',
    nominalValue: '10 nF (stamped 103)',
    actualValue: '20 nF (stamped 203, 2× nominal)',
  },
};

export interface NominalPartInfo {
  id: InspectablePartId;
  title: string;
  nominalSpec: string;
  detail: string;
}

// Strictly nominal component specs for hover inspection.
// NEVER leaks hidden fault truth prior to session.outcome !== null.
export const NOMINAL_PART_INFO: Record<InspectablePartId, NominalPartInfo> = {
  R1: {
    id: 'R1',
    title: 'Resistor R1',
    nominalSpec: '10 kΩ ±5% · Vin → A',
    detail: 'Series input resistor (brown–black–orange–gold). Swaps symmetrically with R2 in Vout.',
  },
  R2: {
    id: 'R2',
    title: 'Resistor R2',
    nominalSpec: '10 kΩ ±5% · A → B',
    detail: 'Second series resistor (brown–black–orange–gold). Directly shapes internal node A.',
  },
  C1: {
    id: 'C1',
    title: 'Capacitor C1',
    nominalSpec: '10 nF (103) · A → Vout',
    detail: 'Ceramic disc feedback capacitor linking node A directly to the follower output.',
  },
  C2: {
    id: 'C2',
    title: 'Capacitor C2',
    nominalSpec: '10 nF (103) · B → GND',
    detail: 'Ceramic disc shunt capacitor from internal node B to reference ground.',
  },
  OPAMP: {
    id: 'OPAMP',
    title: 'Ideal Op-Amp Follower',
    nominalSpec: 'Unity gain (×1) · VB = Vout',
    detail: 'Non-inverting input senses node B; inverting input loops directly back to Vout.',
  },
  TP_A: {
    id: 'TP_A',
    title: 'Test Point TP-A',
    nominalSpec: 'Internal Node A · 2 credits',
    detail: 'Measurable brass turret between R1 and R2. Breaks nominal R1/R2 output swap symmetry.',
  },
  TP_OUT: {
    id: 'TP_OUT',
    title: 'Test Point TP-OUT',
    nominalSpec: 'Output Node Vout · 1 credit',
    detail: 'Measurable brass turret at the follower output. Same voltage as internal node B.',
  },
  NODE_B: {
    id: 'NODE_B',
    title: 'Internal Node B',
    nominalSpec: 'Unprobed via · VB = Vout',
    detail: 'Electrically distinct from Vout, equal voltage in the ideal unity-gain model.',
  },
  VIN: {
    id: 'VIN',
    title: 'AC Excitation (Vin)',
    nominalSpec: '1.0 V RMS sinusoidal input',
    detail: 'Driven at the selected catalog frequency (500 Hz, 1,591.55 Hz, or 5,000 Hz).',
  },
  GND: {
    id: 'GND',
    title: 'Reference Ground (GND)',
    nominalSpec: '0 V return · Black clip attached',
    detail: 'Common reference node tied directly to the multimeter COM terminal.',
  },
};

export interface HoverInfo extends NominalPartInfo {
  screenX: number;
  screenY: number;
  actionHint?: string;
}

export interface Workbench3DSnapshot {
  catalog: CatalogResponse;
  session: SessionState;
  stage: WorkbenchStage;
  selectedNode: NodeId;
  selectedFrequencyHz: number;
  stagedHypothesis: HypothesisId | null;
  isMeasuring: boolean;
  reducedMotion: boolean;
  suppressDominantSignals?: boolean;
  recommendedNodeOverride?: NodeId | null | undefined;
  dmmStatusOverride?: string | null;
  allowComponentStaging?: boolean;
  guidedHighlight?: GuidedHighlight;
  theme?: ResolvedTheme;
  isHidden?: boolean;
  rightInsetPx?: number;
  transitionDurationMs?: number;
  graphicsQuality?: GraphicsQuality;
  disableVisualEffects?: boolean;
}

export interface Workbench3DMetrics {
  fps: number;
  avgFrameMs: number;
  drawCalls: number;
  triangles: number;
  pixelRatio: number;
  rendererInfo: string;
  renderMode: 'on-demand';
  resolvedQuality: ResolvedGraphicsQuality;
  bufferWidth: number;
  bufferHeight: number;
  shadowsEnabled: boolean;
  idleRenderActive: boolean;
  timestampMs?: number;
  containerWidth?: number;
  containerHeight?: number;
  aspectRatio?: number;
  cameraPos?: [number, number, number];
  cameraTarget?: [number, number, number];
  cameraZoom?: number;
  rightInsetPx?: number;
  targetRightInsetPx?: number;
  probePos?: [number, number, number];
  shadowUpdateCount?: number;
  pendingRafCount?: number;
  maxConcurrentRaf?: number;
  engineInstanceId?: number;
  liveEngineCount?: number;
  rendererInitCount?: number;
  renderCount?: number;
  paused?: boolean;
  geometries?: number;
  textures?: number;
}

export function isDiagnosableComponentId(id: InspectablePartId): id is DiagnosableComponentId {
  return id === 'R1' || id === 'R2' || id === 'C1' || id === 'C2';
}

export interface HoverPartInfoOptions {
  suppressActionHint?: boolean;
  allowComponentStaging?: boolean;
}

export function getHoverPartInfo(
  partId: InspectablePartId,
  session: SessionState,
  options?: HoverPartInfoOptions,
): { info: NominalPartInfo; actionHint?: string } {
  const base = NOMINAL_PART_INFO[partId];
  const suppressActionHint = options?.suppressActionHint ?? false;
  const allowComponentStaging = options?.allowComponentStaging ?? true;

  if (!session.outcome) {
    let actionHint: string | undefined;
    if (!suppressActionHint) {
      if (isDiagnosableComponentId(partId)) {
        if (allowComponentStaging) {
          actionHint = `Click to select ${COMPONENT_FAULT_LABEL[partId]} for diagnosis`;
        }
      } else if (partId === 'TP_A' || partId === 'TP_OUT') {
        actionHint = 'Click to move red probe here';
      }
    }
    return {
      info: base,
      actionHint,
    };
  }

  const trueComp = HYPOTHESIS_TO_COMPONENT[session.outcome.true_hypothesis_id];
  if (trueComp && partId === trueComp) {
    const summary = HYPOTHESIS_PHYSICAL_SUMMARY[session.outcome.true_hypothesis_id];
    return {
      info: {
        ...base,
        nominalSpec: `Printed: ${summary.nominalValue.split(' (')[0]} · Revealed: ${summary.actualValue.split(' (')[0]}`,
        detail: `Ground truth revealed after outcome (${session.outcome.true_hypothesis_id}). ${summary.actualValue}.`,
      },
    };
  }

  return { info: base };
}

export function getRevealedFaultHypothesis(session: SessionState): HypothesisId | null {
  if (!session.outcome) {
    return null;
  }
  return session.outcome.true_hypothesis_id;
}

export function getAmbiguousComponentIds(session: SessionState): DiagnosableComponentId[] {
  if (session.outcome) {
    return [];
  }
  const set = new Set<DiagnosableComponentId>();
  for (const group of session.ambiguity_groups) {
    for (const id of group) {
      if (id === 'H1') set.add('R1');
      if (id === 'H2') set.add('R2');
      if (id === 'H3') set.add('C1');
      if (id === 'H4') set.add('C2');
    }
  }
  return Array.from(set);
}
