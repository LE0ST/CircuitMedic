"""Validate Freeze A sensitivity transforms on development episodes only."""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
for path in (ROOT / "src", ROOT):
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))

from experiments.benchmarks.execute import evaluate_partition
from experiments.benchmarks.export import write_results
from experiments.benchmarks.generator import generate_partition
from experiments.benchmarks.protocol import (
    BOOTSTRAP_RESAMPLES,
    SENSITIVITY_INTERNAL_COSTS,
    SENSITIVITY_SIGMAS_V,
    checked_partition,
)
from experiments.benchmarks.sensitivity import noise_sensitivity_episodes, planned_sensitivity_grid


def run_development_sensitivity(bootstrap_resamples: int = BOOTSTRAP_RESAMPLES) -> dict:
    checked_partition(0)
    episodes = generate_partition(0)
    baseline = evaluate_partition(0, episodes=episodes, bootstrap_resamples=bootstrap_resamples)
    baseline.pop("episodes_ref", None)
    baseline.pop("traces_ref", None)
    noise = {}
    for sigma in SENSITIVITY_SIGMAS_V:
        transformed = noise_sensitivity_episodes(episodes, sigma)
        result = evaluate_partition(0, episodes=transformed, bootstrap_resamples=bootstrap_resamples)
        result.pop("episodes_ref", None)
        result.pop("traces_ref", None)
        result["scenario"] = f"development_noise_{int(sigma * 1000)}mv"
        noise[result["scenario"]] = result
    costs = {}
    for internal_cost in SENSITIVITY_INTERNAL_COSTS:
        result = evaluate_partition(
            0, episodes=episodes, internal_cost=internal_cost, bootstrap_resamples=bootstrap_resamples
        )
        result.pop("episodes_ref", None)
        result.pop("traces_ref", None)
        result["scenario"] = f"development_cost_{internal_cost}"
        costs[result["scenario"]] = result
    payload = {
        "baseline": baseline,
        "noise_sensitivity": noise,
        "cost_sensitivity": costs,
        "grid": planned_sensitivity_grid(),
        "notes": [
            "Development sensitivity is an implementation check only.",
            "Reserved primary cases were not generated.",
        ],
    }
    path = write_results("development_sensitivity.json", payload)
    payload["export_path"] = str(path)
    return payload


def main(argv: list[str] | None = None) -> int:
    payload = run_development_sensitivity()
    print(f"exported {payload['export_path']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
