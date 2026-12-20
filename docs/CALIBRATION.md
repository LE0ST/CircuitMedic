# CircuitMedic • calibration report • 20 December 2026 PET

**Recommendation: ready for Leonardo's Freeze B decision with a probability-reliability caveat. Freeze B remains HOLD. No final evaluation authorization.**

EIG/cost returned 999 correct decisions in 1,000 cases, one incorrect decision and no abstentions. It used 1.804 credits per case. Its average reported confidence exceeded its observed selective accuracy. Only one decision was in [0.95, 0.99), so the data cannot establish local reliability around 0.95. Keep the frozen threshold. Treat posterior values as model-based decision scores, never as guarantees of real-world success.

## Scope and integrity

- One authorized evaluation call on partition 1, zero-based IDs 0–999, 200 cases per H0–H4. All four policies received each same episode. The runner also performs its standard unscored warmup on episode 0. No episodes discarded, replaced or added. All 4,000 terminal traces retained.
- Candidate 86711c463eff95ac1e0e503fcbc6fa72831bbcab, detached clean checkout. Reference manifest from 3496d04. Verified tree, parents, 35-path digest, 10 individual hashes (including development artifact) and all 25 packages before access. MITNC-1.0 unchanged. Environment and hashes in FREEZE_B.md and preflight.json.
- Freeze A v1.1. Root 20261220, streams 0–3, uniform prior, independent component offsets ±5% held constant per case, shared action noise 10 mV, nominal inference sigma 10 mV. Six credits, costs 1/2. Fixed M02 M05 M01 M04 M03 M06. Same stop at 0.95 without unresolved top equivalence or abstain when no viable informative action remains.
- Observed open partition IDs before, at evaluation return and after: [0], [0, 1], [0]. Only calibration was evaluated. Primary, shifts and reserved sensitivities stayed sealed. Earlier historical access to case (1,0) and seed-only draws disclosed in FREEZE_B.md. Grok reported no effect on decisions. Case 0 was retained.
- No parameter tuning, model fitting, post-hoc threshold search, extra resampling or change to the candidate. The reliability bins below are descriptive diagnostics chosen for this report, not acceptance criteria.

## Overall results

Accuracy uses all 1,000 cases. Selective accuracy counts only diagnoses. Error, confident error, abstention and unresolved ambiguity counts use all cases (each count equals 0.1 percentage points). All diagnostic errors were confident by construction. Brier is the mean sum of squared class errors, including abstentions.

| Policy | Correct | Errors | Confident errors | Abstain | Ambiguous | Accuracy | Selective | Coverage | Brier | Cost | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | 963 | 15 | 15 | 22 | 22 | 96.300% | 98.466% | 97.800% | 0.039893 | 2.717 | 1.818 |
| fixed | 970 | 30 | 30 | 0 | 0 | 97.000% | 97.000% | 100.000% | 0.059134 | 1.873 | 1.437 |
| eig | 996 | 4 | 4 | 0 | 0 | 99.600% | 99.600% | 100.000% | 0.007797 | 2.419 | 1.419 |
| eig_cost | 999 | 1 | 1 | 0 | 0 | 99.900% | 99.900% | 100.000% | 0.001992 | 1.804 | 1.404 |

## Reliability at terminal decisions

Positive gaps indicate overconfidence. Expected errors sum one minus the largest posterior over diagnosed cases only. The gap compares mean confidence with selective accuracy.

| Policy | Diagnosed | Mean confidence | Selective accuracy | Gap (pp) | Expected errors | Observed errors |
| --- | --- | --- | --- | --- | --- | --- |
| random | 978 | 99.910% | 98.466% | +1.4441 | 0.8763 | 15 |
| fixed | 1000 | 99.921% | 97.000% | +2.9207 | 0.7934 | 30 |
| eig | 1000 | 99.982% | 99.600% | +0.3819 | 0.1809 | 4 |
| eig_cost | 1000 | 99.995% | 99.900% | +0.0951 | 0.0487 | 1 |

Confidence groups use left-inclusive intervals and include 1 in the last group. Below 0.95 all observations were abstentions, not errors. Small groups are unstable.

| Policy | Confidence range | N | Errors | Mean confidence | Selective accuracy |
| --- | --- | --- | --- | --- | --- |
| random | [0, 0.95) | 22 | 0 | 50.000% | undefined |
| random | [0.95, 0.99) | 24 | 9 | 97.148% | 62.500% |
| random | [0.99, 0.999) | 44 | 5 | 99.602% | 88.636% |
| random | [0.999, 1.0] | 910 | 1 | 99.998% | 99.890% |
| fixed | [0.95, 0.99) | 27 | 7 | 97.665% | 74.074% |
| fixed | [0.99, 0.999) | 39 | 11 | 99.622% | 71.795% |
| fixed | [0.999, 1.0] | 934 | 12 | 99.998% | 98.715% |
| eig | [0.95, 0.99) | 6 | 2 | 97.364% | 66.667% |
| eig | [0.99, 0.999) | 7 | 1 | 99.735% | 85.714% |
| eig | [0.999, 1.0] | 987 | 1 | 100.000% | 99.899% |
| eig_cost | [0.95, 0.99) | 1 | 0 | 98.592% | 100.000% |
| eig_cost | [0.99, 0.999) | 8 | 1 | 99.620% | 87.500% |
| eig_cost | [0.999, 1.0] | 991 | 0 | 100.000% | 100.000% |

