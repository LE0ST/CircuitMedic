// Static, pre-scripted DEVELOPMENT CONTRACT FIXTURES matching contracts/openapi.json v1.0.0.
// IMPORTANT: This file performs NO physics, Bayesian inference, entropy, or EIG computation.
// All values are hard-coded lookup fixtures for UI/UX development until API integration (M3).

import { ApiError, type LabApiClient } from './client';
import type {
  BenchmarkResponse,
  CatalogResponse,
  CreateSessionRequest,
  DecisionRequest,
  HealthResponse,
  HypothesisId,
  MeasurementId,
  MeasurementRecord,
  MeasurementRequest,
  PosteriorMap,
  Recommendation,
  SessionMode,
  SessionState,
  SessionStatus,
} from '../types/api';

export type PracticeFixtureScenario = 'standard' | 'stress_negative_and_abstain';

export const FIXTURE_CATALOG: CatalogResponse = {
  circuit_name: 'Unity-Gain Sallen-Key Low-Pass Filter',
  components: [
    { id: 'R1', from_node: 'VIN', to_node: 'A', nominal_value: 10000, unit: 'ohm' },
    { id: 'R2', from_node: 'A', to_node: 'B', nominal_value: 10000, unit: 'ohm' },
    { id: 'C1', from_node: 'A', to_node: 'VOUT', nominal_value: 1e-8, unit: 'F' },
    { id: 'C2', from_node: 'B', to_node: 'GND', nominal_value: 1e-8, unit: 'F' },
  ],
  hypotheses: [
    { id: 'H0', label: 'Healthy circuit' },
    { id: 'H1', label: 'R1 doubled (20 k\u03A9)' },
    { id: 'H2', label: 'R2 doubled (20 k\u03A9)' },
    { id: 'H3', label: 'C1 doubled (20 nF)' },
    { id: 'H4', label: 'C2 doubled (20 nF)' },
  ],
  measurements: [
    { id: 'M01', node: 'VOUT', frequency_hz: 500, cost: 1 },
    { id: 'M02', node: 'VOUT', frequency_hz: 1591.549431, cost: 1 },
    { id: 'M03', node: 'VOUT', frequency_hz: 5000, cost: 1 },
    { id: 'M04', node: 'A', frequency_hz: 500, cost: 2 },
    { id: 'M05', node: 'A', frequency_hz: 1591.549431, cost: 2 },
    { id: 'M06', node: 'A', frequency_hz: 5000, cost: 2 },
  ],
  input_voltage_rms_v: 1.0,
  natural_frequency_hz: 1591.549431,
  cutoff_frequency_hz: 1024.312067,
  quality_factor: 0.5,
  budget_initial: 6,
  noise_sigma_v: 0.01,
  diagnosis_threshold: 0.95,
};

const ALL_MEASUREMENTS: MeasurementId[] = ['M01', 'M02', 'M03', 'M04', 'M05', 'M06'];

const GUIDED_SAMPLE_VALUES_V: Record<MeasurementId, number> = {
  M01: 0.7284,
  M02: 0.3148,
  M03: 0.0681,
  M04: 0.8923,
  M05: 0.7052,
  M06: 0.4459,
};

const PRACTICE_STANDARD_VALUES_V: Record<MeasurementId, number> = {
  M01: 0.7291,
  M02: 0.3171,
  M03: 0.0695,
  M04: 0.8962,
  M05: 0.7089,
  M06: 0.4491,
};

const PRACTICE_STRESS_VALUES_V: Record<MeasurementId, number> = {
  M01: 0.7312,
  M02: 0.3198,
  M03: -0.0124, // Pre-scripted negative noisy estimate for CM-03 UI verification
  M04: 0.8904,
  M05: 0.7031,
  M06: 0.4418,
};

interface InternalFixtureRecord {
  state: SessionState;
  trueHypothesis: HypothesisId;
  scenario: PracticeFixtureScenario;
}

const MEASUREMENT_BY_ID = new Map(FIXTURE_CATALOG.measurements.map((m) => [m.id, m]));
const HYPOTHESIS_LABEL = new Map(FIXTURE_CATALOG.hypotheses.map((h) => [h.id, h.label]));

function cloneSession(state: SessionState): SessionState {
  return {
    ...state,
    posterior: { ...state.posterior },
    history: state.history.map((item) => ({ ...item })),
    available_measurements: [...state.available_measurements],
    recommendation: state.recommendation ? { ...state.recommendation } : null,
    ambiguity_groups: state.ambiguity_groups.map((group) => [...group]),
    tutor: { ...state.tutor },
    outcome: state.outcome ? { ...state.outcome } : null,
  };
}

