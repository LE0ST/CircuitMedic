import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HttpEducationApiClient,
  TEST_NOMINAL_SIGNATURES_FIXTURE,
} from '../educationClient';
import {
  EducationApiError,
  lookupNominalVoltage,
  parseMeasurementOptionsResponse,
  parseNominalSignaturesResponse,
} from '../../types/education';
import { formatBits, formatExpectedPerCredit } from '../../utils/format';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('education API client & runtime schema validation', () => {
  it('accepts a valid nominal signatures payload and preserves verified references', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(TEST_NOMINAL_SIGNATURES_FIXTURE), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = new HttpEducationApiClient('');
    const data = await client.getNominalSignatures();

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/education/v1/nominal-signatures',
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
    );
    expect(data.input_voltage_rms_v).toBe(1.0);
    expect(lookupNominalVoltage(data, 'H1', 'M05')).toBe(0.447213595499958);
    expect(lookupNominalVoltage(data, 'H3', 'M04')).toBe(1.028344445494253);
  });

  it('rejects HTTP errors without falling back to illustrative values', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Service Unavailable', { status: 503 }),
    );

    const client = new HttpEducationApiClient('');
    await expect(client.getNominalSignatures()).rejects.toMatchObject({
      name: 'EducationApiError',
      reason: 'HTTP_ERROR',
      status: 503,
    });
  });

  it('rejects network errors cleanly', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));

    const client = new HttpEducationApiClient('');
    await expect(client.getNominalSignatures()).rejects.toMatchObject({
      name: 'EducationApiError',
      reason: 'NETWORK_ERROR',
      status: null,
    });
  });

  it('rejects invalid JSON responses', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('{not-json', { status: 200 }),
    );

    const client = new HttpEducationApiClient('');
    await expect(client.getNominalSignatures()).rejects.toMatchObject({
      reason: 'INVALID_SCHEMA',
    });
  });

  it('rejects missing hypotheses, duplicate hypotheses, missing measurements, negative, and NaN values', () => {
    const base = structuredClone(TEST_NOMINAL_SIGNATURES_FIXTURE);

    // Missing hypothesis
    expect(() =>
      parseNominalSignaturesResponse({
        ...base,
        nominal_signatures: base.nominal_signatures.slice(0, 4),
      }),
    ).toThrow(EducationApiError);

    // Duplicate hypothesis
    const dup = structuredClone(base);
    dup.nominal_signatures[4].hypothesis_id = 'H0';
    expect(() => parseNominalSignaturesResponse(dup)).toThrow(/Duplicate hypothesis_id/i);

    // Missing measurement
    const missingMeas = structuredClone(base) as unknown as {
      input_voltage_rms_v: number;
      nominal_signatures: Array<{ hypothesis_id: string; measurements: Record<string, number> }>;
    };
    delete missingMeas.nominal_signatures[0].measurements.M06;
    expect(() => parseNominalSignaturesResponse(missingMeas)).toThrow(/all 6 catalog IDs/i);

    // Negative nominal magnitude
    const neg = structuredClone(base);
    neg.nominal_signatures[1].measurements.M03 = -0.001;
    expect(() => parseNominalSignaturesResponse(neg)).toThrow(/non-negative/i);

    // Non-finite NaN / Infinity
    const inf = structuredClone(base);
    inf.nominal_signatures[2].measurements.M05 = Number.POSITIVE_INFINITY;
    expect(() => parseNominalSignaturesResponse(inf)).toThrow(/finite/i);

    // Zero or negative excitation
    expect(() =>
      parseNominalSignaturesResponse({ ...base, input_voltage_rms_v: 0 }),
    ).toThrow(/input_voltage_rms_v/i);

    // Extra root property
    expect(() =>
      parseNominalSignaturesResponse({ ...base, extra: true }),
    ).toThrow(/unexpected/i);
  });

  it('validates measurement-options responses including empty arrays and signed -0.0', async () => {
    const payload = {
      session_id: '00000000-0000-4000-8000-000000000001',
      revision: 1,
      measurement_options: [
        {
          measurement_id: 'M01',
          cost: 1,
          expected_information_bits: -0.0,
          information_per_cost: -0.0,
        },
        {
          measurement_id: 'M05',
          cost: 2,
          expected_information_bits: 1.0,
          information_per_cost: 0.5,
        },
      ],
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = new HttpEducationApiClient('');
    const parsed = await client.getMeasurementOptions(payload.session_id, 1);

    expect(fetchSpy).toHaveBeenCalledWith(
      `/api/education/v1/sessions/${payload.session_id}/measurement-options?expected_revision=1`,
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
    );
    expect(parsed.measurement_options).toHaveLength(2);
    expect(parsed.measurement_options[1].information_per_cost).toBe(0.5);

    // Empty options array is valid (e.g., terminal session or no affordable actions)
    const emptyParsed = parseMeasurementOptionsResponse({
      session_id: payload.session_id,
      revision: 2,
      measurement_options: [],
    });
    expect(emptyParsed.measurement_options).toEqual([]);

    // Reject malformed payloads
    expect(() =>
      parseMeasurementOptionsResponse({ ...payload, revision: -1 }),
    ).toThrow(/non-negative integer/i);
    expect(() =>
      parseMeasurementOptionsResponse({ ...payload, extra: true }),
    ).toThrow(/unexpected/i);
    expect(() =>
      parseMeasurementOptionsResponse({
        ...payload,
        measurement_options: [
          {
            measurement_id: 'M01',
            cost: 0,
            expected_information_bits: 0,
            information_per_cost: 0,
          },
        ],
      }),
    ).toThrow(/positive integer/i);
    expect(() =>
      parseMeasurementOptionsResponse({
        ...payload,
        measurement_options: [
          payload.measurement_options[0],
          payload.measurement_options[0],
        ],
      }),
    ).toThrow(/Duplicate measurement_id/i);
    expect(() =>
      parseMeasurementOptionsResponse({
        ...payload,
        measurement_options: [
          {
            measurement_id: 'M02',
            cost: 1,
            expected_information_bits: Number.NaN,
            information_per_cost: 0,
          },
        ],
      }),
    ).toThrow(/finite/i);
  });

  it('parses HTTP 409/404 education error codes and network errors cleanly without fallback', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ code: 'REVISION_CONFLICT', message: 'Stale revision.' }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ code: 'SESSION_NOT_FOUND', message: 'Missing session.' }),
          { status: 404, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockRejectedValueOnce(new TypeError('Offline'));

    const client = new HttpEducationApiClient('');
    await expect(client.getMeasurementOptions('abc', 0)).rejects.toMatchObject({
      reason: 'HTTP_ERROR',
      status: 409,
      code: 'REVISION_CONFLICT',
    });
    await expect(client.getMeasurementOptions('abc', 0)).rejects.toMatchObject({
      reason: 'HTTP_ERROR',
      status: 404,
      code: 'SESSION_NOT_FOUND',
    });
    await expect(client.getMeasurementOptions('abc', 0)).rejects.toMatchObject({
      reason: 'NETWORK_ERROR',
      status: null,
    });
  });

  it('formats signed -0.0 visually as 0.000 bits and 0.000 bits / cr', () => {
    expect(formatBits(-0.0)).toBe('0.000 bits');
    expect(formatBits(-1e-9)).toBe('0.000 bits');
    expect(formatExpectedPerCredit(-0.0)).toBe('0.000 bits / cr');
    expect(formatExpectedPerCredit(-0.0001)).toBe('0.000 bits / cr');
    expect(formatExpectedPerCredit(0.5)).toBe('0.500 bits / cr');
  });
});
