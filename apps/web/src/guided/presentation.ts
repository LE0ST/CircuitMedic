// Guided 8-stage presentation state machine and centralized anti-leak projection.
// IMPORTANT: Zero physics, Bayes, entropy, or EIG computation lives here.
// LicenseRef-MITNC-1.0

import type {
  CatalogResponse,
  NodeId,
  Outcome,
  SessionState,
} from '../types/api';
import { formatStatusLabel } from '../utils/format';

export type GuidedStage = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type GuidedHighlight = 'path' | 'c1' | 'c2' | 'follower' | null;

export type Stage1StepId = 'path' | 'c1' | 'c2' | 'follower';

export type PredictionChoice = 'different' | 'same' | 'unsure';

export type CompareAnswerChoice = 'H1' | 'H2' | 'both';

export interface GuidedStageMeta {
  num: GuidedStage;
  title: string;
  eyebrow: string;
}

export const GUIDED_STAGES: ReadonlyArray<GuidedStageMeta> = [
  { num: 1, title: 'Understand', eyebrow: 'Understand the circuit' },
  { num: 2, title: 'Predict', eyebrow: 'Predict' },
  { num: 3, title: 'Measure', eyebrow: 'Measure' },
  { num: 4, title: 'Ambiguity', eyebrow: 'Discover the ambiguity' },
  { num: 5, title: 'Investigate', eyebrow: 'Investigate' },
  { num: 6, title: 'Compare', eyebrow: 'Compare evidence' },
  { num: 7, title: 'Diagnose', eyebrow: 'Diagnose' },
  { num: 8, title: 'Review', eyebrow: 'Review and learn' },
];

export interface Stage1StepDefinition {
  id: Stage1StepId;
  label: string;
  pathText: string;
  description: string;
  highlight: Exclude<GuidedHighlight, null>;
}

export const STAGE1_STEPS: ReadonlyArray<Stage1StepDefinition> = [
  {
    id: 'path',
    label: 'Signal path',
    pathText: 'Vin → R1 → A → R2 → B → Vout',
    description:
      'The input signal travels through series resistors R1 and R2 toward the buffer input at node B and out to Vout.',
    highlight: 'path',
  },
  {
    id: 'c1',
    label: 'C1 feedback',
    pathText: 'A → Vout',
    description:
      'Capacitor C1 bridges internal node A and the driven output Vout, creating frequency-dependent feedback.',
    highlight: 'c1',
  },
  {
    id: 'c2',
    label: 'C2 shunt',
    pathText: 'B → GND',
    description:
      'Capacitor C2 shunts node B to ground, attenuating high-frequency components before the follower stage.',
    highlight: 'c2',
  },
  {
    id: 'follower',
    label: 'Unity follower',
    pathText: 'VB = Vout',
    description:
      'The ideal unity-gain op-amp draws zero input current and copies the voltage at node B directly to Vout.',
    highlight: 'follower',
  },
];

// Progressive voluntary hints per stage. Hints NEVER reveal the hidden fault directly.
export const GUIDED_HINTS: Record<GuidedStage, readonly string[]> = {
  1: [
    'Trace the main series path from Vin to node B before looking at the capacitors.',
    'Because the op-amp is an ideal unity-gain follower, node B and Vout always share the same voltage.',
    'Internal node A sits directly between R1 and R2, with C1 feeding back from Vout.',
  ],
  2: [
    'Ask whether changing R1 versus changing R2 alters the overall output transfer function symmetrically.',
    'This is an ungraded prediction before collecting evidence — pick whichever hypothesis seems most plausible.',
  ],
  3: [
    'Start with a single low-cost measurement at the output node (Vout) to test your prediction.',
    'Recording M02 gives you the first real observation before comparing candidate faults.',
  ],
  4: [
    'Compare the nominal Vout predictions for H1 and H2 side by side — notice whether they differ.',
    'Look at which internal node lies between R1 and R2 on the schematic.',
  ],
  5: [
    'Additional measurements at Vout remain subject to the same nominal R1/R2 symmetry.',
    'Probing internal node A exposes the voltage divider ratio before R2.',
    'You can reveal the assistant suggestion in this stage if you want to inspect the recommended probe.',
  ],
  6: [
    'Compare the filled observation dot (●) against each hollow diamond (◇) nominal prediction.',
    'Notice how far each nominal prediction sits from the reading relative to the ±1σ / ±2σ observation noise bands.',
  ],
  7: [
    'Check the server posterior against the catalog diagnosis threshold before staging a component.',
    'If the evidence does not clearly support a single fault, abstaining is a valid engineering decision.',
  ],
  8: [
    'Compare your Stage 2 prediction with what actually separated H1 from H2.',
    'Notice how combining an output reading with an internal node measurement changed identifiability.',
  ],
};

export interface GuidedPresentationState {
  stage: GuidedStage;
  completedStages: GuidedStage[];
  stage1Step: Stage1StepId;
  stage1Check: 'A' | 'B' | 'OUT' | null;
  prediction: PredictionChoice | null;
  compareAnswer: CompareAnswerChoice | null;
  showAssistantSuggestion: boolean;
  hintsUsed: number;
  visibleHintCount: number;
  confirmingEarly: boolean;
  confirmingSubmit: boolean;
}

