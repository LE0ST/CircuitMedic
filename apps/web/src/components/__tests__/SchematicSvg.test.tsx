import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FIXTURE_CATALOG } from '../../api/fixtureClient';
import { SchematicSvg } from '../SchematicSvg';

describe('SchematicSvg (Ideal Unity-Gain Sallen-Key)', () => {
  it('renders normative nodes, components, values, and distinct B and Vout nodes', () => {
    const onSelectNode = vi.fn();
    const { container } = render(
      <SchematicSvg
        catalog={FIXTURE_CATALOG}
        selectedNode="ALL"
        onSelectNode={onSelectNode}
        history={[]}
        recommendation={null}
      />,
    );

    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    const svgScope = within(svg as unknown as HTMLElement);

    expect(svgScope.getByText('Vin')).toBeInTheDocument();
    expect(svgScope.getByText('A')).toBeInTheDocument();
    expect(svgScope.getByText('B')).toBeInTheDocument();
    expect(svgScope.getAllByText('Vout').length).toBeGreaterThanOrEqual(1);
    expect(svgScope.getByText('GND')).toBeInTheDocument();

    expect(svgScope.getByText('R1')).toBeInTheDocument();
    expect(svgScope.getByText('R2')).toBeInTheDocument();
    expect(svgScope.getByText('C1')).toBeInTheDocument();
    expect(svgScope.getByText('C2')).toBeInTheDocument();
    expect(svgScope.getAllByText('10 k\u03A9')).toHaveLength(2);
    expect(svgScope.getAllByText('10 nF')).toHaveLength(2);

    // Distinct internal node B (not a button) and follower op-amp exist
    expect(container.querySelector('[data-node-id="B"]')).not.toHaveAttribute('role', 'button');
    expect(container.querySelector('[data-component-id="OPAMP"]')).toBeInTheDocument();

    // Only A and VOUT are interactive probes
    const probeButtons = screen.getAllByRole('button');
    expect(probeButtons).toHaveLength(2);
    expect(probeButtons.map((el) => el.getAttribute('data-node-id'))).toEqual(['A', 'VOUT']);
  });

  it('supports click and keyboard selection of probe nodes A and VOUT', () => {
    const onSelectNode = vi.fn();
    render(
      <SchematicSvg
        catalog={FIXTURE_CATALOG}
        selectedNode="ALL"
        onSelectNode={onSelectNode}
        history={[]}
        recommendation={{
          measurement_id: 'M05',
          expected_information_bits: 0.998,
          cost: 2,
          information_per_cost: 0.499,
          reason_code: 'RESOLVE_R1_R2',
        }}
      />,
    );

    const probeA = screen.getByRole('button', { name: /Probe node A/i });
    const probeVout = screen.getByRole('button', { name: /Probe node Vout/i });

    expect(probeA).toHaveAttribute('aria-label', expect.stringContaining('recommended next probe'));

    fireEvent.click(probeVout);
    expect(onSelectNode).toHaveBeenCalledWith('VOUT');

    fireEvent.keyDown(probeA, { key: 'Enter' });
    expect(onSelectNode).toHaveBeenCalledWith('A');

    fireEvent.keyDown(probeA, { key: ' ' });
    expect(onSelectNode).toHaveBeenCalledTimes(3);
  });
});
