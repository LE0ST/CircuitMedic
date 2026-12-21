// Pure display-only formatting helpers. Never round or mutate stored API state.

import type { CircuitNodeId, ComponentUnit, HypothesisId, RecommendationReasonCode, SessionStatus } from '../types/api';

export function displayNodeLabel(node: CircuitNodeId): string {
  switch (node) {
    case 'VIN':
      return 'Vin';
    case 'VOUT':
      return 'Vout';
    case 'A':
      return 'A';
    case 'B':
      return 'B';
    case 'GND':
      return 'GND';
  }
}

export function formatFrequencyHz(hz: number): string {
  if (hz >= 1000) {
    return `${hz.toLocaleString('en-US', { maximumFractionDigits: 2 })} Hz`;
  }
  return `${hz.toLocaleString('en-US', { maximumFractionDigits: 2 })} Hz`;
}

export function formatVoltageV(valueV: number): string {
  const sign = valueV < 0 ? '-' : '';
  return `${sign}${Math.abs(valueV).toFixed(4)} V`;
}

export function formatComponentValue(value: number, unit: ComponentUnit): string {
  if (unit === 'ohm') {
    if (value >= 1000) {
      return `${(value / 1000).toLocaleString('en-US', { maximumFractionDigits: 2 })} k\u03A9`;
    }
    return `${value.toLocaleString('en-US', { maximumFractionDigits: 2 })} \u03A9`;
  }
  if (value < 1e-6) {
    return `${(value * 1e9).toLocaleString('en-US', { maximumFractionDigits: 2 })} nF`;
  }
  if (value < 1e-3) {
    return `${(value * 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 })} \u00B5F`;
  }
  return `${value} F`;
}

export function formatPercent(probability: number): string {
  return `${(probability * 100).toFixed(1)}%`;
}

export function normalizeNegativeZeroForDisplay(value: number, decimals = 3): number {
  if (!Number.isFinite(value)) return value;
  const rounded = Number(value.toFixed(decimals));
  return Object.is(rounded, -0) || rounded === 0 ? 0 : value;
}

export function formatBits(bits: number): string {
  const safe = normalizeNegativeZeroForDisplay(bits, 3);
  return `${safe.toFixed(3)} bits`;
}

export function formatExpectedPerCredit(bitsPerCredit: number): string {
  const safe = normalizeNegativeZeroForDisplay(bitsPerCredit, 3);
  return `${safe.toFixed(3)} bits / cr`;
}

export function formatStatusLabel(status: SessionStatus): string {
  switch (status) {
    case 'collecting':
      return 'Collecting Evidence';
    case 'ambiguous':
      return 'Nominal Ambiguity';
    case 'ready':
      return 'Ready to Diagnose';
    case 'insufficient_evidence':
      return 'Insufficient Evidence';
    case 'diagnosed':
      return 'Diagnosed';
    case 'abstained':
      return 'Abstained';
  }
}

export function formatStatusIcon(status: SessionStatus): string {
  switch (status) {
    case 'collecting':
      return '◉';
    case 'ambiguous':
      return '⇄';
    case 'ready':
      return '✓';
    case 'insufficient_evidence':
      return '⚠';
    case 'diagnosed':
      return '■';
    case 'abstained':
      return '⊘';
  }
}

export function formatReasonCodeLabel(code: RecommendationReasonCode): string {
  switch (code) {
    case 'MAX_INFORMATION_PER_COST':
      return 'Highest expected information per credit';
    case 'RESOLVE_R1_R2':
      return 'Breaks R1/R2 output swap symmetry';
    case 'RESOLVE_H0_H2':
      return 'Breaks nominal H0/H2 node A equivalence';
  }
}

export function formatHypothesisShort(id: HypothesisId): string {
  return id;
}

export const NEGATIVE_ESTIMATE_WARNING =
  'Noisy estimate below zero. This is a limitation of the simulated measurement model.';
