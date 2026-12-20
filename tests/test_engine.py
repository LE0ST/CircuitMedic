import numpy as np
import pytest
from scipy.special import ndtr

from circuitmedic.engine import (
    ACTIONS, MEANS, evaluate, choose, entropy, update, prior, gains, episode,
)


def test_priors_and_symmetries():
    assert entropy(prior()) == pytest.approx(np.log2(5))
    p = prior(True)
    assert entropy(p) == 1
    for i in range(3):
        p = update(p, i, .123)
        np.testing.assert_array_equal(p, prior(True))
    info = gains(p)
    assert max(abs(info[:3])) < 1e-12
    assert info[4] > .999
    q = np.array([.5,0,.5,0,0])
    for i in range(3,6):
        np.testing.assert_array_equal(update(q,i,.2), q)
    assert max(abs(gains(q)[3:])) < 1e-12


def test_signed_observations_and_episode():
    assert ndtr(-MEANS[4,2]/.03) == pytest.approx(.0697882291)
    y = episode("H4", np.zeros(4), [0,0,-2,0,0,0], sigma=.03)
    assert y[2] < 0
    p = update(prior(), 2, y[2])
    assert np.isfinite(p).all() and min(p) >= 0 and abs(p.sum()-1) < 1e-12
    np.testing.assert_array_equal(y, episode("H4", np.zeros(4), [0,0,-2,0,0,0], sigma=.03))
    np.testing.assert_allclose(episode("H1", [.01,-.02,.03,.04], np.zeros(6)),
                               episode("H1", [.01,-.02,.03,.04], np.ones(6))-.01)


@pytest.mark.parametrize("policy", ["fixed","random","eig","eig_cost"])
def test_common_controller(policy):
    rng = np.random.default_rng(7)
    for row in MEANS:
        p, used = prior(), []
        while True:
            state = evaluate(p, used)
            if state.stop:
                break
            i = choose(state, policy, rng)
            assert i not in used and i in state.feasible
            used.append(i)
            p = update(p, i, row[i])
        assert state.stop == "diagnose"
        assert np.argmax(p) == np.argmin(np.sum((MEANS-row)**2,axis=1))
        assert sum(ACTIONS[i].cost for i in used) <= 6
        assert choose(state, policy, rng) is None
    assert evaluate(prior(True), [0,1,2], budget=3).stop == "abstain"
    assert evaluate(prior(True), [1], budget=2).stop == "abstain"
    assert evaluate(prior(True), [1]).groups == (("H1","H2"),)
    assert evaluate(np.array([.5,0,.5,0,0]), [4]).groups == (("H0","H2"),)


def test_fixed_and_adaptive():
    rng = np.random.default_rng(1)
    assert choose(evaluate(prior(), []), "fixed", rng) == 1
    assert choose(evaluate(prior(), [1]), "fixed", rng) == 4
    assert choose(evaluate(prior(True), [1]), "eig_cost", rng) >= 3
    assert choose(evaluate(np.array([.5,0,.5,0,0]), [4]), "eig_cost", rng) < 3


def test_quadrature():
    for p in (prior(),prior(True),update(prior(),1,.47),update(prior(),3,.72)):
        ig = gains(p)
        assert np.all((ig >= 0) & (ig <= entropy(p)+1e-12))
        np.testing.assert_allclose(ig, gains(p,64), atol=1e-4, rtol=0)


def test_log_replay_and_duplicate_guard():
    from circuitmedic.engine import posterior
    p = prior(True)
    readings = [(3, .05), (4, 1.2)]
    assert update(p, *readings[0])[2] == 0
    assert posterior(p, readings)[2] > .99
    np.testing.assert_allclose(posterior(p, readings), posterior(p, reversed(readings)))
    with pytest.raises(ValueError):
        posterior(p, readings*2)


def test_no_remaining_information_and_fixed_skip():
    state = evaluate(prior(True), [1], budget=2)
    assert state.feasible == (0,2) and state.stop == "abstain"
    state = evaluate(prior(), [1], budget=2)
    assert choose(state, "fixed") == 0
    with pytest.raises(ValueError):
        evaluate(prior(), [1,1])
    with pytest.raises(ValueError):
        evaluate(prior(), [3], budget=1)
