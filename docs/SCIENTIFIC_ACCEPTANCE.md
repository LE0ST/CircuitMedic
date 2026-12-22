# Scientific acceptance · CircuitMedic

**GO WITH OBSERVATIONS · 22 December 2026 PET**

Leonardo Yactayo, Tech Lead, formally accepted the confirmatory evaluation and Grok Build’s independent review (2,384 checks passed, zero failed, no blockers or major findings). The scientific evaluation is closed. This record supersedes pending-review text in historical reports. It grants no further experimental or publication authorization.

## Identity and evidence

| Record | Identifier |
|---|---|
| Accepted product baseline | `00142dd1f4a993df74eddcd786dd53724d629a6e` |
| Scientific candidate | `86711c463eff95ac1e0e503fcbc6fa72831bbcab` |
| Scientific tree | `092297f1aca1edce78022c52351b7293b52a0b6e` |
| Scientific manifest, 35 paths | `e7e19be9d9b8c70f562736c44d18ffed9ca29ce811bda4816fdb6e7b3027169c` |
| final.json SHA-256 | `51f2ccda987fadfc424bad42ea26ee1731d5b781fbe835725aa3d64a456273e6` |
| Original Grok review input ZIP SHA-256 | `f5e0221c7ee8932f41bdabcf282e9c50e0c410ec87ef74f2af0aa07de111e2e0` |
| Independent report SHA-256 | `63337de0ba2bb66858b732959aafa4d5522c98c64726b130d6c235fc5ab5a79e` |
| Claims review SHA-256 | `a7ee50c8058ebe586f9aaad4a577ed0d74e22dc0d9dffc7c7822ffd3b9190933` |
| Historical calibration review SHA-256 | `7eb79cc5e65e52dae2f026ac91d11a45a51fc481184f7bc28343e721e06485a8` |

[Freeze A v1.1](EXPERIMENTS.md) and [Freeze B CLOSED](FREEZE_B.md) remain unchanged. The isolated run on 21 December 2026 PET took 188.694 s and exited 0. Its transcript records the preflight commit, tree, digest and final hash. The later educational application is a separate revision. The archived script and verifier are evidence only.

## Authorized simulation claims

On Primary (2,500 balanced simulated cases, ±5% tolerances, 10 mV), EIG/Cost correctly diagnosed 2,499 cases (99.96%, marginal 95% CI 99.88–100%), with 100% coverage, 1.4024 measurements and 1.8028 credits on average. The one confident error was in H3. Brier was 0.0007306209337462668.

| Comparator | Credits saved [95% CI] | Global accuracy difference in pp [95% CI] |
|---|---|---|
| Random | 0.8988 [0.8484, 0.95001] | +2.68 [2.08, 3.36] |
| Fixed | 0.0920 [0.0752, 0.1108] | +3.72 [3.00, 4.52] |
| EIG | 0.6212 [0.58039, 0.6604] | +0.48 [0.20, 0.76] |

EIG/Cost used fewer credits and met the prespecified accuracy noninferiority criterion against each comparator. Each decision requires the lower bound of comparator cost minus EIG/Cost cost to exceed zero and that of EIG/Cost accuracy minus comparator accuracy to exceed −0.02. The 2,000 paired whole-episode bootstrap intervals are marginal, without multiplicity adjustment. No family-wise or independent superiority test on accuracy is claimed.

Secondary evidence is descriptive. EIG/Cost accuracy was 98.50% at ±10% tolerances, 91.00% at 30 mV noise and 88.30% with both changes. Under combined shift it made 117 confident errors in 1,000 cases despite full coverage. The cost advantage over Fixed was inconclusive under noise and combined shift. With unit internal cost, EIG and EIG/Cost tied on aggregate cost and accuracy. At 5 mV the 100% accuracy interval is degenerate. Eighteen of 21 secondary comparisons met both criteria. See the archived independent CLAIMS_REVIEW.md for the approved scope by comparison.

## Observations and dispositions

1. The historical review ZIP omitted [CALIBRATION_REVIEW.md](CALIBRATION_REVIEW.md). The new acceptance archive supplies its exact bytes and the historical calibration report.
2. The original JSON lacks a commit field. External PROVENANCE.json binds the export to the worktree, transcript and manifests. This is documentary provenance, not independent proof of unlogged activity.
3. The legacy development flag in the export is excluded from HTTP responses. Only exported lower bounds determine comparison flags.
4. No individual trajectories or bootstrap draws remain. The specific Primary episode, wrong class, or equality of individual action sequences cannot be verified. Historical calibration access (1,0) and seed-only draws remain disclosed. The review found no evidence of retuning. The two documentary recovery incidents did not affect the export.
5. The 5,500 distinct simulated cases give 15,500 scenario episodes and 62,000 scored trajectories. Sensitivities reuse Primary physics and standardized noise. Pricing changes the feasible actions. The nominal likelihood ignores dependence from shared tolerances and retains 10 mV inference noise. Signed negative estimates can occur. Threshold 0.95 and coverage do not guarantee reliability.
6. No claims of real hardware accuracy, demonstrated student learning, causal mechanisms, global optimality or universal superiority. No public release is authorized by this record.

Product integration is limited to a verified read-only artifact and versioned data projections. See [Benchmark handoff](BENCHMARK_FRONTEND_HANDOFF.md).
