import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HttpBenchmarkApiClient,
  UnavailableFixtureBenchmarkApiClient,
  type BenchmarkApiClient,
} from './api/benchmarkClient';
import { ApiError, type LabApiClient } from './api/client';
import {
  FixtureEducationApiClient,
  HttpEducationApiClient,
  type EducationApiClient,
} from './api/educationClient';
import { FixtureLabApiClient, type PracticeFixtureScenario } from './api/fixtureClient';
import { HttpLabApiClient } from './api/httpClient';
import { BenchmarkPanel } from './components/BenchmarkPanel';
import { BrandMark } from './components/BrandMark';
import { GuidedPanel } from './components/GuidedPanel';
import { PracticePanel } from './components/PracticePanel';
import { SchematicSvg } from './components/SchematicSvg';
import { SettingsPanel } from './components/SettingsPanel';
import { ThemeSegmentedControl } from './components/ThemeSegmentedControl';
import { Workbench3D } from './components/Workbench3D';
import {
  createInitialGuidedPresentationState,
  GUIDED_STAGES,
  projectSessionPresentation,
  type CompareAnswerChoice,
  type GuidedPresentationState,
  type GuidedStage,
  type PredictionChoice,
  type Stage1StepId,
} from './guided/presentation';
import {
  usePreferences,
  type ResolvedGraphicsQuality,
} from './preferences/preferences';
import type {
  CatalogResponse,
  HypothesisId,
  MeasurementId,
  NodeId,
  SessionMode,
  SessionState,
} from './types/api';
import type {
  MeasurementOption,
  MeasurementOptionsStatus,
  NominalSignaturesResponse,
  NominalSignaturesStatus,
} from './types/education';
import { EducationApiError } from './types/education';
import { formatFrequencyHz, formatVoltageV } from './utils/format';
import type { WorkbenchStage } from './workbench3d/sceneTypes';

export type AppRoute = 'welcome' | 'guided' | 'practice' | 'benchmark';
type RenderView = '3d' | 'schematic';

export interface AppProps {
  client?: LabApiClient;
  educationClient?: EducationApiClient;
  benchmarkClient?: BenchmarkApiClient;
  initialTab?: 'guided' | 'practice' | 'benchmark';
  initialStage?: WorkbenchStage;
}

interface SessionOptionsEntry {
  status: MeasurementOptionsStatus;
  sessionId: string | null;
  revision: number | null;
  options: MeasurementOption[];
}

const EMPTY_OPTIONS_ENTRY: SessionOptionsEntry = {
  status: 'idle',
  sessionId: null,
  revision: null,
  options: [],
};

function createDefaultClient(): LabApiClient {
  if (import.meta.env.VITE_API_MODE === 'api') {
    return new HttpLabApiClient(import.meta.env.VITE_API_BASE_URL ?? '');
  }
  return new FixtureLabApiClient();
}

function createDefaultEducationClient(labClient: LabApiClient): EducationApiClient {
  if (labClient.mode === 'api') {
    return new HttpEducationApiClient(import.meta.env.VITE_API_BASE_URL ?? '');
  }
  return new FixtureEducationApiClient();
}

function markCompleted(list: GuidedStage[], stage: GuidedStage): GuidedStage[] {
  return list.includes(stage) ? list : [...list, stage];
}

