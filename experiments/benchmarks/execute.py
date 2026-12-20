"""Shared evaluation loop for development, calibration and final partitions."""
from __future__ import annotations

from time import perf_counter

from experiments.benchmarks.bootstrap import paired_bootstrap
from experiments.benchmarks.generator import Episode, generate_partition
from experiments.benchmarks.metrics import summarize_all
from experiments.benchmarks.protocol import (
    BOOTSTRAP_RESAMPLES,
    DEFAULT_INTERNAL_COST,
    INFERENCE_SIGMA_V,
    POLICIES,
    checked_partition,
)
from experiments.benchmarks.runner import run_episode, warmup_controller


def evaluate_partition(
    partition_index: int,
    episodes: list[Episode] | None = None,
    internal_cost: int = DEFAULT_INTERNAL_COST,
    bootstrap_resamples: int = BOOTSTRAP_RESAMPLES,
) -> dict:
    partition = checked_partition(partition_index)
    if partition_index != 0:
        if bootstrap_resamples != BOOTSTRAP_RESAMPLES:
            raise ValueError("Reserved runs require the frozen bootstrap count")
        if partition_index != 2 and (episodes is not None or internal_cost != DEFAULT_INTERNAL_COST):
            raise PermissionError("No transforms on calibration or shift partitions")
    started = perf_counter()
    if episodes is None:
        episodes = generate_partition(partition.index)
    elif any(episode.partition_index != partition.index for episode in episodes):
        raise ValueError("Evaluation received episodes from another partition")
    generation_s = perf_counter() - started
    warmup_controller(episodes[0], internal_cost=internal_cost)
    traces_by_policy = {policy: [] for policy in POLICIES}
    eval_started = perf_counter()
    for episode in episodes:
        traces = run_episode(episode, internal_cost=internal_cost)
        for policy in POLICIES:
            traces_by_policy[policy].append(traces[policy])
    evaluation_s = perf_counter() - eval_started
    metrics = summarize_all(episodes, traces_by_policy)
    bootstrap_started = perf_counter()
    bootstrap = paired_bootstrap(
        episodes, traces_by_policy, partition.index, resamples=bootstrap_resamples
    )
    public_metrics = {
        policy: {key: value for key, value in summary.items() if key != "outcomes"}
        for policy, summary in metrics.items()
    }
    return {
        "scenario": partition.name,
        "partition_index": partition.index,
        "episodes": len(episodes),
        "tolerance": partition.tolerance,
        "generation_sigma_v": episodes[0].sigma_v,
        "inference_sigma_v": INFERENCE_SIGMA_V,
        "internal_cost": internal_cost,
        "timing_s": {
            "generation": generation_s,
            "evaluation": evaluation_s,
            "bootstrap": perf_counter() - bootstrap_started,
            "total": perf_counter() - started,
        },
        "metrics": public_metrics,
        "bootstrap": bootstrap,
        "episodes_ref": episodes,
        "traces_ref": traces_by_policy,
    }
