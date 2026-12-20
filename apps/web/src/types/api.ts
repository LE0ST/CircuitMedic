// Exact 1:1 TypeScript definitions matching contracts/openapi.json (v1.0.0)

export type HypothesisId = 'H0' | 'H1' | 'H2' | 'H3' | 'H4';

export type MeasurementId = 'M01' | 'M02' | 'M03' | 'M04' | 'M05' | 'M06';

export type NodeId = 'VOUT' | 'A';

export type CircuitNodeId = 'VIN' | 'A' | 'B' | 'VOUT' | 'GND';

export type SessionMode = 'guided' | 'practice';

export type SessionStatus =
  | 'collecting'
  | 'ambiguous'
  | 'ready'
  | 'insufficient_evidence'
  | 'diagnosed'
  | 'abstained';

export type ErrorCode =
  | 'SESSION_NOT_FOUND'
  | 'REVISION_CONFLICT'
  | 'MEASUREMENT_ALREADY_USED'
  | 'SESSION_FINISHED'
  | 'INSUFFICIENT_BUDGET'
  | 'MEASUREMENT_NOT_AVAILABLE'
  | 'INVALID_REQUEST'
  | 'BENCHMARK_UNAVAILABLE';

export type ComponentId = 'R1' | 'R2' | 'C1' | 'C2';

export type ComponentUnit = 'ohm' | 'F';

export type RecommendationReasonCode =
  | 'MAX_INFORMATION_PER_COST'
  | 'RESOLVE_R1_R2'
  | 'RESOLVE_H0_H2';

export type BenchmarkPolicy = 'random' | 'fixed' | 'eig' | 'eig_cost';

export interface HealthResponse {
  status: 'ok';
}

export interface ErrorResponse {
  code: ErrorCode;
  message: string;
}

export interface Component {
  id: ComponentId;
  from_node: CircuitNodeId;
  to_node: CircuitNodeId;
  nominal_value: number;
  unit: ComponentUnit;
}

export interface Hypothesis {
  id: HypothesisId;
  label: string;
}

export interface MeasurementDefinition {
  id: MeasurementId;
  node: NodeId;
  frequency_hz: number;
  cost: number;
}

export interface CatalogResponse {
  circuit_name: string;
  components: Component[];
  hypotheses: Hypothesis[];
  measurements: MeasurementDefinition[];
  input_voltage_rms_v: number;
  natural_frequency_hz: number;
  cutoff_frequency_hz: number;
  quality_factor: number;
  budget_initial: number;
  noise_sigma_v: number;
  diagnosis_threshold: number;
}

export interface CreateSessionRequest {
  mode: SessionMode;
}

export interface MeasurementRequest {
  measurement_id: MeasurementId;
  expected_revision: number;
}

export type DecisionRequest =
  | {
      action: 'diagnose';
      hypothesis_id: HypothesisId;
      expected_revision: number;
    }
  | {
      action: 'abstain';
      expected_revision: number;
      hypothesis_id?: null;
    };

export interface MeasurementRecord {
  step: number;
  measurement_id: MeasurementId;
  node: NodeId;
  frequency_hz: number;
  cost: number;
  value_v: number;
}

export interface Recommendation {
  measurement_id: MeasurementId;
  expected_information_bits: number;
  cost: number;
  information_per_cost: number;
  reason_code: RecommendationReasonCode;
}

export interface TutorMessage {
  reason_code: string;
  title: string;
  message: string;
}

export interface Outcome {
  true_hypothesis_id: HypothesisId;
  selected_hypothesis_id: HypothesisId | null;
  is_correct: boolean | null;
  evidence_sufficient: boolean;
  explanation: string;
}

export type PosteriorMap = Record<HypothesisId, number>;

export interface SessionState {
  session_id: string;
  revision: number;
  mode: SessionMode;
  status: SessionStatus;
  budget_initial: number;
  budget_remaining: number;
  posterior: PosteriorMap;
  entropy_bits: number;
  history: MeasurementRecord[];
  available_measurements: MeasurementId[];
  recommendation: Recommendation | null;
  ambiguity_groups: HypothesisId[][];
  tutor: TutorMessage;
  outcome: Outcome | null;
}

export interface PolicyMetrics {
  policy: BenchmarkPolicy;
  accuracy: number;
  selective_accuracy: number | null;
  coverage: number;
  error_rate: number;
  confident_error_rate: number;
  abstention_rate: number;
  ambiguity_rate: number;
  mean_cost: number;
  mean_measurements: number;
  brier_score: number;
  latency_p50_ms: number;
  latency_p95_ms: number;
}

export interface BenchmarkResponse {
  protocol_version: string;
  scenario: string;
  episodes: number;
  policies: PolicyMetrics[];
}
