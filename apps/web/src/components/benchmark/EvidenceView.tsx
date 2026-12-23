// FASE 6C — Progressive-disclosure Scientific Evidence view.
// Zero raw JSON property names, exact strict > 0 and > -0.02 criteria, exact server flags.
// LicenseRef-MITNC-1.0

import type { BenchmarkResultsResponse, BenchmarkScenarioId } from '../../types/benchmark';
import {
  BENCHMARK_HYPOTHESIS_KEYS,
} from '../../types/benchmark';
import {
  CIRCUIT_CONDITION_LABELS,
  COMPARATOR_ORDER,
  EXTRA_SCENARIO_IDS,
  POLICY_DISPLAY_ORDER,
  POLICY_META,
  PRIMARY_CONDITION_IDS,
  SCENARIO_META,
  fmtFixed,
  fmtInt,
  fmtPct2,
  isExactZeroTie,
} from './benchmarkMeta';
import {
  BrierScoreSvg,
  ForestPlotSvg,
  PolicyMarkerSvg,
  TradeoffScatterSvg,
} from './BenchmarkPrimitives';
import { ScrollableTable } from './ScrollableTable';

export interface EvidenceViewProps {
  data: BenchmarkResultsResponse;
  activeScenarioId: BenchmarkScenarioId;
  onSelectScenario: (id: BenchmarkScenarioId) => void;
}

