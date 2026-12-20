import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type LabApiClient } from './api/client';
import { FixtureLabApiClient, type PracticeFixtureScenario } from './api/fixtureClient';
import { HttpLabApiClient } from './api/httpClient';
import { BenchmarkPanel } from './components/BenchmarkPanel';
import { DecisionPanel } from './components/DecisionPanel';
import { HistoryTable } from './components/HistoryTable';
import { PosteriorPanel } from './components/PosteriorPanel';
import { SchematicSvg } from './components/SchematicSvg';
import { Workbench3D } from './components/Workbench3D';
import type {
  CatalogResponse,
  HypothesisId,
  MeasurementId,
  NodeId,
  SessionMode,
  SessionState,
} from './types/api';
import {
  displayNodeLabel,
  formatBits,
  formatFrequencyHz,
  formatReasonCodeLabel,
  formatStatusIcon,
  formatStatusLabel,
  formatVoltageV,
  NEGATIVE_ESTIMATE_WARNING,
} from './utils/format';
import type { WorkbenchStage } from './workbench3d/sceneTypes';

type ActiveTab = 'guided' | 'practice' | 'benchmark';
type RenderView = '3d' | 'schematic';

export interface AppProps {
  client?: LabApiClient;
  initialTab?: ActiveTab;
  initialStage?: WorkbenchStage;
}

function createDefaultClient(): LabApiClient {
  if (import.meta.env.VITE_API_MODE === 'api') {
    return new HttpLabApiClient(import.meta.env.VITE_API_BASE_URL ?? '');
  }
  return new FixtureLabApiClient();
}

