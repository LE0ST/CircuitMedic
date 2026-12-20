import { useCallback, useEffect, useState } from 'react';
import { ApiError, type LabApiClient } from '../api/client';
import type { BenchmarkResponse } from '../types/api';
import { formatPercent } from '../utils/format';

export interface BenchmarkPanelProps {
  client: LabApiClient;
}

export function BenchmarkPanel({ client }: BenchmarkPanelProps) {
  const [data, setData] = useState<BenchmarkResponse | null>(null);
  const [unavailableMessage, setUnavailableMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadBenchmark = useCallback(async () => {
    setLoading(true);
    setUnavailableMessage(null);
    setErrorMessage(null);
    try {
      const response = await client.getBenchmark();
      setData(response);
    } catch (err) {
      setData(null);
      if (err instanceof ApiError && err.status === 503 && err.code === 'BENCHMARK_UNAVAILABLE') {
        setUnavailableMessage(err.message);
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Failed to fetch benchmark status.');
      }
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void loadBenchmark();
  }, [loadBenchmark]);

  return (
    <section className="card" aria-labelledby="benchmark-heading">
      <div className="card-header">
        <div>
          <h2 id="benchmark-heading" className="card-title">
            Policy Evaluation Benchmark
          </h2>
          <p className="card-subtitle">
            Compares Random, Fixed, EIG, and EIG/Cost under identical stopping conditions. No
            fabricated metrics are shown.
          </p>
        </div>
        <button type="button" className="btn btn-outline" onClick={() => void loadBenchmark()} disabled={loading}>
          {loading ? 'Checking…' : 'Refresh'}
        </button>
      </div>

      {loading && <p className="empty-state">Loading benchmark endpoint (/api/v1/benchmark)…</p>}

      {!loading && unavailableMessage && (
        <div className="callout callout-neutral" role="status" data-testid="benchmark-unavailable">
          <h3>Benchmark Unavailable (HTTP 503 · BENCHMARK_UNAVAILABLE)</h3>
          <p>{unavailableMessage}</p>
          <p className="muted-note">
            Planned P0 evaluation compares four baselines under Freeze B before reporting final
            metrics: <code>random</code>, <code>fixed</code>, <code>eig</code>, and{' '}
            <code>eig_cost</code>.
          </p>
        </div>
      )}

      {!loading && errorMessage && (
        <div className="warning-banner warning-negative" role="alert">
          <strong>Error loading benchmark:</strong> {errorMessage}
        </div>
      )}

      {!loading && data && (
        <>
          <div className="spec-strip benchmark-meta">
            <div className="spec-item">
              <span className="spec-label">Protocol</span>
              <span className="spec-value mono">{data.protocol_version}</span>
            </div>
            <div className="spec-item">
              <span className="spec-label">Scenario</span>
              <span className="spec-value">{data.scenario}</span>
            </div>
            <div className="spec-item">
              <span className="spec-label">Episodes</span>
              <span className="spec-value mono">{data.episodes.toLocaleString('en-US')}</span>
            </div>
          </div>

          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Policy</th>
                  <th scope="col">Accuracy</th>
                  <th scope="col">Selective Acc.</th>
                  <th scope="col">Coverage</th>
                  <th scope="col">Conf. Error</th>
                  <th scope="col">Abstention</th>
                  <th scope="col">Ambiguity</th>
                  <th scope="col">Mean Cost</th>
                  <th scope="col">Mean Meas.</th>
                  <th scope="col">Brier</th>
                  <th scope="col">p50 / p95 (ms)</th>
                </tr>
              </thead>
              <tbody>
                {data.policies.map((row) => (
                  <tr key={row.policy}>
                    <td className="mono">
                      <strong>{row.policy}</strong>
                    </td>
                    <td className="mono">{formatPercent(row.accuracy)}</td>
                    <td className="mono">
                      {row.selective_accuracy === null ? 'N/A' : formatPercent(row.selective_accuracy)}
                    </td>
                    <td className="mono">{formatPercent(row.coverage)}</td>
                    <td className="mono">{formatPercent(row.confident_error_rate)}</td>
                    <td className="mono">{formatPercent(row.abstention_rate)}</td>
                    <td className="mono">{formatPercent(row.ambiguity_rate)}</td>
                    <td className="mono">{row.mean_cost.toFixed(2)}</td>
                    <td className="mono">{row.mean_measurements.toFixed(2)}</td>
                    <td className="mono">{row.brier_score.toFixed(4)}</td>
                    <td className="mono">
                      {row.latency_p50_ms.toFixed(2)} / {row.latency_p95_ms.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