export function EvidenceView({
  data,
  activeScenarioId,
  onSelectScenario,
}: EvidenceViewProps) {
  const byId = new Map(data.scenarios.map((s) => [s.scenario, s]));
  const scenario = byId.get(activeScenarioId) ?? data.scenarios[0];
  const confPct = Math.round(data.confidence_level * 100);
  const niPp = (data.noninferiority_margin * 100).toFixed(2);

  let confirmPass = 0;
  let confirmTotal = 0;
  let secPass = 0;
  let secTotal = 0;
  const nonMetList: string[] = [];

  for (const s of data.scenarios) {
    for (const ck of COMPARATOR_ORDER) {
      const comp = s.bootstrap.eig_cost_comparisons[ck];
      if (s.confirmatory) {
        confirmTotal += 1;
        if (comp.joint) confirmPass += 1;
      } else {
        secTotal += 1;
        if (comp.joint) secPass += 1;
      }
      if (!comp.joint) {
        const label = isExactZeroTie(comp)
          ? 'exact aggregate tie'
          : !comp.cost_superiority
            ? 'cost savings inconclusive'
            : 'margin not demonstrated';
        nonMetList.push(`${SCENARIO_META[s.scenario].shortTitle} vs ${POLICY_META[ck].label} (${label})`);
      }
    }
  }

  return (
    <div className="bm-view bm-evidence" data-testid="benchmark-view-evidence">
      <header className="bm-evidence-header">
        <h1 id="benchmark-heading" className="bm-hero-title bm-hero-title--sm">
          How we evaluated CircuitMedic
        </h1>
        <p className="bm-hero-subtitle">
          Explore the methodology, statistical comparisons and limitations behind the results.
        </p>
      </header>

      <div className="bm-ev-scenario-bar" role="tablist" aria-label="Evidence scenario selector">
        {[...PRIMARY_CONDITION_IDS, ...EXTRA_SCENARIO_IDS].map((id) => {
          const s = byId.get(id);
          if (!s) return null;
          const selected = activeScenarioId === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`bm-ev-chip${selected ? ' is-selected' : ''}`}
              onClick={() => onSelectScenario(id)}
            >
              {SCENARIO_META[id].shortTitle}
            </button>
          );
        })}
      </div>

      {/* Block 1: Strategy comparisons (Open) */}
      <section className="bm-ev-block" aria-labelledby="ev-comparisons-heading">
        <div className="bm-ev-block-head">
          <div>
            <h2 id="ev-comparisons-heading" className="bm-section-title-sm">
              Strategy comparisons
            </h2>
            <p className="bm-chart-caption">
              {confirmPass}/{confirmTotal} confirmatory and {secPass}/{secTotal} secondary paired
              comparisons met both criteria across {confirmTotal + secTotal} total comparisons.
            </p>
          </div>
          <div className="bm-legend-chips" aria-label="Comparison legend">
            <span className="bm-gate-chip bm-gate-chip--pass">Lower cost &amp; accepted accuracy</span>
            <span className="bm-gate-chip bm-gate-chip--inconclusive">Cost savings inconclusive</span>
            <span className="bm-gate-chip bm-gate-chip--tie">Exact aggregate tie</span>
          </div>
        </div>

        <ScrollableTable label="Paired comparison matrix across eight scenarios">
          <table className="bm-table bm-matrix-table">
            <thead>
              <tr>
                <th scope="col">Scenario</th>
                <th scope="col" className="bm-role-col">Role</th>
                <th scope="col" className="bm-col-center">vs. Random</th>
                <th scope="col" className="bm-col-center">vs. Fixed</th>
                <th scope="col" className="bm-col-center">vs. EIG</th>
                <th scope="col" className="bm-col-num">Cases</th>
              </tr>
            </thead>
            <tbody>
              {data.scenarios.map((s) => {
                const isActive = s.scenario === scenario.scenario;
                return (
                  <tr
                    key={s.scenario}
                    className={isActive ? 'is-active-row' : undefined}
                    onClick={() => onSelectScenario(s.scenario)}
                  >
                    <td>
                      <button
                        type="button"
                        className="bm-row-btn"
                        onClick={() => onSelectScenario(s.scenario)}
                      >
                        {SCENARIO_META[s.scenario].title}
                      </button>
                      <span
                        className={`bm-role-chip bm-role-chip--inline ${s.confirmatory ? 'bm-role-chip--ok' : 'bm-role-chip--muted'}`}
                      >
                        {s.confirmatory ? 'Confirmatory' : 'Secondary'}
                      </span>
                      {s.reuses_primary_cases_and_noise && (
                        <span className="bm-inline-tag">Reuses normal cases</span>
                      )}
                    </td>
                    <td className="bm-role-col">
                      <span
                        className={`bm-role-chip ${s.confirmatory ? 'bm-role-chip--ok' : 'bm-role-chip--muted'}`}
                      >
                        {s.confirmatory ? 'Confirmatory' : 'Secondary'}
                      </span>
                    </td>
                    {COMPARATOR_ORDER.map((ck) => {
                      const comp = s.bootstrap.eig_cost_comparisons[ck];
                      const tie = isExactZeroTie(comp);
                      const cls = comp.joint
                        ? 'bm-gate-chip--pass'
                        : tie
                          ? 'bm-gate-chip--tie'
                          : 'bm-gate-chip--inconclusive';
                      const text = comp.joint
                        ? 'Both met'
                        : tie
                          ? 'Exact aggregate tie'
                          : !comp.cost_superiority
                            ? 'Cost savings inconclusive'
                            : 'Margin not demonstrated';
                      return (
                        <td key={ck} className="bm-col-center">
                          <span className={`bm-gate-chip ${cls}`}>{text}</span>
                        </td>
                      );
                    })}
                    <td className="bm-col-num mono">{fmtInt(s.episodes)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ScrollableTable>

        {nonMetList.length > 0 && (
          <p className="bm-quiet-note bm-mt-sm">
            <strong>Comparisons without lower cost demonstrated ({nonMetList.length}):</strong>{' '}
            {nonMetList.join(' · ')}.
          </p>
        )}

        <div className="bm-scatter-section">
          <div className="bm-chart-header">
            <h3 className="bm-sub-heading">
              Accuracy vs. mean cost trade-off ({SCENARIO_META[scenario.scenario].shortTitle})
            </h3>
          </div>
          <TradeoffScatterSvg scenario={scenario} />
        </div>
      </section>

      {/* Block 2: Confidence intervals (Open) */}
      <section className="bm-ev-block" aria-labelledby="ev-ci-heading">
        <div className="bm-ev-block-head">
          <div>
            <h2 id="ev-ci-heading" className="bm-section-title-sm">
              Confidence intervals ({SCENARIO_META[scenario.scenario].title})
            </h2>
            <p className="bm-chart-caption">
              Paired {confPct}% whole-episode bootstrap intervals ({fmtInt(scenario.bootstrap.resamples)}{' '}
              resamples). Marginally computed without multiplicity adjustment.
            </p>
          </div>
        </div>

        <div className="bm-forest-grid">
          <div className="bm-forest-panel">
            <h3 className="bm-sub-heading">Credit savings (Comparator − EIG / Cost)</h3>
            <p className="bm-chart-caption">
              Lower cost is demonstrated when the lower bound is strictly <strong>&gt; 0</strong>{' '}
              credits.
            </p>
            <div className="bm-forest-chart">
              <ForestPlotSvg
                scenario={scenario}
                kind="savings"
                noninferiorityMargin={data.noninferiority_margin}
              />
            </div>
          </div>

          <div className="bm-forest-panel">
            <h3 className="bm-sub-heading">Accuracy difference (EIG / Cost − Comparator)</h3>
            <p className="bm-chart-caption">
              Accuracy is within the accepted margin when the lower bound is strictly{' '}
              <strong>&gt; −{data.noninferiority_margin.toFixed(2)}</strong> (&gt; −{niPp} percentage
              points).
            </p>
            <div className="bm-forest-chart">
              <ForestPlotSvg
                scenario={scenario}
                kind="accuracy"
                noninferiorityMargin={data.noninferiority_margin}
              />
            </div>
          </div>
        </div>

        <p className="bm-quiet-note bm-mt-sm">
          An inconclusive result alone does not prove inferiority. Marginal confidence intervals
          should not be subtracted to compare policies.
        </p>
      </section>

      {/* Block 3: Results by circuit condition */}
      <details className="bm-accordion">
        <summary className="bm-accordion-summary">
          <span>Results by circuit condition</span>
          <span className="bm-accordion-hint">{SCENARIO_META[scenario.scenario].shortTitle}</span>
        </summary>
        <div className="bm-accordion-body">
          <ScrollableTable label="Results by circuit condition">
            <table className="bm-table">
              <thead>
                <tr>
                  <th scope="col">Circuit condition</th>
                  <th scope="col" className="bm-col-num">Cases</th>
                  {POLICY_DISPLAY_ORDER.map((pk) => (
                    <th key={pk} scope="col" className="bm-col-num">
                      <span className="bm-th-inline">
                        <PolicyMarkerSvg policy={pk} size={10} />
                        {POLICY_META[pk].shortLabel}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {BENCHMARK_HYPOTHESIS_KEYS.map((h) => {
                  const info = CIRCUIT_CONDITION_LABELS[h];
                  return (
                    <tr key={h}>
                      <td>
                        <strong>{info.name}</strong>{' '}
                        <span className="bm-muted-code">({info.code})</span>
                      </td>
                      <td className="bm-col-num mono">
                        {fmtInt(scenario.metrics.eig_cost.by_hypothesis[h].episodes)}
                      </td>
                      {POLICY_DISPLAY_ORDER.map((pk) => {
                        const sub = scenario.metrics[pk].by_hypothesis[h];
                        return (
                          <td key={pk} className="bm-col-num">
                            <span className="mono">{fmtPct2(sub.accuracy)}</span>
                            <span className="bm-cell-sub mono">
                              Cov {fmtPct2(sub.coverage)} &middot; Abst {fmtPct2(sub.abstention_rate)}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollableTable>
          <p className="bm-quiet-note bm-mt-sm">
            No confidence intervals are available at the subgroup level.
          </p>
        </div>
      </details>

      {/* Block 4: Calibration and performance */}
      <details className="bm-accordion">
        <summary className="bm-accordion-summary">
          <span>Calibration and performance</span>
          <span className="bm-accordion-hint">Brier score &amp; controller timing</span>
        </summary>
        <div className="bm-accordion-body">
          <div className="bm-calibration-grid">
            <div>
              <h3 className="bm-sub-heading">Brier score ({confPct}% CI)</h3>
              <p className="bm-chart-caption">
                Measures how closely predicted probabilities match actual outcomes; 0 is ideal,
                lower is better.
              </p>
              <BrierScoreSvg scenario={scenario} />
            </div>

            <div>
              <h3 className="bm-sub-heading">Warm controller timing (milliseconds)</h3>
              <p className="bm-chart-caption">
                Median (p50) and 95th percentile (p95) per controller step.
              </p>
              <ScrollableTable label="Warm controller timing table">
                <table className="bm-table bm-table--compact">
                  <thead>
                    <tr>
                      <th scope="col">Strategy</th>
                      <th scope="col" className="bm-col-num">Total p50</th>
                      <th scope="col" className="bm-col-num">Total p95</th>
                      <th scope="col" className="bm-col-num">Stop p50</th>
                      <th scope="col" className="bm-col-num">Stop p95</th>
                      <th scope="col" className="bm-col-num">Select p50</th>
                      <th scope="col" className="bm-col-num">Select p95</th>
                    </tr>
                  </thead>
                  <tbody>
                    {POLICY_DISPLAY_ORDER.map((pk) => {
                      const m = scenario.metrics[pk];
                      return (
                        <tr key={pk}>
                          <td>
                            <span className="bm-th-inline">
                              <PolicyMarkerSvg policy={pk} size={10} />
                              {POLICY_META[pk].shortLabel}
                            </span>
                          </td>
                          <td className="bm-col-num mono">{fmtFixed(m.latency_p50_ms, 3)}</td>
                          <td className="bm-col-num mono">{fmtFixed(m.latency_p95_ms, 3)}</td>
                          <td className="bm-col-num mono">{fmtFixed(m.shared_stop_p50_ms, 3)}</td>
                          <td className="bm-col-num mono">{fmtFixed(m.shared_stop_p95_ms, 3)}</td>
                          <td className="bm-col-num mono">{fmtFixed(m.selection_p50_ms, 4)}</td>
                          <td className="bm-col-num mono">{fmtFixed(m.selection_p95_ms, 4)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </ScrollableTable>
              <p className="bm-quiet-note bm-mt-sm">
                In-process controller timing on warmed runs — not web request latency. Probe
                selection excludes final stop checks. Percentiles cannot be added together.
              </p>
            </div>
          </div>
        </div>
      </details>

      {/* Block 5: Experimental methodology */}
      <details className="bm-accordion">
        <summary className="bm-accordion-summary">
          <span>Experimental methodology</span>
          <span className="bm-accordion-hint">Scale, rules &amp; decision criteria</span>
        </summary>
        <div className="bm-accordion-body">
          <div className="bm-method-grid">
            <div className="bm-method-item">
              <strong>Evaluation scale</strong>
              <p>
                {fmtInt(data.distinct_physical_cases)} distinct simulated physical circuits
                evaluated across {fmtInt(data.scenario_episodes)} scenario-episodes and{' '}
                {fmtInt(data.scored_trajectories)} scored strategy trajectories (warmups excluded).
              </p>
            </div>
            <div className="bm-method-item">
              <strong>Confirmatory vs. secondary</strong>
              <p>
                Only Normal conditions is confirmatory. The four sensitivity scenarios reuse the
                exact Normal-condition circuits and standardized noise draws under changed noise
                scale or internal probe price.
              </p>
            </div>
            <div className="bm-method-item">
              <strong>Budget &amp; stopping rule</strong>
              <p>
                Each episode grants {data.budget} credits (output probes cost {data.output_cost}{' '}
                credit) and stops when the top hypothesis reaches the{' '}
                {data.diagnosis_threshold.toFixed(2)} threshold or the budget ends. That threshold
                is a stopping rule, not an accuracy guarantee.
              </p>
            </div>
            <div className="bm-method-item">
              <strong>Decision criteria</strong>
              <p>
                Using {fmtInt(scenario.bootstrap.resamples)} paired whole-episode bootstrap
                resamples ({confPct}% marginal percentile intervals, unadjusted for multiplicity),
                lower cost requires a lower bound strictly <strong>&gt; 0</strong> credits, and
                noninferiority requires a lower bound strictly{' '}
                <strong>&gt; −{data.noninferiority_margin.toFixed(2)}</strong> (&gt; −{niPp}{' '}
                percentage points).
              </p>
            </div>
          </div>
        </div>
      </details>

      {/* Block 6: Limitations */}
      <details className="bm-accordion">
        <summary className="bm-accordion-summary">
          <span>Limitations</span>
          <span className="bm-accordion-hint">Scope &amp; known constraints</span>
        </summary>
        <div className="bm-accordion-body">
          <ul className="bm-limitations-list">
            {data.limitations.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
            <li>
              No physical hardware validation, student learning studies, or individual diagnostic
              trajectories are retained.
            </li>
          </ul>
        </div>
      </details>

      {/* Block 7: Scientific provenance */}
      <details className="bm-accordion">
        <summary className="bm-accordion-summary">
          <span>Scientific provenance</span>
          <span className="bm-accordion-hint">Protocol {data.protocol_version}</span>
        </summary>
        <div className="bm-accordion-body">
          <dl className="bm-prov-list">
            <div>
              <dt>Protocol version</dt>
              <dd className="mono">{data.protocol_version}</dd>
            </div>
            <div>
              <dt>Scientific candidate</dt>
              <dd className="mono bm-wrap">{data.scientific_candidate}</dd>
            </div>
            <div>
              <dt>Verified artifact SHA-256</dt>
              <dd className="mono bm-wrap">{data.artifact_sha256}</dd>
            </div>
            <div>
              <dt>Interval method</dt>
              <dd>Marginal percentile</dd>
            </div>
            <div>
              <dt>Multiplicity adjustment</dt>
              <dd>None (marginal intervals)</dd>
            </div>
          </dl>
        </div>
      </details>
    </div>
  );
}