function makeUuid(counter: number): string {
  const hex = counter.toString(16).padStart(12, '0');
  return `00000000-0000-4000-8000-${hex}`;
}

function isTerminal(status: SessionStatus): boolean {
  return status === 'diagnosed' || status === 'abstained';
}

function filterAffordableUnused(
  usedIds: Set<MeasurementId>,
  budgetRemaining: number,
  allowedIds: MeasurementId[] = ALL_MEASUREMENTS,
): MeasurementId[] {
  return allowedIds.filter((id) => {
    if (usedIds.has(id)) {
      return false;
    }
    const def = MEASUREMENT_BY_ID.get(id);
    return def !== undefined && def.cost <= budgetRemaining;
  });
}

function buildGuidedInitialState(sessionId: string): SessionState {
  return {
    session_id: sessionId,
    revision: 0,
    mode: 'guided',
    status: 'collecting',
    budget_initial: FIXTURE_CATALOG.budget_initial,
    budget_remaining: FIXTURE_CATALOG.budget_initial,
    posterior: { H0: 0, H1: 0.5, H2: 0.5, H3: 0, H4: 0 },
    entropy_bits: 1.0,
    history: [],
    available_measurements: ['M02'],
    recommendation: null, // Teaching prompt only; M02 is not presented as optimal.
    ambiguity_groups: [],
    tutor: {
      reason_code: 'GUIDED_START_OUTPUT_PROMPT',
      title: 'Step 1: Probe Vout at the natural frequency',
      message:
        'In this Guided Challenge, only H1 (R1 doubled) and H2 (R2 doubled) have positive prior probability (50% each). Start by taking M02 at node Vout (1,591.55 Hz, 1 credit) as a teaching prompt to observe what the output voltage reveals.',
    },
    outcome: null,
  };
}

function buildPracticeInitialState(sessionId: string): SessionState {
  return {
    session_id: sessionId,
    revision: 0,
    mode: 'practice',
    status: 'collecting',
    budget_initial: FIXTURE_CATALOG.budget_initial,
    budget_remaining: FIXTURE_CATALOG.budget_initial,
    posterior: { H0: 0.2, H1: 0.2, H2: 0.2, H3: 0.2, H4: 0.2 },
    entropy_bits: 2.321928,
    history: [],
    available_measurements: [...ALL_MEASUREMENTS],
    recommendation: {
      measurement_id: 'M02',
      expected_information_bits: 1.612,
      cost: 1,
      information_per_cost: 1.612,
      reason_code: 'MAX_INFORMATION_PER_COST',
    },
    ambiguity_groups: [],
    tutor: {
      reason_code: 'PRACTICE_START',
      title: 'Free Practice: Five-hypothesis fault diagnosis',
      message:
        'All five hypotheses (H0–H4) start with a uniform prior of 20%. Select any affordable measurement on Vout (1 credit) or internal node A (2 credits).',
    },
    outcome: null,
  };
}

