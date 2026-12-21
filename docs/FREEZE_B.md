# CircuitMedic • Freeze B • CLOSED

**CLOSED at 2026-12-20T17:49:36-05:00 (PET). Final evaluation NOT AUTHORIZED.**

Leonardo Yactayo, Tech Lead, explicitly authorized closure only and accepted GO WITH OBSERVATIONS. The immutable scientific commit is 86711c463eff95ac1e0e503fcbc6fa72831bbcab. Later records 3496d04 (manifest), 8487adb (calibration), c7596a578f2dfc7c6895febf5d01205119254398 (independent review) and this closure merge are documentary. The merge containing this entry identifies the closure, never the scientific executable. MITNC-1.0 and Freeze A v1.1 remain binding. No threshold, policy, parameter, metric, seed, sample or analysis changes. Calibration permission was consumed. No evaluations were run for closure.

## Accepted observations

[Full independent review](CALIBRATION_REVIEW.md), unchanged SHA-256 7eb79cc5e65e52dae2f026ac91d11a45a51fc481184f7bc28343e721e06485a8. Grok Build found no material discrepancies in integrity, episode pairing, counts, metrics, intervals or reconstruction. The historical review decision predates this approval. Retained SHA256SUMS.txt SHA-256 d174f149fb6edaef6da0e113a8eb318568eca6bb0a1a7f62d9862c234b3305c4. All 13 listed hashes and 14 ZIP members verified against local evidence. Preserve all original episodes including (1,0).

- Case 53 was H3. M01 at 0.937022662 V led EIG/Cost to H0 with posterior 0.997751634. The other three policies correctly diagnosed H3. The stop followed the approved rule.
- Mean confidence exceeded selective accuracy for every policy. The nominal independent likelihood omits tolerances and their shared effects across observations. This may contribute to overconfidence, without proving causality. Only one EIG/Cost case fell in [0.95,0.99). The 0.95 decision threshold is not a guarantee of local or real-world reliability.
- Use stored warmed per-step timings including shared stop and selection splits. The external calibration observer watched the evaluation return only. Wall time can include capture overhead and cannot stand in for step latency, HTTP or browser responsiveness.
- Historical access and seed-only draws are retained below. No original cases removed. Calibration intervals, including degenerate ones, cannot establish final claims or bound unseen failures. These observations do not warrant changing the frozen candidate.

## Calibration evidence

[Report](CALIBRATION.md). One evaluation, 1000 cases, 4000 terminal traces, 2000 paired resamples. EIG/cost 999 correct, one confident H3 to H0 error. Confidence near 0.95 is poorly sampled. Do not interpret the nominal threshold as a reliability guarantee. No implementation or protocol changes recommended. Accepted by Leonardo.
Local private artifacts under experiments/results. SHA-256:
- calibration-86711c4/calibration.json 03064c43b65329c5e2b553cee83d35bb06a8489496fa2e6d4ab61cfa9101a804
- calibration-86711c4.zip c126863b2c93f13db0018bccd456f6104ab91cd90f37b90e692255e82d22e373
- Offline reanalysis reproduced summary, error and reliability files byte-for-byte. Keep historical exceptions and all episodes. No primary, shift or reserved sensitivity evaluation.

## Frozen scientific candidate

- Local integration merge 86711c463eff95ac1e0e503fcbc6fa72831bbcab, tree 092297f1aca1edce78022c52351b7293b52a0b6e.
- Parents fed52d92d017dd8847e72107f527cd2612a146dc ea761bc96003b2cce3fe8aba79a3aa3d0273b72e. Includes Grok review b5353fc, reconciliation e0ec720, runners ea761bc, license 471bedc and agent instructions fed52d9. Documentation-only follow-up does not change the candidate.
- Windows-11-10.0.26100-SP0, AMD64, Intel Core i5-4210U @ 1.70 GHz, Python 3.12.14, uv 0.12.10, Node 24.20.0, npm 12.2.3. numpy 2.5.5, scipy 1.18.1, fastapi 0.168.3, pydantic 2.14.4, uvicorn 0.58.0, pytest 9.2.0, httpx 0.29.0.
- SHA-256 of 35 sorted tracked paths under src, experiments, tests, apps/api, contracts plus pyproject.toml and uv.lock: e7e19be9d9b8c70f562736c44d18ffed9ca29ce811bda4816fdb6e7b3027169c. Hash the concatenated UTF-8 lines of lowercase file SHA-256, two spaces, repository-relative slash path and LF.
- Local ignored export includes variable timing fields. Its hash identifies this run only.

