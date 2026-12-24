// Exact runtime-validated TypeScript definitions matching contracts/benchmark.openapi.json v1.0.0.
// LicenseRef-MITNC-1.1

import type { BenchmarkPolicy, HypothesisId } from './api';

export type BenchmarkComparator = Exclude<BenchmarkPolicy, 'eig_cost'>;

export type BenchmarkScenarioId =
  | 'primary'
  | 'tolerance'
  | 'noise'
  | 'combined'
  | 'primary_noise_5mv'
  | 'primary_noise_15mv'
  | 'primary_cost_1'
  | 'primary_cost_3';

export type BenchmarkScenarioKind =
  | 'primary'
  | 'distribution_shift'
  | 'noise_sensitivity'
  | 'cost_sensitivity';

export interface BenchmarkInterval {
  low: number;
  high: number;
}

export interface BenchmarkIntervals {
  accuracy: BenchmarkInterval;
  coverage: BenchmarkInterval;
  abstention_rate: BenchmarkInterval;
  mean_cost: BenchmarkInterval;
  brier_score: BenchmarkInterval;
}

export interface BenchmarkComparison {
  savings: BenchmarkInterval;
  accuracy_difference: BenchmarkInterval;
  cost_superiority: boolean;
  accuracy_noninferiority: boolean;
  joint: boolean;
}

export interface BenchmarkSubgroup {
  episodes: number;
  accuracy: number;
  coverage: number;
  abstention_rate: number;
}

export interface BenchmarkPolicyDetailedMetrics {
  episodes: number;
  accuracy: number;
  coverage: number;
  abstention_rate: number;
  selective_accuracy: number | null;
  error_rate: number;
  confident_error_rate: number;
  ambiguity_rate: number;
  mean_cost: number;
  mean_measurements: number;
  brier_score: number;
  negative_readings: number;
  latency_p50_ms: number;
  latency_p95_ms: number;
  shared_stop_p50_ms: number;
  shared_stop_p95_ms: number;
  selection_p50_ms: number;
  selection_p95_ms: number;
  by_hypothesis: Record<HypothesisId, BenchmarkSubgroup>;
}

export interface BenchmarkBootstrap {
  paired: true;
  unit: 'episode';
  resamples: 2000;
  intervals: Record<BenchmarkPolicy, BenchmarkIntervals>;
  eig_cost_comparisons: Record<BenchmarkComparator, BenchmarkComparison>;
}

export interface BenchmarkScenario {
  scenario: BenchmarkScenarioId;
  kind: BenchmarkScenarioKind;
  confirmatory: boolean;
  reuses_primary_cases_and_noise: boolean;
  partition_index: number;
  episodes: number;
  tolerance: number;
  generation_sigma_v: number;
  inference_sigma_v: number;
  internal_cost: number;
  metrics: Record<BenchmarkPolicy, BenchmarkPolicyDetailedMetrics>;
  bootstrap: BenchmarkBootstrap;
}

export interface BenchmarkResultsResponse {
  protocol_version: '1.1';
  scientific_candidate: string;
  artifact_sha256: string;
  distinct_physical_cases: number;
  scenario_episodes: number;
  scored_trajectories: number;
  output_cost: number;
  budget: number;
  diagnosis_threshold: number;
  noninferiority_margin: number;
  confidence_level: number;
  interval_method: 'marginal_percentile';
  multiplicity_adjusted: false;
  limitations: string[];
  scenarios: BenchmarkScenario[];
}

export type BenchmarkResultsErrorKind = 'UNAVAILABLE' | 'NETWORK_ERROR' | 'HTTP_ERROR' | 'INVALID_SCHEMA';

export class BenchmarkApiError extends Error {
  public readonly kind: BenchmarkResultsErrorKind;
  public readonly status: number | null;
  public readonly code: string | null;

  constructor(
    kind: BenchmarkResultsErrorKind,
    message: string,
    status: number | null = null,
    code: string | null = null,
  ) {
    super(message);
    this.name = 'BenchmarkApiError';
    this.kind = kind;
    this.status = status;
    this.code = code;
  }
}

