import { useState } from 'react';
import {
  GUIDED_HINTS,
  GUIDED_STAGES,
  STAGE1_STEPS,
  type CompareAnswerChoice,
  type GuidedPresentationState,
  type GuidedStage,
  type PredictionChoice,
  type ProjectedPresentation,
  type Stage1StepId,
} from '../guided/presentation';
import type {
  CatalogResponse,
  HypothesisId,
  MeasurementId,
  NodeId,
  SessionState,
} from '../types/api';
import {
  lookupNominalVoltage,
  type MeasurementOption,
  type MeasurementOptionsStatus,
  type NominalSignaturesResponse,
  type NominalSignaturesStatus,
} from '../types/education';
import {
  displayNodeLabel,
  formatBits,
  formatExpectedPerCredit,
  formatFrequencyHz,
  formatReasonCodeLabel,
  formatVoltageV,
  NEGATIVE_ESTIMATE_WARNING,
} from '../utils/format';
import { CompareEvidence } from './CompareEvidence';
import { DecisionPanel } from './DecisionPanel';
import { MeasurementOptionsList } from './MeasurementOptionsList';
import { PosteriorPanel } from './PosteriorPanel';

export interface GuidedPanelProps {
  catalog: CatalogResponse;
  session: SessionState;
  guided: GuidedPresentationState;
  projection: ProjectedPresentation;
  nominalSignatures: NominalSignaturesResponse | null;
  nominalStatus: NominalSignaturesStatus;
  measurementOptions?: MeasurementOption[] | null;
  measurementOptionsStatus?: MeasurementOptionsStatus;
  selectedNode: NodeId;
  selectedHypothesis: HypothesisId | null;
  stagedBoardHypothesis: HypothesisId | null;
  isSubmitting: boolean;
  onSetStage: (stage: GuidedStage) => void;
  onSetStage1Step: (step: Stage1StepId) => void;
  onSetStage1Check: (answer: 'A' | 'B' | 'OUT') => void;
  onSetPrediction: (prediction: PredictionChoice) => void;
  onSelectNode: (node: NodeId) => void;
  onMeasure: (id: MeasurementId) => void;
  onToggleSuggestion: () => void;
  onSetCompareAnswer: (answer: CompareAnswerChoice) => void;
  onSelectHypothesis: (id: HypothesisId | null) => void;
  onDiagnose: (overrideId?: HypothesisId) => void;
  onConfirmBoardDiagnose: () => void;
  onCancelBoardSelection: () => void;
  onAbstain: () => void;
  onRevealHint: () => void;
  onSetConfirmingEarly: (open: boolean) => void;
  onRestartLesson: () => void;
  onOpenPractice: () => void;
}

