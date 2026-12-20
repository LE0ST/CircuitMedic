"""Approved P0 metrics. Selective accuracy is null when no episode is diagnosed."""
from __future__ import annotations

from collections import defaultdict

import numpy as np

from circuitmedic.engine import THRESHOLD
from experiments.benchmarks.generator import Episode
from experiments.benchmarks.protocol import HYPOTHESIS_IDS, POLICIES, checked_partition
from experiments.benchmarks.runner import PolicyTrace


def _percentile(values: list[float], q: float) -> float:
    if not values:
        return 0.0
    return float(np.percentile(np.asarray(values, dtype=float), q))


def episode_outcome(episode: Episode, trace: PolicyTrace) -> dict[str, float | int | bool | None | str]:
    checked_partition(episode.partition_index)
    if (episode.partition_index, episode.episode_index) != (trace.partition_index, trace.episode_index):
        raise ValueError("Mismatched episode and trace")
    diagnosed = trace.stop == "diagnose"
    correct = bool(diagnosed and trace.selected_hypothesis_id == episode.hypothesis_id)
    confident = bool(diagnosed and max(trace.posterior) >= THRESHOLD)
    return {
        "hypothesis_id": episode.hypothesis_id,
        "diagnosed": diagnosed,
        "correct": correct,
        "error": bool(diagnosed and not correct),
        "abstained": trace.stop == "abstain",
        "confident_error": bool(confident and not correct),
        "ambiguous": bool(trace.groups),
        "cost": trace.cost,
        "measurements": len(trace.used),
        "brier": float(sum((p - (1.0 if hid == episode.hypothesis_id else 0.0)) ** 2
                           for hid, p in zip(HYPOTHESIS_IDS, trace.posterior))),
        "negative_readings": int(sum(value < 0.0 for value in trace.observed)),
        "selected_hypothesis_id": trace.selected_hypothesis_id,
        "stop": trace.stop,
    }


def summarize_policy(episodes: list[Episode], traces: list[PolicyTrace]) -> dict:
    if len(episodes) != len(traces) or not episodes:
        raise ValueError("Metric summary requires paired non-empty episode traces")
    if len({ep.partition_index for ep in episodes}) != 1 or len({t.policy for t in traces}) != 1:
        raise ValueError("Mixed partitions or policies")
    outcomes = [episode_outcome(episode, trace) for episode, trace in zip(episodes, traces)]
    n = len(outcomes)
    diagnosed = sum(item["diagnosed"] for item in outcomes)
    correct = sum(item["correct"] for item in outcomes)
    stop_latencies = [value for trace in traces for value in trace.stop_latencies_ms]
    select_latencies = [value for trace in traces for value in trace.select_latencies_ms]
    # One latency per controller step. The terminal check has no selection.
    step_latencies = [
        stop + select
        for trace in traces
        for stop, select in zip(trace.stop_latencies_ms, (*trace.select_latencies_ms, 0.), strict=True)
    ]
    by_hypothesis = {}
    grouped: dict[str, list] = defaultdict(list)
    for item in outcomes:
        grouped[item["hypothesis_id"]].append(item)
    for hypothesis_id in HYPOTHESIS_IDS:
        rows = grouped[hypothesis_id]
        count = len(rows)
        diagnosed_h = sum(row["diagnosed"] for row in rows)
        correct_h = sum(row["correct"] for row in rows)
        by_hypothesis[hypothesis_id] = {
            "episodes": count,
            "accuracy": (correct_h / count) if count else None,
            "coverage": (diagnosed_h / count) if count else None,
            "abstention_rate": (sum(row["abstained"] for row in rows) / count) if count else None,
        }
    return {
        "episodes": n,
        "accuracy": correct / n,
        "selective_accuracy": (correct / diagnosed) if diagnosed else None,
        "coverage": diagnosed / n,
        "error_rate": sum(item["error"] for item in outcomes) / n,
        "confident_error_rate": sum(item["confident_error"] for item in outcomes) / n,
        "abstention_rate": sum(item["abstained"] for item in outcomes) / n,
        "ambiguity_rate": sum(item["ambiguous"] for item in outcomes) / n,
        "mean_cost": float(np.mean([item["cost"] for item in outcomes])),
        "mean_measurements": float(np.mean([item["measurements"] for item in outcomes])),
        "brier_score": float(np.mean([item["brier"] for item in outcomes])),
        "negative_readings": int(sum(item["negative_readings"] for item in outcomes)),
        "latency_p50_ms": _percentile(step_latencies, 50),
        "latency_p95_ms": _percentile(step_latencies, 95),
        "shared_stop_p50_ms": _percentile(stop_latencies, 50),
        "shared_stop_p95_ms": _percentile(stop_latencies, 95),
        "selection_p50_ms": _percentile(select_latencies, 50),
        "selection_p95_ms": _percentile(select_latencies, 95),
        "by_hypothesis": by_hypothesis,
        "outcomes": outcomes,
    }


def summarize_all(episodes: list[Episode], traces_by_policy: dict[str, list[PolicyTrace]]) -> dict:
    return {
        policy: summarize_policy(episodes, traces_by_policy[policy])
        for policy in POLICIES
    }
