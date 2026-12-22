"""Read-only projections of the single accepted simulation export."""
import hashlib
import json
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field, model_validator

from circuitmedic.lab import LabError

PREFIX = "/api/benchmark/v1"
api = FastAPI(title="CircuitMedic Benchmark API", version="1.0.0",
              servers=[{"url": PREFIX}], root_path_in_servers=False)
ARTIFACT = Path(__file__).resolve().parents[2] / "data/benchmark/final.json"
SHA256 = "51f2ccda987fadfc424bad42ea26ee1731d5b781fbe835725aa3d64a456273e6"
CANDIDATE = "86711c463eff95ac1e0e503fcbc6fa72831bbcab"
MARGIN = 0.02
POLICIES = ("random", "fixed", "eig", "eig_cost")
Policy = Literal["random", "fixed", "eig", "eig_cost"]
Comparator = Literal["random", "fixed", "eig"]
Rate = Annotated[float, Field(ge=0, le=1)]
Kind = Literal["primary", "distribution_shift", "noise_sensitivity", "cost_sensitivity"]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Subgroup(Record):
    episodes: int
    accuracy: Rate
    coverage: Rate
    abstention_rate: Rate


class Metrics(Subgroup):
    selective_accuracy: Rate | None
    error_rate: Rate
    confident_error_rate: Rate
    ambiguity_rate: Rate
    mean_cost: float
    mean_measurements: float
    brier_score: float
    negative_readings: int
    latency_p50_ms: float
    latency_p95_ms: float
    shared_stop_p50_ms: float
    shared_stop_p95_ms: float
    selection_p50_ms: float
    selection_p95_ms: float
    by_hypothesis: dict[Literal["H0", "H1", "H2", "H3", "H4"], Subgroup]

    @model_validator(mode="after")
    def check_denominator(self):
        if (self.coverage == 0) != (self.selective_accuracy is None):
            raise ValueError("Selective accuracy requires a diagnosis")
        return self


class Interval(Record):
    low: float
    high: float


class Intervals(Record):
    accuracy: Interval
    coverage: Interval
    abstention_rate: Interval
    mean_cost: Interval
    brier_score: Interval


class Comparison(Record):
    """Paired EIG/Cost contrasts in credits and global accuracy fractions."""
    savings: Interval
    accuracy_difference: Interval
    cost_superiority: bool
    accuracy_noninferiority: bool
    joint: bool


def comparison(row: dict) -> Comparison:
    # Allowlist only the exported bounds. Never trust legacy decision flags.
    savings = Interval.model_validate(row["savings"])
    gap = Interval.model_validate(row["accuracy_difference"])
    cost = savings.low > 0
    accuracy = gap.low > -MARGIN
    return Comparison(savings=savings, accuracy_difference=gap, cost_superiority=cost,
                      accuracy_noninferiority=accuracy, joint=cost and accuracy)


class Bootstrap(Record):
    paired: Literal[True]
    unit: Literal["episode"]
    resamples: Literal[2000]
    intervals: dict[Policy, Intervals]
    eig_cost_comparisons: dict[Comparator, Comparison]


class Scenario(Record):
    scenario: Literal["primary", "tolerance", "noise", "combined", "primary_noise_5mv",
                      "primary_noise_15mv", "primary_cost_1", "primary_cost_3"]
    kind: Kind
    confirmatory: bool
    reuses_primary_cases_and_noise: bool
    partition_index: int
    episodes: int
    tolerance: float
    generation_sigma_v: float
    inference_sigma_v: float
    internal_cost: int
    metrics: dict[Policy, Metrics]
    bootstrap: Bootstrap


class Results(Record):
    protocol_version: Literal["1.1"]
    scientific_candidate: str
    artifact_sha256: str
    distinct_physical_cases: int
    scenario_episodes: int
    scored_trajectories: int
    output_cost: int
    budget: int
    diagnosis_threshold: Rate
    noninferiority_margin: Rate
    confidence_level: Rate
    interval_method: Literal["marginal_percentile"]
    multiplicity_adjusted: Literal[False]
    limitations: list[str]
    scenarios: list[Scenario] = Field(min_length=8, max_length=8)


class Unavailable(Record):
    code: Literal["BENCHMARK_UNAVAILABLE"]
    message: str


def project(data: dict) -> Results:
    cases = [("primary", data["primary"])]
    cases.extend(("distribution_shift", data["shifts"][k])
                 for k in ("tolerance", "noise", "combined"))
    for kind in ("noise_sensitivity", "cost_sensitivity"):
        cases.extend((kind, row) for row in sorted(data[kind].values(),
                     key=lambda item: (item["generation_sigma_v"], item["internal_cost"])))
    scenarios = []
    for kind, row in cases:
        boot = row["bootstrap"]
        paired = {p: comparison(v) for p, v in boot["eig_cost_comparisons"].items()}
        scenarios.append(Scenario(
            scenario=row["scenario"], kind=kind, confirmatory=kind == "primary",
            reuses_primary_cases_and_noise=kind.endswith("_sensitivity"),
            partition_index=row["partition_index"], episodes=row["episodes"],
            tolerance=row["tolerance"], generation_sigma_v=row["generation_sigma_v"],
            inference_sigma_v=row["inference_sigma_v"], internal_cost=row["internal_cost"],
            metrics=row["metrics"], bootstrap=Bootstrap(
                paired=boot["paired"], unit=boot["unit"], resamples=boot["resamples"],
                intervals=boot["intervals"], eig_cost_comparisons=paired)))
    total = sum(s.episodes for s in scenarios)
    distinct = sum(s.episodes for s in scenarios if not s.reuses_primary_cases_and_noise)
    # Protocol constants are frozen design metadata, not estimated results.
    return Results(
        protocol_version=data["protocol_version"], scientific_candidate=CANDIDATE,
        artifact_sha256=SHA256, distinct_physical_cases=distinct, scenario_episodes=total,
        scored_trajectories=sum(s.episodes * len(s.metrics) for s in scenarios),
        output_cost=1, budget=6, diagnosis_threshold=.95, noninferiority_margin=MARGIN,
        confidence_level=.95, interval_method="marginal_percentile", multiplicity_adjusted=False,
        scenarios=scenarios, limitations=[
            "Simulated circuits only. Hardware performance and learning outcomes were not tested.",
            "The nominal likelihood ignores tolerance-induced dependence. Coverage and the decision threshold do not guarantee reliability.",
            "Only Primary is confirmatory. Sensitivities reuse Primary cases and standardized noise.",
            "Individual trajectories and resample indices were not retained. Intervals are marginal.",
        ])


@api.get("/results", responses={503: {"model": Unavailable}})
def results() -> Results:
    """Accepted simulations only. Missing or unverified bytes fail closed on every read."""
    try:
        raw = ARTIFACT.read_bytes()
        if hashlib.sha256(raw).hexdigest() != SHA256:
            raise ValueError("Unverified export")
        return project(json.loads(raw))
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise LabError("BENCHMARK_UNAVAILABLE", "Verified benchmark data unavailable.", 503) from exc


def primary_summary(fields: list[str]) -> dict:
    report = results()
    primary = report.scenarios[0]
    keys = set(fields) - {"policy"}
    return dict(protocol_version=report.protocol_version, scenario=primary.scenario,
                episodes=primary.episodes, policies=[
                    dict(policy=p, **primary.metrics[p].model_dump(include=keys))
                    for p in POLICIES])
