# Freeze B preparation • protocol v1.1

Status: **NOT CLOSED**. Calibration, primary and shift partitions remain blocked.
Development results are debugging evidence only.

## Recorded candidate

| Item | Value |
|---|---|
| Branch under review | `research/independent-validation` |
| Accepted experimental commit | `e576b69` |
| Seal follow-up | closed-partition draws now raise `PermissionError` before RNG or solver access |
| Integrated commit | pending; `integration` is still at `86e4b94` with an unfinished merge of `e576b69` |
| Protocol | Freeze A v1.1, `docs/EXPERIMENTS.md` unchanged |
| Lock | `uv.lock` SHA-256 `7c7a3e76644a54c93593a2af55220eb6abf18d2c252e1385b96906d7d9e945d1` |
| Python / NumPy / SciPy / pytest | 3.12.14 / 2.5.5 / 1.18.1 / 9.2.0 |
| Hardware | Windows-11-10.0.26100-SP0, AMD64, Intel64 Family 6 Model 69 Stepping 1 |
| Sample counts frozen | development 500, calibration 1000, primary 2500, tolerance 1000, noise 1000, combined 1000 |
| Executed in this stage | development only |

## Checklist

| ID | Requirement | Current state |
|---|---|---|
| B01 | Integrated commit available for review | Pending Codex integration |
| B02 | Partition independence | Seed keys include the partition index, so namespaces are disjoint by construction. Closed partitions are not drawn. Recheck on the integrated commit. |
| B03 | No information leakage | Policy traces store only selected signed readings. Truth, seeds and unused readings stay inside the generator/runner. Recheck after integration. |
| B04 | Shared potential noise and seeds | Root `20261220`. Streams 0 components, 1 noise, 2 random actions, 3 bootstrap. All four policies read the same episode vector. |
| B05 | Equivalent stopping | All policies call `evaluate()` then `choose()`. Diagnose at posterior `>= 0.95` without unresolved nominal top equivalence. Abstain if no affordable unused action or max raw EIG `< 1e-6` bits. |
| B06 | Metrics and intervals | Approved point metrics implemented, including null selective accuracy, confident error, terminal ambiguity, Brier, negatives, warmed shared-stop vs selection latency, and by-hypothesis breakdown. |
| B07 | Paired bootstrap | 2000 whole-episode resamples, same indices for every policy, 95% percentile intervals. Claim gate: savings lower bound `> 0` and accuracy-difference lower bound `> -0.02`. |
| B08 | Versions, hardware, reproducibility | Recorded above. `uv sync --locked` then `uv run --locked pytest`: 63 passed after the seal follow-up. |
| B09 | Planned sensitivity | Specified, not implemented, not executed. After primary authorization: reuse primary offsets and standard normals; rescale noise to 5 mV and 15 mV; repeat with internal costs 1 and 3. Label as secondary paired analyses. |
| B10 | Non-inferiority and allowed claims | Gates implemented. Development claim flags are exploratory and confer no confirmatory claim. |
| B11 | Calibration authorization | Separate Leonardo authorization required before opening partition 1. Threshold `0.95` stays frozen unless a documented revision is approved before final evaluation. |
| B12 | Final evaluation authorization | Primary and shift partitions stay closed until Freeze B is closed and Leonardo authorizes final access. |
| B13 | No retuning | Catalog, costs, noise, tolerances, threshold, seeds, metrics and claim rules remain Freeze A. |

## Documented deviations

1. Bootstrap uses `spawn_key=(partition_index, 0, 3)` because bootstrap is partition-level, not episode-level. Component, noise and random-action streams keep the frozen three-part key.
2. Closed partitions are sealed at seed, generator, runner, bootstrap and CLI entry points. Metadata checks may inspect partition names and counts without drawing reserved episodes.

## Closure conditions

Freeze B may close only after:

1. Codex publishes the integrated commit that contains `e576b69`.
2. The checklist items B02–B08 are rechecked on that commit.
3. Sensitivity transforms are implemented and remain unexecuted until primary data are authorized.
4. Leonardo separately authorizes calibration.
5. Calibration is inspected without changing `0.95` unless Leonardo approves a documented revision.
6. Leonardo authorizes Freeze B closure and, later, final evaluation.

No EIG/Cost parameter was adjusted after development results.
