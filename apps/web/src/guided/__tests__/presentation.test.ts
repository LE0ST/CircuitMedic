// LicenseRef-MITNC-1.1
import { describe, expect, it } from 'vitest';
import { FIXTURE_CATALOG } from '../../api/fixtureClient';
import type { MeasurementRecord, Outcome, SessionState } from '../../types/api';
import {
  computeSupportedHypothesisFromPosterior,
  createInitialGuidedPresentationState,
  getGuidedVerdictKind,
  GUIDED_HINTS,
  GUIDED_STAGES,
  projectSessionPresentation,
  STAGE1_STEPS,
  type GuidedPresentationState,
  type GuidedStage,
} from '../presentation';

const M02_RECORD: MeasurementRecord = {
  step: 1,
  measurement_id: 'M02',
  node: 'VOUT',
  frequency_hz: 1591.549431,
  cost: 1,
  value_v: 0.3148,
};

const M05_RECORD: MeasurementRecord = {
  step: 2,
  measurement_id: 'M05',
  node: 'A',
  frequency_hz: 1591.549431,
  cost: 2,
  value_v: 0.7052,
};

function makeGuidedSession(overrides: Partial<SessionState> = {}): SessionState {
  return {
    session_id: '00000000-0000-4000-8000-000000000001',
    revision: 0,
    mode: 'guided',
    status: 'collecting',
    budget_initial: FIXTURE_CATALOG.budget_initial,
    budget_remaining: FIXTURE_CATALOG.budget_initial,
    posterior: { H0: 0, H1: 0.5, H2: 0.5, H3: 0, H4: 0 },
    entropy_bits: 1.0,
    history: [],
    available_measurements: ['M02'],
    recommendation: null,
    ambiguity_groups: [],
    tutor: {
      reason_code: 'GUIDED_START_OUTPUT_PROMPT',
      title: 'Start at Vout',
      message: 'Take M02 to observe the output.',
    },
    outcome: null,
    ...overrides,
  };
}

function makeGuidedState(
  overrides: Partial<GuidedPresentationState> = {},
): GuidedPresentationState {
  return {
    ...createInitialGuidedPresentationState(),
    ...overrides,
  };
}

