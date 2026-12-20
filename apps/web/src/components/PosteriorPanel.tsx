import type { CatalogResponse, HypothesisId, SessionState } from '../types/api';
import { formatPercent } from '../utils/format';

export interface PosteriorPanelProps {
  catalog: CatalogResponse;
  session: SessionState;
}

export function PosteriorPanel({ catalog, session }: PosteriorPanelProps) {
  const threshold = catalog.diagnosis_threshold;
  const thresholdPct = Math.max(0, Math.min(100, threshold * 100));

  const ambiguousSet = new Set<HypothesisId>();
  for (const group of session.ambiguity_groups) {
    for (const id of group) {
      ambiguousSet.add(id);
    }
  }

  let maxProb = -1;
  for (const h of catalog.hypotheses) {
    const p = session.posterior[h.id];
    if (p > maxProb) {
      maxProb = p;
    }
  }

  return (
    <section className="card" aria-labelledby="posterior-heading">
      <div className="card-header">
        <div>
          <h2 id="posterior-heading" className="card-title">
            Hypothesis Posterior
          </h2>
          <p className="card-subtitle">
            Nominal Bayesian belief across H0–H4 with catalog diagnosis threshold at{' '}
            <strong className="mono">{formatPercent(threshold)}</strong>.
          </p>
        </div>
      </div>

      <div className="posterior-list" data-testid="posterior-chart">
        <div className="posterior-axis-row" aria-hidden="true">
          <div className="posterior-label-spacer" />
          <div className="posterior-track-axis">
            <span>0%</span>
            <span
              className="threshold-axis-label"
              style={{ left: `${thresholdPct}%` }}
              data-testid="threshold-label"
            >
              Threshold {formatPercent(threshold)}
            </span>
            <span>100%</span>
          </div>
          <div className="posterior-pct-spacer" />
        </div>

        {catalog.hypotheses.map((hypothesis) => {
          const probability = session.posterior[hypothesis.id];
          const widthPct = Math.max(0, Math.min(100, probability * 100));
          const isAmbiguous = ambiguousSet.has(hypothesis.id);
          const isExcludedGuided = session.mode === 'guided' && probability === 0;
          const isLeading = probability > 0 && probability === maxProb;
          const meetsThreshold = probability >= threshold;

          return (
            <div
              key={hypothesis.id}
              className={`posterior-row ${isAmbiguous ? 'is-ambiguous' : ''} ${isExcludedGuided ? 'is-excluded' : ''}`}
              data-hypothesis-row={hypothesis.id}
            >
              <div className="posterior-meta">
                <span className="hypothesis-id mono">{hypothesis.id}</span>
                <span className="hypothesis-label">{hypothesis.label}</span>
                <div className="hypothesis-badges">
                  {meetsThreshold && <span className="badge badge-ready">≥ Threshold</span>}
                  {!meetsThreshold && isAmbiguous && (
                    <span className="badge badge-ambiguous">⇄ Nominal equivalence</span>
                  )}
                  {!meetsThreshold && !isAmbiguous && isLeading && (
                    <span className="badge badge-leading">Leading</span>
                  )}
                  {isExcludedGuided && <span className="badge badge-muted">Prior = 0 (Guided)</span>}
                </div>
              </div>

              <div className="posterior-track" aria-hidden="true">
                <div
                  className="threshold-line"
                  style={{ left: `${thresholdPct}%` }}
                  data-testid={hypothesis.id === 'H0' ? 'threshold-line' : undefined}
                />
                <div
                  className={`posterior-bar ${meetsThreshold ? 'bar-ready' : isAmbiguous ? 'bar-ambiguous' : 'bar-default'}`}
                  style={{ width: `${widthPct}%` }}
                />
              </div>

              <div
                className="posterior-pct mono"
                aria-label={`${hypothesis.id} ${hypothesis.label}: ${formatPercent(probability)}`}
              >
                {formatPercent(probability)}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