export const BENCHMARK_POLICY_KEYS: readonly BenchmarkPolicy[] = [
  'random',
  'fixed',
  'eig',
  'eig_cost',
] as const;

export const BENCHMARK_COMPARATOR_KEYS: readonly BenchmarkComparator[] = [
  'random',
  'fixed',
  'eig',
] as const;

export const BENCHMARK_HYPOTHESIS_KEYS: readonly HypothesisId[] = [
  'H0',
  'H1',
  'H2',
  'H3',
  'H4',
] as const;

export const BENCHMARK_SCENARIO_IDS: readonly BenchmarkScenarioId[] = [
  'primary',
  'tolerance',
  'noise',
  'combined',
  'primary_noise_5mv',
  'primary_noise_15mv',
  'primary_cost_1',
  'primary_cost_3',
] as const;

const SCENARIO_ID_SET = new Set<string>(BENCHMARK_SCENARIO_IDS);
const SCENARIO_KIND_SET = new Set<string>([
  'primary',
  'distribution_shift',
  'noise_sensitivity',
  'cost_sensitivity',
]);

function invalidSchema(message: string): never {
  throw new BenchmarkApiError('INVALID_SCHEMA', message);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function assertExactKeys(
  obj: Record<string, unknown>,
  expected: readonly string[],
  ctx: string,
): void {
  const keys = Object.keys(obj);
  if (keys.length !== expected.length) {
    invalidSchema(`${ctx}: expected ${expected.length} fields, got ${keys.length}.`);
  }
  for (const k of expected) {
    if (!(k in obj)) {
      invalidSchema(`${ctx}: missing required field "${k}".`);
    }
  }
}

function assertFiniteNumber(v: unknown, ctx: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    invalidSchema(`${ctx}: expected finite number.`);
  }
  return v;
}

function assertInteger(v: unknown, ctx: string): number {
  const n = assertFiniteNumber(v, ctx);
  if (!Number.isInteger(n)) {
    invalidSchema(`${ctx}: expected integer.`);
  }
  return n;
}

function assertRate(v: unknown, ctx: string): number {
  const n = assertFiniteNumber(v, ctx);
  if (n < 0 || n > 1) {
    invalidSchema(`${ctx}: rate must be within [0, 1].`);
  }
  return n;
}

function assertBoolean(v: unknown, ctx: string): boolean {
  if (typeof v !== 'boolean') {
    invalidSchema(`${ctx}: expected boolean.`);
  }
  return v;
}

function assertString(v: unknown, ctx: string): string {
  if (typeof v !== 'string') {
    invalidSchema(`${ctx}: expected string.`);
  }
  return v;
}

function parseInterval(raw: unknown, ctx: string): BenchmarkInterval {
  if (!isPlainObject(raw)) invalidSchema(`${ctx}: expected object.`);
  assertExactKeys(raw, ['low', 'high'], ctx);
  const low = assertFiniteNumber(raw.low, `${ctx}.low`);
  const high = assertFiniteNumber(raw.high, `${ctx}.high`);
  return { low, high };
}

function parseIntervals(raw: unknown, ctx: string): BenchmarkIntervals {
  if (!isPlainObject(raw)) invalidSchema(`${ctx}: expected object.`);
  const keys = ['accuracy', 'coverage', 'abstention_rate', 'mean_cost', 'brier_score'] as const;
  assertExactKeys(raw, keys, ctx);
  return {
    accuracy: parseInterval(raw.accuracy, `${ctx}.accuracy`),
    coverage: parseInterval(raw.coverage, `${ctx}.coverage`),
    abstention_rate: parseInterval(raw.abstention_rate, `${ctx}.abstention_rate`),
    mean_cost: parseInterval(raw.mean_cost, `${ctx}.mean_cost`),
    brier_score: parseInterval(raw.brier_score, `${ctx}.brier_score`),
  };
}

