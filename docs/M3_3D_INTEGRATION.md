# Integrated 3D lab • M3 functional check and M5 handoff

20 December 2026 PET. Integration only. The 12 commits after ae3a983 through 8d03251 include the SVG clearance fix and live QA, 3D-1 PCB, meter, probe, welcome and fallback, then 3D-2 lazy loading, rendering refinements, rotary input, snap, action dock, direct confirmation and tests. Merge 5c9f571 retained the agent records. UX commit 4496386 changed only the empty diagnosis state, tie labels, introductory M02 copy and regression tests. No layout or scene redesign.

## Product versus scientific revision

Product package and lockfile match 8d03251, including three and @types/three 0.187.0. The product web lockfile differs from the web lockfile recorded at 86711c4. Use the exact detached scientific revision for any separately authorized evaluation. Never substitute the product checkout for frozen preflight. No manifest recalculation or replacement. Freeze A, the closed Freeze B record including a27847a shell guidance, OpenAPI, backend, MITNC-1.0 and AGENTS.md preserved. Third-party terms remain independent. public/THIRD_PARTY_NOTICES.txt carries installed React, React DOM, Scheduler and Three.js license texts into dist. npm ci retained the lockfile and npm blocked esbuild postinstall; installed native build worked.

## Verification

- uv sync --locked and uv run --locked pytest -W error -q -rA passed 97 tests including mandatory PHY-09, API projection and duplicate requests. No calibration or final experiments.
- npm.cmd ci --prefer-offline --no-audit --no-fund, npm.cmd run typecheck, npm.cmd test -- --maxWorkers=1 --testTimeout=30000 and npm.cmd run build in API mode. 21/21 passed. Concurrent headless Chromium and default Vitest had seven 5 s timeouts. No assertion or repository timeout setting was relaxed.
- Live headless Chromium at 1366x768 via Vite 5174 and FastAPI 8000. WebGL2 canvas 1022x720 with SwiftShader enabled. Guided empty selector, disabled submit, two equal priors, M02 ambiguity, same session and first reading after schematic/PCB switch, used M02 disabled, M05 ready and manual diagnosis. Practice with WebGL deliberately disabled showed SVG fallback, M02 and abstention. No uncaught page exceptions. Active snapshots had no outcome or truth field. Benchmark 503 expected.

## M5 risks

Recheck native GPU and touch, drag and rotary behavior, mobile labels and probe alignment. Browser smoke was functional, not a frame-rate or pixel-quality benchmark. Three.js lazy chunk 590.23 kB minified, 149.06 kB gzip. Check first-load cost. Multiple revision-zero session responses appeared during development startup and mode selection. Check production behavior and in-memory growth separately; no duplicate charge observed. Prior backend singular-bit wording remains deferred. No P1/P2 or public release.
