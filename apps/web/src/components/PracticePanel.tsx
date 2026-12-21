// LicenseRef-MITNC-1.0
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
  formatBits,
  formatExpectedPerCredit,
  formatHypothesisShort,
  formatMeasurementLabel,
  formatPercent,
  formatReasonPlain,
  formatStatusLabel,
  formatVoltageV,
} from '../utils/format';
import { CompareEvidence } from './CompareEvidence';
import { DecisionPanel } from './DecisionPanel';
import { HistoryTable } from './HistoryTable';
import { HowAiWorks } from './HowAiWorks';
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
  connectionModeLabel?: string;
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
  connectionModeLabel,
}: PracticePanelProps) {
  const [showCompare, setShowCompare] = useState(false);

  const isFinished = session.status === 'diagnosed' || session.status === 'abstained';
  const recommended = session.recommendation;
  const recDef = recommended
    ? catalog.measurements.find((m) => m.id === recommended.measurement_id) ?? null
    : null;
  const recLabel = recDef ? formatMeasurementLabel(recDef.node, recDef.frequency_hz) : null;
  const lastRecord = session.history[session.history.length - 1] ?? null;

  return (
    <div className="practice-panel">
      <p className="panel-eyebrow">Independent Lab &middot; Free Practice</p>
      <h1 className="panel-title">Probe anywhere on the board</h1>
      <p className="panel-lead">
        All {catalog.hypotheses.length} explanations start equally likely: a healthy circuit, or R1,
        R2, C1, or C2 doubled. Combine output and Node A readings within your credit budget.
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
            <option value="standard">Standard (all faults)</option>
            <option value="stress_negative_and_abstain">
              Stress: CM-03 negative &amp; abstain
            </option>
          </select>
        </div>
      )}

      <div className="practice-meters">
        <span className="credit-badge mono" data-testid="budget-display">
          Credits left: {session.budget_remaining} / {session.budget_initial}
        </span>
        <span className="credit-badge" data-testid="session-status">
          {formatStatusLabel(session.status)}
        </span>
        <button
          type="button"
          className="btn btn-sm btn-ghost btn-reset-lab"
          onClick={onNewSession}
          disabled={isSubmitting}
        >
          New circuit
        </button>
      </div>

      {lastRecord && (
        <div className={`reading-box ${lastRecord.value_v < 0 ? 'is-negative' : ''}`}>
          <div className="reading-meta">
            {formatMeasurementLabel(lastRecord.node, lastRecord.frequency_hz)}
          </div>
          <div className="reading-val">{formatVoltageV(lastRecord.value_v)}</div>
        </div>
      )}

      {session.ambiguity_groups.length > 0 && (
        <div className="card card-investigate" data-testid="ambiguity-callout">
          <div className="card-title">Tied readings</div>
          <p style={{ margin: 0, fontSize: 12.5 }}>
            <strong>Cannot tell apart yet:</strong>{' '}
            {session.ambiguity_groups
              .map((g) => g.map((id) => formatHypothesisShort(id)).join(' / '))
              .join('; ')}
            .{' '}
            {session.status === 'insufficient_evidence'
              ? 'Not enough evidence left to separate them.'
              : 'Measure a test point that separates these explanations.'}
          </p>
        </div>
      )}

      {recommended && recDef && recLabel && (
        <div className="card card-investigate">
          <div className="card-title">Assistant suggestion</div>
          <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 700 }}>
            Try measuring {recLabel}.
          </p>
          <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--ink-muted)' }}>
            {formatReasonPlain(recommended.reason_code, recDef.cost)}
          </p>
          <button
            type="button"
            className="btn btn-sm btn-investigate"
            disabled={isSubmitting || isFinished}
            onClick={() => onMeasure(recommended.measurement_id)}
          >
            Measure {recLabel} ({recDef.cost} cr)
          </button>
        </div>
      )}

      <div className="card">
        <div className="card-title">Available measurements</div>
        <MeasurementOptionsList
          catalog={catalog}
          session={session}
          onMeasure={onMeasure}
          isSubmitting={isSubmitting}
          showRecommendationHighlight
          serverMeasurementOptions={measurementOptions}
          measurementOptionsStatus={measurementOptionsStatus}
          showTechnicalMetrics={false}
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
          {showCompare ? 'Hide circuit comparison' : 'Compare against circuit predictions'}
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
        connectionModeLabel={connectionModeLabel}
      />

      <HistoryTable history={session.history} />

      <details className="tech-details" data-testid="advanced-metrics-details">
        <summary>Advanced model metrics (EIG &amp; server utilities)</summary>
        <div className="tech-body">
          <dl>
            <dt>Remaining entropy</dt>
            <dd className="mono" data-testid="entropy-display">
              H = {formatBits(session.entropy_bits)}
            </dd>
            {recommended && recDef && (
              <>
                <dt>Top recommendation</dt>
                <dd className="mono">
                  {recommended.measurement_id} ({recLabel}) · Expected:{' '}
                  {formatBits(recommended.expected_information_bits)} ·{' '}
                  {formatExpectedPerCredit(recommended.information_per_cost)}
                </dd>
              </>
            )}
          </dl>

          {!isFinished &&
            measurementOptionsStatus === 'ready' &&
            measurementOptions &&
            measurementOptions.length > 0 && (
              <div className="guided-options-box" style={{ marginTop: 10 }}>
                <p className="guided-options-caption">
                  <strong>Pre-measurement expected information</strong> (computed by the server — not
                  information already obtained):
                </p>
                <ul className="guided-options-list">
                  {measurementOptions.map((opt) => {
                    const def = catalog.measurements.find((m) => m.id === opt.measurement_id);
                    const optLabel = def
                      ? formatMeasurementLabel(def.node, def.frequency_hz)
                      : opt.measurement_id;
                    return (
                      <li
                        key={opt.measurement_id}
                        className="guided-options-item mono"
                        data-testid={`meas-option-utility-${opt.measurement_id}`}
                      >
                        <span>
                          {optLabel} ({opt.measurement_id}) · {opt.cost} cr
                        </span>
                        <span>
                          {formatBits(opt.expected_information_bits)} ·{' '}
                          {formatExpectedPerCredit(opt.information_per_cost)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

          {measurementOptionsStatus === 'loading' && !isFinished && (
            <p className="meas-options-note" role="status">
              Loading server-computed expected utilities…
            </p>
          )}

          {measurementOptionsStatus === 'unavailable' && !isFinished && (
            <p
              className="meas-options-note"
              role="status"
              data-testid="measurement-options-unavailable"
            >
              Expected measurement utilities are currently unavailable from the server. You can
              still take any available measurement above.
            </p>
          )}
        </div>
      </details>

      <details className="tech-details">
        <summary>Technical details</summary>
        <div className="tech-body">
          <dl>
            <dt>Tutor note</dt>
            <dd>
              {session.tutor.title}: {session.tutor.message}
            </dd>
            <dt>Threshold</dt>
            <dd>{formatPercent(catalog.diagnosis_threshold)} (from server catalog)</dd>
            <dt>Noise model</dt>
            <dd>σ = {(catalog.noise_sigma_v * 1000).toFixed(0)} mV Gaussian additive</dd>
            {connectionModeLabel && (
              <>
                <dt>Connection mode</dt>
                <dd>{connectionModeLabel}</dd>
              </>
            )}
          </dl>
        </div>
      </details>

      <HowAiWorks session={session} catalog={catalog} suppressLiveMetrics={false} />
    </div>
  );
}
