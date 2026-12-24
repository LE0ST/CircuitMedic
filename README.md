# CircuitMedic

**A physics-grounded Bayesian active diagnostic learning platform for electronics students.**

Two faults can produce the same output voltage at every frequency. How do you decide where to probe next? CircuitMedic turns that question into a virtual lab. You have six measurement credits, a 3D circuit board, a meter and a choice between a diagnosis and abstention.

Built by Leonardo Yactayo, Electronic Engineering, Universidad Nacional Mayor de San Marcos (UNMSM), for ForgeHacks Winter 2026 · AI + Education.

## Reviewer quick start

1. Open the app in a modern browser with first-party cookies enabled. Choose **Guided Lesson**. Use **Schematic** if WebGL is unavailable.
2. Predict whether doubling R1 and doubling R2 change the output differently. Measure TP-OUT near 1.59 kHz. Compare both nominal predictions with the observation.
3. Spend two credits on TP-A at the same frequency. Answer the comparison question before consulting the posterior. Choose an explanation explicitly, confirm and inspect **Review**.
4. Try **Free Practice**. Consider the healthy circuit too. Follow a recommendation or choose your own probe. Abstain when the evidence is insufficient.
5. Open **Benchmark → Explore → Combined conditions**. Compare the error rate with normal conditions. In **Evidence**, inspect the paired cost interval against Fixed.

The lab simulates a unity-gain Sallen–Key low-pass filter. Its nominal natural frequency is 1,591.55 Hz and its half-power cutoff is about 1,024.31 Hz. Equal nominal resistors make the output invariant under their exchange. The internal node breaks that symmetry, but that node alone cannot separate the nominal healthy and doubled-R2 signatures. [Circuit and equations](docs/MATH.md)

## Run the release locally

Use Python 3.12, uv, Node.js and npm. The rehearsal used Python 3.12.14, uv 0.12.10 and Node 24.20.0. Run from the repository root. The first build needs registry access. No API keys, database or external inference service are required.

### PowerShell 7

```powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
uv sync --locked --no-dev --python 3.12
npm --prefix apps/web ci --include=dev --no-audit --no-fund
npm --prefix apps/web run build
$env:CM_LOCAL_HTTP = '1'
$env:OPENBLAS_NUM_THREADS = '1'
.venv\Scripts\python.exe -m uvicorn apps.api.production:app --app-dir src --host 127.0.0.1 --port 8077 --workers 1 --no-access-log --limit-concurrency 64
```

### Linux or macOS

```sh
set -eu
uv sync --locked --no-dev --python 3.12
npm --prefix apps/web ci --include=dev --no-audit --no-fund
npm --prefix apps/web run build
CM_LOCAL_HTTP=1 OPENBLAS_NUM_THREADS=1 .venv/bin/python -m uvicorn apps.api.production:app --app-dir src --host 127.0.0.1 --port 8077 --workers 1 --no-access-log --limit-concurrency 64
```

Open [CircuitMedic](http://127.0.0.1:8077/) and [readiness](http://127.0.0.1:8077/ready). Keep the terminal open. Stop with Ctrl+C. The local HTTP override belongs only on loopback. Unset it before serving HTTPS. Rebuild after frontend changes. Opening the HTML file directly will not start the API.

## How it works

- **Laboratory** — React, TypeScript and Three.js render the board, with an SVG alternative. The browser sends the selected measurement and session revision.
- **Physics** — Python evaluates the circuit response under five hypotheses. Practice draws a simulated case and keeps its component deviations fixed. Each action has a signed noisy RMS estimate. Negative readings can occur under the additive noise model.
- **Decision support** — Bayesian updates score the observed history against nominal predictions. The policy ranks affordable, unused actions by expected reduction in uncertainty per credit. A deterministic tutor explains the evidence. Only the student submits the final decision in the interactive lab.
- **Runtime** — One FastAPI process serves the built frontend and three [versioned contracts](contracts/). The production wrapper binds each temporary session to a browser cookie. Restarting the service clears active labs.
- **Evaluation** — Benchmark reads the accepted export through `GET /api/benchmark/v1/results`. The server verifies its digest on every read. The UI does not run experiments.

## What the benchmark supports

On **2,500 balanced simulated cases** with ±5% component tolerance and 10 mV noise, EIG/Cost correctly diagnosed **2,499** (99.96%, 95% CI 99.88–100%). Coverage was 100%. It averaged 1.4024 measurements and 1.8028 credits. One confident diagnosis was wrong.

| Primary comparator | Mean credits saved by EIG/Cost [95% CI] | Accuracy difference in percentage points [95% CI] |
|---|---:|---:|
| Random | 0.8988 [0.8484, 0.95001] | +2.68 [2.08, 3.36] |
| Fixed | 0.0920 [0.0752, 0.1108] | +3.72 [3.00, 4.52] |
| EIG | 0.6212 [0.58039, 0.6604] | +0.48 [0.20, 0.76] |

The four policies share the same simulated cases and stopping criteria. The prespecified rule requires the lower confidence bound for savings to exceed zero and the lower bound for accuracy difference to exceed −2 percentage points. All three Primary comparisons met both conditions. The intervals use 2,000 paired episode resamples, without multiplicity adjustment.

Only Primary is confirmatory. The seven secondary scenarios include three distribution shifts and four sensitivities that reuse Primary cases and standardized noise. Under combined shift, accuracy fell to 88.30% with 117 confident errors in 1,000 cases. Savings against Fixed were inconclusive under high noise and combined shift. With equal probe prices, EIG and EIG/Cost tied in aggregate.

The nominal likelihood ignores dependence induced by shared tolerances. A posterior above 0.95 can still be wrong. The experiment evaluates simulated policies. It does not establish physical hardware accuracy, classroom learning outcomes or global optimality.

## Verify the accepted release

Scientific candidate `86711c463eff95ac1e0e503fcbc6fa72831bbcab` is distinct from the educational application revision. Verify the original [export](data/benchmark/final.json) without regenerating it.

```sh
uv run --locked python -c "import hashlib,pathlib,sys; h=hashlib.sha256(pathlib.Path('data/benchmark/final.json').read_bytes()).hexdigest(); print(h); sys.exit(h!='51f2ccda987fadfc424bad42ea26ee1731d5b781fbe835725aa3d64a456273e6')"
uv run --locked pytest -q --deselect=tests/validation/test_protocol.py::test_metrics_and_paired_bootstrap_shapes
npm --prefix apps/web run typecheck
npm --prefix apps/web test -- --no-file-parallelism
```

The excluded test creates bootstrap samples. The release checks reuse the accepted results. Individual trajectories and resample indices were not retained. See the [protocol](docs/EXPERIMENTS.md), [scientific acceptance and limitations](docs/SCIENTIFIC_ACCEPTANCE.md) and [deployment runbook](docs/DEPLOYMENT.md).

## Credits and license

Leonardo Yactayo designed and led CircuitMedic. AI-assisted engineering included Codex for scientific implementation, API and integration, Antigravity for the frontend, and Grok Build for independent validation and frontend refinements.

Copyright © 2026 Leonardo Yactayo. [MIT + No Capture License](LICENSE), SPDX `LicenseRef-MITNC-1.1`. Source-available, not OSI open source. Preserve the full license, notices and exclusions. React, React DOM, Scheduler and Three.js retain their MIT terms. IBM Plex Sans and Mono retain the SIL Open Font License 1.1. See [third-party notices](apps/web/public/THIRD_PARTY_NOTICES.txt). Python packages retain their upstream licenses.
