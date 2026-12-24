// FASE 6C — Calm, ~10-second Overview view.
// Strictly excludes CIs, Brier score, latencies, gates, hashes, and multi-scenario counts.
// LicenseRef-MITNC-1.1

import type { BenchmarkResultsResponse, BenchmarkScenario } from '../../types/benchmark';
import {
  POLICY_DISPLAY_ORDER,
  POLICY_META,
  fmtFixed,
  fmtInt,
  fmtPct2,
} from './benchmarkMeta';
import { HorizontalBarList, PolicyMarkerSvg, type BarDatum } from './BenchmarkPrimitives';

export interface OverviewViewProps {
  data: BenchmarkResultsResponse;
  primary: BenchmarkScenario;
  onExplore: () => void;
}

export function OverviewView({ data, primary, onExplore }: OverviewViewProps) {
  const ec = primary.metrics.eig_cost;
  const rand = primary.metrics.random;
  const eig = primary.metrics.eig;

  const correctCount = Math.round(ec.accuracy * primary.episodes);
  const maxCost = Math.max(...POLICY_DISPLAY_ORDER.map((pk) => primary.metrics[pk].mean_cost), 1);

  const orderedByCost = [...POLICY_DISPLAY_ORDER].sort(
    (a, b) => primary.metrics[a].mean_cost - primary.metrics[b].mean_cost,
  );

  const costRows: BarDatum[] = orderedByCost.map((pk) => {
    const cost = primary.metrics[pk].mean_cost;
    return {
      policy: pk,
      ratio: cost / maxCost,
      valueText: `${fmtFixed(cost, 2)} cr`,
      emphasize: pk === 'eig_cost',
    };
  });

  const savedVsRandom = rand.mean_cost - ec.mean_cost;
  const pctSavedVsRandom = rand.mean_cost > 0 ? (savedVsRandom / rand.mean_cost) * 100 : 0;
  const savedVsEig = eig.mean_cost - ec.mean_cost;
  const pctSavedVsEig = eig.mean_cost > 0 ? (savedVsEig / eig.mean_cost) * 100 : 0;

  return (
    <div className="bm-view bm-overview" data-testid="benchmark-view-overview">
      <header className="bm-overview-hero">
        <p className="bm-eyebrow">Simulated benchmark &middot; Normal conditions</p>
        <h1 id="benchmark-heading" className="bm-hero-title">
          Can smarter measurements reduce diagnostic cost?
        </h1>
        <p className="bm-hero-subtitle">
          Every measurement costs credits. We tested four strategies on{' '}
          {fmtInt(primary.episodes)} simulated circuits to find out which one makes better use of
          that budget.
        </p>
      </header>

      <section
        className="bm-kpi-section"
        aria-label="CircuitMedic EIG/Cost headline results under normal conditions"
      >
        <div className="bm-kpi-caption">
          <span className="bm-kpi-owner">CircuitMedic &mdash; EIG/Cost</span>
          <span className="bm-kpi-context">
            ±{Math.round(primary.tolerance * 100)}% component tolerance &middot;{' '}
            {Math.round(primary.generation_sigma_v * 1000)} mV noise
          </span>
        </div>
        <div className="bm-kpi-strip">
          <div className="bm-kpi-item">
            <span className="bm-kpi-label">Accuracy</span>
            <strong className="bm-kpi-value mono bm-kpi-value--accent">
              {fmtPct2(ec.accuracy)}
            </strong>
            <span className="bm-kpi-sub">
              {fmtInt(correctCount)} of {fmtInt(primary.episodes)} correct
            </span>
          </div>
          <div className="bm-kpi-item">
            <span className="bm-kpi-label">Mean measurements</span>
            <strong className="bm-kpi-value mono">{fmtFixed(ec.mean_measurements, 2)}</strong>
            <span className="bm-kpi-sub">probes per circuit</span>
          </div>
          <div className="bm-kpi-item">
            <span className="bm-kpi-label">Mean credits</span>
            <strong className="bm-kpi-value mono">{fmtFixed(ec.mean_cost, 2)}</strong>
            <span className="bm-kpi-sub">of {data.budget}-credit budget</span>
          </div>
        </div>
      </section>

      <section className="bm-main-chart-block" aria-labelledby="overview-chart-title">
        <div className="bm-chart-header">
          <h2 id="overview-chart-title" className="bm-section-title-sm">
            Average credits spent per circuit
          </h2>
          <p className="bm-chart-caption">Lower is better.</p>
        </div>

        <HorizontalBarList
          rows={costRows}
          ariaLabel="Average credits spent per circuit across four strategies"
          valueColumnLabel="Mean cost"
        />

        <p className="bm-savings-note">
          Under normal simulated conditions, <strong>EIG / Cost</strong> used{' '}
          <strong className="mono">{Math.round(pctSavedVsRandom)}%</strong> fewer credits than
          Random (<span className="mono">{fmtFixed(savedVsRandom, 2)} cr</span> saved per circuit)
          and <strong className="mono">{Math.round(pctSavedVsEig)}%</strong> fewer than EIG (
          <span className="mono">{fmtFixed(savedVsEig, 2)} cr</span> saved).
        </p>
      </section>

      <details className="bm-accordion">
        <summary className="bm-accordion-summary">
          <span>How do the four strategies work?</span>
          <span className="bm-accordion-hint">What is EIG/Cost?</span>
        </summary>
        <div className="bm-accordion-body">
          <ul className="bm-strategy-defs">
            {POLICY_DISPLAY_ORDER.map((pk) => {
              const meta = POLICY_META[pk];
              return (
                <li key={pk} className="bm-strategy-def-item">
                  <div className="bm-strategy-def-head">
                    <PolicyMarkerSvg policy={pk} size={12} />
                    <strong>{meta.label}</strong>
                    <span className="bm-strategy-def-tag">{meta.roleTag}</span>
                  </div>
                  <p>{meta.description}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </details>

      <footer className="bm-overview-footer">
        <p className="bm-quiet-note">
          Headline figures reflect simulated circuits under normal conditions. Accuracy drops when
          component variation and measurement noise increase.
        </p>
        <button
          type="button"
          className="bm-cta-btn"
          onClick={onExplore}
          data-testid="benchmark-explore-cta"
        >
          <span>Explore different conditions</span>
          <span aria-hidden="true">&rarr;</span>
        </button>
      </footer>
    </div>
  );
}
