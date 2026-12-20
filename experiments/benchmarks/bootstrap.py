"""Paired whole-episode bootstrap with frozen 95% percentile intervals."""
from __future__ import annotations

import numpy as np

from experiments.benchmarks.generator import Episode
from experiments.benchmarks.metrics import episode_outcome
from experiments.benchmarks.protocol import BOOTSTRAP_RESAMPLES, POLICIES, require_open_partition_index
from experiments.benchmarks.runner import PolicyTrace
from experiments.benchmarks.seeds import STREAM_BOOTSTRAP, rng_for

CLAIM_ACCURACY_MARGIN = -0.02
BOOTSTRAP_METRICS = ("accuracy", "mean_cost", "coverage", "abstention_rate", "brier_score")


def _policy_arrays(episodes: list[Episode], traces: list[PolicyTrace]) -> dict[str, np.ndarray]:
    outcomes = [episode_outcome(episode, trace) for episode, trace in zip(episodes, traces)]
    return {
        "accuracy": np.asarray([item["correct"] for item in outcomes], dtype=float),
        "mean_cost": np.asarray([item["cost"] for item in outcomes], dtype=float),
        "coverage": np.asarray([item["diagnosed"] for item in outcomes], dtype=float),
        "abstention_rate": np.asarray([item["abstained"] for item in outcomes], dtype=float),
        "brier_score": np.asarray([item["brier"] for item in outcomes], dtype=float),
    }


def paired_bootstrap(
    episodes: list[Episode],
    traces_by_policy: dict[str, list[PolicyTrace]],
    partition_index: int,
    resamples: int = BOOTSTRAP_RESAMPLES,
) -> dict:
    require_open_partition_index(partition_index)
    n = len(episodes)
    if n == 0 or any(len(traces_by_policy[policy]) != n for policy in POLICIES):
        raise ValueError("Paired bootstrap requires one trace per policy and episode")
    for index, episode in enumerate(episodes):
        if episode.partition_index != partition_index:
            raise ValueError("Paired bootstrap received an episode from another partition")
        for policy in POLICIES:
            trace = traces_by_policy[policy][index]
            if trace.policy != policy or trace.episode_index != episode.episode_index:
                raise ValueError("Paired bootstrap traces are not aligned with policies")
    rng = rng_for(partition_index, 0, STREAM_BOOTSTRAP)
    arrays = {policy: _policy_arrays(episodes, traces_by_policy[policy]) for policy in POLICIES}
    draws = {
        policy: {metric: np.empty(resamples, dtype=float) for metric in BOOTSTRAP_METRICS}
        for policy in POLICIES
    }
    comparisons = {
        comparator: {
            "savings": np.empty(resamples, dtype=float),
            "accuracy_difference": np.empty(resamples, dtype=float),
        }
        for comparator in ("random", "fixed", "eig")
    }
    for replicate in range(resamples):
        indices = rng.integers(0, n, size=n)
        replicate_metrics = {
            policy: {metric: float(values[indices].mean()) for metric, values in arrays[policy].items()}
            for policy in POLICIES
        }
        for policy in POLICIES:
            for metric in BOOTSTRAP_METRICS:
                draws[policy][metric][replicate] = replicate_metrics[policy][metric]
        for comparator in comparisons:
            comparisons[comparator]["savings"][replicate] = (
                replicate_metrics[comparator]["mean_cost"] - replicate_metrics["eig_cost"]["mean_cost"]
            )
            comparisons[comparator]["accuracy_difference"][replicate] = (
                replicate_metrics["eig_cost"]["accuracy"] - replicate_metrics[comparator]["accuracy"]
            )
    intervals = {
        policy: {
            metric: {
                "low": float(np.percentile(values, 2.5)),
                "high": float(np.percentile(values, 97.5)),
            }
            for metric, values in metrics.items()
        }
        for policy, metrics in draws.items()
    }
    comparison_intervals = {}
    for comparator, payload in comparisons.items():
        savings_low = float(np.percentile(payload["savings"], 2.5))
        accuracy_low = float(np.percentile(payload["accuracy_difference"], 2.5))
        comparison_intervals[comparator] = {
            "savings": {
                "low": savings_low,
                "high": float(np.percentile(payload["savings"], 97.5)),
            },
            "accuracy_difference": {
                "low": accuracy_low,
                "high": float(np.percentile(payload["accuracy_difference"], 97.5)),
            },
            "development_claim_gate": {
                "savings_lower_bound_positive": savings_low > 0.0,
                "accuracy_difference_above_margin": accuracy_low > CLAIM_ACCURACY_MARGIN,
                "note": "Development intervals are exploratory and are not confirmatory claims.",
            },
        }
    return {
        "resamples": resamples,
        "paired": True,
        "unit": "episode",
        "intervals": intervals,
        "eig_cost_comparisons": comparison_intervals,
    }
