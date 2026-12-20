import { describe, expect, it } from 'vitest';
import { FixtureLabApiClient } from '../../api/fixtureClient';
import {
  getAmbiguousComponentIds,
  getRevealedFaultHypothesis,
  NOMINAL_PART_INFO,
} from '../sceneTypes';

describe('workbench3d scene helpers & hidden-truth protection', () => {
  it('defines strictly nominal hover specs for every Sallen-Key component and node', () => {
    const expectedIds = ['R1', 'R2', 'C1', 'C2', 'OPAMP', 'TP_A', 'TP_OUT', 'NODE_B', 'VIN', 'GND'] as const;
    for (const id of expectedIds) {
      expect(NOMINAL_PART_INFO[id]).toBeDefined();
      expect(NOMINAL_PART_INFO[id].title.length).toBeGreaterThan(2);
      expect(NOMINAL_PART_INFO[id].nominalSpec.length).toBeGreaterThan(2);
      // Nominal hover copy must never advertise a fault value (20 kΩ or 20 nF)
      expect(NOMINAL_PART_INFO[id].nominalSpec).not.toMatch(/20\s*(kΩ|nF)/i);
      expect(NOMINAL_PART_INFO[id].detail).not.toMatch(/doubled|faulty|defective/i);
    }
  });

  it('never reveals fault truth before session.outcome exists', async () => {
    const client = new FixtureLabApiClient();
    const s0 = await client.createSession({ mode: 'guided' });
    expect(getRevealedFaultHypothesis(s0)).toBeNull();
    expect(getAmbiguousComponentIds(s0)).toEqual([]);

    const s1 = await client.takeMeasurement(s0.session_id, {
      measurement_id: 'M02',
      expected_revision: 0,
    });
    expect(getRevealedFaultHypothesis(s1)).toBeNull();
    expect(getAmbiguousComponentIds(s1)).toEqual(['R1', 'R2']);

    const s2 = await client.takeMeasurement(s1.session_id, {
      measurement_id: 'M05',
      expected_revision: 1,
    });
    expect(getRevealedFaultHypothesis(s2)).toBeNull();
    expect(getAmbiguousComponentIds(s2)).toEqual([]);

    const s3 = await client.submitDecision(s2.session_id, {
      action: 'diagnose',
      hypothesis_id: 'H2',
      expected_revision: 2,
    });
    expect(getRevealedFaultHypothesis(s3)).toBe('H2');
    expect(getAmbiguousComponentIds(s3)).toEqual([]);
  });
});
