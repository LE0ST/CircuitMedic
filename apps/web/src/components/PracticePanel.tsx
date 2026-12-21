import { useState } from 'react';
import type {
  CatalogResponse,
  HypothesisId,
  MeasurementId,
  SessionState,
} from '../types/api';
import type {
  MeasurementOption,
  MeasurementOptionsStatus,
  NominalSignaturesResponse,
  NominalSignaturesStatus,
} from '../types/education';
import {
  displayNodeLabel,
  formatBits,
  formatExpectedPerCredit,
  formatFrequencyHz,
  formatReasonCodeLabel,
  formatStatusLabel,
  formatVoltageV,
} from '../utils/format';
import { CompareEvidence } from './CompareEvidence';
import { DecisionPanel } from './DecisionPanel';
import { HistoryTable } from './HistoryTable';
import { MeasurementOptionsList } from './MeasurementOptionsList';
import { PosteriorPanel } from './PosteriorPanel';

export interface PracticePanelProps {
  catalog: CatalogResponse;
  session: SessionState;
  nominalSignatures: NominalSignaturesResponse | null;
  nominalStatus: NominalSignaturesStatus;
  measurementOptions?: MeasurementOption[] | null;
  measurementOptionsStatus?: MeasurementOptionsStatus;
  selectedHypothesis: HypothesisId | null;
  stagedBoardHypothesis: HypothesisId | null;
  isSubmitting: boolean;
  isFixtureClient?: boolean;
  practiceScenario?: 'standard' | 'stress_negative_and_abstain';
  onScenarioChange?: (scenario: 'standard' | 'stress_negative_and_abstain') => void;
  onMeasure: (id: MeasurementId) => void;
  onSelectHypothesis: (id: HypothesisId | null) => void;
  onDiagnose: (overrideId?: HypothesisId) => void;
  onConfirmBoardDiagnose: () => void;
  onCancelBoardSelection: () => void;
  onAbstain: () => void;
  onNewSession: () => void;
}

