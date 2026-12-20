"""Complex transfer functions of the ideal unity-gain low-pass stage."""
from dataclasses import dataclass, astuple, replace
from math import isfinite, pi, sqrt
from types import MappingProxyType

import numpy as np


@dataclass(frozen=True)
class Circuit:
    r1: float = 10000.
    r2: float = 10000.
    c1: float = 1e-8
    c2: float = 1e-8

    def __post_init__(self):
        if not all(isfinite(x) and x > 0 for x in astuple(self)):
            raise ValueError("Components must be finite and positive")

    @property
    def time_scale(self):
        return sqrt(self.r1*self.r2*self.c1*self.c2)

    @property
    def natural_hz(self):
        return 1/(2*pi*self.time_scale)

    @property
    def q(self):
        return self.time_scale/(self.c2*(self.r1+self.r2))

    @property
    def half_power_hz(self):
        b = 1/self.q**2 - 2
        return self.natural_hz * sqrt(2/(sqrt(b*b+4)+b))


NOMINAL = Circuit()
F0 = NOMINAL.natural_hz
STATES = MappingProxyType({
    "H0": NOMINAL,
    **{f"H{i}": replace(NOMINAL, **{key: 2*getattr(NOMINAL, key)})
       for i, key in enumerate(("r1", "r2", "c1", "c2"), 1)}
})


def response(c: Circuit, frequency_hz):
    """Return complex (VOUT/VIN, A/VIN) for scalar or array frequencies."""
    f = np.asarray(frequency_hz, dtype=float)
    if not np.all(np.isfinite(f) & (f >= 0)):
        raise ValueError("Frequency must be finite and nonnegative")
    s = 2j*pi*f
    out = 1/(1 + s*c.c2*(c.r1+c.r2) + (s*c.time_scale)**2)
    # Cancel the common factor exactly only when C1 == C2.
    a = 1/(1+s*c.r1*c.c2) if c.c1 == c.c2 else (1+s*c.r2*c.c2)*out
    return out, a
