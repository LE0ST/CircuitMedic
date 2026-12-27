[![CircuitMedic — Two faults. One voltage. Six credits. A probe and meter on the 3D board.](docs/assets/readme/hero.jpg)](https://circuitmedic-eqfz.onrender.com/)

**[Live demo](https://circuitmedic-eqfz.onrender.com/)** · **[Watch demo · 2:50](https://www.youtube.com/watch?v=EzPOfWQZkCs)** · **[Devpost](https://devpost.com/software/circuitmedic-hs2tv1)** · **[Scientific documentation](docs/SCIENTIFIC_ACCEPTANCE.md)**

[![Python 3.12](docs/assets/readme/python.svg)](pyproject.toml) [![Evidence from simulation](docs/assets/readme/scope.svg)](docs/EXPERIMENTS.md) [![Source available under MITNC-1.1](docs/assets/readme/license.svg)](LICENSE)

# CircuitMedic

A simulator predicts what a circuit will do. CircuitMedic hides a fault and asks you to work backwards. **Which measurement would change your mind?** A physics model and a Bayesian guide help you decide where to spend your next credit.

**99.96% accuracy** (2,499 of 2,500) in the primary simulation · **1.8028** mean credits per case · **117 confident errors** in 1,000 cases under combined stress. These results describe the automated policy. Students make their own decisions.

> Start with **Guided Lesson**. No sign-in required. Allow about a minute for the first load if Render has been idle. Use **Schematic** if WebGL is unavailable.

## The reading that leaves a tie

One resistor in a unity-gain Sallen–Key low-pass filter has doubled. You spend one credit at the output near 1.59 kHz and read **0.3063 V**. R1 and R2 are still equally likely. Would changing the frequency help?

![Guided Lesson showing the two resistors on the interactive board and a meter](docs/assets/readme/guided.jpg)

The output depends on the sum and product of the resistances. Swapping them leaves both quantities unchanged at **every frequency**. Move the probe between the resistors instead. Two credits buy a reading at node A.

| Output · 1 credit | Node A · 2 credits |
| --- | --- |
| [![After the output reading R1 and R2 remain tied at 50% each](docs/assets/readme/tie.jpg)](docs/assets/readme/tie.jpg) | [![Node A reads 0.7248 V against predictions of 0.45 V and 0.71 V](docs/assets/readme/node.jpg)](docs/assets/readme/node.jpg) |
| Both predict 0.316 V nominally. | Which prediction fits 0.7248 V? |

<details>
<summary>Reveal the diagnosis and Bayesian update</summary>

R2 doubled. Its nominal prediction of about 0.71 V is closer than R1’s 0.45 V. In the guided case, the probability of R2 rises above 99%. The lab asks for your comparison before showing this update.

![Updated probabilities favor R2 after the internal reading](docs/assets/readme/posterior.jpg)

In Free Practice, a healthy circuit and doubled R2 can produce **identical nominal readings at node A**. A useful probe depends on which explanations remain. [See the equations](docs/MATH.md).

</details>

## One case, two views

![Recorded Free Practice session switching from the 3D board to the schematic and back](docs/assets/readme/probe.gif)

The same measurement log follows you between views. **Free Practice** adds a healthy circuit and two capacitor faults. Follow a suggestion or choose your own test. You can submit a diagnosis or abstain.

<details>
<summary>Open the gallery · welcome, practice, board and schematic</summary>

| Start a lesson | Consider five explanations |
| --- | --- |
| [![Welcome screen with Guided Lesson and Free Practice](docs/assets/readme/welcome.jpg)](docs/assets/readme/welcome.jpg) | [![A 500 Hz observation favors a healthy circuit](docs/assets/readme/practice.jpg)](docs/assets/readme/practice.jpg) |
| **3D bench** | **SVG schematic** |
| [![Bench with one logged measurement](docs/assets/readme/board.jpg)](docs/assets/readme/board.jpg) | [![Same 0.2344 V observation in schematic view](docs/assets/readme/schematic.jpg)](docs/assets/readme/schematic.jpg) |

</details>

## How the AI chooses a test

![Predict a voltage, measure it, update the posterior and select the next test by expected information per credit](docs/assets/readme/cycle.svg)

1. **Predict.** Circuit equations give a nominal voltage for each hypothesis, node and frequency.
2. **Measure.** The simulated case keeps its component deviations throughout the session. Additive noise can produce a negative voltage estimate. The lab preserves the sign.
3. **Update.** Bayes’ rule scores the observation history against the predictions. The tutor explains the evidence using computed facts.
4. **Select.** Rank unused, affordable tests by the expected reduction in uncertainty divided by their price. In the resistor tie, an output test offers zero bits. Node A offers about one bit for two credits.

The nominal natural frequency is 1,591.55 Hz. The half-power cutoff is about 1,024.31 Hz. The first guided output probe is a teaching prompt. The recommendation engine runs on CPU without a language model. [Engine](src/circuitmedic/) · [Learning flow](docs/SPEC.md)

## System architecture

![React and TypeScript display Three.js or SVG. FastAPI on Render serves revisioned lab sessions and a separate verified benchmark.](docs/assets/readme/system.svg)

One Uvicorn worker serves the built frontend and API. Restarting it clears temporary sessions. The server verifies the benchmark digest on read and returns HTTP 503 when evidence is missing or invalid. Opening Benchmark never runs the experiments.

[Architecture](docs/ARCHITECTURE.md) · [Lab API](contracts/openapi.json) · [Education API](contracts/education.openapi.json) · [Benchmark API](contracts/benchmark.openapi.json) · [Deployment](docs/DEPLOYMENT.md)

## Scientific evaluation

On **2,500 balanced simulated cases** with ±5% component tolerance and 10 mV noise, EIG/Cost correctly diagnosed **2,499** (99.96%, 95% CI 99.88–100%). Coverage was 100%. It averaged 1.4024 measurements and 1.8028 credits. One confident diagnosis was wrong.

![Mean simulated credits and accuracy for Random, Fixed, EIG and EIG per credit. Lower cost is better.](docs/assets/readme/cost.png)

Mean cost was **33.27% lower than Random** (2.7016 credits) and **25.63% lower than EIG** (2.4240). Fixed came closest at 1.8948. The chart shows intervals for each mean. The table reports paired differences against each comparator in absolute units.

| Primary comparator | Mean credits saved by EIG/Cost [95% CI] | Accuracy difference in percentage points [95% CI] |
|---|---:|---:|
| Random | 0.8988 [0.8484, 0.95001] | +2.68 [2.08, 3.36] |
| Fixed | 0.0920 [0.0752, 0.1108] | +3.72 [3.00, 4.52] |
| EIG | 0.6212 [0.58039, 0.6604] | +0.48 [0.20, 0.76] |

The four policies share the same simulated cases and stopping criteria. The prespecified rule requires the lower confidence bound for savings to exceed zero and the lower bound for accuracy difference to exceed −2 percentage points. All three Primary comparisons met both conditions. The intervals use 2,000 paired episode resamples, without multiplicity adjustment.

<details>
<summary>Inspect the benchmark overview and statistical evidence</summary>

![Primary benchmark overview with accuracy and mean measurement cost](docs/assets/readme/overview.jpg)

![Evidence tab showing paired comparisons and confidence intervals](docs/assets/readme/evidence.jpg)

</details>

### When the model is too confident

With ±10% component variation and 30 mV noise, accuracy fell to **88.30%**. At **100% coverage**, the policy made **117 high-confidence errors in 1,000 cases**. The nominal likelihood overlooks dependence between readings from the same imperfect components.

Only Primary is confirmatory. The seven secondary scenarios comprise three distribution shifts and four sensitivities that reuse Primary cases and standardized noise. Savings against Fixed were inconclusive under high noise and combined shift. At equal probe prices, EIG and EIG/Cost tied in aggregate.

## Quick start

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

## Reproducibility

The [competition application](https://github.com/LE0ST/CircuitMedic/tree/bf6b02fef857c4b04333c061b9e1d2b7b7e27252) was deployed from `bf6b02f`. See [Freeze A](docs/EXPERIMENTS.md), [Freeze B](docs/FREEZE_B.md), [calibration](docs/CALIBRATION.md) and its [independent review](docs/CALIBRATION_REVIEW.md).

Scientific candidate `86711c463eff95ac1e0e503fcbc6fa72831bbcab` is distinct from the educational application revision. Verify the original [export](data/benchmark/final.json) without regenerating it.

```sh
uv run --locked python -c "import hashlib,pathlib,sys; h=hashlib.sha256(pathlib.Path('data/benchmark/final.json').read_bytes()).hexdigest(); print(h); sys.exit(h!='51f2ccda987fadfc424bad42ea26ee1731d5b781fbe835725aa3d64a456273e6')"
uv run --locked pytest -q --deselect=tests/validation/test_protocol.py::test_metrics_and_paired_bootstrap_shapes
npm --prefix apps/web run typecheck
npm --prefix apps/web test -- --no-file-parallelism
```

The excluded test creates bootstrap samples. The release checks reuse the accepted results. Individual trajectories and resample indices were not retained. See the [protocol](docs/EXPERIMENTS.md), [scientific acceptance and limitations](docs/SCIENTIFIC_ACCEPTANCE.md) and [deployment runbook](docs/DEPLOYMENT.md).

## Repository map

| Path | Purpose |
| --- | --- |
| [apps/web](apps/web/) · [apps/api](apps/api/) | Lab interface and HTTP services |
| [src/circuitmedic](src/circuitmedic/) | Physics, inference and policy |
| [experiments](experiments/) · [tests](tests/) | Independent simulation and checks |
| [data/benchmark](data/benchmark/) · [docs](docs/) | Accepted results and methods |

## Limits and next steps

The lab covers one idealized filter and five explanations. A posterior above 0.95 can still be wrong. The study establishes neither global optimality nor performance on hardware or in a classroom. Future work includes testing calibration and abstention under shift, comparing against a physical filter and evaluating how students justify a probe on an unfamiliar circuit.

## Author and tools

**Leonardo Yactayo** · Electronic Engineering · Universidad Nacional Mayor de San Marcos, Peru · ForgeHacks December 2026, AI + Education.

Leonardo Yactayo designed and led CircuitMedic. AI-assisted engineering included Codex for scientific implementation, API and integration, Antigravity for the frontend, and Grok Build for independent validation and frontend refinements.

## License

Copyright © 2026 Leonardo Yactayo. [MIT + No Capture License](LICENSE), SPDX `LicenseRef-MITNC-1.1`. Source-available, not OSI open source. Preserve the full license, notices and exclusions. React, React DOM, Scheduler and Three.js retain their MIT terms. IBM Plex Sans and Mono retain the SIL Open Font License 1.1. See [third-party notices](apps/web/public/THIRD_PARTY_NOTICES.txt). Python packages retain their upstream licenses.
