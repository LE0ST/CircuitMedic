# Independent calibration review • 20 December 2026 PET

Reviewer: Grok Build, independent scientific auditor.  
Candidate: `86711c463eff95ac1e0e503fcbc6fa72831bbcab`  
Documentation commit: `8487adb4497e7b75239ec9cdd12fa6ecff898447`  
Artifacts: `G:\Desarrollo\03-Hackatones\CircuitMedic\experiments\results\calibration-86711c4\` and `calibration-86711c4.zip`

This review used existing artifacts only. No episode was regenerated. Calibration, primary, shift and reserved sensitivities were not rerun. Freeze B is not closed by this document.

## Verdict

**GO WITH OBSERVATIONS** for Leonardo's Freeze B decision.

The calibration artifacts are intact, the reported statistics reproduce exactly from the retained traces, and no reserved final partition appears in the captured traces. The observations below are methodological limitations, not grounds for retuning. Final evaluation remains a separate later authorization.

## Threshold recommendation

Retain the frozen **0.95** threshold. Do not retune it on this calibration set.

The threshold is a frozen decision rule, not a guarantee that the error rate is at most 5%. Calibration showed one EIG/Cost error at posterior 0.997751634, and the [0.95, 0.99) bin contains only one EIG/Cost case. That evidence is too sparse to justify a post-hoc threshold change.

## Integrity checks

| Check | Result |
|---|---|
| Candidate identity | `86711c4`, tree `092297f1aca1edce78022c52351b7293b52a0b6e`, parents `fed52d9` and `ea761bc` |
| Documentation follow-up | `8487adb` changes only `docs/AGENT_LOG.md`, `CALIBRATION.md`, `FREEZE_B.md` and `ROADMAP.md` |
| 35-path candidate digest | `e7e19be9d9b8c70f562736c44d18ffed9ca29ce811bda4816fdb6e7b3027169c` matches preflight |
| Freeze A v1.1 | `docs/EXPERIMENTS.md` SHA-256 `29e9a99453592f511a84901bd83451f601b3637c834c4a70e89d5e22206273fd` at candidate and now |
| License | MITNC-1.0 preserved, SHA-256 `d6d1dd3ed2f6aee6c897cf18c8e606b7b4daf1ed658be645c2952897203fde41` |
| `calibration.json` | `03064c43b65329c5e2b553cee83d35bb06a8489496fa2e6d4ab61cfa9101a804` |
| ZIP | `c126863b2c93f13db0018bccd456f6104ab91cd90f37b90e692255e82d22e373` |
| SHA256SUMS | all 13 listed files match |
| ZIP members | byte-identical to the extracted directory |
| Threshold field | `0.95`, `threshold_changed: false` |

## Sample, pairing and metrics

Independent recomputation from `episodes.jsonl`:

- 1,000 episodes, indices 0–999, partition index 1 only
- Hypothesis balance 200 / 200 / 200 / 200 / 200
- All four policies present on every episode
- Observed readings equal the stored episode readings for the selected actions
- Costs use 1 credit for VOUT and 2 for A, budget ≤ 6
- Reconstructed readings equal `clean + 0.01 * noise` exactly
- Negative observed readings: 0 for every policy

Principal metrics match `calibration.json` with maximum absolute difference **0**:

| Policy | Accuracy | Selective | Coverage | Errors | Abstain | Brier | Mean cost |
|---|---:|---:|---:|---:|---:|---:|---:|
| random | 0.963 | 0.984663 | 0.978 | 15 | 22 | 0.039893 | 2.717 |
| fixed | 0.970 | 0.970 | 1.000 | 30 | 0 | 0.059134 | 1.873 |
| eig | 0.996 | 0.996 | 1.000 | 4 | 0 | 0.007797 | 2.419 |
| eig_cost | 0.999 | 0.999 | 1.000 | 1 | 0 | 0.001992 | 1.804 |

Latency percentiles, including shared-stop and selection splits, also match exactly.

## Bootstrap

The frozen 2,000 paired whole-episode resamples were reproduced offline from the retained traces with `SeedSequence(20261220, spawn_key=(1, 0, 3))`. All reported 95% percentile intervals and EIG/Cost comparison intervals match with maximum absolute difference **0**.

These intervals describe this calibration sample. Degenerate coverage and abstention intervals do not bound unseen failures. Calibration intervals are not confirmatory evidence for final claims.

## Episode 53

Observed facts from the retained trace, not a regenerated circuit:

- Truth H3, C1 doubled then perturbed: offsets `[0.020488, -0.019781, -0.037285, 0.047036]`
- Components: R1 10204.88 Ω, R2 9802.19 Ω, C1 19.254 nF, C2 10.470 nF
- M01 clean magnitude 0.9646411642159387 V
- Shared standard normal −2.761850257876253
- Observed M01 reading 0.9370226616371762 V
- EIG/Cost used only M01, diagnosed H0, posterior H0 0.997751634045331, H3 0.002248365954668977
- Random and EIG used M05 and diagnosed H3; Fixed used M02 and diagnosed H3

The incorrect EIG/Cost stop follows the frozen rule: after one cheap output measurement the posterior already exceeded 0.95 with no unresolved top equivalence. The other policies happened to select measurements that recovered H3 on this same episode. That contrast is an observation about action choice, not a license to change the policy.

A plausible contributor is the nominal likelihood: H0 and H3 can produce similar 500 Hz output magnitudes under the stored perturbation and a −2.76 σ noise draw. This review does not treat that as a proven causal decomposition.

## Reliability and model limitations

Mean terminal confidence exceeded selective accuracy for every policy:

| Policy | Mean confidence | Selective accuracy | Gap | Expected errors | Observed errors |
|---|---:|---:|---:|---:|---:|
| random | 0.999104 | 0.984663 | +1.444 pp | 0.876 | 15 |
| fixed | 0.999207 | 0.970000 | +2.921 pp | 0.793 | 30 |
| eig | 0.999819 | 0.996000 | +0.382 pp | 0.181 | 4 |
| eig_cost | 0.999951 | 0.999000 | +0.095 pp | 0.049 | 1 |

Classification:

- **Documented model limitation:** nominal independent Gaussian likelihood ignores component tolerances and intra-episode dependence. Freeze A already records possible overconfidence.
- **Observed calibration fact:** Fixed is the most overconfident policy on this partition; EIG/Cost is the least, yet still produced one confident error.
- **Sampling limitation:** EIG/Cost has one case in [0.95, 0.99). Local reliability at the threshold is not identified.
- **Not a causal claim:** selection, stopping and the nominal model jointly determine the confidence groups. This review does not isolate one cause.

Brier scores rank in the same order as the error counts on this sample. They remain scores under the nominal posterior, not calibrated real-world probabilities.

## External observer

`capture.py` sits outside the candidate tree. It registers a CPython `sys.monitoring` PY_RETURN callback on `evaluate_partition` only, then serializes the returned traces. It does not hook RNG, measurement, policy choice or scoring.

Recorded step latencies match the independent recomputation exactly, so the observer did not alter the stored per-step timings. Wall-clock time can include capture overhead after `evaluate_partition` returns; latency interpretation should use the stored step latencies, not the outer CLI clock.

The observer is an audit instrument. It is not part of the scientific candidate.

## Reserved partitions and historical deviations

- Captured traces contain only partition index 1.
- `run.json` records open scopes `[0]`, `[0, 1]`, `[0]` and one evaluation call.
- No primary, shift or reserved sensitivity artifact is present in the calibration evidence set.
- Historical access remains disclosed: `e576b69` constructed calibration episode `(1, 0)`, and later seed-only draws inspected partitions 1–5. Those events did not evaluate policies. Case 0 was retained in this calibration run.

## Material discrepancies

None found in hashes, sample counts, pairing, metric arithmetic, bootstrap intervals or episode 53 reconstruction.

## Freeze B readiness

Calibration evidence is sufficient for Leonardo to decide Freeze B. This review does **not** close Freeze B and does **not** authorize final evaluation.

Remaining authority:

1. Leonardo decides whether to close Freeze B.
2. Final primary, shift and reserved sensitivity runs require a later explicit authorization.
3. The 0.95 threshold stays unchanged unless Leonardo approves a documented revision.
