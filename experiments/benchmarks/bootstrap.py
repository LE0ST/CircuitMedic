"""Paired whole-episode bootstrap with frozen 95% percentile intervals."""
from __future__ import annotations

import numpy as np

from experiments.benchmarks.generator import Episode
from experiments.benchmarks.metrics import episode_outcome
from experiments.benchmarks.protocol import BOOTSTRAP_RESAMPLES, POLICIES, checked_partition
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
    checked_partition(partition_index)
    n = len(episodes)
    if not n or any(ep.partition_index != partition_index for ep in episodes):
        raise ValueError("Bootstrap requires one nonempty partition")
    if len({ep.episode_index for ep in episodes}) != n:
        raise ValueError("Duplicate source episode")
    for policy in POLICIES:
        traces = traces_by_policy[policy]
        if len(traces) != n or any(t.policy != policy for t in traces):
            raise ValueError("Incomplete or mislabeled policy traces")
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
