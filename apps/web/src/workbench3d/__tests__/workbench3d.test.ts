import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FixtureLabApiClient } from '../../api/fixtureClient';
import {
  DEFAULT_PREFERENCES,
  LEGACY_THEME_STORAGE_KEY,
  PREFERENCES_STORAGE_KEY,
  readOsReducedMotion,
  readStoredPreferences,
  usePreferences,
} from '../../preferences/preferences';
import {
  COMPONENT_TO_HYPOTHESIS,
  getAmbiguousComponentIds,
  getHoverPartInfo,
  getRevealedFaultHypothesis,
  HYPOTHESIS_PHYSICAL_SUMMARY,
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

  it('distinguishes printed nominal vs revealed value in hover strictly after outcome', async () => {
    const client = new FixtureLabApiClient();
    const s0 = await client.createSession({ mode: 'guided' });

    const preR2 = getHoverPartInfo('R2', s0);
    expect(preR2.info.nominalSpec).not.toMatch(/20\s*kΩ|Revealed/i);
    expect(preR2.actionHint).toMatch(/R2 doubled/i);

    const sDone = await client.submitDecision(s0.session_id, {
      action: 'diagnose',
      hypothesis_id: 'H2',
      expected_revision: 0,
    });
    const postR2 = getHoverPartInfo('R2', sDone);
    expect(postR2.info.nominalSpec).toMatch(/Printed: 10 kΩ/i);
    expect(postR2.info.nominalSpec).toMatch(/Revealed: 20 kΩ/i);
    expect(postR2.actionHint).toBeUndefined();

    // Unaffected R1 remains strictly nominal
    const postR1 = getHoverPartInfo('R1', sDone);
    expect(postR1.info.nominalSpec).not.toMatch(/20\s*kΩ|Revealed/i);
  });

  it('maps diagnosable PCB components and physical summaries consistently', () => {
    expect(COMPONENT_TO_HYPOTHESIS).toEqual({ R1: 'H1', R2: 'H2', C1: 'H3', C2: 'H4' });
    expect(HYPOTHESIS_PHYSICAL_SUMMARY.H0.actualValue).toMatch(/nominal/i);
    expect(HYPOTHESIS_PHYSICAL_SUMMARY.H1.actualValue).toMatch(/20 kΩ/i);
    expect(HYPOTHESIS_PHYSICAL_SUMMARY.H2.actualValue).toMatch(/20 kΩ/i);
    expect(HYPOTHESIS_PHYSICAL_SUMMARY.H3.actualValue).toMatch(/20 nF/i);
    expect(HYPOTHESIS_PHYSICAL_SUMMARY.H4.actualValue).toMatch(/20 nF/i);
  });

  it('hides staging hints when allowComponentStaging is false', async () => {
    const client = new FixtureLabApiClient();
    const s0 = await client.createSession({ mode: 'guided' });

    for (const id of ['R1', 'R2', 'C1', 'C2'] as const) {
      expect(getHoverPartInfo(id, s0, { allowComponentStaging: false }).actionHint).toBeUndefined();
      expect(getHoverPartInfo(id, s0, { allowComponentStaging: true }).actionHint).toMatch(
        /Click to select (R1|R2|C1|C2) doubled for diagnosis/i,
      );
    }

    expect(getHoverPartInfo('TP_A', s0, { allowComponentStaging: false }).actionHint).toMatch(
      /move red probe/i,
    );
    expect(
      getHoverPartInfo('TP_A', s0, { suppressActionHint: true, allowComponentStaging: false })
        .actionHint,
    ).toBeUndefined();
  });

  it('keeps ambiguous component IDs empty after outcome even when session was tied', async () => {
    const client = new FixtureLabApiClient();
    const s0 = await client.createSession({ mode: 'guided' });
    const sTied = await client.takeMeasurement(s0.session_id, {
      measurement_id: 'M02',
      expected_revision: 0,
    });
    expect(getAmbiguousComponentIds(sTied)).toEqual(['R1', 'R2']);

    const sDone = await client.submitDecision(sTied.session_id, {
      action: 'diagnose',
      hypothesis_id: 'H2',
      expected_revision: 1,
    });
    expect(sDone.outcome).not.toBeNull();
    expect(getAmbiguousComponentIds(sDone)).toEqual([]);
  });
});

