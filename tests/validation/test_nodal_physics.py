"""Independent nodal verification for M1 physics symmetries."""
from __future__ import annotations

import ast
from pathlib import Path

import numpy as np
import pytest

from experiments.validation.nodal import (
    F0_HZ,
    HYPOTHESES,
    NOMINAL,
    Components,
    kcl_residuals,
    log_frequency_grid,
    solve_nodes,
    transfer,
)

PHY_COMPLEX_ATOL = 1e-10
GRID = log_frequency_grid()
NODAL_SOURCE = Path(__file__).resolve().parents[2] / "experiments" / "validation" / "nodal.py"


def test_nodal_solver_does_not_import_analytical_engine():
    tree = ast.parse(NODAL_SOURCE.read_text(encoding="utf-8"))
    imported = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imported.extend(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            imported.append(node.module)
    assert not any(name == "circuitmedic" or name.startswith("circuitmedic.") for name in imported)


def test_grid_has_200_log_frequencies():
    assert GRID.shape == (200,)
    assert GRID[0] == pytest.approx(10.0)
    assert GRID[-1] == pytest.approx(100_000.0)
    ratios = GRID[1:] / GRID[:-1]
    np.testing.assert_allclose(ratios, ratios[0], rtol=1e-12, atol=0.0)


@pytest.mark.parametrize("hypothesis_id", list(HYPOTHESES))
def test_kcl_and_follower_residuals(hypothesis_id):
    components = HYPOTHESES[hypothesis_id]
    for frequency in (0.0, 10.0, F0_HZ, 5_000.0, 100_000.0):
        residual_a, residual_b, residual_follower = kcl_residuals(components, frequency)
        assert abs(residual_a) < 1e-12
        assert abs(residual_b) < 1e-12
        assert abs(residual_follower) < 1e-15
        _va, vb, vout = solve_nodes(components, frequency)
        assert vb == pytest.approx(vout)
        # B and VOUT remain separate unknowns even when voltages match.


def test_nominal_signatures_from_nodal_solver():
    expected = {
        "H0": (0.500000, 0.707107),
        "H1": (0.316228, 0.447214),
        "H2": (0.316228, 0.707107),
        "H3": (0.447214, 0.632456),
        "H4": (0.242536, 0.542326),
    }
    for hypothesis_id, (vout_rms, va_rms) in expected.items():
        vout, va = transfer(HYPOTHESES[hypothesis_id], F0_HZ)
        assert abs(vout) == pytest.approx(vout_rms, abs=5e-7)
        assert abs(va) == pytest.approx(va_rms, abs=5e-7)


def test_phy_06_h1_h2_output_equivalence():
    h1_out, _ = transfer(HYPOTHESES["H1"], GRID)
    h2_out, _ = transfer(HYPOTHESES["H2"], GRID)
    max_error = float(np.max(np.abs(h1_out - h2_out)))
    assert max_error < PHY_COMPLEX_ATOL


def test_phy_07_h1_h2_separation_at_node_a():
    _h1_out, h1_a = transfer(HYPOTHESES["H1"], F0_HZ)
    _h2_out, h2_a = transfer(HYPOTHESES["H2"], F0_HZ)
    separation = abs(abs(h2_a) - abs(h1_a))
    assert separation > 0.25


def test_phy_08_h0_h2_node_a_nominal_equivalence():
    _h0_out, h0_a = transfer(HYPOTHESES["H0"], GRID)
    _h2_out, h2_a = transfer(HYPOTHESES["H2"], GRID)
    max_error = float(np.max(np.abs(h0_a - h2_a)))
    assert max_error < PHY_COMPLEX_ATOL


def test_cm02_unequal_capacitors_break_h0_h2_a_equivalence():
    # Independent perturbation: C1 and C2 differ, resistors remain equal.
    healthy = Components(r1=10_000.0, r2=10_000.0, c1=11.0e-9, c2=9.0e-9)
    r2_doubled = Components(r1=10_000.0, r2=20_000.0, c1=11.0e-9, c2=9.0e-9)
    _healthy_out, healthy_a = transfer(healthy, GRID)
    _fault_out, fault_a = transfer(r2_doubled, GRID)
    max_delta = float(np.max(np.abs(healthy_a - fault_a)))
    assert max_delta > 1e-4


def test_perturbed_resistor_swap_preserves_output_symmetry():
    original = Components(r1=12_300.0, r2=8_700.0, c1=9.4e-9, c2=10.6e-9)
    swapped = Components(r1=original.r2, r2=original.r1, c1=original.c1, c2=original.c2)
    original_out, original_a = transfer(original, GRID)
    swapped_out, swapped_a = transfer(swapped, GRID)
    assert float(np.max(np.abs(original_out - swapped_out))) < PHY_COMPLEX_ATOL
    # Internal node A is not invariant under the same resistor exchange.
    assert float(np.max(np.abs(original_a - swapped_a))) > 1e-4


def test_phy_09_analytical_vs_nodal():
    physics = pytest.importorskip(
        "circuitmedic.physics",
        reason="PHY-09 pending: Codex analytical engine is not on this worktree",
    )
    from experiments.validation.phy09_crosscheck import PHY09_ATOL, compare_against_analytical

    errors = compare_against_analytical(physics.STATES, physics.response, GRID)
    worst = max(errors.values())
    assert worst < PHY09_ATOL, errors


@pytest.mark.parametrize(
    "kwargs",
    [
        {"r1": 0.0},
        {"r2": -1.0},
        {"c1": np.nan},
        {"c2": np.inf},
    ],
)
def test_nonphysical_components_are_rejected(kwargs):
    values = {"r1": NOMINAL.r1, "r2": NOMINAL.r2, "c1": NOMINAL.c1, "c2": NOMINAL.c2}
    values.update(kwargs)
    with pytest.raises(ValueError):
        Components(**values)
