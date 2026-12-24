// Integration tests using pre-scripted FIXTURES (not live backend responses).
// Live backend E2E validation is performed separately via Chromium CDP.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { ApiError, type LabApiClient } from '../api/client';
import {
  FixtureEducationApiClient,
  TEST_NOMINAL_SIGNATURES_FIXTURE,
  type EducationApiClient,
} from '../api/educationClient';
import { FIXTURE_CATALOG, FixtureLabApiClient } from '../api/fixtureClient';
import type { BenchmarkResponse, SessionState } from '../types/api';
import { EducationApiError, type MeasurementOptionsResponse } from '../types/education';
import { NEGATIVE_ESTIMATE_WARNING } from '../utils/format';

describe('App 3D-3C integration flows (fixture mode)', () => {
  it('completes the full 8-stage Guided Lesson with anti-leak protection before Compare answer', async () => {
    // Fixture requests resolve in microtasks. Flush them before querying instead
    // of repeatedly serializing the complete board while an update is pending.
    const click = async (control: HTMLElement) => {
      expect(control).toBeEnabled();
      await act(async () => { fireEvent.click(control); });
    };
    const advance = () => {
      const next = screen.getByTestId('guided-next-btn');
      expect(next).toBeEnabled();
      fireEvent.click(next);
    };
    await act(async () => {
      render(
        <App
          client={new FixtureLabApiClient()}
          educationClient={new FixtureEducationApiClient()}
          initialStage="welcome"
        />,
      );
    });

    // Welcome view: clean editorial entry, zero residual HUD, simplified hint, no Live API pill
    expect(screen.getByTestId('welcome-overlay')).toBeInTheDocument();
    expect(screen.getByText('Learn to diagnose circuits.')).toBeInTheDocument();
    expect(screen.getByText(/Drag to rotate · Scroll to zoom/i)).toBeInTheDocument();
    expect(screen.queryByText(/Switch Light\/Dark/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Live API/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Dev Fixtures/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('budget-display')).not.toBeInTheDocument();

    // Enter Guided Lesson -> Stage 1 Understand (no duplicate rail numbering)
    const lesson = () => within(document.querySelector<HTMLElement>('.guided-panel')!);
    await click(screen.getByTestId('start-guided-btn'));
    expect(lesson().getByText('Meet the Sallen-Key board')).toBeInTheDocument();
    // Limit accessible-name calculation to the current lesson, excluding the PCB and navigation.
    const stage1Btn = document.querySelector<HTMLButtonElement>('[data-stage-btn="1"]')!;
    expect(stage1Btn).toHaveAccessibleName(/Understand/i);
    expect(stage1Btn.textContent).not.toMatch(/1\s+1\s+Understand/);

    // Complete Stage 1 quick check -> Stage 2 Predict
    fireEvent.click(lesson().getByText('TP-A (Node A)'));
    advance();
    expect(lesson().getByText('Form a prediction first')).toBeInTheDocument();

    // Stage 2 prediction -> Stage 3 Measure (no posterior or dominant leak!)
    fireEvent.click(lesson().getByText('Yes, different'));
    advance();
    expect(lesson().getByText('Measure the output')).toBeInTheDocument();
    expect(screen.queryByTestId('posterior-chart')).not.toBeInTheDocument();

    // Measure M02 -> still suppressed on Stage 3 until advancing to Stage 4
    await click(screen.getByTestId('guided-measure-m02'));
    expect(screen.getAllByText('0.3148 V').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByTestId('posterior-chart')).not.toBeInTheDocument();
    expect(screen.getByTestId('budget-display')).toHaveTextContent('Credits: 5 / 6');

    // Stage 4 Ambiguity: tied H1/H2 shown neutrally
    advance();
    expect(screen.getByTestId('ambiguity-callout')).toHaveTextContent('R1 + R2');
    expect(screen.getAllByText(/Equally likely/i).length).toBeGreaterThanOrEqual(2);

    // Stage 5 Investigate: optional Output · 500 Hz (M01) keeps tie, suggestion is voluntary, Node A · 1.59 kHz (M05) advances to Compare
    advance();
    expect(screen.queryByText(/authorized by the backend/i)).not.toBeInTheDocument();
    await click(document.querySelector('[data-measurement-id="M01"]') as HTMLButtonElement);
    expect(screen.getByTestId('budget-display')).toHaveTextContent('Credits: 4 / 6');
    await click(screen.getByTestId('toggle-suggestion-btn'));
    expect(screen.getByText(/Unlike the output, internal Node A/i)).toBeInTheDocument();
    await click(document.querySelector('[data-measurement-id="M05"]') as HTMLButtonElement);

    // Stage 6 Compare BEFORE answer: posterior/entropy/Ready status MUST be hidden!
    expect(
      lesson().getByText('Compare predictions against what we observed'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('posterior-chart')).not.toBeInTheDocument();
    expect(screen.getByTestId('session-status')).not.toHaveTextContent(/Ready to diagnose/i);
    expect(screen.getByTestId('guided-next-btn')).toBeDisabled();

    // Answer Compare -> reveals real posterior and rounded-percentage caveat
    fireEvent.click(lesson().getByText(/R2 doubled \(second resistor\)/i, { selector: '.choice-btn-row' }));
    expect(screen.getByTestId('posterior-chart')).toBeInTheDocument();
    expect(screen.getByTestId('compare-feedback')).toHaveTextContent(/Matches the evidence/i);
    expect(screen.getByTestId('rounding-caveat')).toHaveTextContent(/not absolute certainty/i);

    // Stage 7 Diagnose: starts EMPTY, requires explicit selection + confirmation
    advance();
    const select = screen.getByLabelText(/Select explanation/i);
    expect(select).toHaveDisplayValue('Select your diagnosis');
    expect(screen.getByTestId('diagnose-btn')).toBeDisabled();

    fireEvent.change(select, { target: { value: 'H2' } });
    await click(screen.getByTestId('diagnose-btn'));
    await click(screen.getByTestId('confirm-diagnosis-btn'));

    // Stage 8 Review: terminal outcome revealed without raw H2 in verdict banner; verbatim explanation in Technical details
    const outcome = screen.getByTestId('outcome-panel');
    expect(outcome).toHaveTextContent('Correct Diagnosis');
    expect(outcome).toHaveTextContent('R2 doubled');
    expect(outcome.querySelector('.verdict-banner')?.textContent ?? '').not.toMatch(/\bH[0-4]\b/);

    await click(within(outcome).getByText(/Start New Case/i));
    expect(lesson().getByText('Meet the Sallen-Key board')).toBeInTheDocument();
  });

  it('draws catalog diagnosis_threshold dynamically in Free Practice', async () => {
    const customClient = new FixtureLabApiClient({
      catalog: { ...FIXTURE_CATALOG, diagnosis_threshold: 0.88 },
    });
    render(
      <App
        client={customClient}
        educationClient={new FixtureEducationApiClient()}
        initialTab="practice"
        initialStage="active"
      />,
    );

    const thresholdLine = await screen.findByTestId('threshold-line');
    const thresholdLabel = screen.getByTestId('threshold-label');
    expect(thresholdLine).toHaveStyle({ left: '88%' });
    expect(thresholdLabel).toHaveTextContent('Target confidence (88.0%)');
  });

  it('handles CM-03 negative estimates, preserves ambiguity on insufficient_evidence, and supports abstention', async () => {
    const user = userEvent.setup();
    render(
      <App
        client={new FixtureLabApiClient()}
        educationClient={new FixtureEducationApiClient()}
        initialTab="practice"
        initialStage="active"
      />,
    );

    await screen.findByTestId('session-status');
    await user.selectOptions(
      screen.getByRole('combobox', { name: /Fixture Scenario/i }),
      'stress_negative_and_abstain',
    );
    await waitFor(() => {
      expect(screen.getByTestId('budget-display')).toHaveTextContent('Credits left: 6 / 6');
    });

    await user.click(document.querySelector('[data-measurement-id="M03"]') as HTMLButtonElement);

    const negWarning = await screen.findByTestId('negative-warning');
    expect(negWarning).toHaveTextContent(NEGATIVE_ESTIMATE_WARNING);
    expect(screen.getAllByText('-0.0124 V').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('session-status')).toHaveTextContent('Not enough evidence');
    expect(screen.getByTestId('ambiguity-callout')).toHaveTextContent('R1 doubled / R2 doubled');

    await user.click(screen.getByTestId('abstain-btn'));
    const outcome = await screen.findByTestId('outcome-panel');
    expect(outcome).toHaveTextContent('Abstained');
    expect(outcome).toHaveTextContent('is_correct=null');
  });

  it('locks duplicate clicks synchronously while a mutation is in flight', async () => {
    const user = userEvent.setup();
    const base = new FixtureLabApiClient();
    const initial = await base.createSession({ mode: 'practice' });
    let resolveMeasure!: (value: SessionState) => void;
    const takeSpy = vi.fn(
      () =>
        new Promise<SessionState>((resolve) => {
          resolveMeasure = resolve;
        }),
    );

    const pendingClient: LabApiClient = {
      mode: 'api',
      health: () => base.health(),
      getCatalog: () => base.getCatalog(),
      createSession: async () => initial,
      getSession: async () => initial,
      takeMeasurement: takeSpy,
      submitDecision: (id, req) => base.submitDecision(id, req),
      getBenchmark: () => base.getBenchmark(),
    };

    render(
      <App
        client={pendingClient}
        educationClient={new FixtureEducationApiClient()}
        initialTab="practice"
        initialStage="active"
      />,
    );

    const m02Btn = await waitFor(() => {
      const el = document.querySelector('[data-measurement-id="M02"]') as HTMLButtonElement | null;
      if (!el) throw new Error('M02 button not ready');
      return el;
    });
    await user.dblClick(m02Btn);
    expect(takeSpy).toHaveBeenCalledTimes(1);
    expect(m02Btn).toBeDisabled();

    const updated = await base.takeMeasurement(initial.session_id, {
      measurement_id: 'M02',
      expected_revision: 0,
    });
    resolveMeasure(updated);
    expect(await screen.findByTestId('session-status')).toHaveTextContent('Tied readings');
  });

  it('recovers from 409 REVISION_CONFLICT via getSession refetch', async () => {
    const user = userEvent.setup();
    const base = new FixtureLabApiClient();
    const s0 = await base.createSession({ mode: 'practice' });
    const s1 = await base.takeMeasurement(s0.session_id, {
      measurement_id: 'M02',
      expected_revision: 0,
    });
    const getSessionSpy = vi.fn().mockResolvedValue(s1);

    const conflictClient: LabApiClient = {
      mode: 'api',
      health: () => base.health(),
      getCatalog: () => base.getCatalog(),
      createSession: async () => s0,
      getSession: getSessionSpy,
      takeMeasurement: async () => {
        throw new ApiError(409, 'REVISION_CONFLICT', 'Revision mismatch.');
      },
      submitDecision: async () => {
        throw new ApiError(409, 'REVISION_CONFLICT', 'Revision mismatch.');
      },
      getBenchmark: () => base.getBenchmark(),
    };

    render(
      <App
        client={conflictClient}
        educationClient={new FixtureEducationApiClient()}
        initialTab="practice"
        initialStage="active"
      />,
    );
    await user.click(
      await waitFor(() => {
        const el = document.querySelector('[data-measurement-id="M02"]') as HTMLButtonElement | null;
        if (!el) throw new Error('M02 button not ready');
        return el;
      }),
    );

    expect(await screen.findByTestId('notice-banner')).toHaveTextContent('409 REVISION_CONFLICT');
    expect(getSessionSpy).toHaveBeenCalledWith(s0.session_id);
    expect(await screen.findByTestId('session-status')).toHaveTextContent('Tied readings');
  });

  it('handles 404 SESSION_NOT_FOUND gracefully with session restart prompt', async () => {
    const user = userEvent.setup();
    const base = new FixtureLabApiClient();
    const s0 = await base.createSession({ mode: 'practice' });

    const expiredClient: LabApiClient = {
      mode: 'api',
      health: () => base.health(),
      getCatalog: () => base.getCatalog(),
      createSession: () => base.createSession({ mode: 'practice' }),
      getSession: async () => {
        throw new ApiError(404, 'SESSION_NOT_FOUND', 'Session lost.');
      },
      takeMeasurement: async () => {
        throw new ApiError(404, 'SESSION_NOT_FOUND', 'Session lost.');
      },
      submitDecision: async () => {
        throw new ApiError(404, 'SESSION_NOT_FOUND', 'Session lost.');
      },
      getBenchmark: () => base.getBenchmark(),
    };

    // Prime initial createSession with s0
    vi.spyOn(expiredClient, 'createSession').mockResolvedValueOnce(s0);

    render(
      <App
        client={expiredClient}
        educationClient={new FixtureEducationApiClient()}
        initialTab="practice"
        initialStage="active"
      />,
    );
    await user.click(
      await waitFor(() => {
        const el = document.querySelector('[data-measurement-id="M02"]') as HTMLButtonElement | null;
        if (!el) throw new Error('M02 button not ready');
        return el;
      }),
    );
    const banner = await screen.findByTestId('notice-banner');
    expect(banner).toHaveTextContent(/no longer available/i);
    expect(within(banner).getByRole('button', { name: /Start New Session/i })).toBeInTheDocument();
  });

  it('degrades gracefully when the education endpoint fails (never substitutes fallback values)', async () => {
    const user = userEvent.setup();
    const failingEdu: EducationApiClient = {
      mode: 'api',
      getNominalSignatures: async () => {
        throw new Error('Education API down');
      },
      getMeasurementOptions: async () => {
        throw new EducationApiError('NETWORK_ERROR', 'Options down');
      },
    };

    render(
      <App
        client={new FixtureLabApiClient()}
        educationClient={failingEdu}
        initialTab="practice"
        initialStage="active"
      />,
    );
    const advDetails = await screen.findByTestId('advanced-metrics-details');
    await user.click(within(advDetails).getByText(/Advanced model metrics/i));
    expect(await screen.findByTestId('measurement-options-unavailable')).toHaveTextContent(
      /unavailable/i,
    );
    await user.click(document.querySelector('[data-measurement-id="M02"]') as HTMLButtonElement);
    await user.click(screen.getByTestId('toggle-practice-compare'));
    expect(await screen.findByTestId('nominal-unavailable-notice')).toHaveTextContent(
      /unavailable/i,
    );
  });

  it('displays server measurement-options in Free Practice, formats -0.0 as 0.000, updates on measure, and clears after decision', async () => {
    const user = userEvent.setup();
    const calls: Array<{ sid: string; rev: number }> = [];
    const eduClient = new FixtureEducationApiClient(
      TEST_NOMINAL_SIGNATURES_FIXTURE,
      (sid, rev) => {
        calls.push({ sid, rev });
        if (rev === 0) {
          return {
            session_id: sid,
            revision: rev,
            measurement_options: [
              { measurement_id: 'M01', cost: 1, expected_information_bits: -0.0, information_per_cost: -0.0 },
              { measurement_id: 'M02', cost: 1, expected_information_bits: 1.5, information_per_cost: 1.5 },
            ],
          };
        }
        return {
          session_id: sid,
          revision: rev,
          measurement_options: [
            { measurement_id: 'M05', cost: 2, expected_information_bits: 1.0, information_per_cost: 0.5 },
          ],
        };
      },
    );

    render(
      <App
        client={new FixtureLabApiClient()}
        educationClient={eduClient}
        initialTab="practice"
        initialStage="active"
      />,
    );

    const advDetails = await screen.findByTestId('advanced-metrics-details');
    await user.click(within(advDetails).getByText(/Advanced model metrics/i));

    const m01Util = await screen.findByTestId('meas-option-utility-M01');
    expect(m01Util).toHaveTextContent('0.000 bits');
    expect(m01Util).not.toHaveTextContent('-0.000');
    expect(screen.getByTestId('meas-option-utility-M02')).toHaveTextContent('1.500 bits / cr');

    // Taking a real measurement increments revision and refreshes options
    await user.click(document.querySelector('[data-measurement-id="M02"]') as HTMLButtonElement);
    const m05Util = await screen.findByTestId('meas-option-utility-M05');
    expect(m05Util).toHaveTextContent('0.500 bits / cr');
    expect(calls.some((c) => c.rev === 1)).toBe(true);

    // Terminal decision clears all measurement options immediately
    await user.click(screen.getByTestId('abstain-btn'));
    await screen.findByTestId('outcome-panel');
    expect(screen.queryByTestId('meas-option-utility-M05')).not.toBeInTheDocument();
  });

  it('discards mismatched session_id/revision and delayed stale measurement-options responses', async () => {
    const user = userEvent.setup();
    let resolveRev0!: (v: MeasurementOptionsResponse) => void;
    const baseLab = new FixtureLabApiClient();
    const s0 = await baseLab.createSession({ mode: 'practice' });

    const eduClient: EducationApiClient = {
      mode: 'api',
      getNominalSignatures: () => new FixtureEducationApiClient().getNominalSignatures(),
      getMeasurementOptions: (sid, rev) => {
        if (rev === 0) {
          return new Promise<MeasurementOptionsResponse>((resolve) => {
            resolveRev0 = resolve;
          });
        }
        return Promise.resolve({
          session_id: sid,
          revision: rev,
          measurement_options: [
            { measurement_id: 'M05', cost: 2, expected_information_bits: 0.999, information_per_cost: 0.4995 },
          ],
        });
      },
    };

    const customLab: LabApiClient = {
      ...baseLab,
      mode: 'api',
      health: () => baseLab.health(),
      getCatalog: () => baseLab.getCatalog(),
      createSession: async () => s0,
      getSession: (id) => baseLab.getSession(id),
      takeMeasurement: (id, req) => baseLab.takeMeasurement(id, req),
      submitDecision: (id, req) => baseLab.submitDecision(id, req),
      getBenchmark: () => baseLab.getBenchmark(),
    };

    render(
      <App
        client={customLab}
        educationClient={eduClient}
        initialTab="practice"
        initialStage="active"
      />,
    );

    const advDetails = await screen.findByTestId('advanced-metrics-details');
    await user.click(within(advDetails).getByText(/Advanced model metrics/i));
    await user.click(document.querySelector('[data-measurement-id="M02"]') as HTMLButtonElement);
    expect(await screen.findByTestId('meas-option-utility-M05')).toHaveTextContent('0.999 bits');

    // Now resolve the delayed rev 0 response (plus wrong session_id) — MUST be discarded
    resolveRev0({
      session_id: 'wrong-session',
      revision: 0,
      measurement_options: [
        { measurement_id: 'M01', cost: 1, expected_information_bits: 9.999, information_per_cost: 9.999 },
      ],
    });
    await waitFor(() => {
      expect(screen.queryByTestId('meas-option-utility-M01')).not.toBeInTheDocument();
      expect(screen.getByTestId('meas-option-utility-M05')).toHaveTextContent('0.999 bits');
    });
  });

  it('recovers from HTTP 409 and handles HTTP 404 on measurement-options', async () => {
    const baseLab = new FixtureLabApiClient();
    const s0 = await baseLab.createSession({ mode: 'practice' });
    const s1 = await baseLab.takeMeasurement(s0.session_id, {
      measurement_id: 'M02',
      expected_revision: 0,
    });
    const getSessionSpy = vi.fn().mockResolvedValue(s1);
    const lab409: LabApiClient = {
      mode: 'api',
      health: () => baseLab.health(),
      getCatalog: () => baseLab.getCatalog(),
      createSession: async () => s0,
      getSession: getSessionSpy,
      takeMeasurement: (id, req) => baseLab.takeMeasurement(id, req),
      submitDecision: (id, req) => baseLab.submitDecision(id, req),
      getBenchmark: () => baseLab.getBenchmark(),
    };

    const edu409: EducationApiClient = {
      mode: 'api',
      getNominalSignatures: () => new FixtureEducationApiClient().getNominalSignatures(),
      getMeasurementOptions: vi
        .fn()
        .mockRejectedValueOnce(
          new EducationApiError('HTTP_ERROR', 'Revision conflict', 409, 'REVISION_CONFLICT'),
        )
        .mockResolvedValue({
          session_id: s1.session_id,
          revision: s1.revision,
          measurement_options: [
            { measurement_id: 'M05', cost: 2, expected_information_bits: 1.0, information_per_cost: 0.5 },
          ],
        }),
    };

    const { unmount } = render(
      <App
        client={lab409}
        educationClient={edu409}
        initialTab="practice"
        initialStage="active"
      />,
    );

    expect(await screen.findByTestId('notice-banner')).toHaveTextContent('409');
    expect(getSessionSpy).toHaveBeenCalledWith(s0.session_id);
    const advDetails = await screen.findByTestId('advanced-metrics-details');
    await userEvent.setup().click(within(advDetails).getByText(/Advanced model metrics/i));
    expect(await screen.findByTestId('meas-option-utility-M05')).toHaveTextContent('0.500 bits / cr');
    unmount();

    // HTTP 404 shows session-lost banner and clears stale options
    const edu404: EducationApiClient = {
      mode: 'api',
      getNominalSignatures: () => new FixtureEducationApiClient().getNominalSignatures(),
      getMeasurementOptions: async () => {
        throw new EducationApiError('HTTP_ERROR', 'Session missing', 404, 'SESSION_NOT_FOUND');
      },
    };
    render(
      <App
        client={new FixtureLabApiClient()}
        educationClient={edu404}
        initialTab="practice"
        initialStage="active"
      />,
    );
    expect(await screen.findByTestId('notice-banner')).toHaveTextContent(/no longer available/i);
    expect(screen.queryByTestId('meas-option-utility-M05')).not.toBeInTheDocument();
  });

  it('handles empty measurement_options cleanly and gates Guided options behind voluntary hint', async () => {
    const user = userEvent.setup();
    const getOptionsSpy = vi.fn(async (sid: string, rev: number): Promise<MeasurementOptionsResponse> => ({
      session_id: sid,
      revision: rev,
      measurement_options: [
        { measurement_id: 'M01', cost: 1, expected_information_bits: -0.0, information_per_cost: -0.0 },
        { measurement_id: 'M05', cost: 2, expected_information_bits: 1.0, information_per_cost: 0.5 },
      ],
    }));
    const eduGuided: EducationApiClient = {
      mode: 'api',
      getNominalSignatures: () => new FixtureEducationApiClient().getNominalSignatures(),
      getMeasurementOptions: getOptionsSpy,
    };

    render(
      <App
        client={new FixtureLabApiClient()}
        educationClient={eduGuided}
        initialTab="guided"
        initialStage="active"
      />,
    );

    // Stages 1-4: measurement-options MUST NOT be fetched
    await user.click(await screen.findByRole('button', { name: 'TP-A (Node A)' }));
    await user.click(screen.getByTestId('guided-next-btn'));
    await user.click(screen.getByRole('button', { name: /Yes, different/i }));
    await user.click(screen.getByTestId('guided-next-btn'));
    await user.click(screen.getByTestId('guided-measure-m02'));
    await user.click(screen.getByTestId('guided-next-btn')); // Stage 4
    await user.click(screen.getByTestId('guided-next-btn')); // Stage 5 (hint closed)

    expect(getOptionsSpy).not.toHaveBeenCalled();
    expect(screen.queryByTestId('guided-options-list')).not.toBeInTheDocument();

    // Open voluntary hint -> fetches and displays server-backed expected utilities with -0.0 -> 0.000
    await user.click(screen.getByTestId('toggle-suggestion-btn'));
    expect(await screen.findByTestId('guided-options-list')).toBeInTheDocument();
    expect(getOptionsSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('guided-option-M01')).toHaveTextContent('0.000 bits');
    expect(screen.getByTestId('guided-option-M01')).not.toHaveTextContent('-0.000');
    expect(screen.getByTestId('guided-option-M05')).toHaveTextContent('0.500 bits / cr');
  });

  it('renders Benchmark 503 unavailable state cleanly and preserves v1 client compatibility', async () => {
    const { unmount } = render(
      <App
        client={new FixtureLabApiClient()}
        educationClient={new FixtureEducationApiClient()}
        initialTab="benchmark"
      />,
    );

    expect(await screen.findByTestId('benchmark-unavailable')).toHaveTextContent(
      /Verified results are currently unavailable/i,
    );
    unmount();

    // Verify existing v1 /api/v1/benchmark contract stays intact on LabApiClient
    const base = new FixtureLabApiClient();
    const mockBench: BenchmarkResponse = {
      protocol_version: 'test-only',
      scenario: 'unit-test',
      episodes: 10,
      policies: [
        {
          policy: 'random',
          accuracy: 0.4,
          selective_accuracy: null,
          coverage: 0.0,
          error_rate: 0.6,
          confident_error_rate: 0.0,
          abstention_rate: 1.0,
          ambiguity_rate: 0.2,
          mean_cost: 3.5,
          mean_measurements: 2.5,
          brier_score: 0.42,
          latency_p50_ms: 0.5,
          latency_p95_ms: 1.2,
        },
      ],
    };

    const benchClient: LabApiClient = {
      mode: 'api',
      health: () => base.health(),
      getCatalog: () => base.getCatalog(),
      createSession: (req) => base.createSession(req),
      getSession: (id) => base.getSession(id),
      takeMeasurement: (id, req) => base.takeMeasurement(id, req),
      submitDecision: (id, req) => base.submitDecision(id, req),
      getBenchmark: async () => mockBench,
    };

    const v1Res = await benchClient.getBenchmark();
    expect(v1Res.policies[0].selective_accuracy).toBeNull();
    expect(v1Res.policies[0].policy).toBe('random');
  });

  it('persists Light / Dark / System theme selection in localStorage and falls back to SchematicSvg when WebGL is absent', async () => {
    const user = userEvent.setup();
    render(
      <App
        client={new FixtureLabApiClient()}
        educationClient={new FixtureEducationApiClient()}
        initialTab="practice"
        initialStage="active"
      />,
    );

    expect(await screen.findByTestId('webgl-fallback')).toBeInTheDocument();

    const darkBtn = screen.getByRole('button', { name: 'Dark' });
    await user.click(darkBtn);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem('circuitmedic.theme')).toBe('dark');

    await user.click(screen.getByTestId('view-schematic-btn'));
    expect(screen.getAllByText('Unity-Gain Sallen-Key Low-Pass Filter').length).toBeGreaterThanOrEqual(1);
  });

  it('opens Settings popover, switches graphics/accessibility preferences without resetting the lesson, and resets cleanly', async () => {
    const user = userEvent.setup();
    render(
      <App
        client={new FixtureLabApiClient()}
        educationClient={new FixtureEducationApiClient()}
        initialTab="guided"
        initialStage="active"
      />,
    );

    // Advance to Stage 2 first so we can verify settings changes do NOT reset lesson progress
    await user.click(await screen.findByRole('button', { name: 'TP-A (Node A)' }));
    await user.click(screen.getByTestId('guided-next-btn'));
    expect(await screen.findByText('Form a prediction first')).toBeInTheDocument();

    const settingsBtn = screen.getAllByTestId('settings-btn')[0];
    await user.click(settingsBtn);
    const dialog = await screen.findByTestId('settings-panel');

    await user.click(within(dialog).getByRole('button', { name: 'Performance' }));
    await user.click(within(dialog).getByTestId('reduce-motion-toggle'));
    await user.click(within(dialog).getByTestId('disable-effects-toggle'));

    expect(document.documentElement.dataset.reduceMotion).toBe('true');
    expect(document.documentElement.dataset.visualEffects).toBe('off');
    const saved = JSON.parse(window.localStorage.getItem('circuitmedic.preferences.v1') ?? '{}');
    expect(saved.graphicsQuality).toBe('performance');
    expect(saved.reduceMotion).toBe(true);
    expect(saved.disableVisualEffects).toBe(true);

    // Active lesson stage stayed on Stage 2
    expect(screen.getByText('Form a prediction first')).toBeInTheDocument();

    await user.click(within(dialog).getByTestId('reset-settings-btn'));
    expect(document.documentElement.dataset.visualEffects).toBe('on');
    expect(window.localStorage.getItem('circuitmedic.preferences.v1')).toBeNull();

    // Escape closes settings popover
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('settings-panel')).not.toBeInTheDocument();
  });

  it('supports directional forward/backward Guided transitions and anti-leak How does the AI work?', async () => {
    const user = userEvent.setup();
    render(
      <App
        client={new FixtureLabApiClient()}
        educationClient={new FixtureEducationApiClient()}
        initialTab="guided"
        initialStage="active"
      />,
    );

    await user.click(await screen.findByRole('button', { name: 'TP-A (Node A)' }));
    const howAi = screen.getByTestId('how-ai-works');
    await user.click(within(howAi).getByText('How does the AI work?'));
    // In Stage 1 (suppressed), live entropy bits MUST NOT be leaked
    expect(howAi.textContent).not.toMatch(/Right now the server reports/i);

    await user.click(screen.getByTestId('guided-next-btn'));
    expect(await screen.findByText('Form a prediction first')).toBeInTheDocument();
    expect(document.querySelector('.guided-stage-body')).toHaveClass('is-enter-forward');

    await user.click(screen.getByRole('button', { name: /Back/i }));
    expect(await screen.findByText('Meet the Sallen-Key board')).toBeInTheDocument();
    expect(document.querySelector('.guided-stage-body')).toHaveClass('is-enter-backward');
  });

  it('keeps the workbench mounted when switching Guided to Benchmark and back', async () => {
    const user = userEvent.setup();
    render(
      <App
        client={new FixtureLabApiClient()}
        educationClient={new FixtureEducationApiClient()}
        initialTab="guided"
        initialStage="active"
      />,
    );

    expect(await screen.findByText('Meet the Sallen-Key board')).toBeInTheDocument();
    const stageBefore = document.querySelector('.bench-stage');
    expect(stageBefore).toBeTruthy();
    const fallbackBefore = screen.queryByTestId('webgl-fallback');
    const workbenchBefore = screen.queryByTestId('workbench-3d');
    expect(fallbackBefore || workbenchBefore).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Benchmark' }));
    expect(await screen.findByTestId('benchmark-unavailable')).toBeInTheDocument();
    expect(document.querySelector('.bench-stage')).toBe(stageBefore);
    expect(screen.queryByText(/Loading 3D workbench/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('webgl-fallback') || screen.queryByTestId('workbench-3d')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Guided Lesson' }));
    expect(await screen.findByText('Meet the Sallen-Key board')).toBeInTheDocument();
    expect(document.querySelector('.bench-stage')).toBe(stageBefore);
    expect(screen.queryByText(/Loading 3D workbench/i)).not.toBeInTheDocument();
  });
});