export function GuidedPanel({
  catalog,
  session,
  guided,
  projection,
  nominalSignatures,
  nominalStatus,
  measurementOptions = null,
  measurementOptionsStatus = 'idle',
  selectedNode,
  selectedHypothesis,
  stagedBoardHypothesis,
  isSubmitting,
  onSetStage,
  onSetStage1Step,
  onSetStage1Check,
  onSetPrediction,
  onSelectNode,
  onMeasure,
  onToggleSuggestion,
  onSetCompareAnswer,
  onSelectHypothesis,
  onDiagnose,
  onConfirmBoardDiagnose,
  onCancelBoardSelection,
  onAbstain,
  onRevealHint,
  onSetConfirmingEarly,
  onRestartLesson,
  onOpenPractice,
}: GuidedPanelProps) {
  const [earlyChoice, setEarlyChoice] = useState<HypothesisId | ''>('');

  const s = guided.stage;
  const stageMeta = GUIDED_STAGES[s - 1];
  const hints = GUIDED_HINTS[s] ?? [];
  const shownHints = hints.slice(0, guided.visibleHintCount);
  const hasMoreHints = guided.visibleHintCount < hints.length;
  const lastRecord = session.history[session.history.length - 1] ?? null;
  const hasNegative = session.history.some((h) => h.value_v < 0);

  const m02Def = catalog.measurements.find((m) => m.id === 'M02') ?? null;
  const m02Record = session.history.find((h) => h.measurement_id === 'M02') ?? null;
  const h0M02Nom = lookupNominalVoltage(nominalSignatures, 'H0', 'M02');
  const recommendedDef = session.recommendation
    ? catalog.measurements.find((m) => m.id === session.recommendation?.measurement_id) ?? null
    : null;

  const predictionSummary =
    guided.prediction === 'same'
      ? 'Predicted same (matched output symmetry)'
      : guided.prediction === 'different'
        ? 'Predicted different (revised via measurement)'
        : guided.prediction === 'unsure'
          ? 'Chose to measure first'
          : null;

  const statusStrip = s >= 3 && (
    <div className="guided-status-strip">
      <div className="guided-status-row">
        <span className="credit-badge mono" data-testid="budget-display">
          Credits: {session.budget_remaining} / {session.budget_initial}
        </span>
        <span className={`credit-badge mono ${lastRecord && lastRecord.value_v < 0 ? 'is-negative' : ''}`}>
          {lastRecord ? `Last: ${formatVoltageV(lastRecord.value_v)}` : 'No readings yet'}
        </span>
        <span className="credit-badge" data-testid="session-status">
          {projection.accessibleStatusLabel}
        </span>
      </div>

      {hasNegative && (
        <div
          className="card card-danger warning-compact"
          style={{ marginTop: 8, marginBottom: 0 }}
          role="alert"
          data-testid="negative-warning"
        >
          <strong>Negative estimate:</strong> {NEGATIVE_ESTIMATE_WARNING}
        </div>
      )}

      {session.history.length > 0 && (
        <details className="guided-history">
          <summary>Measurement log ({session.history.length})</summary>
          <ul className="history-list">
            {session.history.map((h) => (
              <li
                key={`${h.step}-${h.measurement_id}`}
                className={`history-item ${h.value_v < 0 ? 'is-neg' : ''}`}
              >
                <span>
                  {h.node === 'A' ? 'Node A (TP-A)' : 'Output (TP-OUT)'} &middot;{' '}
                  {formatFrequencyHz(h.frequency_hz)}
                </span>
                <span className="history-item-val">
                  {formatVoltageV(h.value_v)} &middot; {h.cost} cr
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );

  let body: React.ReactNode = null;

  if (s === 1) {
    const activeStep = STAGE1_STEPS.find((st) => st.id === guided.stage1Step) ?? STAGE1_STEPS[0];
    body = (
      <>
        <p className="panel-eyebrow">Stage 1 of 8 &middot; {stageMeta.eyebrow}</p>
        <h1 className="panel-title">Meet the Sallen-Key board</h1>
        <p className="panel-lead">
          Tap each step below to highlight that section of the circuit on the workbench.
        </p>

        <div className="step-list">
          {STAGE1_STEPS.map((step, idx) => (
            <button
              key={step.id}
              type="button"
              className={`step-btn ${guided.stage1Step === step.id ? 'is-active' : ''}`}
              onClick={() => onSetStage1Step(step.id)}
            >
              <span className="step-dot">{idx + 1}</span>
              <div>
                <strong>{step.label}</strong>
                <span className="mono">{step.pathText}</span>
              </div>
            </button>
          ))}
        </div>

        <div className="card">
          <div className="card-title">{activeStep.label}</div>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-muted)' }}>
            {activeStep.description}
          </p>
        </div>

        <div className="card">
          <div className="card-title">Quick check: Which node sits between R1 and R2?</div>
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 8 }}>
            {(
              [
                { id: 'A', label: 'TP-A (Node A)' },
                { id: 'B', label: 'Via B' },
                { id: 'OUT', label: 'TP-OUT (Output)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`btn btn-sm ${guided.stage1Check === opt.id ? (opt.id === 'A' ? 'btn-primary' : '') : ''}`}
                onClick={() => onSetStage1Check(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {guided.stage1Check === 'A' && (
            <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--ok)', fontWeight: 600 }}>
              Exact! TP-A (Node A) sits directly between R1 and R2.
            </p>
          )}
          {guided.stage1Check && guided.stage1Check !== 'A' && (
            <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--warn)', fontWeight: 600 }}>
              Look closely at the brass turret located between R1 and R2 on the board.
            </p>
          )}
        </div>

        <div className="panel-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSetStage(2)}
            disabled={!projection.canAdvanceFromStage}
            data-testid="guided-next-btn"
          >
            Continue to Predict &rarr;
          </button>
        </div>
      </>
    );
  } else if (s === 2) {
    const opts: Array<{ id: PredictionChoice; label: string; sub: string }> = [
      {
        id: 'different',
        label: 'Yes, different',
        sub: 'I expect R1 doubled and R2 doubled to give different output voltages.',
      },
      {
        id: 'same',
        label: 'No, the same',
        sub: 'I expect Vout at the natural frequency to look identical either way.',
      },
      {
        id: 'unsure',
        label: 'Not sure yet',
        sub: 'I want to measure the board first and see.',
      },
    ];
    body = (
      <>
        <p className="panel-eyebrow">Stage 2 of 8 &middot; {stageMeta.eyebrow}</p>
        <h1 className="panel-title">Form a prediction first</h1>
        <p className="panel-lead">
          Before touching the multimeter, think about how the two resistors affect the output.
        </p>

        <div className="card">
          <p style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600 }}>
            If R1 doubled or R2 doubled, would the output voltage (Vout) at{' '}
            {m02Def ? formatFrequencyHz(m02Def.frequency_hz) : '1.59 kHz'} look different?
          </p>
          <div className="choice-list">
            {opts.map((o) => (
              <button
                key={o.id}
                type="button"
                className={`choice-btn ${guided.prediction === o.id ? 'is-selected' : ''}`}
                onClick={() => onSetPrediction(o.id)}
              >
                <span className="choice-btn-row">{o.label}</span>
                <span className="choice-btn-sub">{o.sub}</span>
              </button>
            ))}
          </div>
          {guided.prediction && (
            <div className="pill pill-ok">Prediction saved &mdash; now let&apos;s measure!</div>
          )}
        </div>

        <div className="panel-actions">
          <button type="button" className="btn" onClick={() => onSetStage(1)}>
            &larr; Back
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSetStage(3)}
            disabled={!projection.canAdvanceFromStage}
            data-testid="guided-next-btn"
          >
            Go Measure Output &rarr;
          </button>
        </div>
      </>
    );
  } else if (s === 3) {
    const canTakeM02 =
      !m02Record && session.available_measurements.includes('M02') && !isSubmitting;
    body = (
      <>
        <p className="panel-eyebrow">Stage 3 of 8 &middot; {stageMeta.eyebrow}</p>
        <h1 className="panel-title">Measure the output</h1>
        <p className="panel-lead">
          Place the probe on Output (TP-OUT) and record the first reading. In this Guided Lesson,
          only H1 (R1 doubled) and H2 (R2 doubled) are active candidates.
        </p>

        <div className="card">
          <div className="card-title">Step 1: Place the red probe</div>
          <p style={{ margin: '0 0 8px', fontSize: 12.5, color: 'var(--ink-muted)' }}>
            Click the brass <strong>TP-OUT</strong> turret on the board (or schematic), or use the
            button below.
          </p>
          <button
            type="button"
            className={`btn btn-sm ${selectedNode === 'VOUT' ? 'btn-primary' : ''}`}
            onClick={() => onSelectNode('VOUT')}
            disabled={isSubmitting}
          >
            {selectedNode === 'VOUT'
              ? 'Probe on Output (TP-OUT)'
              : 'Move probe to Output (TP-OUT)'}
          </button>
        </div>

        <div className="card">
          <div className="card-title">
            Step 2: Record M02 at {m02Def ? formatFrequencyHz(m02Def.frequency_hz) : '1.59 kHz'}
            <span className="credit-badge mono">{m02Def ? `${m02Def.cost} cr` : '1 cr'}</span>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onMeasure('M02')}
            disabled={!canTakeM02}
            data-testid="guided-measure-m02"
          >
            {isSubmitting
              ? 'Measuring…'
              : m02Record
                ? 'Measurement recorded'
                : 'MEASURE Output (M02)'}
          </button>
        </div>

        {m02Record && (
          <>
            <div className={`reading-box ${m02Record.value_v < 0 ? 'is-negative' : ''}`}>
              <div className="reading-meta">
                Output (TP-OUT) &middot; {formatFrequencyHz(m02Record.frequency_hz)}
              </div>
              <div className="reading-val">{formatVoltageV(m02Record.value_v)}</div>
            </div>
            {h0M02Nom !== null && (
              <p style={{ fontSize: 12.5, color: 'var(--ink-muted)', margin: 0 }}>
                A nominal healthy board gives <span className="mono">{formatVoltageV(h0M02Nom)}</span>{' '}
                here (noise-free reference). Let&apos;s inspect what this reading tells us.
              </p>
            )}
          </>
        )}

        <div className="panel-actions">
          <button type="button" className="btn" onClick={() => onSetStage(2)}>
            &larr; Back
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSetStage(4)}
            disabled={!projection.canAdvanceFromStage}
            data-testid="guided-next-btn"
          >
            Discover what it means &rarr;
          </button>
        </div>
      </>
    );
  } else if (s === 4) {
    const predText =
      guided.prediction === 'different'
        ? 'You predicted the two faults would look different at Vout.'
        : guided.prediction === 'same'
          ? 'You predicted the two faults would look the same at Vout — nice intuition!'
          : 'You chose to measure first before deciding.';
    body = (
      <>
        <p className="panel-eyebrow">Stage 4 of 8 &middot; {stageMeta.eyebrow}</p>
        <h1 className="panel-title">Two faults, one identical output</h1>
        <p className="panel-lead">{predText}</p>

        <div className="card card-investigate" data-testid="ambiguity-callout">
          <div className="card-title">
            Why Vout stays tied <span className="pill pill-investigate">Investigate both</span>
          </div>
          <p style={{ margin: '0 0 8px', fontSize: 13, lineHeight: 1.5 }}>
            Under the nominal circuit model, the output transfer depends only on the{' '}
            <strong>sum</strong> (<code>R1 + R2</code>) and <strong>product</strong> (
            <code>R1 × R2</code>).
          </p>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
            Swapping <strong>R1</strong> and <strong>R2</strong> leaves <strong>Vout</strong>{' '}
            mathematically identical at <em>every</em> frequency. Both resistors stay highlighted in
            neutral indigo because output readings alone cannot favor either fault.
          </p>
        </div>

        {projection.showPosterior && (
          <PosteriorPanel
            catalog={catalog}
            session={session}
            hideThresholdLine
            showRoundingCaveat={false}
          />
        )}

        <div className="panel-actions">
          <button type="button" className="btn" onClick={() => onSetStage(3)}>
            &larr; Back
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSetStage(5)}
            data-testid="guided-next-btn"
          >
            Plan next measurement &rarr;
          </button>
        </div>
      </>
    );
  } else if (s === 5) {
    const optionalVoutRecords = session.history.filter(
      (h) => h.node === 'VOUT' && h.measurement_id !== 'M02',
    );
    const h1LatestVout =
      optionalVoutRecords.length > 0
        ? lookupNominalVoltage(
            nominalSignatures,
            'H1',
            optionalVoutRecords[optionalVoutRecords.length - 1].measurement_id,
          )
        : null;
    const h2LatestVout =
      optionalVoutRecords.length > 0
        ? lookupNominalVoltage(
            nominalSignatures,
            'H2',
            optionalVoutRecords[optionalVoutRecords.length - 1].measurement_id,
          )
        : null;

    body = (
      <>
        <p className="panel-eyebrow">Stage 5 of 8 &middot; {stageMeta.eyebrow}</p>
        <h1 className="panel-title">Where could you look next to tell R1 and R2 apart?</h1>
        <p className="panel-lead">
          Choose any measurement currently authorized by the backend. Probing another output
          frequency stays optional and never breaks the nominal tie.
        </p>

        <div className="card">
          <div className="card-title">Authorized measurements</div>
          <MeasurementOptionsList
            catalog={catalog}
            session={session}
            onMeasure={onMeasure}
            isSubmitting={isSubmitting}
            showRecommendationHighlight={projection.showRecommendationInPanel}
            recommendationOverride={
              projection.showRecommendationInPanel ? session.recommendation : null
            }
          />
        </div>

        {optionalVoutRecords.length > 0 && (
          <div className="card card-investigate">
            <div className="card-title">
              Output repeat recorded ({optionalVoutRecords[optionalVoutRecords.length - 1].measurement_id})
            </div>
            <p style={{ margin: '0 0 6px', fontSize: 12.5 }}>
              <strong>Observed (signed noisy reading):</strong>{' '}
              <span className="mono">
                {formatVoltageV(optionalVoutRecords[optionalVoutRecords.length - 1].value_v)}
              </span>
            </p>
            {nominalStatus === 'ready' && h1LatestVout !== null && h2LatestVout !== null ? (
              <p style={{ margin: 0, fontSize: 12.5 }}>
                <strong>Nominal prediction (noise-free):</strong>{' '}
                <span className="mono">H1 = {formatVoltageV(h1LatestVout)}</span>,{' '}
                <span className="mono">H2 = {formatVoltageV(h2LatestVout)}</span>. Swapping R1 and
                R2 keeps Vout identical at every frequency!
              </p>
            ) : (
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-muted)' }}>
                Nominal comparison is unavailable right now; the output tie still persists under the
                nominal model.
              </p>
            )}
          </div>
        )}

        {!projection.suppressDominantSignals && (
          <div style={{ marginTop: 8 }}>
            <button
              type="button"
              className="btn btn-sm btn-investigate"
              onClick={onToggleSuggestion}
              data-testid="toggle-suggestion-btn"
            >
              {guided.showAssistantSuggestion
                ? "Hide assistant's suggestion"
                : "Show the assistant's suggestion"}
            </button>

            {guided.showAssistantSuggestion && session.recommendation && recommendedDef && (
              <div
                className="card card-investigate"
                style={{ marginTop: 8, marginBottom: 0 }}
                data-testid="guided-suggestion-card"
              >
                <p style={{ margin: '0 0 8px', fontSize: 12.5, lineHeight: 1.48 }}>
                  <strong>Strategy:</strong> Probe{' '}
                  <strong>
                    {displayNodeLabel(recommendedDef.node)} ({recommendedDef.id})
                  </strong>{' '}
                  at {formatFrequencyHz(recommendedDef.frequency_hz)} (
                  {formatReasonCodeLabel(session.recommendation.reason_code)}). Unlike Vout,
                  internal node A sits physically between R1 and R2 so each resistor shifts its
                  voltage differently under the nominal model.
                </p>

                {measurementOptionsStatus === 'ready' &&
                  measurementOptions &&
                  measurementOptions.length > 0 && (
                    <div className="guided-options-box" data-testid="guided-options-list">
                      <p className="guided-options-caption">
                        <strong>Expected information before measuring</strong> (computed by the
                        server — not information already obtained):
                      </p>
                      <ul className="guided-options-list">
                        {measurementOptions.map((opt) => {
                          const def = catalog.measurements.find((m) => m.id === opt.measurement_id);
                          const nodeLabel = def ? displayNodeLabel(def.node) : opt.measurement_id;
                          const freqLabel = def ? formatFrequencyHz(def.frequency_hz) : '';
                          return (
                            <li
                              key={opt.measurement_id}
                              className="guided-options-item mono"
                              data-testid={`guided-option-${opt.measurement_id}`}
                            >
                              <span>
                                {opt.measurement_id} ({nodeLabel}
                                {freqLabel ? ` · ${freqLabel}` : ''}) · {opt.cost} cr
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

                {measurementOptionsStatus === 'loading' && (
                  <p style={{ margin: '6px 0 0', fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    Loading server-computed expected utilities…
                  </p>
                )}

                {measurementOptionsStatus === 'unavailable' && (
                  <p
                    style={{ margin: '6px 0 0', fontSize: 11.5, color: 'var(--ink-muted)' }}
                    data-testid="guided-options-unavailable"
                  >
                    Expected measurement utilities are currently unavailable from the server.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="panel-actions">
          <button type="button" className="btn" onClick={() => onSetStage(4)}>
            &larr; Back
          </button>
          {projection.hasDiscriminativeEvidence && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onSetStage(6)}
              data-testid="guided-next-btn"
            >
              Compare evidence &rarr;
            </button>
          )}
        </div>
      </>
    );
  } else if (s === 6) {
    const answered = guided.compareAnswer !== null;
    const supported = projection.supportedGuidedFault;
    const matchesSupported = answered && supported !== null && guided.compareAnswer === supported;

    body = (
      <>
        <p className="panel-eyebrow">Stage 6 of 8 &middot; {stageMeta.eyebrow}</p>
        <h1 className="panel-title">Compare predictions against what we observed</h1>
        <p className="panel-lead">
          Inspect how closely the real observations align with each fault&apos;s nominal prediction
          before revealing the model&apos;s posterior.
        </p>

        <CompareEvidence
          catalog={catalog}
          history={session.history}
          nominalSignatures={nominalSignatures}
          nominalStatus={nominalStatus}
          hypotheses={['H1', 'H2']}
          hideConclusionHighlight={!answered}
        />

        <div className="card">
          <div className="card-title">Which explanation fits the observed evidence better?</div>
          <div className="choice-list" style={{ marginTop: 8, marginBottom: 6 }}>
            {(
              [
                { id: 'H1', label: 'H1 — R1 doubled (input resistor)' },
                { id: 'H2', label: 'H2 — R2 doubled (resistor between A and B)' },
                { id: 'both', label: 'Both equally' },
              ] as const
            ).map((o) => (
              <button
                key={o.id}
                type="button"
                className={`choice-btn ${guided.compareAnswer === o.id ? 'is-selected' : ''}`}
                onClick={() => onSetCompareAnswer(o.id)}
                data-compare-answer={o.id}
              >
                <span className="choice-btn-row">{o.label}</span>
              </button>
            ))}
          </div>
          {answered && supported && (
            <p
              style={{
                margin: '8px 0 0',
                fontSize: 12.5,
                fontWeight: 600,
                color: matchesSupported ? 'var(--ok)' : 'var(--warn)',
              }}
              data-testid="compare-feedback"
            >
              {supported === 'both'
                ? 'The current observations leave H1 and H2 closely matched — collect another internal node A reading or abstain if unsure.'
                : matchesSupported
                  ? `Matches the evidence! The recorded observations sit much closer to ${supported} under the nominal circuit model.`
                  : `Look closely at the internal node A row: the observed reading sits much closer to ${supported} than to your selection.`}
            </p>
          )}
        </div>

        {projection.showPosterior && (
          <PosteriorPanel catalog={catalog} session={session} title="Possible Faults (posterior)" />
        )}

        <div className="panel-actions">
          <button type="button" className="btn" onClick={() => onSetStage(5)}>
            &larr; Back
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSetStage(7)}
            disabled={!projection.canAdvanceFromStage}
            data-testid="guided-next-btn"
          >
            Proceed to Diagnose &rarr;
          </button>
        </div>
      </>
    );
  } else if (s === 7) {
    body = (
      <>
        <p className="panel-eyebrow">Stage 7 of 8 &middot; {stageMeta.eyebrow}</p>
        <h1 className="panel-title">Submit your diagnosis</h1>
        <p className="panel-lead">
          Choose a fault from the menu below, or click <strong>R1</strong>, <strong>R2</strong>,{' '}
          <strong>C1</strong>, or <strong>C2</strong> directly on the 3D board.
        </p>

        <PosteriorPanel catalog={catalog} session={session} />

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
          onNewSession={onRestartLesson}
          isSubmitting={isSubmitting}
          requireConfirmStep
          hintsUsed={guided.hintsUsed}
          predictionSummary={predictionSummary}
        />

        <div className="panel-actions">
          <button type="button" className="btn" onClick={() => onSetStage(6)}>
            &larr; Back
          </button>
        </div>
      </>
    );
  } else {
    body = (
      <>
        <p className="panel-eyebrow">Stage 8 of 8 &middot; {stageMeta.eyebrow}</p>
        {session.outcome ? (
          <DecisionPanel
            catalog={catalog}
            session={session}
            selectedHypothesis={selectedHypothesis}
            onSelectHypothesis={onSelectHypothesis}
            onDiagnose={onDiagnose}
            onAbstain={onAbstain}
            onNewSession={onRestartLesson}
            isSubmitting={isSubmitting}
            hintsUsed={guided.hintsUsed}
            predictionSummary={predictionSummary}
          />
        ) : (
          <div className="card">
            <p className="empty-state">
              Submit a diagnosis or abstain in Stage 7 to reveal the board outcome.
            </p>
            <div className="panel-actions">
              <button type="button" className="btn btn-primary" onClick={() => onSetStage(7)}>
                Go to Diagnose &rarr;
              </button>
            </div>
          </div>
        )}

        <div className="card">
          <div className="card-title">Key takeaways</div>
          <ul
            style={{
              margin: '6px 0 0',
              paddingLeft: 18,
              fontSize: 13,
              lineHeight: 1.5,
              color: 'var(--ink-muted)',
            }}
          >
            <li>
              Under the nominal model, swapping R1 and R2 leaves Vout identical at every frequency.
            </li>
            <li>
              Probing internal node A (TP-A) breaks that output symmetry by exposing the divider
              between R1 and R2.
            </li>
            <li>
              Compare noisy observations with nominal predictions — and remember rounded percentages
              reflect the simplified nominal model, not absolute certainty.
            </li>
          </ul>
        </div>

        <div className="panel-actions">
          <button type="button" className="btn" onClick={onOpenPractice}>
            Explore Free Practice
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="guided-panel">
      {statusStrip}
      {body}

      {shownHints.map((h, i) => (
        <div key={i} className="hint-box">
          <strong>Hint {i + 1}:</strong> {h}
        </div>
      ))}

      {guided.confirmingEarly && !session.outcome && (
        <div className="card card-warn" style={{ marginTop: 12 }}>
          <div className="card-title">Decide now (early diagnosis)</div>
          <p style={{ margin: '0 0 8px', fontSize: 12.5, color: 'var(--ink-muted)' }}>
            You can submit a diagnosis before completing all stages. Choose explicitly below:
          </p>
          <label className="field-label" htmlFor="early-select">
            Choose a possible fault
          </label>
          <select
            id="early-select"
            className="field-select"
            value={earlyChoice}
            onChange={(e) => setEarlyChoice(e.target.value as HypothesisId | '')}
            disabled={isSubmitting}
          >
            <option value="">Select your diagnosis</option>
            {catalog.hypotheses.map((h) => (
              <option key={h.id} value={h.id}>
                {h.id} — {h.label}
              </option>
            ))}
          </select>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!earlyChoice || isSubmitting}
              onClick={() => {
                if (!earlyChoice) return;
                onSetConfirmingEarly(false);
                onDiagnose(earlyChoice);
              }}
            >
              Submit Early Diagnosis
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setEarlyChoice('');
                onSetConfirmingEarly(false);
              }}
            >
              Keep investigating
            </button>
          </div>
        </div>
      )}

      {s < 8 && !session.outcome && (
        <div className="panel-secondary-bar">
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={onRevealHint}
            disabled={!hasMoreHints}
          >
            Need a hint?{guided.visibleHintCount > 0 ? ` (${guided.visibleHintCount}/${hints.length})` : ''}
          </button>
          <div className="secondary-group">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onSetConfirmingEarly(true)}
              disabled={isSubmitting}
            >
              Decide now
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={onAbstain}
              disabled={isSubmitting}
              data-testid="abstain-btn-secondary"
            >
              I can&apos;t tell yet
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
