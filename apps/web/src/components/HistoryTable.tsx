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
  const hasNegative = history.some((record) => record.value_v < 0);

  return (
    <section className="card" aria-labelledby="history-heading">
      <div className="card-header">
        <div>
          <h2 id="history-heading" className="card-title">
            Measurement History
          </h2>
          <p className="card-subtitle">
            Signed noisy RMS voltage estimates returned by the server (unclipped).
          </p>
        </div>
      </div>

      {hasNegative && (
        <div className="warning-banner warning-negative" role="alert" data-testid="negative-warning">
          <strong>⚠ Negative estimate detected:</strong> {NEGATIVE_ESTIMATE_WARNING}
        </div>
      )}

      {history.length === 0 ? (
        <p className="empty-state">No measurements recorded yet. Run a probe to begin.</p>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Step</th>
                <th scope="col">Action</th>
                <th scope="col">Node</th>
                <th scope="col">Frequency</th>
                <th scope="col">Cost</th>
                <th scope="col">Voltage Estimate</th>
              </tr>
            </thead>
            <tbody>
              {history.map((record) => {
                const isNegative = record.value_v < 0;
                return (
                  <tr key={`${record.step}-${record.measurement_id}`} className={isNegative ? 'row-negative' : undefined}>
                    <td className="mono">{record.step}</td>
                    <td className="mono">
                      <strong>{record.measurement_id}</strong>
                    </td>
                    <td>{displayNodeLabel(record.node)}</td>
                    <td className="mono">{formatFrequencyHz(record.frequency_hz)}</td>
                    <td>{record.cost} cr</td>
                    <td className="mono" title={`Raw signed value: ${record.value_v} V`}>
                      <span className={isNegative ? 'value-negative' : undefined}>
                        {formatVoltageV(record.value_v)}
                      </span>
                      {isNegative && (
                        <span className="badge badge-negative inline-badge">⚠ Negative estimate</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
