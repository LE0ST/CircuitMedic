// Pure presentation metadata and formatting helpers for Benchmark Explorer.
// ZERO hardcoded scientific results or computed statistical gates live here.
// LicenseRef-MITNC-1.1

import type { BenchmarkPolicy, HypothesisId } from '../../types/api';
import type {
  BenchmarkComparator,
  BenchmarkComparison,
  BenchmarkScenario,
  BenchmarkScenarioId,
} from '../../types/benchmark';

export type BenchmarkViewId = 'overview' | 'explore' | 'evidence';

export type ExploreMetricId =
  | 'accuracy'
  | 'mean_cost'
  | 'mean_measurements'
  | 'coverage'
  | 'confident_errors';

export interface PolicyMeta {
  key: BenchmarkPolicy;
  label: string;
  shortLabel: string;
  roleTag: string;
  colorVar: string;
  shape: 'diamond' | 'circle' | 'square' | 'triangle';
  dashArray: string;
  description: string;
}

export const POLICY_DISPLAY_ORDER: readonly BenchmarkPolicy[] = [
  'eig_cost',
  'eig',
  'fixed',
  'random',
] as const;

export const COMPARATOR_ORDER: readonly BenchmarkComparator[] = [
  'random',
  'fixed',
  'eig',
] as const;

export const POLICY_META: Record<BenchmarkPolicy, PolicyMeta> = {
  eig_cost: {
    key: 'eig_cost',
    label: 'EIG / Cost',
    shortLabel: 'EIG/Cost',
    roleTag: 'CircuitMedic',
    colorVar: 'var(--bm-pol-eig-cost)',
    shape: 'diamond',
    dashArray: '',
    description:
      'Chooses the measurement expected to reduce uncertainty the most per credit spent.',
  },
  eig: {
    key: 'eig',
    label: 'EIG',
    shortLabel: 'EIG',
    roleTag: 'Information only',
    colorVar: 'var(--bm-pol-eig)',
    shape: 'circle',
    dashArray: '6 3',
    description:
      'Chooses the measurement expected to reduce uncertainty the most, ignoring probe cost.',
  },
  fixed: {
    key: 'fixed',
    label: 'Fixed',
    shortLabel: 'Fixed',
    roleTag: 'Baseline',
    colorVar: 'var(--bm-pol-fixed)',
    shape: 'square',
    dashArray: '8 3 2 3',
    description:
      'Follows the same predetermined sequence of measurements until stopping or running out of budget.',
  },
  random: {
    key: 'random',
    label: 'Random',
    shortLabel: 'Random',
    roleTag: 'Baseline',
    colorVar: 'var(--bm-pol-random)',
    shape: 'triangle',
    dashArray: '2 3',
    description:
      'Picks any affordable unused measurement at random.',
  },
};

export interface ScenarioPresentationMeta {
  id: BenchmarkScenarioId;
  title: string;
  shortTitle: string;
  compactParams: (s: BenchmarkScenario) => string;
  group: 'primary' | 'shift' | 'sensitivity';
}

export const SCENARIO_META: Record<BenchmarkScenarioId, ScenarioPresentationMeta> = {
  primary: {
    id: 'primary',
    title: 'Normal conditions',
    shortTitle: 'Normal',
    compactParams: (s) => `${fmtTol(s.tolerance)} · ${fmtMv(s.generation_sigma_v)}`,
    group: 'primary',
  },
  tolerance: {
    id: 'tolerance',
    title: 'Component variation',
    shortTitle: 'Variation',
    compactParams: (s) => `${fmtTol(s.tolerance)} · ${fmtMv(s.generation_sigma_v)}`,
    group: 'shift',
  },
  noise: {
    id: 'noise',
    title: 'High measurement noise',
    shortTitle: 'High noise',
    compactParams: (s) => `${fmtTol(s.tolerance)} · ${fmtMv(s.generation_sigma_v)}`,
    group: 'shift',
  },
  combined: {
    id: 'combined',
    title: 'Combined conditions',
    shortTitle: 'Combined',
    compactParams: (s) => `${fmtTol(s.tolerance)} · ${fmtMv(s.generation_sigma_v)}`,
    group: 'shift',
  },
  primary_noise_5mv: {
    id: 'primary_noise_5mv',
    title: 'Lower noise (5 mV)',
    shortTitle: '5 mV noise',
    compactParams: (s) => `${fmtTol(s.tolerance)} · ${fmtMv(s.generation_sigma_v)}`,
    group: 'sensitivity',
  },
  primary_noise_15mv: {
    id: 'primary_noise_15mv',
    title: 'Moderate noise (15 mV)',
    shortTitle: '15 mV noise',
    compactParams: (s) => `${fmtTol(s.tolerance)} · ${fmtMv(s.generation_sigma_v)}`,
    group: 'sensitivity',
  },
  primary_cost_1: {
    id: 'primary_cost_1',
    title: 'Equal probe cost (1 cr)',
    shortTitle: 'Equal cost (1 cr)',
    compactParams: (s) => `${s.internal_cost} cr internal`,
    group: 'sensitivity',
  },
  primary_cost_3: {
    id: 'primary_cost_3',
    title: 'Higher internal cost (3 cr)',
    shortTitle: 'Internal cost (3 cr)',
    compactParams: (s) => `${s.internal_cost} cr internal`,
    group: 'sensitivity',
  },
};

