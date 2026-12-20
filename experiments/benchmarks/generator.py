"""Reproducible episode generator using the independent nodal solver.

Analytical Codex transfer functions are not used to produce benchmark readings.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from circuitmedic.engine import ACTIONS, FREQUENCIES, IDS
from experiments.benchmarks.protocol import HYPOTHESIS_IDS, PARTITIONS, require_open_partition_index
from experiments.benchmarks.seeds import STREAM_COMPONENTS, STREAM_NOISE, rng_for
from experiments.validation.nodal import HYPOTHESES, Components, transfer


@dataclass(frozen=True)
class Episode:
    partition_index: int
    episode_index: int
    hypothesis_id: str
    offsets: tuple[float, float, float, float]
    noise: tuple[float, float, float, float, float, float]
    components: Components
    clean_magnitudes: tuple[float, float, float, float, float, float]
    readings: tuple[float, float, float, float, float, float]
    sigma_v: float
    tolerance: float


def hypothesis_for_index(episode_index: int) -> str:
    return HYPOTHESIS_IDS[episode_index % 5]


def apply_offsets(components: Components, offsets: np.ndarray) -> Components:
    return Components(
        r1=components.r1 * (1.0 + float(offsets[0])),
        r2=components.r2 * (1.0 + float(offsets[1])),
        c1=components.c1 * (1.0 + float(offsets[2])),
        c2=components.c2 * (1.0 + float(offsets[3])),
    )


def nodal_magnitudes(components: Components) -> np.ndarray:
    values = np.empty(6, dtype=float)
    for index, action in enumerate(ACTIONS):
        vout, va = transfer(components, action.frequency_hz)
        values[index] = abs(vout if action.node == "VOUT" else va)
    return values


def generate_episode(partition_index: int, episode_index: int) -> Episode:
    partition = require_open_partition_index(partition_index)
    if episode_index < 0 or episode_index >= partition.episodes:
        raise IndexError("Episode index is outside the frozen partition")
    hypothesis_id = hypothesis_for_index(episode_index)
    if hypothesis_id != IDS[episode_index % 5]:
        raise RuntimeError("Hypothesis order drifted from the scientific core")
    offsets = rng_for(partition_index, episode_index, STREAM_COMPONENTS).uniform(
        -partition.tolerance, partition.tolerance, size=4
    )
    noise = rng_for(partition_index, episode_index, STREAM_NOISE).standard_normal(size=6)
    components = apply_offsets(HYPOTHESES[hypothesis_id], offsets)
    clean = nodal_magnitudes(components)
    readings = clean + partition.sigma_v * noise
    return Episode(
        partition_index=partition_index,
        episode_index=episode_index,
        hypothesis_id=hypothesis_id,
        offsets=tuple(float(x) for x in offsets),
        noise=tuple(float(x) for x in noise),
        components=components,
        clean_magnitudes=tuple(float(x) for x in clean),
        readings=tuple(float(x) for x in readings),
        sigma_v=partition.sigma_v,
        tolerance=partition.tolerance,
    )


def generate_partition(partition_index: int) -> list[Episode]:
    partition = require_open_partition_index(partition_index)
    return [generate_episode(partition_index, index) for index in range(partition.episodes)]


# Imported to keep catalog frequencies aligned with the frozen engine catalog.
_ = FREQUENCIES
