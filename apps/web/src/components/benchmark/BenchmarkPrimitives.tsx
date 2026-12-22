// Native SVG & accessible CSS primitives for Benchmark Explorer (zero chart libraries).
// LicenseRef-MITNC-1.0

import { useState } from 'react';
import type { BenchmarkPolicy } from '../../types/api';
import type {
  BenchmarkComparator,
  BenchmarkScenario,
} from '../../types/benchmark';
import {
  COMPARATOR_ORDER,
  POLICY_DISPLAY_ORDER,
  POLICY_META,
  fmtFixed,
  fmtPct2,
  fmtPpPlain,
  getAccuracyCriterionLabel,
  getCostCriterionLabel,
  niceTicks,
} from './benchmarkMeta';

export function PolicyMarkerSvg({
  policy,
  size = 12,
}: {
  policy: BenchmarkPolicy;
  size?: number;
}) {
  const meta = POLICY_META[policy];
  const c = size / 2;
  const r = size * 0.36;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="bm-marker-svg"
      aria-hidden="true"
    >
      {meta.shape === 'diamond' && (
        <polygon
          points={`${c},${c - r - 1} ${c + r + 1},${c} ${c},${c + r + 1} ${c - r - 1},${c}`}
          fill={meta.colorVar}
        />
      )}
      {meta.shape === 'circle' && <circle cx={c} cy={c} r={r} fill={meta.colorVar} />}
      {meta.shape === 'square' && (
        <rect x={c - r} y={c - r} width={r * 2} height={r * 2} rx={1} fill={meta.colorVar} />
      )}
      {meta.shape === 'triangle' && (
        <polygon
          points={`${c},${c - r - 0.5} ${c + r + 0.6},${c + r} ${c - r - 0.6},${c + r}`}
          fill="var(--surface)"
          stroke={meta.colorVar}
          strokeWidth={1.7}
        />
      )}
    </svg>
  );
}

export interface BarDatum {
  policy: BenchmarkPolicy;
  ratio: number; // 0..1 width relative to scale max
  valueText: string;
  secondaryText?: string;
  emphasize?: boolean;
  secondaryBarRatio?: number; // optional secondary segment (e.g. abstention)
}

