# Engineering log
## Codex
2026-12-20 PET M0 initialized local foundation, docs, uv lock and contracts. Research unchanged. No remote.
## Antigravity
Pending handoff.

## Grok Build
Pending handoff.
M0 contract tests/test_contract.py passed (1). Freeze A established. Worktrees CircuitMedic-{codex,antigravity,grok} from this revision.
2026-12-20 PET M1 independent nodal verification on research/independent-validation. Added experiments/validation/{nodal,phy09_crosscheck}.py and tests/validation/test_nodal_physics.py. Solver uses complex MNA with distinct B and VOUT unknowns and VB=VOUT; it does not import circuitmedic analytical functions. uv sync --locked; uv run --locked pytest: 18 passed, 1 skipped (in-tree PHY-09 waits for circuitmedic.physics on this worktree). PHY-06 max |H1-H2| output 5.72e-16. PHY-07 A separation at f0 0.259893 V. PHY-08 max |H0-H2| A 4.97e-16. Unequal capacitors C1=11 nF, C2=9 nF break H0/H2 A equivalence (max 3.58e-2). Perturbed resistor swap preserves output (max 5.55e-16). PHY-09 executed against Codex feat/scientific-core 0bc10bf src/circuitmedic/physics.py: worst complex error 7.78e-16 < 1e-9 across H0-H4, 200 log frequencies, VOUT and A. Default pytest still skips PHY-09 until the analytical engine is present here. No Codex/Antigravity files edited. No benchmark.
