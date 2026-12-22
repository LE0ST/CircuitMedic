"""Checks against the accepted file only. No experimental imports."""
import hashlib
import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from apps.api import benchmark
from test_api import get
from test_wire import check, SCHEMAS


def test_benchmark_contracts_and_primary():
    for path, filename, digest in [
        ("/openapi.json", "openapi.json",
         "9e1f1824c14772c01dba0d53f8ec79f1bdb095b8649685480141ac87a7b70a5b"),
        ("/api/benchmark/v1/openapi.json", "benchmark.openapi.json",
         "45652fe1ab207fecd1a84f225a90a2dde3c3756138a5386c47b5d25a77c13c9a"),
    ]:
        raw = (Path(__file__).parents[1] / "contracts" / filename).read_bytes()
        assert hashlib.sha256(raw).hexdigest() == digest
        assert get(path).json() == json.loads(raw)
    raw = benchmark.ARTIFACT.read_bytes()
    assert hashlib.sha256(raw).hexdigest() == (
        "51f2ccda987fadfc424bad42ea26ee1731d5b781fbe835725aa3d64a456273e6")
    data = json.loads(raw)
    actual = get("/api/v1/benchmark").json()
    check(actual, SCHEMAS["BenchmarkResponse"])
    assert actual["scenario"] == "primary"
    assert actual["episodes"] == data["primary"]["episodes"]
    assert actual["protocol_version"] == data["protocol_version"]
    assert [x["policy"] for x in actual["policies"]] == ["random", "fixed", "eig", "eig_cost"]
    for row in actual["policies"]:
        expected = data["primary"]["metrics"][row["policy"]]
        assert all(value == expected[k] for k, value in row.items() if k != "policy")


def test_full_export():
    data = json.loads(benchmark.ARTIFACT.read_bytes())
    response = get("/api/benchmark/v1/results")
    assert response.status_code == 200
    assert "development_claim_gate" not in response.text
    result = response.json()
    assert result["distinct_physical_cases"] == 5500
    assert result["scenario_episodes"] == 15500
    assert result["scored_trajectories"] == 62000
    assert result["artifact_sha256"] == benchmark.SHA256
    assert result["scientific_candidate"] == "86711c463eff95ac1e0e503fcbc6fa72831bbcab"
    assert result["multiplicity_adjusted"] is False
    assert result["noninferiority_margin"] == .02
    assert result["confidence_level"] == .95
    rows = result["scenarios"]
    assert [s["scenario"] for s in rows] == [
        "primary", "tolerance", "noise", "combined", "primary_noise_5mv",
        "primary_noise_15mv", "primary_cost_1", "primary_cost_3"]
    failures = []
    for s in rows:
        name = s["scenario"]
        key = s["kind"]
        assert s["confirmatory"] == (name == "primary")
        assert s["reuses_primary_cases_and_noise"] == name.startswith("primary_")
        group = "shifts" if key == "distribution_shift" else key
        src = data[name] if key == "primary" else data[group][name]
        for field in ("episodes", "partition_index", "tolerance", "generation_sigma_v",
                      "inference_sigma_v", "internal_cost", "metrics"):
            assert s[field] == src[field]
        assert set(s["metrics"]) == {"random", "fixed", "eig", "eig_cost"}
        b = s["bootstrap"]
        for field in ("intervals", "unit", "paired", "resamples"):
            assert b[field] == src["bootstrap"][field]
        assert set(b["eig_cost_comparisons"]) == {"random", "fixed", "eig"}
        for p, x in b["eig_cost_comparisons"].items():
            original = src["bootstrap"]["eig_cost_comparisons"][p]
            assert x["savings"] == original["savings"]
            assert x["accuracy_difference"] == original["accuracy_difference"]
            cost = original["savings"]["low"] > 0
            ni = original["accuracy_difference"]["low"] > -.02
            assert (x["cost_superiority"], x["accuracy_noninferiority"], x["joint"]) == (
                cost, ni, cost and ni)
            if not x["joint"]:
                failures.append((name, p))
    assert failures == [("noise", "fixed"), ("combined", "fixed"), ("primary_cost_1", "eig")]


def test_strict_bounds_and_undefined_accuracy():
    x = benchmark.comparison(dict(savings=dict(low=0., high=1.),
                                  accuracy_difference=dict(low=-.02, high=0.)))
    assert not x.cost_superiority and not x.accuracy_noninferiority and not x.joint
    row = json.loads(benchmark.ARTIFACT.read_bytes())["primary"]["metrics"]["random"]
    row.update(coverage=0., selective_accuracy=None)
    assert benchmark.Metrics.model_validate(row).selective_accuracy is None
    row["selective_accuracy"] = 0.
    with pytest.raises(ValidationError):
        benchmark.Metrics.model_validate(row)


def test_unavailable_and_recovery(tmp_path, monkeypatch):
    target = tmp_path / "final.json"
    raw = benchmark.ARTIFACT.read_bytes()
    monkeypatch.setattr(benchmark, "ARTIFACT", target)
    for content in (None, b"{", b"{}", raw + b" ", raw, b"null"):
        if content is not None:
            target.write_bytes(content)
        for path in ("/api/v1/benchmark", "/api/benchmark/v1/results"):
            response = get(path)
            if content == raw:
                assert response.status_code == 200
            else:
                assert response.status_code == 503
                assert response.json()["code"] == "BENCHMARK_UNAVAILABLE"
                assert set(response.json()) == {"code", "message"}