export function App({
  client: injectedClient,
  initialTab = 'guided',
  initialStage = 'active',
}: AppProps) {
  const client = useMemo(() => injectedClient ?? createDefaultClient(), [injectedClient]);
  const isFixtureClient = client instanceof FixtureLabApiClient;

  const [stage, setStage] = useState<WorkbenchStage>(
    initialTab === 'benchmark' ? 'active' : initialStage,
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>(initialTab);
  const [renderView, setRenderView] = useState<RenderView>('3d');
  const [practiceScenario, setPracticeScenario] = useState<PracticeFixtureScenario>('standard');
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [sessionsByMode, setSessionsByMode] = useState<Partial<Record<SessionMode, SessionState>>>({});
  const [selectedNode, setSelectedNode] = useState<NodeId>('VOUT');
  const [selectedFrequencyHz, setSelectedFrequencyHz] = useState<number>(1591.549431);
  const [selectedHypothesis, setSelectedHypothesis] = useState<HypothesisId>('H2');
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const currentMode: SessionMode = activeTab === 'practice' ? 'practice' : 'guided';
  const activeSession = activeTab === 'benchmark' ? null : (sessionsByMode[currentMode] ?? null);

  const startSession = useCallback(
    async (mode: SessionMode) => {
      setErrorBanner(null);
      setNoticeBanner(null);
      setIsSubmitting(true);
      try {
        const created = await client.createSession({ mode });
        if (!mountedRef.current) return;
        setSessionsByMode((prev) => ({ ...prev, [mode]: created }));
        setSelectedNode('VOUT');
        setSelectedFrequencyHz(catalog?.natural_frequency_hz ?? 1591.549431);
        setSelectedHypothesis(mode === 'guided' ? 'H2' : 'H0');
      } catch (err) {
        if (!mountedRef.current) return;
        setErrorBanner(err instanceof Error ? err.message : 'Unable to start a new session.');
      } finally {
        if (mountedRef.current) setIsSubmitting(false);
      }
    },
    [catalog?.natural_frequency_hz, client],
  );

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      setLoading(true);
      setErrorBanner(null);
      try {
        const loadedCatalog = await client.getCatalog();
        const initialMode: SessionMode = initialTab === 'practice' ? 'practice' : 'guided';
        const created = await client.createSession({ mode: initialMode });
        if (cancelled) return;
        setCatalog(loadedCatalog);
        setSelectedFrequencyHz(loadedCatalog.natural_frequency_hz);
        setSessionsByMode({ [initialMode]: created });
        setSelectedHypothesis(initialMode === 'guided' ? 'H2' : 'H0');
      } catch (err) {
        if (!cancelled) {
          setErrorBanner(err instanceof Error ? err.message : 'Failed to initialize lab.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [client, initialTab]);

  useEffect(() => {
    if (loading || activeTab === 'benchmark' || !catalog) return;
    if (!sessionsByMode[currentMode]) {
      void startSession(currentMode);
    }
  }, [activeTab, catalog, currentMode, loading, sessionsByMode, startSession]);

  const handleApiMutationError = useCallback(
    async (err: unknown, sessionId: string, mode: SessionMode) => {
      if (err instanceof ApiError && err.status === 409 && err.code === 'REVISION_CONFLICT') {
        setNoticeBanner(
          'Session state was out of sync (409 REVISION_CONFLICT). Refetched the latest revision from the server.',
        );
        try {
          const refreshed = await client.getSession(sessionId);
          if (mountedRef.current) {
            setSessionsByMode((prev) => ({ ...prev, [mode]: refreshed }));
          }
        } catch (refreshErr) {
          if (mountedRef.current) {
            setErrorBanner(
              refreshErr instanceof Error
                ? `Conflict recovery failed: ${refreshErr.message}`
                : 'Conflict recovery failed.',
            );
          }
        }
        return;
      }

      setErrorBanner(
        err instanceof ApiError
          ? `${err.code}: ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Operation failed.',
      );
    },
    [client],
  );

  const handleMeasure = useCallback(
    async (measurementId: MeasurementId) => {
      if (!activeSession || isSubmitting) return;
      const def = catalog?.measurements.find((m) => m.id === measurementId);
      if (def) {
        setSelectedNode(def.node);
        setSelectedFrequencyHz(def.frequency_hz);
      }
      setErrorBanner(null);
      setNoticeBanner(null);
      setIsSubmitting(true);
      try {
        const updated = await client.takeMeasurement(activeSession.session_id, {
          measurement_id: measurementId,
          expected_revision: activeSession.revision,
        });
        if (!mountedRef.current) return;
        setSessionsByMode((prev) => ({ ...prev, [activeSession.mode]: updated }));
      } catch (err) {
        if (mountedRef.current) {
          await handleApiMutationError(err, activeSession.session_id, activeSession.mode);
        }
      } finally {
        if (mountedRef.current) setIsSubmitting(false);
      }
    },
    [activeSession, catalog?.measurements, handleApiMutationError, isSubmitting],
  );

  const handleQuickMeasure = useCallback(() => {
    if (!catalog || !activeSession) return;
    const match = catalog.measurements.find(
      (m) =>
        m.node === selectedNode &&
        Math.abs(m.frequency_hz - selectedFrequencyHz) < 1 &&
        activeSession.available_measurements.includes(m.id),
    );
    if (match) {
      void handleMeasure(match.id);
    }
  }, [activeSession, catalog, handleMeasure, selectedFrequencyHz, selectedNode]);

  const handleDiagnose = useCallback(async () => {
    if (!activeSession || isSubmitting) return;
    setErrorBanner(null);
    setNoticeBanner(null);
    setIsSubmitting(true);
    try {
      const updated = await client.submitDecision(activeSession.session_id, {
        action: 'diagnose',
        hypothesis_id: selectedHypothesis,
        expected_revision: activeSession.revision,
      });
      if (!mountedRef.current) return;
      setSessionsByMode((prev) => ({ ...prev, [activeSession.mode]: updated }));
    } catch (err) {
      if (mountedRef.current) {
        await handleApiMutationError(err, activeSession.session_id, activeSession.mode);
      }
    } finally {
      if (mountedRef.current) setIsSubmitting(false);
    }
  }, [activeSession, handleApiMutationError, isSubmitting, selectedHypothesis]);

  const handleAbstain = useCallback(async () => {
    if (!activeSession || isSubmitting) return;
    setErrorBanner(null);
    setNoticeBanner(null);
    setIsSubmitting(true);
    try {
      const updated = await client.submitDecision(activeSession.session_id, {
        action: 'abstain',
        hypothesis_id: null,
        expected_revision: activeSession.revision,
      });
      if (!mountedRef.current) return;
      setSessionsByMode((prev) => ({ ...prev, [activeSession.mode]: updated }));
    } catch (err) {
      if (mountedRef.current) {
        await handleApiMutationError(err, activeSession.session_id, activeSession.mode);
      }
    } finally {
      if (mountedRef.current) setIsSubmitting(false);
    }
  }, [activeSession, handleApiMutationError, isSubmitting]);

  const handleScenarioChange = (scenario: PracticeFixtureScenario) => {
    setPracticeScenario(scenario);
    if (isFixtureClient) {
      client.setPracticeScenario(scenario);
      void startSession('practice');
    }
  };

  const handleStartFromWelcome = (mode: SessionMode) => {
    setActiveTab(mode);
    setStage('active');
  };

  const handleSelectProbeNode = useCallback(
    (node: NodeId) => {
      setSelectedNode(node);
      if (catalog && activeSession) {
        const rec = activeSession.recommendation
          ? catalog.measurements.find((m) => m.id === activeSession.recommendation!.measurement_id)
          : undefined;
        if (rec && rec.node === node) {
          setSelectedFrequencyHz(rec.frequency_hz);
        }
      }
    },
    [activeSession, catalog],
  );

  const latestNodeReading = activeSession
    ? [...activeSession.history].reverse().find((h) => h.node === selectedNode) ??
      activeSession.history[activeSession.history.length - 1] ??
      null
    : null;
  const hasNegativeReading = Boolean(activeSession?.history.some((h) => h.value_v < 0));
  const recommended = activeSession?.recommendation ?? null;
  const recommendedDef =
    recommended && catalog
      ? catalog.measurements.find((m) => m.id === recommended.measurement_id)
      : undefined;
  const isFinished =
    activeSession?.status === 'diagnosed' || activeSession?.status === 'abstained';

  return (
    <div className={`workbench-app ${stage === 'welcome' ? 'is-welcome' : 'is-active'}`}>
      <header className="wb-topbar">
        <div className="wb-brand">
          <span className="wb-brand-mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path
                d="M2 12h4l2.5-6 4 12 2.5-6h7"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="wb-brand-name">CircuitMedic</span>
          <span className="wb-brand-sub">Sallen-Key 3D Bench</span>
        </div>

        <nav className="wb-nav" aria-label="Lab mode navigation">
          <button
            type="button"
            className={`wb-nav-btn ${activeTab === 'guided' ? 'is-active' : ''}`}
            aria-current={activeTab === 'guided' ? 'page' : undefined}
            onClick={() => setActiveTab('guided')}
          >
            Guided Challenge
          </button>
          <button
            type="button"
            className={`wb-nav-btn ${activeTab === 'practice' ? 'is-active' : ''}`}
            aria-current={activeTab === 'practice' ? 'page' : undefined}
            onClick={() => setActiveTab('practice')}
          >
            Free Practice
          </button>
          <button
            type="button"
            className={`wb-nav-btn ${activeTab === 'benchmark' ? 'is-active' : ''}`}
            aria-current={activeTab === 'benchmark' ? 'page' : undefined}
            onClick={() => setActiveTab('benchmark')}
          >
            Benchmark
          </button>
        </nav>

        <div className="wb-top-actions">
          {activeSession && activeTab !== 'benchmark' && (
            <div className="token-strip" data-testid="budget-display" aria-label="Measurement credit budget">
              <span className="token-coins" aria-hidden="true">
                {Array.from({ length: activeSession.budget_initial }, (_, idx) => (
                  <span
                    key={idx}
                    className={`coin ${idx < activeSession.budget_remaining ? 'is-filled' : 'is-spent'}`}
                  />
                ))}
              </span>
              <span className="mono token-text">
                {activeSession.budget_remaining} / {activeSession.budget_initial} credits
              </span>
            </div>
          )}

          {activeTab !== 'benchmark' && stage === 'active' && (
            <>
              <div className="view-toggle" role="group" aria-label="Circuit view mode">
                <button
                  type="button"
                  className={`vt-btn ${renderView === '3d' ? 'is-active' : ''}`}
                  aria-pressed={renderView === '3d'}
                  onClick={() => setRenderView('3d')}
                  data-testid="view-3d-btn"
                >
                  3D Bench
                </button>
                <button
                  type="button"
                  className={`vt-btn ${renderView === 'schematic' ? 'is-active' : ''}`}
                  aria-pressed={renderView === 'schematic'}
                  onClick={() => setRenderView('schematic')}
                  data-testid="view-schematic-btn"
                >
                  Schematic View
                </button>
              </div>

              {renderView === '3d' && (
                <button
                  type="button"
                  className="wb-ctrl-btn"
                  onClick={() => setResetSignal((n) => n + 1)}
                  data-testid="reset-view-btn"
                >
                  Reset View
                </button>
              )}

              <button
                type="button"
                className="wb-ctrl-btn"
                onClick={() => void startSession(currentMode)}
                disabled={isSubmitting || loading}
                data-testid="new-session-btn"
              >
                New Session
              </button>
            </>
          )}

          {client.mode === 'fixture' ? (
            <span className="wb-mode-pill is-fixture" title="Pre-scripted OpenAPI v1.0 dev fixtures">
              Dev Fixtures
            </span>
          ) : (
            <span className="wb-mode-pill is-live">Live API</span>
          )}
        </div>
      </header>

      {activeTab === 'benchmark' && (
        <main className="wb-benchmark-shell">
          <BenchmarkPanel client={client} />
        </main>
      )}

      {activeTab !== 'benchmark' && (
        <main className="wb-stage-layout">
          <section className="wb-scene-column" aria-label="Interactive Electronics Workbench">
            {loading && (
              <div className="wb-loading">
                <p>Preparing Sallen-Key 3D workbench…</p>
              </div>
            )}

            {!loading && catalog && activeSession && (
              <>
                <div className="wb-viewport-box">
                  {renderView === '3d' ? (
                    <Workbench3D
                      catalog={catalog}
                      session={activeSession}
                      stage={stage}
                      selectedNode={selectedNode}
                      selectedFrequencyHz={selectedFrequencyHz}
                      isSubmitting={isSubmitting}
                      resetSignal={resetSignal}
                      onSelectNode={handleSelectProbeNode}
                      onSelectFrequency={setSelectedFrequencyHz}
                      onQuickMeasure={handleQuickMeasure}
                    />
                  ) : (
                    <div className="wb-schematic-wrap">
                      <SchematicSvg
                        catalog={catalog}
                        selectedNode={selectedNode}
                        onSelectNode={handleSelectProbeNode}
                        history={activeSession.history}
                        recommendation={activeSession.recommendation}
                        disabled={isSubmitting || Boolean(isFinished)}
                      />
                    </div>
                  )}

                  {stage === 'welcome' && (
                    <div className="welcome-overlay" data-testid="welcome-overlay">
                      <div className="welcome-eyebrow">Hands-On Electronics Lab</div>
                      <h1 className="welcome-headline">
                        Touch the probe to the board. Find the faulty part.
                      </h1>
                      <p className="welcome-desc">
                        One resistor or capacitor on this Sallen-Key filter has drifted to double
                        its normal value. Use your limited measurement budget and the Bayesian
                        assistant to isolate the fault.
                      </p>
                      <div className="welcome-ctas">
                        <button
                          type="button"
                          className="hw-btn hw-btn-accent"
                          onClick={() => handleStartFromWelcome('guided')}
                          data-testid="start-guided-btn"
                        >
                          Start Guided Mission
                        </button>
                        <button
                          type="button"
                          className="hw-btn hw-btn-light"
                          onClick={() => handleStartFromWelcome('practice')}
                          data-testid="start-practice-btn"
                        >
                          Open Free Practice
                        </button>
                      </div>
                      <p className="welcome-foot">
                        1.0 V RMS · Exact AC model · Local CPU · No login required
                      </p>
                    </div>
                  )}

                  {stage === 'active' && (
                    <div className="wb-floating-note-row">
                      <div
                        className={`lab-note ${activeSession.ambiguity_groups.length > 0 ? 'is-ambiguous' : ''}`}
                        role="status"
                        aria-live="polite"
                      >
                        <span className="note-tape" aria-hidden="true" />
                        <div className="note-kicker">
                          {activeSession.ambiguity_groups.length > 0
                            ? 'Assistant Note · Nominal Equivalence'
                            : 'Lab Note'}
                        </div>
                        <h2 className="note-title">{activeSession.tutor.title}</h2>
                        <p className="note-body">{activeSession.tutor.message}</p>

                        {activeSession.ambiguity_groups.length > 0 && (
                          <div className="note-ambiguity" data-testid="ambiguity-callout">
                            <strong>⇄ Tied under nominal model:</strong>{' '}
                            {activeSession.ambiguity_groups.map((g) => g.join(' / ')).join('; ')}.{' '}
                            {activeSession.status === 'insufficient_evidence'
                              ? 'Unresolved despite insufficient evidence.'
                              : 'Distinct from statistical insufficiency under noise.'}
                          </div>
                        )}

                        {recommended && recommendedDef && (
                          <div className="note-rec">
                            <span>
                              <strong>★ Recommended:</strong> {recommended.measurement_id} ·{' '}
                              {displayNodeLabel(recommendedDef.node)} @{' '}
                              {formatFrequencyHz(recommendedDef.frequency_hz)} (
                              {formatReasonCodeLabel(recommended.reason_code)} ·{' '}
                              {formatBits(recommended.expected_information_bits)} EIG)
                            </span>
                            <button
                              type="button"
                              className="hw-btn hw-btn-teal hw-btn-xs"
                              disabled={isSubmitting || Boolean(isFinished)}
                              onClick={() => void handleMeasure(recommended.measurement_id)}
                            >
                              Measure {recommended.measurement_id}
                            </button>
                          </div>
                        )}

                        {hasNegativeReading && (
                          <div
                            className="note-negative"
                            role="alert"
                            data-testid="note-negative-warning"
                          >
                            <strong>⚠ Negative estimate:</strong> {NEGATIVE_ESTIMATE_WARNING}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {noticeBanner && (
                  <div className="wb-banner is-notice" role="status" data-testid="notice-banner">
                    {noticeBanner}
                  </div>
                )}
                {errorBanner && (
                  <div className="wb-banner is-error" role="alert" data-testid="error-banner">
                    <strong>Request error:</strong> {errorBanner}
                  </div>
                )}
              </>
            )}
          </section>

          {stage === 'active' && !loading && catalog && activeSession && (
            <aside className="wb-instrument-dock" aria-label="Benchtop Instrument and Diagnosis Panel">
              {isFixtureClient && activeTab === 'practice' && (
                <div className="dev-scenario-mini">
                  <label htmlFor="fixture-scenario-select">Fixture Scenario (dev):</label>
                  <select
                    id="fixture-scenario-select"
                    className="select-input select-sm"
                    value={practiceScenario}
                    onChange={(e) =>
                      handleScenarioChange(e.target.value as PracticeFixtureScenario)
                    }
                    disabled={isSubmitting}
                  >
                    <option value="standard">Standard (H0–H4)</option>
                    <option value="stress_negative_and_abstain">
                      Stress: CM-03 negative &amp; abstain
                    </option>
                  </select>
                </div>
              )}

              <div className="dmm-shell">
                <div className="dmm-head">
                  <span className="dmm-led-label">
                    <span className="dmm-led" aria-hidden="true" />
                    CM-DMM 2026
                  </span>
                  <span className="mono dmm-status-pill" data-testid="session-status">
                    {formatStatusIcon(activeSession.status)}{' '}
                    {formatStatusLabel(activeSession.status)}
                  </span>
                </div>

                <div
                  className={`dmm-lcd ${latestNodeReading && latestNodeReading.value_v < 0 ? 'is-negative' : ''}`}
                >
                  <div className="dmm-lcd-row mono">
                    <span>{selectedNode === 'A' ? 'TP-A · NODE A' : 'TP-OUT · VOUT'}</span>
                    <span>{formatFrequencyHz(selectedFrequencyHz)}</span>
                  </div>
                  <div
                    className="dmm-lcd-val mono"
                    title={
                      latestNodeReading
                        ? `Raw signed reading: ${latestNodeReading.value_v} V`
                        : undefined
                    }
                  >
                    {isSubmitting
                      ? 'MEAS…'
                      : latestNodeReading
                        ? formatVoltageV(latestNodeReading.value_v)
                        : '--- V'}
                  </div>
                  <div className="dmm-lcd-row mono">
                    <span>{activeSession.history.length} meas.</span>
                    <span data-testid="entropy-display">
                      {formatBits(activeSession.entropy_bits)}
                    </span>
                  </div>
                </div>

                {!recommended &&
                  activeSession.mode === 'guided' &&
                  activeSession.revision === 0 && (
                    <div className="dmm-prompt-note" role="note">
                      <span className="badge badge-prompt">Teaching Prompt</span> M02 starts the
                      lesson (not an optimal policy pick).
                    </div>
                  )}

                <div className="dmm-label">1. Test Point</div>
                <div className="dmm-key-row two">
                  <button
                    type="button"
                    className={`dmm-key ${selectedNode === 'VOUT' ? 'is-selected' : ''}`}
                    onClick={() => handleSelectProbeNode('VOUT')}
                    disabled={isSubmitting}
                  >
                    TP-OUT (1 cr)
                  </button>
                  <button
                    type="button"
                    className={`dmm-key ${selectedNode === 'A' ? 'is-selected' : ''} ${recommendedDef?.node === 'A' ? 'is-rec' : ''}`}
                    onClick={() => handleSelectProbeNode('A')}
                    disabled={isSubmitting}
                  >
                    {recommendedDef?.node === 'A' ? '★ TP-A (2 cr)' : 'TP-A (2 cr)'}
                  </button>
                </div>

                <div className="dmm-label">2. Measure Frequency</div>
                <div className="dmm-meas-grid">
                  {catalog.measurements.map((def) => {
                    const isUsed = activeSession.history.some((h) => h.measurement_id === def.id);
                    const isAffordable = def.cost <= activeSession.budget_remaining;
                    const isAvailable = activeSession.available_measurements.includes(def.id);
                    const isRec = recommended?.measurement_id === def.id;
                    const canClick =
                      !isFinished && !isSubmitting && isAvailable && !isUsed && isAffordable;

                    return (
                      <button
                        key={def.id}
                        type="button"
                        className={`dmm-key meas-key ${isRec && canClick ? 'is-rec' : ''} ${isUsed ? 'is-used' : ''}`}
                        disabled={!canClick}
                        onClick={() => void handleMeasure(def.id)}
                        data-measurement-id={def.id}
                      >
                        <span className="mono meas-key-top">
                          <strong>{def.id}</strong>
                          <span>{isUsed ? 'Used' : isRec ? '★' : `${def.cost} cr`}</span>
                        </span>
                        <span className="meas-key-sub">
                          {displayNodeLabel(def.node)} · {formatFrequencyHz(def.frequency_hz)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <PosteriorPanel catalog={catalog} session={activeSession} />

              <DecisionPanel
                catalog={catalog}
                session={activeSession}
                selectedHypothesis={selectedHypothesis}
                onSelectHypothesis={setSelectedHypothesis}
                onDiagnose={() => void handleDiagnose()}
                onAbstain={() => void handleAbstain()}
                onNewSession={() => void startSession(activeSession.mode)}
                isSubmitting={isSubmitting}
              />

              <HistoryTable history={activeSession.history} />
            </aside>
          )}
        </main>
      )}
    </div>
  );
}

export default App;
