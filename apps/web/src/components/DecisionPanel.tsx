import type { CatalogResponse, HypothesisId, SessionState } from '../types/api';
import { formatStatusLabel } from '../utils/format';
import {
  HYPOTHESIS_PHYSICAL_SUMMARY,
  HYPOTHESIS_TO_COMPONENT,
} from '../workbench3d/sceneTypes';

export interface DecisionPanelProps {
  catalog: CatalogResponse;
  session: SessionState;
  selectedHypothesis: HypothesisId | null;
  stagedBoardHypothesis?: HypothesisId | null;
  onSelectHypothesis: (id: HypothesisId) => void;
  onDiagnose: () => void;
  onConfirmBoardDiagnose?: () => void;
  onCancelBoardSelection?: () => void;
  onAbstain: () => void;
  onNewSession: () => void;
  isSubmitting: boolean;
}

export function DecisionPanel({
  catalog,
  session,
  selectedHypothesis,
  stagedBoardHypothesis = null,
  onSelectHypothesis,
  onDiagnose,
  onConfirmBoardDiagnose,
  onCancelBoardSelection,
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
    const physical = HYPOTHESIS_PHYSICAL_SUMMARY[outcome.true_hypothesis_id];
    const creditsUsed = session.budget_initial - session.budget_remaining;

    let verdictLabel = 'Abstained';
    let verdictClass = 'badge-ambiguous';
    let cardStateClass = 'outcome-abstained';
    if (outcome.is_correct === true) {
      verdictLabel = '✓ Correct Diagnosis';
      verdictClass = 'badge-ready';
      cardStateClass = 'outcome-correct';
    } else if (outcome.is_correct === false) {
      verdictLabel = '✗ Incorrect Diagnosis';
      verdictClass = 'badge-negative';
      cardStateClass = 'outcome-incorrect';
    }

    return (
      <section
        className={`card card-compact outcome-card ${cardStateClass}`}
        aria-labelledby="decision-heading"
        data-testid="outcome-panel"
      >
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
                  <strong className="mono">{outcome.selected_hypothesis_id}</strong> —{' '}
                  {selectedLabel}
                </>
              ) : (
                <span>Abstained (no hypothesis selected)</span>
              )}
            </dd>
          </div>
          <div>
            <dt>Evidence Sufficient?</dt>
            <dd>{outcome.evidence_sufficient ? 'Yes (ready)' : 'No (early)'}</dd>
          </div>
          <div>
            <dt>Budget Used</dt>
            <dd className="mono">
              {creditsUsed} / {session.budget_initial} cr
            </dd>
          </div>
        </dl>

        <div className="outcome-comparison">
          <div className="outcome-cmp-title">{physical.partName}</div>
          <div className="outcome-cmp-row">
            <span>Printed nominal:</span>
            <strong className="mono">{physical.nominalValue}</strong>
          </div>
          <div className="outcome-cmp-row">
            <span>Revealed actual:</span>
            <strong className="mono outcome-actual-val">{physical.actualValue}</strong>
          </div>
        </div>

        <p className="outcome-explanation">{outcome.explanation}</p>

        <button
          type="button"
          className="btn btn-primary btn-full"
          onClick={onNewSession}
          disabled={isSubmitting}
        >
          Start New Case
        </button>
      </section>
    );
  }

  const stagedLabel = stagedBoardHypothesis
    ? (catalog.hypotheses.find((h) => h.id === stagedBoardHypothesis)?.label ??
      stagedBoardHypothesis)
    : null;
  const stagedComp = stagedBoardHypothesis
    ? HYPOTHESIS_TO_COMPONENT[stagedBoardHypothesis]
    : undefined;
  const stagedPriorZero =
    stagedBoardHypothesis && session.mode === 'guided'
      ? session.posterior[stagedBoardHypothesis] === 0
      : false;

  return (
    <section className="card card-compact" aria-labelledby="decision-heading">
      <div className="card-header">
        <h2 id="decision-heading" className="card-title">
          Decision
        </h2>
        <span className="card-hint">or click part on PCB</span>
      </div>

      {stagedBoardHypothesis && (
        <div className="pcb-confirm-box" role="region" aria-label="Confirm board selection" data-testid="pcb-confirm-box">
          <div className="pcb-confirm-title">
            Selected on PCB: <strong>{stagedComp ?? stagedBoardHypothesis}</strong> →{' '}
            <span className="mono">{stagedBoardHypothesis}</span> ({stagedLabel})
          </div>
          {!isReady && (
            <div className="pcb-confirm-warn">
              {stagedPriorZero
                ? 'Prior probability is 0% in Guided mode.'
                : 'Evidence has not reached the diagnosis threshold yet.'}
            </div>
          )}
          <div className="pcb-confirm-actions">
            <button
              type="button"
              className="btn btn-primary btn-xs"
              disabled={isSubmitting}
              onClick={onConfirmBoardDiagnose ?? onDiagnose}
              data-testid="confirm-pcb-diagnose-btn"
            >
              Confirm {stagedBoardHypothesis}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-xs"
              disabled={isSubmitting}
              onClick={onCancelBoardSelection}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {!isReady && (
        <div
          className={`warning-banner warning-tight ${isInsufficient ? 'warning-insufficient' : 'warning-premature'}`}
          role="note"
          data-testid="premature-warning"
        >
          <strong>⚠ {isInsufficient ? 'Insufficient evidence:' : 'Early decision:'}</strong>{' '}
          {isInsufficient
            ? 'Abstaining is recommended, or submit a warned manual diagnosis.'
            : `Status is "${formatStatusLabel(session.status)}" (below threshold).`}
        </div>
      )}

      <div className="decision-controls">
        <label htmlFor="hypothesis-select" className="sr-only">
          Select hypothesis
        </label>
        <select
          id="hypothesis-select"
          className="select-input select-sm"
          value={selectedHypothesis ?? ''}
          onChange={(e) => onSelectHypothesis(e.target.value as HypothesisId)}
          disabled={isSubmitting}
        >
          <option value="" disabled>Select your diagnosis</option>
          {catalog.hypotheses.map((h) => (
            <option key={h.id} value={h.id}>
              {h.id} — {h.label}
            </option>
          ))}
        </select>

        <div className="decision-buttons">
          <button
            type="button"
            className={`btn btn-sm ${isReady ? 'btn-primary' : 'btn-secondary'}`}
            disabled={isSubmitting || !selectedHypothesis}
            onClick={onDiagnose}
            data-testid="diagnose-btn"
          >
            {isSubmitting ? 'Submitting…' : 'Submit Diagnosis'}
          </button>

          <button
            type="button"
            className={`btn btn-sm ${isInsufficient ? 'btn-primary' : 'btn-outline'}`}
            disabled={isSubmitting}
            onClick={onAbstain}
            data-testid="abstain-btn"
          >
            Abstain
          </button>
        </div>
      </div>
    </section>
  );
}
