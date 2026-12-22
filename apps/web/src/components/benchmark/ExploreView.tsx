// FASE 6C — Calm, single-chart interactive Explore view.
// One main visualization at a time, zero pseudo-temporal lines, exact dynamic values.
// LicenseRef-MITNC-1.0

import { useEffect, useRef, useState } from 'react';
import type {
  BenchmarkResultsResponse,
  BenchmarkScenario,
  BenchmarkScenarioId,
} from '../../types/benchmark';
import {
  EXTRA_SCENARIO_IDS,
  POLICY_DISPLAY_ORDER,
  POLICY_META,
  PRIMARY_CONDITION_IDS,
  SCENARIO_META,
  fmtFixed,
  fmtInt,
  fmtMv,
  fmtPct2,
  fmtTol,
  type ExploreMetricId,
} from './benchmarkMeta';
import { HorizontalBarList, type BarDatum } from './BenchmarkPrimitives';

const METRIC_TABS: Array<{ id: ExploreMetricId; label: string; caption: string }> = [
  {
    id: 'accuracy',
    label: 'Accuracy',
    caption: 'Share of simulated cases diagnosed correctly. Higher is better.',
  },
  {
    id: 'mean_cost',
    label: 'Mean cost',
    caption: 'Average credits spent per circuit. Lower is better.',
  },
  {
    id: 'mean_measurements',
    label: 'Measurements',
    caption: 'Average number of probes taken per circuit. Lower is better.',
  },
  {
    id: 'coverage',
    label: 'Coverage',
    caption: 'Share of cases answered rather than abstained. Shown with abstention rate.',
  },
  {
    id: 'confident_errors',
    label: 'High-confidence errors',
    caption: 'Incorrect diagnoses that met the stopping threshold. Lower is better.',
  },
];

function buildContextCopy(
  scenario: BenchmarkScenario,
  data: BenchmarkResultsResponse,
): { tone: 'neutral' | 'caution'; text: string; secondary?: string } {
  const ec = scenario.metrics.eig_cost;
  const eps = fmtInt(scenario.episodes);
  const mistakes = Math.round(ec.confident_error_rate * scenario.episodes);

  if (scenario.scenario === 'primary') {
    return {
      tone: 'neutral',
      text: `Under normal simulated conditions (${fmtTol(scenario.tolerance)} tolerance, ${fmtMv(scenario.generation_sigma_v)} noise), CircuitMedic (EIG/Cost) reached ${fmtPct2(ec.accuracy)} accuracy in ${fmtFixed(ec.mean_cost, 2)} credits on average.`,
      secondary:
        mistakes > 0
          ? `${fmtInt(mistakes)} confident error occurred in ${eps} simulated cases.`
          : undefined,
    };
  }

  if (scenario.scenario === 'tolerance') {
    return {
      tone: 'caution',
      text: `When component variation doubles to ${fmtTol(scenario.tolerance)}, accuracy dropped to ${fmtPct2(ec.accuracy)}. CircuitMedic made ${fmtInt(mistakes)} mistakes in ${eps} simulated cases while averaging ${fmtFixed(ec.mean_cost, 2)} credits.`,
      secondary:
        'The diagnostic model ignores correlation introduced by shared component tolerances.',
    };
  }

  if (scenario.scenario === 'noise') {
    const negRandom = scenario.metrics.random.negative_readings;
    const negNote =
      negRandom > 0
        ? ` Signed negative readings occurred ${fmtInt(negRandom)} times under Random.`
        : '';
    return {
      tone: 'caution',
      text: `At ${fmtMv(scenario.generation_sigma_v)} measurement noise (higher than the ${fmtMv(scenario.inference_sigma_v)} assumed by the model), accuracy dropped to ${fmtPct2(ec.accuracy)} (${fmtInt(mistakes)} mistakes in ${eps} cases).`,
      secondary: `Cost savings versus Fixed remain inconclusive.${negNote}`,
    };
  }

  if (scenario.scenario === 'combined') {
    return {
      tone: 'caution',
      text: `Accuracy dropped to ${fmtPct2(ec.accuracy)}. With higher noise and component variation, CircuitMedic made ${fmtInt(mistakes)} mistakes in ${eps} simulated cases, despite answering every case.`,
      secondary: `All ${fmtInt(mistakes)} mistakes met the ${data.diagnosis_threshold.toFixed(2)} stopping threshold (high-confidence errors). Cost savings versus Fixed remain inconclusive.`,
    };
  }

  if (scenario.scenario === 'primary_cost_1') {
    return {
      tone: 'neutral',
      text: `When internal and output probes both cost ${scenario.internal_cost} credit, EIG / Cost and EIG behave identically in aggregate (${fmtPct2(ec.accuracy)} accuracy, ${fmtFixed(ec.mean_cost, 2)} credits).`,
      secondary: `This is an exact tie caused by equal pricing, not an inconclusive result. Reuses the ${eps} normal-condition cases.`,
    };
  }

  if (scenario.scenario === 'primary_noise_5mv') {
    return {
      tone: 'neutral',
      text: `At lower noise (${fmtMv(scenario.generation_sigma_v)}), EIG / Cost reached ${fmtPct2(ec.accuracy)} accuracy (${fmtInt(mistakes)} mistakes) at ${fmtFixed(ec.mean_cost, 2)} credits.`,
      secondary: `Reuses the ${eps} normal-condition cases and standardized noise draws. The 100.00% interval is degenerate (zero width).`,
    };
  }

  if (scenario.scenario === 'primary_noise_15mv') {
    return {
      tone: 'caution',
      text: `At moderate noise (${fmtMv(scenario.generation_sigma_v)}), EIG / Cost reached ${fmtPct2(ec.accuracy)} accuracy (${fmtInt(mistakes)} mistakes) at ${fmtFixed(ec.mean_cost, 2)} credits.`,
      secondary: `Reuses the ${eps} normal-condition cases and standardized noise draws.`,
    };
  }

  return {
    tone: 'neutral',
    text: `With higher internal probe cost (${scenario.internal_cost} credits vs. ${data.output_cost} at the output), EIG / Cost reached ${fmtPct2(ec.accuracy)} accuracy at ${fmtFixed(ec.mean_cost, 2)} credits on average.`,
    secondary: `Reuses the ${eps} normal-condition cases. Higher internal pricing changes which probes are affordable within the ${data.budget}-credit budget.`,
  };
}