export const CIRCUIT_CONDITION_LABELS: Record<
  HypothesisId,
  { name: string; code: HypothesisId }
> = {
  H0: { name: 'Healthy circuit', code: 'H0' },
  H1: { name: 'R1 doubled — input resistor', code: 'H1' },
  H2: { name: 'R2 doubled — second resistor', code: 'H2' },
  H3: { name: 'C1 doubled — feedback capacitor', code: 'H3' },
  H4: { name: 'C2 doubled — ground capacitor', code: 'H4' },
};

export const PRIMARY_CONDITION_IDS: readonly BenchmarkScenarioId[] = [
  'primary',
  'tolerance',
  'noise',
  'combined',
] as const;

export const EXTRA_SCENARIO_IDS: readonly BenchmarkScenarioId[] = [
  'primary_noise_5mv',
  'primary_noise_15mv',
  'primary_cost_1',
  'primary_cost_3',
] as const;

export function fmtPct2(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'N/A';
  return `${(value * 100).toFixed(2)}%`;
}

export function fmtInt(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

export function fmtFixed(value: number, digits = 2): string {
  return value.toFixed(digits);
}

export function fmtTol(tol: number): string {
  const pct = tol * 100;
  return `±${Number.isInteger(pct) ? pct.toFixed(0) : pct.toFixed(1)}%`;
}

export function fmtMv(volts: number): string {
  const mv = volts * 1000;
  return `${Number.isInteger(mv) ? mv.toFixed(0) : mv.toFixed(1)} mV`;
}

export function fmtSignedPp(fraction: number): string {
  const pp = fraction * 100;
  const sign = pp > 0 ? '+' : pp < 0 ? '−' : '';
  return `${sign}${Math.abs(pp).toFixed(2)} pp`;
}

export function fmtPpPlain(fraction: number): string {
  const pp = fraction * 100;
  const sign = pp < 0 ? '−' : '';
  return `${sign}${Math.abs(pp).toFixed(2)} pp`;
}

export function isExactZeroTie(comp: BenchmarkComparison): boolean {
  return (
    !comp.cost_superiority &&
    comp.savings.low === 0 &&
    comp.savings.high === 0 &&
    comp.accuracy_difference.low === 0 &&
    comp.accuracy_difference.high === 0
  );
}

export function getCostCriterionLabel(comp: BenchmarkComparison): {
  label: string;
  tone: 'pass' | 'tie' | 'inconclusive';
} {
  if (comp.cost_superiority) {
    return { label: 'Lower cost demonstrated', tone: 'pass' };
  }
  if (isExactZeroTie(comp)) {
    return { label: 'Exact aggregate tie (equal pricing)', tone: 'tie' };
  }
  return { label: 'Cost savings remain inconclusive', tone: 'inconclusive' };
}

export function getAccuracyCriterionLabel(comp: BenchmarkComparison): {
  label: string;
  tone: 'pass' | 'fail';
} {
  if (comp.accuracy_noninferiority) {
    return { label: 'Accuracy within the accepted margin', tone: 'pass' };
  }
  return { label: 'Margin not demonstrated', tone: 'fail' };
}

export function niceTicks(minVal: number, maxVal: number, targetCount = 5): number[] {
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
  return ticks.length ? ticks : [minVal, maxVal];
}
