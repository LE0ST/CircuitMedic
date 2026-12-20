"""Metadata-only checks for sealed partitions and development-only runtime tests."""
from dataclasses import replace

import pytest

from circuitmedic import engine
from experiments.benchmarks import protocol as spec
from experiments.benchmarks.bootstrap import CLAIM_ACCURACY_MARGIN, paired_bootstrap
from experiments.benchmarks.generator import generate_episode, generate_partition
from experiments.benchmarks.metrics import summarize_policy
from experiments.benchmarks.run_development import main
from experiments.benchmarks.runner import run_episode, run_policy
from experiments.benchmarks.seeds import seed_sequence


def test_frozen_engine():
    assert spec.THRESHOLD == engine.THRESHOLD == .95
    assert spec.INFERENCE_SIGMA_V == engine.SIGMA == .010
    assert spec.BUDGET == engine.BUDGET == 6
    assert spec.POLICIES == ("random", "fixed", "eig", "eig_cost")
    assert spec.FIXED_SEQUENCE == tuple(engine.ACTIONS[i].id for i in engine.FIXED)
    assert engine.FIXED == (1,4,0,3,2,5)
    assert tuple(m.cost for m in engine.ACTIONS) == (1,1,1,2,2,2)
    assert spec.BOOTSTRAP_RESAMPLES == 2000 and CLAIM_ACCURACY_MARGIN == -.02
    assert spec.STAGE_ALLOWED_PARTITIONS == {0}
    assert spec.HYPOTHESIS_IDS == engine.IDS
    assert spec.ACTION_IDS == tuple(a.id for a in engine.ACTIONS)


def test_disjoint_seed_namespaces_metadata_only():
    streams = (spec.STREAM_COMPONENTS, spec.STREAM_NOISE, spec.STREAM_RANDOM, spec.STREAM_BOOTSTRAP)
    assert streams == (0,1,2,3)
    keys = {(p.index, i, s) for p in spec.PARTITIONS.values()
            for i in range(p.episodes) for s in streams}
    assert len(keys) == 28000
    for s in streams:
        seed = seed_sequence(0, 0, s)
        assert seed.entropy == 20261220 and seed.spawn_key == (0, 0, s)


@pytest.mark.parametrize("index", range(1,6))
def test_sealed_before_rng_or_solver(index, monkeypatch):
    # This sentinel uses development data only. Any attempt at a draw fails the test.
    sentinel = replace(generate_episode(0,0), partition_index=index)
    def fail(*args, **kwargs):
        pytest.fail("Reached a reserved draw")
    monkeypatch.setattr("experiments.benchmarks.seeds.np.random.SeedSequence", fail)
    monkeypatch.setattr("experiments.benchmarks.generator.rng_for", fail)
    monkeypatch.setattr("experiments.benchmarks.generator.nodal_magnitudes", fail)
    for function, args in [
        (seed_sequence, (index,0,0)), (generate_episode, (index,0)),
        (generate_partition, (index,)), (run_policy, (sentinel,"fixed")),
        (paired_bootstrap, ([sentinel],{},index)),
        (main, (["--partition",spec.PARTITIONS[index].name],)),
    ]:
        with pytest.raises(PermissionError):
            function(*args)


def test_pairing_and_step_time():
    episodes = [generate_episode(0,i) for i in range(2)]
    runs = [run_episode(ep) for ep in episodes]
    traces = {name:[run[name] for run in runs] for name in spec.POLICIES}
    with pytest.raises(ValueError):
        paired_bootstrap(episodes, {**traces,"fixed":traces["fixed"][::-1]},0,2)
    with pytest.raises(ValueError):
        paired_bootstrap(episodes, {**traces,"fixed":traces["random"]},0,2)
    trace = replace(traces["fixed"][0],stop_latencies_ms=(2.,4.),select_latencies_ms=(3.,))
    assert summarize_policy(episodes[:1],[trace])["latency_p50_ms"] == 4.5
