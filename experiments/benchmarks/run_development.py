"""Run only the frozen development partition. Final evaluation stays closed."""
from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path
from time import perf_counter

ROOT = Path(__file__).resolve().parents[2]
for path in (ROOT / "src", ROOT):
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))

from experiments.benchmarks.bootstrap import paired_bootstrap
from experiments.benchmarks.export import write_results
from experiments.benchmarks.generator import generate_partition
from experiments.benchmarks.metrics import summarize_all
from experiments.benchmarks.protocol import (
    BOOTSTRAP_RESAMPLES,
    POLICIES,
    partition_by_name,
    require_stage_partition,
)
from experiments.benchmarks.runner import run_episode, warmup_controller


def _git_commit() -> str:
    completed = subprocess.run(
        ["git", "rev-parse", "HEAD"],
        check=True,
        capture_output=True,
        text=True,
    )
    return completed.stdout.strip()


def run_development(bootstrap_resamples: int = BOOTSTRAP_RESAMPLES) -> dict:
    partition = partition_by_name("development")
    require_stage_partition(partition)
    started = perf_counter()
    episodes = generate_partition(partition.index)
    generation_s = perf_counter() - started
    warmup_controller(episodes[0])
    traces_by_policy = {policy: [] for policy in POLICIES}
    eval_started = perf_counter()
    for episode in episodes:
        traces = run_episode(episode)
        for policy in POLICIES:
            traces_by_policy[policy].append(traces[policy])
    evaluation_s = perf_counter() - eval_started
    metrics = summarize_all(episodes, traces_by_policy)
    bootstrap_started = perf_counter()
    bootstrap = paired_bootstrap(
        episodes, traces_by_policy, partition.index, resamples=bootstrap_resamples
    )
    bootstrap_s = perf_counter() - bootstrap_started
    public_metrics = {}
    for policy, summary in metrics.items():
        public_metrics[policy] = {key: value for key, value in summary.items() if key != "outcomes"}
    payload = {
        "scenario": "development",
        "partition_index": partition.index,
        "episodes": partition.episodes,
        "tolerance": partition.tolerance,
        "generation_sigma_v": partition.sigma_v,
        "inference_sigma_v": 0.010,
        "commit": _git_commit(),
        "timing_s": {
            "generation": generation_s,
            "evaluation": evaluation_s,
            "bootstrap": bootstrap_s,
            "total": perf_counter() - started,
        },
        "metrics": public_metrics,
        "bootstrap": bootstrap,
        "freeze_b_ready": False,
        "notes": [
            "Development results are for debugging and runtime estimation only.",
            "Calibration, primary and shift partitions remain closed until Freeze B.",
            "Do not treat development claim gates as confirmatory evidence.",
        ],
    }
    path = write_results("development.json", payload)
    payload["export_path"] = str(path)
    return payload


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run the frozen development benchmark only")
    parser.add_argument("--partition", default="development")
    parser.add_argument("--bootstrap-resamples", type=int, default=BOOTSTRAP_RESAMPLES)
    args = parser.parse_args(argv)
    partition = partition_by_name(args.partition)
    require_stage_partition(partition)
    payload = run_development(bootstrap_resamples=args.bootstrap_resamples)
    print(f"exported {payload['export_path']}")
    print(f"timing_s {payload['timing_s']}")
    for policy, summary in payload["metrics"].items():
        print(
            f"{policy}: accuracy={summary['accuracy']:.4f} "
            f"coverage={summary['coverage']:.4f} "
            f"abstention={summary['abstention_rate']:.4f} "
            f"mean_cost={summary['mean_cost']:.3f} "
            f"negatives={summary['negative_readings']}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
