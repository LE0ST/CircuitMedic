# CircuitMedic release runbook

The [competition app](https://circuitmedic-eqfz.onrender.com/) was deployed on 24 December 2026 from integration commit `bf6b02fef857c4b04333c061b9e1d2b7b7e27252`. The [release record](AGENT_LOG.md) reports one Render Free instance with automatic deployment and Blueprint sync off. The steps below document preparation and recovery. Any new publication or redeployment requires separate approval.

## Topology

```text
Browser (Three.js or SVG)
  | HTTPS, first-party cookie, relative API paths
Render TLS proxy
  | $PORT
One Uvicorn worker → apps.api.production:app
  |-- /, /assets, /fonts, theme initializer, icon and notices
  |-- /health and /ready
  |-- /api/v1 and /api/education/v1 → browser-bound in-memory lab
  |-- /api/benchmark/v1/results → SHA-256 checked data/benchmark/final.json
```

Run one instance and one worker. A second process has a separate session dictionary. Splitting static hosting from the API adds a second release, cross-origin cookie handling and CORS. It would not solve session continuity. The browser handles graphics. The server needs CPU and RAM only. The existing native [Render runtime](https://render.com/docs/native-runtimes) includes Node and npm. Render also [supports uv](https://render.com/docs/uv-version) with a root lockfile. No Docker daemon, remote storage or external runtime calls are required.

## Release gates

1. Record the exact approved commit with `git rev-parse HEAD`. Require a clean `git status --short`. Check [LICENSE](../LICENSE), the notices, the three API contracts and the SHA-256 in the [README](../README.md). Keep historical research, QA and evidence packages outside Git. Review historical paths and author metadata before any public source release.
2. Build from a clean checkout. Run the README verification and local launch. Keep the default Vitest timeouts. Review `npm --prefix apps/web audit` and `npm --prefix apps/web audit --omit=dev` separately. Do not use automatic dependency upgrades. Only run tests on reviewed, trusted code. Do not expose Vite, Vitest, test UIs or development ports.
3. Verify the eight-stage lesson and one independent Practice case. Confirm the posterior stays hidden during Compare. Visit all three Benchmark tabs. Check a second browser profile cannot read the first profile's session, even with its UUID. An authorized client must retain cookies between calls. Confirm no hidden hypothesis appears before a decision. See [WebGL recovery probe](../apps/web/qa/webgl-recovery.js).
4. The [official judging period](https://forgehacks-december-2026.devpost.com/rules) runs from December 28, 2026 through January 2, 2027. Recheck the schedule before launch. Confirm December and January instance hours, build and bandwidth quotas and billing settings. Keep the service available through the January 3 announcement. Avoid simultaneous deployments during reviews. Keep a local release available for demonstrations.

## Render configuration

[render.yaml](../render.yaml) describes a single Free Python web service. Verify the selected branch is `integration` and its SHA is the approved release. Auto-deploys are off. Applying a Blueprint can still create a service and start its initial deployment. Do not connect or sync it until authorized. A private repository can remain private when access is granted through an authorized Git integration.

| Setting | Value |
|---|---|
| Root directory | Repository root |
| Runtime | Python 3.12.14 |
| Tools | uv 0.12.10, Node 24.20.0 |
| Workers / instances | 1 / 1 |
| Health check | `/ready` |
| BLAS and OpenMP thread limits | `OPENBLAS_NUM_THREADS=1`, `OMP_NUM_THREADS=1` |
| Secret variables | None |

Leave `CM_LOCAL_HTTP` unset in hosted environments. Never put secrets in a Vite variable. The Vite build forces API mode and an empty base URL. The build marker distinguishes the release bundle from older fixture previews. Development-only fixture code can be present in bundled modules and is not an API fallback. Never use the development entry point `apps.api.main:app` as the public service.

Build command

```sh
uv sync --locked --no-dev && npm --prefix apps/web ci --include=dev --no-audit --no-fund && npm --prefix apps/web run build
```

Start command

```sh
.venv/bin/python -m uvicorn apps.api.production:app --app-dir src --host 0.0.0.0 --port $PORT --workers 1 --no-access-log --limit-concurrency 64
```

The build must finish before startup. The process imports static directories during startup. It will fail if they do not exist. The npm lockfile includes the native esbuild binary for supported platforms. Do not omit optional dependencies. The Windows rehearsal used the platform binary even though npm blocked the esbuild postinstall script. Linux installation and hosting must still be checked on the target platform.

## Operating limits

[Free](https://render.com/docs/free) supplies 0.1 CPU and 512 MB. It can sleep after 15 minutes of inactivity. Allow about one minute for a cold request. The 750 monthly instance hours are shared across the workspace. Exhaustion, maintenance or bandwidth limits can interrupt access. Without a payment method, exhaustion can suspend services. Check billing controls and remaining quotas. Never assume uninterrupted availability or unlimited zero-cost traffic.

For a judging period that requires steady availability, an independently approved change to [0.5c-512mb](https://render.com/docs/compute-plans) provides 0.5 CPU and 512 MB at an estimated [USD 7/month](https://render.com/hosting/apis) before extras. This requires explicit spending approval. Both sizes support managed HTTPS and the same native architecture. Render also supports Docker on web services. A container adds an image build and maintenance burden without changing the in-memory lifecycle.

The browser cookie is HttpOnly, SameSite Strict, Secure and host-only on HTTPS. HTTP loopback uses a separate local cookie. Browser profiles are isolated, tabs in one profile share the credential. Cookie loss, process restart, instance replacement or sleep can end the lab. Sessions expire after 60 minutes without access. Expired entries are reclaimed during creation. At 512 entries the oldest accessed session is evicted. Start a new case after 404. A stale revision returns 409. The server accepts small, fixed-length JSON POSTs up to 8 KiB. Concurrency limits are not per-user rate limiting. This setup is intended for modest trusted traffic and has no durable identity, anti-abuse service or persistence.

## Authorized launch and rollback

1. Obtain independent authorization for the exact Git publication or repository connection, branch and SHA. Obtain public deployment authorization. Confirm a Free plan and spending controls or stop.
2. In Render, create a Blueprint from the approved repository and branch. Review the preview for exactly one free web service and no paid resources. Alternatively configure a single native web service with the settings above. Avoid a second simultaneous copy.
3. Check the build log, HTTPS redirect, secure cookie and the following URLs using the actual assigned hostname. The example uses a shell variable supplied by the operator.

```sh
curl -fsS "$BASE/health"
curl -fsS "$BASE/ready"
curl -fsS "$BASE/api/v1/catalog"
curl -fsS "$BASE/api/benchmark/v1/results"
```

4. Expect HTTP 200, ready status, eight scenarios and Primary EIG/Cost accuracy 0.9996. Confirm correct JavaScript and font delivery, no mixed content, no CORS errors, no stale placeholder data and working first-party cookies. Repeat the reviewer path on a fresh browser. Check again after a genuine idle interval. Do not use artificial keep-alive traffic.
5. If readiness, digest, cookie isolation or Guided fails, withhold the public URL. Inspect startup and provider logs without copying cookies or session identifiers. The runtime suppresses Uvicorn access logs. Provider logs can still contain paths. A failed artifact must remain unavailable. Never substitute or regenerate results. Revert to a previously verified deployment only with authorization, otherwise use the local release. Restarting invalidates sessions. A 503 during Benchmark should clear stale numbers and offer Retry. If the API is entirely unavailable, restore the service and reload.

The repository has no automatic publication pipeline. Repeat all release gates for every subsequent candidate.
