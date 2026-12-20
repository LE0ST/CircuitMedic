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

## Grok Build
Pending handoff.
M0 contract tests/test_contract.py passed (1). Freeze A established. Worktrees CircuitMedic-{codex,antigravity,grok} from this revision.
