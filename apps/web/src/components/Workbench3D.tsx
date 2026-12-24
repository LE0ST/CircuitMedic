import { Component, type ReactNode, useEffect, useRef, useState } from 'react';
import type { GraphicsQuality, ResolvedGraphicsQuality } from '../preferences/preferences';
import type { ResolvedTheme } from '../theme/theme';
import type { CatalogResponse, HypothesisId, NodeId, SessionState } from '../types/api';
import {
  COMPONENT_TO_HYPOTHESIS,
  type DiagnosableComponentId,
  type GuidedHighlight,
  type HoverInfo,
  type Workbench3DMetrics,
  type Workbench3DSnapshot,
  type WorkbenchStage,
} from '../workbench3d/sceneTypes';
import { isWebGLAvailable } from '../workbench3d/webglDetect';
import type { WorkbenchEngine } from '../workbench3d/WorkbenchEngine';
import { SchematicSvg } from './SchematicSvg';

interface ErrorBoundaryState {
  hasError: boolean;
}

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export interface Workbench3DProps {
  catalog: CatalogResponse;
  session: SessionState;
  stage: WorkbenchStage;
  selectedNode: NodeId;
  selectedFrequencyHz: number;
  stagedHypothesis: HypothesisId | null;
  isSubmitting: boolean;
  resetSignal: number;
  onSelectNode: (node: NodeId) => void;
  onSelectFrequency: (freqHz: number) => void;
  onQuickMeasure: () => void;
  onStageComponentHypothesis?: (hypId: HypothesisId) => void;
  suppressDominantSignals?: boolean;
  recommendedNodeOverride?: NodeId | null | undefined;
  dmmStatusOverride?: string | null;
  allowComponentStaging?: boolean;
  guidedHighlight?: GuidedHighlight;
  theme?: ResolvedTheme;
  isHidden?: boolean;
  rightInsetPx?: number;
  transitionDurationMs?: number;
  graphicsQuality?: GraphicsQuality;
  reduceMotion?: boolean;
  disableVisualEffects?: boolean;
  onResolvedQualityChange?: (q: ResolvedGraphicsQuality) => void;
  onVisibleFrame?: () => void;
}