function applyGuidedTransition(
  measurementId: MeasurementId,
  newHistory: MeasurementRecord[],
  budgetRemaining: number,
  usedIds: Set<MeasurementId>,
): Omit<SessionState, 'session_id' | 'revision' | 'mode' | 'budget_initial' | 'outcome'> {
  const hasM05 = usedIds.has('M05');

  if (hasM05) {
    const posterior: PosteriorMap = { H0: 0, H1: 0.001, H2: 0.999, H3: 0, H4: 0 };
    const available = filterAffordableUnused(usedIds, budgetRemaining, ['M01', 'M03', 'M04', 'M06']);
    return {
      status: 'ready',
      budget_remaining: budgetRemaining,
      posterior,
      entropy_bits: 0.0114,
      history: newHistory,
      available_measurements: available,
      recommendation: null,
      ambiguity_groups: [],
      tutor: {
        reason_code: 'READY_TO_DIAGNOSE',
        title: 'Sufficient evidence collected',
        message:
          'Probing internal node A (M05) broke the R1/R2 swap symmetry. The posterior on H2 exceeds the catalog diagnosis threshold. You may submit your diagnosis now or optionally take another affordable measurement.',
      },
    };
  }

  // After M02, or optional M01/M03 before M05: nominal R1/R2 ambiguity persists.
  const remainingGuided = filterAffordableUnused(usedIds, budgetRemaining, ['M01', 'M03', 'M05']);
  const recommendation: Recommendation | null = remainingGuided.includes('M05')
    ? {
        measurement_id: 'M05',
        expected_information_bits: 0.998,
        cost: 2,
        information_per_cost: 0.499,
        reason_code: 'RESOLVE_R1_R2',
      }
    : null;

  const isOptionalVout = measurementId === 'M01' || measurementId === 'M03';
  const status: SessionStatus = remainingGuided.length === 0 ? 'insufficient_evidence' : 'ambiguous';

  return {
    status,
    budget_remaining: budgetRemaining,
    posterior: { H0: 0, H1: 0.5, H2: 0.5, H3: 0, H4: 0 },
    entropy_bits: 1.0,
    history: newHistory,
    available_measurements: remainingGuided,
    recommendation,
    ambiguity_groups: [['H1', 'H2']],
    tutor: isOptionalVout
      ? {
          reason_code: 'GUIDED_OUTPUT_STILL_AMBIGUOUS',
          title: 'Ambiguity persists at Vout',
          message:
            'Under the nominal circuit model, swapping R1 and R2 produces the same voltage transfer function at Vout at every frequency. Additional output measurements cannot separate H1 and H2. Probe internal node A with M05 (2 credits) to break the symmetry.',
        }
      : {
          reason_code: 'GUIDED_R1_R2_SYMMETRY',
          title: 'Nominal R1/R2 output swap symmetry',
          message:
            'Output voltage alone cannot distinguish H1 (R1 doubled) from H2 (R2 doubled) because Vout/Vin is symmetric in R1 and R2. You may optionally confirm this with M01 or M03, or probe node A with M05 (2 credits) to resolve the ambiguity.',
        },
  };
}

function applyPracticeStandardTransition(
  newHistory: MeasurementRecord[],
  budgetRemaining: number,
  usedIds: Set<MeasurementId>,
): Omit<SessionState, 'session_id' | 'revision' | 'mode' | 'budget_initial' | 'outcome'> {
  const hasVout = usedIds.has('M01') || usedIds.has('M02') || usedIds.has('M03');
  const hasNodeA = usedIds.has('M04') || usedIds.has('M05') || usedIds.has('M06');
  const available = filterAffordableUnused(usedIds, budgetRemaining);

  // Discriminative pair collected (Vout + node A)
  if (hasVout && hasNodeA) {
    return {
      status: 'ready',
      budget_remaining: budgetRemaining,
      posterior: { H0: 0.002, H1: 0.003, H2: 0.991, H3: 0.003, H4: 0.001 },
      entropy_bits: 0.0881,
      history: newHistory,
      available_measurements: available,
      recommendation: null,
      ambiguity_groups: [],
      tutor: {
        reason_code: 'PRACTICE_READY',
        title: 'Diagnosis threshold reached',
        message:
          'Combined output and internal node A evidence isolates H2 above the catalog threshold. Review the history table and submit your diagnosis when ready.',
      },
    };
  }

  // Only node A measured so far -> demonstrate nominal H0/H2 cancellation (CM-02)
  if (hasNodeA && !hasVout) {
    const recId: MeasurementId | null = available.includes('M02')
      ? 'M02'
      : available.includes('M01')
        ? 'M01'
        : available.includes('M03')
          ? 'M03'
          : null;
    const recommendation: Recommendation | null = recId
      ? {
          measurement_id: recId,
          expected_information_bits: 0.992,
          cost: MEASUREMENT_BY_ID.get(recId)!.cost,
          information_per_cost: 0.992 / MEASUREMENT_BY_ID.get(recId)!.cost,
          reason_code: 'RESOLVE_H0_H2',
        }
      : null;
    const status: SessionStatus = available.length === 0 ? 'insufficient_evidence' : 'ambiguous';

    return {
      status,
      budget_remaining: budgetRemaining,
      posterior: { H0: 0.49, H1: 0.01, H2: 0.49, H3: 0.005, H4: 0.005 },
      entropy_bits: 1.132,
      history: newHistory,
      available_measurements: available,
      recommendation,
      ambiguity_groups: [['H0', 'H2']],
      tutor: {
        reason_code: 'NOMINAL_H0_H2_EQUIVALENCE',
        title: 'Nominal H0/H2 equivalence at node A',
        message:
          'Under the nominal circuit model, these two faults produce the same voltage at node A. Measure Vout (M02 recommended, 1 credit) to distinguish healthy operation (H0) from R2 doubled (H2).',
      },
    };
  }

  // Only Vout measured so far -> demonstrate nominal R1/R2 swap symmetry
  if (hasVout && !hasNodeA) {
    const recId: MeasurementId | null = available.includes('M05')
      ? 'M05'
      : available.includes('M04')
        ? 'M04'
        : available.includes('M06')
          ? 'M06'
          : null;
    const recommendation: Recommendation | null = recId
      ? {
          measurement_id: recId,
          expected_information_bits: 0.985,
          cost: MEASUREMENT_BY_ID.get(recId)!.cost,
          information_per_cost: 0.4925,
          reason_code: 'RESOLVE_R1_R2',
        }
      : null;
    const status: SessionStatus = available.length === 0 ? 'insufficient_evidence' : 'ambiguous';

    return {
      status,
      budget_remaining: budgetRemaining,
      posterior: { H0: 0.005, H1: 0.49, H2: 0.49, H3: 0.01, H4: 0.005 },
      entropy_bits: 1.145,
      history: newHistory,
      available_measurements: available,
      recommendation,
      ambiguity_groups: [['H1', 'H2']],
      tutor: {
        reason_code: 'NOMINAL_R1_R2_EQUIVALENCE',
        title: 'Nominal R1/R2 equivalence at Vout',
        message:
          'Output measurements narrow the fault to H1 or H2, which are nominally indistinguishable at Vout. Probe internal node A (M05 recommended, 2 credits) to separate them.',
      },
    };
  }

  return {
    status: available.length === 0 ? 'insufficient_evidence' : 'collecting',
    budget_remaining: budgetRemaining,
    posterior: { H0: 0.2, H1: 0.2, H2: 0.2, H3: 0.2, H4: 0.2 },
    entropy_bits: 2.321928,
    history: newHistory,
    available_measurements: available,
    recommendation: null,
    ambiguity_groups: [],
    tutor: {
      reason_code: 'PRACTICE_CONTINUE',
      title: 'Continue collecting evidence',
      message: 'Select another affordable measurement to refine the posterior.',
    },
  };
}

