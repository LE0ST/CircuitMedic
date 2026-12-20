# Freeze B • CircuitMedic v1.1 • 2026-12-20 PET

**HOLD pending Leonardo's decision.** Calibration only was authorized and completed on 20 December 2026. Authorization consumed. The final run requires a separate later decision. MITNC-1.0 applies.

## Calibration evidence

[Report](CALIBRATION.md). One evaluation, 1000 cases, 4000 terminal traces, 2000 paired resamples. EIG/cost 999 correct, one confident H3 to H0 error. Confidence near 0.95 is poorly sampled. Do not interpret the nominal threshold as a reliability guarantee. No implementation or protocol changes recommended. Ready for review, not signed off.
Local private artifacts under experiments/results. SHA-256:
- calibration-86711c4/calibration.json 03064c43b65329c5e2b553cee83d35bb06a8489496fa2e6d4ab61cfa9101a804
- calibration-86711c4.zip c126863b2c93f13db0018bccd456f6104ab91cd90f37b90e692255e82d22e373
- Offline reanalysis reproduced summary, error and reliability files byte-for-byte. Keep historical exceptions and all episodes. No primary, shift or reserved sensitivity evaluation.

## Calibration candidate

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
