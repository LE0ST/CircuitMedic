"""Independent NumPy SeedSequence streams for the frozen protocol."""
from __future__ import annotations

import numpy as np

from experiments.benchmarks.protocol import (
    ROOT_SEED,
    STREAM_BOOTSTRAP,
    STREAM_COMPONENTS,
    STREAM_NOISE,
    STREAM_RANDOM,
    require_open_partition_index,
)


def seed_sequence(partition_index: int, episode_index: int, stream: int) -> np.random.SeedSequence:
    require_open_partition_index(partition_index)
    return np.random.SeedSequence(ROOT_SEED, spawn_key=(partition_index, episode_index, stream))


def rng_for(partition_index: int, episode_index: int, stream: int) -> np.random.Generator:
    return np.random.default_rng(seed_sequence(partition_index, episode_index, stream))
