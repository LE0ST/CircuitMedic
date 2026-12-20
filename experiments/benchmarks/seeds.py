"""Independent NumPy SeedSequence streams for the frozen protocol."""
from __future__ import annotations

import numpy as np

from experiments.benchmarks.protocol import (
    ROOT_SEED, checked_partition,
    STREAM_BOOTSTRAP,
    STREAM_COMPONENTS,
    STREAM_NOISE,
    STREAM_RANDOM,
)


def seed_sequence(partition_index: int, episode_index: int, stream: int) -> np.random.SeedSequence:
    partition = checked_partition(partition_index)
    if not 0 <= episode_index < partition.episodes or stream not in range(4):
        raise ValueError("Invalid episode or seed stream")
    return np.random.SeedSequence(ROOT_SEED, spawn_key=(partition_index, episode_index, stream))


def rng_for(partition_index: int, episode_index: int, stream: int) -> np.random.Generator:
    return np.random.default_rng(seed_sequence(partition_index, episode_index, stream))