function applyPracticeStressTransition(
  newHistory: MeasurementRecord[],
  budgetRemaining: number,
  usedIds: Set<MeasurementId>,
): Omit<SessionState, 'session_id' | 'revision' | 'mode' | 'budget_initial' | 'outcome'> {
  const available = filterAffordableUnused(usedIds, budgetRemaining);
  const lastRecord = newHistory[newHistory.length - 1];
  const sawNegative = newHistory.some((record) => record.value_v < 0);

  // This stress fixture intentionally withholds sufficient evidence so both
  // CM-03 negative estimate warnings and abstention with preserved ambiguity_groups
  // can be exercised in tests and browser checks.
  const remainingHasNodeA =
    available.includes('M04') || available.includes('M05') || available.includes('M06');

  if (available.length === 0 || budgetRemaining <= 1 || !remainingHasNodeA) {
    return {
      status: 'insufficient_evidence',
      budget_remaining: budgetRemaining,
      posterior: { H0: 0.02, H1: 0.47, H2: 0.47, H3: 0.02, H4: 0.02 },
      entropy_bits: 1.298,
      history: newHistory,
      available_measurements: available,
      recommendation: null,
      ambiguity_groups: [['H1', 'H2']],
      tutor: {
        reason_code: 'INSUFFICIENT_EVIDENCE_STRESS',
        title: 'Insufficient evidence to diagnose safely',
        message: sawNegative
          ? 'At least one reading fell below zero due to additive Gaussian noise in this stress fixture, and remaining evidence does not resolve the nominal H1/H2 equivalence. Abstaining is recommended.'
          : 'No remaining affordable measurement can resolve the nominal H1/H2 ambiguity above the catalog threshold. Abstaining is recommended, though early manual diagnosis remains allowed with warning.',
      },
    };
  }

  return {
    status: lastRecord.value_v < 0 ? 'insufficient_evidence' : 'ambiguous',
    budget_remaining: budgetRemaining,
    posterior: { H0: 0.04, H1: 0.44, H2: 0.44, H3: 0.04, H4: 0.04 },
    entropy_bits: 1.486,
    history: newHistory,
    available_measurements: available,
    recommendation: available.includes('M05')
      ? {
          measurement_id: 'M05',
          expected_information_bits: 0.214,
          cost: 2,
          information_per_cost: 0.107,
          reason_code: 'RESOLVE_R1_R2',
        }
      : null,
    ambiguity_groups: [['H1', 'H2']],
    tutor: {
      reason_code: lastRecord.value_v < 0 ? 'NEGATIVE_ESTIMATE_OBSERVED' : 'STRESS_AMBIGUOUS',
      title:
        lastRecord.value_v < 0
          ? 'Negative noisy voltage estimate recorded'
          : 'High-noise stress scenario: ambiguity remains',
      message:
        lastRecord.value_v < 0
          ? 'The measurement model produced a signed negative estimate (not clipped). Nominal H1/H2 ambiguity also remains unresolved. Consider abstaining or probing node A.'
          : 'Try M03 (Vout, 5,000 Hz) in this stress fixture to inspect a signed negative estimate, or probe node A. Nominal H1/H2 ambiguity remains unresolved.',
    },
  };
}

