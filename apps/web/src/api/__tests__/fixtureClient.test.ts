import { describe, expect, it } from 'vitest';
import { ApiError } from '../client';
import { FIXTURE_CATALOG, FixtureLabApiClient } from '../fixtureClient';

describe('FixtureLabApiClient (OpenAPI v1.0 contract)', () => {
  it('exposes the normative catalog with uppercase node IDs and diagnosis_threshold', async () => {
    const client = new FixtureLabApiClient();
    const catalog = await client.getCatalog();

    expect(catalog.diagnosis_threshold).toBe(0.95);
    expect(catalog.budget_initial).toBe(6);
    expect(catalog.hypotheses.map((h) => h.id)).toEqual(['H0', 'H1', 'H2', 'H3', 'H4']);
    expect(catalog.measurements.map((m) => m.id)).toEqual(['M01', 'M02', 'M03', 'M04', 'M05', 'M06']);

    const byId = new Map(catalog.components.map((c) => [c.id, c]));
    expect(byId.get('R1')).toEqual({
      id: 'R1',
      from_node: 'VIN',
      to_node: 'A',
      nominal_value: 10000,
      unit: 'ohm',
    });
    expect(byId.get('R2')).toEqual({
      id: 'R2',
      from_node: 'A',
      to_node: 'B',
      nominal_value: 10000,
      unit: 'ohm',
    });
    expect(byId.get('C1')).toEqual({
      id: 'C1',
      from_node: 'A',
      to_node: 'VOUT',
      nominal_value: 1e-8,
      unit: 'F',
    });
    expect(byId.get('C2')).toEqual({
      id: 'C2',
      from_node: 'B',
      to_node: 'GND',
      nominal_value: 1e-8,
      unit: 'F',
    });
  });

  it('runs Guided Challenge lifecycle from M02 prompt through ambiguity, M05, ready, and terminal lock', async () => {
    const client = new FixtureLabApiClient();
    const s0 = await client.createSession({ mode: 'guided' });

    expect(s0.revision).toBe(0);
    expect(s0.status).toBe('collecting');
    expect(s0.posterior).toEqual({ H0: 0, H1: 0.5, H2: 0.5, H3: 0, H4: 0 });
    expect(s0.available_measurements).toEqual(['M02']);
    expect(s0.recommendation).toBeNull();
    expect(s0.entropy_bits).toBe(1.0);

    // M02 -> ambiguous R1/R2
    const s1 = await client.takeMeasurement(s0.session_id, {
      measurement_id: 'M02',
      expected_revision: 0,
    });
    expect(s1.revision).toBe(1);
    expect(s1.status).toBe('ambiguous');
    expect(s1.budget_remaining).toBe(5);
    expect(s1.ambiguity_groups).toEqual([['H1', 'H2']]);
    expect(s1.recommendation?.measurement_id).toBe('M05');
    expect(s1.recommendation?.reason_code).toBe('RESOLVE_R1_R2');
    expect(s1.available_measurements).toEqual(['M01', 'M03', 'M05']);

    // Optional M01 -> still ambiguous
    const s2 = await client.takeMeasurement(s1.session_id, {
      measurement_id: 'M01',
      expected_revision: 1,
    });
    expect(s2.revision).toBe(2);
    expect(s2.status).toBe('ambiguous');
    expect(s2.budget_remaining).toBe(4);
    expect(s2.ambiguity_groups).toEqual([['H1', 'H2']]);

    // M05 -> ready
    const s3 = await client.takeMeasurement(s2.session_id, {
      measurement_id: 'M05',
      expected_revision: 2,
    });
    expect(s3.revision).toBe(3);
    expect(s3.status).toBe('ready');
    expect(s3.budget_remaining).toBe(2);
    expect(s3.posterior.H2).toBeGreaterThanOrEqual(FIXTURE_CATALOG.diagnosis_threshold);
    expect(s3.ambiguity_groups).toEqual([]);
    expect(s3.recommendation).toBeNull();

    // Diagnose -> terminal
    const s4 = await client.submitDecision(s3.session_id, {
      action: 'diagnose',
      hypothesis_id: 'H2',
      expected_revision: 3,
    });
    expect(s4.status).toBe('diagnosed');
    expect(s4.outcome?.is_correct).toBe(true);
    expect(s4.outcome?.evidence_sufficient).toBe(true);
    expect(s4.available_measurements).toEqual([]);

    // Terminal session is immutable
    await expect(
      client.takeMeasurement(s4.session_id, { measurement_id: 'M03', expected_revision: 4 }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'SESSION_FINISHED',
    });
  });

  it('enforces 404, 409 conflict/used/unavailable errors and 503 BENCHMARK_UNAVAILABLE', async () => {
    const client = new FixtureLabApiClient();

    await expect(client.getSession('00000000-0000-4000-8000-999999999999')).rejects.toMatchObject({
      status: 404,
      code: 'SESSION_NOT_FOUND',
    });

    const s0 = await client.createSession({ mode: 'guided' });

    await expect(
      client.takeMeasurement(s0.session_id, { measurement_id: 'M05', expected_revision: 0 }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'MEASUREMENT_NOT_AVAILABLE',
    });

    await client.takeMeasurement(s0.session_id, { measurement_id: 'M02', expected_revision: 0 });

    await expect(
      client.takeMeasurement(s0.session_id, { measurement_id: 'M01', expected_revision: 0 }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'REVISION_CONFLICT',
    });

    await expect(
      client.takeMeasurement(s0.session_id, { measurement_id: 'M02', expected_revision: 1 }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'MEASUREMENT_ALREADY_USED',
    });

    await expect(client.getBenchmark()).rejects.toBeInstanceOf(ApiError);
    await expect(client.getBenchmark()).rejects.toMatchObject({
      status: 503,
      code: 'BENCHMARK_UNAVAILABLE',
    });
  });

  it('exposes a pre-scripted signed negative estimate and preserves ambiguity_groups on insufficient_evidence', async () => {
    const client = new FixtureLabApiClient({ practiceScenario: 'stress_negative_and_abstain' });
    const s0 = await client.createSession({ mode: 'practice' });

    const s1 = await client.takeMeasurement(s0.session_id, {
      measurement_id: 'M03',
      expected_revision: 0,
    });
    expect(s1.history[0].value_v).toBeLessThan(0);
    expect(s1.status).toBe('insufficient_evidence');
    expect(s1.ambiguity_groups).toEqual([['H1', 'H2']]);

    const s2 = await client.submitDecision(s1.session_id, {
      action: 'abstain',
      hypothesis_id: null,
      expected_revision: 1,
    });
    expect(s2.status).toBe('abstained');
    expect(s2.outcome?.is_correct).toBeNull();
    expect(s2.outcome?.selected_hypothesis_id).toBeNull();
  });
});
