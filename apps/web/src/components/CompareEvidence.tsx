// CompareEvidence: dynamic nominal-vs-observed visualization with desktop SVG and mobile cards.
// Uses ONLY real props from catalog, history, and education endpoint. Zero fallback numbers.
// LicenseRef-MITNC-1.1

import type {
  CatalogResponse,
  HypothesisId,
  MeasurementRecord,
} from '../types/api';
import {
  lookupNominalVoltage,
  type NominalSignaturesResponse,
  type NominalSignaturesStatus,
} from '../types/education';
import {
  displayNodeLabel,
  formatHypothesisShort,
  formatMeasurementLabel,
  formatVoltageCompact,
  formatVoltageV,
  NEGATIVE_ESTIMATE_WARNING,
} from '../utils/format';

export interface CompareEvidenceProps {
  catalog: CatalogResponse;
  history: MeasurementRecord[];
  nominalSignatures: NominalSignaturesResponse | null;
  nominalStatus: NominalSignaturesStatus;
  hypotheses: HypothesisId[];
  title?: string;
  hideConclusionHighlight?: boolean;
}

interface AxisScale {
  domainMin: number;
  domainMax: number;
  ticks: number[];
  step: number;
}

interface PredictionGroup {
  voltage: number;
  hypothesisIds: HypothesisId[];
  isShared: boolean;
}

interface RowComparison {
  record: MeasurementRecord;
  predictions: Array<{ hypothesisId: HypothesisId; voltage: number }>;
  groups: PredictionGroup[];
}

const SHARED_EPSILON_V = 1e-4;

const SVG_WIDTH = 600;
const LABEL_COL_W = 152;
const PLOT_LEFT = 170;
const PLOT_RIGHT = 576;
const PLOT_WIDTH = PLOT_RIGHT - PLOT_LEFT;
const HEADER_HEIGHT = 24;
const ROW_HEIGHT = 104;
const AXIS_HEIGHT = 38;

const HYPOTHESIS_COLORS: Record<HypothesisId, string> = {
  H0: 'var(--ink)',
  H1: 'var(--info)',
  H2: 'var(--investigate)',
  H3: 'var(--warn)',
  H4: 'var(--brass)',
};

function chooseTickStep(rawSpan: number): number {
  const targetSteps = 5;
  const rough = rawSpan / targetSteps;
  const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(rough, 1e-6))));
  const normalized = rough / magnitude;
  if (normalized <= 1) return 1 * magnitude;
  if (normalized <= 2) return 2 * magnitude;
  if (normalized <= 2.5) return 2.5 * magnitude;
  if (normalized <= 5) return 5 * magnitude;
  return 10 * magnitude;
}

function formatTickValue(value: number, step: number): string {
  const cleaned = Math.abs(value) < 1e-9 ? 0 : value;
  const decimals = step < 0.05 ? 3 : step < 0.5 ? 2 : 1;
  const sign = cleaned < 0 ? '-' : '';
  return `${sign}${Math.abs(cleaned).toFixed(decimals)} V`;
}

function formatSigmaMv(sigmaV: number): string {
  const mv = sigmaV * 1000;
  return Number.isInteger(mv) ? `${mv} mV` : `${mv.toFixed(1)} mV`;
}

function computeAxisScale(values: number[], sigma: number): AxisScale {
  const originalMin = Math.min(...values);
  let rawMin = originalMin;
  let rawMax = Math.max(...values);

  if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
    rawMin = 0;
    rawMax = 1;
  }

  const minSpan = Math.max(4 * sigma, 0.05);
  let span = rawMax - rawMin;
  if (span < minSpan) {
    const center = (rawMin + rawMax) / 2;
    rawMin = center - minSpan / 2;
    rawMax = center + minSpan / 2;
    span = minSpan;
  }

  const padding = span * 0.08;
  const paddedMin = rawMin - padding;
  const paddedMax = rawMax + padding;

  const step = chooseTickStep(paddedMax - paddedMin);
  const rawDomainMin = Math.floor(paddedMin / step) * step;
  const domainMin =
    Number.isFinite(originalMin) && originalMin >= 0
      ? Math.max(0, rawDomainMin)
      : rawDomainMin;
  const domainMax = Math.ceil(paddedMax / step) * step;

  const ticks: number[] = [];
  const count = Math.round((domainMax - domainMin) / step);
  for (let i = 0; i <= count; i += 1) {
    const tick = domainMin + i * step;
    ticks.push(Math.abs(tick) < 1e-9 ? 0 : Number(tick.toFixed(6)));
  }

  return { domainMin, domainMax, ticks, step };
}

