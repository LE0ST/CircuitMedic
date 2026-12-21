import { useState } from 'react';
import type { MeasurementRecord } from '../types/api';
import {
  displayNodeLabel,
  formatFrequencyHz,
  formatVoltageV,
  NEGATIVE_ESTIMATE_WARNING,
} from '../utils/format';

export interface HistoryTableProps {
  history: MeasurementRecord[];
}

export function HistoryTable({ history }: HistoryTableProps) {
  const [expanded, setExpanded] = useState(true);
  const hasNegative = history.some((record) => record.value_v < 0);
  const showBody = expanded || hasNegative;

  return (
    <section className="card card-compact" aria-labelledby="history-heading">
      <div className="card-header history-header">
        <h2 id="history-heading" className="card-title">
          History <span className="mono muted-count">({history.length})</span>
        </h2>
        {history.length > 0 && !hasNegative && (
          <button
            type="button"
            className="text-toggle-btn"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={showBody}
          >
            {showBody ? 'Hide' : 'Show'}
          </button>
        )}
      </div>

      {hasNegative && (
        <div
          className="warning-banner warning-negative warning-tight"
          role="alert"
          data-testid="negative-warning"
        >
          <strong>⚠ Negative estimate:</strong> {NEGATIVE_ESTIMATE_WARNING}
        </div>
      )}

      {showBody &&
        (history.length === 0 ? (
          <p className="empty-state">No readings yet. Select a measurement above.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">ID</th>
                  <th scope="col">Node</th>
                  <th scope="col">Freq</th>
                  <th scope="col">Cost</th>
                  <th scope="col">RMS V</th>
                </tr>
              </thead>
              <tbody>
                {history.map((record) => {
                  const isNegative = record.value_v < 0;
                  return (
                    <tr
                      key={`${record.step}-${record.measurement_id}`}
                      className={isNegative ? 'row-negative' : undefined}
                    >
                      <td className="mono">
                        <strong>{record.measurement_id}</strong>
                      </td>
                      <td>{displayNodeLabel(record.node)}</td>
                      <td className="mono">{formatFrequencyHz(record.frequency_hz)}</td>
                      <td className="mono">{record.cost}c</td>
                      <td className="mono" title={`Raw signed value: ${record.value_v} V`}>
                        <span className={isNegative ? 'value-negative' : undefined}>
                          {formatVoltageV(record.value_v)}
                        </span>
                        {isNegative && (
                          <span className="badge badge-negative inline-badge">⚠ Neg</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
    </section>
  );
}
