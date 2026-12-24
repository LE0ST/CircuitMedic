// LicenseRef-MITNC-1.1
// Collapsible plain-language explainer of how CircuitMedic reasons under uncertainty.
// Display-only: zero physics, Bayes, entropy, or EIG computation lives here.

import type { CatalogResponse, SessionState } from '../types/api';
import { formatBits, formatPercent } from '../utils/format';

export interface HowAiWorksProps {
  session: SessionState;
  catalog: CatalogResponse;
  suppressLiveMetrics?: boolean;
}

export function HowAiWorks({
  session,
  catalog,
  suppressLiveMetrics = false,
}: HowAiWorksProps) {
  const sigmaMv = Math.round(catalog.noise_sigma_v * 1000);
  const thresholdText = formatPercent(catalog.diagnosis_threshold);
  const showLive = !suppressLiveMetrics;

  return (
    <details className="how-ai-works" data-testid="how-ai-works">
      <summary className="how-ai-works-summary">
        <svg
          className="how-ai-works-icon"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="8" cy="8" r="6.75" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="8" cy="4.9" r="0.9" fill="currentColor" />
          <path
            d="M8 7.3v4.2"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        <span>How does the AI work?</span>
      </summary>

      <div className="how-ai-works-body">
        <div className="how-ai-works-item">
          <h4>What is a hypothesis?</h4>
          <p>
            A hypothesis is one possible explanation for what is happening on the board — for
            example, a healthy circuit or a single resistor or capacitor doubled from its printed
            value. CircuitMedic tracks {catalog.hypotheses.length} hypotheses in its catalog.
          </p>
        </div>

        <div className="how-ai-works-item">
          <h4>How does a measurement change the probabilities?</h4>
          <p>
            Each hypothesis predicts a specific voltage at every test point and frequency. When you
            take a reading, the server compares your noisy voltage against each prediction:
            explanations that match closely rise in probability, while ones that disagree drop.
          </p>
        </div>

        <div className="how-ai-works-item">
          <h4>What does uncertainty mean?</h4>
          <p>
            Uncertainty measures how spread out the probabilities still are across competing
            explanations. When two faults look equally likely, uncertainty is high; when one
            explanation dominates, uncertainty shrinks toward zero.
            {showLive && (
              <>
                {' '}
                Right now the server reports{' '}
                <strong className="mono">{formatBits(session.entropy_bits)}</strong> of remaining
                uncertainty with{' '}
                <strong className="mono">
                  {session.budget_remaining} / {session.budget_initial}
                </strong>{' '}
                credits left.
              </>
            )}
          </p>
        </div>

        <div className="how-ai-works-item">
          <h4>What is a bit of information?</h4>
          <p>
            A bit is a standard unit for uncertainty. Roughly speaking, 1 bit means choosing
            between two equally likely explanations (a fair coin flip). A reading that is expected
            to yield about 1 bit before you measure can usually separate a tie in half.
          </p>
        </div>

        <div className="how-ai-works-item">
          <h4>How does the assistant choose what to measure next?</h4>
          <p>
            For each affordable test point you have not measured yet, the server estimates how much
            uncertainty that reading is expected to remove — divided by its credit cost — and
            suggests the one offering the most expected value per credit.
            {showLive && (
              <>
                {' '}
                You still have{' '}
                <strong className="mono">
                  {session.budget_remaining} / {session.budget_initial}
                </strong>{' '}
                credits available to plan your next step.
              </>
            )}
          </p>
        </div>

        <div className="how-ai-works-item">
          <h4>Why isn&apos;t &gt;99% absolute physical certainty?</h4>
          <p>
            The target confidence threshold is <strong>{thresholdText}</strong>, computed under an
            idealized circuit model with exact nominal parts and independent additive Gaussian
            measurement noise of &sigma; = <strong>{sigmaMv} mV</strong>. Real hardware adds
            component tolerances, temperature drift, and unmodeled faults, so &gt;99% reflects high
            model confidence rather than absolute physical proof.
          </p>
        </div>
      </div>
    </details>
  );
}
