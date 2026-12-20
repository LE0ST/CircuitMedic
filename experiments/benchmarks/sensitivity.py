"""Paired sensitivity transforms that reuse physical cases and standardized noise."""
from __future__ import annotations

from dataclasses import replace

from experiments.benchmarks.generator import Episode
from experiments.benchmarks.protocol import (
    INFERENCE_SIGMA_V,
    SENSITIVITY_INTERNAL_COSTS,
    SENSITIVITY_SIGMAS_V,
    checked_partition,
)


def rescale_noise(episode: Episode, sigma_v: float) -> Episode:
    """Keep offsets, components and standard normals; change only the observation scale."""
    checked_partition(episode.partition_index)
    if episode.partition_index not in (0, 2):
        raise PermissionError("Sensitivities may only reuse development or primary cases")
    if sigma_v < 0:
        raise ValueError("Noise sigma must be nonnegative")
    readings = tuple(
        clean + sigma_v * noise
        for clean, noise in zip(episode.clean_magnitudes, episode.noise)
    )
    return replace(episode, readings=readings, sigma_v=sigma_v)


def assert_shared_physics(base: Episode, transformed: Episode) -> None:
    if (
        base.partition_index != transformed.partition_index
        or base.episode_index != transformed.episode_index
        or base.hypothesis_id != transformed.hypothesis_id
        or base.offsets != transformed.offsets
        or base.noise != transformed.noise
        or base.components != transformed.components
        or base.clean_magnitudes != transformed.clean_magnitudes
        or base.tolerance != transformed.tolerance
    ):
        raise ValueError("Sensitivity transform changed a shared physical case")


def noise_sensitivity_episodes(episodes: list[Episode], sigma_v: float) -> list[Episode]:
    transformed = [rescale_noise(episode, sigma_v) for episode in episodes]
    for base, item in zip(episodes, transformed):
        assert_shared_physics(base, item)
    return transformed


def planned_sensitivity_grid() -> dict[str, tuple]:
    return {
        "noise_sigma_v": SENSITIVITY_SIGMAS_V,
        "internal_cost": SENSITIVITY_INTERNAL_COSTS,
        "inference_sigma_v": (INFERENCE_SIGMA_V,),
        "reuse": ("offsets", "components", "standardized_noise"),
    }
