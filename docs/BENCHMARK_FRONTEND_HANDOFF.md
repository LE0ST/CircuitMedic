# Benchmark frontend handoff · Antigravity

**Contract frozen at 46d75bc56243b1a22935dfc54874915d1495c829. Leonardo approved Benchmark visual work on 2026-12-22 PET. Use product baseline b3562781794bafe8000df9b96d17a520f13e8c99 and frozen Benchmark API v1.0.0.** Preserve the accepted lab and use the Vite /api proxy to 127.0.0.1:8000 with VITE_API_MODE=api and empty VITE_API_BASE_URL. No new client dependencies are necessary.

| Read-only GET | Purpose |
|---|---|
| /api/v1/benchmark | Primary only, unchanged [v1 schema](../contracts/openapi.json) and existing BenchmarkResponse in apps/web/src/types/api.ts |
| /api/benchmark/v1/results | Complete accepted [Benchmark API 1.0.0](../contracts/benchmark.openapi.json) |
| /api/benchmark/v1/openapi.json | Served contract, relative /results path under the server prefix |
| /api/benchmark/v1/docs | Local Swagger UI |

Extension contract SHA-256 `45652fe1ab207fecd1a84f225a90a2dde3c3756138a5386c47b5d25a77c13c9a`. Protocol 1.1 is the experimental version. Keep the API versions separate. Consume one response per view. No session, experiment, mutation or file upload is involved. Never embed numerical results in UI code.

## Type guide

Use the contract for runtime validation, including exact IDs, list length 8, four policy keys and three comparator keys. TypeScript casts alone do not validate network input.

~~~ts
type Policy = 'random' | 'fixed' | 'eig' | 'eig_cost'
type Comparator = Exclude<Policy, 'eig_cost'>
type Interval = { low: number, high: number }
type Bounds = Record<'accuracy' | 'coverage' | 'abstention_rate' | 'mean_cost' | 'brier_score', Interval>
type Comparison = {
  savings: Interval, accuracy_difference: Interval,
  cost_superiority: boolean, accuracy_noninferiority: boolean, joint: boolean
}
type Subgroup = { episodes: number, accuracy: number, coverage: number, abstention_rate: number }
type Metrics = Omit<PolicyMetrics, 'policy'> & {
  episodes: number, negative_readings: number,
  shared_stop_p50_ms: number, shared_stop_p95_ms: number,
  selection_p50_ms: number, selection_p95_ms: number,
  by_hypothesis: Record<HypothesisId, Subgroup>
}
type Scenario = {
  scenario: 'primary' | 'tolerance' | 'noise' | 'combined' | 'primary_noise_5mv' |
    'primary_noise_15mv' | 'primary_cost_1' | 'primary_cost_3',
  kind: 'primary' | 'distribution_shift' | 'noise_sensitivity' | 'cost_sensitivity',
  confirmatory: boolean, reuses_primary_cases_and_noise: boolean,
  partition_index: number, episodes: number, tolerance: number, generation_sigma_v: number,
  inference_sigma_v: number, internal_cost: number, metrics: Record<Policy, Metrics>,
  bootstrap: { paired: true, unit: 'episode', resamples: 2000,
    intervals: Record<Policy, Bounds>, eig_cost_comparisons: Record<Comparator, Comparison> }
}
type Results = {
  protocol_version: '1.1', scientific_candidate: string, artifact_sha256: string,
  distinct_physical_cases: number, scenario_episodes: number, scored_trajectories: number,
  output_cost: number, budget: number, diagnosis_threshold: number,
  noninferiority_margin: number, confidence_level: number, interval_method: 'marginal_percentile',
  multiplicity_adjusted: false, limitations: string[], scenarios: Scenario[]
}
~~~

Import PolicyMetrics and HypothesisId from the existing api types. In v1 policies is an array. In the extension metrics is a keyed object. Never index policies by display order.

## Real HTTP examples

