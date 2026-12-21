// LicenseRef-MITNC-1.0
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TEST_NOMINAL_SIGNATURES_FIXTURE } from '../../api/educationClient';
import { FIXTURE_CATALOG } from '../../api/fixtureClient';
import type { MeasurementRecord } from '../../types/api';
import { NEGATIVE_ESTIMATE_WARNING } from '../../utils/format';
import { CompareEvidence } from '../CompareEvidence';

const M02_OBS: MeasurementRecord = {
  step: 1,
  measurement_id: 'M02',
  node: 'VOUT',
  frequency_hz: 1591.549431,
  cost: 1,
  value_v: 0.3148,
};

const M05_OBS: MeasurementRecord = {
  step: 2,
  measurement_id: 'M05',
  node: 'A',
  frequency_hz: 1591.549431,
  cost: 2,
  value_v: 0.7052,
};

describe('CompareEvidence', () => {
  it('renders empty state when no measurements have been recorded', () => {
    render(
      <CompareEvidence
        catalog={FIXTURE_CATALOG}
        history={[]}
        nominalSignatures={TEST_NOMINAL_SIGNATURES_FIXTURE}
        nominalStatus="ready"
        hypotheses={['H1', 'H2']}
      />,
    );

    expect(
      screen.getByText(/Take a measurement to compare observations against nominal predictions/i),
    ).toBeInTheDocument();
  });

  it('renders loading state honestly when nominalStatus is loading', () => {
    render(
      <CompareEvidence
        catalog={FIXTURE_CATALOG}
        history={[M02_OBS]}
        nominalSignatures={null}
        nominalStatus="loading"
        hypotheses={['H1', 'H2']}
      />,
    );

    expect(screen.getByText(/Loading nominal circuit predictions/i)).toBeInTheDocument();
  });

  it('renders desktop SVG and dedicated mobile cards with shared and separated predictions', () => {
    const { container } = render(
      <CompareEvidence
        catalog={FIXTURE_CATALOG}
        history={[M02_OBS, M05_OBS]}
        nominalSignatures={TEST_NOMINAL_SIGNATURES_FIXTURE}
        nominalStatus="ready"
        hypotheses={['H1', 'H2']}
      />,
    );

    // Legend clarifies noise band is NOT a confidence interval
    expect(
      screen.getByText(/not a diagnostic confidence interval/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/10 mV/i)).toBeInTheDocument();

    // Desktop SVG wrapper
    const desktop = container.querySelector('.evidence-desktop');
    expect(desktop).not.toBeNull();
    const svg = desktop?.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('viewBox')).toMatch(/^0 0 600 /);

    // M02 shares H1/H2 nominal prediction
    const m02Row = svg?.querySelector('[data-measurement-row="M02"]');
    expect(m02Row).not.toBeNull();
    expect(
      m02Row?.querySelector('[data-shared-prediction="true"]'),
    ).not.toBeNull();
    expect(within(m02Row as unknown as HTMLElement).getByText(/Shared prediction/i)).toBeInTheDocument();

    // M05 separates H1 and H2
    const m05Row = svg?.querySelector('[data-measurement-row="M05"]');
    expect(m05Row).not.toBeNull();
    expect(
      m05Row?.querySelector('[data-shared-prediction="true"]'),
    ).toBeNull();

    // Dedicated mobile HTML cards (NOT a scaled-down desktop SVG)
    const mobile = container.querySelector('.evidence-mobile');
    expect(mobile).not.toBeNull();
    expect(mobile?.querySelector('svg')).toBeNull();
    const cards = mobile?.querySelectorAll('.evidence-mobile-card');
    expect(cards).toHaveLength(2);
    expect(mobile?.textContent).toContain('0.3148 V');
    expect(mobile?.textContent).toContain('0.7052 V');
  });

  it('expands axis dynamically below 0 V for negative noisy estimates and shows CM-03 warning', () => {
    const negObs: MeasurementRecord = {
      step: 1,
      measurement_id: 'M03',
      node: 'VOUT',
      frequency_hz: 5000,
      cost: 1,
      value_v: -0.025,
    };

    const { container } = render(
      <CompareEvidence
        catalog={FIXTURE_CATALOG}
        history={[negObs]}
        nominalSignatures={TEST_NOMINAL_SIGNATURES_FIXTURE}
        nominalStatus="ready"
        hypotheses={['H1', 'H2']}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(NEGATIVE_ESTIMATE_WARNING);

    // Preserves signed negative value (never clamped to 0)
    expect(container.textContent).toContain('-0.0250 V');

    // Dashed 0.0 V reference line is rendered
    expect(screen.getByTestId('zero-reference-line')).toBeInTheDocument();

    // At least one SVG axis tick is strictly negative
    const svg = container.querySelector('.evidence-desktop svg');
    const tickTexts = Array.from(svg?.querySelectorAll('text') ?? []).map(
      (el) => el.textContent ?? '',
    );
    expect(tickTexts.some((t) => /^-\d/.test(t.trim()) && t.includes('V'))).toBe(true);
  });

  it('expands axis dynamically above 1.0 V for H3/M04 = 1.0283 V', () => {
    const m04Obs: MeasurementRecord = {
      step: 1,
      measurement_id: 'M04',
      node: 'A',
      frequency_hz: 500,
      cost: 2,
      value_v: 1.019,
    };

    const { container } = render(
      <CompareEvidence
        catalog={FIXTURE_CATALOG}
        history={[m04Obs]}
        nominalSignatures={TEST_NOMINAL_SIGNATURES_FIXTURE}
        nominalStatus="ready"
        hypotheses={['H0', 'H1', 'H2', 'H3', 'H4']}
      />,
    );

    expect(container.textContent).toContain('1.0283 V');
    const svg = container.querySelector('.evidence-desktop svg');
    const ariaLabel = svg?.getAttribute('aria-label') ?? '';
    const match = ariaLabel.match(/to ([\d.]+) V/);
    expect(match).not.toBeNull();
    expect(Number(match?.[1])).toBeGreaterThan(1.0283);
  });

  it('shows honest unavailable state without illustrative fallback numbers', () => {
    const negObs: MeasurementRecord = {
      step: 1,
      measurement_id: 'M03',
      node: 'VOUT',
      frequency_hz: 5000,
      cost: 1,
      value_v: -0.0124,
    };

    const { container } = render(
      <CompareEvidence
        catalog={FIXTURE_CATALOG}
        history={[M02_OBS, negObs]}
        nominalSignatures={null}
        nominalStatus="unavailable"
        hypotheses={['H1', 'H2']}
      />,
    );

    expect(screen.getByTestId('nominal-unavailable-notice')).toHaveTextContent(
      'Nominal comparison is unavailable right now.',
    );
    expect(screen.getByRole('alert')).toHaveTextContent(NEGATIVE_ESTIMATE_WARNING);
    expect(container.textContent).toContain('0.3148 V');
    expect(container.textContent).toContain('-0.0124 V');

    // Zero fallback nominal diamonds or SVG chart rendered
    expect(container.querySelector('.evidence-desktop')).toBeNull();
    expect(container.querySelector('.evidence-mobile')).toBeNull();
    expect(container.textContent).not.toContain('0.9540 V');
    expect(container.textContent).not.toContain('0.3162 V');
  });

  it('uses neutral styling when hideConclusionHighlight is true', () => {
    const { container } = render(
      <CompareEvidence
        catalog={FIXTURE_CATALOG}
        history={[M05_OBS]}
        nominalSignatures={TEST_NOMINAL_SIGNATURES_FIXTURE}
        nominalStatus="ready"
        hypotheses={['H1', 'H2']}
        hideConclusionHighlight={true}
      />,
    );

    const section = container.querySelector('section.compare-evidence');
    expect(section).toHaveAttribute('data-hide-conclusion', 'true');

    const polygons = Array.from(container.querySelectorAll('.evidence-desktop polygon'));
    expect(polygons.length).toBe(2);
    for (const poly of polygons) {
      expect(poly.getAttribute('stroke')).toBe('var(--investigate)');
    }

    const obsDot = container.querySelector('.evidence-desktop circle');
    expect(obsDot?.getAttribute('fill')).toBe('var(--ink)');
  });
});