function parseComparison(raw: unknown, ctx: string): BenchmarkComparison {
  if (!isPlainObject(raw)) invalidSchema(`${ctx}: expected object.`);
  assertExactKeys(
    raw,
    ['savings', 'accuracy_difference', 'cost_superiority', 'accuracy_noninferiority', 'joint'],
    ctx,
  );
  return {
    savings: parseInterval(raw.savings, `${ctx}.savings`),
    accuracy_difference: parseInterval(raw.accuracy_difference, `${ctx}.accuracy_difference`),
    cost_superiority: assertBoolean(raw.cost_superiority, `${ctx}.cost_superiority`),
    accuracy_noninferiority: assertBoolean(
      raw.accuracy_noninferiority,
      `${ctx}.accuracy_noninferiority`,
    ),
    joint: assertBoolean(raw.joint, `${ctx}.joint`),
  };
}

function parseSubgroup(raw: unknown, ctx: string): BenchmarkSubgroup {
  if (!isPlainObject(raw)) invalidSchema(`${ctx}: expected object.`);
  assertExactKeys(raw, ['episodes', 'accuracy', 'coverage', 'abstention_rate'], ctx);
  return {
    episodes: assertInteger(raw.episodes, `${ctx}.episodes`),
    accuracy: assertRate(raw.accuracy, `${ctx}.accuracy`),
    coverage: assertRate(raw.coverage, `${ctx}.coverage`),
    abstention_rate: assertRate(raw.abstention_rate, `${ctx}.abstention_rate`),
  };
}

function parseMetrics(raw: unknown, ctx: string): BenchmarkPolicyDetailedMetrics {
  if (!isPlainObject(raw)) invalidSchema(`${ctx}: expected object.`);
  assertExactKeys(
    raw,
    [
      'episodes',
      'accuracy',
      'coverage',
      'abstention_rate',
      'selective_accuracy',
      'error_rate',
      'confident_error_rate',
      'ambiguity_rate',
      'mean_cost',
      'mean_measurements',
      'brier_score',
      'negative_readings',
      'latency_p50_ms',
      'latency_p95_ms',
      'shared_stop_p50_ms',
      'shared_stop_p95_ms',
      'selection_p50_ms',
      'selection_p95_ms',
      'by_hypothesis',
    ],
    ctx,
  );

  const coverage = assertRate(raw.coverage, `${ctx}.coverage`);
  let selectiveAccuracy: number | null = null;
  if (raw.selective_accuracy === null) {
    selectiveAccuracy = null;
  } else {
    selectiveAccuracy = assertRate(raw.selective_accuracy, `${ctx}.selective_accuracy`);
  }
  if ((coverage === 0) !== (selectiveAccuracy === null)) {
    invalidSchema(`${ctx}: selective_accuracy must be null iff coverage === 0.`);
  }

  if (!isPlainObject(raw.by_hypothesis)) invalidSchema(`${ctx}.by_hypothesis: expected object.`);
  assertExactKeys(raw.by_hypothesis, BENCHMARK_HYPOTHESIS_KEYS, `${ctx}.by_hypothesis`);
  const byHypothesis = {} as Record<HypothesisId, BenchmarkSubgroup>;
  for (const h of BENCHMARK_HYPOTHESIS_KEYS) {
    byHypothesis[h] = parseSubgroup(raw.by_hypothesis[h], `${ctx}.by_hypothesis.${h}`);
  }

  return {
    episodes: assertInteger(raw.episodes, `${ctx}.episodes`),
    accuracy: assertRate(raw.accuracy, `${ctx}.accuracy`),
    coverage,
    abstention_rate: assertRate(raw.abstention_rate, `${ctx}.abstention_rate`),
    selective_accuracy: selectiveAccuracy,
    error_rate: assertRate(raw.error_rate, `${ctx}.error_rate`),
    confident_error_rate: assertRate(raw.confident_error_rate, `${ctx}.confident_error_rate`),
    ambiguity_rate: assertRate(raw.ambiguity_rate, `${ctx}.ambiguity_rate`),
    mean_cost: assertFiniteNumber(raw.mean_cost, `${ctx}.mean_cost`),
    mean_measurements: assertFiniteNumber(raw.mean_measurements, `${ctx}.mean_measurements`),
    brier_score: assertFiniteNumber(raw.brier_score, `${ctx}.brier_score`),
    negative_readings: assertInteger(raw.negative_readings, `${ctx}.negative_readings`),
    latency_p50_ms: assertFiniteNumber(raw.latency_p50_ms, `${ctx}.latency_p50_ms`),
    latency_p95_ms: assertFiniteNumber(raw.latency_p95_ms, `${ctx}.latency_p95_ms`),
    shared_stop_p50_ms: assertFiniteNumber(raw.shared_stop_p50_ms, `${ctx}.shared_stop_p50_ms`),
    shared_stop_p95_ms: assertFiniteNumber(raw.shared_stop_p95_ms, `${ctx}.shared_stop_p95_ms`),
    selection_p50_ms: assertFiniteNumber(raw.selection_p50_ms, `${ctx}.selection_p50_ms`),
    selection_p95_ms: assertFiniteNumber(raw.selection_p95_ms, `${ctx}.selection_p95_ms`),
    by_hypothesis: byHypothesis,
  };
}

