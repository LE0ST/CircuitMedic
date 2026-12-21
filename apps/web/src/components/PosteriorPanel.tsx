import { useState } from 'react';
import type { CatalogResponse, HypothesisId, SessionState } from '../types/api';
import { formatPercent } from '../utils/format';

export interface PosteriorPanelProps {
  catalog: CatalogResponse;
  session: SessionState;
  title?: string;
  showRoundingCaveat?: boolean;
  hideThresholdLine?: boolean;
}

function formatFriendlyPct(probability: number): string {
  if (probability > 0.995) return '>99%';
  if (probability > 0 && probability < 0.005) return '<1%';
  return formatPercent(probability);
}

export function PosteriorPanel({
  catalog,
  session,
  title = 'Possible Faults',
  showRoundingCaveat = true,
  hideThresholdLine = false,
}: PosteriorPanelProps) {
  const [showAllGuided, setShowAllGuided] = useState(false);

  const threshold = catalog.diagnosis_threshold;
  const thresholdPct = Math.max(0, Math.min(100, threshold * 100));

  const ambiguousSet = new Set<HypothesisId>();
  for (const group of session.ambiguity_groups) {
    for (const id of group) {
      ambiguousSet.add(id);
    }
  }

  // Canonical catalog order is strictly preserved (no probability sorting that could leak rank).
  let maxProb = -1;
  for (const h of catalog.hypotheses) {
    const p = session.posterior[h.id];
    if (p > maxProb) {
      maxProb = p;
    }
  }

  const tiedCount = catalog.hypotheses.filter(
    (h) => session.posterior[h.id] > 0 && Math.abs(session.posterior[h.id] - maxProb) < 1e-6,
  ).length;

  const isGuidedCompact = session.mode === 'guided' && !showAllGuided;
  const visibleHypotheses = isGuidedCompact
    ? catalog.hypotheses.filter((h) => h.id === 'H1' || h.id === 'H2')
    : catalog.hypotheses;
  const hiddenZeroCount = catalog.hypotheses.length - visibleHypotheses.length;

  const hasExtremeRounding = visibleHypotheses.some((h) => {
    const p = session.posterior[h.id];
    return p > 0.995 || (p > 0 && p < 0.005);
  });

  return (
    <section className="card" aria-labelledby="posterior-heading">
      <div className="card-title">
        <span id="posterior-heading" className="posterior-head-left">
          {title}
          {ambiguousSet.size >= 2 && (
            <span className="pill pill-investigate">Equally likely</span>
          )}
        </span>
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

      <div className="faults-list" data-testid="posterior-chart">
        {!hideThresholdLine && (
          <div className="posterior-axis-row" aria-hidden="true">
            <div className="posterior-track-axis">
              <span>{thresholdPct <= 18 ? '' : '0%'}</span>
              <span
                className="threshold-axis-label"
                style={{
                  left: `${thresholdPct}%`,
                  transform:
                    thresholdPct >= 78
                      ? 'translateX(-100%)'
                      : thresholdPct <= 22
                        ? 'translateX(0%)'
                        : 'translateX(-50%)',
                }}
                data-testid="threshold-label"
              >
                Threshold {formatPercent(threshold)}
              </span>
              <span>{thresholdPct >= 78 ? '' : '100%'}</span>
            </div>
          </div>
        )}

        {visibleHypotheses.map((hypothesis, idx) => {
          const probability = session.posterior[hypothesis.id];
          const widthPct = Math.max(0, Math.min(100, probability * 100));
          const isAmbiguous = ambiguousSet.has(hypothesis.id);
          const isExcludedGuided = session.mode === 'guided' && probability === 0;
          const isTop = probability > 0 && Math.abs(probability - maxProb) < 1e-6;
          const meetsThreshold = probability >= threshold;
          const isTied = isAmbiguous || (isTop && tiedCount > 1);

          const fillClass = meetsThreshold
            ? 'is-lead'
            : isTied
              ? 'is-tied'
              : probability < 0.05
                ? 'is-low'
                : '';

          return (
            <div
              key={hypothesis.id}
              className={`fault-row ${isExcludedGuided ? 'is-excluded' : ''}`}
              data-hypothesis-row={hypothesis.id}
            >
              <div className="fault-row-head">
                <span className="fault-name">
                  {hypothesis.label}
                  <span className="fault-id-sub mono"> {hypothesis.id}</span>
                </span>
                <span
                  className={`fault-pct mono ${isTied ? 'is-tied-text' : meetsThreshold ? 'is-ok-text' : ''}`}
                  aria-label={`${hypothesis.id} ${hypothesis.label}: ${formatPercent(probability)}`}
                >
                  {formatFriendlyPct(probability)}
                  {isTied && ' · Equally likely'}
                  {!isTied && meetsThreshold && ' · ≥ Threshold'}
                  {isExcludedGuided && ' · Prior 0'}
                </span>
              </div>

              <div className="fault-track" aria-hidden="true">
                {!hideThresholdLine && (
                  <div
                    className="threshold-line"
                    style={{ left: `${thresholdPct}%` }}
                    data-testid={idx === 0 ? 'threshold-line' : undefined}
                  />
                )}
                <div className={`fault-fill ${fillClass}`} style={{ width: `${widthPct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {showRoundingCaveat && hasExtremeRounding && (
        <p className="caveat-note" data-testid="rounding-caveat">
          <strong>About rounded percentages:</strong> <em>&gt;99%</em> and <em>&lt;1%</em> indicate
          very high confidence under the simplified nominal model (exact component values,
          independent Gaussian noise of &plusmn;{Math.round(catalog.noise_sigma_v * 1000)} mV)
          &mdash; <strong>not</strong> absolute certainty on a physical circuit with component
          tolerances.
        </p>
      )}
    </section>
  );
}
