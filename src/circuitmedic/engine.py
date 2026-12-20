"""P0 simulation and nominal Bayesian controller. Action indices are zero based."""
from dataclasses import astuple, dataclass
from functools import lru_cache

import numpy as np
from scipy.special import entr, logsumexp, roots_hermitenorm, softmax

from .physics import Circuit, F0, STATES, response

SIGMA = .010
THRESHOLD = .95
BUDGET = 6
FIXED = (1, 4, 0, 3, 2, 5)
FREQUENCIES = (500., F0, 5000.)
IDS = tuple(STATES)


@dataclass(frozen=True)
class Action:
    id: str
    node: str
    frequency_hz: float
    cost: int


ACTIONS = tuple(Action(f"M{i+1:02}", "VOUT" if i < 3 else "A",
                       FREQUENCIES[i % 3], 1 if i < 3 else 2)
                for i in range(6))


def signature(c):
    return np.abs(response(c, FREQUENCIES)).ravel()


MEANS = np.stack([signature(c) for c in STATES.values()])
MEANS.flags.writeable = False


def episode(h, offsets, noise, sigma=SIGMA):
    """Simulate once for the lab. Benchmark uses Grok's separate nodal solver."""
    offsets, noise = np.asarray(offsets), np.asarray(noise)
    if (offsets.shape != (4,) or noise.shape != (6,) or not np.isfinite(noise).all()
            or not np.isfinite(sigma) or sigma < 0):
        raise ValueError("Expected four relative offsets, six standard errors and valid sigma")
    c = Circuit(*(np.array(astuple(STATES[h]))*(1+offsets)))
    return signature(c) + sigma*noise


def prior(guided=False):
    return np.array([0.,.5,.5,0.,0.]) if guided else np.full(5,.2)


def _logs(p):
    p = np.asarray(p, dtype=float)
    if p.shape != (5,) or (p < 0).any() or abs(p.sum()-1) > 1e-12 or not np.isfinite(p).all():
        raise ValueError("Invalid belief vector")
    return np.log(p, where=p > 0, out=np.full_like(p, -np.inf))


def entropy(p):
    return float(entr(p).sum()/np.log(2))


def update(p, action, value_v):
    return posterior(p, [(action, value_v)])


def posterior(initial, readings):
    """Replay the short history in log space to retain extreme likelihood ratios."""
    logs = _logs(initial)
    seen = set()
    for action, value_v in readings:
        if action in seen or action not in range(6) or not np.isfinite(value_v):
            raise ValueError("Invalid or repeated measurement")
        seen.add(action)
        logs -= .5*((value_v-MEANS[:,action])/SIGMA)**2
    return softmax(logs)


@lru_cache(maxsize=4)
def _quadrature(order):
    z, w = roots_hermitenorm(order)
    # Axes: action, generating hypothesis, quadrature point, candidate hypothesis.
    mu = MEANS.T
    delta = (mu[:,:,None]-mu[:,None,:])/SIGMA
    log_ratio = -.5*delta[:,:,None,:]**2 - delta[:,:,None,:]*z[None,None,:,None]
    return log_ratio, w/w.sum()


def gains(p, order=32):
    """Mutual information in bits for each action under the nominal likelihood."""
    ratios, weights = _quadrature(order)
    log_mix = logsumexp(ratios + _logs(p), axis=-1)
    bits = -(log_mix @ weights @ p)/np.log(2)
    return np.clip(bits, 0., entropy(p))


@dataclass(frozen=True)
class Evaluation:
    stop: str | None
    feasible: tuple[int, ...]
    costs: tuple[int, ...]
    groups: tuple[tuple[str, ...], ...]
    information: tuple[float, ...]


def evaluate(p, used, budget=BUDGET, internal_cost=2):
    """Common stopping rule, including for random and fixed policies."""
    _logs(p)
    used = tuple(used)
    if len(set(used)) != len(used) or any(i not in range(6) for i in used):
        raise ValueError("Invalid action history")
    costs = (1,)*3 + (internal_cost,)*3
    left = budget - sum(costs[i] for i in used)
    if left < 0 or internal_cost <= 0:
        raise ValueError("Invalid budget or costs")
    feasible = tuple(i for i,c in enumerate(costs) if i not in used and c <= left)
    top = int(np.argmax(p))
    groups = ()
    if used:
        for a,b in ((1,2),(0,2)):
            if (top in (a,b) and min(p[a],p[b]) > 0
                    and np.allclose(MEANS[a,list(used)], MEANS[b,list(used)], rtol=0, atol=1e-12)):
                groups = ((IDS[a], IDS[b]),)
    info = tuple(map(float, gains(p)))
    stop = None
    if p[top] >= THRESHOLD and not groups:
        stop = "diagnose"
    elif not feasible or max(info[i] for i in feasible) < 1e-6:
        stop = "abstain"
    return Evaluation(stop, feasible, costs, groups, info)


def choose(state, policy, rng=None):
    if state.stop:
        return None
    if policy == "random":
        if rng is None:
            raise ValueError("Random policy requires its own seeded generator")
        return int(rng.choice(state.feasible))
    if policy == "fixed":
        return next(i for i in FIXED if i in state.feasible)
    if policy not in ("eig","eig_cost"):
        raise ValueError("Unknown policy")

    def rank(i):
        cost = state.costs[i]
        score = state.information[i] / (cost if policy == "eig_cost" else 1)
        return (-score, cost, i)

    return min(state.feasible, key=rank)
