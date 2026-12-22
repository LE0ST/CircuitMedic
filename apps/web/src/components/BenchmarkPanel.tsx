import { useCallback, useEffect, useState } from 'react';
import { ApiError, type LabApiClient } from '../api/client';
import type { BenchmarkResponse } from '../types/api';

// Keep rare errors visible even when accuracy is close to 100%.
const formatPercent = (value: number) => (value * 100).toFixed(2) + '%';

export interface BenchmarkPanelProps {
  client: LabApiClient;
  connectionModeLabel?: string;
}

const STRATEGIES = [
  {
    name: 'Random',
    tag: 'Baseline',
    desc: 'Picks any affordable unused measurement by chance.',
  },
  {
    name: 'Fixed',
    tag: 'Baseline',
    desc: 'Always follows the same pre-set sequence of measurements.',
  },
  {
    name: 'EIG',
    tag: 'Information gain',
    desc: 'Picks the measurement expected to reduce uncertainty the most.',
  },
  {
    name: 'EIG / Cost',
    tag: 'Cost-aware',
    desc: 'Picks the measurement expected to reduce uncertainty the most per credit spent.',
  },
] as const;

export function BenchmarkPanel({ client, connectionModeLabel }: BenchmarkPanelProps) {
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
    <div className="bench-page" aria-labelledby="benchmark-heading">
      <div className="bench-header">
        <p className="panel-eyebrow">Strategy Evaluation &middot; Benchmark</p>
        <div className="bench-header-row">
          <div>
            <h1 id="benchmark-heading" className="bench-title">
              Comparing diagnostic strategies
            </h1>
            <p className="panel-lead" style={{ marginBottom: 0 }}>
              How do different measurement strategies perform across simulated circuit faults when
              every probe costs credits?
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void loadBenchmark()}
            disabled={loading}
          >
            {loading ? 'Checking…' : 'Refresh'}
          </button>
        </div>
      </div>

      {loading && (
        <div className="card" role="status">
          <p className="empty-state">Checking evaluation availability…</p>
        </div>
      )}

      {!loading && unavailableMessage && (
        <div
          className="bench-status-banner"
          role="status"
          data-testid="benchmark-unavailable"
        >
          <div className="bench-status-icon" aria-hidden="true">
            !
          </div>
          <div>
            <h2>Verified results are currently unavailable</h2>
            <p>
              Refresh to try loading the verified simulation results again.
              Below is how each strategy chooses its next measurement.
            </p>
          </div>
        </div>
      )}

      {!loading && errorMessage && (
        <div className="card card-danger" role="alert">
          <strong>Error loading benchmark:</strong> {errorMessage}
        </div>
      )}

      {!loading && data && (
        <>
          <div className="summary-grid bench-meta-grid">
            <div className="stat-tile">
              <div className="stat-label">Protocol</div>
              <div className="stat-val mono">{data.protocol_version}</div>
            </div>
            <div className="stat-tile">
              <div className="stat-label">Scenario</div>
              <div className="stat-val">{data.scenario}</div>
            </div>
            <div className="stat-tile">
              <div className="stat-label">Episodes</div>
              <div className="stat-val mono">{data.episodes.toLocaleString('en-US')}</div>
            </div>
          </div>

          <div className="card">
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
                        {row.selective_accuracy === null
                          ? 'N/A'
                          : formatPercent(row.selective_accuracy)}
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
          </div>
        </>
      )}

      <div className="strategy-grid">
        {STRATEGIES.map((s) => (
          <article className="strategy-card" key={s.name}>
            <h3>
              {s.name} <span className="strategy-tag">{s.tag}</span>
            </h3>
            <p>{s.desc}</p>
          </article>
        ))}
      </div>

      <details className="tech-details">
        <summary>Technical details</summary>
        <div className="tech-body">
          <dl>
            <dt>Endpoint</dt>
            <dd>/api/v1/benchmark</dd>
            <dt>Status</dt>
            <dd>
              {unavailableMessage
                ? 'HTTP 503 BENCHMARK_UNAVAILABLE'
                : data
                  ? `HTTP 200 (${data.protocol_version})`
                  : errorMessage
                    ? 'Request error'
                    : 'Loading'}
            </dd>
            {unavailableMessage && (
              <>
                <dt>Server detail</dt>
                <dd>{unavailableMessage}</dd>
              </>
            )}
            <dt>Policies</dt>
            <dd>random, fixed, eig, eig_cost (identical stopping conditions)</dd>
            {connectionModeLabel && (
              <>
                <dt>Connection mode</dt>
                <dd>{connectionModeLabel}</dd>
              </>
            )}
            <dt>Guarantee</dt>
            <dd>Zero fabricated metrics or placeholder plots shown in primary view.</dd>
          </dl>
        </div>
      </details>
    </div>
  );
}
