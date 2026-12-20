"""Reproducible JSON export for benchmark artifacts."""
from __future__ import annotations

import json
import platform
import sys
from pathlib import Path

from experiments.benchmarks.protocol import PROTOCOL_VERSION

RESULTS_DIR = Path(__file__).resolve().parents[1] / "results"


def hardware_record() -> dict[str, str]:
    return {
        "platform": platform.platform(),
        "python": sys.version.split()[0],
        "processor": platform.processor() or "unknown",
        "machine": platform.machine(),
    }


def write_results(name: str, payload: dict) -> Path:
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    path = RESULTS_DIR / name
    document = {
        "protocol_version": PROTOCOL_VERSION,
        "hardware": hardware_record(),
        **payload,
    }
    path.write_text(json.dumps(document, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return path