function groupPredictions(
  predictions: Array<{ hypothesisId: HypothesisId; voltage: number }>,
): PredictionGroup[] {
  const sorted = [...predictions].sort((a, b) => a.voltage - b.voltage);
  const groups: PredictionGroup[] = [];

  for (const item of sorted) {
    const existing = groups.find(
      (g) => Math.abs(g.voltage - item.voltage) < SHARED_EPSILON_V,
    );
    if (existing) {
      existing.hypothesisIds.push(item.hypothesisId);
      existing.isShared = true;
    } else {
      groups.push({
        voltage: item.voltage,
        hypothesisIds: [item.hypothesisId],
        isShared: false,
      });
    }
  }

  return groups;
}

function getHypothesisStroke(
  hypothesisId: HypothesisId,
  hideConclusionHighlight: boolean,
): string {
  if (hideConclusionHighlight) {
    return 'var(--investigate)';
  }
  return HYPOTHESIS_COLORS[hypothesisId];
}

function toPercent(value: number, axis: AxisScale): number {
  const span = axis.domainMax - axis.domainMin;
  if (span <= 0) return 0;
  return ((value - axis.domainMin) / span) * 100;
}

function toSvgX(value: number, axis: AxisScale): number {
  const span = axis.domainMax - axis.domainMin;
  if (span <= 0) return PLOT_LEFT;
  return PLOT_LEFT + ((value - axis.domainMin) / span) * PLOT_WIDTH;
}

