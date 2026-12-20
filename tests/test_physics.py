from dataclasses import replace
from itertools import product

import numpy as np
import pytest

from circuitmedic.physics import Circuit, F0, STATES, response


def test_phy_01_to_05():
    c = Circuit()
    assert c.natural_hz == pytest.approx(1591.549431, abs=.001)
    assert c.q == pytest.approx(.5, abs=1e-12)
    assert c.half_power_hz == pytest.approx(1024.312067, abs=.001)
    out, a = response(c, [0, F0, c.half_power_hz])
    np.testing.assert_allclose(out[:2], [1, -.5j], atol=1e-14)
    assert a[0] == 1
    assert abs(out[2]) == pytest.approx(2**-.5)


def test_nominal_signatures():
    actual = [np.abs(response(c, F0)) for c in STATES.values()]
    expected = [[.5,.707107],[.316228,.447214],[.316228,.707107],
                [.447214,.632456],[.242536,.542326]]
    np.testing.assert_allclose(actual, expected, atol=5e-7, rtol=0)


def test_phy_06_to_08():
    f = np.geomspace(10, 100000, 200)
    h0, h1, h2 = [response(STATES[k], f) for k in ('H0','H1','H2')]
    assert np.max(abs(h1[0]-h2[0])) < 1e-10
    assert np.max(abs(h0[1]-h2[1])) < 1e-10
    assert abs(response(STATES['H2'], F0)[1])-abs(response(STATES['H1'], F0)[1]) > .25
    c = Circuit(20200, 9800, 9.7e-9, 10.2e-9)
    swapped = replace(c, r1=c.r2, r2=c.r1)
    assert max(abs(response(c,f)[0]-response(swapped,f)[0])) < 1e-10
    healthy = replace(c, r1=c.r2)
    assert max(abs(response(healthy,f)[1]-response(swapped,f)[1])) > 1e-4


@pytest.mark.parametrize("c", STATES.values())
def test_phy_09_kcl_crosscheck(c):
    # Local numerical check only. Grok owns the independent audit.
    f = np.geomspace(10, 1e5, 200)
    out, a = response(c, f)
    for i, hz in enumerate(f):
        s = 2j*np.pi*hz
        g, h = 1/c.r1, 1/c.r2
        matrix = [[g+h+s*c.c1, -h, -s*c.c1],
                  [-h, h+s*c.c2, 0], [0, 1, -1]]
        va, vb, vo = np.linalg.solve(matrix, [g,0,0])
        assert max(abs(va-a[i]), abs(vo-out[i]), abs(vb-vo)) < 1e-9


@pytest.mark.parametrize("key,value", list(product(('r1','r2','c1','c2'), (0,-1,np.nan,np.inf))))
def test_phy_10(key,value):
    with pytest.raises(ValueError):
        Circuit(**{key:value})
    with pytest.raises(ValueError):
        response(Circuit(), -1)

