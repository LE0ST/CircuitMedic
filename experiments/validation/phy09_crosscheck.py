"""PHY-09 cross-check: independent nodal solver versus an analytical engine.

The analytical callable is supplied by the caller. This module never imports
Codex transfer functions to generate nodal references.
"""
from __future__ import annotations

import argparse
import importlib
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from experiments.validation.nodal import HYPOTHESES, log_frequency_grid, transfer

PHY09_ATOL = 1e-9


def _load_analytical_response(src_root: Path):
    sys.path.insert(0, str(src_root))
    physics = importlib.import_module("circuitmedic.physics")
    return physics.STATES, physics.response


def max_complex_error(analytical_out, analytical_a, nodal_out, nodal_a) -> float:
    return float(
        max(
            np.max(np.abs(analytical_out - nodal_out)),
            np.max(np.abs(analytical_a - nodal_a)),
        )
    )


def compare_against_analytical(states, response, frequencies=None) -> dict[str, float]:
    frequencies = log_frequency_grid() if frequencies is None else np.asarray(frequencies, dtype=float)
    errors = {}
    for hypothesis_id, components in HYPOTHESES.items():
        analytical_out, analytical_a = response(states[hypothesis_id], frequencies)
        nodal_out, nodal_a = transfer(components, frequencies)
        errors[hypothesis_id] = max_complex_error(
            np.asarray(analytical_out),
            np.asarray(analytical_a),
            nodal_out,
            nodal_a,
        )
    return errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run PHY-09 nodal versus analytical comparison")
    parser.add_argument(
        "--analytical-src",
        type=Path,
        required=True,
        help="Directory that contains the circuitmedic package, typically <worktree>/src",
    )
    args = parser.parse_args(argv)
    states, response = _load_analytical_response(args.analytical_src)
    errors = compare_against_analytical(states, response)
    worst = max(errors.values())
    print("PHY-09 analytical vs nodal max complex absolute error")
    for hypothesis_id, error in errors.items():
        print(f"  {hypothesis_id}: {error:.6e}")
    print(f"  worst: {worst:.6e}")
    print(f"  threshold: {PHY09_ATOL:.1e}")
    print("  status:", "PASS" if worst < PHY09_ATOL else "FAIL")
    return 0 if worst < PHY09_ATOL else 1


if __name__ == "__main__":
    raise SystemExit(main())
