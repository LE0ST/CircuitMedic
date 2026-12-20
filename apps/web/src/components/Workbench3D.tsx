import { Component, type ReactNode, useEffect, useRef, useState } from 'react';
import type { CatalogResponse, NodeId, SessionState } from '../types/api';
import { isWebGLAvailable, WorkbenchEngine } from '../workbench3d/WorkbenchEngine';
import type { HoverInfo, WorkbenchStage } from '../workbench3d/sceneTypes';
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
  isSubmitting: boolean;
  resetSignal: number;
  onSelectNode: (node: NodeId) => void;
  onSelectFrequency: (freqHz: number) => void;
  onQuickMeasure: () => void;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const listener = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  return reduced;
}

export function Workbench3D({
  catalog,
  session,
  stage,
  selectedNode,
  selectedFrequencyHz,
  isSubmitting,
  resetSignal,
  onSelectNode,
  onSelectFrequency,
  onQuickMeasure,
}: Workbench3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WorkbenchEngine | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [webglSupported] = useState(() => isWebGLAvailable());
  const [webglFailed, setWebglFailed] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

  const callbacksRef = useRef({ onSelectNode, onSelectFrequency, onQuickMeasure });
  callbacksRef.current = { onSelectNode, onSelectFrequency, onQuickMeasure };

  const initialSnapshotRef = useRef({
    catalog,
    session,
    stage,
    selectedNode,
    selectedFrequencyHz,
    isMeasuring: isSubmitting,
    reducedMotion,
  });

  useEffect(() => {
    if (!webglSupported || !mountRef.current) {
      return;
    }
    try {
      const engine = new WorkbenchEngine(mountRef.current, initialSnapshotRef.current, {
        onHover: (info) => setHoverInfo(info),
        onSelectNode: (node) => callbacksRef.current.onSelectNode(node),
        onSelectFrequency: (freq) => callbacksRef.current.onSelectFrequency(freq),
        onQuickMeasure: () => callbacksRef.current.onQuickMeasure(),
      });
      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      setWebglFailed(true);
    }
  }, [webglSupported]);

  useEffect(() => {
    engineRef.current?.updateSnapshot({
      catalog,
      session,
      stage,
      selectedNode,
      selectedFrequencyHz,
      isMeasuring: isSubmitting,
      reducedMotion,
    });
  }, [catalog, session, stage, selectedNode, selectedFrequencyHz, isSubmitting, reducedMotion]);

  useEffect(() => {
    if (resetSignal > 0) {
      engineRef.current?.resetView();
    }
  }, [resetSignal]);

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
      <div className="wb3d-container" data-testid="workbench-3d">
        <div ref={mountRef} className="wb3d-canvas-host" />

        {stage === 'active' && (
          <div className="wb3d-hint" aria-hidden="true">
            Drag to orbit · Scroll to zoom · Click or drag red probe to TP-A / TP-OUT
          </div>
        )}

        {hoverInfo && (
          <div
            className="wb3d-tooltip"
            role="status"
            style={{
              left: Math.min(
                typeof window !== 'undefined' ? window.innerWidth - 270 : 600,
                Math.max(12, hoverInfo.screenX + 16),
              ),
              top: Math.min(
                typeof window !== 'undefined' ? window.innerHeight - 110 : 400,
                Math.max(12, hoverInfo.screenY - 12),
              ),
            }}
          >
            <div className="wb3d-tooltip-title">{hoverInfo.title}</div>
            <div className="wb3d-tooltip-spec mono">{hoverInfo.nominalSpec}</div>
            <div className="wb3d-tooltip-detail">{hoverInfo.detail}</div>
          </div>
        )}
      </div>
    </WebGLErrorBoundary>
  );
}
