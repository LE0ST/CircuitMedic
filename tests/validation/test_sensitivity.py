"""Sensitivity and authorization checks that never draw reserved episodes."""
from __future__ import annotations

from dataclasses import replace

import numpy as np
import pytest

from experiments.benchmarks.generator import generate_episode
from experiments.benchmarks.protocol import (
    DEFAULT_INTERNAL_COST,
    INFERENCE_SIGMA_V,
    SENSITIVITY_INTERNAL_COSTS,
    SENSITIVITY_SIGMAS_V,
    authorize_calibration,
    authorize_final,
    checked_partition,
    open_partition_indices,
)
from experiments.benchmarks.run_calibration import main as calibration_main
from experiments.benchmarks.run_final import main as final_main
from experiments.benchmarks.runner import run_policy
from experiments.benchmarks.sensitivity import (
    noise_sensitivity_episodes,
    planned_sensitivity_grid,
    rescale_noise,
)


def test_planned_sensitivity_grid_matches_freeze_a():
    grid = planned_sensitivity_grid()
    assert grid["noise_sigma_v"] == (0.005, 0.015)
    assert grid["internal_cost"] == (1, 3)
    assert grid["inference_sigma_v"] == (INFERENCE_SIGMA_V,)
    assert SENSITIVITY_SIGMAS_V == (0.005, 0.015)
    assert SENSITIVITY_INTERNAL_COSTS == (1, 3)
    assert DEFAULT_INTERNAL_COST == 2


def test_noise_transform_reuses_physics_and_standardized_noise():
    episode = generate_episode(0, 8)
    for sigma in SENSITIVITY_SIGMAS_V:
        transformed = rescale_noise(episode, sigma)
        assert transformed.offsets == episode.offsets
        assert transformed.noise == episode.noise
        assert transformed.components == episode.components
        assert transformed.clean_magnitudes == episode.clean_magnitudes
        np.testing.assert_allclose(
            transformed.readings,
            np.asarray(episode.clean_magnitudes) + sigma * np.asarray(episode.noise),
        )
        assert transformed.sigma_v == sigma
    restored = noise_sensitivity_episodes([episode], 0.010)[0]
    np.testing.assert_allclose(restored.readings, episode.readings)


def test_cost_sensitivity_changes_internal_cost_only():
    episode = generate_episode(0, 9)
    default = run_policy(episode, "fixed")
    cheap = run_policy(episode, "fixed", internal_cost=1)
    expensive = run_policy(episode, "fixed", internal_cost=3)
    assert default.cost == sum(1 if index < 3 else 2 for index in default.used)
    assert cheap.cost == sum(1 if index < 3 else 1 for index in cheap.used)
    assert expensive.cost == sum(1 if index < 3 else 3 for index in expensive.used)


def test_calibration_and_final_gates_are_independent_and_sealed(monkeypatch):
    sentinel = replace(generate_episode(0, 0), partition_index=1)

    def fail(*args, **kwargs):
        pytest.fail("Reached a reserved draw")

    monkeypatch.setattr("experiments.benchmarks.seeds.np.random.SeedSequence", fail)
    monkeypatch.setattr("experiments.benchmarks.generator.rng_for", fail)
    monkeypatch.setattr("experiments.benchmarks.generator.nodal_magnitudes", fail)
    with pytest.raises(PermissionError):
        calibration_main([])
    with pytest.raises(PermissionError):
        final_main([])
    assert open_partition_indices() == frozenset({0})
    with authorize_calibration():
        checked_partition(1)
        with pytest.raises(PermissionError):
            checked_partition(2)
        assert 1 in open_partition_indices()
        assert 2 not in open_partition_indices()
    with authorize_final():
        checked_partition(2)
        with pytest.raises(PermissionError):
            checked_partition(1)
        assert 2 in open_partition_indices()
        assert 1 not in open_partition_indices()
    assert open_partition_indices() == frozenset({0})
    with pytest.raises(PermissionError):
        rescale_noise(sentinel, 0.005)
