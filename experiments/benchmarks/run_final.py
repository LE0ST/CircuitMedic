"""Final evaluation runner. Primary, shift and reserved sensitivities stay closed by default."""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
for path in (ROOT / "src", ROOT):
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))

from experiments.benchmarks.execute import evaluate_partition
from experiments.benchmarks.export import write_results
from experiments.benchmarks.protocol import (
    SENSITIVITY_INTERNAL_COSTS,
    SENSITIVITY_SIGMAS_V,
    authorize_final,
)
from experiments.benchmarks.sensitivity import noise_sensitivity_episodes


def run_final(authorize: bool = False) -> dict:
    if authorize is not True:
        raise PermissionError("Explicit final authorization required")
    with authorize_final():
        primary = evaluate_partition(2)
        primary_episodes = primary.pop("episodes_ref")
        primary.pop("traces_ref")
        shifts = {name: evaluate_partition(index) for index, name in ((3, "tolerance"), (4, "noise"), (5, "combined"))}
        for payload in shifts.values():
            payload.pop("episodes_ref", None)
            payload.pop("traces_ref", None)
        noise = {}
        for sigma in SENSITIVITY_SIGMAS_V:
            transformed = noise_sensitivity_episodes(primary_episodes, sigma)
            result = evaluate_partition(2, episodes=transformed)
            result.pop("episodes_ref", None)
            result.pop("traces_ref", None)
            result["scenario"] = f"primary_noise_{int(sigma * 1000)}mv"
            noise[result["scenario"]] = result
        costs = {}
        for internal_cost in SENSITIVITY_INTERNAL_COSTS:
            result = evaluate_partition(2, episodes=primary_episodes, internal_cost=internal_cost)
            result.pop("episodes_ref", None)
            result.pop("traces_ref", None)
            result["scenario"] = f"primary_cost_{internal_cost}"
            costs[result["scenario"]] = result
    payload = {
        "primary": primary,
        "shifts": shifts,
        "noise_sensitivity": noise,
        "cost_sensitivity": costs,
        "notes": [
            "Secondary analyses reuse primary physical cases and standardized noise.",
            "Inference sigma remains 0.010 V under every shift and sensitivity.",
        ],
    }
    path = write_results("final.json", payload)
    payload["export_path"] = str(path)
    return payload


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(allow_abbrev=False, description="Run final evaluation only after explicit authorization")
    parser.add_argument("--authorize-final", action="store_true")
    args = parser.parse_args(argv)
    if not args.authorize_final:
        raise PermissionError("Final evaluation is closed until Freeze B and Leonardo authorization")
    payload = run_final(authorize=True)
    print(f"exported {payload['export_path']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
