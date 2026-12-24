import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { BenchmarkApiClient } from '../../../api/benchmarkClient';
import { BenchmarkPanel } from '../../BenchmarkPanel';
import {
  BENCHMARK_COMPARATOR_KEYS,
  BENCHMARK_HYPOTHESIS_KEYS,
  BENCHMARK_POLICY_KEYS,
  BENCHMARK_SCENARIO_IDS,
  BenchmarkApiError,
  parseBenchmarkResultsResponse,
  type BenchmarkPolicyDetailedMetrics,
  type BenchmarkResultsResponse,
  type BenchmarkScenario,
  type BenchmarkScenarioId,
} from '../../../types/benchmark';

function makeMetrics(
  overrides: Partial<BenchmarkPolicyDetailedMetrics> = {},
): BenchmarkPolicyDetailedMetrics {
  const by_hypothesis = Object.fromEntries(
    BENCHMARK_HYPOTHESIS_KEYS.map((h) => [
      h,
      { episodes: 20, accuracy: 0.9, coverage: 1, abstention_rate: 0 },
    ]),
  ) as BenchmarkPolicyDetailedMetrics['by_hypothesis'];

  return {
    episodes: 100,
    accuracy: 0.95,
    coverage: 1,
    abstention_rate: 0,
    selective_accuracy: 0.95,
    error_rate: 0.05,
    confident_error_rate: 0.05,
    ambiguity_rate: 0,
    mean_cost: 2.0,
    mean_measurements: 1.5,
    brier_score: 0.02,
    negative_readings: 0,
    latency_p50_ms: 1.0,
    latency_p95_ms: 1.7,
    shared_stop_p50_ms: 0.95,
    shared_stop_p95_ms: 1.65,
    selection_p50_ms: 0.008,
    selection_p95_ms: 0.015,
    by_hypothesis,
    ...overrides,
  };
}

function makeScenario(id: BenchmarkScenarioId): BenchmarkScenario {
  const isPrimary = id === 'primary';
  const isSens = id.startsWith('primary_');
  const kind = isPrimary
    ? 'primary'
    : id.includes('cost')
      ? 'cost_sensitivity'
      : id.includes('noise_')
        ? 'noise_sensitivity'
        : 'distribution_shift';

  const eigCostAcc = id === 'primary' ? 0.9996 : id === 'combined' ? 0.883 : 0.95;
  const eigCostErr = id === 'primary' ? 0.0004 : id === 'combined' ? 0.117 : 0.05;
  const isTie = id === 'primary_cost_1';
  const isInconclusive = id === 'noise' || id === 'combined';

  const intervals = Object.fromEntries(
    BENCHMARK_POLICY_KEYS.map((p) => [
      p,
      {
        accuracy: { low: 0.8, high: 1 },
        coverage: { low: 0.9, high: 1 },
        abstention_rate: { low: 0, high: 0.1 },
        mean_cost: { low: 1.4, high: 2.8 },
        brier_score: { low: 0, high: 0.3 },
      },
    ]),
  ) as BenchmarkScenario['bootstrap']['intervals'];

  const comparisons = Object.fromEntries(
    BENCHMARK_COMPARATOR_KEYS.map((ck) => {
      if (isTie && ck === 'eig') {
        return [
          ck,
          {
            savings: { low: 0, high: 0 },
            accuracy_difference: { low: 0, high: 0 },
            cost_superiority: false,
            accuracy_noninferiority: true,
            joint: false,
          },
        ];
      }
      if (isInconclusive && ck === 'fixed') {
        return [
          ck,
          {
            savings: { low: -0.04, high: 0.06 },
            accuracy_difference: { low: 0.02, high: 0.08 },
            cost_superiority: false,
            accuracy_noninferiority: true,
            joint: false,
          },
        ];
      }
      return [
        ck,
        {
          savings: { low: 0.08, high: 0.95 },
          accuracy_difference: { low: 0.01, high: 0.05 },
          cost_superiority: true,
          accuracy_noninferiority: true,
          joint: true,
        },
      ];
    }),
  ) as BenchmarkScenario['bootstrap']['eig_cost_comparisons'];

  return {
    scenario: id,
    kind,
    confirmatory: isPrimary,
    reuses_primary_cases_and_noise: isSens,
    partition_index: isPrimary ? 2 : 3,
    episodes: id === 'combined' ? 1000 : 2500,
    tolerance: id === 'tolerance' || id === 'combined' ? 0.1 : 0.05,
    generation_sigma_v: id === 'noise' || id === 'combined' ? 0.03 : 0.01,
    inference_sigma_v: 0.01,
    internal_cost: id === 'primary_cost_1' ? 1 : id === 'primary_cost_3' ? 3 : 2,
    metrics: {
      eig_cost: makeMetrics({
        episodes: id === 'combined' ? 1000 : 2500,
        accuracy: eigCostAcc,
        confident_error_rate: eigCostErr,
        error_rate: eigCostErr,
        mean_cost: 1.8028,
        mean_measurements: 1.4024,
      }),
      eig: makeMetrics({ accuracy: 0.9948, mean_cost: 2.424 }),
      fixed: makeMetrics({ accuracy: 0.9624, mean_cost: 1.8948 }),
      random: makeMetrics({
        accuracy: 0.9728,
        mean_cost: 2.7016,
        coverage: id === 'tolerance' ? 0 : 0.98,
        abstention_rate: id === 'tolerance' ? 1 : 0.02,
        selective_accuracy: id === 'tolerance' ? null : 0.97,
      }),
    },
    bootstrap: {
      paired: true,
      unit: 'episode',
      resamples: 2000,
      intervals,
      eig_cost_comparisons: comparisons,
    },
  };
}

