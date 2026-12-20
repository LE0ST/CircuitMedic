import type { CatalogResponse, HypothesisId, SessionState } from '../types/api';
import { formatStatusLabel } from '../utils/format';

export interface DecisionPanelProps {
  catalog: CatalogResponse;
  session: SessionState;
  selectedHypothesis: HypothesisId;
  onSelectHypothesis: (id: HypothesisId) => void;
  onDiagnose: () => void;
  onAbstain: () => void;
  onNewSession: () => void;
  isSubmitting: boolean;
}

export function DecisionPanel({
  catalog,
  session,
  selectedHypothesis,
  onSelectHypothesis,
  onDiagnose,
  onAbstain,
  onNewSession,
  isSubmitting,
}: DecisionPanelProps) {
  const isFinished = session.status === 'diagnosed' || session.status === 'abstained';
  const isReady = session.status === 'ready';
  const isInsufficient = session.status === 'insufficient_evidence';

  if (isFinished && session.outcome) {
    const outcome = session.outcome;
    const trueLabel =
      catalog.hypotheses.find((h) => h.id === outcome.true_hypothesis_id)?.label ??
      outcome.true_hypothesis_id;
    const selectedLabel = outcome.selected_hypothesis_id
      ? (catalog.hypotheses.find((h) => h.id === outcome.selected_hypothesis_id)?.label ??
        outcome.selected_hypothesis_id)
      : null;

    let verdictLabel = 'Abstained';
    let verdictClass = 'badge-ambiguous';
    if (outcome.is_correct === true) {
      verdictLabel = '✓ Correct Diagnosis';
      verdictClass = 'badge-ready';
    } else if (outcome.is_correct === false) {
      verdictLabel = '✗ Incorrect Diagnosis';
      verdictClass = 'badge-negative';
    }

    return (
      <section className="card outcome-card" aria-labelledby="decision-heading" data-testid="outcome-panel">
        <div className="card-header">
          <h2 id="decision-heading" className="card-title">
            Session Outcome
          </h2>
          <span className={`badge ${verdictClass}`}>{verdictLabel}</span>
        </div>

        <dl className="outcome-grid">
          <div>
            <dt>Ground Truth</dt>
            <dd>
              <strong className="mono">{outcome.true_hypothesis_id}</strong> — {trueLabel}
            </dd>
          </div>
          <div>
            <dt>Your Decision</dt>
            <dd>
              {outcome.selected_hypothesis_id ? (
                <>
                  <strong className="mono">{outcome.selected_hypothesis_id}</strong> — {selectedLabel}
                </>
              ) : (
                <span>Abstained (no hypothesis selected)</span>
              )}
            </dd>
          </div>
          <div>
            <dt>Evidence Sufficient?</dt>
            <dd>{outcome.evidence_sufficient ? 'Yes (reached ready status)' : 'No (decided before ready)'}</dd>
          </div>
        </dl>

        <p className="outcome-explanation">{outcome.explanation}</p>

        <button type="button" className="btn btn-primary" onClick={onNewSession} disabled={isSubmitting}>
          Start New Session
        </button>
      </section>
    );
  }

  return (
    <section className="card" aria-labelledby="decision-heading">
      <div className="card-header">
        <div>
          <h2 id="decision-heading" className="card-title">
            Final Decision
          </h2>
          <p className="card-subtitle">
            Submit a fault diagnosis or abstain when available evidence is insufficient.
          </p>
        </div>
      </div>

      {!isReady && (
        <div
          className={`warning-banner ${isInsufficient ? 'warning-insufficient' : 'warning-premature'}`}
          role="note"
          data-testid="premature-warning"
        >
          <strong>⚠ {isInsufficient ? 'Insufficient evidence:' : 'Premature diagnosis warning:'}</strong>{' '}
          {isInsufficient
            ? 'Server status is insufficient_evidence. Abstaining is recommended, or you may submit a warned manual diagnosis.'
            : `Server status is "${formatStatusLabel(session.status)}" (not ready). Diagnosing now is an early manual decision before the catalog threshold is reached.`}
        </div>
      )}

      <div className="decision-controls">
        <label htmlFor="hypothesis-select" className="control-label">
          Select hypothesis
        </label>
        <select
          id="hypothesis-select"
          className="select-input"
          value={selectedHypothesis}
          onChange={(e) => onSelectHypothesis(e.target.value as HypothesisId)}
          disabled={isSubmitting}
        >
          {catalog.hypotheses.map((h) => (
            <option key={h.id} value={h.id}>
              {h.id} — {h.label}
            </option>
          ))}
        </select>

        <div className="decision-buttons">
          <button
            type="button"
            className={`btn ${isReady ? 'btn-primary' : 'btn-secondary'}`}
            disabled={isSubmitting}
            onClick={onDiagnose}
            data-testid="diagnose-btn"
          >
            {isSubmitting ? 'Submitting…' : 'Submit Diagnosis'}
          </button>

          <button
            type="button"
            className={`btn ${isInsufficient ? 'btn-primary' : 'btn-outline'}`}
            disabled={isSubmitting}
            onClick={onAbstain}
            data-testid="abstain-btn"
          >
            Abstain (Insufficient Evidence)
          </button>
        </div>
      </div>
    </section>
  );
}