| File | SHA-256 |
|---|---|
| LICENSE | d6d1dd3ed2f6aee6c897cf18c8e606b7b4daf1ed658be645c2952897203fde41 |
| docs/EXPERIMENTS.md | 29e9a99453592f511a84901bd83451f601b3637c834c4a70e89d5e22206273fd |
| contracts/openapi.json | 9e1f1824c14772c01dba0d53f8ec79f1bdb095b8649685480141ac87a7b70a5b |
| uv.lock | 7c7a3e76644a54c93593a2af55220eb6abf18d2c252e1385b96906d7d9e945d1 |
| apps/web/package-lock.json | 85cc737ac8e30cbaad9161a2828e33bbd0097f3963289938bc40bdff6a78845b |
| AGENTS.md | 9368dbb93412a2adff2697eb0bc3f14053329d415cc62255989f81533aa302a3 |
| experiments/benchmarks/protocol.py | 429716a691b9e121630c7f4bec096254d91028dff66d5320a95baea46d0ea2ca |
| experiments/benchmarks/run_calibration.py | 40a679ffb83925c3e562623fd91986ae6176266f32eaa64f1d6dbdfd5114f439 |
| experiments/benchmarks/run_final.py | 05be116a3ea651883bafb6cd45ae38472181c4c882f647fb4accb2f143c0182f |
| experiments/results/development_sensitivity.json | 72a9cdd06c44f20b48832a5286f2ed1f10e618b7d76e5306c7e2954d5eaa024c |

## Protocol and controls

Freeze A unchanged. Development 0 (500); calibration 1 (1000); primary 2 (2500); tolerance 3, noise 4, combined 5 (1000 each). Uniform H0–H4 by index modulo five. Root 20261220 and streams 0–3. Threshold 0.95, nominal inference sigma 10 mV, budget 6, costs 1/2, same four policies, common stopping, 2000 paired resamples and 95% percentile intervals. See EXPERIMENTS.md.
Only partition 0 is open by default. Calibration adds 1, final adds 2–5. Exact CLI switches --authorize-calibration and --authorize-final are separate procedural controls, not identity verification. No abbreviated flags, nested grants or process-wide sharing. Scope resets on exception. Reserved transforms restricted to primary. Tests use metadata and sentinels that fail before any reserved draw.
Completed calibration checklist (historical only): verify this exact revision in an isolated checkout and locked environment. Inspect only the 1000 calibration cases at ±5% and 10 mV. Record accuracy, coverage, abstention, confident errors, Brier score, per-hypothesis evidence, commit and output hash. No tuning or sample replacement. Keep final data sealed pending independent authorization.

## Historical deviations

Earlier e576b69 test accessed calibration (1,0). Subsequent historical tests drew seeds only for 1–5. Grok review b5353fc found no policy evaluation or decision impact. Leonardo acknowledged this history. Keep all cases and disclose the access. No reserved observations generated during this integration.
Grok used 200 development bootstrap draws. Integrated default restored to 2000 per protocol. A separate 200-draw comparison on the same development traces matched all five Grok bootstrap objects exactly. Timing excluded from equality checks.

## Integrated evidence

97 pytest passes including mandatory PHY-09, 12 Vitest passes, typecheck and production build passed. Only 500 development episodes generated for the replay. Five scenarios share the same cases. Checked every component, offset, clean magnitude, normal draw and reconstructed reading. Cost variants reuse the original episode objects. All four policies matched Grok on every non-timing metric in every scenario. No final claim.

