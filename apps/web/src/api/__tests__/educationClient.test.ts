import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HttpEducationApiClient,
  TEST_NOMINAL_SIGNATURES_FIXTURE,
} from '../educationClient';
import {
  EducationApiError,
  lookupNominalVoltage,
  parseNominalSignaturesResponse,
} from '../../types/education';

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
});
