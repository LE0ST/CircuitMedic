"""Independent complex nodal solver for the ideal unity-gain Sallen-Key stage.

The formulation is modified nodal analysis. VIN is an independent source.
Nodes B and VOUT remain distinct unknowns. The ideal follower contributes the
constraint VB = VOUT; KCL is not written at the op-amp output.

This module does not import analytical transfer functions.
"""
from __future__ import annotations

from dataclasses import dataclass
from math import isfinite

import numpy as np

NOMINAL_R_OHM = 10_000.0
NOMINAL_C_F = 10e-9
VIN_RMS_V = 1.0
F0_HZ = 5000.0 / np.pi


@dataclass(frozen=True)
class Components:
    r1: float = NOMINAL_R_OHM
    r2: float = NOMINAL_R_OHM
    c1: float = NOMINAL_C_F
    c2: float = NOMINAL_C_F

    def __post_init__(self) -> None:
        values = (self.r1, self.r2, self.c1, self.c2)
        if not all(isfinite(value) and value > 0.0 for value in values):
            raise ValueError("Components must be finite and positive")


NOMINAL = Components()
HYPOTHESES = {
    "H0": NOMINAL,
    "H1": Components(r1=2.0 * NOMINAL_R_OHM),
    "H2": Components(r2=2.0 * NOMINAL_R_OHM),
    "H3": Components(c1=2.0 * NOMINAL_C_F),
    "H4": Components(c2=2.0 * NOMINAL_C_F),
}


def log_frequency_grid(count: int = 200, f_min_hz: float = 10.0, f_max_hz: float = 100_000.0) -> np.ndarray:
    if count < 2:
        raise ValueError("Frequency grid requires at least two points")
    return np.geomspace(f_min_hz, f_max_hz, count)


def _as_frequency_array(frequency_hz) -> np.ndarray:
    frequencies = np.asarray(frequency_hz, dtype=float)
    if frequencies.ndim == 0:
        frequencies = frequencies.reshape(1)
    if not np.all(np.isfinite(frequencies) & (frequencies >= 0.0)):
        raise ValueError("Frequency must be finite and nonnegative")
    return frequencies


def nodal_matrix(components: Components, frequency_hz: float) -> tuple[np.ndarray, np.ndarray]:
    """Return the 3x3 MNA matrix and RHS for unknowns (VA, VB, VOUT)."""
    s = 2j * np.pi * float(frequency_hz)
    g1 = 1.0 / components.r1
    g2 = 1.0 / components.r2
    y_c1 = s * components.c1
    y_c2 = s * components.c2
    # Outgoing-current KCL at A and B, then the ideal follower constraint.
    # A: (VA-VIN)/R1 + (VA-VB)/R2 + s C1 (VA-VOUT) = 0
    # B: (VB-VA)/R2 + s C2 VB = 0
    # follower: VB - VOUT = 0
    matrix = np.array(
        [
            [g1 + g2 + y_c1, -g2, -y_c1],
            [-g2, g2 + y_c2, 0.0],
            [0.0, 1.0, -1.0],
        ],
        dtype=np.complex128,
    )
    rhs = np.array([g1 * VIN_RMS_V, 0.0, 0.0], dtype=np.complex128)
    return matrix, rhs


def solve_nodes(components: Components, frequency_hz) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Solve complex VA, VB and VOUT for scalar or array frequencies. VIN = 1 V RMS."""
    frequencies = _as_frequency_array(frequency_hz)
    va = np.empty(frequencies.shape, dtype=np.complex128)
    vb = np.empty(frequencies.shape, dtype=np.complex128)
    vout = np.empty(frequencies.shape, dtype=np.complex128)
    for index, freq in enumerate(frequencies):
        matrix, rhs = nodal_matrix(components, float(freq))
        solution = np.linalg.solve(matrix, rhs)
        va[index], vb[index], vout[index] = solution
    if np.asarray(frequency_hz).ndim == 0:
        return va[0], vb[0], vout[0]
    return va, vb, vout


def transfer(components: Components, frequency_hz) -> tuple[np.ndarray, np.ndarray]:
    """Return complex (VOUT/VIN, A/VIN) from the nodal solution."""
    va, _vb, vout = solve_nodes(components, frequency_hz)
    return vout / VIN_RMS_V, va / VIN_RMS_V


def kcl_residuals(components: Components, frequency_hz: float) -> tuple[complex, complex, complex]:
    """Return KCL residuals at A and B and the follower residual VB-VOUT."""
    va, vb, vout = solve_nodes(components, frequency_hz)
    s = 2j * np.pi * float(frequency_hz)
    residual_a = (
        (va - VIN_RMS_V) / components.r1
        + (va - vb) / components.r2
        + s * components.c1 * (va - vout)
    )
    residual_b = (vb - va) / components.r2 + s * components.c2 * vb
    residual_follower = vb - vout
    return residual_a, residual_b, residual_follower
