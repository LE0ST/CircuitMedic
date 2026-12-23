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
  pad: { top: number; right: number; bottom: number; left: number };
  plot: Box;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  xTicks: number[];
  yTicks: number[];
  markers: LaidOutMarker[];
  sx: (cost: number) => number;
  sy: (accuracy: number) => number;
}

const LABEL_CHAR_W = 6.35;
const LABEL_H = 13;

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

function estimateLabelBox(text: string, x: number, y: number, anchor: 'start' | 'middle' | 'end'): Box {
  const width = Math.max(28, text.length * LABEL_CHAR_W);
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return { x: left, y: y - LABEL_H + 2, width, height: LABEL_H };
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
  size: { width?: number; height?: number } = {},
): ScatterLayout {
  const width = size.width ?? 560;
  const height = size.height ?? 318;
  const pad = { top: 16, right: 26, bottom: 46, left: 62 };
  const plot: Box = {
    x: pad.left,
    y: pad.top,
    width: width - pad.left - pad.right,
    height: height - pad.top - pad.bottom,
  };
  const innerPad = 16;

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

  const xTicks = niceTicksLocal(xMin, xMax, 5);
  const yTicks = niceTicksLocal(yMin, yMax, 5).filter((t) => t <= 1.0001);

  const groups = groupCoincident(
    POLICY_DISPLAY_ORDER.flatMap((policy) => {
      const found = points.find((p) => p.policy === policy);
      return found ? [found] : [];
    }),
  );

  const occupied: Box[] = [];
  const markers: LaidOutMarker[] = [];

  for (const group of groups) {
    const policies = group.map((g) => g.policy);
    const cost = group[0].cost;
    const accuracy = group[0].accuracy;
    const cx = sx(cost);
    const cy = sy(accuracy);
    const composite = policies.length > 1;
    const r = composite ? 8.2 : policies[0] === 'eig_cost' ? 7.1 : 6.2;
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
    pad,
    plot,
    xMin,
    xMax,
    yMin,
    yMax,
    xTicks,
    yTicks,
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
