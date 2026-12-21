import type { KeyboardEvent } from 'react';
import type {
  CatalogResponse,
  HypothesisId,
  MeasurementRecord,
  NodeId,
  Recommendation,
} from '../types/api';
import {
  displayNodeLabel,
  formatComponentValue,
  formatFrequencyHz,
  formatVoltageV,
} from '../utils/format';
import { HYPOTHESIS_TO_COMPONENT, type DiagnosableComponentId } from '../workbench3d/sceneTypes';

export interface SchematicSvgProps {
  catalog: CatalogResponse;
  selectedNode: NodeId | 'ALL';
  onSelectNode: (node: NodeId) => void;
  history: MeasurementRecord[];
  recommendation: Recommendation | null;
  disabled?: boolean;
  ambiguousParts?: DiagnosableComponentId[];
  revealedFault?: HypothesisId | null;
  guidedHighlight?: 'path' | 'c1' | 'c2' | 'follower' | null;
  suppressRecommendation?: boolean;
}

export function SchematicSvg({
  catalog,
  selectedNode,
  onSelectNode,
  history,
  recommendation,
  disabled = false,
  ambiguousParts = [],
  revealedFault = null,
  guidedHighlight = null,
  suppressRecommendation = false,
}: SchematicSvgProps) {
  const byId = new Map(catalog.components.map((c) => [c.id, c]));
  const r1 = byId.get('R1');
  const r2 = byId.get('R2');
  const c1 = byId.get('C1');
  const c2 = byId.get('C2');

  const recommendedNode: NodeId | null =
    !suppressRecommendation && recommendation
      ? (catalog.measurements.find((m) => m.id === recommendation.measurement_id)?.node ?? null)
      : null;

  const latestByNode = new Map<NodeId, MeasurementRecord>();
  for (const record of history) {
    latestByNode.set(record.node, record);
  }

  const ambigSet = new Set<DiagnosableComponentId>(ambiguousParts);
  const revealedComp = revealedFault ? HYPOTHESIS_TO_COMPONENT[revealedFault] ?? null : null;

  const handleProbeKeyDown = (event: KeyboardEvent<SVGGElement>, node: NodeId) => {
    if (disabled) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelectNode(node);
    }
  };

  const renderProbeNode = (node: NodeId, cx: number, cy: number, badgeOffsetY: number) => {
    const isSelected = selectedNode === node;
    const isRecommended = recommendedNode === node;
    const latest = latestByNode.get(node);
    const label = displayNodeLabel(node);
    const statusParts = [
      `Probe node ${label}`,
      isSelected ? 'selected' : '',
      isRecommended ? 'recommended next probe' : '',
      latest ? `latest reading ${formatVoltageV(latest.value_v)}` : 'not yet measured',
    ].filter(Boolean);

    return (
      <g
        key={node}
        className={`probe-node ${isSelected ? 'is-selected' : ''} ${isRecommended ? 'is-recommended' : ''} ${disabled ? 'is-disabled' : ''}`}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={statusParts.join(', ')}
        aria-pressed={isSelected}
        aria-disabled={disabled}
        data-node-id={node}
        onClick={() => {
          if (!disabled) {
            onSelectNode(node);
          }
        }}
        onKeyDown={(e) => handleProbeKeyDown(e, node)}
      >
        <circle
          cx={cx}
          cy={cy}
          r={isSelected ? 19 : 15}
          className="probe-ring"
          strokeDasharray={isRecommended && !isSelected ? '4 3' : undefined}
        />
        <circle cx={cx} cy={cy} r={26} fill="transparent" />
        <circle cx={cx} cy={cy} r={5.5} className="probe-dot" />
        <text x={cx} y={cy + badgeOffsetY} textAnchor="middle" className="node-label probe-label">
          {label}
        </text>
        <g transform={`translate(${cx}, ${cy + badgeOffsetY + 14})`}>
          <rect x={-26} y={-9} width={52} height={15} rx={7.5} className="probe-pill-bg" />
          <text x={0} y={2} textAnchor="middle" className="probe-pill-text">
            {isRecommended ? '★ PROBE' : 'PROBE'}
          </text>
        </g>
        {latest && (
          <g transform={`translate(${cx}, ${cy + badgeOffsetY + 32})`}>
            <rect
              x={-36}
              y={-9}
              width={72}
              height={16}
              rx={4}
              className={`probe-reading-bg ${latest.value_v < 0 ? 'is-negative' : ''}`}
            />
            <text x={0} y={2.5} textAnchor="middle" className="probe-reading-text">
              {formatVoltageV(latest.value_v)}
            </text>
          </g>
        )}
      </g>
    );
  };

  const wireClass = (section: 'path' | 'c1' | 'c2' | 'follower') =>
    guidedHighlight === section ? 'wire is-highlighted' : 'wire';

  const compStrokeClass = (id: DiagnosableComponentId, heavy = false) => {
    const base = heavy ? 'component-stroke-heavy' : 'component-stroke';
    if (revealedComp === id) return `${base} is-revealed`;
    if (ambigSet.has(id)) return `${base} is-ambiguous`;
    if (
      (guidedHighlight === 'path' && (id === 'R1' || id === 'R2')) ||
      (guidedHighlight === 'c1' && id === 'C1') ||
      (guidedHighlight === 'c2' && id === 'C2')
    ) {
      return `${base} is-highlighted`;
    }
    return base;
  };

  return (
    <section className="card schematic-card" aria-labelledby="schematic-heading">
      <div className="card-header">
        <div>
          <h2 id="schematic-heading" className="card-title">
            {catalog.circuit_name}
          </h2>
          <p className="card-subtitle">
            Ideal unity-gain follower (V<sub>B</sub> = V<sub>out</sub>). Nodes{' '}
            <strong>B</strong> and <strong>Vout</strong> are electrically distinct; only{' '}
            <strong>A</strong> and <strong>Vout</strong> are measurable.
          </p>
        </div>
        <div className="schematic-legend" aria-label="Schematic legend">
          <span className="legend-item">
            <span className="legend-swatch swatch-probe" aria-hidden="true" />
            Measurable node
          </span>
          <span className="legend-item">
            <span className="legend-swatch swatch-internal" aria-hidden="true" />
            Internal unprobed node (B)
          </span>
        </div>
      </div>

      <div className="schematic-frame">
        <svg
          className="schematic-svg"
          viewBox="0 0 700 320"
          role="img"
          aria-label="Unity-Gain Sallen-Key Low-Pass Filter schematic with R1 from Vin to A, R2 from A to B, C1 from A to Vout, C2 from B to GND, and an ideal op-amp voltage follower from B to Vout."
        >
          <defs>
            <pattern id="grid-dots" width="20" height="20" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="0.8" fill="var(--line)" opacity="0.6" />
            </pattern>
          </defs>

          <rect x="0" y="0" width="700" height="320" fill="url(#grid-dots)" rx="10" />

          {/* Main wires: Vin -> R1 -> A -> R2 -> B -> Op-Amp (+) */}
          <line x1="56" y1="148" x2="96" y2="148" className={wireClass('path')} />
          <line x1="176" y1="148" x2="236" y2="148" className={wireClass('path')} />
          <line x1="236" y1="148" x2="292" y2="148" className={wireClass('path')} />
          <line x1="372" y1="148" x2="428" y2="148" className={wireClass('path')} />
          <line x1="428" y1="148" x2="476" y2="148" className={wireClass('path')} />

          {/* Feedback capacitor C1 branch: Node A -> C1 -> Node Vout */}
          <polyline
            points="236,148 236,68 412,68"
            fill="none"
            className={wireClass('c1')}
            data-wire="C1-left"
          />
          <polyline
            points="428,68 616,68 616,164"
            fill="none"
            className={wireClass('c1')}
            data-wire="C1-right"
          />

          {/* Shunt capacitor C2 branch: Node B -> C2 -> GND */}
          <line x1="428" y1="148" x2="428" y2="202" className={wireClass('c2')} data-wire="C2-top" />
          <line x1="428" y1="216" x2="428" y2="254" className={wireClass('c2')} data-wire="C2-bottom" />

          {/* Op-Amp output wire to Vout */}
          <line x1="566" y1="164" x2="656" y2="164" className={wireClass('path')} />

          {/* Unity-gain follower feedback wire: Vout -> Op-Amp (-) */}
          <polyline
            points="616,164 616,238 456,238 456,180 476,180"
            fill="none"
            className={wireClass('follower')}
            data-wire="follower-feedback"
          />

          {/* Neutral indigo ambiguity halos (identical visual weight) */}
          {ambigSet.has('R1') && (
            <rect
              x="88"
              y="128"
              width="96"
              height="40"
              rx="8"
              fill="var(--investigate-soft)"
              stroke="var(--investigate)"
              strokeWidth="2"
              strokeDasharray="4 3"
              opacity="0.85"
            />
          )}
          {ambigSet.has('R2') && (
            <rect
              x="284"
              y="128"
              width="96"
              height="40"
              rx="8"
              fill="var(--investigate-soft)"
              stroke="var(--investigate)"
              strokeWidth="2"
              strokeDasharray="4 3"
              opacity="0.85"
            />
          )}

          {/* R1 (Vin - A) */}
          <g className="component-symbol" data-component-id="R1">
            <polyline
              points="96,148 104,137 116,159 128,137 140,159 152,137 164,159 170,148 176,148"
              fill="none"
              className={compStrokeClass('R1')}
            />
            <text x="136" y="124" textAnchor="middle" className="component-id">
              R1
            </text>
            <text x="136" y="177" textAnchor="middle" className="component-val">
              {r1 ? formatComponentValue(r1.nominal_value, r1.unit) : '10 k\u03A9'}
            </text>
          </g>

          {/* R2 (A - B) */}
          <g className="component-symbol" data-component-id="R2">
            <polyline
              points="292,148 300,137 312,159 324,137 336,159 348,137 360,159 366,148 372,148"
              fill="none"
              className={compStrokeClass('R2')}
            />
            <text x="332" y="124" textAnchor="middle" className="component-id">
              R2
            </text>
            <text x="332" y="177" textAnchor="middle" className="component-val">
              {r2 ? formatComponentValue(r2.nominal_value, r2.unit) : '10 k\u03A9'}
            </text>
          </g>

          {/* C1 (A - Vout) */}
          <g className="component-symbol" data-component-id="C1">
            <line x1="412" y1="48" x2="412" y2="88" className={compStrokeClass('C1', true)} />
            <line x1="428" y1="48" x2="428" y2="88" className={compStrokeClass('C1', true)} />
            <text x="420" y="32" textAnchor="middle" className="component-id">
              C1
            </text>
            <text x="420" y="106" textAnchor="middle" className="component-val">
              {c1 ? formatComponentValue(c1.nominal_value, c1.unit) : '10 nF'}
            </text>
          </g>

          {/* C2 (B - GND) */}
          <g className="component-symbol" data-component-id="C2">
            <line x1="409" y1="202" x2="447" y2="202" className={compStrokeClass('C2', true)} />
            <line x1="409" y1="216" x2="447" y2="216" className={compStrokeClass('C2', true)} />
            <text x="394" y="206" textAnchor="end" className="component-id">
              C2
            </text>
            <text x="394" y="222" textAnchor="end" className="component-val">
              {c2 ? formatComponentValue(c2.nominal_value, c2.unit) : '10 nF'}
            </text>
          </g>

          {/* GND symbol */}
          <g className="ground-symbol" data-node-id="GND">
            <line x1="411" y1="254" x2="445" y2="254" className="component-stroke-heavy" />
            <line x1="417" y1="262" x2="439" y2="262" className="component-stroke" />
            <line x1="423" y1="270" x2="433" y2="270" className="component-stroke" />
            <text x="428" y="290" textAnchor="middle" className="node-label muted-node">
              {displayNodeLabel('GND')}
            </text>
          </g>

          {/* Ideal Op-Amp Voltage Follower */}
          <g className="opamp-symbol" data-component-id="OPAMP">
            <polygon
              points="476,120 476,208 566,164"
              className={guidedHighlight === 'follower' ? 'opamp-body is-highlighted' : 'opamp-body'}
            />
            <text x="488" y="154" className="opamp-sign">
              +
            </text>
            <text x="488" y="185" className="opamp-sign">
              −
            </text>
            <text x="514" y="169" textAnchor="middle" className="opamp-caption">
              ×1
            </text>
            <text x="520" y="114" textAnchor="middle" className="opamp-subtitle">
              Ideal Follower
            </text>
          </g>

          {/* Vin Terminal */}
          <g className="terminal-node" data-node-id="VIN">
            <circle cx="50" cy="148" r="6" className="terminal-circle" />
            <text x="50" y="128" textAnchor="middle" className="node-label">
              {displayNodeLabel('VIN')}
            </text>
            <text x="50" y="176" textAnchor="middle" className="terminal-sublabel">
              {catalog.input_voltage_rms_v.toFixed(1)} V RMS
            </text>
          </g>

          {/* Node B (distinct, unprobed internal node) */}
          <g className="internal-node" data-node-id="B">
            <circle cx="428" cy="148" r="5" className="internal-dot" />
            <text x="428" y="132" textAnchor="middle" className="node-label muted-node">
              {displayNodeLabel('B')}
            </text>
          </g>

          {/* Vout output terminal marker */}
          <g className="terminal-node">
            <circle cx="660" cy="164" r="5" className="terminal-circle" />
            <text x="660" y="144" textAnchor="middle" className="node-label">
              {displayNodeLabel('VOUT')}
            </text>
          </g>

          {renderProbeNode('A', 236, 148, 36)}
          {renderProbeNode('VOUT', 616, 164, 34)}

          <text x="540" y="256" textAnchor="middle" className="diagram-footnote">
            Follower feedback (Vout → −)
          </text>
        </svg>
      </div>

      <div className="spec-strip" aria-label="Nominal circuit specification">
        <div className="spec-item">
          <span className="spec-label">Natural freq (f₀)</span>
          <span className="spec-value">{formatFrequencyHz(catalog.natural_frequency_hz)}</span>
        </div>
        <div className="spec-item">
          <span className="spec-label">Half-power (−3 dB)</span>
          <span className="spec-value">{formatFrequencyHz(catalog.cutoff_frequency_hz)}</span>
        </div>
        <div className="spec-item">
          <span className="spec-label">Quality factor (Q)</span>
          <span className="spec-value">{catalog.quality_factor.toFixed(1)}</span>
        </div>
        <div className="spec-item">
          <span className="spec-label">Excitation</span>
          <span className="spec-value">{catalog.input_voltage_rms_v.toFixed(1)} V RMS</span>
        </div>
        <div className="spec-item">
          <span className="spec-label">Noise σ</span>
          <span className="spec-value">{(catalog.noise_sigma_v * 1000).toFixed(0)} mV</span>
        </div>
      </div>
    </section>
  );
}