| Scenario | EIG/Cost accuracy | EIG/Cost mean cost |
|---|---:|---:|
| baseline 10 mV, cost 2 | 1.000 | 1.802 |
| noise 5 mV | 1.000 | 1.800 |
| noise 15 mV | 0.996 | 1.812 |
| internal cost 1 | 0.992 | 1.414 |
| internal cost 3 | 1.000 | 2.202 |

These figures are implementation checks, not confirmatory claims.

## Final evaluation procedure • blocked until separate written authorization

Leonardo must explicitly authorize one final run of the frozen candidate, including primary, all three shifts and all four primary-based sensitivities. Do not infer permission from this closure or from the existence of the CLI flag. Do not rerun calibration.

### Frozen design

Use [Freeze A v1.1](EXPERIMENTS.md) verbatim. Random uniformly chooses feasible unused actions. Fixed takes the first feasible unused item in M02, M05, M01, M04, M03, M06. EIG and EIG/Cost maximize bits and bits per credit respectively, ties by lower cost then ID. All four use the same potential readings, uniform prior and controller. Diagnose at maximum posterior ≥0.95 without unresolved top equivalence. Otherwise abstain when no feasible action remains or maximum raw EIG <1e-6 bits. No repeats or tuning. Root 20261220, spawn keys (partition, episode, stream) with streams 0 components, 1 noise, 2 Random, 3 bootstrap. Keep all IDs in order, H0–H4 by index modulo five. Each scenario uses 2,000 whole-episode paired resamples, 95% percentile intervals. Nominal inference sigma always 10 mV. Budget 6, output cost 1.

| Scenario | Index | Cases | Tolerance | Observation sigma | Internal cost |
|---|---|---:|---:|---:|---:|
| Primary | 2 | 2500 | ±5% | 10 mV | 2 |
| Tolerance | 3 | 1000 | ±10% | 10 mV | 2 |
| Noise | 4 | 1000 | ±5% | 30 mV | 2 |
| Combined | 5 | 1000 | ±10% | 30 mV | 2 |
| Two noise sensitivities | 2 reused | 2500 each | ±5% | 5 and 15 mV | 2 |
| Two cost sensitivities | 2 reused | 2500 each | ±5% | 10 mV | 1 and 3 |

5,500 distinct new cases, 15,500 scenario-case evaluations, 62,000 scored policy traces plus standard unscored warmups. Reuse all primary component values and standard normal draws, rescaling only readings for noise or changing only internal costs. Report primary separately from secondary analyses. Compare EIG/Cost separately with Random, Fixed and EIG. Require both lower bounds: comparator minus EIG/Cost mean cost >0 and EIG/Cost minus comparator global accuracy >−0.02. Recheck from intervals rather than treating the generic development_claim_gate label as approval.

### Commands for a future authorized run only

Target **PowerShell 7.7.1** (Core, minimum 7.3). Windows PowerShell 5.1 is unsupported. This procedure grants no authorization. Only after separate approval, save the PowerShell block below verbatim as a UTF-8 script outside the repository, for example G:\Desarrollo\CircuitMedic-final.ps1. Launch from PowerShell with the following command. Use the full path to the 7.7.1 pwsh.exe if multiple versions are installed.

~~~powershell
pwsh.exe -NoLogo -NoProfile -NonInteractive -File 'G:\Desarrollo\CircuitMedic-final.ps1'
if ($LASTEXITCODE -ne 0) { throw "Evaluation process failed ($LASTEXITCODE). Preserve evidence and stop." }
~~~

Record the executable and actual version with the transcript. Native failures can throw before the explicit exit-code checks. Both paths require stopping without retry.

Use a new detached worktree. Keep the integration evidence folder intact. The existing verifier runs under a non-main name to avoid rewriting calibration preflight.json. It checks the pinned manifest and imported engine without running a partition. Stop at any failed check.

