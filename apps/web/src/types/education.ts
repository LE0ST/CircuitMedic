// Exact runtime types & validator for contracts/education.openapi.json v1.0.0
// LicenseRef-MITNC-1.0

import type { HypothesisId, MeasurementId } from './api';

export const EXPECTED_HYPOTHESIS_IDS: readonly HypothesisId[] = ['H0', 'H1', 'H2', 'H3', 'H4'];
export const EXPECTED_MEASUREMENT_IDS: readonly MeasurementId[] = [
  'M01',
  'M02',
  'M03',
  'M04',
  'M05',
  'M06',
];

export interface NominalSignatureRow {
  hypothesis_id: HypothesisId;
  measurements: Record<MeasurementId, number>;
}

export interface NominalSignaturesResponse {
  input_voltage_rms_v: number;
  nominal_signatures: NominalSignatureRow[];
}

export type NominalSignaturesStatus = 'idle' | 'loading' | 'ready' | 'unavailable';

export class EducationApiError extends Error {
  public readonly status: number | null;
  public readonly reason: 'HTTP_ERROR' | 'INVALID_SCHEMA' | 'NETWORK_ERROR';

  constructor(
    reason: 'HTTP_ERROR' | 'INVALID_SCHEMA' | 'NETWORK_ERROR',
    message: string,
    status: number | null = null,
  ) {
    super(message);
    this.name = 'EducationApiError';
    this.reason = reason;
    this.status = status;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/**
 * Strictly validates a JSON payload against contracts/education.openapi.json v1.0.0.
 * Throws EducationApiError('INVALID_SCHEMA', ...) on any missing, extra, duplicate,
 * non-finite, or negative field.
 */
export function parseNominalSignaturesResponse(raw: unknown): NominalSignaturesResponse {
  if (!isPlainObject(raw)) {
    throw new EducationApiError('INVALID_SCHEMA', 'Education response must be a JSON object.');
  }

  const rootKeys = Object.keys(raw);
  if (
    rootKeys.some((k) => k !== 'input_voltage_rms_v' && k !== 'nominal_signatures')
  ) {
    throw new EducationApiError(
      'INVALID_SCHEMA',
      'Education response contains unexpected properties.',
    );
  }

  const vin = raw.input_voltage_rms_v;
  if (typeof vin !== 'number' || !Number.isFinite(vin) || vin <= 0) {
    throw new EducationApiError(
      'INVALID_SCHEMA',
      'input_voltage_rms_v must be a finite positive number.',
    );
  }

  const rowsRaw = raw.nominal_signatures;
  if (!Array.isArray(rowsRaw) || rowsRaw.length !== EXPECTED_HYPOTHESIS_IDS.length) {
    throw new EducationApiError(
      'INVALID_SCHEMA',
      `nominal_signatures must contain exactly ${EXPECTED_HYPOTHESIS_IDS.length} rows.`,
    );
  }

  const expectedHypSet = new Set<string>(EXPECTED_HYPOTHESIS_IDS);
  const seenHypSet = new Set<string>();
  const parsedRows: NominalSignatureRow[] = [];

  for (const row of rowsRaw) {
    if (!isPlainObject(row)) {
      throw new EducationApiError('INVALID_SCHEMA', 'Each signature row must be an object.');
    }
    if (Object.keys(row).some((k) => k !== 'hypothesis_id' && k !== 'measurements')) {
      throw new EducationApiError(
        'INVALID_SCHEMA',
        'Signature row contains unexpected properties.',
      );
    }

    const hypId = row.hypothesis_id;
    if (typeof hypId !== 'string' || !expectedHypSet.has(hypId)) {
      throw new EducationApiError('INVALID_SCHEMA', `Invalid hypothesis_id: ${String(hypId)}.`);
    }
    if (seenHypSet.has(hypId)) {
      throw new EducationApiError('INVALID_SCHEMA', `Duplicate hypothesis_id: ${hypId}.`);
    }
    seenHypSet.add(hypId);

    const measRaw = row.measurements;
    if (!isPlainObject(measRaw)) {
      throw new EducationApiError(
        'INVALID_SCHEMA',
        `measurements for ${hypId} must be an object.`,
      );
    }

    const expectedMeasSet = new Set<string>(EXPECTED_MEASUREMENT_IDS);
    const measKeys = Object.keys(measRaw);
    if (measKeys.length !== EXPECTED_MEASUREMENT_IDS.length) {
      throw new EducationApiError(
        'INVALID_SCHEMA',
        `measurements for ${hypId} must contain all ${EXPECTED_MEASUREMENT_IDS.length} catalog IDs.`,
      );
    }

    const parsedMeas = {} as Record<MeasurementId, number>;
    for (const key of measKeys) {
      if (!expectedMeasSet.has(key)) {
        throw new EducationApiError(
          'INVALID_SCHEMA',
          `Unexpected measurement key ${key} for ${hypId}.`,
        );
      }
      const val = measRaw[key];
      if (!isFiniteNonNegativeNumber(val)) {
        throw new EducationApiError(
          'INVALID_SCHEMA',
          `Measurement ${hypId}/${key} must be a finite non-negative number.`,
        );
      }
      parsedMeas[key as MeasurementId] = val;
    }

    parsedRows.push({
      hypothesis_id: hypId as HypothesisId,
      measurements: parsedMeas,
    });
  }

  return {
    input_voltage_rms_v: vin,
    nominal_signatures: parsedRows,
  };
}

/**
 * Helper to look up a single validated nominal magnitude by hypothesis & measurement ID.
 */
export function lookupNominalVoltage(
  data: NominalSignaturesResponse | null,
  hypothesisId: HypothesisId,
  measurementId: MeasurementId,
): number | null {
  if (!data) return null;
  const row = data.nominal_signatures.find((r) => r.hypothesis_id === hypothesisId);
  if (!row) return null;
  const value = row.measurements[measurementId];
  return Number.isFinite(value) ? value : null;
}
