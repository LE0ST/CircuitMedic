# Engineering log
## Codex
M0 contract tests/test_contract.py passed (1). Freeze A established. Worktrees CircuitMedic-{codex,antigravity,grok} from this revision.
2026-12-20 PET M0 initialized local foundation, docs, uv lock and contracts. Research unchanged. No remote.
M1/M2 local core 2026-12-20 PET. src/circuitmedic/{physics,engine}.py and tests/test_{physics,engine}.py. Local KCL check on 200 frequencies per state passed. Equal-capacitor exact cancellation fixed 1.42e-14 posterior drift. External Grok PHY-09 review pending.
35 tests passed with warnings as errors. GH32 vs GH64 max absolute difference 3.142e-5 bits across uniform, guided and 10 pairs at 9 weights (.001,.01,.1,.3,.5,.7,.9,.99,.999). Local warm controller + eig_cost p95 3.67 ms across 276 calls, exploratory only. No final benchmark. No frontend dependency.
2026-12-20 PET M1 CLOSED. Integrated e4dc5dd with 0bc10bf. Retained both log histories. Local default src in phy09_crosscheck.py, mandatory import in test_nodal_physics.py. uv run --locked pytest -v -W error -rA: 53 passed, zero skipped. Independent PHY-09 worst 7.779302e-16 (H1, 200 points per state), limit 1e-9. No blockers.
2026-12-20 PET M3 branch feat/lab-api from ddd51b4. apps/api/main.py, src/circuitmedic/lab.py, tests/test_api.py and tests/test_wire.py. 70 passed with pytest -q -W error. Single-process per-session locks, public snapshots, nominal guided lesson and ±5% practice, signed estimates. Benchmark 503 by design. No M4 evaluation.
## Antigravity
Pending handoff.

## Grok Build
2026-12-20 PET M1 independent nodal verification on research/independent-validation. Added experiments/validation/{nodal,phy09_crosscheck}.py and tests/validation/test_nodal_physics.py. Solver uses complex MNA with distinct B and VOUT unknowns and VB=VOUT; it does not import circuitmedic analytical functions. uv sync --locked; uv run --locked pytest: 18 passed, 1 skipped (in-tree PHY-09 waits for circuitmedic.physics on this worktree). PHY-06 max |H1-H2| output 5.72e-16. PHY-07 A separation at f0 0.259893 V. PHY-08 max |H0-H2| A 4.97e-16. Unequal capacitors C1=11 nF, C2=9 nF break H0/H2 A equivalence (max 3.58e-2). Perturbed resistor swap preserves output (max 5.55e-16). PHY-09 executed against Codex feat/scientific-core 0bc10bf src/circuitmedic/physics.py: worst complex error 7.78e-16 < 1e-9 across H0-H4, 200 log frequencies, VOUT and A. Default pytest still skips PHY-09 until the analytical engine is present here. No Codex/Antigravity files edited. No benchmark.
