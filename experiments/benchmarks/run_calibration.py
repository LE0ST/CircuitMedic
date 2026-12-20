"""Calibration runner. Partition 1 stays closed unless explicitly authorized."""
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
from experiments.benchmarks.protocol import THRESHOLD, authorize_calibration


def run_calibration(authorize: bool = False) -> dict:
    if authorize is not True:
        raise PermissionError("Explicit calibration authorization required")
    with authorize_calibration():
        payload = evaluate_partition(1)
    payload.pop("episodes_ref", None)
    payload.pop("traces_ref", None)
    payload["threshold"] = THRESHOLD
    payload["threshold_changed"] = False
    payload["notes"] = [
        "Calibration inspects the frozen 0.95 threshold.",
        "Do not change the threshold unless Leonardo approves a documented revision.",
    ]
    path = write_results("calibration.json", payload)
    payload["export_path"] = str(path)
    return payload


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(allow_abbrev=False, description="Run calibration only after explicit authorization")
    parser.add_argument("--authorize-calibration", action="store_true")
    args = parser.parse_args(argv)
    if not args.authorize_calibration:
        raise PermissionError("Calibration is closed until Leonardo authorization")
    payload = run_calibration(authorize=True)
    print(f"exported {payload['export_path']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
