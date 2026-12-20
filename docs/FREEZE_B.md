# Freeze B preparation • protocol v1.1

Status: **NOT CLOSED**. Calibration, primary and shift partitions remain blocked.
Development results are debugging evidence only.

## Recorded candidate

| Item | Value |
|---|---|
| Review target | `integration` candidate `b48e900` |
| Integration HEAD at review | `4670457` (log and roadmap handoff only) |
| Accepted experimental source | `e576b69` |
| Protocol | Freeze A v1.1, `docs/EXPERIMENTS.md` SHA-256 `29e9a99453592f511a84901bd83451f601b3637c834c4a70e89d5e22206273fd` |
| Lock | `uv.lock` SHA-256 `7c7a3e76644a54c93593a2af55220eb6abf18d2c252e1385b96906d7d9e945d1` |
| Python / NumPy / SciPy / pytest | 3.12.14 / 2.5.5 / 1.18.1 / 9.2.0 |
| Hardware | Windows-11-10.0.26100-SP0, AMD64, Intel64 Family 6 Model 69 Stepping 1 |
| Sample counts frozen | development 500, calibration 1000, primary 2500, tolerance 1000, noise 1000, combined 1000 |
| Executed in this stage | development only |

## Integrated review of `b48e900`

| ID | Requirement | Finding |
|---|---|---|
| B01 | Integrated commit | Available. `b48e900` contains `e576b69` plus sealed-partition and pairing guards. |
| B02 | Partition independence | 28,000 distinct `(partition, episode, stream)` keys. Closed partitions raise `PermissionError` before RNG or solver access. |
| B03 | Leakage | Traces keep selected signed readings only. Truth, seeds and unused readings are not policy inputs. |
| B04 | Seeds and shared noise | Root `20261220`, streams 0–3. All four policies consume the same development episode vector. |
| B05 | Common stopping | Shared `evaluate()` / `choose()`. Threshold `0.95`, EIG floor `1e-6` bits, Fixed order `02 05 01 04 03 06`. |
| B06 | Metrics | Approved point metrics present. Integrated step latency adds controller and selection for the same step. |
| B07 | Paired bootstrap | 2000 whole-episode resamples, shared indices, 95% percentile intervals, pairing checks. |
| B08 | Reproducibility | Integration `uv run --locked pytest`: 88 passed. Development replay matched `e576b69` non-timing metrics. |
| B09 | Sensitivity | Still unimplemented and unexecuted. Required later: reuse primary offsets and standard normals; 5/15 mV; internal costs 1 and 3. |
| B10 | Claims | Non-inferiority gates present. Development flags remain exploratory. |
| B11 | Calibration | Still closed. Separate Leonardo authorization required. Threshold stays `0.95`. |
| B12 | Final evaluation | Primary and shift remain closed. No final CLI is enabled. |
| B13 | No retuning | Freeze A file hash matches the recorded Freeze A digest. No EIG/Cost parameter change. |

## Historical reserved draw

`e576b69` constructed calibration episode `(1, 0)` in a protocol test, and a later Grok review constructed episode `0` of partitions 1–5 for seed inspection. Neither run evaluated policies, metrics or bootstrap on those partitions. No threshold, catalog, seed, cost or claim rule was changed afterwards. The integrated suite no longer draws reserved episodes.

## Documented deviations

1. Bootstrap uses `spawn_key=(partition_index, 0, 3)` because bootstrap is partition-level.
2. Integrated latency reports one value per controller step: shared stop plus selection, with the terminal check alone.

## Closure conditions

Freeze B remains open until:

1. Sensitivity transforms are implemented and kept sealed until primary authorization.
2. Leonardo separately authorizes calibration.
3. Calibration is inspected without changing `0.95` unless Leonardo approves a documented revision.
4. Sample counts, hashes, hardware and deviations are pinned to the execution revision.
5. Leonardo explicitly closes Freeze B and later authorizes final evaluation.