### Error analysis

- EIG/cost failed on case 53 (H3, C1 doubled). M01 alone led to H0 at 0.997751634, leaving H3 at 0.002248366. Perturbed noiseless VOUT at 500 Hz was 0.964641 V. The shared noise was −2.76185 standard deviations, giving 0.937023 V. This crossed the nominal decision threshold after one measurement. The result follows the specified stopping rule.
- Fixed confused H3 with H0 in 18 cases and H0 with H3 in eight. Four further errors were H1/H2 classified as H4. Twelve errors occurred even at confidence ≥0.999. EIG made three H3→H4 errors and one H0→H3 error.
- Random abstained on 9 H0 and 13 H2 cases. Its 22 terminal ambiguities coincide with its abstentions. No policy showed evidence of reliable discrimination at the nominal threshold solely from aggregate accuracy.
- Nominal likelihoods omit component variability and the induced cross-measurement dependence. This is a plausible contributor to overconfidence, not a causal attribution. Selection and stopping also change the population in each confidence group. No calibration guarantee under shift, no claim of educational efficacy or superiority based on this partition.

## Per-hypothesis results

Each row contains 200 episodes. Errors equal confident errors. Summary CSV also includes mean confidence and latency per hypothesis.

| Policy | Truth | Correct | Errors | Abstain | Ambiguous | Accuracy | Selective | Coverage | Brier | Cost | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| random | H0 | 187 | 4 | 9 | 9 | 93.500% | 97.906% | 95.500% | 0.060246 | 2.705 | 1.850 |
| random | H1 | 198 | 2 | 0 | 0 | 99.000% | 99.000% | 100.000% | 0.019200 | 3.105 | 2.010 |
| random | H2 | 184 | 3 | 13 | 13 | 92.000% | 98.396% | 93.500% | 0.061550 | 3.770 | 2.480 |
| random | H3 | 196 | 4 | 0 | 0 | 98.000% | 98.000% | 100.000% | 0.038846 | 2.025 | 1.405 |
| random | H4 | 198 | 2 | 0 | 0 | 99.000% | 99.000% | 100.000% | 0.019625 | 1.980 | 1.345 |
| fixed | H0 | 192 | 8 | 0 | 0 | 96.000% | 96.000% | 100.000% | 0.077718 | 1.200 | 1.100 |
| fixed | H1 | 198 | 2 | 0 | 0 | 99.000% | 99.000% | 100.000% | 0.019574 | 2.980 | 1.990 |
| fixed | H2 | 198 | 2 | 0 | 0 | 99.000% | 99.000% | 100.000% | 0.019868 | 2.980 | 1.990 |
| fixed | H3 | 182 | 18 | 0 | 0 | 91.000% | 91.000% | 100.000% | 0.178499 | 1.185 | 1.095 |
| fixed | H4 | 200 | 0 | 0 | 0 | 100.000% | 100.000% | 100.000% | 0.000013 | 1.020 | 1.010 |
| eig | H0 | 199 | 1 | 0 | 0 | 99.500% | 99.500% | 100.000% | 0.009926 | 2.995 | 1.995 |
| eig | H1 | 200 | 0 | 0 | 0 | 100.000% | 100.000% | 100.000% | 0.000000 | 2.005 | 1.005 |
| eig | H2 | 200 | 0 | 0 | 0 | 100.000% | 100.000% | 100.000% | 0.000000 | 3.000 | 2.000 |
| eig | H3 | 197 | 3 | 0 | 0 | 98.500% | 98.500% | 100.000% | 0.029054 | 2.095 | 1.095 |
| eig | H4 | 200 | 0 | 0 | 0 | 100.000% | 100.000% | 100.000% | 0.000003 | 2.000 | 1.000 |
| eig_cost | H0 | 200 | 0 | 0 | 0 | 100.000% | 100.000% | 100.000% | 0.000003 | 1.010 | 1.010 |
| eig_cost | H1 | 200 | 0 | 0 | 0 | 100.000% | 100.000% | 100.000% | 0.000000 | 3.000 | 2.000 |
| eig_cost | H2 | 200 | 0 | 0 | 0 | 100.000% | 100.000% | 100.000% | 0.000000 | 3.005 | 2.005 |
| eig_cost | H3 | 199 | 1 | 0 | 0 | 99.500% | 99.500% | 100.000% | 0.009956 | 1.005 | 1.005 |
| eig_cost | H4 | 200 | 0 | 0 | 0 | 100.000% | 100.000% | 100.000% | 0.000000 | 1.000 | 1.000 |