~~~powershell
#Requires -Version 7.3
$ErrorActionPreference = 'Stop'
$version = $PSVersionTable.PSVersion
Write-Output "PowerShell $version at $PSHOME"
if ($PSVersionTable.PSEdition -ne 'Core' -or $version -lt [version]'7.3') {
    throw 'PowerShell Core 7.3 or newer is required.'
}
if ($version.ToString() -ne '7.7.1') { Write-Warning 'Target is PowerShell 7.7.1. Record the version difference.' }
$PSNativeCommandUseErrorActionPreference = $true
Set-Location G:\Desarrollo\03-Hackatones\CircuitMedic
$candidate = '86711c463eff95ac1e0e503fcbc6fa72831bbcab'
$dest = 'G:\Desarrollo\03-Hackatones\CircuitMedic-final-86711c4'
$verify = (Resolve-Path 'experiments/results/calibration-86711c4/verify.py').Path
if ((Get-FileHash $verify).Hash -ne 'f5a494f28cffbfcf3689a14a21ec0d87e26e0479de34498f8c7e9a65ce929b2c') { throw 'Verifier mismatch' }
if (Test-Path $dest) { throw 'Preserve prior worktree and inspect' }
git worktree add --detach $dest $candidate
if ($LASTEXITCODE -ne 0) { throw "git worktree failed ($LASTEXITCODE)." }
Set-Location $dest
uv sync --offline --locked --python 3.12.14 --link-mode copy
if ($LASTEXITCODE -ne 0) { throw "uv sync failed ($LASTEXITCODE)." }
uv pip check
if ($LASTEXITCODE -ne 0) { throw "uv pip failed ($LASTEXITCODE)." }
uv run --offline --locked python -c "import runpy,sys; runpy.run_path(sys.argv[1],run_name='preflight_only')" $verify
if ($LASTEXITCODE -ne 0) { throw "uv run failed ($LASTEXITCODE)." }
$head = git rev-parse HEAD
if ($LASTEXITCODE -ne 0) { throw "git rev-parse failed ($LASTEXITCODE)." }
$changes = git status --porcelain
if ($LASTEXITCODE -ne 0) { throw "git status failed ($LASTEXITCODE)." }
if ($head -ne $candidate -or $changes) { throw 'Unexpected checkout' }
if (Test-Path experiments/results/final.json) { throw 'Existing output' }
$start = Get-Date -Format o
uv run --offline --locked python -m experiments.benchmarks.run_final --authorize-final
if ($LASTEXITCODE -ne 0) { throw "uv run failed ($LASTEXITCODE)." }
$end = Get-Date -Format o
$start
$end
Get-FileHash experiments/results/final.json -Algorithm SHA256
git status --short
if ($LASTEXITCODE -ne 0) { throw "git status failed ($LASTEXITCODE)." }
~~~

Allow roughly 8–11 minutes of CPU execution (15,500 scored cases scaled from 33.11 s per 1,000 calibration cases and 20.07 s per 500 development cases, excluding setup). This estimate is not a measured final runtime. Do not truncate slow runs.

### Evidence and failure handling

Retain the console transcript, exact commit/tree, start/end PET, environment, manifest, and private ignored experiments/results/final.json with SHA-256. The stock runner exports aggregate results only and removes episode and trace references. It does not export a raw trace archive or embed the candidate commit. Do not use the calibration capture script. Check protocol_version 1.1, hardware, primary, shifts (tolerance, noise, combined), noise_sensitivity and cost_sensitivity, with exactly eight scenarios as above. Verify each count, index, inference and generation sigma, cost, all four policies, H0–H4 counts (500 each for primary and sensitivities, 200 each per shift), 2,000 draws and paired intervals. Check global and selective accuracy, coverage, error and confident error, abstention, ambiguity, cost, measurements, Brier, warmed p50/p95 and controller/selection splits. Require finite values and correct probability identities, allowing null selective accuracy only with zero coverage. Retain negative outcomes. Keep results private and the benchmark API unchanged.

If preflight fails, stop before data access. If execution, export or validation fails, preserve the checkout, partial output and logs, record which stages are known to have run and notify Leonardo. No automatic retry, overwrite, replacement, dropped cases, tuning or additional runs. Require a new explicit decision before any retry or scientific change.