function parseBootstrap(raw: unknown, ctx: string): BenchmarkBootstrap {
  if (!isPlainObject(raw)) invalidSchema(`${ctx}: expected object.`);
  assertExactKeys(
    raw,
    ['paired', 'unit', 'resamples', 'intervals', 'eig_cost_comparisons'],
    ctx,
  );
  if (raw.paired !== true) invalidSchema(`${ctx}.paired: expected true.`);
  if (raw.unit !== 'episode') invalidSchema(`${ctx}.unit: expected "episode".`);
  if (raw.resamples !== 2000) invalidSchema(`${ctx}.resamples: expected 2000.`);

  if (!isPlainObject(raw.intervals)) invalidSchema(`${ctx}.intervals: expected object.`);
  assertExactKeys(raw.intervals, BENCHMARK_POLICY_KEYS, `${ctx}.intervals`);
  const intervals = {} as Record<BenchmarkPolicy, BenchmarkIntervals>;
  for (const p of BENCHMARK_POLICY_KEYS) {
    intervals[p] = parseIntervals(raw.intervals[p], `${ctx}.intervals.${p}`);
  }

  if (!isPlainObject(raw.eig_cost_comparisons)) {
    invalidSchema(`${ctx}.eig_cost_comparisons: expected object.`);
  }
  assertExactKeys(
    raw.eig_cost_comparisons,
    BENCHMARK_COMPARATOR_KEYS,
    `${ctx}.eig_cost_comparisons`,
  );
  const comparisons = {} as Record<BenchmarkComparator, BenchmarkComparison>;
  for (const c of BENCHMARK_COMPARATOR_KEYS) {
    comparisons[c] = parseComparison(
      raw.eig_cost_comparisons[c],
      `${ctx}.eig_cost_comparisons.${c}`,
    );
  }

  return {
    paired: true,
    unit: 'episode',
    resamples: 2000,
    intervals,
    eig_cost_comparisons: comparisons,
  };
}

function parseScenario(raw: unknown, ctx: string): BenchmarkScenario {
  if (!isPlainObject(raw)) invalidSchema(`${ctx}: expected object.`);
  assertExactKeys(
    raw,
    [
      'scenario',
      'kind',
      'confirmatory',
      'reuses_primary_cases_and_noise',
      'partition_index',
      'episodes',
      'tolerance',
      'generation_sigma_v',
      'inference_sigma_v',
      'internal_cost',
      'metrics',
      'bootstrap',
    ],
    ctx,
  );
  const scenario = assertString(raw.scenario, `${ctx}.scenario`);
  if (!SCENARIO_ID_SET.has(scenario)) {
    invalidSchema(`${ctx}.scenario: unknown scenario "${scenario}".`);
  }
  const kind = assertString(raw.kind, `${ctx}.kind`);
  if (!SCENARIO_KIND_SET.has(kind)) {
    invalidSchema(`${ctx}.kind: unknown kind "${kind}".`);
  }

  if (!isPlainObject(raw.metrics)) invalidSchema(`${ctx}.metrics: expected object.`);
  assertExactKeys(raw.metrics, BENCHMARK_POLICY_KEYS, `${ctx}.metrics`);
  const metrics = {} as Record<BenchmarkPolicy, BenchmarkPolicyDetailedMetrics>;
  for (const p of BENCHMARK_POLICY_KEYS) {
    metrics[p] = parseMetrics(raw.metrics[p], `${ctx}.metrics.${p}`);
  }

  return {
    scenario: scenario as BenchmarkScenarioId,
    kind: kind as BenchmarkScenarioKind,
    confirmatory: assertBoolean(raw.confirmatory, `${ctx}.confirmatory`),
    reuses_primary_cases_and_noise: assertBoolean(
      raw.reuses_primary_cases_and_noise,
      `${ctx}.reuses_primary_cases_and_noise`,
    ),
    partition_index: assertInteger(raw.partition_index, `${ctx}.partition_index`),
    episodes: assertInteger(raw.episodes, `${ctx}.episodes`),
    tolerance: assertFiniteNumber(raw.tolerance, `${ctx}.tolerance`),
    generation_sigma_v: assertFiniteNumber(raw.generation_sigma_v, `${ctx}.generation_sigma_v`),
    inference_sigma_v: assertFiniteNumber(raw.inference_sigma_v, `${ctx}.inference_sigma_v`),
    internal_cost: assertInteger(raw.internal_cost, `${ctx}.internal_cost`),
    metrics,
    bootstrap: parseBootstrap(raw.bootstrap, `${ctx}.bootstrap`),
  };
}