## Latency and uncertainty

Warmed CPU milliseconds per controller step; terminal steps have no selection. No HTTP or browser time.

| Policy | Step p50 | Step p95 | Stop p50 | Stop p95 | Selection p50 | Selection p95 |
| --- | --- | --- | --- | --- | --- | --- |
| eig | 1.2571 | 9.2378 | 1.2464 | 9.2242 | 0.0091 | 0.0200 |
| eig_cost | 1.2338 | 9.0895 | 1.2292 | 9.0632 | 0.0091 | 0.0190 |
| fixed | 1.2715 | 9.1450 | 1.2680 | 9.1160 | 0.0082 | 0.0203 |
| random | 1.3120 | 9.5427 | 1.2657 | 9.4062 | 0.0600 | 0.1825 |

95% percentile intervals from the frozen 2,000 paired whole-episode bootstrap draws. Near-perfect accuracy and zero-event rates can produce narrow or degenerate empirical intervals. These do not bound unseen failures.

| Policy | Accuracy | Cost | Coverage | Abstention | Brier |
| --- | --- | --- | --- | --- | --- |
| eig | 0.992000 to 0.999000 | 2.390000 to 2.449000 | 1.000000 to 1.000000 | 0.000000 to 0.000000 | 0.001850 to 0.015764 |
| eig_cost | 0.997000 to 1.000000 | 1.738975 to 1.864000 | 1.000000 to 1.000000 | 0.000000 to 0.000000 | 0.000000 to 0.005974 |
| fixed | 0.959000 to 0.980000 | 1.809000 to 1.934000 | 1.000000 to 1.000000 | 0.000000 to 0.000000 | 0.039464 to 0.081200 |
| random | 0.951000 to 0.974000 | 2.630000 to 2.802000 | 0.969000 to 0.987000 | 0.013000 to 0.031000 | 0.025440 to 0.055434 |

Exploratory paired differences. Positive savings favor EIG/cost. The generic export field development_claim_gate is inherited from the bootstrap helper. It is not a signoff.

| Comparator | Savings interval | Accuracy difference interval |
| --- | --- | --- |
| eig | 0.553000 to 0.687000 | -0.001000 to 0.008000 |
| fixed | 0.043000 to 0.096000 | 0.019000 to 0.040025 |
| random | 0.834000 to 0.998000 | 0.025000 to 0.049000 |

## Reproduction record

Run began 2026-12-20T17:04:38.273126-05:00 and ended 2026-12-20T17:05:11.384494-05:00. CLI wall time 33.110741 s including export. Internal total 33.096939 s, generation 2.514110 s, policy evaluation 28.450713 s, bootstrap 1.728807 s. Remaining time includes warmup and summaries.

Windows 11 build 26100, Intel Core i5-4210U, CPython 3.12.14, uv 0.12.10, NumPy 2.5.5 and SciPy 1.18.1. The following PowerShell transcript documents the one authorized execution only. Do not repeat without authorization.

~~~powershell
Set-Location G:\Desarrollo\03-Hackatones\CircuitMedic-cal-86711c4
uv sync --offline --locked --python 3.12.14 --link-mode copy
uv pip check
$dir='../CircuitMedic/experiments/results/calibration-86711c4'
uv run --locked --offline python "$dir/verify.py"
uv run --locked --offline python "$dir/capture.py" --authorize-calibration
~~~

The external capture script rechecked the manifest and invoked the unmodified run_calibration.main with the exact flag above. CPython sys.monitoring observed only the return from evaluate_partition, retaining references before the CLI discarded them. No RNG, measurement, policy or scoring hooks. The start marker and existing output guard against accidental repeats.

Offline verification alone uses **python analyze.py** in the extracted evidence directory with NumPy installed. It reads calibration.json, run.json and episodes.jsonl without simulation or random draws. It verifies indices, truth balance, observed values, unique actions, costs, posterior normalization and finiteness, decisions, Brier and step latency aggregates. No numerical discrepancy found. Runner-recorded negative readings: zero for each policy. The signed model limitation remains.

Original calibration.json SHA-256: 03064c43b65329c5e2b553cee83d35bb06a8489496fa2e6d4ab61cfa9101a804. Full artifact hashes in SHA256SUMS.txt. Raw episode data include hidden simulation values for audit only. Keep private and separate from UI, benchmark API and final claims.

**Decision outstanding:** Leonardo may close Freeze B after reviewing these limitations. Final authorization is a separate later decision. Do not change the threshold or implementation on this evidence.
