// LicenseRef-MITNC-1.0
import { useState } from 'react';
import type { CatalogResponse, HypothesisId, SessionState } from '../types/api';
import {
  formatBits,
  formatHypothesisLabel,
  formatHypothesisShort,
  formatOutcomeExplanationPlain,
  formatStatusLabel,
} from '../utils/format';
import {
  HYPOTHESIS_PHYSICAL_SUMMARY,
  HYPOTHESIS_TO_COMPONENT,
} from '../workbench3d/sceneTypes';

export interface DecisionPanelProps {
  catalog: CatalogResponse;
  session: SessionState;
  selectedHypothesis: HypothesisId | null;
  stagedBoardHypothesis?: HypothesisId | null;
  onSelectHypothesis: (id: HypothesisId | null) => void;
  onDiagnose: (overrideId?: HypothesisId) => void;
  onConfirmBoardDiagnose?: () => void;
  onCancelBoardSelection?: () => void;
  onAbstain: () => void;
  onNewSession: () => void;
  isSubmitting: boolean;
  requireConfirmStep?: boolean;
  showEntropyInDetails?: boolean;
  hintsUsed?: number;
  predictionSummary?: string | null;
  hidePrematureStatusText?: boolean;
  connectionModeLabel?: string;
}

function BandStrip({ bands }: { bands: Array<{ color: string; name: string }> }) {
  return (
    <div className="band-strip" aria-label={bands.map((b) => b.name).join(' ')}>
      {bands.map((b) => (
        <span
          key={b.name}
          className="band-chip"
          style={{ background: b.color }}
          title={b.name}
        />
      ))}
    </div>
  );
}

const RESISTOR_NOMINAL_BANDS = [
  { color: '#6f3e1d', name: 'Brown' },
  { color: '#161618', name: 'Black' },
  { color: '#de6d14', name: 'Orange' },
  { color: '#c9a13b', name: 'Gold' },
];

