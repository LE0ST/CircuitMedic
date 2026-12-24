// Exact runtime types & validator for contracts/education.openapi.json v1.0.0
// LicenseRef-MITNC-1.1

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

export type MeasurementOptionsStatus = 'idle' | 'loading' | 'ready' | 'unavailable';

export type EducationErrorCode = 'INVALID_REQUEST' | 'SESSION_NOT_FOUND' | 'REVISION_CONFLICT';

export interface MeasurementOption {
  measurement_id: MeasurementId;
  cost: number;
  expected_information_bits: number;
  information_per_cost: number;
}

export interface MeasurementOptionsResponse {
  session_id: string;
  revision: number;
  measurement_options: MeasurementOption[];
}

export class EducationApiError extends Error {
  public readonly status: number | null;
  public readonly reason: 'HTTP_ERROR' | 'INVALID_SCHEMA' | 'NETWORK_ERROR';
  public readonly code: EducationErrorCode | null;

  constructor(
    reason: 'HTTP_ERROR' | 'INVALID_SCHEMA' | 'NETWORK_ERROR',
    message: string,
    status: number | null = null,
    code: EducationErrorCode | null = null,
  ) {
    super(message);
    this.name = 'EducationApiError';
    this.reason = reason;
    this.status = status;
    this.code = code;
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

/**
 * Strictly validates a measurement-options payload against contracts/education.openapi.json v1.0.0.
 * Accepts finite signed zero (-0.0) without throwing and preserves raw numeric values.
 */
export function parseMeasurementOptionsResponse(raw: unknown): MeasurementOptionsResponse {
  if (!isPlainObject(raw)) {
    throw new EducationApiError(
      'INVALID_SCHEMA',
      'Measurement options response must be a JSON object.',
    );
  }

  const rootKeys = Object.keys(raw);
  if (
    rootKeys.some(
      (k) => k !== 'session_id' && k !== 'revision' && k !== 'measurement_options',
    )
  ) {
    throw new EducationApiError(
      'INVALID_SCHEMA',
      'Measurement options response contains unexpected properties.',
    );
  }

  const sessionId = raw.session_id;
  if (typeof sessionId !== 'string' || sessionId.trim().length === 0) {
    throw new EducationApiError('INVALID_SCHEMA', 'session_id must be a non-empty string.');
  }

  const revision = raw.revision;
  if (typeof revision !== 'number' || !Number.isInteger(revision) || revision < 0) {
    throw new EducationApiError(
      'INVALID_SCHEMA',
      'revision must be a non-negative integer.',
    );
  }

  const optionsRaw = raw.measurement_options;
  if (!Array.isArray(optionsRaw) || optionsRaw.length > EXPECTED_MEASUREMENT_IDS.length) {
    throw new EducationApiError(
      'INVALID_SCHEMA',
      `measurement_options must be an array with at most ${EXPECTED_MEASUREMENT_IDS.length} items.`,
    );
  }

  const expectedMeasSet = new Set<string>(EXPECTED_MEASUREMENT_IDS);
  const seenMeasSet = new Set<string>();
  const parsedOptions: MeasurementOption[] = [];

  for (const item of optionsRaw) {
    if (!isPlainObject(item)) {
      throw new EducationApiError(
        'INVALID_SCHEMA',
        'Each measurement option must be a JSON object.',
      );
    }

    const keys = Object.keys(item);
    if (
      keys.some(
        (k) =>
          k !== 'measurement_id' &&
          k !== 'cost' &&
          k !== 'expected_information_bits' &&
          k !== 'information_per_cost',
      )
    ) {
      throw new EducationApiError(
        'INVALID_SCHEMA',
        'Measurement option contains unexpected properties.',
      );
    }

    const id = item.measurement_id;
    if (typeof id !== 'string' || !expectedMeasSet.has(id)) {
      throw new EducationApiError(
        'INVALID_SCHEMA',
        `Invalid measurement_id: ${String(id)}.`,
      );
    }
    if (seenMeasSet.has(id)) {
      throw new EducationApiError('INVALID_SCHEMA', `Duplicate measurement_id: ${id}.`);
    }
    seenMeasSet.add(id);

    const cost = item.cost;
    if (typeof cost !== 'number' || !Number.isInteger(cost) || cost <= 0) {
      throw new EducationApiError('INVALID_SCHEMA', `cost for ${id} must be a positive integer.`);
    }

    const eig = item.expected_information_bits;
    if (typeof eig !== 'number' || !Number.isFinite(eig)) {
      throw new EducationApiError(
        'INVALID_SCHEMA',
        `expected_information_bits for ${id} must be a finite number.`,
      );
    }

    const ipc = item.information_per_cost;
    if (typeof ipc !== 'number' || !Number.isFinite(ipc)) {
      throw new EducationApiError(
        'INVALID_SCHEMA',
        `information_per_cost for ${id} must be a finite number.`,
      );
    }

    parsedOptions.push({
      measurement_id: id as MeasurementId,
      cost,
      expected_information_bits: eig,
      information_per_cost: ipc,
    });
  }

  return {
    session_id: sessionId,
    revision,
    measurement_options: parsedOptions,
  };
}
