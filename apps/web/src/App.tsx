import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type LabApiClient } from './api/client';
import { FixtureLabApiClient, type PracticeFixtureScenario } from './api/fixtureClient';
import { HttpLabApiClient } from './api/httpClient';
import { BenchmarkPanel } from './components/BenchmarkPanel';
import { DecisionPanel } from './components/DecisionPanel';
import { HistoryTable } from './components/HistoryTable';
import { MeasurementPanel } from './components/MeasurementPanel';
import { PosteriorPanel } from './components/PosteriorPanel';
import { SchematicSvg } from './components/SchematicSvg';
import { StatusHud } from './components/StatusHud';
import { TutorPanel } from './components/TutorPanel';
import type {
  CatalogResponse,
  HypothesisId,
  MeasurementId,
  NodeId,
  SessionMode,
  SessionState,
} from './types/api';

type ActiveTab = 'guided' | 'practice' | 'benchmark';

export interface AppProps {
  client?: LabApiClient;
  initialTab?: ActiveTab;
}

function createDefaultClient(): LabApiClient {
  if (import.meta.env.VITE_API_MODE === 'api') {
    return new HttpLabApiClient(import.meta.env.VITE_API_BASE_URL ?? '');
  }
  return new FixtureLabApiClient();
}

export function App({ client: injectedClient, initialTab = 'guided' }: AppProps) {
  const client = useMemo(() => injectedClient ?? createDefaultClient(), [injectedClient]);
  const isFixtureClient = client instanceof FixtureLabApiClient;

  const [activeTab, setActiveTab] = useState<ActiveTab>(initialTab);
  const [practiceScenario, setPracticeScenario] = useState<PracticeFixtureScenario>('standard');
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [sessionsByMode, setSessionsByMode] = useState<Partial<Record<SessionMode, SessionState>>>({});
  const [selectedNode, setSelectedNode] = useState<NodeId | 'ALL'>('ALL');
  const [selectedHypothesis, setSelectedHypothesis] = useState<HypothesisId>('H2');
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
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
        if (!mountedRef.current) {
          return;
        }
        setSessionsByMode((prev) => ({ ...prev, [mode]: created }));
        setSelectedNode('ALL');
        setSelectedHypothesis(mode === 'guided' ? 'H2' : 'H0');
      } catch (err) {
        if (!mountedRef.current) {
          return;
        }
        setErrorBanner(err instanceof Error ? err.message : 'Unable to start a new session.');
      } finally {
        if (mountedRef.current) {
          setIsSubmitting(false);
        }
      }
    },
    [client],
  );

  // Initial catalog + Guided Challenge session bootstrap
  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      setLoading(true);
      setErrorBanner(null);
      try {
        const loadedCatalog = await client.getCatalog();
        const initialMode: SessionMode = initialTab === 'practice' ? 'practice' : 'guided';
        const created = await client.createSession({ mode: initialMode });
        if (cancelled) {
          return;
        }
        setCatalog(loadedCatalog);
        setSessionsByMode({ [initialMode]: created });
        setSelectedHypothesis(initialMode === 'guided' ? 'H2' : 'H0');
      } catch (err) {
        if (!cancelled) {
          setErrorBanner(err instanceof Error ? err.message : 'Failed to initialize lab.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [client, initialTab]);

  // Lazily create session when switching between Guided and Practice tabs
  useEffect(() => {
    if (loading || activeTab === 'benchmark' || !catalog) {
      return;
    }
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
      if (!activeSession || isSubmitting) {
        return;
      }
      setErrorBanner(null);
      setNoticeBanner(null);
      setIsSubmitting(true);
      try {
        const updated = await client.takeMeasurement(activeSession.session_id, {
          measurement_id: measurementId,
          expected_revision: activeSession.revision,
        });
        if (!mountedRef.current) {
          return;
        }
        setSessionsByMode((prev) => ({ ...prev, [activeSession.mode]: updated }));
      } catch (err) {
        if (mountedRef.current) {
          await handleApiMutationError(err, activeSession.session_id, activeSession.mode);
        }
      } finally {
        if (mountedRef.current) {
          setIsSubmitting(false);
        }
      }
    },
    [activeSession, handleApiMutationError, isSubmitting],
  );

  const handleDiagnose = useCallback(async () => {
    if (!activeSession || isSubmitting) {
      return;
    }
    setErrorBanner(null);
    setNoticeBanner(null);
    setIsSubmitting(true);
    try {
      const updated = await client.submitDecision(activeSession.session_id, {
        action: 'diagnose',
        hypothesis_id: selectedHypothesis,
        expected_revision: activeSession.revision,
      });
      if (!mountedRef.current) {
        return;
      }
      setSessionsByMode((prev) => ({ ...prev, [activeSession.mode]: updated }));
    } catch (err) {
      if (mountedRef.current) {
        await handleApiMutationError(err, activeSession.session_id, activeSession.mode);
      }
    } finally {
      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }, [activeSession, handleApiMutationError, isSubmitting, selectedHypothesis]);

  const handleAbstain = useCallback(async () => {
    if (!activeSession || isSubmitting) {
      return;
    }
    setErrorBanner(null);
    setNoticeBanner(null);
    setIsSubmitting(true);
    try {
      const updated = await client.submitDecision(activeSession.session_id, {
        action: 'abstain',
        hypothesis_id: null,
        expected_revision: activeSession.revision,
      });
      if (!mountedRef.current) {
        return;
      }
      setSessionsByMode((prev) => ({ ...prev, [activeSession.mode]: updated }));
    } catch (err) {
      if (mountedRef.current) {
        await handleApiMutationError(err, activeSession.session_id, activeSession.mode);
      }
    } finally {
      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }, [activeSession, handleApiMutationError, isSubmitting]);

  const handleScenarioChange = (scenario: PracticeFixtureScenario) => {
    setPracticeScenario(scenario);
    if (isFixtureClient) {
      client.setPracticeScenario(scenario);
      void startSession('practice');
    }
  };

  const handleSelectProbeNode = (node: NodeId) => {
    setSelectedNode((prev) => (prev === node ? 'ALL' : node));
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            CM
          </div>
          <div>
            <h1 className="brand-title">CircuitMedic</h1>
            <p className="brand-subtitle">Interactive Active Diagnosis Lab · Sallen-Key P0</p>
          </div>
        </div>

        <nav className="primary-nav" aria-label="Lab mode navigation">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'guided' ? 'is-active' : ''}`}
            aria-current={activeTab === 'guided' ? 'page' : undefined}
            onClick={() => setActiveTab('guided')}
          >
            Guided Challenge
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'practice' ? 'is-active' : ''}`}
            aria-current={activeTab === 'practice' ? 'page' : undefined}
            onClick={() => setActiveTab('practice')}
          >
            Free Practice
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'benchmark' ? 'is-active' : ''}`}
            aria-current={activeTab === 'benchmark' ? 'page' : undefined}
            onClick={() => setActiveTab('benchmark')}
          >
            Benchmark
          </button>
        </nav>

        <div className="topbar-actions">
          {client.mode === 'fixture' ? (
            <span className="badge badge-fixture" title="Pre-scripted OpenAPI v1.0 contract fixtures for frontend development">
              Development Fixtures
            </span>
          ) : (
            <span className="badge badge-ready">Live API</span>
          )}

          {activeTab !== 'benchmark' && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => void startSession(currentMode)}
              disabled={isSubmitting || loading}
              data-testid="new-session-btn"
            >
              New Session
            </button>
          )}
        </div>
      </header>

      <main className="main-content">
        {isFixtureClient && activeTab === 'practice' && (
          <div className="dev-scenario-bar" role="region" aria-label="Development fixture scenario selector">
            <label htmlFor="fixture-scenario-select" className="dev-scenario-label">
              Fixture Scenario (dev only):
            </label>
            <select
              id="fixture-scenario-select"
              className="select-input select-sm"
              value={practiceScenario}
              onChange={(e) => handleScenarioChange(e.target.value as PracticeFixtureScenario)}
              disabled={isSubmitting}
            >
              <option value="standard">Standard (H0–H4 + nominal equivalences)</option>
              <option value="stress_negative_and_abstain">
                Stress: Negative estimate (CM-03) &amp; insufficient evidence
              </option>
            </select>
            <span className="dev-scenario-note">
              Static pre-scripted responses only; no client-side physics or Bayes math.
            </span>
          </div>
        )}

        {noticeBanner && (
          <div className="warning-banner warning-premature" role="status" data-testid="notice-banner">
            {noticeBanner}
          </div>
        )}

        {errorBanner && (
          <div className="warning-banner warning-negative" role="alert" data-testid="error-banner">
            <strong>Request error:</strong> {errorBanner}
          </div>
        )}

        {loading && (
          <section className="card">
            <p className="empty-state">Initializing CircuitMedic Interactive Lab…</p>
          </section>
        )}

        {!loading && activeTab === 'benchmark' && <BenchmarkPanel client={client} />}

        {!loading && activeTab !== 'benchmark' && catalog && activeSession && (
          <>
            <StatusHud session={activeSession} />

            <div className="workspace-grid">
              <div className="workspace-col-main">
                <SchematicSvg
                  catalog={catalog}
                  selectedNode={selectedNode}
                  onSelectNode={handleSelectProbeNode}
                  history={activeSession.history}
                  recommendation={activeSession.recommendation}
                  disabled={
                    isSubmitting ||
                    activeSession.status === 'diagnosed' ||
                    activeSession.status === 'abstained'
                  }
                />

                <MeasurementPanel
                  catalog={catalog}
                  session={activeSession}
                  selectedNode={selectedNode}
                  onFilterNode={setSelectedNode}
                  onMeasure={(id) => void handleMeasure(id)}
                  isSubmitting={isSubmitting}
                />

                <HistoryTable history={activeSession.history} />
              </div>

              <div className="workspace-col-side">
                <TutorPanel session={activeSession} />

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
              </div>
            </div>
          </>
        )}
      </main>

      <footer className="footer">
        <span>CircuitMedic · ForgeHacks Winter 2026 (AI + Education) · Ideal Sallen-Key P0</span>
        <span>All probabilities, statuses, and tutor explanations come from the session contract.</span>
      </footer>
    </div>
  );
}

export default App;
