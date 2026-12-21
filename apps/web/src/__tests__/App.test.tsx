import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { ApiError, type LabApiClient } from '../api/client';
import { FIXTURE_CATALOG, FixtureLabApiClient } from '../api/fixtureClient';
import type { BenchmarkResponse, SessionState } from '../types/api';
import { NEGATIVE_ESTIMATE_WARNING } from '../utils/format';

describe('App integration flows', () => {
  it('completes the Guided Challenge flow from M02 prompt through ambiguity, M05, diagnosis, and reset', async () => {
    const user = userEvent.setup();
    render(<App client={new FixtureLabApiClient()} />);

    // Initial Guided state
    expect(await screen.findByTestId('session-status')).toHaveTextContent('Collecting Evidence');
    expect(screen.getByTestId('budget-display')).toHaveTextContent('6 / 6 credits');
    expect(screen.getByText('Teaching Prompt')).toBeInTheDocument();
    expect(screen.getByTestId('premature-warning')).toBeInTheDocument();

    expect(screen.getByLabelText(/Select hypothesis/i)).toHaveDisplayValue('Select your diagnosis');
    expect(screen.getByTestId('diagnose-btn')).toBeDisabled();
    expect(screen.getAllByText('Equally likely')).toHaveLength(2);
    expect(screen.queryByText('Leading')).not.toBeInTheDocument();
    expect(screen.getByText(/Start with M02 to measure the output voltage/i)).toBeInTheDocument();

    // Only M02 is initially enabled
    const m02Btn = screen.getByRole('button', { name: /M02/i });
    const m05Btn = screen.getByRole('button', { name: /M05/i });
    expect(m02Btn).toBeEnabled();
    expect(m05Btn).toBeDisabled();

    // Take M02 -> ambiguous R1/R2
    await user.click(m02Btn);
    expect(await screen.findByTestId('session-status')).toHaveTextContent('Nominal Ambiguity');
    expect(screen.getByTestId('ambiguity-callout')).toHaveTextContent('H1 / H2');
    expect(screen.getByTestId('budget-display')).toHaveTextContent('5 / 6 credits');

    // Optional M01 keeps ambiguity
    await user.click(screen.getByRole('button', { name: /M01/i }));
    expect(await screen.findByTestId('budget-display')).toHaveTextContent('4 / 6 credits');
    expect(screen.getByTestId('session-status')).toHaveTextContent('Nominal Ambiguity');

    // Take M05 -> ready (click from the Benchtop Instrument dock)
    const instrumentDock = screen.getByRole('complementary', { name: /Benchtop Instrument/i });
    await user.click(within(instrumentDock).getByRole('button', { name: /M05/i }));
    expect(await screen.findByTestId('session-status')).toHaveTextContent('Ready to Diagnose');
    expect(screen.queryByTestId('premature-warning')).not.toBeInTheDocument();

    // Diagnose H2 -> outcome panel
    expect(screen.getByTestId('diagnose-btn')).toBeDisabled();
    await user.selectOptions(screen.getByLabelText(/Select hypothesis/i), 'H2');
    await user.click(screen.getByTestId('diagnose-btn'));
    const outcome = await screen.findByTestId('outcome-panel');
    expect(outcome).toHaveTextContent('Correct Diagnosis');
    expect(outcome).toHaveTextContent('H2');

    // Reset via New Session button creates a brand-new session at rev 0
    await user.click(screen.getByTestId('new-session-btn'));
    expect(await screen.findByTestId('session-status')).toHaveTextContent('Collecting Evidence');
    expect(screen.getByTestId('budget-display')).toHaveTextContent('6 / 6 credits');
  });

  it('draws the diagnosis threshold dynamically from catalog.diagnosis_threshold (not hardcoded)', async () => {
    const customClient = new FixtureLabApiClient({
      catalog: { ...FIXTURE_CATALOG, diagnosis_threshold: 0.88 },
    });
    render(<App client={customClient} initialTab="practice" />);

    const thresholdLine = await screen.findByTestId('threshold-line');
    const thresholdLabel = screen.getByTestId('threshold-label');
    expect(thresholdLine).toHaveStyle({ left: '88%' });
    expect(thresholdLabel).toHaveTextContent('Threshold 88.0%');
  });

  it('warns on signed negative estimates (CM-03), preserves ambiguity on insufficient_evidence, and supports abstention', async () => {
    const user = userEvent.setup();
    render(<App client={new FixtureLabApiClient()} initialTab="practice" />);

    await screen.findByTestId('session-status');
    await user.selectOptions(
      screen.getByRole('combobox', { name: /Fixture Scenario/i }),
      'stress_negative_and_abstain',
    );
    await waitFor(() => {
      expect(screen.getByTestId('budget-display')).toHaveTextContent('6 / 6 credits');
    });

    await user.click(screen.getByRole('button', { name: /M03/i }));

    // Signed negative reading is unclipped and exact warning appears
    const negWarning = await screen.findByTestId('negative-warning');
    expect(negWarning).toHaveTextContent(NEGATIVE_ESTIMATE_WARNING);
    expect(screen.getAllByText('-0.0124 V').length).toBeGreaterThanOrEqual(1);

    // Ambiguity group remains visible even under insufficient_evidence
    expect(screen.getByTestId('session-status')).toHaveTextContent('Insufficient Evidence');
    expect(screen.getByTestId('ambiguity-callout')).toHaveTextContent('H1 / H2');

    // Abstain reveals ground truth with no correctness verdict
    await user.click(screen.getByTestId('abstain-btn'));
    const outcome = await screen.findByTestId('outcome-panel');
    expect(outcome).toHaveTextContent('Abstained');
    expect(outcome).toHaveTextContent('is_correct = null');
  });

  it('disables mutation controls while a measurement request is in flight', async () => {
    const user = userEvent.setup();
    const base = new FixtureLabApiClient();
    let resolveMeasure!: (value: SessionState) => void;
    const initial = await base.createSession({ mode: 'guided' });

    const pendingClient: LabApiClient = {
      mode: 'api',
      health: () => base.health(),
      getCatalog: () => base.getCatalog(),
      createSession: async () => initial,
      getSession: async () => initial,
      takeMeasurement: () =>
        new Promise<SessionState>((resolve) => {
          resolveMeasure = resolve;
        }),
      submitDecision: () => base.submitDecision(initial.session_id, { action: 'abstain', expected_revision: 0 }),
      getBenchmark: () => base.getBenchmark(),
    };

    render(<App client={pendingClient} />);
    const m02Btn = await screen.findByRole('button', { name: /M02/i });
    const diagnoseBtn = screen.getByTestId('diagnose-btn');
    const abstainBtn = screen.getByTestId('abstain-btn');

    await user.click(m02Btn);
    expect(m02Btn).toBeDisabled();
    expect(diagnoseBtn).toBeDisabled();
    expect(abstainBtn).toBeDisabled();

    const updated = await base.takeMeasurement(initial.session_id, {
      measurement_id: 'M02',
      expected_revision: 0,
    });
    resolveMeasure(updated);

    expect(await screen.findByTestId('session-status')).toHaveTextContent('Nominal Ambiguity');
  });

  it('refetches the session automatically on 409 REVISION_CONFLICT', async () => {
    const user = userEvent.setup();
    const base = new FixtureLabApiClient();
    const s0 = await base.createSession({ mode: 'guided' });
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

    render(<App client={conflictClient} />);
    await user.click(await screen.findByRole('button', { name: /M02/i }));

    expect(await screen.findByTestId('notice-banner')).toHaveTextContent('409 REVISION_CONFLICT');
    expect(getSessionSpy).toHaveBeenCalledWith(s0.session_id);
    expect(await screen.findByTestId('session-status')).toHaveTextContent('Nominal Ambiguity');
  });

  it('shows honest BENCHMARK_UNAVAILABLE state on 503 and renders 200 BenchmarkResponse including null selective_accuracy', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App client={new FixtureLabApiClient()} initialTab="benchmark" />);

    const unavail = await screen.findByTestId('benchmark-unavailable');
    expect(unavail).toHaveTextContent('BENCHMARK_UNAVAILABLE');
    unmount();

    const base = new FixtureLabApiClient();
    const mockBench: BenchmarkResponse = {
      protocol_version: 'test-only-contract-check',
      scenario: 'unit-test-mock',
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

    render(<App client={benchClient} initialTab="benchmark" />);
    const table = await screen.findByRole('table');
    expect(within(table).getByText('random')).toBeInTheDocument();
    expect(within(table).getByText('N/A')).toBeInTheDocument();

    // Switching back to Guided Challenge works cleanly
    await user.click(screen.getByRole('button', { name: 'Guided Challenge' }));
    expect(await screen.findByTestId('session-status')).toHaveTextContent('Collecting Evidence');
  });

  it('transitions smoothly from Welcome overlay into the interactive workbench', async () => {
    const user = userEvent.setup();
    render(<App client={new FixtureLabApiClient()} initialStage="welcome" />);

    expect(await screen.findByTestId('welcome-overlay')).toBeInTheDocument();
    expect(screen.queryByTestId('session-status')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('start-guided-btn'));
    expect(screen.queryByTestId('welcome-overlay')).not.toBeInTheDocument();
    expect(await screen.findByTestId('session-status')).toHaveTextContent('Collecting Evidence');
    expect(screen.getByRole('button', { name: /M02/i })).toBeEnabled();
  });

  it('falls back gracefully to SchematicSvg when WebGL is unavailable and supports manual view toggle', async () => {
    const user = userEvent.setup();
    render(<App client={new FixtureLabApiClient()} />);

    // jsdom has no WebGL context -> graceful SchematicSvg fallback
    expect(await screen.findByTestId('webgl-fallback')).toBeInTheDocument();
    expect(screen.getByText(/Schematic View active/i)).toBeInTheDocument();

    await user.click(screen.getByTestId('view-schematic-btn'));
    expect(screen.queryByTestId('webgl-fallback')).not.toBeInTheDocument();
    expect(screen.getByText('Unity-Gain Sallen-Key Low-Pass Filter')).toBeInTheDocument();

    await user.click(screen.getByTestId('view-3d-btn'));
    expect(await screen.findByTestId('webgl-fallback')).toBeInTheDocument();
  });

  it('focuses H1/H2 in Guided mode and lets the user expand all 5 hypotheses', async () => {
    const user = userEvent.setup();
    render(<App client={new FixtureLabApiClient()} />);

    await screen.findByTestId('posterior-chart');
    const chart = screen.getByTestId('posterior-chart');
    expect(within(chart).getByText('H1')).toBeInTheDocument();
    expect(within(chart).getByText('H2')).toBeInTheDocument();
    expect(within(chart).queryByText('H0')).not.toBeInTheDocument();
    expect(within(chart).queryByText('H3')).not.toBeInTheDocument();

    const toggleBtn = screen.getByTestId('toggle-all-hypotheses');
    await user.click(toggleBtn);
    expect(within(chart).getByText('H0')).toBeInTheDocument();
    expect(within(chart).getByText('H3')).toBeInTheDocument();
    expect(within(chart).getByText('H4')).toBeInTheDocument();

    await user.click(toggleBtn);
    expect(within(chart).queryByText('H0')).not.toBeInTheDocument();
  });

  it('differentiates incorrect diagnosis and displays printed nominal vs revealed actual value', async () => {
    const user = userEvent.setup();
    render(<App client={new FixtureLabApiClient()} />);

    await screen.findByTestId('session-status');
    await user.selectOptions(screen.getByLabelText(/Select hypothesis/i), 'H1');
    await user.click(screen.getByTestId('diagnose-btn'));

    const outcome = await screen.findByTestId('outcome-panel');
    expect(outcome).toHaveTextContent('Incorrect Diagnosis');
    expect(outcome).toHaveTextContent('Printed nominal:');
    expect(outcome).toHaveTextContent('10 kΩ');
    expect(outcome).toHaveTextContent('Revealed actual:');
    expect(outcome).toHaveTextContent('20 kΩ');
    expect(outcome).toHaveTextContent('H2');
  });

  it('lets the user tune excitation frequency without spending credits or taking a measurement', async () => {
    const user = userEvent.setup();
    render(<App client={new FixtureLabApiClient()} />);

    await screen.findByTestId('budget-display');
    expect(screen.getByTestId('budget-display')).toHaveTextContent('6 / 6 credits');

    await user.click(screen.getByTestId('freq-select-500'));
    await user.click(screen.getByTestId('freq-select-5.00k'));

    expect(screen.getByTestId('budget-display')).toHaveTextContent('6 / 6 credits');
    expect(screen.getByText(/No readings yet/i)).toBeInTheDocument();
  });
});
