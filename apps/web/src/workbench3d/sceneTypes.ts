import type { CatalogResponse, HypothesisId, NodeId, SessionState } from '../types/api';

export type WorkbenchStage = 'welcome' | 'active';

export type InspectablePartId =
  | 'R1'
  | 'R2'
  | 'C1'
  | 'C2'
  | 'OPAMP'
  | 'TP_A'
  | 'TP_OUT'
  | 'NODE_B'
  | 'VIN'
  | 'GND';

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
}

export interface Workbench3DSnapshot {
  catalog: CatalogResponse;
  session: SessionState;
  stage: WorkbenchStage;
  selectedNode: NodeId;
  selectedFrequencyHz: number;
  isMeasuring: boolean;
  reducedMotion: boolean;
}

export interface Workbench3DMetrics {
  fps: number;
  avgFrameMs: number;
  drawCalls: number;
  triangles: number;
  pixelRatio: number;
  rendererInfo: string;
  renderMode: 'on-demand';
}

export function getRevealedFaultHypothesis(session: SessionState): HypothesisId | null {
  if (!session.outcome) {
    return null;
  }
  return session.outcome.true_hypothesis_id;
}

export function getAmbiguousComponentIds(session: SessionState): Array<'R1' | 'R2' | 'C1' | 'C2'> {
  if (session.outcome) {
    return [];
  }
  const set = new Set<'R1' | 'R2' | 'C1' | 'C2'>();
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
