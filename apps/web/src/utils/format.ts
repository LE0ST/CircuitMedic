// Pure display-only formatting helpers. Never round or mutate stored API state.
// LicenseRef-MITNC-1.0

import type {
  CatalogResponse,
  CircuitNodeId,
  ComponentUnit,
  HypothesisId,
  MeasurementId,
  NodeId,
  Outcome,
  RecommendationReasonCode,
  SessionStatus,
} from '../types/api';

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

export function formatVoltageCompact(valueV: number): string {
  const abs = Math.abs(valueV);
  const decimals = abs >= 0.1 ? 2 : 3;
  const sign = valueV < 0 ? '-' : '';
  return `${sign}${abs.toFixed(decimals)} V`;
}

export function formatMeasurementLabel(node: NodeId, freqHz: number): string {
  const nodeName = node === 'A' ? 'Node A' : 'Output';
  let freqText: string;
  if (freqHz < 1000) {
    freqText = `${Math.round(freqHz)} Hz`;
  } else if (freqHz < 10000) {
    freqText = `${(freqHz / 1000).toFixed(2).replace(/\.?0+$/, '')} kHz`;
  } else {
    freqText = `${(freqHz / 1000).toFixed(1).replace(/\.0$/, '')} kHz`;
  }
  return `${nodeName} · ${freqText}`;
}

export function formatMeasurementShort(id: MeasurementId, catalog: CatalogResponse): string {
  const def = catalog.measurements.find((m) => m.id === id);
  return def ? formatMeasurementLabel(def.node, def.frequency_hz) : id;
}

export function formatStatusLabel(status: SessionStatus): string {
  switch (status) {
    case 'collecting':
      return 'Gathering readings';
    case 'ambiguous':
      return 'Tied readings';
    case 'ready':
      return 'Ready to diagnose';
    case 'insufficient_evidence':
      return 'Not enough evidence';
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

export function formatReasonPlain(code: RecommendationReasonCode, cost: number): string {
  switch (code) {
    case 'MAX_INFORMATION_PER_COST':
      return `This measurement is expected to provide useful information for ${cost === 1 ? '1 credit.' : `${cost} credits.`}`;
    case 'RESOLVE_R1_R2':
      return 'Measuring inside the circuit at Node A helps separate R1 doubled from R2 doubled.';
    case 'RESOLVE_H0_H2':
      return 'This measurement helps separate a healthy circuit from R2 doubled.';
  }
}

export function formatHypothesisLabel(id: HypothesisId): string {
  switch (id) {
    case 'H0':
      return 'Healthy circuit (no fault)';
    case 'H1':
      return 'R1 doubled (input resistor)';
    case 'H2':
      return 'R2 doubled (second resistor)';
    case 'H3':
      return 'C1 doubled (feedback capacitor)';
    case 'H4':
      return 'C2 doubled (ground capacitor)';
  }
}

export function formatHypothesisShort(id: HypothesisId): string {
  switch (id) {
    case 'H0':
      return 'Healthy circuit';
    case 'H1':
      return 'R1 doubled';
    case 'H2':
      return 'R2 doubled';
    case 'H3':
      return 'C1 doubled';
    case 'H4':
      return 'C2 doubled';
  }
}

export function formatOutcomeExplanationPlain(outcome: Outcome): string {
  const trueLabel = formatHypothesisLabel(outcome.true_hypothesis_id);
  if (outcome.selected_hypothesis_id === null) {
    return `You chose not to commit to a fault with the available evidence. The actual board condition was ${trueLabel}.`;
  }
  const selectedLabel = formatHypothesisLabel(outcome.selected_hypothesis_id);
  if (outcome.is_correct === true) {
    return outcome.evidence_sufficient
      ? `Your diagnosis matched the actual board condition: ${trueLabel}.`
      : `Your early diagnosis matched the actual board condition (${trueLabel}), though evidence had not yet reached the confidence target.`;
  }
  if (!outcome.evidence_sufficient) {
    return `Submitted early before reaching the confidence target. You selected ${selectedLabel}, while the actual condition was ${trueLabel}.`;
  }
  return `You selected ${selectedLabel}, while the actual board condition was ${trueLabel}.`;
}

export const NEGATIVE_ESTIMATE_WARNING =
  'Noisy estimate below zero. This is a limitation of the simulated measurement model.';
