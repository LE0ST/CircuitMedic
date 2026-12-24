// Native SVG & accessible CSS primitives for Benchmark Explorer (zero chart libraries).
// LicenseRef-MITNC-1.0

import { useEffect, useMemo, useRef, useState } from 'react';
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
import { formatAccuracyTick, layoutTradeoffScatter } from './scatterLayout';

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
  const [active, setActive] = useState<BenchmarkPolicy | null>(null);

  return (
    <div className="bm-bar-list" role="region" aria-label={ariaLabel}>
      {valueColumnLabel && (
        <div className="bm-bar-head" aria-hidden="true">
          <span>Strategy</span>
          <span />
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
        const isHot = active === row.policy;
        return (
          <div
            key={row.policy}
            className={`bm-bar-row${row.emphasize ? ' is-emphasized' : ''}${isHot ? ' is-hot' : ''}${active && !isHot ? ' is-dim' : ''}`}
            tabIndex={0}
            onMouseEnter={() => setActive(row.policy)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(row.policy)}
            onBlur={() => setActive(null)}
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

function ScatterMarkerShape({
  policy,
  cx,
  cy,
  r,
}: {
  policy: BenchmarkPolicy;
  cx: number;
  cy: number;
  r: number;
}) {
  const meta = POLICY_META[policy];
  if (meta.shape === 'diamond') {
    return (
      <polygon
        points={`${cx},${cy - r - 1} ${cx + r + 1},${cy} ${cx},${cy + r + 1} ${cx - r - 1},${cy}`}
        fill={meta.colorVar}
      />
    );
  }
  if (meta.shape === 'circle') {
    return <circle cx={cx} cy={cy} r={r} fill={meta.colorVar} />;
  }
  if (meta.shape === 'square') {
    return <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} rx={1.5} fill={meta.colorVar} />;
  }
  return (
    <polygon
      points={`${cx},${cy - r - 1} ${cx + r + 1},${cy + r} ${cx - r - 1},${cy + r}`}
      fill="var(--surface)"
      stroke={meta.colorVar}
      strokeWidth={2}
    />
  );
}

export function TradeoffScatterSvg({ scenario }: { scenario: BenchmarkScenario }) {
  const [pointerMarker, setPointerMarker] = useState<string | null>(null);
  const [focusedMarker, setFocusedMarker] = useState<string | null>(null);
  const hovered = pointerMarker ?? focusedMarker;
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [chartWidth, setChartWidth] = useState(560);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => setChartWidth(Math.max(280, Math.round(el.clientWidth)));
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => update());
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(
    () =>
      layoutTradeoffScatter(
        POLICY_DISPLAY_ORDER.map((policy) => ({
          policy,
          cost: scenario.metrics[policy].mean_cost,
          accuracy: scenario.metrics[policy].accuracy,
        })),
        { width: chartWidth, mobile: chartWidth < 520 },
      ),
    [scenario, chartWidth],
  );

  const activeMarker = hovered
    ? layout.markers.find((marker) => marker.policies.join('+') === hovered)
    : null;

  return (
    <div className={`bm-svg-wrap${layout.mobile ? ' is-mobile-chart' : ''}`} ref={wrapRef}>
      <p className="bm-plot-note">Upper-left is better (lower cost, higher accuracy)</p>
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className={`bm-svg bm-svg--scatter${layout.mobile ? ' bm-svg--scatter-mobile' : ''}`}
        role="group"
        aria-label={`Accuracy versus mean cost scatter plot for ${scenario.scenario}`}
      >
        <rect
          x={layout.plot.x}
          y={layout.plot.y}
          width={layout.plot.width}
          height={layout.plot.height}
          fill="var(--surface-2)"
          opacity={0.28}
          rx={5}
        />
        {layout.xTicks.map((t) => (
          <g key={`xt-${t}`}>
            <line
              x1={layout.sx(t)}
              y1={layout.plot.y}
              x2={layout.sx(t)}
              y2={layout.plot.y + layout.plot.height}
              stroke="var(--line)"
              strokeOpacity={0.42}
            />
            <text
              x={layout.sx(t)}
              y={layout.plot.y + layout.plot.height + 18}
              textAnchor="middle"
              className="bm-axis-tick"
            >
              {t.toFixed(2)}
            </text>
          </g>
        ))}
        {layout.yTicks.map((t) => (
          <g key={`yt-${t}`}>
            <line
              x1={layout.plot.x}
              y1={layout.sy(t)}
              x2={layout.plot.x + layout.plot.width}
              y2={layout.sy(t)}
              stroke="var(--line)"
              strokeOpacity={0.5}
            />
            <text
              x={layout.plot.x - 8}
              y={layout.sy(t) + 4}
              textAnchor="end"
              className="bm-axis-tick"
            >
              {formatAccuracyTick(t)}
            </text>
          </g>
        ))}
        <text
          x={layout.yTitle.x}
          y={layout.yTitle.y}
          textAnchor="start"
          className="bm-axis-title bm-axis-title--y"
        >
          {layout.yTitle.text}
        </text>
        <text
          x={layout.plot.x + layout.plot.width / 2}
          y={layout.height - 8}
          textAnchor="middle"
          className="bm-axis-title"
        >
          Mean credits per circuit
        </text>

        {activeMarker && (
          <g className="bm-scatter-guides" aria-hidden="true">
            <line
              x1={activeMarker.cx}
              y1={layout.plot.y}
              x2={activeMarker.cx}
              y2={layout.plot.y + layout.plot.height}
              stroke="var(--ink-muted)"
              strokeDasharray="3 3"
              strokeOpacity={0.7}
            />
            <line
              x1={layout.plot.x}
              y1={activeMarker.cy}
              x2={layout.plot.x + layout.plot.width}
              y2={activeMarker.cy}
              stroke="var(--ink-muted)"
              strokeDasharray="3 3"
              strokeOpacity={0.7}
            />
          </g>
        )}

        {layout.markers.map((marker) => {
          const key = marker.policies.join('+');
          const isHot = hovered === key;
          const dim = Boolean(hovered) && !isHot;
          const r = isHot ? marker.r + 1.3 : marker.r;
          const aria = marker.policies
            .map((policy) => {
              const meta = POLICY_META[policy];
              return `${meta.label}: ${fmtPct2(marker.accuracy)} accuracy, ${fmtFixed(marker.cost, 4)} credits`;
            })
            .join('; ');
          return (
            <g
              key={key}
              tabIndex={0}
              className={`bm-scatter-point${isHot ? ' is-hot' : ''}${dim ? ' is-dim' : ''}`}
              onClick={(e) => e.currentTarget.focus()}
              onMouseEnter={() => setPointerMarker(key)}
              onMouseLeave={() => setPointerMarker(null)}
              onFocus={() => {
                setPointerMarker(null);
                setFocusedMarker(key);
              }}
              onBlur={() => setFocusedMarker(null)}
              aria-label={aria}
            >
              <circle
                cx={marker.cx}
                cy={marker.cy}
                r={Math.max(18, r + 8)}
                fill="transparent"
              />
              {marker.composite ? (
                <>
                  <ScatterMarkerShape policy="eig_cost" cx={marker.cx} cy={marker.cy} r={r + 1.4} />
                  <ScatterMarkerShape policy="eig" cx={marker.cx} cy={marker.cy} r={Math.max(3.4, r - 3.1)} />
                </>
              ) : (
                <ScatterMarkerShape policy={marker.policies[0]} cx={marker.cx} cy={marker.cy} r={r} />
              )}
              <text
                x={marker.labelX}
                y={marker.labelY}
                textAnchor={marker.anchor}
                className="bm-point-label"
              >
                {marker.label}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="bm-scatter-readout" aria-live="polite">
        {activeMarker ? (
          <>
            <strong>
              {activeMarker.policies.map((policy) => POLICY_META[policy].label).join(' and ')}
            </strong>
            {activeMarker.composite ? ' share the same aggregate result · ' : ' · '}
            <span className="mono">{fmtPct2(activeMarker.accuracy)}</span> accuracy &middot;{' '}
            <span className="mono">{fmtFixed(activeMarker.cost, 4)} cr</span>
          </>
        ) : (
          <span>Tap or focus any marker for exact values.</span>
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
  const chart = useRef<SVGSVGElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const host = chart.current?.parentElement;
    if (!host || typeof ResizeObserver === 'undefined') return;
    const update = () => setCompact(host.clientWidth < 510);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);
  const W = compact ? 280 : 600;
  const H = compact ? 354 : 228;
  const pad = compact
    ? { top: 44, right: 28, bottom: 30, left: 30 }
    : { top: 34, right: 214, bottom: 36, left: 88 };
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
  const ticks = niceTicks(xMin, xMax, compact ? 3 : 5);
  const rowH = ph / rows.length;
  const [hovered, setHovered] = useState<BenchmarkComparator | null>(null);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      ref={chart}
      className={compact ? 'bm-svg bm-svg--forest is-compact' : 'bm-svg bm-svg--forest'}
      role="group"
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
            x={compact ? Math.min(W - 56, sx(0)) : sx(0) + 5}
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
            x={compact ? sx(-noninferiorityMargin) : sx(-noninferiorityMargin) - 5}
            y={compact ? 13 : pad.top - 12}
            textAnchor={compact ? 'middle' : 'end'}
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
        const isDegenerate = Math.abs(r.high - r.low) < 1e-12;
        const ciText =
          kind === 'savings'
            ? `[${r.low.toFixed(4)}, ${r.high.toFixed(4)}] cr`
            : `[${fmtPpPlain(r.low)}, ${fmtPpPlain(r.high)}]`;
        const pointText =
          kind === 'savings' ? `${r.point.toFixed(4)} cr` : fmtPpPlain(r.point);
        const isHot = hovered === r.ck;

        return (
          <g
            key={r.ck}
            tabIndex={0}
            className={`bm-forest-row${isHot ? ' is-hot' : ''}`}
            onMouseEnter={() => setHovered(r.ck)}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered(r.ck)}
            onBlur={() => setHovered(null)}
            aria-label={`Versus ${POLICY_META[r.ck].label}: point ${pointText}, interval ${ciText}, ${r.statusLabel}`}
          >
            <text
              x={compact ? 8 : pad.left - 10}
              y={compact ? cy - 16 : cy + 4}
              textAnchor={compact ? 'start' : 'end'}
              className="bm-forest-row-label"
            >
              vs. {POLICY_META[r.ck].label}
            </text>
            {isDegenerate ? (
              <line
                x1={loX}
                y1={cy - 7}
                x2={loX}
                y2={cy + 7}
                stroke={strokeCol}
                strokeWidth={2.2}
              />
            ) : (
              <>
                <line
                  x1={loX}
                  y1={cy}
                  x2={hiX}
                  y2={cy}
                  stroke={strokeCol}
                  strokeWidth={isHot ? 3 : 2.2}
                  strokeLinecap="round"
                  opacity={0.78}
                />
                <line x1={loX} y1={cy - 6} x2={loX} y2={cy + 6} stroke={strokeCol} strokeWidth={1.8} />
                <line x1={hiX} y1={cy - 6} x2={hiX} y2={cy + 6} stroke={strokeCol} strokeWidth={1.8} />
              </>
            )}
            <polygon
              points={`${ptX},${cy - 5.2} ${ptX + 5.2},${cy} ${ptX},${cy + 5.2} ${ptX - 5.2},${cy}`}
              fill="var(--surface)"
              stroke={strokeCol}
              strokeWidth={1.8}
            />
            <circle cx={ptX} cy={cy} r={1.7} fill={strokeCol} />
            <text x={compact ? 8 : W - pad.right + 12} y={compact ? cy + 23 : cy - 4} className="bm-forest-ci mono">
              {ciText}
            </text>
            <text x={compact ? 8 : W - pad.right + 12} y={compact ? cy + 39 : cy + 12} className="bm-forest-status" fill={strokeCol}>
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
