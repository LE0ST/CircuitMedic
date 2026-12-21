import { useState } from 'react';
import type { CatalogResponse, HypothesisId, SessionState } from '../types/api';
import { formatPercent } from '../utils/format';

export interface PosteriorPanelProps {
  catalog: CatalogResponse;
  session: SessionState;
}

export function PosteriorPanel({ catalog, session }: PosteriorPanelProps) {
  const [showAllGuided, setShowAllGuided] = useState(false);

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

  const isGuidedCompact = session.mode === 'guided' && !showAllGuided;
  const tiedAtTop = Object.values(session.posterior).filter((p) => p === maxProb).length > 1;
  const visibleHypotheses = isGuidedCompact
    ? catalog.hypotheses.filter((h) => h.id === 'H1' || h.id === 'H2')
    : catalog.hypotheses;
  const hiddenZeroCount = catalog.hypotheses.length - visibleHypotheses.length;

  return (
    <section className="card card-compact" aria-labelledby="posterior-heading">
      <div className="card-header">
        <div className="posterior-head-left">
          <h2 id="posterior-heading" className="card-title">
            Hypothesis Posterior
          </h2>
          {ambiguousSet.size >= 2 && (
            <span className="badge badge-ambiguous">⇄ Tied</span>
          )}
        </div>
        {session.mode === 'guided' && (
          <button
            type="button"
            className="text-toggle-btn"
            onClick={() => setShowAllGuided((prev) => !prev)}
            data-testid="toggle-all-hypotheses"
            aria-expanded={showAllGuided}
          >
            {showAllGuided ? 'Focus H1 / H2' : `Show all 5 (+${hiddenZeroCount} = 0%)`}
          </button>
        )}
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

        {visibleHypotheses.map((hypothesis, idx) => {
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
                <span className="posterior-id-line">
                  <span className="hypothesis-id mono">{hypothesis.id}</span>
                  <span className="hypothesis-label">{hypothesis.label}</span>
                </span>
                {(meetsThreshold || isAmbiguous || isLeading || isExcludedGuided) && (
                  <div className="hypothesis-badges">
                    {meetsThreshold && <span className="badge badge-ready">≥ Threshold</span>}
                    {!meetsThreshold && isAmbiguous && (
                      <span className="badge badge-ambiguous">Equally likely</span>
                    )}
                    {!meetsThreshold && !isAmbiguous && isLeading && (
                      <span className="badge badge-leading">{tiedAtTop ? 'Equally likely' : 'Leading'}</span>
                    )}
                    {isExcludedGuided && <span className="badge badge-muted">Prior 0</span>}
                  </div>
                )}
              </div>

              <div className="posterior-track" aria-hidden="true">
                <div
                  className="threshold-line"
                  style={{ left: `${thresholdPct}%` }}
                  data-testid={idx === 0 ? 'threshold-line' : undefined}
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