export function HorizontalBarList({
  rows,
  ariaLabel,
  valueColumnLabel,
}: {
  rows: BarDatum[];
  ariaLabel: string;
  valueColumnLabel?: string;
}) {
  return (
    <div className="bm-bar-list" role="region" aria-label={ariaLabel}>
      {valueColumnLabel && (
        <div className="bm-bar-head" aria-hidden="true">
          <span>Strategy</span>
          <span className="bm-bar-head-val">{valueColumnLabel}</span>
        </div>
      )}
      {rows.map((row) => {
        const meta = POLICY_META[row.policy];
        const widthPct = Math.max(0, Math.min(100, row.ratio * 100));
        const secPct =
          row.secondaryBarRatio !== undefined
            ? Math.max(0, Math.min(100 - widthPct, row.secondaryBarRatio * 100))
            : 0;
        return (
          <div
            key={row.policy}
            className={`bm-bar-row${row.emphasize ? ' is-emphasized' : ''}`}
          >
            <div className="bm-bar-label">
              <PolicyMarkerSvg policy={row.policy} size={13} />
              <span className="bm-bar-name">{meta.label}</span>
              {row.emphasize && <span className="bm-bar-role">{meta.roleTag}</span>}
            </div>
            <div className="bm-bar-track-wrap">
              <div className="bm-bar-track" aria-hidden="true">
                <div
                  className="bm-bar-fill"
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: meta.colorVar,
                  }}
                />
                {secPct > 0 && (
                  <div
                    className="bm-bar-fill bm-bar-fill--secondary"
                    style={{
                      width: `${secPct}%`,
                    }}
                  />
                )}
              </div>
            </div>
            <div className="bm-bar-value">
              <span className="bm-bar-value-main mono">{row.valueText}</span>
              {row.secondaryText && (
                <span className="bm-bar-value-sub">{row.secondaryText}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TradeoffScatterSvg({ scenario }: { scenario: BenchmarkScenario }) {
  const [hovered, setHovered] = useState<BenchmarkPolicy | null>(null);
  const W = 540;
  const H = 286;
  const pad = { top: 24, right: 30, bottom: 44, left: 60 };
  const pw = W - pad.left - pad.right;
  const ph = H - pad.top - pad.bottom;

  const pts = POLICY_DISPLAY_ORDER.map((pk) => {
    const m = scenario.metrics[pk];
    return { pk, cost: m.mean_cost, acc: m.accuracy, meta: POLICY_META[pk] };
  });

  const costs = pts.map((p) => p.cost);
  const accs = pts.map((p) => p.acc);
  const minC = Math.min(...costs);
  const maxC = Math.max(...costs);
  const cPad = Math.max(0.14, (maxC - minC) * 0.22);
  const xMin = Math.max(0, minC - cPad);
  const xMax = maxC + cPad;

  const minA = Math.min(...accs);
  const maxA = Math.max(...accs);
  const aSpan = Math.max(0.03, maxA - minA);
  const yMin = Math.max(0, minA - aSpan * 0.34);
  const yMax = Math.min(1.006, Math.max(maxA + aSpan * 0.2, 0.999));

  const sx = (c: number) => pad.left + ((c - xMin) / Math.max(1e-6, xMax - xMin)) * pw;
  const sy = (a: number) => pad.top + (1 - (a - yMin) / Math.max(1e-6, yMax - yMin)) * ph;

  const xTicks = niceTicks(xMin, xMax, 5);
  const yTicks = niceTicks(yMin, yMax, 5).filter((t) => t <= 1.0001);

  const labelOffsets = (idx: number, x: number, y: number) => {
    const alignRight = x > W - pad.right - 98;
    const nearTop = y < pad.top + 28;
    const dx = alignRight ? -12 : 12;
    const dy = nearTop ? 15 : idx % 2 === 0 ? -11 : 15;
    return { anchor: alignRight ? 'end' : 'start', x: x + dx, y: y + dy } as const;
  };

  const activePoint = hovered ? pts.find((p) => p.pk === hovered) : null;

  return (
    <div className="bm-svg-wrap">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="bm-svg"
        role="img"
        aria-label={`Accuracy versus mean cost scatter plot for ${scenario.scenario}`}
      >
        <rect
          x={pad.left}
          y={pad.top}
          width={pw}
          height={ph}
          fill="var(--surface-2)"
          opacity={0.25}
          rx={4}
        />
        {xTicks.map((t) => (
          <g key={`xt-${t}`}>
            <line
              x1={sx(t)}
              y1={pad.top}
              x2={sx(t)}
              y2={pad.top + ph}
              stroke="var(--line)"
              strokeOpacity={0.55}
              strokeDasharray="2 3"
            />
            <text
              x={sx(t)}
              y={pad.top + ph + 18}
              textAnchor="middle"
              className="bm-axis-tick"
            >
              {t.toFixed(2)}
            </text>
          </g>
        ))}
        {yTicks.map((t) => (
          <g key={`yt-${t}`}>
            <line
              x1={pad.left}
              y1={sy(t)}
              x2={pad.left + pw}
              y2={sy(t)}
              stroke="var(--line)"
              strokeOpacity={0.55}
            />
            <text
              x={pad.left - 9}
              y={sy(t) + 4}
              textAnchor="end"
              className="bm-axis-tick"
            >
              {(t * 100).toFixed(2)}%
            </text>
          </g>
        ))}
        <text
          x={pad.left + 8}
          y={pad.top + 14}
          className="bm-plot-hint"
        >
          Upper-left is better (lower cost, higher accuracy)
        </text>
        <text
          x={pad.left + pw / 2}
          y={H - 8}
          textAnchor="middle"
          className="bm-axis-title"
        >
          Mean credits per circuit
        </text>

        {pts.map((p, idx) => {
          const cx = sx(p.cost);
          const cy = sy(p.acc);
          const lpos = labelOffsets(idx, cx, cy);
          const isHot = hovered === p.pk;
          const r = isHot ? 8 : 6.2;
          return (
            <g
              key={p.pk}
              tabIndex={0}
              className="bm-scatter-point"
              onMouseEnter={() => setHovered(p.pk)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(p.pk)}
              onBlur={() => setHovered(null)}
              aria-label={`${p.meta.label}: ${fmtPct2(p.acc)} accuracy, ${fmtFixed(p.cost, 4)} credits`}
            >
              {p.meta.shape === 'diamond' && (
                <polygon
                  points={`${cx},${cy - r - 1} ${cx + r + 1},${cy} ${cx},${cy + r + 1} ${cx - r - 1},${cy}`}
                  fill={p.meta.colorVar}
                />
              )}
              {p.meta.shape === 'circle' && <circle cx={cx} cy={cy} r={r} fill={p.meta.colorVar} />}
              {p.meta.shape === 'square' && (
                <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} rx={1.5} fill={p.meta.colorVar} />
              )}
              {p.meta.shape === 'triangle' && (
                <polygon
                  points={`${cx},${cy - r - 1} ${cx + r + 1},${cy + r} ${cx - r - 1},${cy + r}`}
                  fill="var(--surface)"
                  stroke={p.meta.colorVar}
                  strokeWidth={2}
                />
              )}
              <text
                x={lpos.x}
                y={lpos.y}
                textAnchor={lpos.anchor}
                className="bm-point-label"
              >
                {p.meta.shortLabel}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="bm-scatter-readout" aria-live="polite">
        {activePoint ? (
          <>
            <strong>{activePoint.meta.label}</strong> &middot;{' '}
            <span className="mono">{fmtPct2(activePoint.acc)}</span> accuracy &middot;{' '}
            <span className="mono">{fmtFixed(activePoint.cost, 4)} cr</span>
          </>
        ) : (
          <span>Hover or focus any marker for exact values.</span>
        )}
      </div>
    </div>
  );
}

export function ForestPlotSvg({
  scenario,
  kind,
  noninferiorityMargin,
}: {
  scenario: BenchmarkScenario;
  kind: 'savings' | 'accuracy';
  noninferiorityMargin: number;
}) {
  const W = 520;
  const H = 216;
  const pad = { top: 34, right: 170, bottom: 34, left: 82 };
  const pw = W - pad.left - pad.right;
  const ph = H - pad.top - pad.bottom;

  const ec = scenario.metrics.eig_cost;
  const rows: Array<{
    ck: BenchmarkComparator;
    low: number;
    high: number;
    point: number;
    passed: boolean;
    statusLabel: string;
    tone: 'pass' | 'tie' | 'inconclusive' | 'fail';
  }> = COMPARATOR_ORDER.map((ck) => {
    const comp = scenario.bootstrap.eig_cost_comparisons[ck];
    const m = scenario.metrics[ck];
    if (kind === 'savings') {
      const st = getCostCriterionLabel(comp);
      return {
        ck,
        low: comp.savings.low,
        high: comp.savings.high,
        point: m.mean_cost - ec.mean_cost,
        passed: comp.cost_superiority,
        statusLabel: st.label,
        tone: st.tone,
      };
    }
    const st = getAccuracyCriterionLabel(comp);
    return {
      ck,
      low: comp.accuracy_difference.low,
      high: comp.accuracy_difference.high,
      point: ec.accuracy - m.accuracy,
      passed: comp.accuracy_noninferiority,
      statusLabel: st.label,
      tone: st.tone,
    };
  });

  let minVal = Math.min(...rows.map((r) => r.low));
  let maxVal = Math.max(...rows.map((r) => r.high));
  if (kind === 'savings') {
    minVal = Math.min(minVal, -0.05);
    maxVal = Math.max(maxVal, 0.08);
  } else {
    minVal = Math.min(minVal, -noninferiorityMargin - 0.012);
    maxVal = Math.max(maxVal, 0.015);
  }
  const span = Math.max(0.02, maxVal - minVal);
  const xMin = minVal - span * 0.1;
  const xMax = maxVal + span * 0.12;
  const sx = (v: number) => pad.left + ((v - xMin) / Math.max(1e-6, xMax - xMin)) * pw;
  const ticks = niceTicks(xMin, xMax, 5);
  const rowH = ph / rows.length;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="bm-svg bm-svg--forest"
      role="img"
      aria-label={
        kind === 'savings'
          ? 'Paired 95 percent confidence intervals for credit savings'
          : 'Paired 95 percent confidence intervals for global accuracy difference'
      }
    >
      {/* Positive / accepted shading */}
      {kind === 'savings' && xMax > 0 && (
        <rect
          x={Math.max(pad.left, sx(0))}
          y={pad.top}
          width={Math.max(0, W - pad.right - Math.max(pad.left, sx(0)))}
          height={ph}
          fill="var(--ok)"
          opacity={0.07}
        />
      )}
      {kind === 'accuracy' && xMax > -noninferiorityMargin && (
        <rect
          x={Math.max(pad.left, sx(-noninferiorityMargin))}
          y={pad.top}
          width={Math.max(0, W - pad.right - Math.max(pad.left, sx(-noninferiorityMargin)))}
          height={ph}
          fill="var(--ok)"
          opacity={0.07}
        />
      )}

      {ticks.map((t) => (
        <g key={`ft-${t}`}>
          <line
            x1={sx(t)}
            y1={pad.top}
            x2={sx(t)}
            y2={pad.top + ph}
            stroke="var(--line)"
            strokeOpacity={0.5}
          />
          <text
            x={sx(t)}
            y={pad.top + ph + 18}
            textAnchor="middle"
            className="bm-axis-tick"
          >
            {kind === 'savings' ? t.toFixed(2) : `${(t * 100).toFixed(1)} pp`}
          </text>
        </g>
      ))}

      {/* Reference lines with collision-free labels */}
      {kind === 'savings' ? (
        <>
          <line
            x1={sx(0)}
            y1={pad.top - 5}
            x2={sx(0)}
            y2={pad.top + ph}
            stroke="var(--ink)"
            strokeWidth={1.3}
            opacity={0.78}
          />
          <text
            x={sx(0)}
            y={pad.top - 12}
            textAnchor="middle"
            className="bm-ref-label"
            fill="var(--ink)"
          >
            0.00 cr
          </text>
        </>
      ) : (
        <>
          <line
            x1={sx(0)}
            y1={pad.top}
            x2={sx(0)}
            y2={pad.top + ph}
            stroke="var(--ink-muted)"
            strokeWidth={1}
            opacity={0.75}
          />
          <text
            x={sx(0) + 5}
            y={pad.top - 12}
            textAnchor="start"
            className="bm-ref-label"
            fill="var(--ink-muted)"
          >
            0.00 pp
          </text>
          <line
            x1={sx(-noninferiorityMargin)}
            y1={pad.top - 5}
            x2={sx(-noninferiorityMargin)}
            y2={pad.top + ph}
            stroke="var(--accent)"
            strokeWidth={1.4}
            strokeDasharray="4 3"
          />
          <text
            x={sx(-noninferiorityMargin) - 5}
            y={pad.top - 12}
            textAnchor="end"
            className="bm-ref-label"
            fill="var(--accent)"
          >
            −{(noninferiorityMargin * 100).toFixed(2)} pp
          </text>
        </>
      )}

      {rows.map((r, idx) => {
        const cy = pad.top + rowH * idx + rowH / 2;
        const loX = sx(r.low);
        const hiX = sx(r.high);
        const ptX = sx(r.point);
        const strokeCol =
          r.tone === 'pass'
            ? 'var(--ok)'
            : r.tone === 'tie'
              ? 'var(--ink-muted)'
              : r.tone === 'inconclusive'
                ? 'var(--warn)'
                : 'var(--danger)';
        const isZeroTie = Math.abs(r.high - r.low) < 1e-12;
        const ciText =
          kind === 'savings'
            ? `[${r.low.toFixed(4)}, ${r.high.toFixed(4)}] cr`
            : `[${fmtPpPlain(r.low)}, ${fmtPpPlain(r.high)}]`;

        return (
          <g key={r.ck}>
            <text
              x={pad.left - 10}
              y={cy + 4}
              textAnchor="end"
              className="bm-forest-row-label"
            >
              vs. {POLICY_META[r.ck].label}
            </text>
            {!isZeroTie && (
              <>
                <line
                  x1={loX}
                  y1={cy}
                  x2={hiX}
                  y2={cy}
                  stroke={strokeCol}
                  strokeWidth={2.4}
                  strokeLinecap="round"
                />
                <line x1={loX} y1={cy - 5} x2={loX} y2={cy + 5} stroke={strokeCol} strokeWidth={1.8} />
                <line x1={hiX} y1={cy - 5} x2={hiX} y2={cy + 5} stroke={strokeCol} strokeWidth={1.8} />
              </>
            )}
            <polygon
              points={`${ptX},${cy - 4.5} ${ptX + 4.5},${cy} ${ptX},${cy + 4.5} ${ptX - 4.5},${cy}`}
              fill={strokeCol}
            />
            <text x={W - pad.right + 12} y={cy - 4} className="bm-forest-ci mono">
              {ciText}
            </text>
            <text x={W - pad.right + 12} y={cy + 12} className="bm-forest-status" fill={strokeCol}>
              {r.statusLabel}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function BrierScoreSvg({ scenario }: { scenario: BenchmarkScenario }) {
  const W = 400;
  const H = 178;
  const pad = { top: 14, right: 62, bottom: 32, left: 78 };
  const pw = W - pad.left - pad.right;
  const ph = H - pad.top - pad.bottom;

  const rows = POLICY_DISPLAY_ORDER.map((pk) => {
    const val = scenario.metrics[pk].brier_score;
    const iv = scenario.bootstrap.intervals[pk].brier_score;
    return { pk, val, low: iv.low, high: iv.high, meta: POLICY_META[pk] };
  });
  const maxV = Math.max(0.02, ...rows.map((r) => Math.max(r.val, r.high))) * 1.15;
  const sx = (v: number) => pad.left + (Math.max(0, v) / maxV) * pw;
  const ticks = niceTicks(0, maxV, 4);
  const rowH = ph / rows.length;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="bm-svg"
      role="img"
      aria-label="Brier score calibration bars with 95 percent confidence intervals"
    >
      {ticks.map((t) => (
        <g key={`bt-${t}`}>
          <line
            x1={sx(t)}
            y1={pad.top}
            x2={sx(t)}
            y2={pad.top + ph}
            stroke="var(--line)"
            strokeOpacity={0.5}
          />
          <text
            x={sx(t)}
            y={pad.top + ph + 18}
            textAnchor="middle"
            className="bm-axis-tick"
          >
            {t.toFixed(2)}
          </text>
        </g>
      ))}
      {rows.map((r, idx) => {
        const cy = pad.top + rowH * idx + rowH / 2;
        const barW = Math.max(2, sx(r.val) - pad.left);
        return (
          <g key={r.pk}>
            <text
              x={pad.left - 10}
              y={cy + 4}
              textAnchor="end"
              className="bm-forest-row-label"
            >
              {r.meta.shortLabel}
            </text>
            <rect
              x={pad.left}
              y={cy - 9}
              width={barW}
              height={18}
              rx={3}
              fill={r.meta.colorVar}
              opacity={r.pk === 'eig_cost' ? 0.92 : 0.72}
            />
            <line
              x1={sx(r.low)}
              y1={cy}
              x2={sx(r.high)}
              y2={cy}
              stroke="var(--ink)"
              strokeWidth={1.3}
            />
            <line x1={sx(r.low)} y1={cy - 4} x2={sx(r.low)} y2={cy + 4} stroke="var(--ink)" strokeWidth={1.2} />
            <line x1={sx(r.high)} y1={cy - 4} x2={sx(r.high)} y2={cy + 4} stroke="var(--ink)" strokeWidth={1.2} />
            <text x={W - pad.right + 8} y={cy + 4} className="bm-axis-tick mono">
              {r.val.toFixed(4)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