export function createInitialGuidedPresentationState(): GuidedPresentationState {
  return {
    stage: 1,
    completedStages: [],
    stage1Step: 'path',
    stage1Check: null,
    prediction: null,
    compareAnswer: null,
    showAssistantSuggestion: false,
    hintsUsed: 0,
    visibleHintCount: 0,
    confirmingEarly: false,
    confirmingSubmit: false,
  };
}

export function getGuidedVerdictKind(
  outcome: Outcome,
): 'correct' | 'incorrect' | 'early' | 'abstained' {
  if (outcome.selected_hypothesis_id === null) {
    return 'abstained';
  }
  if (!outcome.evidence_sufficient) {
    return 'early';
  }
  if (outcome.is_correct === true) {
    return 'correct';
  }
  return 'incorrect';
}

// Compares server-supplied posterior entries only; performs zero inference math.
export function computeSupportedHypothesisFromPosterior(
  session: SessionState,
): 'H1' | 'H2' | 'both' {
  const h1 = session.posterior.H1;
  const h2 = session.posterior.H2;
  const diff = h1 - h2;
  if (diff >= 0.05) {
    return 'H1';
  }
  if (diff <= -0.05) {
    return 'H2';
  }
  return 'both';
}

export interface ProjectedPresentation {
  suppressDominantSignals: boolean;
  showPosterior: boolean;
  showEntropy: boolean;
  showDynamicTutor: boolean;
  showStatusAsReady: boolean;
  allowComponentStaging: boolean;
  sortHypothesesByProbability: boolean;
  recommendedNodeOverride: NodeId | null | undefined;
  showRecommendationInPanel: boolean;
  dmmStatusOverride: string | null;
  guidedHighlight: GuidedHighlight;
  ambiguousPartsVisible: boolean;
  canAdvanceFromStage: boolean;
  hasOutputMeasurement: boolean;
  hasNodeAMeasurement: boolean;
  hasDiscriminativeEvidence: boolean;
  supportedGuidedFault: 'H1' | 'H2' | 'both' | null;
  accessibleStatusLabel: string;
}

function getServerRecommendedNode(
  session: SessionState,
  catalog: CatalogResponse,
): NodeId | null {
  if (!session.recommendation) {
    return null;
  }
  const def = catalog.measurements.find(
    (m) => m.id === session.recommendation?.measurement_id,
  );
  return def ? def.node : null;
}

function computeCanAdvanceFromStage(params: {
  guided: GuidedPresentationState;
  hasOutputMeasurement: boolean;
  hasDiscriminativeEvidence: boolean;
}): boolean {
  const { guided, hasOutputMeasurement, hasDiscriminativeEvidence } = params;
  switch (guided.stage) {
    case 1:
      return guided.stage1Check !== null;
    case 2:
      return guided.prediction !== null;
    case 3:
      return hasOutputMeasurement;
    case 4:
      return true;
    case 5:
      return hasDiscriminativeEvidence;
    case 6:
      return guided.compareAnswer !== null;
    case 7:
    case 8:
      return false;
  }
}