export class FixtureLabApiClient implements LabApiClient {
  public readonly mode = 'fixture' as const;
  private readonly sessions = new Map<string, InternalFixtureRecord>();
  private counter = 1;
  private practiceScenario: PracticeFixtureScenario = 'standard';
  private readonly catalog: CatalogResponse;

  constructor(options?: {
    practiceScenario?: PracticeFixtureScenario;
    catalog?: CatalogResponse;
  }) {
    if (options?.practiceScenario) {
      this.practiceScenario = options.practiceScenario;
    }
    this.catalog = options?.catalog ? { ...options.catalog } : FIXTURE_CATALOG;
  }

  setPracticeScenario(scenario: PracticeFixtureScenario): void {
    this.practiceScenario = scenario;
  }

  getPracticeScenario(): PracticeFixtureScenario {
    return this.practiceScenario;
  }

  async health(): Promise<HealthResponse> {
    return { status: 'ok' };
  }

  async getCatalog(): Promise<CatalogResponse> {
    return {
      ...this.catalog,
      components: this.catalog.components.map((c) => ({ ...c })),
      hypotheses: this.catalog.hypotheses.map((h) => ({ ...h })),
      measurements: this.catalog.measurements.map((m) => ({ ...m })),
    };
  }

  async createSession(request: CreateSessionRequest): Promise<SessionState> {
    const mode: SessionMode = request.mode;
    const sessionId = makeUuid(this.counter++);
    const state =
      mode === 'guided' ? buildGuidedInitialState(sessionId) : buildPracticeInitialState(sessionId);

    this.sessions.set(sessionId, {
      state,
      trueHypothesis: 'H2',
      scenario: this.practiceScenario,
    });
    return cloneSession(state);
  }

  async getSession(sessionId: string): Promise<SessionState> {
    const record = this.sessions.get(sessionId);
    if (!record) {
      throw new ApiError(404, 'SESSION_NOT_FOUND', `Session ${sessionId} was not found.`);
    }
    return cloneSession(record.state);
  }

  async takeMeasurement(sessionId: string, request: MeasurementRequest): Promise<SessionState> {
    const record = this.sessions.get(sessionId);
    if (!record) {
      throw new ApiError(404, 'SESSION_NOT_FOUND', `Session ${sessionId} was not found.`);
    }

    const current = record.state;
    if (isTerminal(current.status)) {
      throw new ApiError(409, 'SESSION_FINISHED', 'Session has already ended and is immutable.');
    }
    if (request.expected_revision !== current.revision) {
      throw new ApiError(
        409,
        'REVISION_CONFLICT',
        `Expected revision ${request.expected_revision}, but server is at revision ${current.revision}.`,
      );
    }

    const def = MEASUREMENT_BY_ID.get(request.measurement_id);
    if (!def) {
      throw new ApiError(
        422,
        'INVALID_REQUEST',
        `Unknown measurement id: ${request.measurement_id}.`,
      );
    }

    const usedIds = new Set(current.history.map((h) => h.measurement_id));
    if (usedIds.has(request.measurement_id)) {
      throw new ApiError(
        409,
        'MEASUREMENT_ALREADY_USED',
        `Measurement ${request.measurement_id} has already been recorded.`,
      );
    }
    if (def.cost > current.budget_remaining) {
      throw new ApiError(
        409,
        'INSUFFICIENT_BUDGET',
        `Measurement ${request.measurement_id} requires ${def.cost} credits, but only ${current.budget_remaining} remain.`,
      );
    }
    if (!current.available_measurements.includes(request.measurement_id)) {
      throw new ApiError(
        409,
        'MEASUREMENT_NOT_AVAILABLE',
        `Measurement ${request.measurement_id} is not currently available in this session step.`,
      );
    }

    const valueMap =
      current.mode === 'guided'
        ? GUIDED_SAMPLE_VALUES_V
        : record.scenario === 'stress_negative_and_abstain'
          ? PRACTICE_STRESS_VALUES_V
          : PRACTICE_STANDARD_VALUES_V;

    const newRecord: MeasurementRecord = {
      step: current.history.length + 1,
      measurement_id: def.id,
      node: def.node,
      frequency_hz: def.frequency_hz,
      cost: def.cost,
      value_v: valueMap[def.id],
    };

    const newHistory = [...current.history, newRecord];
    const nextUsed = new Set(usedIds);
    nextUsed.add(def.id);
    const budgetRemaining = current.budget_remaining - def.cost;

    const transition =
      current.mode === 'guided'
        ? applyGuidedTransition(def.id, newHistory, budgetRemaining, nextUsed)
        : record.scenario === 'stress_negative_and_abstain'
          ? applyPracticeStressTransition(newHistory, budgetRemaining, nextUsed)
          : applyPracticeStandardTransition(newHistory, budgetRemaining, nextUsed);

    const nextState: SessionState = {
      session_id: current.session_id,
      revision: current.revision + 1,
      mode: current.mode,
      budget_initial: current.budget_initial,
      outcome: null,
      ...transition,
    };

    record.state = nextState;
    return cloneSession(nextState);
  }