export function Workbench3D({
  catalog,
  session,
  stage,
  selectedNode,
  selectedFrequencyHz,
  stagedHypothesis,
  isSubmitting,
  resetSignal,
  onSelectNode,
  onSelectFrequency,
  onQuickMeasure,
  onStageComponentHypothesis,
  suppressDominantSignals = false,
  recommendedNodeOverride,
  dmmStatusOverride = null,
  allowComponentStaging = true,
  guidedHighlight = null,
  theme = 'light',
  isHidden = false,
  rightInsetPx = 0,
  transitionDurationMs,
  graphicsQuality = 'auto',
  reduceMotion = false,
  disableVisualEffects = false,
  onResolvedQualityChange,
  onVisibleFrame,
}: Workbench3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WorkbenchEngine | null>(null);
  const lastReportedQualityRef = useRef<ResolvedGraphicsQuality | null>(null);
  const [webglSupported] = useState(() => isWebGLAvailable());
  const [webglFailed, setWebglFailed] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

  const callbacksRef = useRef({
    onSelectNode,
    onSelectFrequency,
    onQuickMeasure,
    onStageComponentHypothesis,
    onResolvedQualityChange,
    onVisibleFrame,
  });
  callbacksRef.current = {
    onSelectNode,
    onSelectFrequency,
    onQuickMeasure,
    onStageComponentHypothesis,
    onResolvedQualityChange,
    onVisibleFrame,
  };

  const latestSnapshotRef = useRef<Workbench3DSnapshot>({
    catalog,
    session,
    stage,
    selectedNode,
    selectedFrequencyHz,
    stagedHypothesis,
    isMeasuring: isSubmitting,
    reducedMotion: reduceMotion,
    suppressDominantSignals,
    recommendedNodeOverride,
    dmmStatusOverride,
    allowComponentStaging,
    guidedHighlight,
    theme,
    isHidden,
    rightInsetPx,
    transitionDurationMs,
    graphicsQuality,
    disableVisualEffects,
  });
  latestSnapshotRef.current = {
    catalog,
    session,
    stage,
    selectedNode,
    selectedFrequencyHz,
    stagedHypothesis,
    isMeasuring: isSubmitting,
    reducedMotion: reduceMotion,
    suppressDominantSignals,
    recommendedNodeOverride,
    dmmStatusOverride,
    allowComponentStaging,
    guidedHighlight,
    theme,
    isHidden,
    rightInsetPx,
    transitionDurationMs,
    graphicsQuality,
    disableVisualEffects,
  };

  useEffect(() => {
    if (webglFailed || !webglSupported || !mountRef.current) {
      return;
    }
    let cancelled = false;
    let instance: WorkbenchEngine | null = null;

    const applyMetrics = (metrics: Workbench3DMetrics) => {
      const el = containerRef.current;
      if (el) {
        el.dataset.perfFps = String(metrics.fps);
        el.dataset.perfMs = String(metrics.avgFrameMs);
        el.dataset.perfCalls = String(metrics.drawCalls);
        el.dataset.perfTris = String(metrics.triangles);
        el.dataset.perfDpr = String(metrics.pixelRatio);
        el.dataset.perfRenderer = metrics.rendererInfo;
        el.dataset.perfQuality = metrics.resolvedQuality;
        el.dataset.perfBuf = `${metrics.bufferWidth}x${metrics.bufferHeight}`;
        el.dataset.perfShadows = String(metrics.shadowsEnabled);
        el.dataset.perfIdle = String(metrics.idleRenderActive);
      }
      if (lastReportedQualityRef.current !== metrics.resolvedQuality) {
        lastReportedQualityRef.current = metrics.resolvedQuality;
        callbacksRef.current.onResolvedQualityChange?.(metrics.resolvedQuality);
      }
    };

    void import('../workbench3d/WorkbenchEngine')
      .then(({ WorkbenchEngine: EngineCtor }) => {
        if (cancelled || !mountRef.current) return;
        instance = new EngineCtor(mountRef.current, latestSnapshotRef.current, {
          onHover: (info) => setHoverInfo(info),
          onSelectNode: (node) => callbacksRef.current.onSelectNode(node),
          onSelectFrequency: (freq) => callbacksRef.current.onSelectFrequency(freq),
          onQuickMeasure: () => callbacksRef.current.onQuickMeasure(),
          onSelectComponent: (partId: DiagnosableComponentId) => {
            callbacksRef.current.onStageComponentHypothesis?.(COMPONENT_TO_HYPOTHESIS[partId]);
          },
          onMetrics: applyMetrics,
          onResolvedQualityChange: (q) => {
            if (lastReportedQualityRef.current !== q) {
              lastReportedQualityRef.current = q;
              callbacksRef.current.onResolvedQualityChange?.(q);
            }
          },
          onRecoveryFailed: () => { if (!cancelled) setWebglFailed(true); },
          onVisibleFrame: () => callbacksRef.current.onVisibleFrame?.(),
        });
        engineRef.current = instance;
        setEngineReady(true);
        if (!latestSnapshotRef.current.isHidden) {
          callbacksRef.current.onVisibleFrame?.();
        }
      })
      .catch(() => {
        if (!cancelled) {
          setWebglFailed(true);
        }
      });

    return () => {
      cancelled = true;
      if (instance) {
        instance.dispose();
        instance = null;
      }
      engineRef.current = null;
      setEngineReady(false);
    };
  }, [webglSupported, webglFailed]);

  useEffect(() => {
    engineRef.current?.updateSnapshot({
      catalog,
      session,
      stage,
      selectedNode,
      selectedFrequencyHz,
      stagedHypothesis,
      isMeasuring: isSubmitting,
      reducedMotion: reduceMotion,
      suppressDominantSignals,
      recommendedNodeOverride,
      dmmStatusOverride,
      allowComponentStaging,
      guidedHighlight,
      theme,
      isHidden,
      rightInsetPx,
      transitionDurationMs,
      graphicsQuality,
      disableVisualEffects,
    });
  }, [
    catalog,
    session,
    stage,
    selectedNode,
    selectedFrequencyHz,
    stagedHypothesis,
    isSubmitting,
    reduceMotion,
    suppressDominantSignals,
    recommendedNodeOverride,
    dmmStatusOverride,
    allowComponentStaging,
    guidedHighlight,
    theme,
    isHidden,
    rightInsetPx,
    transitionDurationMs,
    graphicsQuality,
    disableVisualEffects,
  ]);

  useEffect(() => {
    if (resetSignal > 0) {
      engineRef.current?.resetView();
    }
  }, [resetSignal]);

  useEffect(() => {
    if ((!webglSupported || webglFailed) && !isHidden) {
      onVisibleFrame?.();
    }
  }, [webglSupported, webglFailed, isHidden, onVisibleFrame]);

  const fallbackView = (
    <div className="fallback-stage" data-testid="webgl-fallback">
      <div className="fallback-note">
        Schematic View active (3D WebGL unavailable on this display)
      </div>
      <SchematicSvg
        catalog={catalog}
        selectedNode={selectedNode}
        onSelectNode={onSelectNode}
        history={session.history}
        recommendation={session.recommendation}
        disabled={
          isSubmitting || session.status === 'diagnosed' || session.status === 'abstained'
        }
      />
    </div>
  );

  if (!webglSupported || webglFailed) {
    return fallbackView;
  }

  return (
    <WebGLErrorBoundary fallback={fallbackView}>
      <div
        ref={containerRef}
        className="wb3d-container"
        data-testid="workbench-3d"
        data-engine-ready={engineReady ? 'true' : 'false'}
        aria-hidden={isHidden || undefined}
      >
        <div ref={mountRef} className="wb3d-canvas-host" />

        {!engineReady && (
          <div className="wb3d-loading-overlay" role="status" aria-live="polite">
            Loading 3D workbench…
          </div>
        )}

        {stage === 'active' && engineReady && !isHidden && (
          <div className="wb3d-hint" aria-hidden="true">
            Drag to rotate · Scroll to zoom · Drag red probe to TP-A or TP-OUT
          </div>
        )}

        {hoverInfo && !isHidden && (
          <div
            className="wb3d-tooltip"
            role="status"
            style={{
              left: Math.min(
                typeof window !== 'undefined' ? window.innerWidth - 280 : 600,
                Math.max(12, hoverInfo.screenX + 16),
              ),
              top: Math.min(
                typeof window !== 'undefined' ? window.innerHeight - 132 : 400,
                Math.max(12, hoverInfo.screenY - 12),
              ),
            }}
          >
            <div className="wb3d-tooltip-title">{hoverInfo.title}</div>
            <div className="wb3d-tooltip-spec mono">{hoverInfo.nominalSpec}</div>
            <div className="wb3d-tooltip-detail">{hoverInfo.detail}</div>
            {hoverInfo.actionHint && (
              <div className="wb3d-tooltip-action">{hoverInfo.actionHint}</div>
            )}
          </div>
        )}
      </div>
    </WebGLErrorBoundary>
  );
}
