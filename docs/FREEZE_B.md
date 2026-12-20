# Freeze B preparation • protocol v1.1

Status: **NOT CLOSED**. Independent calibration review verdict: **GO WITH OBSERVATIONS**.
Primary, shift and reserved sensitivity runs remain blocked. Freeze B closure remains Leonardo's decision.

## Recorded candidate

| Item | Value |
|---|---|
| Branch | `research/independent-validation` |
| Integration base merged | `4670457` / candidate `b48e900` |
| Calibration candidate | `86711c463eff95ac1e0e503fcbc6fa72831bbcab` |
| Calibration documentation | `8487adb4497e7b75239ec9cdd12fa6ecff898447` |
| Protocol | Freeze A v1.1, unchanged |
| Sample counts frozen | development 500, calibration 1000, primary 2500, tolerance 1000, noise 1000, combined 1000 |
| Calibration | completed by Codex; independently reviewed from artifacts only |

## Implemented, still sealed

| Deliverable | Mechanism |
|---|---|
| Noise sensitivity 5 mV and 15 mV | Reuse offsets, components and standardized noise; rescale readings only |
| Cost sensitivity 1 and 3 | Same episodes; output cost stays 1; internal cost changes |
| Stress partitions | tolerance ±10%, noise 30 mV, combined; opened only by the final runner |
| Calibration runner | `run_calibration --authorize-calibration`; opens partition 1 only |
| Final runner | `run_final --authorize-final`; opens partitions 2–5 and primary-based sensitivities |
| Default seal | Only development partition 0 is open |

Inference sigma remains `0.010 V` under every transform. Threshold remains `0.95`.

## Development-only implementation check

`uv run --locked pytest`: 92 passed. Tests of the calibration and final gates do not generate reserved episodes.

Development sensitivity replay, 500 shared development cases:

| Scenario | EIG/Cost accuracy | EIG/Cost mean cost |
|---|---:|---:|
| baseline 10 mV, cost 2 | 1.000 | 1.802 |
| noise 5 mV | 1.000 | 1.800 |
| noise 15 mV | 0.996 | 1.812 |
| internal cost 1 | 0.992 | 1.414 |
| internal cost 3 | 1.000 | 2.202 |

These figures are implementation checks, not confirmatory claims.

## Remaining requirements

1. Leonardo decides whether to close Freeze B. This branch does not close it.
2. Retain threshold `0.95` unless Leonardo approves a documented revision.
3. Final evaluation, including reserved sensitivities and stress partitions, requires a later independent authorization.

See `docs/CALIBRATION_REVIEW.md`. No seed, policy or acceptance criterion was changed.