describe('Guided presentation metadata', () => {
  it('defines all 8 stages with exact titles and eyebrows', () => {
    expect(GUIDED_STAGES.map((s) => s.num)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(GUIDED_STAGES.map((s) => s.title)).toEqual([
      'Understand',
      'Predict',
      'Measure',
      'Ambiguity',
      'Investigate',
      'Compare',
      'Diagnose',
      'Review',
    ]);
    expect(GUIDED_STAGES.map((s) => s.eyebrow)).toEqual([
      'Understand the circuit',
      'Predict',
      'Measure',
      'Discover the ambiguity',
      'Investigate',
      'Compare evidence',
      'Diagnose',
      'Review and learn',
    ]);
  });

  it('defines Stage 1 steps covering path, c1, c2, and follower', () => {
    expect(STAGE1_STEPS.map((s) => s.id)).toEqual(['path', 'c1', 'c2', 'follower']);
    expect(STAGE1_STEPS[0].pathText).toContain('Vin');
    expect(STAGE1_STEPS[1].pathText).toContain('Vout');
    expect(STAGE1_STEPS[2].pathText).toContain('GND');
    expect(STAGE1_STEPS[3].pathText).toContain('VB = Vout');
  });

  it('provides progressive hints for all 8 stages without leaking the hidden fault', () => {
    const stages: GuidedStage[] = [1, 2, 3, 4, 5, 6, 7, 8];
    for (const stage of stages) {
      expect(GUIDED_HINTS[stage].length).toBeGreaterThanOrEqual(2);
      for (const hint of GUIDED_HINTS[stage]) {
        expect(hint.toLowerCase()).not.toContain('hidden fault is');
        expect(hint.toLowerCase()).not.toContain('correct answer is');
      }
    }
  });
});

describe('Anti-leak projection rules (Guided mode)', () => {
  it('suppresses dominant signals in Stages 1, 2, and 3', () => {
    const readyLikeSession = makeGuidedSession({
      status: 'ready',
      posterior: { H0: 0, H1: 0.001, H2: 0.999, H3: 0, H4: 0 },
      history: [M02_RECORD, M05_RECORD],
      ambiguity_groups: [],
    });

    for (const stage of [1, 2, 3] as GuidedStage[]) {
      const projected = projectSessionPresentation({
        session: readyLikeSession,
        catalog: FIXTURE_CATALOG,
        guided: makeGuidedState({ stage }),
      });

      expect(projected.suppressDominantSignals).toBe(true);
      expect(projected.showPosterior).toBe(false);
      expect(projected.showEntropy).toBe(false);
      expect(projected.showDynamicTutor).toBe(false);
      expect(projected.showStatusAsReady).toBe(false);
      expect(projected.allowComponentStaging).toBe(false);
      expect(projected.sortHypothesesByProbability).toBe(false);
      expect(projected.showRecommendationInPanel).toBe(false);
      expect(projected.ambiguousPartsVisible).toBe(false);
      expect(projected.supportedGuidedFault).toBeNull();
      expect(projected.accessibleStatusLabel).not.toBe('Ready to Diagnose');
      expect(projected.recommendedNodeOverride).toBeNull();
    }
  });

  it('shows VOUT teaching prompt only in Stage 3 before VOUT is measured', () => {
    const beforeM02 = projectSessionPresentation({
      session: makeGuidedSession({ history: [] }),
      catalog: FIXTURE_CATALOG,
      guided: makeGuidedState({ stage: 3 }),
    });
    expect(beforeM02.recommendedNodeOverride).toBe('VOUT');
    expect(beforeM02.dmmStatusOverride).toBe('READY');
    expect(beforeM02.canAdvanceFromStage).toBe(false);

    const afterM02 = projectSessionPresentation({
      session: makeGuidedSession({
        status: 'ambiguous',
        history: [M02_RECORD],
        ambiguity_groups: [['H1', 'H2']],
      }),
      catalog: FIXTURE_CATALOG,
      guided: makeGuidedState({ stage: 3 }),
    });
    expect(afterM02.recommendedNodeOverride).toBeNull();
    expect(afterM02.dmmStatusOverride).toBe('RECORDED');
    expect(afterM02.canAdvanceFromStage).toBe(true);
  });

  it('highlights the active Stage 1 schematic step independently', () => {
    for (const step of STAGE1_STEPS) {
      const projected = projectSessionPresentation({
        session: makeGuidedSession(),
        catalog: FIXTURE_CATALOG,
        guided: makeGuidedState({ stage: 1, stage1Step: step.id }),
      });
      expect(projected.guidedHighlight).toBe(step.highlight);
    }
  });

  it('shows tied posterior and ambiguity groups in Stage 4 without spoiling Stage 5', () => {
    const ambiguousSession = makeGuidedSession({
      status: 'ambiguous',
      history: [M02_RECORD],
      ambiguity_groups: [['H1', 'H2']],
      recommendation: {
        measurement_id: 'M05',
        expected_information_bits: 0.998,
        cost: 2,
        information_per_cost: 0.499,
        reason_code: 'RESOLVE_R1_R2',
      },
    });

    const projected = projectSessionPresentation({
      session: ambiguousSession,
      catalog: FIXTURE_CATALOG,
      guided: makeGuidedState({ stage: 4 }),
    });

    expect(projected.suppressDominantSignals).toBe(false);
    expect(projected.showPosterior).toBe(true);
    expect(projected.showEntropy).toBe(false);
    expect(projected.showDynamicTutor).toBe(false);
    expect(projected.showStatusAsReady).toBe(false);
    expect(projected.ambiguousPartsVisible).toBe(true);
    expect(projected.showRecommendationInPanel).toBe(false);
    expect(projected.recommendedNodeOverride).toBeNull();
    expect(projected.sortHypothesesByProbability).toBe(false);
    expect(projected.supportedGuidedFault).toBeNull();
  });

  it('gates Stage 5 recommendation behind showAssistantSuggestion while tied', () => {
    const ambiguousSession = makeGuidedSession({
      status: 'ambiguous',
      history: [M02_RECORD],
      ambiguity_groups: [['H1', 'H2']],
      recommendation: {
        measurement_id: 'M05',
        expected_information_bits: 0.998,
        cost: 2,
        information_per_cost: 0.499,
        reason_code: 'RESOLVE_R1_R2',
      },
    });

    const hidden = projectSessionPresentation({
      session: ambiguousSession,
      catalog: FIXTURE_CATALOG,
      guided: makeGuidedState({ stage: 5, showAssistantSuggestion: false }),
    });
    expect(hidden.showPosterior).toBe(true);
    expect(hidden.showRecommendationInPanel).toBe(false);
    expect(hidden.recommendedNodeOverride).toBeNull();

    const revealed = projectSessionPresentation({
      session: ambiguousSession,
      catalog: FIXTURE_CATALOG,
      guided: makeGuidedState({ stage: 5, showAssistantSuggestion: true }),
    });
    expect(revealed.showRecommendationInPanel).toBe(true);
    expect(revealed.recommendedNodeOverride).toBe('A');
  });

  it('suppresses dominant signals in Stage 5 once Node A discriminative evidence arrives', () => {
    const resolvedSession = makeGuidedSession({
      status: 'ready',
      posterior: { H0: 0, H1: 0.001, H2: 0.999, H3: 0, H4: 0 },
      history: [M02_RECORD, M05_RECORD],
      ambiguity_groups: [],
    });

    const projected = projectSessionPresentation({
      session: resolvedSession,
      catalog: FIXTURE_CATALOG,
      guided: makeGuidedState({ stage: 5, showAssistantSuggestion: true }),
    });

    expect(projected.hasDiscriminativeEvidence).toBe(true);
    expect(projected.suppressDominantSignals).toBe(true);
    expect(projected.showPosterior).toBe(false);
    expect(projected.showEntropy).toBe(false);
    expect(projected.showDynamicTutor).toBe(false);
    expect(projected.showStatusAsReady).toBe(false);
    expect(projected.allowComponentStaging).toBe(false);
    expect(projected.sortHypothesesByProbability).toBe(false);
    expect(projected.supportedGuidedFault).toBeNull();
    expect(projected.canAdvanceFromStage).toBe(true);
    expect(projected.accessibleStatusLabel).not.toBe('Ready to Diagnose');
  });

  it('suppresses Stage 6 until compareAnswer is submitted, then reveals H1 and H2 symmetrically', () => {
    const h2Session = makeGuidedSession({
      status: 'ready',
      posterior: { H0: 0, H1: 0.002, H2: 0.998, H3: 0, H4: 0 },
      history: [M02_RECORD, M05_RECORD],
      ambiguity_groups: [],
    });
    const h1Session = makeGuidedSession({
      status: 'ready',
      posterior: { H0: 0, H1: 0.997, H2: 0.003, H3: 0, H4: 0 },
      history: [M02_RECORD, M05_RECORD],
      ambiguity_groups: [],
    });

    const beforeAnswer = projectSessionPresentation({
      session: h2Session,
      catalog: FIXTURE_CATALOG,
      guided: makeGuidedState({ stage: 6, compareAnswer: null }),
    });
    expect(beforeAnswer.suppressDominantSignals).toBe(true);
    expect(beforeAnswer.showPosterior).toBe(false);
    expect(beforeAnswer.showEntropy).toBe(false);
    expect(beforeAnswer.showDynamicTutor).toBe(false);
    expect(beforeAnswer.showStatusAsReady).toBe(false);
    expect(beforeAnswer.sortHypothesesByProbability).toBe(false);
    expect(beforeAnswer.supportedGuidedFault).toBeNull();
    expect(beforeAnswer.accessibleStatusLabel).toBe('Compare evidence');
    expect(beforeAnswer.canAdvanceFromStage).toBe(false);

    const afterH2 = projectSessionPresentation({
      session: h2Session,
      catalog: FIXTURE_CATALOG,
      guided: makeGuidedState({ stage: 6, compareAnswer: 'H2' }),
    });
    expect(afterH2.suppressDominantSignals).toBe(false);
    expect(afterH2.showPosterior).toBe(true);
    expect(afterH2.showEntropy).toBe(true);
    expect(afterH2.showDynamicTutor).toBe(true);
    expect(afterH2.showStatusAsReady).toBe(true);
    expect(afterH2.allowComponentStaging).toBe(false);
    expect(afterH2.supportedGuidedFault).toBe('H2');
    expect(afterH2.canAdvanceFromStage).toBe(true);

    const afterH1 = projectSessionPresentation({
      session: h1Session,
      catalog: FIXTURE_CATALOG,
      guided: makeGuidedState({ stage: 6, compareAnswer: 'H1' }),
    });
    expect(afterH1.supportedGuidedFault).toBe('H1');
  });

  it('enables component staging in Stage 7 and disables it in Stage 8 / terminal outcome', () => {
    const h1Ready = makeGuidedSession({
      status: 'ready',
      posterior: { H0: 0, H1: 0.996, H2: 0.004, H3: 0, H4: 0 },
      history: [M02_RECORD, M05_RECORD],
      ambiguity_groups: [],
    });

    const stage7 = projectSessionPresentation({
      session: h1Ready,
      catalog: FIXTURE_CATALOG,
      guided: makeGuidedState({ stage: 7, compareAnswer: 'H1' }),
    });
    expect(stage7.allowComponentStaging).toBe(true);
    expect(stage7.showStatusAsReady).toBe(true);
    expect(stage7.supportedGuidedFault).toBe('H1');

    const outcome: Outcome = {
      true_hypothesis_id: 'H1',
      selected_hypothesis_id: 'H1',
      is_correct: true,
      evidence_sufficient: true,
      explanation: 'Confirmed H1 after Node A.',
    };
    const finished = projectSessionPresentation({
      session: makeGuidedSession({
        ...h1Ready,
        status: 'diagnosed',
        outcome,
      }),
      catalog: FIXTURE_CATALOG,
      guided: makeGuidedState({ stage: 8, compareAnswer: 'H1' }),
    });
    expect(finished.allowComponentStaging).toBe(false);
    expect(finished.showStatusAsReady).toBe(false);
    expect(finished.showPosterior).toBe(true);
    expect(finished.showEntropy).toBe(true);
    expect(finished.showDynamicTutor).toBe(true);
    expect(finished.supportedGuidedFault).toBe('H1');
  });
});

describe('Helper functions and Practice mode', () => {
  it('computes supported hypothesis from posterior entries with 0.05 margin', () => {
    expect(
      computeSupportedHypothesisFromPosterior(
        makeGuidedSession({ posterior: { H0: 0, H1: 0.52, H2: 0.48, H3: 0, H4: 0 } }),
      ),
    ).toBe('both');
    expect(
      computeSupportedHypothesisFromPosterior(
        makeGuidedSession({ posterior: { H0: 0, H1: 0.6, H2: 0.4, H3: 0, H4: 0 } }),
      ),
    ).toBe('H1');
    expect(
      computeSupportedHypothesisFromPosterior(
        makeGuidedSession({ posterior: { H0: 0, H1: 0.35, H2: 0.65, H3: 0, H4: 0 } }),
      ),
    ).toBe('H2');
  });

  it('classifies guided verdict kinds accurately', () => {
    expect(
      getGuidedVerdictKind({
        true_hypothesis_id: 'H2',
        selected_hypothesis_id: null,
        is_correct: null,
        evidence_sufficient: false,
        explanation: 'Abstained',
      }),
    ).toBe('abstained');

    expect(
      getGuidedVerdictKind({
        true_hypothesis_id: 'H2',
        selected_hypothesis_id: 'H2',
        is_correct: true,
        evidence_sufficient: false,
        explanation: 'Submitted early',
      }),
    ).toBe('early');

    expect(
      getGuidedVerdictKind({
        true_hypothesis_id: 'H1',
        selected_hypothesis_id: 'H1',
        is_correct: true,
        evidence_sufficient: true,
        explanation: 'Correct H1',
      }),
    ).toBe('correct');

    expect(
      getGuidedVerdictKind({
        true_hypothesis_id: 'H1',
        selected_hypothesis_id: 'H2',
        is_correct: false,
        evidence_sufficient: true,
        explanation: 'Incorrect',
      }),
    ).toBe('incorrect');
  });

  it('exposes full visibility immediately in practice mode', () => {
    const practiceSession = makeGuidedSession({
      mode: 'practice',
      status: 'ready',
      posterior: { H0: 0.002, H1: 0.003, H2: 0.991, H3: 0.003, H4: 0.001 },
      history: [M02_RECORD, M05_RECORD],
      ambiguity_groups: [],
    });

    const projected = projectSessionPresentation({
      session: practiceSession,
      catalog: FIXTURE_CATALOG,
      guided: makeGuidedState({ stage: 1 }),
    });

    expect(projected.suppressDominantSignals).toBe(false);
    expect(projected.showPosterior).toBe(true);
    expect(projected.showEntropy).toBe(true);
    expect(projected.showDynamicTutor).toBe(true);
    expect(projected.showStatusAsReady).toBe(true);
    expect(projected.allowComponentStaging).toBe(true);
    expect(projected.sortHypothesesByProbability).toBe(true);
    expect(projected.recommendedNodeOverride).toBeUndefined();
    expect(projected.dmmStatusOverride).toBeNull();
    expect(projected.guidedHighlight).toBeNull();
  });
});