export interface ExploreViewProps {
  data: BenchmarkResultsResponse;
  activeScenarioId: BenchmarkScenarioId;
  onSelectScenario: (id: BenchmarkScenarioId) => void;
  onOpenEvidence: () => void;
}

export function ExploreView({
  data,
  activeScenarioId,
  onSelectScenario,
  onOpenEvidence,
}: ExploreViewProps) {
  const [metric, setMetric] = useState<ExploreMetricId>('accuracy');
  const [moreOpen, setMoreOpen] = useState<boolean>(() =>
    EXTRA_SCENARIO_IDS.includes(activeScenarioId),
  );
  const pillGroupRef = useRef<HTMLDivElement | null>(null);
  const [thumbStyle, setThumbStyle] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  useEffect(() => {
    if (EXTRA_SCENARIO_IDS.includes(activeScenarioId)) {
      setMoreOpen(true);
    }
  }, [activeScenarioId]);

  useEffect(() => {
    const group = pillGroupRef.current;
    if (!group) return;
    const activeBtn = group.querySelector<HTMLButtonElement>(`[data-metric-id="${metric}"]`);
    if (!activeBtn) return;
    setThumbStyle({ left: activeBtn.offsetLeft, width: activeBtn.offsetWidth });
  }, [metric]);

  const byId = new Map(data.scenarios.map((s) => [s.scenario, s]));
  const scenario = byId.get(activeScenarioId) ?? data.scenarios[0];
  const ctxCopy = buildContextCopy(scenario, data);
  const activeMetricMeta = METRIC_TABS.find((t) => t.id === metric) ?? METRIC_TABS[0];

  const handleScenarioKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    ids: readonly BenchmarkScenarioId[],
    idx: number,
  ) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const nextIdx =
      e.key === 'ArrowRight' ? (idx + 1) % ids.length : (idx - 1 + ids.length) % ids.length;
    const nextId = ids[nextIdx];
    onSelectScenario(nextId);
  };

  const rows: BarDatum[] = POLICY_DISPLAY_ORDER.map((pk) => {
    const m = scenario.metrics[pk];
    if (metric === 'accuracy') {
      return {
        policy: pk,
        ratio: m.accuracy,
        valueText: fmtPct2(m.accuracy),
        secondaryText: `${fmtInt(Math.round(m.accuracy * scenario.episodes))} / ${fmtInt(scenario.episodes)}`,
        emphasize: pk === 'eig_cost',
      };
    }
    if (metric === 'mean_cost') {
      const maxC = Math.max(
        ...POLICY_DISPLAY_ORDER.map((k) => scenario.metrics[k].mean_cost),
        1,
      );
      return {
        policy: pk,
        ratio: m.mean_cost / maxC,
        valueText: `${fmtFixed(m.mean_cost, 2)} cr`,
        emphasize: pk === 'eig_cost',
      };
    }
    if (metric === 'mean_measurements') {
      const maxM = Math.max(
        ...POLICY_DISPLAY_ORDER.map((k) => scenario.metrics[k].mean_measurements),
        1,
      );
      return {
        policy: pk,
        ratio: m.mean_measurements / maxM,
        valueText: fmtFixed(m.mean_measurements, 2),
        secondaryText: 'probes',
        emphasize: pk === 'eig_cost',
      };
    }
    if (metric === 'coverage') {
      return {
        policy: pk,
        ratio: m.coverage,
        secondaryBarRatio: m.abstention_rate,
        valueText: fmtPct2(m.coverage),
        secondaryText: `Abst. ${fmtPct2(m.abstention_rate)}`,
        emphasize: pk === 'eig_cost',
      };
    }
    const maxErr = Math.max(
      ...POLICY_DISPLAY_ORDER.map((k) => scenario.metrics[k].confident_error_rate),
      0.01,
    );
    const errCount = Math.round(m.confident_error_rate * scenario.episodes);
    return {
      policy: pk,
      ratio: m.confident_error_rate / maxErr,
      valueText: fmtPct2(m.confident_error_rate),
      secondaryText: `${fmtInt(errCount)} of ${fmtInt(scenario.episodes)}`,
      emphasize: pk === 'eig_cost',
    };
  });

  const anyNullSelective = POLICY_DISPLAY_ORDER.some(
    (pk) => scenario.metrics[pk].selective_accuracy === null,
  );

  return (
    <div className="bm-view bm-explore" data-testid="benchmark-view-explore">
      <div className="bm-explore-top">
        <div
          className="bm-condition-grid"
          role="tablist"
          aria-label="Simulated operating conditions"
        >
          {PRIMARY_CONDITION_IDS.map((id, idx) => {
            const s = byId.get(id);
            if (!s) return null;
            const meta = SCENARIO_META[id];
            const selected = activeScenarioId === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`bm-condition-card${selected ? ' is-selected' : ''}`}
                onClick={() => onSelectScenario(id)}
                onKeyDown={(e) => handleScenarioKeyDown(e, PRIMARY_CONDITION_IDS, idx)}
                data-scenario-id={id}
              >
                <span className="bm-condition-head">
                  <span className="bm-condition-title">{meta.title}</span>
                  {s.confirmatory && <span className="bm-role-chip bm-role-chip--ok">Primary</span>}
                </span>
                <span className="bm-condition-meta mono">{meta.compactParams(s)}</span>
              </button>
            );
          })}
        </div>

        <div className="bm-more-row">
          <button
            type="button"
            className="bm-more-toggle"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((prev) => !prev)}
            data-testid="benchmark-more-scenarios-toggle"
          >
            <span>{moreOpen ? 'Hide extra scenarios' : 'More scenarios'}</span>
            <span className="bm-chevron" aria-hidden="true">
              {moreOpen ? '▴' : '▾'}
            </span>
          </button>
          <span className="bm-more-hint">
            4 sensitivity checks reusing the normal-condition cases
          </span>
        </div>

        {moreOpen && (
          <div
            className="bm-condition-grid bm-condition-grid--extra"
            role="tablist"
            aria-label="Additional sensitivity scenarios"
          >
            {EXTRA_SCENARIO_IDS.map((id, idx) => {
              const s = byId.get(id);
              if (!s) return null;
              const meta = SCENARIO_META[id];
              const selected = activeScenarioId === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`bm-condition-card bm-condition-card--extra${selected ? ' is-selected' : ''}`}
                  onClick={() => onSelectScenario(id)}
                  onKeyDown={(e) => handleScenarioKeyDown(e, EXTRA_SCENARIO_IDS, idx)}
                  data-scenario-id={id}
                >
                  <span className="bm-condition-title">{meta.title}</span>
                  <span className="bm-condition-meta">
                    Secondary &middot; Reuses normal cases
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <section className="bm-scenario-body" aria-live="polite">
        <div className="bm-scenario-title-row">
          <h2 className="bm-section-title-md">{SCENARIO_META[scenario.scenario].title}</h2>
          <div className="bm-badges">
            <span
              className={`bm-role-chip ${scenario.confirmatory ? 'bm-role-chip--ok' : 'bm-role-chip--muted'}`}
            >
              {scenario.confirmatory ? 'Confirmatory' : 'Secondary'}
            </span>
            {scenario.reuses_primary_cases_and_noise && (
              <span className="bm-role-chip bm-role-chip--outline">Reuses normal cases</span>
            )}
          </div>
        </div>

        <div className={`bm-context-note bm-context-note--${ctxCopy.tone}`}>
          <p>{ctxCopy.text}</p>
          {ctxCopy.secondary && <p className="bm-context-note-sub">{ctxCopy.secondary}</p>}
        </div>

        <div className="bm-chart-panel">
          <div className="bm-metric-bar-wrap">
            <div
              className="bm-metric-pills"
              ref={pillGroupRef}
              role="tablist"
              aria-label="Metric to compare"
            >
              {thumbStyle.width > 0 && (
                <span
                  className="bm-metric-thumb"
                  aria-hidden="true"
                  style={{
                    transform: `translateX(${thumbStyle.left}px)`,
                    width: `${thumbStyle.width}px`,
                  }}
                />
              )}
              {METRIC_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  data-metric-id={t.id}
                  aria-selected={metric === t.id}
                  className={`bm-metric-pill${metric === t.id ? ' is-active' : ''}`}
                  onClick={() => setMetric(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <p className="bm-chart-caption">{activeMetricMeta.caption}</p>
          </div>

          <div className="bm-explore-chart-stage" data-testid="benchmark-explore-stage">
            <HorizontalBarList
              rows={rows}
              ariaLabel={`${activeMetricMeta.label} comparison under ${SCENARIO_META[scenario.scenario].title}`}
            />
          </div>

          <p className="bm-chart-footnote">
            {metric === 'coverage' && anyNullSelective
              ? 'Selective accuracy is N/A when no diagnoses were made.'
              : metric === 'coverage'
                ? `Selective accuracy — ${POLICY_DISPLAY_ORDER.map((pk) => `${POLICY_META[pk].shortLabel}: ${fmtPct2(scenario.metrics[pk].selective_accuracy)}`).join(' · ')}`
                : `${fmtInt(scenario.episodes)} simulated circuits evaluated with identical stopping rules (${data.diagnosis_threshold.toFixed(2)} threshold).`}
          </p>
        </div>

        <details className="bm-accordion">
          <summary className="bm-accordion-summary">
            <span>Scenario parameters</span>
            <span className="bm-accordion-hint mono">
              {SCENARIO_META[scenario.scenario].compactParams(scenario)}
            </span>
          </summary>
          <div className="bm-accordion-body">
            <dl className="bm-param-grid">
              <div>
                <dt>Simulated cases</dt>
                <dd className="mono">{fmtInt(scenario.episodes)}</dd>
              </div>
              <div>
                <dt>Component tolerance</dt>
                <dd className="mono">{fmtTol(scenario.tolerance)}</dd>
              </div>
              <div>
                <dt>Measurement noise</dt>
                <dd className="mono">{fmtMv(scenario.generation_sigma_v)}</dd>
              </div>
              <div>
                <dt>Assumed model noise</dt>
                <dd className="mono">{fmtMv(scenario.inference_sigma_v)}</dd>
              </div>
              <div>
                <dt>Internal probe cost</dt>
                <dd className="mono">{scenario.internal_cost} cr</dd>
              </div>
              <div>
                <dt>Output probe cost</dt>
                <dd className="mono">{data.output_cost} cr</dd>
              </div>
              <div>
                <dt>Credit budget</dt>
                <dd className="mono">{data.budget} cr</dd>
              </div>
            </dl>
          </div>
        </details>

        <div className="bm-inline-link-row">
          <button type="button" className="bm-text-link" onClick={onOpenEvidence}>
            Inspect confidence intervals, trade-off plot, and methodology in Evidence &rarr;
          </button>
        </div>
      </section>
    </div>
  );
}