const RESISTOR_DOUBLED_BANDS = [
  { color: '#c92525', name: 'Red' },
  { color: '#161618', name: 'Black' },
  { color: '#de6d14', name: 'Orange' },
  { color: '#c9a13b', name: 'Gold' },
];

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
  requireConfirmStep = false,
  hintsUsed,
  predictionSummary = null,
  hidePrematureStatusText = false,
  connectionModeLabel,
}: DecisionPanelProps) {
  const [confirming, setConfirming] = useState(false);

  const isFinished = session.status === 'diagnosed' || session.status === 'abstained';
  const isReady = session.status === 'ready';
  const isInsufficient = session.status === 'insufficient_evidence';

  if (isFinished && session.outcome) {
    const outcome = session.outcome;
    const trueLabel = formatHypothesisLabel(outcome.true_hypothesis_id);
    const trueShort = formatHypothesisShort(outcome.true_hypothesis_id);
    const selectedLabel = outcome.selected_hypothesis_id
      ? formatHypothesisLabel(outcome.selected_hypothesis_id)
      : null;
    const selectedShort = outcome.selected_hypothesis_id
      ? formatHypothesisShort(outcome.selected_hypothesis_id)
      : null;
    const physical = HYPOTHESIS_PHYSICAL_SUMMARY[outcome.true_hypothesis_id];
    const creditsUsed = session.budget_initial - session.budget_remaining;
    const isResistorFault =
      outcome.true_hypothesis_id === 'H1' || outcome.true_hypothesis_id === 'H2';

    let verdictTitle = 'Abstained';
    let verdictClass = 'card-investigate';
    if (outcome.selected_hypothesis_id === null) {
      verdictTitle = 'Abstained';
      verdictClass = 'card-investigate';
    } else if (!outcome.evidence_sufficient) {
      verdictTitle = outcome.is_correct ? 'Early Diagnosis (Correct)' : 'Early Diagnosis';
      verdictClass = 'card-warn';
    } else if (outcome.is_correct === true) {
      verdictTitle = 'Correct Diagnosis';
      verdictClass = 'card-ok';
    } else if (outcome.is_correct === false) {
      verdictTitle = 'Incorrect Diagnosis';
      verdictClass = 'card-danger';
    }

    return (
      <section
        className="outcome-wrap"
        aria-labelledby="decision-heading"
        data-testid="outcome-panel"
      >
        <div className={`verdict-banner ${verdictClass}`}>
          <h2 id="decision-heading">{verdictTitle}</h2>
          <p>{formatOutcomeExplanationPlain(outcome)}</p>
        </div>

        <div className="summary-grid">
          <div className="stat-tile">
            <div className="stat-label">Ground truth</div>
            <div className="stat-val">{trueShort}</div>
            <div className="stat-sub">{trueLabel}</div>
          </div>

          <div className="stat-tile">
            <div className="stat-label">Your decision</div>
            <div className="stat-val">{selectedShort ?? 'Abstained'}</div>
            <div className="stat-sub">{selectedLabel ?? 'No hypothesis selected'}</div>
          </div>

          <div className="stat-tile">
            <div className="stat-label">Printed nominal</div>
            <div className="stat-val mono">{physical.nominalValue.split(' (')[0]}</div>
            {isResistorFault && <BandStrip bands={RESISTOR_NOMINAL_BANDS} />}
          </div>

          <div className="stat-tile">
            <div className="stat-label">Revealed actual</div>
            <div className="stat-val mono" style={{ color: 'var(--accent)' }}>
              {physical.actualValue.split(' (')[0]}
            </div>
            {isResistorFault && <BandStrip bands={RESISTOR_DOUBLED_BANDS} />}
          </div>

          <div className="stat-tile">
            <div className="stat-label">Credits used</div>
            <div className="stat-val mono">
              {creditsUsed} / {session.budget_initial}
            </div>
          </div>

          <div className="stat-tile">
            <div className="stat-label">Evidence sufficient</div>
            <div className="stat-val">
              {outcome.evidence_sufficient ? 'Yes (≥ threshold)' : 'No (early / tied)'}
            </div>
          </div>
        </div>

        {predictionSummary && (
          <div className="confirm-inline">
            <div className="stat-label">Prediction check</div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>{predictionSummary}</div>
          </div>
        )}

        <details className="tech-details">
          <summary>Technical details</summary>
          <div className="tech-body">
            <dl>
              <dt>Measurements</dt>
              <dd>
                {session.history.length > 0
                  ? session.history
                      .map((h) => `${h.measurement_id} (${h.node}, ${h.value_v.toFixed(4)} V)`)
                      .join(' · ')
                  : 'None'}
              </dd>
              <dt>Outcome</dt>
              <dd>
                true={outcome.true_hypothesis_id}, selected=
                {outcome.selected_hypothesis_id ?? 'null'}, is_correct=
                {String(outcome.is_correct)}
              </dd>
              <dt>Server explanation</dt>
              <dd>{outcome.explanation}</dd>
              <dt>Entropy</dt>
              <dd>{formatBits(session.entropy_bits)}</dd>
              {typeof hintsUsed === 'number' && (
                <>
                  <dt>Hints used</dt>
                  <dd>{hintsUsed}</dd>
                </>
              )}
              {connectionModeLabel && (
                <>
                  <dt>Connection mode</dt>
                  <dd>{connectionModeLabel}</dd>
                </>
              )}
              <dt>Rounding note</dt>
              <dd>
                &gt;99% / &lt;1% reflect high confidence under the simplified nominal model, not
                absolute certainty on circuits with tolerances.
              </dd>
            </dl>
          </div>
        </details>

        <div className="panel-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={onNewSession}
            disabled={isSubmitting}
          >
            Start New Case
          </button>
        </div>
      </section>
    );
  }

  const activeChoice = selectedHypothesis ?? '';
  const selectedLabel = selectedHypothesis ? formatHypothesisLabel(selectedHypothesis) : null;
  const stagedLabel = stagedBoardHypothesis ? formatHypothesisLabel(stagedBoardHypothesis) : null;
  const stagedShort = stagedBoardHypothesis ? formatHypothesisShort(stagedBoardHypothesis) : null;
  const stagedComp = stagedBoardHypothesis
    ? HYPOTHESIS_TO_COMPONENT[stagedBoardHypothesis]
    : undefined;
  const stagedPriorZero =
    stagedBoardHypothesis && session.mode === 'guided'
      ? session.posterior[stagedBoardHypothesis] === 0
      : false;

  const handleSubmitClick = () => {
    if (!selectedHypothesis || isSubmitting) return;
    if (requireConfirmStep) {
      setConfirming(true);
    } else {
      onDiagnose(selectedHypothesis);
    }
  };

  return (
    <section className="card" aria-labelledby="decision-heading">
      <div className="card-title">
        <span id="decision-heading">Your Diagnosis</span>
        <span className="card-hint">or click part on PCB</span>
      </div>

      {stagedBoardHypothesis && (
        <div
          className="confirm-inline pcb-confirm-box"
          role="region"
          aria-label="Confirm board selection"
          data-testid="pcb-confirm-box"
        >
          <p style={{ margin: '0 0 6px', fontSize: 12.5 }}>
            Selected on PCB: <strong>{stagedComp ?? stagedShort}</strong> &rarr; {stagedLabel}
          </p>
          {!isReady && !hidePrematureStatusText && (
            <p style={{ margin: '0 0 8px', fontSize: 11.5, color: 'var(--warn)' }}>
              {stagedPriorZero
                ? 'This fault is excluded in the Guided Lesson.'
                : 'Evidence has not reached the target confidence yet.'}
            </p>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isSubmitting}
              onClick={onConfirmBoardDiagnose ?? (() => onDiagnose(stagedBoardHypothesis))}
              data-testid="confirm-pcb-diagnose-btn"
            >
              Confirm {stagedShort}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={isSubmitting}
              onClick={onCancelBoardSelection}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {!isReady && !hidePrematureStatusText && (
        <div
          className={`confirm-inline ${isInsufficient ? 'is-investigate' : 'is-warn'} warning-compact`}
          role="note"
          data-testid="premature-warning"
        >
          <strong>{isInsufficient ? 'Not enough evidence:' : 'Early decision:'}</strong>{' '}
          {isInsufficient
            ? 'Abstaining is recommended, or submit a warned manual diagnosis.'
            : `Status is "${formatStatusLabel(session.status)}" (below target confidence).`}
        </div>
      )}

      <label htmlFor="hypothesis-select" className="field-label">
        Select explanation
      </label>
      <select
        id="hypothesis-select"
        className="field-select"
        value={activeChoice}
        onChange={(e) => {
          const val = e.target.value;
          setConfirming(false);
          onSelectHypothesis(val ? (val as HypothesisId) : null);
        }}
        disabled={isSubmitting}
      >
        <option value="">Select your diagnosis</option>
        {catalog.hypotheses.map((h) => (
          <option key={h.id} value={h.id}>
            {formatHypothesisLabel(h.id)}
          </option>
        ))}
      </select>

      {!confirming ? (
        <div className="decision-buttons">
          <button
            type="button"
            className={`btn btn-sm ${isReady && !hidePrematureStatusText ? 'btn-primary' : ''}`}
            disabled={isSubmitting || !selectedHypothesis}
            onClick={handleSubmitClick}
            data-testid="diagnose-btn"
          >
            {isSubmitting ? 'Submitting…' : 'Submit Diagnosis'}
          </button>

          <button
            type="button"
            className={`btn btn-sm ${isInsufficient && !hidePrematureStatusText ? 'btn-primary' : 'btn-ghost'}`}
            disabled={isSubmitting}
            onClick={onAbstain}
            data-testid="abstain-btn"
          >
            Abstain
          </button>
        </div>
      ) : (
        <div className="confirm-inline" style={{ marginBottom: 0 }}>
          <p style={{ margin: '0 0 10px', fontSize: 13 }}>
            Confirm submission for <strong>{selectedLabel}</strong>?
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isSubmitting}
              onClick={() => {
                setConfirming(false);
                if (selectedHypothesis) onDiagnose(selectedHypothesis);
              }}
              data-testid="confirm-diagnosis-btn"
            >
              Confirm &amp; Reveal Board
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={isSubmitting}
              onClick={() => setConfirming(false)}
            >
              Change selection
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