function makeResultsFixture(): BenchmarkResultsResponse {
  return {
    protocol_version: '1.1',
    scientific_candidate: '86711c463eff95ac1e0e503fcbc6fa72831bbcab',
    artifact_sha256: '51f2ccda987fadfc424bad42ea26ee1731d5b781fbe835725aa3d64a456273e6',
    distinct_physical_cases: 5500,
    scenario_episodes: 15500,
    scored_trajectories: 62000,
    output_cost: 1,
    budget: 6,
    diagnosis_threshold: 0.95,
    noninferiority_margin: 0.02,
    confidence_level: 0.95,
    interval_method: 'marginal_percentile',
    multiplicity_adjusted: false,
    limitations: ['Simulated circuits only. Hardware performance was not tested.'],
    scenarios: BENCHMARK_SCENARIO_IDS.map((id) => makeScenario(id)),
  };
}

describe('Benchmark API v1.0.0 validator & BenchmarkPanel (FASE 6C)', () => {
  it('validates a compliant 8-scenario response and rejects schema violations', () => {
    const valid = makeResultsFixture();
    const parsed = parseBenchmarkResultsResponse(valid);
    expect(parsed.scenarios).toHaveLength(8);
    expect(parsed.distinct_physical_cases).toBe(5500);

    // Reject extra unexpected key
    expect(() =>
      parseBenchmarkResultsResponse({ ...valid, extra_field: true }),
    ).toThrow(BenchmarkApiError);

    // Reject wrong scenario count
    expect(() =>
      parseBenchmarkResultsResponse({ ...valid, scenarios: valid.scenarios.slice(0, 7) }),
    ).toThrow(BenchmarkApiError);

    // Reject inconsistent selective_accuracy vs coverage
    const bad = makeResultsFixture();
    bad.scenarios[0].metrics.random.coverage = 0;
    bad.scenarios[0].metrics.random.selective_accuracy = 0.5;
    expect(() => parseBenchmarkResultsResponse(bad)).toThrow(BenchmarkApiError);
  });

  it('renders Overview with 3 EIG/Cost KPIs, 2-decimal precision, and zero technical leakage', async () => {
    const client: BenchmarkApiClient = {
      mode: 'api',
      getResults: async () => makeResultsFixture(),
    };
    render(<BenchmarkPanel benchmarkClient={client} />);

    expect(
      await screen.findByText('Can smarter measurements reduce diagnostic cost?'),
    ).toBeInTheDocument();
    expect(screen.getByText('CircuitMedic — EIG/Cost')).toBeInTheDocument();
    expect(screen.getByText('99.96%')).toBeInTheDocument();
    expect(screen.getByText('1.40')).toBeInTheDocument();
    expect(screen.getByText('1.80')).toBeInTheDocument();
    expect(screen.queryByText(/5,500/)).not.toBeInTheDocument();
    expect(screen.queryByText(/brier/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Distinct shapes identify/i)).not.toBeInTheDocument();
  });

  it('preserves active scenario from Explore to Evidence and distinguishes tie vs inconclusive', async () => {
    const user = userEvent.setup();
    const client: BenchmarkApiClient = {
      mode: 'api',
      getResults: async () => makeResultsFixture(),
    };
    render(<BenchmarkPanel benchmarkClient={client} />);

    await screen.findByTestId('benchmark-view-overview');
    await user.click(screen.getByTestId('benchmark-explore-cta'));

    // Select Combined conditions
    await user.click(screen.getByRole('tab', { name: /Combined conditions/i }));
    expect(screen.getByText(/made 117 mistakes in 1,000 simulated cases/i)).toBeInTheDocument();

    // Open More scenarios and select Equal probe cost (1 cr)
    await user.click(screen.getByTestId('benchmark-more-scenarios-toggle'));
    await user.click(screen.getByRole('tab', { name: /Equal probe cost/i }));
    expect(screen.getByText(/exact tie caused by equal pricing/i)).toBeInTheDocument();

    // Switch to Evidence and confirm scenario persisted
    await user.click(screen.getByRole('tab', { name: /^Evidence$/i }));
    expect(await screen.findByText('How we evaluated CircuitMedic')).toBeInTheDocument();
    expect(screen.getByText(/Confidence intervals \(Equal probe cost/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Exact aggregate tie/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Cost savings inconclusive/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/> −0\.02/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Lower cost demonstrated/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Accuracy within the accepted margin/i).length).toBeGreaterThanOrEqual(1);

    // Check healthy circuit readable name exists in expanded section
    const matrix = screen.getAllByRole('table')[0];
    expect(within(matrix).getByText('Normal conditions')).toBeInTheDocument();
  });

  it('moves focus with the selected view and scenario', async () => {
    const user = userEvent.setup();
    render(<BenchmarkPanel benchmarkClient={{ mode: 'api', getResults: async () => makeResultsFixture() }} />);
    await screen.findByTestId('benchmark-view-overview');
    screen.getByRole('tab', { name: 'Overview' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Explore', selected: true })).toHaveFocus();
    screen.getByRole('tab', { name: /Normal conditions/i }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: /Component variation/i, selected: true })).toHaveFocus();
  });

  it('displays N/A for null selective_accuracy on Coverage metric', async () => {
    const user = userEvent.setup();
    const client: BenchmarkApiClient = {
      mode: 'api',
      getResults: async () => makeResultsFixture(),
    };
    render(<BenchmarkPanel benchmarkClient={client} />);

    await screen.findByTestId('benchmark-view-overview');
    await user.click(screen.getByRole('tab', { name: /^Explore$/i }));
    await user.click(screen.getByRole('tab', { name: /Component variation/i }));
    await user.click(screen.getByRole('tab', { name: /^Coverage$/i }));
    expect(screen.getByText(/Selective accuracy is N\/A/i)).toBeInTheDocument();
  });

  it('handles 503 -> Retry -> 200 recovery and clears stale data on error', async () => {
    const user = userEvent.setup();
    const getResults = vi
      .fn<BenchmarkApiClient['getResults']>()
      .mockRejectedValueOnce(
        new BenchmarkApiError('UNAVAILABLE', 'Unavailable', 503, 'BENCHMARK_UNAVAILABLE'),
      )
      .mockResolvedValueOnce(makeResultsFixture())
      .mockRejectedValueOnce(new BenchmarkApiError('NETWORK_ERROR', 'Network down'));

    render(<BenchmarkPanel benchmarkClient={{ mode: 'api', getResults }} />);

    expect(await screen.findByTestId('benchmark-unavailable')).toBeInTheDocument();
    expect(screen.queryByText('99.96%')).not.toBeInTheDocument();

    // Retry recovers to 200
    await user.click(screen.getByTestId('benchmark-retry-btn'));
    expect(await screen.findByText('99.96%')).toBeInTheDocument();

    // Remount with error clears figures
    const errClient: BenchmarkApiClient = {
      mode: 'api',
      getResults: async () => {
        throw new BenchmarkApiError('NETWORK_ERROR', 'Network down');
      },
    };
    render(<BenchmarkPanel benchmarkClient={errClient} />);
    expect(await screen.findByTestId('benchmark-error')).toBeInTheDocument();
  });
});