export function App({
  client: injectedClient,
  educationClient: injectedEducationClient,
  benchmarkClient: injectedBenchmarkClient,
  initialTab = 'guided',
  initialStage = 'welcome',
}: AppProps) {
  const client = useMemo(() => injectedClient ?? createDefaultClient(), [injectedClient]);
  const educationClient = useMemo(
    () => injectedEducationClient ?? createDefaultEducationClient(client),
    [client, injectedEducationClient],
  );
  const benchmarkClient = useMemo<BenchmarkApiClient>(() => {
    if (injectedBenchmarkClient) return injectedBenchmarkClient;
    if (client.mode === 'api') {
      return new HttpBenchmarkApiClient(import.meta.env.VITE_API_BASE_URL ?? '');
    }
    return new UnavailableFixtureBenchmarkApiClient();
  }, [client.mode, injectedBenchmarkClient]);
  const isFixtureClient = client instanceof FixtureLabApiClient;

  const {
    themePref,
    theme,
    graphicsQuality,
    reduceMotion,
    disableVisualEffects,
    setThemePref,
    setGraphicsQuality,
    setReduceMotion,
    setDisableVisualEffects,
    resetPreferences,
  } = usePreferences();

  const [resolvedQuality, setResolvedQuality] = useState<ResolvedGraphicsQuality | null>(null);

  const [route, setRoute] = useState<AppRoute>(() => {
    if (initialTab === 'benchmark') return 'benchmark';
    if (initialStage === 'welcome') return 'welcome';
    return initialTab;
  });
  const [lastLabRoute, setLastLabRoute] = useState<Exclude<AppRoute, 'benchmark'>>(() => {
    if (initialTab === 'practice' && initialStage !== 'welcome') return 'practice';
    if (initialStage === 'welcome') return 'welcome';
    return initialTab === 'practice' ? 'practice' : 'guided';
  });
  const [workbenchResumeHold, setWorkbenchResumeHold] = useState(false);
  const prevRouteRef = useRef<AppRoute>(
    initialTab === 'benchmark' ? 'benchmark' : initialStage === 'welcome' ? 'welcome' : initialTab,
  );
  const [showExitingWelcome, setShowExitingWelcome] = useState(false);
  const [labEntering, setLabEntering] = useState(false);
  const [stageDirection, setStageDirection] = useState<'forward' | 'backward'>('forward');
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1366,
  );
  const [transitionDurationMs, setTransitionDurationMs] = useState<number>(550);
  const isDesktopViewport = viewportWidth > 1040;
  const [renderView, setRenderView] = useState<RenderView>('3d');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [practiceScenario, setPracticeScenario] = useState<PracticeFixtureScenario>('standard');
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [nominalSignatures, setNominalSignatures] = useState<NominalSignaturesResponse | null>(
    null,
  );
  const [nominalStatus, setNominalStatus] = useState<NominalSignaturesStatus>('idle');

  const [sessionsByMode, setSessionsByMode] = useState<Partial<Record<SessionMode, SessionState>>>(
    {},
  );
  const [optionsByMode, setOptionsByMode] = useState<Record<SessionMode, SessionOptionsEntry>>({
    guided: EMPTY_OPTIONS_ENTRY,
    practice: EMPTY_OPTIONS_ENTRY,
  });
  const [guidedState, setGuidedState] = useState<GuidedPresentationState>(() =>
    createInitialGuidedPresentationState(),
  );

  const [selectedNode, setSelectedNode] = useState<NodeId>('VOUT');
  const [selectedFrequencyHz, setSelectedFrequencyHz] = useState<number>(1591.549431);
  const [selectedHypothesis, setSelectedHypothesis] = useState<HypothesisId | null>(null);
  const [stagedBoardHypothesis, setStagedBoardHypothesis] = useState<HypothesisId | null>(null);

  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [sessionExpiredMode, setSessionExpiredMode] = useState<SessionMode | null>(null);

  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const requestSeqRef = useRef<Record<SessionMode, number>>({ guided: 0, practice: 0 });
  const optionsSeqRef = useRef<Record<SessionMode, number>>({ guided: 0, practice: 0 });
  const sessionsRef = useRef<Partial<Record<SessionMode, SessionState>>>({});
  sessionsRef.current = sessionsByMode;
  const mobileMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const panelHostRef = useRef<HTMLElement | null>(null);
  const welcomeTimerRef = useRef<number | null>(null);
  const labEnterTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (welcomeTimerRef.current !== null) {
        window.clearTimeout(welcomeTimerRef.current);
      }
      if (labEnterTimerRef.current !== null) {
        window.clearTimeout(labEnterTimerRef.current);
      }
    };
  }, []);

  // Track viewport width deterministically so panel width and 3D rightInsetPx always agree on t=0.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleWinResize = () => {
      setViewportWidth(window.innerWidth);
    };
    window.addEventListener('resize', handleWinResize);
    return () => window.removeEventListener('resize', handleWinResize);
  }, []);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        mobileMenuBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  const currentMode: SessionMode = route === 'practice' ? 'practice' : 'guided';
  const labSurface: Exclude<AppRoute, 'benchmark'> = route === 'benchmark' ? lastLabRoute : route;
  const connectionModeLabel =
    client.mode === 'api'
      ? 'Server API connected'
      : 'Development fixtures (local offline simulation)';

  const comparePanelWidth = Math.round(Math.min(580, Math.max(470, viewportWidth * 0.44)));
  const targetPanelWidthPx = !isDesktopViewport
    ? 0
    : labSurface === 'practice'
      ? 440
      : labSurface === 'guided'
        ? guidedState.stage === 6
          ? comparePanelWidth
          : 430
        : 0;
  const rightInsetPx = targetPanelWidthPx;
  const activeSession = route === 'benchmark' ? null : (sessionsByMode[currentMode] ?? null);
  const workbenchMode: SessionMode = labSurface === 'practice' ? 'practice' : 'guided';
  const workbenchSession =
    sessionsByMode[workbenchMode] ?? sessionsByMode.guided ?? sessionsByMode.practice ?? null;
  const workbenchStage: WorkbenchStage = labSurface === 'welcome' ? 'welcome' : 'active';

  // Fetch Education API nominal signatures independently (never blocks main lab, never falls back).
  useEffect(() => {
    let cancelled = false;
    setNominalStatus('loading');
    educationClient
      .getNominalSignatures()
      .then((data) => {
        if (cancelled) return;
        setNominalSignatures(data);
        setNominalStatus('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setNominalSignatures(null);
        setNominalStatus('unavailable');
      });
    return () => {
      cancelled = true;
    };
  }, [educationClient]);

  const clearMeasurementOptions = useCallback((mode: SessionMode, status: MeasurementOptionsStatus = 'idle') => {
    optionsSeqRef.current[mode] += 1;
    setOptionsByMode((prev) => ({
      ...prev,
      [mode]: { status, sessionId: null, revision: null, options: [] },
    }));
  }, []);

  const fetchMeasurementOptions = useCallback(
    async (session: SessionState, allowConflictRetry = true) => {
      const mode = session.mode;
      const isTerminal =
        session.outcome !== null ||
        session.status === 'diagnosed' ||
        session.status === 'abstained';

      if (isTerminal) {
        clearMeasurementOptions(mode, 'ready');
        return;
      }

      const seq = ++optionsSeqRef.current[mode];
      const requestedSessionId = session.session_id;
      const requestedRevision = session.revision;

      setOptionsByMode((prev) => ({
        ...prev,
        [mode]: {
          status: 'loading',
          sessionId: requestedSessionId,
          revision: requestedRevision,
          options: [],
        },
      }));

      try {
        const resp = await educationClient.getMeasurementOptions(
          requestedSessionId,
          requestedRevision,
        );
        if (!mountedRef.current || optionsSeqRef.current[mode] !== seq) return;

        // Verify exact session_id and revision match against both request and live session.
        const live = sessionsRef.current[mode];
        if (
          resp.session_id !== requestedSessionId ||
          resp.revision !== requestedRevision ||
          !live ||
          live.session_id !== resp.session_id ||
          live.revision !== resp.revision ||
          live.outcome !== null
        ) {
          return;
        }

        setOptionsByMode((prev) => ({
          ...prev,
          [mode]: {
            status: 'ready',
            sessionId: resp.session_id,
            revision: resp.revision,
            options: resp.measurement_options,
          },
        }));
      } catch (err) {
        if (!mountedRef.current || optionsSeqRef.current[mode] !== seq) return;

        if (err instanceof EducationApiError && err.status === 409) {
          setNoticeBanner(
            'Session state changed while loading measurement utilities (409). Refetched the latest revision from the server.',
          );
          try {
            const refreshed = await client.getSession(requestedSessionId);
            if (!mountedRef.current) return;
            setSessionsByMode((prev) => ({ ...prev, [mode]: refreshed }));
            if (
              allowConflictRetry &&
              refreshed.outcome === null &&
              refreshed.status !== 'diagnosed' &&
              refreshed.status !== 'abstained'
            ) {
              await fetchMeasurementOptions(refreshed, false);
            } else {
              clearMeasurementOptions(mode, 'ready');
            }
          } catch (refreshErr) {
            if (!mountedRef.current) return;
            if (
              refreshErr instanceof ApiError &&
              refreshErr.status === 404 &&
              refreshErr.code === 'SESSION_NOT_FOUND'
            ) {
              setSessionExpiredMode(mode);
              setNoticeBanner(
                'This lab session is no longer available on the server. Start a new session to continue.',
              );
            }
            clearMeasurementOptions(mode, 'unavailable');
          }
          return;
        }

        if (err instanceof EducationApiError && err.status === 404) {
          clearMeasurementOptions(mode, 'unavailable');
          setSessionExpiredMode(mode);
          setNoticeBanner(
            'This lab session is no longer available on the server (404). Start a new session to continue.',
          );
          return;
        }

        // Network error / 5xx / invalid schema: keep lab usable, show honest unavailability.
        clearMeasurementOptions(mode, 'unavailable');
      }
    },
    [clearMeasurementOptions, client, educationClient],
  );

  const startSession = useCallback(
    async (mode: SessionMode, options?: { resetGuided?: boolean }) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      const seq = ++requestSeqRef.current[mode];

      setErrorBanner(null);
      setNoticeBanner(null);
      setSessionExpiredMode(null);
      setStagedBoardHypothesis(null);
      clearMeasurementOptions(mode, 'idle');
      setIsSubmitting(true);
      try {
        const created = await client.createSession({ mode });
        if (!mountedRef.current || requestSeqRef.current[mode] !== seq) return;
        setSessionsByMode((prev) => ({ ...prev, [mode]: created }));
        setSelectedNode('VOUT');
        setSelectedFrequencyHz(catalog?.natural_frequency_hz ?? 1591.549431);
        setSelectedHypothesis(null);
        if (mode === 'guided' && options?.resetGuided !== false) {
          setGuidedState(createInitialGuidedPresentationState());
        }
      } catch (err) {
        if (!mountedRef.current || requestSeqRef.current[mode] !== seq) return;
        setErrorBanner(err instanceof Error ? err.message : 'Unable to start a new session.');
      } finally {
        inFlightRef.current = false;
        if (mountedRef.current) setIsSubmitting(false);
      }
    },
    [catalog?.natural_frequency_hz, clearMeasurementOptions, client],
  );

  // Initial bootstrap: load catalog + initial session for active mode.
  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      setLoading(true);
      setErrorBanner(null);
      try {
        const loadedCatalog = await client.getCatalog();
        const initialMode: SessionMode = initialTab === 'practice' ? 'practice' : 'guided';
        const seq = ++requestSeqRef.current[initialMode];
        const created = await client.createSession({ mode: initialMode });
        if (cancelled || requestSeqRef.current[initialMode] !== seq) return;
        setCatalog(loadedCatalog);
        setSelectedFrequencyHz(loadedCatalog.natural_frequency_hz);
        setSessionsByMode({ [initialMode]: created });
        setSelectedHypothesis(null);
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

  // Lazily create session when switching to a mode without one yet.
  useEffect(() => {
    if (loading || route === 'benchmark' || route === 'welcome' || !catalog) return;
    if (!sessionsByMode[currentMode] && !inFlightRef.current) {
      void startSession(currentMode, { resetGuided: currentMode === 'guided' });
    }
  }, [catalog, currentMode, loading, route, sessionsByMode, startSession]);

  const handleApiMutationError = useCallback(
    async (err: unknown, sessionId: string, mode: SessionMode, seq: number) => {
      if (err instanceof ApiError && err.status === 404 && err.code === 'SESSION_NOT_FOUND') {
        setSessionExpiredMode(mode);
        setNoticeBanner(
          'This lab session is no longer available on the server (e.g., after a reload). Start a new session to continue.',
        );
        return;
      }

      if (err instanceof ApiError && err.status === 409 && err.code === 'REVISION_CONFLICT') {
        setNoticeBanner(
          'Session state was out of sync (409 REVISION_CONFLICT). Refetched the latest revision from the server.',
        );
        try {
          const refreshed = await client.getSession(sessionId);
          if (mountedRef.current && requestSeqRef.current[mode] === seq) {
            setSessionsByMode((prev) => ({ ...prev, [mode]: refreshed }));
          }
        } catch (refreshErr) {
          if (mountedRef.current && requestSeqRef.current[mode] === seq) {
            if (
              refreshErr instanceof ApiError &&
              refreshErr.status === 404 &&
              refreshErr.code === 'SESSION_NOT_FOUND'
            ) {
              setSessionExpiredMode(mode);
              setNoticeBanner(
                'This lab session expired on the server. Start a new session to continue.',
              );
            } else {
              setErrorBanner(
                refreshErr instanceof Error
                  ? `Conflict recovery failed: ${refreshErr.message}`
                  : 'Conflict recovery failed.',
              );
            }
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
      if (!activeSession || inFlightRef.current) return;
      inFlightRef.current = true;
      const mode = activeSession.mode;
      const sessionId = activeSession.session_id;
      const expectedRevision = activeSession.revision;
      const seq = ++requestSeqRef.current[mode];

      const def = catalog?.measurements.find((m) => m.id === measurementId);
      if (def) {
        setSelectedNode(def.node);
        setSelectedFrequencyHz(def.frequency_hz);
      }

      setErrorBanner(null);
      setNoticeBanner(null);
      setStagedBoardHypothesis(null);
      setIsSubmitting(true);
      try {
        const updated = await client.takeMeasurement(sessionId, {
          measurement_id: measurementId,
          expected_revision: expectedRevision,
        });
        if (!mountedRef.current || requestSeqRef.current[mode] !== seq) return;
        setSessionsByMode((prev) => ({ ...prev, [mode]: updated }));

        // Advance Guided flow cleanly when a measurement lands.
        if (mode === 'guided' && def) {
          if (guidedState.stage === 5 && def.node === 'A') {
            setStageDirection('forward');
          }
          setGuidedState((prev) => {
            if (prev.stage === 3 && def.node === 'VOUT') {
              return { ...prev, completedStages: markCompleted(prev.completedStages, 3) };
            }
            if (prev.stage === 5 && def.node === 'A') {
              return {
                ...prev,
                stage: 6,
                compareAnswer: null,
                visibleHintCount: 0,
                completedStages: markCompleted(prev.completedStages, 5),
              };
            }
            return prev;
          });
        }
      } catch (err) {
        if (mountedRef.current && requestSeqRef.current[mode] === seq) {
          await handleApiMutationError(err, sessionId, mode, seq);
        }
      } finally {
        inFlightRef.current = false;
        if (mountedRef.current) setIsSubmitting(false);
      }
    },
    [activeSession, catalog?.measurements, client, handleApiMutationError],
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

  const handleDiagnose = useCallback(
    async (overrideHypothesis?: HypothesisId) => {
      if (!activeSession || inFlightRef.current) return;
      const targetHypothesis = overrideHypothesis ?? selectedHypothesis;
      if (!targetHypothesis) return;
      inFlightRef.current = true;
      const mode = activeSession.mode;
      const sessionId = activeSession.session_id;
      const expectedRevision = activeSession.revision;
      const seq = ++requestSeqRef.current[mode];

      setErrorBanner(null);
      setNoticeBanner(null);
      setIsSubmitting(true);
      try {
        const updated = await client.submitDecision(sessionId, {
          action: 'diagnose',
          hypothesis_id: targetHypothesis,
          expected_revision: expectedRevision,
        });
        if (!mountedRef.current || requestSeqRef.current[mode] !== seq) return;
        setStagedBoardHypothesis(null);
        setSessionsByMode((prev) => ({ ...prev, [mode]: updated }));
        if (mode === 'guided') {
          setStageDirection('forward');
          setGuidedState((prev) => ({
            ...prev,
            stage: 8,
            confirmingEarly: false,
            confirmingSubmit: false,
            visibleHintCount: 0,
            completedStages: markCompleted(prev.completedStages, 7),
          }));
        }
      } catch (err) {
        if (mountedRef.current && requestSeqRef.current[mode] === seq) {
          await handleApiMutationError(err, sessionId, mode, seq);
        }
      } finally {
        inFlightRef.current = false;
        if (mountedRef.current) setIsSubmitting(false);
      }
    },
    [activeSession, client, handleApiMutationError, selectedHypothesis],
  );

  const handleAbstain = useCallback(async () => {
    if (!activeSession || inFlightRef.current) return;
    inFlightRef.current = true;
    const mode = activeSession.mode;
    const sessionId = activeSession.session_id;
    const expectedRevision = activeSession.revision;
    const seq = ++requestSeqRef.current[mode];

    setErrorBanner(null);
    setNoticeBanner(null);
    setIsSubmitting(true);
    try {
      const updated = await client.submitDecision(sessionId, {
        action: 'abstain',
        hypothesis_id: null,
        expected_revision: expectedRevision,
      });
      if (!mountedRef.current || requestSeqRef.current[mode] !== seq) return;
      setStagedBoardHypothesis(null);
      setSessionsByMode((prev) => ({ ...prev, [mode]: updated }));
      if (mode === 'guided') {
        setStageDirection('forward');
        setGuidedState((prev) => ({
          ...prev,
          stage: 8,
          confirmingEarly: false,
          confirmingSubmit: false,
          visibleHintCount: 0,
          completedStages: markCompleted(prev.completedStages, 7),
        }));
      }
    } catch (err) {
      if (mountedRef.current && requestSeqRef.current[mode] === seq) {
        await handleApiMutationError(err, sessionId, mode, seq);
      }
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) setIsSubmitting(false);
    }
  }, [activeSession, client, handleApiMutationError]);

  const projection = useMemo(() => {
    if (!activeSession || !catalog) return null;
    return projectSessionPresentation({
      session: activeSession,
      catalog,
      guided: guidedState,
    });
  }, [activeSession, catalog, guidedState]);

  const workbenchProjection = useMemo(() => {
    if (!workbenchSession || !catalog) return null;
    return projectSessionPresentation({
      session: workbenchSession,
      catalog,
      guided: guidedState,
    });
  }, [workbenchSession, catalog, guidedState]);

  useEffect(() => {
    if (route !== 'benchmark') {
      setLastLabRoute(route);
    }
  }, [route]);

  if (prevRouteRef.current !== route) {
    const prev = prevRouteRef.current;
    prevRouteRef.current = route;
    if (prev === 'benchmark' && route !== 'benchmark') {
      setWorkbenchResumeHold(true);
    } else if (route === 'benchmark' && workbenchResumeHold) {
      setWorkbenchResumeHold(false);
    }
  }

  const handleWorkbenchVisibleFrame = useCallback(() => {
    setWorkbenchResumeHold(false);
  }, []);

  useEffect(() => {
    if (!workbenchResumeHold) return;
    const timer = window.setTimeout(() => setWorkbenchResumeHold(false), 320);
    return () => window.clearTimeout(timer);
  }, [workbenchResumeHold]);

  // Fetch measurement-options on-demand for Free Practice, and ONLY after voluntary hint in Guided Stage 5.
  useEffect(() => {
    if (loading || !activeSession || !projection) return;
    const isTerminal =
      activeSession.outcome !== null ||
      activeSession.status === 'diagnosed' ||
      activeSession.status === 'abstained';

    if (route === 'practice') {
      if (isTerminal) {
        clearMeasurementOptions('practice', 'ready');
      } else {
        void fetchMeasurementOptions(activeSession);
      }
      return;
    }

    if (route === 'guided') {
      const shouldFetchGuided =
        guidedState.stage === 5 &&
        !projection.suppressDominantSignals &&
        guidedState.showAssistantSuggestion &&
        !isTerminal;
      if (shouldFetchGuided) {
        void fetchMeasurementOptions(activeSession);
      } else {
        clearMeasurementOptions('guided', 'idle');
      }
    }
  }, [
    activeSession?.session_id,
    activeSession?.revision,
    activeSession?.status,
    activeSession?.outcome,
    clearMeasurementOptions,
    fetchMeasurementOptions,
    guidedState.showAssistantSuggestion,
    guidedState.stage,
    loading,
    projection?.suppressDominantSignals,
    route,
  ]);

  const activeOptionsEntry = optionsByMode[currentMode];
  const activeMeasurementOptions =
    activeSession &&
    activeSession.outcome === null &&
    activeOptionsEntry.sessionId === activeSession.session_id &&
    activeOptionsEntry.revision === activeSession.revision
      ? activeOptionsEntry.options
      : [];
  const activeMeasurementOptionsStatus: MeasurementOptionsStatus =
    activeSession && activeSession.outcome === null
      ? activeOptionsEntry.sessionId === activeSession.session_id &&
        activeOptionsEntry.revision === activeSession.revision
        ? activeOptionsEntry.status
        : activeOptionsEntry.status === 'unavailable'
          ? 'unavailable'
          : 'idle'
      : 'idle';

  const handleStageComponentHypothesis = useCallback(
    (hypId: HypothesisId) => {
      if (!activeSession || activeSession.outcome || isSubmitting) return;
      if (projection && !projection.allowComponentStaging) return;
      setSelectedHypothesis(hypId);
      setStagedBoardHypothesis(hypId);
    },
    [activeSession, isSubmitting, projection],
  );

  const handleScenarioChange = (scenario: PracticeFixtureScenario) => {
    setPracticeScenario(scenario);
    if (isFixtureClient) {
      client.setPracticeScenario(scenario);
      void startSession('practice');
    }
  };

  const cancelWelcomeTimers = () => {
    if (welcomeTimerRef.current !== null) {
      window.clearTimeout(welcomeTimerRef.current);
      welcomeTimerRef.current = null;
    }
    if (labEnterTimerRef.current !== null) {
      window.clearTimeout(labEnterTimerRef.current);
      labEnterTimerRef.current = null;
    }
  };

  const triggerLabEntrance = () => {
    if (reduceMotion) {
      setLabEntering(false);
      setShowExitingWelcome(false);
      return;
    }
    setShowExitingWelcome(true);
    setLabEntering(true);
    welcomeTimerRef.current = window.setTimeout(() => {
      welcomeTimerRef.current = null;
      if (mountedRef.current) setShowExitingWelcome(false);
    }, 260);
    labEnterTimerRef.current = window.setTimeout(() => {
      labEnterTimerRef.current = null;
      if (mountedRef.current) setLabEntering(false);
    }, 620);
  };

  const transitionFromWelcome = (target: 'guided' | 'practice') => {
    cancelWelcomeTimers();
    setStagedBoardHypothesis(null);
    setSelectedHypothesis(null);
    setTransitionDurationMs(550);

    // Single t=0 trigger: camera, rightInsetPx, exiting welcome copy, rail, and panel share one timeline.
    setRoute(target);
    triggerLabEntrance();
    if (target === 'guided') {
      setStageDirection('forward');
      const existing = sessionsRef.current.guided;
      if (existing && existing.outcome) {
        void startSession('guided', { resetGuided: true });
      } else {
        setGuidedState(createInitialGuidedPresentationState());
      }
    }
  };

  const navigateTo = (target: AppRoute) => {
    cancelWelcomeTimers();
    setShowExitingWelcome(false);
    setLabEntering(false);
    setMobileMenuOpen(false);
    setStagedBoardHypothesis(null);

    if (route === 'welcome' && (target === 'guided' || target === 'practice')) {
      transitionFromWelcome(target);
      return;
    }

    setTransitionDurationMs(420);
    setRoute(target);
    if (target === 'guided') {
      setStageDirection('forward');
      const existing = sessionsByMode.guided;
      if (existing && existing.outcome) {
        void startSession('guided', { resetGuided: true });
      }
    }
  };

  const handleStartGuidedFromWelcome = () => {
    transitionFromWelcome('guided');
  };

  const handleSetGuidedStage = (nextStage: GuidedStage) => {
    setTransitionDurationMs(420);
    setStageDirection(nextStage < guidedState.stage ? 'backward' : 'forward');
    setGuidedState((prev) => {
      const nextCompleted =
        nextStage > prev.stage ? markCompleted(prev.completedStages, prev.stage) : prev.completedStages;
      return {
        ...prev,
        stage: nextStage,
        completedStages: nextCompleted,
        visibleHintCount: 0,
        confirmingEarly: false,
        confirmingSubmit: false,
      };
    });
    if (nextStage === 7 && !activeSession?.outcome) {
      // Never pre-select a diagnosis when entering Stage 7.
      setSelectedHypothesis(null);
      setStagedBoardHypothesis(null);
    }
  };

  const handleSelectProbeNode = useCallback(
    (node: NodeId) => {
      setSelectedNode(node);
      if (catalog && activeSession && !projection?.suppressDominantSignals) {
        const rec = activeSession.recommendation
          ? catalog.measurements.find((m) => m.id === activeSession.recommendation!.measurement_id)
          : undefined;
        if (rec && rec.node === node) {
          setSelectedFrequencyHz(rec.frequency_hz);
        }
      }
    },
    [activeSession, catalog, projection?.suppressDominantSignals],
  );

  const lastReadingForHud = activeSession
    ? [...activeSession.history].reverse().find((h) => h.node === selectedNode) ??
      activeSession.history[activeSession.history.length - 1] ??
      null
    : null;

  const isFinished =
    activeSession?.status === 'diagnosed' || activeSession?.status === 'abstained';
  const showHud = (route === 'guided' || route === 'practice') && Boolean(activeSession);
  const showViewToggle = route === 'guided' || route === 'practice';

  const ambiguousPartsForSchematic = useMemo(() => {
    if (!activeSession || activeSession.outcome || !projection?.ambiguousPartsVisible) return [];
    const set = new Set<'R1' | 'R2' | 'C1' | 'C2'>();
    for (const group of activeSession.ambiguity_groups) {
      for (const id of group) {
        if (id === 'H1') set.add('R1');
        if (id === 'H2') set.add('R2');
        if (id === 'H3') set.add('C1');
        if (id === 'H4') set.add('C2');
      }
    }
    return Array.from(set);
  }, [activeSession, projection?.ambiguousPartsVisible]);

  const stageProgressPct = ((guidedState.stage - 1) / (GUIDED_STAGES.length - 1)) * 100;

  return (
    <div className="app-shell" data-route={route}>
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="brand"
            onClick={() => navigateTo('welcome')}
            aria-label="CircuitMedic Home"
          >
            <BrandMark size={24} />
            <span className="brand-name">CircuitMedic</span>
          </button>

          <nav className="main-nav" aria-label="Primary navigation">
            <button
              type="button"
              className={`nav-link ${route === 'guided' ? 'is-active' : ''}`}
              aria-current={route === 'guided' ? 'page' : undefined}
              onClick={() => navigateTo('guided')}
            >
              Guided Lesson
            </button>
            <button
              type="button"
              className={`nav-link ${route === 'practice' ? 'is-active' : ''}`}
              aria-current={route === 'practice' ? 'page' : undefined}
              onClick={() => navigateTo('practice')}
            >
              Free Practice
            </button>
            <button
              type="button"
              className={`nav-link ${route === 'benchmark' ? 'is-active' : ''}`}
              aria-current={route === 'benchmark' ? 'page' : undefined}
              onClick={() => navigateTo('benchmark')}
            >
              Benchmark
            </button>
          </nav>
        </div>

        <div className="topbar-right">
          {showViewToggle && (
            <div className="view-toggle" role="group" aria-label="Workbench view mode">
              <button
                type="button"
                className="seg-btn"
                data-view-mode="3d"
                aria-pressed={renderView === '3d'}
                onClick={() => setRenderView('3d')}
                data-testid="view-3d-btn"
              >
                3D Bench
              </button>
              <button
                type="button"
                className="seg-btn"
                data-view-mode="schematic"
                aria-pressed={renderView === 'schematic'}
                onClick={() => setRenderView('schematic')}
                data-testid="view-schematic-btn"
              >
                Schematic
              </button>
            </div>
          )}

          <ThemeSegmentedControl
            value={themePref}
            onChange={setThemePref}
            compact
            showLabels={false}
          />

          <SettingsPanel
            themePref={themePref}
            graphicsQuality={graphicsQuality}
            resolvedQuality={resolvedQuality}
            reduceMotion={reduceMotion}
            disableVisualEffects={disableVisualEffects}
            onSetThemePref={setThemePref}
            onSetGraphicsQuality={setGraphicsQuality}
            onSetReduceMotion={setReduceMotion}
            onSetDisableVisualEffects={setDisableVisualEffects}
            onResetPreferences={resetPreferences}
          />

          {showViewToggle && (
            <button
              type="button"
              className="topbar-ctrl-btn"
              onClick={() => void startSession(currentMode, { resetGuided: currentMode === 'guided' })}
              disabled={isSubmitting || loading}
              data-testid="new-session-btn"
            >
              New Session
            </button>
          )}
        </div>

        <div className="mobile-actions">
          <SettingsPanel
            themePref={themePref}
            graphicsQuality={graphicsQuality}
            resolvedQuality={resolvedQuality}
            reduceMotion={reduceMotion}
            disableVisualEffects={disableVisualEffects}
            onSetThemePref={setThemePref}
            onSetGraphicsQuality={setGraphicsQuality}
            onSetReduceMotion={setReduceMotion}
            onSetDisableVisualEffects={setDisableVisualEffects}
            onResetPreferences={resetPreferences}
          />
          <button
            ref={mobileMenuBtnRef}
            type="button"
            className="mobile-menu-trigger"
            id="mobile-menu-trigger"
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path
                d="M3 5.5H17M3 10H17M3 14.5H17"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </header>

      {mobileMenuOpen && (
        <>
          <div
            className="mobile-drawer-backdrop"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <nav
            className="mobile-nav-drawer"
            id="mobile-nav-drawer"
            aria-label="Mobile navigation"
          >
            <div className="mobile-drawer-inner">
              <div className="mobile-drawer-head">
                <span className="mobile-drawer-title">Menu</span>
                <button
                  type="button"
                  className="mobile-drawer-close"
                  aria-label="Close navigation menu"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    mobileMenuBtnRef.current?.focus();
                  }}
                >
                  &times;
                </button>
              </div>

              <div className="mobile-drawer-links">
                <button
                  type="button"
                  className={`mobile-nav-link ${route === 'guided' ? 'is-active' : ''}`}
                  onClick={() => navigateTo('guided')}
                >
                  Guided Lesson
                </button>
                <button
                  type="button"
                  className={`mobile-nav-link ${route === 'practice' ? 'is-active' : ''}`}
                  onClick={() => navigateTo('practice')}
                >
                  Free Practice
                </button>
                <button
                  type="button"
                  className={`mobile-nav-link ${route === 'benchmark' ? 'is-active' : ''}`}
                  onClick={() => navigateTo('benchmark')}
                >
                  Benchmark
                </button>
              </div>

              {showViewToggle && (
                <div className="mobile-drawer-section">
                  <span className="mobile-drawer-label">Workbench view</span>
                  <div className="view-toggle mobile-seg-full" role="group" aria-label="Mobile view mode">
                    <button
                      type="button"
                      className="seg-btn"
                      aria-pressed={renderView === '3d'}
                      onClick={() => {
                        setRenderView('3d');
                        setMobileMenuOpen(false);
                      }}
                    >
                      3D Bench
                    </button>
                    <button
                      type="button"
                      className="seg-btn"
                      aria-pressed={renderView === 'schematic'}
                      onClick={() => {
                        setRenderView('schematic');
                        setMobileMenuOpen(false);
                      }}
                    >
                      Schematic
                    </button>
                  </div>
                </div>
              )}

              <div className="mobile-drawer-section">
                <span className="mobile-drawer-label">Color theme</span>
                <ThemeSegmentedControl
                  value={themePref}
                  onChange={setThemePref}
                  fullWidth
                  showLabels
                  ariaLabel="Mobile color theme"
                />
              </div>

              {showViewToggle && (
                <div className="mobile-drawer-section">
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={isSubmitting || loading}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void startSession(currentMode, { resetGuided: currentMode === 'guided' });
                    }}
                  >
                    New Session
                  </button>
                </div>
              )}
            </div>
          </nav>
        </>
      )}

      <main
        className={`workspace${labEntering ? ' is-lab-entering' : ''}${workbenchResumeHold ? ' is-workbench-resuming' : ''}`}
        data-route={route}
        data-stage={route === 'guided' ? String(guidedState.stage) : undefined}
        style={
          {
            '--active-panel-w': `${rightInsetPx}px`,
            '--panel-w': `${targetPanelWidthPx || 430}px`,
          } as CSSProperties
        }
      >
        {/* Guided horizontal stage rail — NO duplicate numbering */}
        {route === 'guided' && (
          <div className="stage-rail-wrap">
            <nav
              className="stage-rail"
              aria-label="Guided lesson progress"
              style={{ '--stage-progress': `${stageProgressPct}%` } as CSSProperties}
            >
              {GUIDED_STAGES.map((st, idx) => {
                const isCurrent = guidedState.stage === st.num;
                const isDone = guidedState.completedStages.includes(st.num) && !isCurrent;
                return (
                  <span key={st.num} className="rail-item">
                    <button
                      type="button"
                      className={`rail-step ${isCurrent ? 'is-current' : ''} ${isDone ? 'is-done' : ''}`}
                      aria-current={isCurrent ? 'step' : undefined}
                      onClick={() => handleSetGuidedStage(st.num)}
                      data-stage-btn={st.num}
                    >
                      <span className="rail-num">{isDone ? '✓' : st.num}</span>
                      <span className="rail-label">{st.title}</span>
                    </button>
                    {idx < GUIDED_STAGES.length - 1 && (
                      <span className="rail-sep" aria-hidden="true">
                        &middot;
                      </span>
                    )}
                  </span>
                );
              })}
              <span className="stage-rail-progress" aria-hidden="true" />
            </nav>
          </div>
        )}

        <div className="stage-layout">
          {/* Persistent 3D / Schematic Stage (mounted ONCE across all routes) */}
          <section className="bench-stage" aria-label="Interactive Sallen-Key workbench">
            {loading && route !== 'benchmark' && (
              <div className="wb3d-loading-overlay" role="status">
                Preparing Sallen-Key 3D workbench…
              </div>
            )}

            {catalog && workbenchSession && workbenchProjection && (
              <>
                <div
                  className="scene-host"
                  hidden={renderView === 'schematic' && labSurface !== 'welcome' && route !== 'benchmark'}
                >
                  <Workbench3D
                    catalog={catalog}
                    session={workbenchSession}
                    stage={workbenchStage}
                    selectedNode={selectedNode}
                    selectedFrequencyHz={selectedFrequencyHz}
                    stagedHypothesis={stagedBoardHypothesis}
                    isSubmitting={isSubmitting}
                    resetSignal={resetSignal}
                    theme={theme}
                    rightInsetPx={rightInsetPx}
                    transitionDurationMs={transitionDurationMs}
                    graphicsQuality={graphicsQuality}
                    reduceMotion={reduceMotion}
                    disableVisualEffects={disableVisualEffects}
                    onResolvedQualityChange={setResolvedQuality}
                    onVisibleFrame={handleWorkbenchVisibleFrame}
                    isHidden={
                      route === 'benchmark' ||
                      (renderView === 'schematic' && labSurface !== 'welcome')
                    }
                    suppressDominantSignals={workbenchProjection.suppressDominantSignals}
                    recommendedNodeOverride={workbenchProjection.recommendedNodeOverride}
                    dmmStatusOverride={workbenchProjection.dmmStatusOverride}
                    allowComponentStaging={workbenchProjection.allowComponentStaging}
                    guidedHighlight={workbenchProjection.guidedHighlight}
                    onSelectNode={handleSelectProbeNode}
                    onSelectFrequency={setSelectedFrequencyHz}
                    onQuickMeasure={handleQuickMeasure}
                    onStageComponentHypothesis={handleStageComponentHypothesis}
                  />
                </div>

                {renderView === 'schematic' && route !== 'welcome' && route !== 'benchmark' && activeSession && projection && (
                  <div className="schematic-host">
                    <div className="wb-schematic-wrap">
                      <SchematicSvg
                        catalog={catalog}
                        selectedNode={selectedNode}
                        onSelectNode={handleSelectProbeNode}
                        history={activeSession.history}
                        recommendation={
                          projection.recommendedNodeOverride === null
                            ? null
                            : activeSession.recommendation
                        }
                        suppressRecommendation={
                          projection.suppressDominantSignals &&
                          projection.recommendedNodeOverride === null
                        }
                        ambiguousParts={ambiguousPartsForSchematic}
                        revealedFault={activeSession.outcome?.true_hypothesis_id ?? null}
                        guidedHighlight={projection.guidedHighlight}
                        disabled={isSubmitting || Boolean(isFinished)}
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            {showHud && activeSession && projection && (
              <div className="bench-hud" id="bench-hud">
                <span className="hud-chip">
                  {activeSession.history.length === 0
                    ? 'Probe: resting'
                    : selectedNode === 'A'
                      ? 'Probe: Node A (TP-A)'
                      : 'Probe: Output (TP-OUT)'}
                </span>
                <span
                  className={`hud-chip mono ${lastReadingForHud && lastReadingForHud.value_v < 0 ? 'is-negative' : ''}`}
                >
                  {lastReadingForHud
                    ? `${formatVoltageV(lastReadingForHud.value_v)} (${formatFrequencyHz(lastReadingForHud.frequency_hz)})`
                    : 'No reading yet'}
                </span>
                {renderView === '3d' && (
                  <button
                    type="button"
                    className="hud-reset"
                    onClick={() => setResetSignal((n) => n + 1)}
                    data-testid="reset-view-btn"
                  >
                    Reset view
                  </button>
                )}
              </div>
            )}

            <div className="welcome-scrim" aria-hidden="true" />
            {showExitingWelcome && (
              <div className="welcome-exit-overlay" aria-hidden="true">
                <div className="welcome-exit-scrim" />
                <div className="welcome-exit-copy">
                  <p className="welcome-kicker">Interactive Circuit Diagnosis Lab</p>
                  <div className="welcome-title">Learn to diagnose circuits.</div>
                  <p className="welcome-body">
                    There&apos;s a hidden fault on this board. Use a virtual multimeter, investigate
                    the evidence and discover which component is responsible.
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Route Overlay / Panel */}
          <section ref={panelHostRef} className="panel-host" aria-live="polite">
            {noticeBanner && (
              <div className="wb-banner is-notice" role="status" data-testid="notice-banner" style={{ marginBottom: 12, borderRadius: 8 }}>
                <span>{noticeBanner}</span>
                {sessionExpiredMode && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      void startSession(sessionExpiredMode, {
                        resetGuided: sessionExpiredMode === 'guided',
                      })
                    }
                  >
                    Start New Session
                  </button>
                )}
              </div>
            )}

            {errorBanner && (
              <div className="wb-banner is-error" role="alert" data-testid="error-banner" style={{ marginBottom: 12, borderRadius: 8 }}>
                <span>
                  <strong>Request error:</strong> {errorBanner}
                </span>
              </div>
            )}

            {route === 'welcome' && (
              <div className="welcome-copy" data-testid="welcome-overlay">
                <p className="welcome-kicker">Interactive Circuit Diagnosis Lab</p>
                <h1 className="welcome-title">Learn to diagnose circuits.</h1>
                <p className="welcome-body">
                  There&apos;s a hidden fault on this board. Use a virtual multimeter, investigate
                  the evidence and discover which component is responsible.
                </p>
                <div className="welcome-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    onClick={handleStartGuidedFromWelcome}
                    data-testid="start-guided-btn"
                  >
                    Start Guided Lesson
                  </button>
                  <button
                    type="button"
                    className="btn btn-lg"
                    onClick={() => navigateTo('practice')}
                    data-testid="start-practice-btn"
                  >
                    Explore the Lab
                  </button>
                </div>
                <p className="welcome-hint">
                  Drag to rotate &middot; Scroll to zoom
                </p>
              </div>
            )}

            {route === 'guided' && !loading && catalog && activeSession && projection && (
              <GuidedPanel
                catalog={catalog}
                session={activeSession}
                guided={guidedState}
                projection={projection}
                nominalSignatures={nominalSignatures}
                nominalStatus={nominalStatus}
                measurementOptions={activeMeasurementOptions}
                measurementOptionsStatus={activeMeasurementOptionsStatus}
                selectedNode={selectedNode}
                selectedHypothesis={selectedHypothesis}
                stagedBoardHypothesis={stagedBoardHypothesis}
                isSubmitting={isSubmitting}
                stageDirection={stageDirection}
                connectionModeLabel={connectionModeLabel}
                onSetStage={handleSetGuidedStage}
                onSetStage1Step={(step: Stage1StepId) =>
                  setGuidedState((prev) => ({ ...prev, stage1Step: step }))
                }
                onSetStage1Check={(answer: 'A' | 'B' | 'OUT') =>
                  setGuidedState((prev) => ({
                    ...prev,
                    stage1Check: answer,
                    completedStages:
                      answer === 'A' ? markCompleted(prev.completedStages, 1) : prev.completedStages,
                  }))
                }
                onSetPrediction={(prediction: PredictionChoice) =>
                  setGuidedState((prev) => ({
                    ...prev,
                    prediction,
                    completedStages: markCompleted(prev.completedStages, 2),
                  }))
                }
                onSelectNode={handleSelectProbeNode}
                onMeasure={(id) => void handleMeasure(id)}
                onToggleSuggestion={() =>
                  setGuidedState((prev) => ({
                    ...prev,
                    showAssistantSuggestion: !prev.showAssistantSuggestion,
                  }))
                }
                onSetCompareAnswer={(answer: CompareAnswerChoice) =>
                  setGuidedState((prev) => ({
                    ...prev,
                    compareAnswer: answer,
                    completedStages: markCompleted(prev.completedStages, 6),
                  }))
                }
                onSelectHypothesis={(hypId) => {
                  setSelectedHypothesis(hypId);
                  setStagedBoardHypothesis(null);
                }}
                onDiagnose={(overrideId) => void handleDiagnose(overrideId)}
                onConfirmBoardDiagnose={() =>
                  void handleDiagnose(stagedBoardHypothesis ?? undefined)
                }
                onCancelBoardSelection={() => setStagedBoardHypothesis(null)}
                onAbstain={() => void handleAbstain()}
                onRevealHint={() =>
                  setGuidedState((prev) => ({
                    ...prev,
                    visibleHintCount: prev.visibleHintCount + 1,
                    hintsUsed: prev.hintsUsed + 1,
                  }))
                }
                onSetConfirmingEarly={(open) =>
                  setGuidedState((prev) => ({ ...prev, confirmingEarly: open }))
                }
                onRestartLesson={() => {
                  setStageDirection('forward');
                  setGuidedState(createInitialGuidedPresentationState());
                  void startSession('guided', { resetGuided: true });
                }}
                onOpenPractice={() => navigateTo('practice')}
              />
            )}

            {route === 'practice' && !loading && catalog && activeSession && (
              <PracticePanel
                catalog={catalog}
                session={activeSession}
                nominalSignatures={nominalSignatures}
                nominalStatus={nominalStatus}
                measurementOptions={activeMeasurementOptions}
                measurementOptionsStatus={activeMeasurementOptionsStatus}
                selectedHypothesis={selectedHypothesis}
                stagedBoardHypothesis={stagedBoardHypothesis}
                isSubmitting={isSubmitting}
                isFixtureClient={isFixtureClient}
                practiceScenario={practiceScenario}
                connectionModeLabel={connectionModeLabel}
                onScenarioChange={handleScenarioChange}
                onMeasure={(id) => void handleMeasure(id)}
                onSelectHypothesis={(hypId) => {
                  setSelectedHypothesis(hypId);
                  setStagedBoardHypothesis(null);
                }}
                onDiagnose={(overrideId) => void handleDiagnose(overrideId)}
                onConfirmBoardDiagnose={() =>
                  void handleDiagnose(stagedBoardHypothesis ?? undefined)
                }
                onCancelBoardSelection={() => setStagedBoardHypothesis(null)}
                onAbstain={() => void handleAbstain()}
                onNewSession={() => void startSession('practice')}
              />
            )}

            {route === 'benchmark' && (
              <BenchmarkPanel benchmarkClient={benchmarkClient} />
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default App;