export function projectSessionPresentation(params: {
  session: SessionState;
  catalog: CatalogResponse;
  guided: GuidedPresentationState;
}): ProjectedPresentation {
  const { session, catalog, guided } = params;

  const hasOutputMeasurement = session.history.some((h) => h.node === 'VOUT');
  const hasNodeAMeasurement = session.history.some((h) => h.node === 'A');
  const hasDiscriminativeEvidence =
    hasNodeAMeasurement ||
    (session.status === 'ready' && session.ambiguity_groups.length === 0);

  // Practice mode: full visibility immediately.
  if (session.mode === 'practice') {
    return {
      suppressDominantSignals: false,
      showPosterior: true,
      showEntropy: true,
      showDynamicTutor: true,
      showStatusAsReady: session.status === 'ready',
      allowComponentStaging: session.outcome === null,
      sortHypothesesByProbability: true,
      recommendedNodeOverride: undefined,
      showRecommendationInPanel: true,
      dmmStatusOverride: null,
      guidedHighlight: null,
      ambiguousPartsVisible: session.ambiguity_groups.length > 0,
      canAdvanceFromStage: false,
      hasOutputMeasurement,
      hasNodeAMeasurement,
      hasDiscriminativeEvidence,
      supportedGuidedFault: null,
      accessibleStatusLabel: formatStatusLabel(session.status),
    };
  }

  // Guided mode: Stage 8 (Review) or finished session reveals everything.
  if (session.outcome !== null || guided.stage === 8) {
    return {
      suppressDominantSignals: false,
      showPosterior: true,
      showEntropy: true,
      showDynamicTutor: true,
      showStatusAsReady: false,
      allowComponentStaging: false,
      sortHypothesesByProbability:
        session.outcome !== null || guided.compareAnswer !== null,
      recommendedNodeOverride: undefined,
      showRecommendationInPanel: session.outcome === null,
      dmmStatusOverride: null,
      guidedHighlight: null,
      ambiguousPartsVisible: session.ambiguity_groups.length > 0,
      canAdvanceFromStage: false,
      hasOutputMeasurement,
      hasNodeAMeasurement,
      hasDiscriminativeEvidence,
      supportedGuidedFault: computeSupportedHypothesisFromPosterior(session),
      accessibleStatusLabel:
        session.outcome !== null
          ? formatStatusLabel(session.status)
          : 'Review and learn',
    };
  }

  const canAdvanceFromStage = computeCanAdvanceFromStage({
    guided,
    hasOutputMeasurement,
    hasDiscriminativeEvidence,
  });

  const guidedHighlight: GuidedHighlight =
    guided.stage === 1 ? guided.stage1Step : null;

  const suppressDominantSignals =
    guided.stage <= 3 ||
    (guided.stage === 5 && hasDiscriminativeEvidence) ||
    (guided.stage === 6 && guided.compareAnswer === null);

  if (suppressDominantSignals) {
    const recommendedNodeOverride: NodeId | null =
      guided.stage === 3 && !hasOutputMeasurement ? 'VOUT' : null;

    const accessibleStatusLabel =
      guided.stage === 6
        ? 'Compare evidence'
        : session.history.length > 0
          ? 'Measurement recorded'
          : 'Collecting evidence';

    return {
      suppressDominantSignals: true,
      showPosterior: false,
      showEntropy: false,
      showDynamicTutor: false,
      showStatusAsReady: false,
      allowComponentStaging: false,
      sortHypothesesByProbability: false,
      recommendedNodeOverride,
      showRecommendationInPanel: false,
      dmmStatusOverride: session.history.length > 0 ? 'RECORDED' : 'READY',
      guidedHighlight,
      ambiguousPartsVisible: false,
      canAdvanceFromStage,
      hasOutputMeasurement,
      hasNodeAMeasurement,
      hasDiscriminativeEvidence,
      supportedGuidedFault: null,
      accessibleStatusLabel,
    };
  }

  // Stage 4 (Ambiguity)
  if (guided.stage === 4) {
    return {
      suppressDominantSignals: false,
      showPosterior: !hasDiscriminativeEvidence || guided.compareAnswer !== null,
      showEntropy: false,
      showDynamicTutor: false,
      showStatusAsReady: false,
      allowComponentStaging: false,
      sortHypothesesByProbability: false,
      recommendedNodeOverride: null,
      showRecommendationInPanel: false,
      dmmStatusOverride: session.history.length > 0 ? 'RECORDED' : 'READY',
      guidedHighlight: null,
      ambiguousPartsVisible:
        !hasDiscriminativeEvidence && session.ambiguity_groups.length > 0,
      canAdvanceFromStage,
      hasOutputMeasurement,
      hasNodeAMeasurement,
      hasDiscriminativeEvidence,
      supportedGuidedFault: null,
      accessibleStatusLabel:
        session.ambiguity_groups.length > 0
          ? 'Nominal ambiguity'
          : 'Evidence recorded',
    };
  }

  // Stage 5 (Investigate) while discriminative evidence has not yet been collected
  if (guided.stage === 5) {
    const serverRecNode = getServerRecommendedNode(session, catalog);
    const recommendNodeA =
      guided.showAssistantSuggestion && serverRecNode === 'A';

    return {
      suppressDominantSignals: false,
      showPosterior: true,
      showEntropy: false,
      showDynamicTutor: false,
      showStatusAsReady: false,
      allowComponentStaging: false,
      sortHypothesesByProbability: false,
      recommendedNodeOverride: recommendNodeA ? 'A' : null,
      showRecommendationInPanel: guided.showAssistantSuggestion,
      dmmStatusOverride: session.history.length > 0 ? 'RECORDED' : 'READY',
      guidedHighlight: null,
      ambiguousPartsVisible: session.ambiguity_groups.length > 0,
      canAdvanceFromStage,
      hasOutputMeasurement,
      hasNodeAMeasurement,
      hasDiscriminativeEvidence,
      supportedGuidedFault: null,
      accessibleStatusLabel:
        session.ambiguity_groups.length > 0
          ? 'Investigating ambiguity'
          : 'Collecting evidence',
    };
  }

  // Stage 6 (Compare) after compareAnswer !== null, or Stage 7 (Diagnose)
  return {
    suppressDominantSignals: false,
    showPosterior: true,
    showEntropy: true,
    showDynamicTutor: true,
    showStatusAsReady: session.status === 'ready',
    allowComponentStaging: guided.stage === 7,
    sortHypothesesByProbability: guided.compareAnswer !== null,
    recommendedNodeOverride: undefined,
    showRecommendationInPanel: true,
    dmmStatusOverride: null,
    guidedHighlight: null,
    ambiguousPartsVisible: session.ambiguity_groups.length > 0,
    canAdvanceFromStage,
    hasOutputMeasurement,
    hasNodeAMeasurement,
    hasDiscriminativeEvidence,
    supportedGuidedFault: computeSupportedHypothesisFromPosterior(session),
    accessibleStatusLabel:
      session.status === 'ready'
        ? 'Ready to Diagnose'
        : formatStatusLabel(session.status),
  };
}
