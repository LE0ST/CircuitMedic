import type {
  CatalogResponse,
  MeasurementId,
  MeasurementRecord,
  Recommendation,
  SessionState,
} from '../types/api';
import {
  displayNodeLabel,
  formatBits,
  formatFrequencyHz,
  formatVoltageV,
} from '../utils/format';

// Reserved extension point for Codex's upcoming measurement-options endpoint.
// Never invent per-action EIG utilities in TypeScript.
export interface MeasurementOptionExtension {
  measurement_id: MeasurementId;
  expected_information_bits: number;
  cost: number;
  information_per_cost: number;
}

export interface MeasurementOptionsListProps {
  catalog: CatalogResponse;
  session: SessionState;
  onMeasure: (id: MeasurementId) => void;
  isSubmitting: boolean;
  showRecommendationHighlight?: boolean;
  recommendationOverride?: Recommendation | null;
  // Optional future server-computed list; omitted until Codex ships the endpoint.
  serverMeasurementOptions?: MeasurementOptionExtension[] | null;
  allowedMeasurementIds?: MeasurementId[];
  compactLabels?: boolean;
}

function formatPhysicalMeasurementLabel(node: 'VOUT' | 'A', freqHz: number): string {
  const nodeName = node === 'A' ? 'Internal node A (TP-A)' : 'Output (TP-OUT)';
  const freqLabel =
    freqHz >= 1000
      ? `${(freqHz / 1000).toFixed(freqHz % 1000 === 0 ? 0 : 2)} kHz`
      : `${Math.round(freqHz)} Hz`;
  return `${nodeName} · ${freqLabel}`;
}

export function MeasurementOptionsList({
  catalog,
  session,
  onMeasure,
  isSubmitting,
  showRecommendationHighlight = true,
  recommendationOverride,
  serverMeasurementOptions = null,
  allowedMeasurementIds,
  compactLabels = false,
}: MeasurementOptionsListProps) {
  const isFinished = session.status === 'diagnosed' || session.status === 'abstained';
  const rec =
    recommendationOverride !== undefined ? recommendationOverride : session.recommendation;

  const historyById = new Map<MeasurementId, MeasurementRecord>();
  for (const h of session.history) {
    historyById.set(h.measurement_id, h);
  }

  const optionsById = new Map<MeasurementId, MeasurementOptionExtension>();
  if (serverMeasurementOptions) {
    for (const opt of serverMeasurementOptions) {
      optionsById.set(opt.measurement_id, opt);
    }
  }

  const rows = allowedMeasurementIds
    ? catalog.measurements.filter(
        (m) => allowedMeasurementIds.includes(m.id) || historyById.has(m.id),
      )
    : catalog.measurements;

  return (
    <div className="meas-grid" role="group" aria-label="Available circuit measurements">
      {rows.map((def) => {
        const record = historyById.get(def.id);
        const isUsed = Boolean(record);
        const isAvailable = session.available_measurements.includes(def.id);
        const isAffordable = def.cost <= session.budget_remaining;
        const canClick = !isFinished && !isSubmitting && isAvailable && !isUsed && isAffordable;
        const isRec = showRecommendationHighlight && rec?.measurement_id === def.id && canClick;
        const ext = optionsById.get(def.id);
        const isNeg = record ? record.value_v < 0 : false;

        return (
          <button
            key={def.id}
            type="button"
            className={`meas-btn ${isUsed ? 'is-done' : ''} ${isRec ? 'is-rec' : ''} ${isNeg ? 'is-neg' : ''}`}
            disabled={!canClick}
            onClick={() => onMeasure(def.id)}
            data-measurement-id={def.id}
            aria-label={`${def.id}: ${displayNodeLabel(def.node)} at ${formatFrequencyHz(def.frequency_hz)}, ${def.cost} ${def.cost === 1 ? 'credit' : 'credits'}${isUsed && record ? `, recorded ${formatVoltageV(record.value_v)}` : ''}${isRec ? ', recommended' : ''}`}
          >
            <div className="meas-left">
              <span className="meas-label">
                {compactLabels
                  ? `${def.node === 'A' ? 'Node A' : 'Output'} · ${
                      def.frequency_hz >= 1000
                        ? `${(def.frequency_hz / 1000).toFixed(def.frequency_hz % 1000 === 0 ? 0 : 2)} kHz`
                        : `${Math.round(def.frequency_hz)} Hz`
                    }`
                  : formatPhysicalMeasurementLabel(def.node, def.frequency_hz)}
              </span>
              <span className="meas-sub mono">
                {def.id}
                {isRec ? ' · Recommended' : ''}
                {!isUsed && !isAffordable ? ' · Not enough credits' : ''}
                {!isUsed && isAffordable && !isAvailable && !isFinished ? ' · Unavailable now' : ''}
                {ext ? ` · ${formatBits(ext.information_per_cost)} / cr (exp.)` : ''}
              </span>
            </div>
            <span className="meas-right">
              {isUsed && record && (
                <span className={`meas-val mono ${isNeg ? 'is-negative' : ''}`}>
                  {formatVoltageV(record.value_v)}
                </span>
              )}
              <span className="credit-badge mono">
                {def.cost} {def.cost === 1 ? 'cr' : 'cr'}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
