"""Evaluate the four frozen policies on shared nodal episodes."""
from __future__ import annotations

from dataclasses import dataclass
from time import perf_counter

import numpy as np

from circuitmedic.engine import ACTIONS, IDS, choose, evaluate, posterior, prior
from experiments.benchmarks.generator import Episode
from experiments.benchmarks.protocol import BUDGET, DEFAULT_INTERNAL_COST, POLICIES, checked_partition
from experiments.benchmarks.seeds import STREAM_RANDOM, rng_for


@dataclass(frozen=True)
class PolicyTrace:
    partition_index: int
    episode_index: int
    policy: str
    stop: str
    selected_hypothesis_id: str | None
    used: tuple[int, ...]
    observed: tuple[float, ...]
    posterior: tuple[float, float, float, float, float]
    groups: tuple[tuple[str, ...], ...]
    cost: int
    stop_latencies_ms: tuple[float, ...]
    select_latencies_ms: tuple[float, ...]


def _terminal_hypothesis(stop: str, belief: np.ndarray) -> str | None:
    if stop != "diagnose":
        return None
    return IDS[int(np.argmax(belief))]


def run_policy(
    episode: Episode,
    policy: str,
    warmup: bool = False,
    internal_cost: int = DEFAULT_INTERNAL_COST,
) -> PolicyTrace:
    checked_partition(episode.partition_index)
    if policy not in POLICIES:
        raise ValueError(f"Unknown policy: {policy}")
    if episode.partition_index not in (0, 2) and internal_cost != DEFAULT_INTERNAL_COST:
        raise PermissionError("Cost sensitivity requires development or primary")
    if internal_cost <= 0:
        raise ValueError("Internal cost must be positive")
    rng = (
        rng_for(episode.partition_index, episode.episode_index, STREAM_RANDOM)
        if policy == "random"
        else None
    )
    belief = prior()
    history: list[tuple[int, float]] = []
    used: list[int] = []
    observed: list[float] = []
    stop_latencies: list[float] = []
    select_latencies: list[float] = []
    state = None
    while True:
        started = perf_counter()
        belief = posterior(prior(), history) if history else prior()
        state = evaluate(belief, used, budget=BUDGET, internal_cost=internal_cost)
        stop_latencies.append((perf_counter() - started) * 1000.0)
        if state.stop:
            break
        started = perf_counter()
        action = choose(state, policy, rng)
        select_latencies.append((perf_counter() - started) * 1000.0)
        if action is None or action in used:
            raise RuntimeError("Policy selected an invalid action")
        reading = float(episode.readings[action])
        used.append(action)
        observed.append(reading)
        history.append((action, reading))
    if warmup:
        return run_policy(episode, policy, warmup=False, internal_cost=internal_cost)
    return PolicyTrace(
        partition_index=episode.partition_index,
        episode_index=episode.episode_index,
        policy=policy,
        stop=state.stop,
        selected_hypothesis_id=_terminal_hypothesis(state.stop, belief),
        used=tuple(used),
        observed=tuple(observed),
        posterior=tuple(float(x) for x in belief),
        groups=state.groups,
        cost=int(sum(state.costs[index] for index in used)),
        stop_latencies_ms=tuple(stop_latencies),
        select_latencies_ms=tuple(select_latencies),
    )


def run_episode(episode: Episode, internal_cost: int = DEFAULT_INTERNAL_COST) -> dict[str, PolicyTrace]:
    return {policy: run_policy(episode, policy, internal_cost=internal_cost) for policy in POLICIES}


def warmup_controller(episode: Episode, repeats: int = 8, *, internal_cost: int = DEFAULT_INTERNAL_COST) -> None:
    for _ in range(repeats):
        run_episode(episode, internal_cost=internal_cost)