One element of the original policies array, copied from the live integrated backend.

~~~json
{
  "policy": "eig_cost",
  "accuracy": 0.9996,
  "coverage": 1.0,
  "abstention_rate": 0.0,
  "selective_accuracy": 0.9996,
  "error_rate": 0.0004,
  "confident_error_rate": 0.0004,
  "ambiguity_rate": 0.0,
  "mean_cost": 1.8028,
  "mean_measurements": 1.4024,
  "brier_score": 0.0007306209337462668,
  "latency_p50_ms": 0.9932000102708116,
  "latency_p95_ms": 1.6750000067986548
}
~~~

Primary bootstrap.eig_cost_comparisons.fixed from the extension.

~~~json
{
  "savings": {
    "low": 0.07519999999999993,
    "high": 0.11080000000000001
  },
  "accuracy_difference": {
    "low": 0.030000000000000027,
    "high": 0.04520000000000002
  },
  "cost_superiority": true,
  "accuracy_noninferiority": true,
  "joint": true
}
~~~

## Reading the results

- Only primary is confirmatory. tolerance, noise and combined are secondary distribution shifts. primary_noise_5mv and primary_noise_15mv rescale the same standardized noise. primary_cost_1 and primary_cost_3 change the internal price. These four secondary sensitivities reuse Primary. Counts are 5,500 distinct simulated cases, 15,500 scenario cases and 62,000 scored policy trajectories, excluding warmups.
- Tolerance is a symmetric fraction. Convert voltage standard deviations to mV for display. Internal and output costs are credits. Inference assumes 10 mV even under shift. Allocation and first-order contrasts use full precision.
- Accuracy is correct/N. Coverage is diagnosed/N. Selective accuracy is correct/diagnosed and null means undefined, displayed as N/A. Error, confident error, abstention and ambiguity rates all use N. Confident errors are errors with terminal confidence ≥ threshold. Ambiguity may overlap abstention. Negative readings count signed observations taken. Subgroups only have N, accuracy, coverage and abstention. No subgroup intervals exist.
- Mean cost and mean measurements are per episode. Brier averages the terminal sum of five squared probability residuals. Lower is better. Warm p50/p95 in ms cover controller steps, shared stop checks and selection. Selection excludes terminal checks. Do not add percentiles or label them HTTP latency.
- Intervals are exported 95% marginal percentiles, without multiplicity correction. EIG/Cost comparisons use paired episodes. Savings are comparator minus EIG/Cost mean credits. Accuracy difference is EIG/Cost minus comparator global accuracy. Multiply the latter by 100 for percentage points. Use server flags and original bounds. Never subtract marginal intervals or recompute bootstrap. A false gate alone does not prove inferiority.
- Show the simulation scope, confidence limitations and independent-case counts. Primary meets both gates against all three alternatives. At 30 mV and in combined shift, cost savings against Fixed are inconclusive. Cost 1 ties EIG. Combined accuracy is 88.30% with 117 confident errors at full coverage. A 0.95 threshold does not guarantee 95% accuracy. No student, hardware or optimality claims. See [accepted wording](SCIENTIFIC_ACCEPTANCE.md).

## States and acceptance

1. Show loading without placeholder figures. On HTTP 503 BENCHMARK_UNAVAILABLE, clear stale figures and offer retry. Both endpoints reject absent, malformed or changed bytes. For network, schema and other HTTP failures report an error. Never synthesize missing fields or silently fall back to fixtures.
2. Show scenario, policy, accuracy, coverage and mean cost with labels. Preserve 99.96% and 0.04% with two decimal places. Show the Primary gates per comparator and mark every secondary view clearly. No legacy development flags.
3. Check refresh, unavailable-to-ready recovery, null selective accuracy, signed differences and zero-bound ties. Keep Guided and Practice state independent. Validate against live data, run typecheck, serial Vitest and production build before requesting visual acceptance.
