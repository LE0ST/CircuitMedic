"""Freeze A protocol constants. Do not retune these values after observing results."""
from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass

PROTOCOL_VERSION = "1.1"
ROOT_SEED = 20261220
STREAM_COMPONENTS = 0
STREAM_NOISE = 1
STREAM_RANDOM = 2
STREAM_BOOTSTRAP = 3
INFERENCE_SIGMA_V = 0.010
BUDGET = 6
THRESHOLD = 0.95
MIN_EIG_BITS = 1e-6
BOOTSTRAP_RESAMPLES = 2000
POLICIES = ("random", "fixed", "eig", "eig_cost")
HYPOTHESIS_IDS = ("H0", "H1", "H2", "H3", "H4")
ACTION_IDS = ("M01", "M02", "M03", "M04", "M05", "M06")
FIXED_SEQUENCE = ("M02", "M05", "M01", "M04", "M03", "M06")
STAGE_ALLOWED_PARTITIONS = frozenset({0})  # development only until Freeze B
CALIBRATION_PARTITION = 1
FINAL_PARTITIONS = frozenset({2, 3, 4, 5})
SENSITIVITY_SIGMAS_V = (0.005, 0.015)
SENSITIVITY_INTERNAL_COSTS = (1, 3)
DEFAULT_INTERNAL_COST = 2
_OPEN_PARTITIONS = set(STAGE_ALLOWED_PARTITIONS)


@dataclass(frozen=True)
class Partition:
    index: int
    name: str
    episodes: int
    tolerance: float
    sigma_v: float
    role: str


PARTITIONS = {
    0: Partition(0, "development", 500, 0.05, 0.010, "debug"),
    1: Partition(1, "calibration", 1000, 0.05, 0.010, "threshold_check"),
    2: Partition(2, "primary", 2500, 0.05, 0.010, "final"),
    3: Partition(3, "tolerance", 1000, 0.10, 0.010, "shift"),
    4: Partition(4, "noise", 1000, 0.05, 0.030, "shift"),
    5: Partition(5, "combined", 1000, 0.10, 0.030, "shift"),
}


def partition_by_name(name: str) -> Partition:
    for partition in PARTITIONS.values():
        if partition.name == name:
            return partition
    raise ValueError(f"Unknown partition: {name}")


def open_partition_indices() -> frozenset[int]:
    return frozenset(_OPEN_PARTITIONS)


def require_stage_partition(partition: Partition) -> None:
    if partition.index not in _OPEN_PARTITIONS or partition != PARTITIONS[partition.index]:
        raise PermissionError(
            f"Partition '{partition.name}' is closed until Freeze B and Leonardo authorization"
        )


def checked_partition(index: int) -> Partition:
    partition = PARTITIONS[index]
    require_stage_partition(partition)
    return partition


@contextmanager
def authorize_calibration():
    """Open only the calibration partition for an explicit authorized run."""
    previous = set(_OPEN_PARTITIONS)
    _OPEN_PARTITIONS.add(CALIBRATION_PARTITION)
    try:
        yield
    finally:
        _OPEN_PARTITIONS.clear()
        _OPEN_PARTITIONS.update(previous)


@contextmanager
def authorize_final():
    """Open primary, shift and primary-based sensitivity partitions. Calibration stays independent."""
    previous = set(_OPEN_PARTITIONS)
    _OPEN_PARTITIONS.update(FINAL_PARTITIONS)
    try:
        yield
    finally:
        _OPEN_PARTITIONS.clear()
        _OPEN_PARTITIONS.update(previous)