function mockMatchMedia(opts: { dark?: boolean; reduceMotion?: boolean }) {
  return vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => {
    const matches = query.includes('prefers-color-scheme: dark')
      ? Boolean(opts.dark)
      : query.includes('prefers-reduced-motion: reduce')
        ? Boolean(opts.reduceMotion)
        : false;
    return {
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    } as unknown as MediaQueryList;
  });
}

describe('preferences storage, OS defaults & reset', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.themePref;
    delete document.documentElement.dataset.reduceMotion;
    delete document.documentElement.dataset.visualEffects;
  });

  it('detects OS prefers-reduced-motion by default when preference is unset', () => {
    mockMatchMedia({ dark: true, reduceMotion: true });
    expect(readOsReducedMotion()).toBe(true);
    expect(readStoredPreferences()).toEqual(DEFAULT_PREFERENCES);

    const { result } = renderHook(() => usePreferences());
    expect(result.current.themePref).toBe('system');
    expect(result.current.theme).toBe('dark');
    expect(result.current.reduceMotion).toBe(true);
    expect(result.current.disableVisualEffects).toBe(false);
    expect(document.documentElement.dataset.reduceMotion).toBe('true');
    expect(document.documentElement.dataset.visualEffects).toBe('on');
  });

  it('persists preferences to v1 key and mirrors themePref to legacy key', () => {
    mockMatchMedia({ dark: false, reduceMotion: false });
    const { result } = renderHook(() => usePreferences());

    act(() => {
      result.current.setThemePref('dark');
      result.current.setGraphicsQuality('performance');
      result.current.setReduceMotion(true);
      result.current.setDisableVisualEffects(true);
    });

    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw!)).toEqual({
      themePref: 'dark',
      graphicsQuality: 'performance',
      reduceMotion: true,
      disableVisualEffects: true,
    });
    expect(window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY)).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.themePref).toBe('dark');
    expect(document.documentElement.dataset.reduceMotion).toBe('true');
    expect(document.documentElement.dataset.visualEffects).toBe('off');
  });

  it('falls back to legacy circuitmedic.theme when v1 preferences key is missing', () => {
    window.localStorage.setItem(LEGACY_THEME_STORAGE_KEY, 'dark');
    const prefs = readStoredPreferences();
    expect(prefs).toEqual({
      ...DEFAULT_PREFERENCES,
      themePref: 'dark',
    });
  });

  it('allows explicit reduceMotion toggle to override OS preference', () => {
    mockMatchMedia({ dark: false, reduceMotion: true });
    const { result } = renderHook(() => usePreferences());
    expect(result.current.reduceMotion).toBe(true);

    act(() => {
      result.current.setReduceMotion(false);
    });
    expect(result.current.reduceMotion).toBe(false);
    expect(document.documentElement.dataset.reduceMotion).toBe('false');
  });

  it('resets preferences, clears both storage keys, and reapplies OS defaults', () => {
    mockMatchMedia({ dark: true, reduceMotion: false });
    const { result } = renderHook(() => usePreferences());

    act(() => {
      result.current.setThemePref('light');
      result.current.setGraphicsQuality('quality');
      result.current.setReduceMotion(true);
      result.current.setDisableVisualEffects(true);
    });

    expect(window.localStorage.getItem(PREFERENCES_STORAGE_KEY)).not.toBeNull();
    expect(window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY)).toBe('light');

    act(() => {
      result.current.resetPreferences();
    });

    expect(window.localStorage.getItem(PREFERENCES_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY)).toBeNull();
    expect(result.current.prefs).toEqual(DEFAULT_PREFERENCES);
    expect(result.current.theme).toBe('dark');
    expect(result.current.reduceMotion).toBe(false);
    expect(result.current.disableVisualEffects).toBe(false);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.themePref).toBe('system');
    expect(document.documentElement.dataset.reduceMotion).toBe('false');
    expect(document.documentElement.dataset.visualEffects).toBe('on');
  });
});
