// LicenseRef-MITNC-1.1
import type {
  CatalogResponse,
  MeasurementId,
  MeasurementRecord,
  Recommendation,
  SessionState,
} from '../types/api';
import type {
  MeasurementOption,
  MeasurementOptionsStatus,
} from '../types/education';
import {
  formatBits,
  formatExpectedPerCredit,
  formatMeasurementLabel,
  formatVoltageV,
} from '../utils/format';

export interface MeasurementOptionsListProps {
  catalog: CatalogResponse;
  session: SessionState;
  onMeasure: (id: MeasurementId) => void;
  isSubmitting: boolean;
  showRecommendationHighlight?: boolean;
  recommendationOverride?: Recommendation | null;
  serverMeasurementOptions?: MeasurementOption[] | null;
  measurementOptionsStatus?: MeasurementOptionsStatus;
  allowedMeasurementIds?: MeasurementId[];
  compactLabels?: boolean;
  showTechnicalMetrics?: boolean;
}

export function MeasurementOptionsList({
  catalog,
  session,
  onMeasure,
  isSubmitting,
  showRecommendationHighlight = true,
  recommendationOverride,
  serverMeasurementOptions = null,
  measurementOptionsStatus = 'idle',
  allowedMeasurementIds,
  showTechnicalMetrics = false,
}: MeasurementOptionsListProps) {
  const isFinished = session.status === 'diagnosed' || session.status === 'abstained';
  const rec =
    recommendationOverride !== undefined ? recommendationOverride : session.recommendation;

  const historyById = new Map<MeasurementId, MeasurementRecord>();
  for (const h of session.history) {
    historyById.set(h.measurement_id, h);
  }

  const optionsById = new Map<MeasurementId, MeasurementOption>();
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
    <div className="meas-list-wrap">
      <div className="meas-grid" role="group" aria-label="Available circuit measurements">
        {rows.map((def) => {
          const record = historyById.get(def.id);
          const isUsed = Boolean(record);
          const isAvailable = session.available_measurements.includes(def.id);
          const isAffordable = def.cost <= session.budget_remaining;
          const canClick = !isFinished && !isSubmitting && isAvailable && !isUsed && isAffordable;
          const isRec = showRecommendationHighlight && rec?.measurement_id === def.id && canClick;
          const ext =
            showTechnicalMetrics && !isUsed && !isFinished ? optionsById.get(def.id) : undefined;
          const isNeg = record ? record.value_v < 0 : false;
          const label = formatMeasurementLabel(def.node, def.frequency_hz);

          const statusParts: string[] = [];
          if (showTechnicalMetrics) statusParts.push(def.id);
          if (isRec) statusParts.push('Recommended');
          if (!isUsed && !isAffordable) statusParts.push('Not enough credits');
          if (!isUsed && isAffordable && !isAvailable && !isFinished) {
            statusParts.push('Unavailable now');
          }

          return (
            <button
              key={def.id}
              type="button"
              className={`meas-btn ${isUsed ? 'is-done' : ''} ${isRec ? 'is-rec' : ''} ${isNeg ? 'is-neg' : ''}`}
              disabled={!canClick}
              onClick={() => onMeasure(def.id)}
              data-measurement-id={def.id}
              aria-label={`${label}, ${def.cost} ${def.cost === 1 ? 'credit' : 'credits'}${isUsed && record ? `, recorded ${formatVoltageV(record.value_v)}` : ''}${isRec ? ', recommended' : ''}${ext ? `, expected ${formatBits(ext.expected_information_bits)}, ${formatExpectedPerCredit(ext.information_per_cost)}` : ''}`}
            >
              <div className="meas-left">
                <span className="meas-label">{label}</span>
                {(statusParts.length > 0 || ext) && (
                  <span className={`meas-sub ${showTechnicalMetrics ? 'mono' : ''}`}>
                    {statusParts.join(' · ')}
                    {ext && (
                      <span
                        className="meas-utility"
                        data-testid={`meas-option-utility-${def.id}`}
                      >
                        {statusParts.length > 0 ? ' · ' : ''}Expected:{' '}
                        {formatBits(ext.expected_information_bits)} ·{' '}
                        {formatExpectedPerCredit(ext.information_per_cost)}
                      </span>
                    )}
                  </span>
                )}
              </div>
              <span className="meas-right">
                {isUsed && record && (
                  <span className={`meas-val mono ${isNeg ? 'is-negative' : ''}`}>
                    {formatVoltageV(record.value_v)}
                  </span>
                )}
                <span className="credit-badge mono">{def.cost} cr</span>
              </span>
            </button>
          );
        })}
      </div>

      {showTechnicalMetrics && measurementOptionsStatus === 'unavailable' && !isFinished && (
        <p
          className="meas-options-note"
          role="status"
          data-testid="measurement-options-unavailable"
        >
          Expected measurement utilities are currently unavailable from the server. You can still
          take any available measurement above.
        </p>
      )}
    </div>
  );
}