export function CompareEvidence({
  catalog,
  history,
  nominalSignatures,
  nominalStatus,
  hypotheses,
  title = 'Compare evidence against nominal predictions',
  hideConclusionHighlight = false,
}: CompareEvidenceProps) {
  const sigma = catalog.noise_sigma_v;
  const sigmaMvText = formatSigmaMv(sigma);
  const hasNegative = history.some((record) => record.value_v < 0);

  const negativeAlert = hasNegative ? (
    <div
      className="warning-banner warning-negative warning-tight"
      role="alert"
      data-testid="compare-negative-warning"
    >
      <strong>⚠ Negative estimate:</strong> {NEGATIVE_ESTIMATE_WARNING}
    </div>
  ) : null;

  if (history.length === 0) {
    return (
      <section className="card card-compact compare-evidence" aria-label={title}>
        <div className="card-header">
          <h3 className="card-title">{title}</h3>
        </div>
        <p className="empty-state">
          Take a measurement to compare observations against nominal predictions.
        </p>
      </section>
    );
  }

  if (nominalStatus === 'loading') {
    return (
      <section className="card card-compact compare-evidence" aria-label={title}>
        <div className="card-header">
          <h3 className="card-title">{title}</h3>
        </div>
        {negativeAlert}
        <p className="empty-state" role="status">
          Loading nominal circuit predictions…
        </p>
      </section>
    );
  }

  if (nominalStatus !== 'ready' || !nominalSignatures) {
    return (
      <section
        className="card card-compact compare-evidence compare-evidence-unavailable"
        aria-label={title}
      >
        <div className="card-header">
          <h3 className="card-title">{title}</h3>
        </div>
        {negativeAlert}
        <p className="empty-state" role="status" data-testid="nominal-unavailable-notice">
          Nominal comparison is unavailable right now.
        </p>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Location &amp; frequency</th>
                <th scope="col">Observed (signed)</th>
              </tr>
            </thead>
            <tbody>
              {history.map((record) => {
                const isNeg = record.value_v < 0;
                return (
                  <tr
                    key={`${record.step}-${record.measurement_id}`}
                    className={isNeg ? 'row-negative' : undefined}
                  >
                    <td title={`${record.measurement_id} · ${displayNodeLabel(record.node)}`}>
                      <strong>{formatMeasurementLabel(record.node, record.frequency_hz)}</strong>
                    </td>
                    <td className="mono">
                      <span className={isNeg ? 'value-negative' : undefined}>
                        {formatVoltageV(record.value_v)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  const rows: RowComparison[] = history.map((record) => {
    const predictions: Array<{ hypothesisId: HypothesisId; voltage: number }> = [];
    for (const hypothesisId of hypotheses) {
      const voltage = lookupNominalVoltage(
        nominalSignatures,
        hypothesisId,
        record.measurement_id,
      );
      if (voltage !== null) {
        predictions.push({ hypothesisId, voltage });
      }
    }
    return {
      record,
      predictions,
      groups: groupPredictions(predictions),
    };
  });

  const allValues: number[] = [];
  for (const row of rows) {
    allValues.push(
      row.record.value_v,
      row.record.value_v - 2 * sigma,
      row.record.value_v + 2 * sigma,
    );
    for (const pred of row.predictions) {
      allValues.push(pred.voltage);
    }
  }

  const axis = computeAxisScale(allValues, sigma);
  const showZeroLine = axis.domainMin < 0 && axis.domainMax > 0;
  const zeroSvgX = toSvgX(0, axis);
  const zeroPct = toPercent(0, axis);

  const svgHeight = HEADER_HEIGHT + rows.length * ROW_HEIGHT + AXIS_HEIGHT;
  const axisY = HEADER_HEIGHT + rows.length * ROW_HEIGHT;

  const band2Color = hideConclusionHighlight
    ? 'var(--investigate-soft)'
    : 'var(--surface-2)';
  const band1Color = hideConclusionHighlight
    ? 'var(--line)'
    : 'var(--investigate-soft)';
  const dotFill = hideConclusionHighlight ? 'var(--ink)' : 'var(--accent)';
  const bandStroke = hideConclusionHighlight ? 'var(--ink-muted)' : 'var(--info)';

  return (
    <section
      className="card card-compact compare-evidence"
      aria-label={title}
      data-hide-conclusion={hideConclusionHighlight ? 'true' : 'false'}
    >
      <div className="card-header">
        <h3 className="card-title">{title}</h3>
      </div>

      {negativeAlert}

      <div className="compare-legend" aria-label="Comparison legend">
        <span className="legend-item">
          <span aria-hidden="true">◇</span> Circuit prediction
        </span>
        <span className="legend-item">
          <span aria-hidden="true">●</span> Measured reading
        </span>
        <span className="legend-item">
          <span className="legend-swatch" aria-hidden="true" />
          Expected reading noise
        </span>
      </div>

      <details className="compare-sigma-details" data-testid="sigma-details">
        <summary>About the noise band (σ = {sigmaMvText})</summary>
        <p>
          The shaded bands show ±1σ and ±2σ around each reading under the simulated observation
          model (σ = {sigmaMvText}, additive Gaussian noise). This band is an observation-model
          property — <strong>not a diagnostic confidence interval</strong>.
        </p>
      </details>

      {/* Desktop SVG comparison */}
      <div className="evidence-desktop compare-stagger-chart">
        <svg
          className="compare-svg"
          viewBox={`0 0 ${SVG_WIDTH} ${svgHeight}`}
          role="img"
          aria-label={`${title}. Showing ${rows.length} measurement${rows.length === 1 ? '' : 's'} from ${formatTickValue(axis.domainMin, axis.step)} to ${formatTickValue(axis.domainMax, axis.step)}.`}
        >
          {/* Vertical grid ticks */}
          {axis.ticks.map((tick) => {
            const x = toSvgX(tick, axis);
            return (
              <g key={`grid-${tick}`}>
                <line
                  x1={x}
                  y1={HEADER_HEIGHT}
                  x2={x}
                  y2={axisY}
                  stroke="var(--line)"
                  strokeWidth={1}
                  strokeOpacity={0.55}
                />
                <text
                  x={x}
                  y={axisY + 19}
                  textAnchor="middle"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                  fill="var(--ink-muted)"
                >
                  {formatTickValue(tick, axis.step)}
                </text>
              </g>
            );
          })}

          {/* Dashed 0.0 V reference line when domain includes negative values */}
          {showZeroLine && (
            <g data-testid="zero-reference-line">
              <line
                x1={zeroSvgX}
                y1={HEADER_HEIGHT - 4}
                x2={zeroSvgX}
                y2={axisY}
                stroke="var(--ink-muted)"
                strokeWidth={1.25}
                strokeDasharray="4 3"
              />
              <text
                x={zeroSvgX}
                y={HEADER_HEIGHT - 8}
                textAnchor="middle"
                fontSize="9"
                fontFamily="var(--font-mono)"
                fill="var(--ink-muted)"
              >
                0.0 V
              </text>
            </g>
          )}

          {/* One row per measurement */}
          {rows.map((row, rowIndex) => {
            const rowTop = HEADER_HEIGHT + rowIndex * ROW_HEIGHT;
            const baselineY = rowTop + 54;
            const obsX = toSvgX(row.record.value_v, axis);
            const band2Left = toSvgX(row.record.value_v - 2 * sigma, axis);
            const band2Right = toSvgX(row.record.value_v + 2 * sigma, axis);
            const band1Left = toSvgX(row.record.value_v - sigma, axis);
            const band1Right = toSvgX(row.record.value_v + sigma, axis);

            // Track previous label X positions to stagger close nominal labels cleanly.
            let lastLabelX = -999;
            let labelTier = 0;

            return (
              <g
                key={`${row.record.step}-${row.record.measurement_id}`}
                data-measurement-row={row.record.measurement_id}
              >
                {rowIndex > 0 && (
                  <line
                    x1={0}
                    y1={rowTop}
                    x2={SVG_WIDTH}
                    y2={rowTop}
                    stroke="var(--line)"
                    strokeWidth={0.75}
                    strokeOpacity={0.6}
                  />
                )}

                {/* Left measurement label */}
                <text
                  x={8}
                  y={baselineY - 4}
                  fontSize="12.5"
                  fontWeight={600}
                  fontFamily="var(--font-sans)"
                  fill="var(--ink)"
                >
                  {formatMeasurementLabel(row.record.node, row.record.frequency_hz)}
                </text>
                <text
                  x={8}
                  y={baselineY + 13}
                  fontSize="10.5"
                  fontFamily="var(--font-sans)"
                  fill="var(--ink-muted)"
                >
                  {row.record.node === 'A' ? 'Internal test point' : 'Circuit output'}
                </text>

                {/* Row horizontal baseline */}
                <line
                  x1={PLOT_LEFT}
                  y1={baselineY}
                  x2={PLOT_RIGHT}
                  y2={baselineY}
                  stroke="var(--line)"
                  strokeWidth={1}
                />

                {/* ±2σ outer noise band */}
                <rect
                  x={band2Left}
                  y={baselineY - 12}
                  width={Math.max(2, band2Right - band2Left)}
                  height={24}
                  rx={3}
                  fill={band2Color}
                  fillOpacity={0.7}
                  stroke={bandStroke}
                  strokeOpacity={0.35}
                  strokeWidth={0.75}
                />

                {/* ±1σ inner noise band */}
                <rect
                  x={band1Left}
                  y={baselineY - 8}
                  width={Math.max(2, band1Right - band1Left)}
                  height={16}
                  rx={2}
                  fill={band1Color}
                  fillOpacity={0.85}
                />

                {/* Nominal prediction hollow diamonds */}
                {row.groups.map((group) => {
                  const gx = toSvgX(group.voltage, axis);
                  const tooClose = Math.abs(gx - lastLabelX) < 76;
                  labelTier = tooClose ? (labelTier + 1) % 2 : 0;
                  lastLabelX = gx;

                  const labelY = baselineY - 22 - labelTier * 14;
                  const labelText = group.isShared
                    ? group.hypothesisIds.length === 2
                      ? 'Both faults predict the same voltage'
                      : 'Same predicted voltage'
                    : `${formatHypothesisShort(group.hypothesisIds[0])} · ${formatVoltageCompact(group.voltage)}`;

                  const halfLabelW = group.isShared
                    ? group.hypothesisIds.length === 2
                      ? 96
                      : 66
                    : 54;
                  const clampedLabelX = Math.max(
                    LABEL_COL_W + halfLabelW,
                    Math.min(PLOT_RIGHT - halfLabelW, gx),
                  );

                  return (
                    <g
                      key={`${row.record.measurement_id}-${group.hypothesisIds.join('-')}`}
                      data-shared-prediction={group.isShared ? 'true' : 'false'}
                    >
                      <line
                        x1={gx}
                        y1={labelY + 4}
                        x2={gx}
                        y2={baselineY - 12}
                        stroke="var(--ink-muted)"
                        strokeWidth={0.75}
                        strokeOpacity={0.45}
                      />
                      {group.hypothesisIds.map((hid, idx) => {
                        const stackOffset =
                          group.hypothesisIds.length > 1
                            ? (idx - (group.hypothesisIds.length - 1) / 2) * 14
                            : 0;
                        const cy = baselineY + stackOffset;
                        const strokeColor = getHypothesisStroke(
                          hid,
                          hideConclusionHighlight,
                        );
                        return (
                          <polygon
                            key={hid}
                            points={`${gx},${cy - 6} ${gx + 6},${cy} ${gx},${cy + 6} ${gx - 6},${cy}`}
                            fill="var(--surface)"
                            stroke={strokeColor}
                            strokeWidth={2}
                          >
                            <title>
                              {formatHypothesisShort(hid)} ({hid}) nominal prediction:{' '}
                              {formatVoltageV(group.voltage)}
                            </title>
                          </polygon>
                        );
                      })}
                      <text
                        x={clampedLabelX}
                        y={labelY}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight={500}
                        fontFamily="var(--font-sans)"
                        fill={
                          hideConclusionHighlight ? 'var(--ink-muted)' : 'var(--ink)'
                        }
                      >
                        {labelText}
                      </text>
                    </g>
                  );
                })}

                {/* Signed simulated observation dot */}
                <circle
                  cx={obsX}
                  cy={baselineY}
                  r={5}
                  fill={dotFill}
                  stroke="var(--surface)"
                  strokeWidth={1.5}
                >
                  <title>
                    Simulated observation (signed): {formatVoltageV(row.record.value_v)}
                  </title>
                </circle>

                {/* Observed value label (signed, never clamped) */}
                <text
                  x={Math.max(PLOT_LEFT + 34, Math.min(PLOT_RIGHT - 34, obsX))}
                  y={baselineY + 27}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={700}
                  fontFamily="var(--font-mono)"
                  fill={
                    row.record.value_v < 0
                      ? 'var(--danger)'
                      : hideConclusionHighlight
                        ? 'var(--ink)'
                        : 'var(--accent)'
                  }
                >
                  ● {formatVoltageV(row.record.value_v)}
                </text>
              </g>
            );
          })}

          {/* Axis baseline */}
          <line
            x1={PLOT_LEFT}
            y1={axisY}
            x2={PLOT_RIGHT}
            y2={axisY}
            stroke="var(--ink-muted)"
            strokeWidth={1}
          />
        </svg>
      </div>

      {/* Dedicated Mobile Cards (NOT a scaled-down SVG) */}
      <div className="evidence-mobile compare-stagger-chart">
        {rows.map((row) => {
          const obsPct = toPercent(row.record.value_v, axis);
          const b2Left = toPercent(row.record.value_v - 2 * sigma, axis);
          const b2Right = toPercent(row.record.value_v + 2 * sigma, axis);
          const b1Left = toPercent(row.record.value_v - sigma, axis);
          const b1Right = toPercent(row.record.value_v + sigma, axis);
          const hasSharedGroup = row.groups.some((g) => g.isShared);
          const allShared = row.groups.length === 1 && row.groups[0].isShared;
          const isNeg = row.record.value_v < 0;
          const rowLabel = formatMeasurementLabel(row.record.node, row.record.frequency_hz);

          const takeaway = allShared
            ? 'Both faults predict the same voltage here — this reading alone cannot tell them apart.'
            : hideConclusionHighlight
              ? 'Compare each hollow diamond against the measured reading and the expected noise band.'
              : hasSharedGroup
                ? 'Some faults share a predicted voltage here while others separate.'
                : 'Predicted voltages differ at this test point; compare how close each sits to the reading.';

          return (
            <article
              key={`mobile-${row.record.step}-${row.record.measurement_id}`}
              className="evidence-mobile-card"
              data-measurement-card={row.record.measurement_id}
            >
              <header className="evidence-mobile-header">
                <strong>{rowLabel}</strong>
                <span className="evidence-mobile-sub">
                  {row.record.node === 'A' ? 'Internal test point' : 'Circuit output'}
                </span>
              </header>

              <div
                className="evidence-track"
                role="img"
                aria-label={`${rowLabel} observed ${formatVoltageV(row.record.value_v)} compared to circuit predictions`}
              >
                <div className="evidence-track-rail" />
                {showZeroLine && (
                  <div
                    className="evidence-track-zero"
                    style={{ left: `${zeroPct}%` }}
                    title="0.0 V reference"
                  />
                )}
                <div
                  className="evidence-track-band evidence-track-band-2s"
                  style={{
                    left: `${b2Left}%`,
                    width: `${Math.max(0.5, b2Right - b2Left)}%`,
                    backgroundColor: band2Color,
                  }}
                />
                <div
                  className="evidence-track-band evidence-track-band-1s"
                  style={{
                    left: `${b1Left}%`,
                    width: `${Math.max(0.5, b1Right - b1Left)}%`,
                    backgroundColor: band1Color,
                  }}
                />
                {row.groups.map((group) => {
                  const gPct = toPercent(group.voltage, axis);
                  return group.hypothesisIds.map((hid, idx) => {
                    const offsetPx =
                      group.hypothesisIds.length > 1
                        ? (idx - (group.hypothesisIds.length - 1) / 2) * 12
                        : 0;
                    const strokeColor = getHypothesisStroke(
                      hid,
                      hideConclusionHighlight,
                    );
                    return (
                      <div
                        key={`m-${hid}`}
                        className="evidence-track-diamond"
                        style={{
                          left: `${gPct}%`,
                          marginTop: `${offsetPx}px`,
                          borderColor: strokeColor,
                        }}
                        title={`${formatHypothesisShort(hid)} (${hid}) prediction: ${formatVoltageV(group.voltage)}`}
                      />
                    );
                  });
                })}
                <div
                  className="evidence-track-dot"
                  style={{
                    left: `${obsPct}%`,
                    backgroundColor: dotFill,
                  }}
                  title={`Observed (signed): ${formatVoltageV(row.record.value_v)}`}
                />
              </div>

              <div className="evidence-track-ticks mono">
                <span>{formatTickValue(axis.domainMin, axis.step)}</span>
                {showZeroLine && <span>0.0 V</span>}
                <span>{formatTickValue(axis.domainMax, axis.step)}</span>
              </div>

              <dl className="evidence-breakdown mono">
                <div className="evidence-breakdown-row">
                  <dt>Measured (●)</dt>
                  <dd className={isNeg ? 'value-negative' : undefined}>
                    {formatVoltageV(row.record.value_v)}
                  </dd>
                </div>
                {row.predictions.map((pred) => {
                  const sharedGroup = row.groups.find(
                    (g) =>
                      g.isShared && g.hypothesisIds.includes(pred.hypothesisId),
                  );
                  const sharedSuffix = sharedGroup
                    ? sharedGroup.hypothesisIds.length === 2
                      ? ' · Both predict the same'
                      : ' · Same predicted voltage'
                    : '';
                  return (
                    <div key={`bd-${pred.hypothesisId}`} className="evidence-breakdown-row">
                      <dt>
                        {formatHypothesisShort(pred.hypothesisId)} (◇){sharedSuffix}
                      </dt>
                      <dd>{formatVoltageV(pred.voltage)}</dd>
                    </div>
                  );
                })}
              </dl>

              <p className="evidence-takeaway">{takeaway}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
