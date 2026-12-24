// Separate Education API client matching contracts/education.openapi.json v1.0.0.
// IMPORTANT: HttpEducationApiClient NEVER falls back to fixture or illustrative values.
// LicenseRef-MITNC-1.1

import {
  EducationApiError,
  parseMeasurementOptionsResponse,
  parseNominalSignaturesResponse,
  type EducationErrorCode,
  type MeasurementOption,
  type MeasurementOptionsResponse,
  type NominalSignaturesResponse,
} from '../types/education';

export interface EducationApiClient {
  readonly mode: 'api' | 'fixture';
  getNominalSignatures(): Promise<NominalSignaturesResponse>;
  getMeasurementOptions(
    sessionId: string,
    expectedRevision: number,
  ): Promise<MeasurementOptionsResponse>;
}

const KNOWN_ERROR_CODES = new Set<string>([
  'INVALID_REQUEST',
  'SESSION_NOT_FOUND',
  'REVISION_CONFLICT',
]);

async function parseEducationHttpError(response: Response): Promise<EducationApiError> {
  let code: EducationErrorCode | null = null;
  let message = `Education request failed with HTTP ${response.status}.`;
  try {
    const body = (await response.json()) as { code?: unknown; message?: unknown };
    if (body && typeof body.code === 'string' && KNOWN_ERROR_CODES.has(body.code)) {
      code = body.code as EducationErrorCode;
    }
    if (body && typeof body.message === 'string' && body.message.trim().length > 0) {
      message = body.message;
    }
  } catch {
    // Keep fallback HTTP error message when body is not JSON.
  }
  return new EducationApiError('HTTP_ERROR', message, response.status, code);
}

export class HttpEducationApiClient implements EducationApiClient {
  public readonly mode = 'api' as const;
  private readonly baseUrl: string;

  constructor(baseUrl = '') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async getNominalSignatures(): Promise<NominalSignaturesResponse> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/api/education/v1/nominal-signatures`, {
        headers: {
          Accept: 'application/json',
        },
      });
    } catch (err) {
      throw new EducationApiError(
        'NETWORK_ERROR',
        err instanceof Error ? err.message : 'Unable to reach nominal signatures endpoint.',
      );
    }

    if (!response.ok) {
      throw await parseEducationHttpError(response);
    }

    let raw: unknown;
    try {
      raw = await response.json();
    } catch {
      throw new EducationApiError(
        'INVALID_SCHEMA',
        'Nominal signatures endpoint returned invalid JSON.',
        response.status,
      );
    }

    return parseNominalSignaturesResponse(raw);
  }

  async getMeasurementOptions(
    sessionId: string,
    expectedRevision: number,
  ): Promise<MeasurementOptionsResponse> {
    let response: Response;
    const url = `${this.baseUrl}/api/education/v1/sessions/${encodeURIComponent(sessionId)}/measurement-options?expected_revision=${encodeURIComponent(String(expectedRevision))}`;
    try {
      response = await fetch(url, {
        headers: {
          Accept: 'application/json',
        },
      });
    } catch (err) {
      throw new EducationApiError(
        'NETWORK_ERROR',
        err instanceof Error ? err.message : 'Unable to reach measurement options endpoint.',
      );
    }

    if (!response.ok) {
      throw await parseEducationHttpError(response);
    }

    let raw: unknown;
    try {
      raw = await response.json();
    } catch {
      throw new EducationApiError(
        'INVALID_SCHEMA',
        'Measurement options endpoint returned invalid JSON.',
        response.status,
      );
    }

    return parseMeasurementOptionsResponse(raw);
  }
}

// Snapshot of the real backend response verified by Codex under 3C-0..2.
// Used EXCLUSIVELY in unit tests and explicit VITE_API_MODE=fixture dev mode.
// Production HTTP mode never imports or falls back to this constant.
export const TEST_NOMINAL_SIGNATURES_FIXTURE: NominalSignaturesResponse = {
  input_voltage_rms_v: 1.0,
  nominal_signatures: [
    {
      hypothesis_id: 'H0',
      measurements: {
        M01: 0.9101698376462753,
        M02: 0.5,
        M03: 0.09199966835037522,
        M04: 0.9540282163784652,
        M05: 0.7071067811865476,
        M06: 0.30331447105335285,
      },
    },
    {
      hypothesis_id: 'H1',
      measurements: {
        M01: 0.8078071889696857,
        M02: 0.31622776601683794,
        M03: 0.04767397535013322,
        M04: 0.8467330159648304,
        M05: 0.447213595499958,
        M06: 0.15717672547758985,
      },
    },
    {
      hypothesis_id: 'H2',
      measurements: {
        M01: 0.8078071889696857,
        M02: 0.31622776601683794,
        M03: 0.04767397535013322,
        M04: 0.9540282163784652,
        M05: 0.7071067811865476,
        M06: 0.30331447105335285,
      },
    },
    {
      hypothesis_id: 'H3',
      measurements: {
        M01: 0.9810696171575841,
        M02: 0.44721359549995787,
        M03: 0.05059570659813789,
        M04: 1.028344445494253,
        M05: 0.6324555320336758,
        M06: 0.16680940550719103,
      },
    },
    {
      hypothesis_id: 'H4',
      measurements: {
        M01: 0.6706553404516356,
        M02: 0.24253562503633297,
        M03: 0.04432110280962116,
        M04: 0.7920505375445188,
        M05: 0.5423261445466405,
        M06: 0.28198260699826355,
      },
    },
  ],
};

export const TEST_MEASUREMENT_OPTIONS_FIXTURE: MeasurementOption[] = [
  { measurement_id: 'M01', cost: 1, expected_information_bits: -0.0, information_per_cost: -0.0 },
  { measurement_id: 'M03', cost: 1, expected_information_bits: 0.0, information_per_cost: 0.0 },
  { measurement_id: 'M05', cost: 2, expected_information_bits: 1.0, information_per_cost: 0.5 },
];

export class FixtureEducationApiClient implements EducationApiClient {
  public readonly mode = 'fixture' as const;
  private readonly payload: NominalSignaturesResponse;
  private readonly optionsProvider?: (
    sessionId: string,
    expectedRevision: number,
  ) => Promise<MeasurementOptionsResponse> | MeasurementOptionsResponse;

  constructor(
    payload: NominalSignaturesResponse = TEST_NOMINAL_SIGNATURES_FIXTURE,
    optionsProvider?: (
      sessionId: string,
      expectedRevision: number,
    ) => Promise<MeasurementOptionsResponse> | MeasurementOptionsResponse,
  ) {
    this.payload = payload;
    this.optionsProvider = optionsProvider;
  }

  async getNominalSignatures(): Promise<NominalSignaturesResponse> {
    return {
      input_voltage_rms_v: this.payload.input_voltage_rms_v,
      nominal_signatures: this.payload.nominal_signatures.map((row) => ({
        hypothesis_id: row.hypothesis_id,
        measurements: { ...row.measurements },
      })),
    };
  }

  async getMeasurementOptions(
    sessionId: string,
    expectedRevision: number,
  ): Promise<MeasurementOptionsResponse> {
    if (this.optionsProvider) {
      return this.optionsProvider(sessionId, expectedRevision);
    }
    return {
      session_id: sessionId,
      revision: expectedRevision,
      measurement_options: TEST_MEASUREMENT_OPTIONS_FIXTURE.map((o) => ({ ...o })),
    };
  }
}
