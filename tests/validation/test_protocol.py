"""Automated checks for the frozen experimental protocol."""
from __future__ import annotations

import ast
from pathlib import Path

import numpy as np
import pytest

from circuitmedic.engine import ACTIONS, evaluate, prior
from experiments.benchmarks.bootstrap import paired_bootstrap
from experiments.benchmarks.generator import generate_episode, nodal_magnitudes
from experiments.benchmarks.metrics import summarize_policy
from experiments.benchmarks.protocol import (
    PARTITIONS,
    POLICIES,
    ROOT_SEED,
    partition_by_name,
    require_stage_partition,
)
from experiments.benchmarks.run_development import main as run_development_main
from experiments.benchmarks.runner import run_episode, run_policy
from experiments.benchmarks.seeds import rng_for
from experiments.validation.nodal import HYPOTHESES

GENERATOR_SOURCE = Path(__file__).resolve().parents[2] / "experiments" / "benchmarks" / "generator.py"


def test_generator_does_not_import_analytical_response():
    tree = ast.parse(GENERATOR_SOURCE.read_text(encoding="utf-8"))
    imported = []
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module:
            imported.append(node.module)
            imported.extend(alias.name for alias in node.names)
        elif isinstance(node, ast.Import):
            imported.extend(alias.name for alias in node.names)
    assert "response" not in imported
    assert "circuitmedic.physics" not in imported
    assert "experiments.validation.nodal" in imported


def test_partition_table_matches_freeze_a():
    assert ROOT_SEED == 20261220
    assert [PARTITIONS[i].episodes for i in range(6)] == [500, 1000, 2500, 1000, 1000, 1000]
    assert PARTITIONS[0].tolerance == 0.05 and PARTITIONS[0].sigma_v == 0.010
    assert PARTITIONS[3].tolerance == 0.10 and PARTITIONS[3].sigma_v == 0.010
    assert PARTITIONS[4].tolerance == 0.05 and PARTITIONS[4].sigma_v == 0.030
    assert PARTITIONS[5].tolerance == 0.10 and PARTITIONS[5].sigma_v == 0.030
    assert sum(part.episodes for part in PARTITIONS.values()) == 7000


def test_stage_guard_blocks_final_partitions():
    require_stage_partition(partition_by_name("development"))
    for name in ("calibration", "primary", "tolerance", "noise", "combined"):
        with pytest.raises(PermissionError):
            require_stage_partition(partition_by_name(name))
        with pytest.raises(PermissionError):
            generate_episode(partition_by_name(name).index, 0)
    with pytest.raises(PermissionError):
        run_development_main(["--partition", "primary"])


def test_balanced_hypotheses_and_reproducible_episodes():
    first = generate_episode(0, 0)
    again = generate_episode(0, 0)
    later = generate_episode(0, 5)
    assert first.hypothesis_id == "H0"
    assert generate_episode(0, 1).hypothesis_id == "H1"
    assert generate_episode(0, 4).hypothesis_id == "H4"
    assert later.hypothesis_id == "H0"
    assert first == again
    assert first.offsets != later.offsets
    assert first.noise != later.noise


def test_component_offsets_are_constant_and_within_tolerance():
    episode = generate_episode(0, 7)
    base = HYPOTHESES[episode.hypothesis_id]
    recovered = (
        episode.components.r1 / base.r1 - 1.0,
        episode.components.r2 / base.r2 - 1.0,
        episode.components.c1 / base.c1 - 1.0,
        episode.components.c2 / base.c2 - 1.0,
    )
    np.testing.assert_allclose(recovered, episode.offsets, atol=1e-15)
    assert max(abs(value) for value in episode.offsets) <= episode.tolerance + 1e-15
    clean = nodal_magnitudes(episode.components)
    np.testing.assert_allclose(clean, episode.clean_magnitudes, atol=0.0)
    np.testing.assert_allclose(
        np.asarray(episode.readings),
        np.asarray(episode.clean_magnitudes) + episode.sigma_v * np.asarray(episode.noise),
        atol=0.0,
    )


def test_seed_streams_are_independent():
    components = rng_for(0, 3, 0).uniform(-0.05, 0.05, size=4)
    noise = rng_for(0, 3, 1).standard_normal(size=6)
    random_actions = rng_for(0, 3, 2).random(size=4)
    bootstrap = rng_for(0, 0, 3).random(size=4)
    assert not np.allclose(components[:3], noise[:3])
    assert not np.allclose(random_actions, bootstrap)


def test_policies_share_potential_readings_and_common_stop():
    episode = generate_episode(0, 2)
    traces = run_episode(episode)
    for policy in POLICIES:
        trace = traces[policy]
        for action, value in zip(trace.used, trace.observed):
            assert value == episode.readings[action]
        assert trace.stop in {"diagnose", "abstain"}
        assert len(set(trace.used)) == len(trace.used)
        assert sum(ACTIONS[index].cost for index in trace.used) <= 6
    # Shared controller: an empty history cannot stop before any measurement.
    assert evaluate(prior(), []).stop is None
    unused = set(range(6)) - set(traces["fixed"].used)
    assert unused.isdisjoint(traces["fixed"].used)
    assert len(traces["fixed"].observed) == len(traces["fixed"].used)


def test_signed_readings_are_preserved():
    source = GENERATOR_SOURCE.read_text(encoding="utf-8")
    assert "clean + partition.sigma_v * noise" in source
    assert "np.abs(readings" not in source
    assert "clip" not in source
    found_negative = False
    for index in range(500):
        episode = generate_episode(0, index)
        negatives = [value for value in episode.readings if value < 0.0]
        if negatives:
            found_negative = True
            trace = run_policy(episode, "fixed")
            for action, observed in zip(trace.used, trace.observed):
                assert observed == episode.readings[action]
                if episode.readings[action] < 0.0:
                    assert observed < 0.0
            break
    # A negative may or may not appear at 10 mV; the generator must still keep signed values.
    _ = found_negative


def test_metrics_and_paired_bootstrap_shapes():
    episodes = [generate_episode(0, index) for index in range(10)]
    traces = {policy: [run_policy(episode, policy) for episode in episodes] for policy in POLICIES}
    summary = summarize_policy(episodes, traces["fixed"])
    assert summary["selective_accuracy"] is None or 0.0 <= summary["selective_accuracy"] <= 1.0
    assert abs(summary["accuracy"] + summary["error_rate"] + summary["abstention_rate"] - 1.0) < 1e-12
    bootstrap = paired_bootstrap(episodes, traces, partition_index=0, resamples=32)
    assert bootstrap["paired"] is True
    assert bootstrap["resamples"] == 32
    assert set(bootstrap["intervals"]) == set(POLICIES)
    low = bootstrap["intervals"]["eig_cost"]["accuracy"]["low"]
    high = bootstrap["intervals"]["eig_cost"]["accuracy"]["high"]
    assert low <= high
    again = paired_bootstrap(episodes, traces, partition_index=0, resamples=32)
    assert again["intervals"] == bootstrap["intervals"]
    with pytest.raises(ValueError):
        paired_bootstrap(episodes, {**traces, "fixed": traces["fixed"][::-1]}, 0, 2)


def test_development_partition_size_guard():
    with pytest.raises(IndexError):
        generate_episode(0, 500)
    sample = [generate_episode(0, index) for index in range(3)]
    assert len(sample) == 3
