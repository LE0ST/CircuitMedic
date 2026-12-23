// Adaptive scatter layout for Benchmark trade-off plots.
// Data coordinates stay exact; only label placement is adjusted.
// LicenseRef-MITNC-1.0

import type { BenchmarkPolicy } from '../../types/api';
import { POLICY_DISPLAY_ORDER, POLICY_META } from './benchmarkMeta';

export interface ScatterPointInput {
  policy: BenchmarkPolicy;
  cost: number;
  accuracy: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LaidOutMarker {
  policies: BenchmarkPolicy[];
  cost: number;
  accuracy: number;
  cx: number;
  cy: number;
  r: number;
  label: string;
  labelX: number;
  labelY: number;
  anchor: 'start' | 'middle' | 'end';
  composite: boolean;
}

export interface ScatterLayout {
  width: number;
  height: number;
  mobile: boolean;
  pad: { top: number; right: number; bottom: number; left: number };
  plot: Box;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  xTicks: number[];
  yTicks: number[];
  yTickLabels: string[];
  yTitle: { text: string; x: number; y: number };
  yTitleBox: Box;
  yTickBoxes: Box[];
  xTickBoxes: Box[];
  xTitleBox: Box;
  markers: LaidOutMarker[];
  sx: (cost: number) => number;
  sy: (accuracy: number) => number;
}

const LABEL_CHAR_W = 6.35;
const LABEL_H = 13;
const TICK_CHAR_W = 6.4;
const TICK_H = 12;

export function boxesOverlap(a: Box, b: Box, gap = 1.5): boolean {
  return !(
    a.x + a.width + gap <= b.x ||
    b.x + b.width + gap <= a.x ||
    a.y + a.height + gap <= b.y ||
    b.y + b.height + gap <= a.y
  );
}

export function boxInside(inner: Box, outer: Box, pad = 1): boolean {
  return (
    inner.x >= outer.x + pad &&
    inner.y >= outer.y + pad &&
    inner.x + inner.width <= outer.x + outer.width - pad &&
    inner.y + inner.height <= outer.y + outer.height - pad
  );
}

export function formatAccuracyTick(value: number): string {
  const pct = value * 100;
  if (Math.abs(pct - Math.round(pct)) < 0.051) {
    return `${Math.round(pct)}%`;
  }
  return `${pct.toFixed(2)}%`;
}

function estimateLabelBox(text: string, x: number, y: number, anchor: 'start' | 'middle' | 'end'): Box {
  const width = Math.max(28, text.length * LABEL_CHAR_W);
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return { x: left, y: y - LABEL_H + 2, width, height: LABEL_H };
}

function estimateTickBox(text: string, x: number, y: number, anchor: 'start' | 'middle' | 'end'): Box {
  const width = Math.max(18, text.length * TICK_CHAR_W);
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return { x: left, y: y - TICK_H + 2, width, height: TICK_H };
}

function markerBox(cx: number, cy: number, r: number): Box {
  return { x: cx - r - 1, y: cy - r - 1, width: (r + 1) * 2, height: (r + 1) * 2 };
}

function niceTicksLocal(minVal: number, maxVal: number, targetCount: number): number[] {
  const span = maxVal - minVal;
  if (!Number.isFinite(span) || span <= 0) return [minVal];
  const rawStep = span / Math.max(1, targetCount - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  let step = mag;
  if (norm > 5) step = 10 * mag;
  else if (norm > 2.5) step = 5 * mag;
  else if (norm > 1.2) step = 2 * mag;
  const start = Math.floor(minVal / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= maxVal + step * 0.5; v += step) {
    const rounded = Math.abs(v) < 1e-12 ? 0 : Number(v.toFixed(10));
    if (rounded >= minVal - step * 0.01 && rounded <= maxVal + step * 0.01) {
      ticks.push(rounded);
    }
  }
  return ticks;
}

function accuracyTicks(yMin: number, yMax: number, mobile: boolean): number[] {
  const spanPct = (yMax - yMin) * 100;
  const stepPct = spanPct <= (mobile ? 8 : 12) ? 1 : spanPct <= 24 ? 2 : 5;
  const start = Math.ceil(yMin * 100 - 1e-9);
  const end = Math.floor(yMax * 100 + 1e-9);
  const ticks: number[] = [];
  const first = Math.ceil(start / stepPct) * stepPct;
  for (let pct = first; pct <= end; pct += stepPct) {
    ticks.push(Number((pct / 100).toFixed(4)));
  }
  return ticks.length > 0 ? ticks : niceTicksLocal(yMin, yMax, 5).filter((t) => t <= 1.0001);
}

function groupCoincident(points: ScatterPointInput[]): ScatterPointInput[][] {
  const groups: ScatterPointInput[][] = [];
  for (const point of points) {
    const match = groups.find(
      (group) =>
        Math.abs(group[0].cost - point.cost) < 1e-9 &&
        Math.abs(group[0].accuracy - point.accuracy) < 1e-9,
    );
    if (match) match.push(point);
    else groups.push([point]);
  }
  return groups;
}

export function layoutTradeoffScatter(
  points: ScatterPointInput[],
  size: { width?: number; height?: number; mobile?: boolean } = {},
): ScatterLayout {
  const width = Math.max(280, size.width ?? 560);
  const mobile = size.mobile ?? width < 520;
  const height = size.height ?? (mobile ? 360 : 328);
  const yTickLabelsPreview = ['100%', '98%'];
  const tickCol = Math.max(...yTickLabelsPreview.map((label) => label.length * TICK_CHAR_W)) + 10;
  const pad = {
    top: mobile ? 30 : 28,
    right: mobile ? 16 : 22,
    bottom: mobile ? 54 : 48,
    left: Math.ceil(tickCol + 8),
  };
  const plot: Box = {
    x: pad.left,
    y: pad.top,
    width: width - pad.left - pad.right,
    height: height - pad.top - pad.bottom,
  };
  const innerPad = mobile ? 18 : 16;

  const costs = points.map((p) => p.cost);
  const accs = points.map((p) => p.accuracy);
  const minC = Math.min(...costs);
  const maxC = Math.max(...costs);
  const cPad = Math.max(0.14, (maxC - minC) * 0.22);
  const xMin = Math.max(0, minC - cPad);
  const xMax = maxC + cPad;

  const minA = Math.min(...accs);
  const maxA = Math.max(...accs);
  const aSpan = Math.max(0.03, maxA - minA);
  const yMin = Math.max(0, minA - aSpan * 0.28);
  const yMax = maxA >= 0.97 ? 1 : Math.min(1, Math.max(maxA + aSpan * 0.18, maxA + 0.008));

  const sx = (c: number) =>
    plot.x + innerPad + ((c - xMin) / Math.max(1e-6, xMax - xMin)) * (plot.width - innerPad * 2);
  const sy = (a: number) =>
    plot.y +
    innerPad +
    (1 - (a - yMin) / Math.max(1e-6, yMax - yMin)) * (plot.height - innerPad * 2);

  const xTicks = niceTicksLocal(xMin, xMax, mobile ? 4 : 5);
  const yTicks = accuracyTicks(yMin, yMax, mobile);
  const yTickLabels = yTicks.map((t) => formatAccuracyTick(t));
  const yTitle = { text: 'Accuracy (%)', x: pad.left, y: 16 };
  const yTitleBox: Box = {
    x: yTitle.x,
    y: 4,
    width: yTitle.text.length * 6.6,
    height: 14,
  };
  const yTickBoxes = yTicks.map((t, idx) =>
    estimateTickBox(yTickLabels[idx], plot.x - 8, sy(t) + 4, 'end'),
  );
  const xTickBoxes = xTicks.map((t) =>
    estimateTickBox(t.toFixed(2), sx(t), plot.y + plot.height + 18, 'middle'),
  );
  const xTitle = 'Mean credits per circuit';
  const xTitleBox: Box = {
    x: plot.x + plot.width / 2 - (xTitle.length * 5.6) / 2,
    y: height - 16,
    width: xTitle.length * 5.6,
    height: 13,
  };

  const groups = groupCoincident(
    POLICY_DISPLAY_ORDER.flatMap((policy) => {
      const found = points.find((p) => p.policy === policy);
      return found ? [found] : [];
    }),
  );

  const occupied: Box[] = [...yTickBoxes, yTitleBox];
  const markers: LaidOutMarker[] = [];

  for (const group of groups) {
    const policies = group.map((g) => g.policy);
    const cost = group[0].cost;
    const accuracy = group[0].accuracy;
    const cx = sx(cost);
    const cy = sy(accuracy);
    const composite = policies.length > 1;
    const baseR = mobile ? 9.2 : 7.1;
    const r = composite ? baseR + 1.2 : policies[0] === 'eig_cost' ? baseR : baseR - 0.8;
    const label = policies.map((p) => POLICY_META[p].shortLabel).join(' · ');
    occupied.push(markerBox(cx, cy, r));

    const candidates: Array<{
      x: number;
      y: number;
      anchor: 'start' | 'middle' | 'end';
    }> = [
      { x: cx + r + 7, y: cy + 4, anchor: 'start' },
      { x: cx - r - 7, y: cy + 4, anchor: 'end' },
      { x: cx, y: cy - r - 8, anchor: 'middle' },
      { x: cx, y: cy + r + 14, anchor: 'middle' },
      { x: cx + r + 6, y: cy - r - 4, anchor: 'start' },
      { x: cx - r - 6, y: cy - r - 4, anchor: 'end' },
      { x: cx + r + 6, y: cy + r + 12, anchor: 'start' },
      { x: cx - r - 6, y: cy + r + 12, anchor: 'end' },
      { x: cx + r + 7, y: cy - 10, anchor: 'start' },
      { x: cx - r - 7, y: cy + 16, anchor: 'end' },
    ];

    let chosen = candidates[0];
    let chosenBox = estimateLabelBox(label, chosen.x, chosen.y, chosen.anchor);
    let bestScore = Number.POSITIVE_INFINITY;

    for (const candidate of candidates) {
      const box = estimateLabelBox(label, candidate.x, candidate.y, candidate.anchor);
      let score = 0;
      if (!boxInside(box, plot, 2)) score += 80;
      if (!boxInside(box, { x: 2, y: 2, width: width - 4, height: height - 4 }, 0)) score += 120;
      for (const other of occupied) {
        if (boxesOverlap(box, other, 2)) score += 40;
      }
      const dist = Math.hypot(candidate.x - cx, candidate.y - cy);
      score += dist * 0.08;
      if (score < bestScore) {
        bestScore = score;
        chosen = candidate;
        chosenBox = box;
      }
    }

    occupied.push(chosenBox);
    markers.push({
      policies,
      cost,
      accuracy,
      cx,
      cy,
      r,
      label,
      labelX: chosen.x,
      labelY: chosen.y,
      anchor: chosen.anchor,
      composite,
    });
  }

  return {
    width,
    height,
    mobile,
    pad,
    plot,
    xMin,
    xMax,
    yMin,
    yMax,
    xTicks,
    yTicks,
    yTickLabels,
    yTitle,
    yTitleBox,
    yTickBoxes,
    xTickBoxes,
    xTitleBox,
    markers,
    sx,
    sy,
  };
}

export function scatterLabelBoxes(layout: ScatterLayout): Box[] {
  return layout.markers.map((m) => estimateLabelBox(m.label, m.labelX, m.labelY, m.anchor));
}

export function scatterMarkerBoxes(layout: ScatterLayout): Box[] {
  return layout.markers.map((m) => markerBox(m.cx, m.cy, m.r));
}

export function scatterAnnotationBoxes(layout: ScatterLayout): Box[] {
  return [layout.yTitleBox, layout.xTitleBox, ...layout.yTickBoxes, ...layout.xTickBoxes];
}
