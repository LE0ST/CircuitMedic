import type { CatalogResponse, MeasurementId, NodeId, SessionState } from '../types/api';
import {
  displayNodeLabel,
  formatBits,
  formatFrequencyHz,
  formatReasonCodeLabel,
} from '../utils/format';

export interface MeasurementPanelProps {
  catalog: CatalogResponse;
  session: SessionState;
  selectedNode: NodeId | 'ALL';
  onFilterNode: (node: NodeId | 'ALL') => void;
  onMeasure: (measurementId: MeasurementId) => void;
  isSubmitting: boolean;
}

export function MeasurementPanel({
  catalog,
  session,
  selectedNode,
  onFilterNode,
  onMeasure,
  isSubmitting,
}: MeasurementPanelProps) {
  const usedIds = new Set(session.history.map((h) => h.measurement_id));
  const availableIds = new Set(session.available_measurements);
  const isFinished = session.status === 'diagnosed' || session.status === 'abstained';

  const filtered = catalog.measurements.filter((m) =>
    selectedNode === 'ALL' ? true : m.node === selectedNode,
  );

  const recommended = session.recommendation;
  const recommendedDef = recommended
    ? catalog.measurements.find((m) => m.id === recommended.measurement_id)
    : undefined;

  return (
    <section className="card" aria-labelledby="measurements-heading">
      <div className="card-header">
        <div>
          <h2 id="measurements-heading" className="card-title">
            AC Measurements
          </h2>
          <p className="card-subtitle">
            Select a probe node on the schematic or filter below to execute a catalog action.
          </p>
        </div>
        <div className="node-filter-tabs" role="tablist" aria-label="Filter measurements by node">
          <button
            type="button"
            role="tab"
            aria-selected={selectedNode === 'ALL'}
            className={`tab-pill ${selectedNode === 'ALL' ? 'is-active' : ''}`}
            onClick={() => onFilterNode('ALL')}
          >
            All (6)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={selectedNode === 'VOUT'}
            className={`tab-pill ${selectedNode === 'VOUT' ? 'is-active' : ''}`}
            onClick={() => onFilterNode('VOUT')}
          >
            Vout (1 cr)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={selectedNode === 'A'}
            className={`tab-pill ${selectedNode === 'A' ? 'is-active' : ''}`}
            onClick={() => onFilterNode('A')}
          >
            A (2 cr)
          </button>
        </div>
      </div>

      {recommended && recommendedDef && (
        <div className="recommendation-banner" role="note" aria-label="Active policy recommendation">
          <div className="rec-header">
            <span className="badge badge-rec">★ Recommended</span>
            <strong className="mono">
              {recommended.measurement_id} · {displayNodeLabel(recommendedDef.node)} @{' '}
              {formatFrequencyHz(recommendedDef.frequency_hz)}
            </strong>
          </div>
          <p className="rec-reason">{formatReasonCodeLabel(recommended.reason_code)}</p>
          <div className="rec-metrics mono">
            <span>EIG: {formatBits(recommended.expected_information_bits)}</span>
            <span>Cost: {recommended.cost} cr</span>
            <span>EIG/Cost: {recommended.information_per_cost.toFixed(3)} bits/cr</span>
          </div>
        </div>
      )}

      {!recommended && session.mode === 'guided' && session.revision === 0 && (
        <div className="prompt-banner" role="note">
          <span className="badge badge-prompt">Teaching Prompt</span>
          <span>
            M02 is enabled as the initial lesson step—not an optimal policy recommendation.
          </span>
        </div>
      )}

      <div className="measurement-list">
        {filtered.map((def) => {
          const isUsed = usedIds.has(def.id);
          const isAffordable = def.cost <= session.budget_remaining;
          const isAvailable = availableIds.has(def.id);
          const isRecommended = recommended?.measurement_id === def.id;
          const canClick = !isFinished && !isSubmitting && isAvailable && !isUsed && isAffordable;

          let statusLabel = 'Available';
          let statusClass = 'badge-available';
          if (isUsed) {
            statusLabel = 'Used';
            statusClass = 'badge-used';
          } else if (isFinished) {
            statusLabel = 'Locked';
            statusClass = 'badge-muted';
          } else if (!isAffordable) {
            statusLabel = 'Insufficient Budget';
            statusClass = 'badge-muted';
          } else if (!isAvailable) {
            statusLabel = 'Unavailable';
            statusClass = 'badge-muted';
          } else if (isRecommended) {
            statusLabel = '★ Recommended';
            statusClass = 'badge-rec';
          }

          return (
            <button
              key={def.id}
              type="button"
              className={`measurement-btn ${isRecommended && canClick ? 'is-recommended' : ''} ${isUsed ? 'is-used' : ''}`}
              disabled={!canClick}
              onClick={() => onMeasure(def.id)}
              data-measurement-id={def.id}
            >
              <div className="measurement-top">
                <span className="measurement-id mono">{def.id}</span>
                <span className={`badge ${statusClass}`}>{statusLabel}</span>
              </div>
              <div className="measurement-details">
                <span className="measurement-node">{displayNodeLabel(def.node)}</span>
                <span className="measurement-freq mono">{formatFrequencyHz(def.frequency_hz)}</span>
                <span className="measurement-cost">
                  {def.cost} {def.cost === 1 ? 'credit' : 'credits'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
