// FASE 6C — Production Benchmark Explorer shell (Overview | Explore | Evidence).
// Consumes GET /api/benchmark/v1/results exclusively via BenchmarkApiClient.
// Zero prototype simulators, zero hardcoded figures, zero stale results on error/503.
// LicenseRef-MITNC-1.1

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HttpBenchmarkApiClient,
  UnavailableFixtureBenchmarkApiClient,
  type BenchmarkApiClient,
} from '../api/benchmarkClient';
import {
  BenchmarkApiError,
  type BenchmarkResultsResponse,
  type BenchmarkScenarioId,
} from '../types/benchmark';
import type { BenchmarkViewId } from './benchmark/benchmarkMeta';
import { EvidenceView } from './benchmark/EvidenceView';
import { ExploreView } from './benchmark/ExploreView';
import { OverviewView } from './benchmark/OverviewView';
import '../styles/benchmark.css';

export interface BenchmarkPanelProps {
  benchmarkClient?: BenchmarkApiClient;
  apiMode?: 'api' | 'fixture';
  apiBaseUrl?: string;
}

const VIEW_TABS: Array<{ id: BenchmarkViewId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'explore', label: 'Explore' },
  { id: 'evidence', label: 'Evidence' },
];

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; data: BenchmarkResultsResponse }
  | { kind: 'unavailable'; message: string }
  | { kind: 'error'; message: string };

export function BenchmarkPanel({
  benchmarkClient: injectedClient,
  apiMode = 'fixture',
  apiBaseUrl = '',
}: BenchmarkPanelProps) {
  const client = useMemo<BenchmarkApiClient>(() => {
    if (injectedClient) return injectedClient;
    if (apiMode === 'api') return new HttpBenchmarkApiClient(apiBaseUrl);
    return new UnavailableFixtureBenchmarkApiClient();
  }, [injectedClient, apiMode, apiBaseUrl]);

  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [view, setView] = useState<BenchmarkViewId>('overview');
  const [activeScenarioId, setActiveScenarioId] = useState<BenchmarkScenarioId>('primary');

  const reqSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const tabBarRef = useRef<HTMLDivElement | null>(null);
  const [indicator, setIndicator] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  const loadResults = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++reqSeqRef.current;

    // Clear stale data immediately before fetching.
    setState({ kind: 'loading' });
    try {
      const response = await client.getResults(controller.signal);
      if (seq !== reqSeqRef.current) return;
      setState({ kind: 'ready', data: response });
    } catch (err) {
      if (controller.signal.aborted || seq !== reqSeqRef.current) return;
      if (err instanceof BenchmarkApiError && err.kind === 'UNAVAILABLE') {
        setState({ kind: 'unavailable', message: err.message });
      } else if (err instanceof Error) {
        setState({ kind: 'error', message: err.message });
      } else {
        setState({ kind: 'error', message: 'Unable to load benchmark results.' });
      }
    }
  }, [client]);

  useEffect(() => {
    // A discarded StrictMode mount should not start a network request.
    let current = true;
    queueMicrotask(() => { if (current) void loadResults(); });
    return () => {
      current = false;
      abortRef.current?.abort();
    };
  }, [loadResults]);

  useEffect(() => {
    const bar = tabBarRef.current;
    if (!bar) return;
    const active = bar.querySelector<HTMLButtonElement>(`[data-bm-view="${view}"]`);
    if (!active) return;
    setIndicator({ left: active.offsetLeft, width: active.offsetWidth });
  }, [view, state.kind]);

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const current = event.target;
    if (!(current instanceof HTMLButtonElement) || current.getAttribute('role') !== 'tab') return;
    const group = current.closest('[role="tablist"]');
    if (!group) return;
    const tabs = Array.from(group.querySelectorAll<HTMLButtonElement>('button[role="tab"]:enabled'));
    const index = tabs.indexOf(current);
    if (index < 0) return;
    let next: number;
    switch (event.key) {
      case 'ArrowRight': next = (index + 1) % tabs.length; break;
      case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break;
      case 'Home': next = 0; break;
      case 'End': next = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    tabs[next].focus();
    tabs[next].click();
  };

  const primaryScenario =
    state.kind === 'ready'
      ? (state.data.scenarios.find((s) => s.scenario === 'primary') ?? state.data.scenarios[0])
      : null;

  return (
    <div className="bm-page" onKeyDown={handleTabKeyDown} aria-labelledby="benchmark-heading">
      <div className="bm-shell">
        <nav className="bm-subnav" aria-label="Benchmark views">
          <div className="bm-tabs" ref={tabBarRef} role="tablist">
            {indicator.width > 0 && (
              <span
                className="bm-tab-indicator"
                aria-hidden="true"
                style={{
                  transform: `translateX(${indicator.left}px)`,
                  width: `${indicator.width}px`,
                }}
              />
            )}
            {VIEW_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                data-bm-view={t.id}
                aria-selected={view === t.id}
                className={`bm-tab${view === t.id ? ' is-active' : ''}`}
                onClick={() => setView(t.id)}
                tabIndex={view === t.id ? 0 : -1}
              >
                {t.label}
              </button>
            ))}
          </div>
        </nav>

        {state.kind === 'loading' && (
          <div className="bm-state-box" role="status" data-testid="benchmark-loading">
            <div className="bm-skeleton bm-skeleton--title" />
            <div className="bm-skeleton bm-skeleton--line" />
            <div className="bm-skeleton-row">
              <div className="bm-skeleton bm-skeleton--kpi" />
              <div className="bm-skeleton bm-skeleton--kpi" />
              <div className="bm-skeleton bm-skeleton--kpi" />
            </div>
            <p className="bm-state-caption">Loading verified benchmark results…</p>
          </div>
        )}

        {state.kind === 'unavailable' && (
          <div
            className="bm-state-banner bm-state-banner--unavailable"
            role="status"
            data-testid="benchmark-unavailable"
          >
            <p className="bm-eyebrow">Unavailable</p>
            <h1 id="benchmark-heading" className="bm-state-title">
              Verified results are currently unavailable
            </h1>
            <p className="bm-state-desc">
              No previous figures are shown so outdated data is never presented. Try again once the
              verified results are ready.
            </p>
            <button
              type="button"
              className="bm-retry-btn"
              onClick={() => void loadResults()}
              data-testid="benchmark-retry-btn"
            >
              Retry
            </button>
          </div>
        )}

        {state.kind === 'error' && (
          <div
            className="bm-state-banner bm-state-banner--error"
            role="alert"
            data-testid="benchmark-error"
          >
            <p className="bm-eyebrow bm-eyebrow--danger">Load error</p>
            <h1 id="benchmark-heading" className="bm-state-title">
              Could not load benchmark results
            </h1>
            <p className="bm-state-desc">{state.message}</p>
            <button
              type="button"
              className="bm-retry-btn"
              onClick={() => void loadResults()}
              data-testid="benchmark-retry-btn"
            >
              Retry
            </button>
          </div>
        )}

        {state.kind === 'ready' && primaryScenario && (
          <div className="bm-view-transition" key={view}>
            {view === 'overview' && (
              <OverviewView
                data={state.data}
                primary={primaryScenario}
                onExplore={() => setView('explore')}
              />
            )}
            {view === 'explore' && (
              <ExploreView
                data={state.data}
                activeScenarioId={activeScenarioId}
                onSelectScenario={setActiveScenarioId}
                onOpenEvidence={() => setView('evidence')}
              />
            )}
            {view === 'evidence' && (
              <EvidenceView
                data={state.data}
                activeScenarioId={activeScenarioId}
                onSelectScenario={setActiveScenarioId}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