export function PracticePanel({
  catalog,
  session,
  nominalSignatures,
  nominalStatus,
  measurementOptions = null,
  measurementOptionsStatus = 'idle',
  selectedHypothesis,
  stagedBoardHypothesis,
  isSubmitting,
  isFixtureClient = false,
  practiceScenario = 'standard',
  onScenarioChange,
  onMeasure,
  onSelectHypothesis,
  onDiagnose,
  onConfirmBoardDiagnose,
  onCancelBoardSelection,
  onAbstain,
  onNewSession,
}: PracticePanelProps) {
  const [showCompare, setShowCompare] = useState(false);

  const recommended = session.recommendation;
  const recDef = recommended
    ? catalog.measurements.find((m) => m.id === recommended.measurement_id) ?? null
    : null;
  const lastRecord = session.history[session.history.length - 1] ?? null;

  return (
    <div className="practice-panel">
      <p className="panel-eyebrow">Independent Lab &middot; Free Practice</p>
      <h1 className="panel-title">Probe anywhere on the board</h1>
      <p className="panel-lead">
        All five hypotheses (H0–H4) start with equal prior probability. Combine output and internal
        node A measurements within your budget.
      </p>

      {isFixtureClient && onScenarioChange && (
        <div className="card card-surface">
          <label className="field-label" htmlFor="fixture-scenario-select">
            Fixture Scenario (dev)
          </label>
          <select
            id="fixture-scenario-select"
            className="field-select"
            style={{ marginBottom: 0 }}
            value={practiceScenario}
            onChange={(e) =>
              onScenarioChange(e.target.value as 'standard' | 'stress_negative_and_abstain')
            }
            disabled={isSubmitting}
          >
            <option value="standard">Standard (H0–H4)</option>
            <option value="stress_negative_and_abstain">
              Stress: CM-03 negative &amp; abstain
            </option>
          </select>
        </div>
      )}

      <div className="practice-meters">
        <span className="credit-badge mono" data-testid="budget-display">
          {session.budget_remaining} / {session.budget_initial} credits
        </span>
        <span className="credit-badge" data-testid="session-status">
          {formatStatusLabel(session.status)}
        </span>
        <span className="credit-badge mono" data-testid="entropy-display">
          H = {formatBits(session.entropy_bits)}
        </span>
        <button
          type="button"
          className="btn btn-sm btn-ghost btn-reset-lab"
          onClick={onNewSession}
          disabled={isSubmitting}
        >
          Reset lab
        </button>
      </div>

      {lastRecord && (
        <div className={`reading-box ${lastRecord.value_v < 0 ? 'is-negative' : ''}`}>
          <div className="reading-meta">
            {displayNodeLabel(lastRecord.node)} &middot; {formatFrequencyHz(lastRecord.frequency_hz)}
          </div>
          <div className="reading-val">{formatVoltageV(lastRecord.value_v)}</div>
        </div>
      )}

      {session.ambiguity_groups.length > 0 && (
        <div className="card card-investigate" data-testid="ambiguity-callout">
          <div className="card-title">Nominal equivalence active</div>
          <p style={{ margin: 0, fontSize: 12.5 }}>
            <strong>Tied under nominal model:</strong>{' '}
            {session.ambiguity_groups.map((g) => g.join(' / ')).join('; ')}.{' '}
            {session.status === 'insufficient_evidence'
              ? 'Unresolved despite insufficient evidence.'
              : 'Measure a node that separates these hypotheses.'}
          </p>
        </div>
      )}

      {recommended && recDef && (
        <div className="card card-investigate">
          <div className="card-title">
            Assistant suggestion
            <span className="pill pill-investigate mono">
              {formatExpectedPerCredit(recommended.information_per_cost)} (exp.)
            </span>
          </div>
          <p style={{ margin: '0 0 4px', fontSize: 12.5, fontWeight: 700 }}>
            {recDef.id}: {displayNodeLabel(recDef.node)} @ {formatFrequencyHz(recDef.frequency_hz)}{' '}
            ({recDef.cost} cr)
          </p>
          <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--ink-muted)' }}>
            {formatReasonCodeLabel(recommended.reason_code)} &middot; expected information gain{' '}
            <span className="mono">{formatBits(recommended.expected_information_bits)}</span>.
          </p>
          <button
            type="button"
            className="btn btn-sm btn-investigate"
            disabled={
              isSubmitting ||
              session.status === 'diagnosed' ||
              session.status === 'abstained'
            }
            onClick={() => onMeasure(recommended.measurement_id)}
          >
            Measure {recommended.measurement_id}
          </button>
        </div>
      )}

      <div className="card">
        <div className="card-title">Available measurements</div>
        <p className="card-subtitle" style={{ marginBottom: 8 }}>
          Expected bits and bits / credit are pre-measurement expectations from the server, not
          information already obtained.
        </p>
        <MeasurementOptionsList
          catalog={catalog}
          session={session}
          onMeasure={onMeasure}
          isSubmitting={isSubmitting}
          showRecommendationHighlight
          serverMeasurementOptions={measurementOptions}
          measurementOptionsStatus={measurementOptionsStatus}
        />
      </div>

      <PosteriorPanel catalog={catalog} session={session} />

      <div style={{ marginBottom: 12 }}>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setShowCompare((v) => !v)}
          aria-expanded={showCompare}
          data-testid="toggle-practice-compare"
        >
          {showCompare ? 'Hide nominal comparison' : 'Compare against nominal predictions'}
        </button>
      </div>

      {showCompare && (
        <CompareEvidence
          catalog={catalog}
          history={session.history}
          nominalSignatures={nominalSignatures}
          nominalStatus={nominalStatus}
          hypotheses={catalog.hypotheses.map((h) => h.id)}
        />
      )}

      <DecisionPanel
        catalog={catalog}
        session={session}
        selectedHypothesis={selectedHypothesis}
        stagedBoardHypothesis={stagedBoardHypothesis}
        onSelectHypothesis={onSelectHypothesis}
        onDiagnose={onDiagnose}
        onConfirmBoardDiagnose={onConfirmBoardDiagnose}
        onCancelBoardSelection={onCancelBoardSelection}
        onAbstain={onAbstain}
        onNewSession={onNewSession}
        isSubmitting={isSubmitting}
      />

      <HistoryTable history={session.history} />

      <details className="tech-details">
        <summary>Technical details</summary>
        <div className="tech-body">
          <dl>
            <dt>Tutor note</dt>
            <dd>{session.tutor.title}: {session.tutor.message}</dd>
            <dt>Threshold</dt>
            <dd>{(catalog.diagnosis_threshold * 100).toFixed(1)}% (from server catalog)</dd>
            <dt>Noise model</dt>
            <dd>σ = {(catalog.noise_sigma_v * 1000).toFixed(0)} mV Gaussian additive</dd>
          </dl>
        </div>
      </details>
    </div>
  );
}