export function parseBenchmarkResultsResponse(raw: unknown): BenchmarkResultsResponse {
  if (!isPlainObject(raw)) {
    invalidSchema('Benchmark response must be a JSON object.');
  }
  assertExactKeys(
    raw,
    [
      'protocol_version',
      'scientific_candidate',
      'artifact_sha256',
      'distinct_physical_cases',
      'scenario_episodes',
      'scored_trajectories',
      'output_cost',
      'budget',
      'diagnosis_threshold',
      'noninferiority_margin',
      'confidence_level',
      'interval_method',
      'multiplicity_adjusted',
      'limitations',
      'scenarios',
    ],
    'results',
  );

  if (raw.protocol_version !== '1.1') {
    invalidSchema('results.protocol_version: expected "1.1".');
  }
  if (raw.interval_method !== 'marginal_percentile') {
    invalidSchema('results.interval_method: expected "marginal_percentile".');
  }
  if (raw.multiplicity_adjusted !== false) {
    invalidSchema('results.multiplicity_adjusted: expected false.');
  }
  if (!Array.isArray(raw.limitations)) {
    invalidSchema('results.limitations: expected string array.');
  }
  const limitations = raw.limitations.map((item, i) =>
    assertString(item, `results.limitations[${i}]`),
  );

  if (!Array.isArray(raw.scenarios) || raw.scenarios.length !== 8) {
    invalidSchema('results.scenarios: expected array of exactly 8 scenarios.');
  }
  const seen = new Set<string>();
  const scenarios = raw.scenarios.map((item, i) => {
    const parsed = parseScenario(item, `results.scenarios[${i}]`);
    if (seen.has(parsed.scenario)) {
      invalidSchema(`results.scenarios: duplicate scenario "${parsed.scenario}".`);
    }
    seen.add(parsed.scenario);
    return parsed;
  });

  return {
    protocol_version: '1.1',
    scientific_candidate: assertString(raw.scientific_candidate, 'results.scientific_candidate'),
    artifact_sha256: assertString(raw.artifact_sha256, 'results.artifact_sha256'),
    distinct_physical_cases: assertInteger(
      raw.distinct_physical_cases,
      'results.distinct_physical_cases',
    ),
    scenario_episodes: assertInteger(raw.scenario_episodes, 'results.scenario_episodes'),
    scored_trajectories: assertInteger(raw.scored_trajectories, 'results.scored_trajectories'),
    output_cost: assertInteger(raw.output_cost, 'results.output_cost'),
    budget: assertInteger(raw.budget, 'results.budget'),
    diagnosis_threshold: assertRate(raw.diagnosis_threshold, 'results.diagnosis_threshold'),
    noninferiority_margin: assertRate(raw.noninferiority_margin, 'results.noninferiority_margin'),
    confidence_level: assertRate(raw.confidence_level, 'results.confidence_level'),
    interval_method: 'marginal_percentile',
    multiplicity_adjusted: false,
    limitations,
    scenarios,
  };
}