  async submitDecision(sessionId: string, request: DecisionRequest): Promise<SessionState> {
    const record = this.sessions.get(sessionId);
    if (!record) {
      throw new ApiError(404, 'SESSION_NOT_FOUND', `Session ${sessionId} was not found.`);
    }

    const current = record.state;
    if (isTerminal(current.status)) {
      throw new ApiError(409, 'SESSION_FINISHED', 'Session has already ended and is immutable.');
    }
    if (request.expected_revision !== current.revision) {
      throw new ApiError(
        409,
        'REVISION_CONFLICT',
        `Expected revision ${request.expected_revision}, but server is at revision ${current.revision}.`,
      );
    }

    const evidenceSufficient = current.status === 'ready';
    const trueId = record.trueHypothesis;
    const trueLabel = HYPOTHESIS_LABEL.get(trueId) ?? trueId;

    if (request.action === 'abstain') {
      const nextState: SessionState = {
        ...current,
        revision: current.revision + 1,
        status: 'abstained',
        available_measurements: [],
        recommendation: null,
        tutor: {
          reason_code: 'SESSION_ABSTAINED',
          title: 'Session complete: Abstained',
          message:
            'You chose to abstain rather than commit to an unsupported diagnosis. Review the revealed ground truth below.',
        },
        outcome: {
          true_hypothesis_id: trueId,
          selected_hypothesis_id: null,
          is_correct: null,
          evidence_sufficient: evidenceSufficient,
          explanation: `Development fixture ground truth was ${trueId} (${trueLabel}). Abstention records no correctness verdict (is_correct = null).`,
        },
      };
      record.state = nextState;
      return cloneSession(nextState);
    }

    const selected = request.hypothesis_id;
    const isCorrect = selected === trueId;
    const nextState: SessionState = {
      ...current,
      revision: current.revision + 1,
      status: 'diagnosed',
      available_measurements: [],
      recommendation: null,
      tutor: {
        reason_code: isCorrect ? 'SESSION_DIAGNOSED_CORRECT' : 'SESSION_DIAGNOSED_INCORRECT',
        title: isCorrect ? 'Session complete: Correct diagnosis' : 'Session complete: Incorrect diagnosis',
        message: isCorrect
          ? `Your selection (${selected}) matches the fixture ground truth (${trueId}).`
          : `Your selection (${selected}) does not match the fixture ground truth (${trueId}).`,
      },
      outcome: {
        true_hypothesis_id: trueId,
        selected_hypothesis_id: selected,
        is_correct: isCorrect,
        evidence_sufficient: evidenceSufficient,
        explanation: evidenceSufficient
          ? `Submitted ${selected} after reaching the server ready state. Fixture ground truth: ${trueId} (${trueLabel}).`
          : `Submitted ${selected} early before server status reached ready. Fixture ground truth: ${trueId} (${trueLabel}).`,
      },
    };
    record.state = nextState;
    return cloneSession(nextState);
  }

  async getBenchmark(): Promise<BenchmarkResponse> {
    throw new ApiError(
      503,
      'BENCHMARK_UNAVAILABLE',
      'Benchmark results are not available yet. Run the M4 evaluation before displaying metrics.',
    );
  }
}
