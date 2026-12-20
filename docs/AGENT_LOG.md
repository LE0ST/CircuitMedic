# Engineering log
## Codex
2026-12-20 PET M0 initialized local foundation, docs, uv lock and contracts. Research unchanged. No remote.
## Antigravity
2026-12-20 PET Implemented P0 Interactive Lab Shell in `apps/web` on `feat/interactive-lab` (base `6084641`).
- Decisions: 1:1 OpenAPI v1.0 TypeScript types, HTTP client (`HttpLabApiClient`), and static pre-scripted dev fixtures (`FixtureLabApiClient`) with zero client-side physics/Bayes/entropy/EIG math; `catalog.diagnosis_threshold` drives the posterior threshold line dynamically; server `status` is authoritative; signed `value_v` kept unclipped with exact CM-03 warning; `GET /api/v1/benchmark` returns `503 BENCHMARK_UNAVAILABLE` in fixture mode; no contract edits, no remotes/push/merge.
- Touched paths: `apps/web/**` (commits `3be1c2a`, `c8a075b`, `ad924f6`), `docs/AGENT_LOG.md` (Antigravity section only).
- Tests & verification:
  - `npm run typecheck` (`tsc --noEmit`): passed (0 errors).
  - `npm run test` (`vitest run`): 3 files passed, 12/12 tests passed (OpenAPI contract & error invariants, SVG topology & keyboard probes, Guided Challenge flow, dynamic threshold, CM-03 negative estimate + abstention, in-flight lock, 409 `REVISION_CONFLICT` refetch, Benchmark 503 & 200 null `selective_accuracy`).
  - `npm run build` (`tsc -b && vite build`): succeeded (`dist/assets/index-DQioFuDL.css` 17.10 kB, `dist/assets/index-h_dM296k.js` 273.21 kB).
  - Browser QA on `http://127.0.0.1:5173` (0 console/page errors): verified Guided Challenge end-to-end, keyboard probe selection (`Tab`/`Enter`), Free Practice stress scenario (CM-03 `-0.0124 V` + exact warning + `insufficient_evidence` keeping `H1 / H2` + abstention `is_correct = null`), Benchmark 503 state, and no document-level horizontal overflow at `1920x1080`, `1366x768`, and `390x844`.
- Blockers / notes: None blocking. Minor optional M5 polish: secondary SVG micro-labels scale down small at `390px` mobile width (deferred to M5); `esbuild@0.25.12` postinstall script was blocked by npm 12 `allowScripts` warning without breaking tests or build.
- Status: **COMPLETED** — accepted by Leonardo Yactayo at commit `0725f60` (2026-12-20 PET). Worktree kept clean; standing by for M3 real API handoff. No merges, pushes, or publications performed.
- 2026-12-20 PET **M3 Live API Integration Validation** (`VITE_API_MODE=api`, `VITE_API_BASE_URL=''` on `http://127.0.0.1:5173` proxying to `http://127.0.0.1:8000`):
  - **Verdict: GO** (zero blocking defects, zero contract discrepancies, zero console/uncaught JS errors).
  - Checklist results:
    1. API mode active, fixtures disabled: PASS (`Live API` badge; 0 occurrences of fixture/dev text in DOM or HTML).
    2. Catalog threshold: PASS (`GET /api/v1/catalog` 200, exact 11 OpenAPI fields, `diagnosis_threshold = 0.95` rendered as `Threshold 95.0%`).
    3. Guided Challenge end-to-end: PASS (`M02` `0.3298 V` -> `ambiguous` H1/H2 50/50 -> optional `M01` `0.8093 V` tie persisted -> `M05` `0.4557 V` -> `ready` H1 100.0% -> diagnosed `H1` `Correct Diagnosis`, buttons locked).
    4. Free Practice real measurements: PASS (uniform 20.0%, `2.322 bits`; real backend recommended `M01` `1.922 bits/cr`; `M01` `0.6858 V` -> `ready` H4 100.0%).
    5. Abstention & early diagnosis: PASS (early diagnosis while `ambiguous` reported `Incorrect Diagnosis` + `Evidence Sufficient? No`; abstention reported `Abstained` with `Abstained (no hypothesis selected)`, truth `H2`, buttons locked).
    6. Revision conflict recovery & request locking: PASS (real stale `POST /measurements` with `expected_revision: 0` returned `409 REVISION_CONFLICT`, `GET /api/v1/sessions/{id}` recovered `rev 1`; frontend in-flight lock + 409 auto-refetch verified in Vitest).
    7. Session reset & hidden-state protection: PASS (`New Session` cleared outcome back to `rev 0`; active `POST /api/v1/sessions` returned 201 with exact 14 OpenAPI fields, `outcome: null`, zero leaked hidden-state keys).
    8. Benchmark 503 handling: PASS (`GET /api/v1/benchmark` returned `503 BENCHMARK_UNAVAILABLE`, UI rendered graceful unavailable panel with 0 fabricated metrics tables).
    9. Console, responsive & keyboard: PASS (0 JS runtime/page errors; `Tab`/`Enter` on SVG probes `A` and `Vout` toggled filters; 0 px horizontal overflow at `1920x1080`, `1366x768`, and `390x844`).
    10. Backend/frontend discrepancies (reported for Codex, no contract/backend edits made): (a) minor wording note: backend tutor message uses `"expected 1 bits"` pluralization; (b) dev fixture guessed `M02` as initial Free Practice recommendation whereas live backend selects `M01` (UI rendered server response dynamically with zero hardcoding).
  - Visual fix applied (frontend only): `apps/web/src/components/SchematicSvg.tsx` shortened/re-centered follower feedback footnote to `"Follower feedback (Vout → −)"` (`x=540`) for clean clearance from `GND`; re-verified visually in browser (`0` console errors) and via `typecheck` (0 errors), `vitest run` (3 files, 12/12 passed), and `vite build` (`dist/assets/index-BG2OKnCY.js` 273.21 kB).
  - Note: First browser tab wedged on Playwright calls after Checkpoint 1; fresh browser subagent completed Checkpoints 2–5 and visual re-check cleanly. Visual evidence captured under `browser_evidence/` (`final_step_6.png` Inicio, `final_step_22.png` Ambigüedad/Recomendación, `final_step_34.png` Diagnóstico, `final_step_55.png` Abstención, `final_step_71.png` Benchmark 503, `final_step_79.png` SVG polish re-check).
  - Blockers: None. No contract/backend modifications, merges, pushes, or publications performed.

## Grok Build
Pending handoff.
M0 contract tests/test_contract.py passed (1). Freeze A established. Worktrees CircuitMedic-{codex,antigravity,grok} from this revision.
