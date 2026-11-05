# Phase 9 Security / Performance / Operations Hardening Design

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

**Status:** Frozen implementation design candidate for `P9-security-performance-operations-hardening`  
**Date:** 2026-09-15 KST  
**Audit evidence:** `.agent/evidence/2026-09-15-phase9-p9-01-fresh-baseline.md`, `.agent/evidence/2026-09-15-phase9-p9-01-security-ops-audit-freeze.md`

## 1. Goal

Harden the accepted Phase 8 application/runtime before OCI deployment without adding product features, changing analytics/auth/data ownership, changing dependency locks, resetting data, or weakening inherited gates.

Phase 9 is complete only when security/abuse behavior, backup/restore, structured observability, capacity, Local Parity resilience, rollback, and the protocol-owned `release-check` are executable and freshly verified.

## 2. Non-goals

Phase 9 does not perform OCI deployment, DNS/TLS/Certbot, HSTS, real production OAuth/Resend/Turnstile activation, real production secrets, real Object Storage upload, or claim a production Git-SHA artifact from the current UNBORN repository.

## 3. Frozen invariants

- `parser_version=1.0.0`, `metric_definition_version=1.0.0` unchanged.
- Canonical PUBG fixtures and Phase 2/5/6/7/8 visual artifacts remain read-only.
- Better Auth remains auth owner; FastAPI/Alembic remains `app` owner.
- No package/lock/runtime-version pin changes.
- No migration additions, downgrades, resets, snapshot updates, live-PUBG dependency, retry inflation, test skip, security bypass, or severity weakening.
- Every new operational verifier is deterministic and owns no hidden Docker startup/build/reset/public-network behavior.

## 4. Security and abuse architecture

### 4.1 Repository and image scanning

`projectctl` gains Phase 9 security checks that validate repository secret/config boundaries and invoke a pinned/available external image scanner without hiding absence. The Execution Protocol names Trivy, therefore a missing Trivy executable is a BLOCKED prerequisite rather than a silent Docker Scout substitution. Docker Scout remains useful baseline/review evidence.

The final image remediation strategy is surface reduction before dependency change:

- web runtime must contain only the Node runtime and standalone application artifacts required to serve Next.js;
- backend becomes a builder/runtime multi-stage image so `uv` and build-only tooling do not ship;
- compatible OS security updates/removal of unused runtime packages are allowed inside Dockerfiles while exact Node/Python application runtime pins remain unchanged;
- web/api/worker run non-root;
- parity/production app containers use `no-new-privileges` and drop unnecessary capabilities where executable behavior proves compatibility.

### 4.2 HTTP headers

Apache owns production-like edge headers in parity and production templates. Frozen P9 baseline:

- CSP: self-only baseline with `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `form-action 'self'`, self/data image policy, self font, self inline-compatible style/script, self connect.
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`
- `X-Frame-Options: DENY`
- Apache version disclosure reduced with `ServerTokens Prod` / `ServerSignature Off`.

HSTS waits for Phase 10 TLS. Phase 10 may add only exact provider origins needed for real Turnstile/provider activation.

### 4.3 Public FastAPI admission

Add a project-owned Redis-backed limiter before public `/api/v1` work:

- general public API: 120 requests/60s/IP;
- player summary/cache-miss-capable route: 30 requests/60s/IP;
- trusted IP comes only from the sanitized `X-Real-IP` boundary in parity/production; local tests use explicit loopback fallback;
- keys are `abuse:api:*` and never store raw account identifiers;
- rejection returns 429 `API_RATE_LIMITED` + `Retry-After`;
- Redis failure returns 503 `ABUSE_CONTROL_UNAVAILABLE`, not unlimited fail-open;
- health endpoints are excluded.

This does not replace Better Auth's already-accepted limits.

### 4.4 Upstream failure mapping

Public product routes must not leak upstream error bodies. `PubgAuthenticationError`/permanent upstream credential rejection is mapped to 502 `UPSTREAM_AUTHENTICATION_FAILED`; transient failures remain bounded 503 and rate limit remains 429. Unsafe redirects/oversize responses remain rejected by existing client controls.

## 5. Backup / restore architecture

PostgreSQL is the only authoritative backup target. Both `auth` and `app` schemas are included; Redis is explicitly non-authoritative.

Create focused cross-platform Python operational tooling under `tools/ops/`:

- `backup.py`: invokes PostgreSQL 18 `pg_dump -Fc --no-owner --no-acl`, computes SHA-256/size, captures non-sensitive schema/table-count manifest, writes result metadata.
- `restore_smoke.py`: validates checksum, refuses source DB as target, creates a uniquely named disposable target, restores, compares schema/table counts and migration/auth presence, then removes only the disposable target.
- `common.py`: safe subprocess/result handling, DSN redaction, metadata serialization, PostgreSQL command discovery/container execution boundary.

The tool may operate through the already-running PostgreSQL container or explicit PostgreSQL command path. It never starts Docker itself. Credentials are consumed from environment/process execution only and never serialized.

Metadata fields are exactly those frozen in P9-01 evidence. Retention is 7 daily + 4 weekly generations. Phase 9 implements a local/credential-free destination contract; OCI Object Storage credentials/upload are Phase 10.

## 6. Structured observability architecture

### 6.1 Backend

Create `backend/src/pubg_insight/observability.py` containing:

- recursive secret-key/value redaction;
- credential-URI redaction;
- one-line JSON event serializer/emitter;
- stable event-field filtering/bounding;
- request-ID generation.

FastAPI middleware logs request completion with generated correlation ID, route/method/status/duration and returns `X-Request-ID`. It does not log bodies/query strings. Successful liveness noise may be omitted; readiness failures must be visible.

RQ ingestion emits start/success/failure events with `job_id`, retry count, stable error class/code, duration, platform/match identifiers when useful. Plain interpolated enqueue warnings are replaced with structured events.

### 6.2 Web/Auth

`apps/web/src/auth/security-events.ts` gains recursive redaction before serialization and a bounded event schema. Raw password/token/cookie/connection credentials must never survive nested `detail`. Existing event semantics remain unchanged.

## 7. Capacity/performance architecture

Create deterministic Phase 9 capacity tooling/tests under `tools/ops/` and `tests/ops/`.

Two modes are separated:

1. **Running Local Parity measurements** — Apache/Web/FastAPI deterministic local route, DB/Redis latency, container memory. The verifier assumes parity is already running and never starts it.
2. **Isolated deterministic worker measurements** — fixture-backed job harness in an isolated DB/queue namespace; no live PUBG. This may use test dependency injection or a test-only transport seam, never a production bypass enabled by production configuration.

Budgets are exactly those frozen in `.agent/evidence/2026-09-15-phase9-p9-01-security-ops-audit-freeze.md`: 100 ms network p95, 5 ms DB/Redis p95, 768 MiB parity RSS, 256 MiB individual web/api/worker steady-state, and RQ 5s single/30s eight-job drain.

Phase 8 Web Vitals remain a separate inherited gate.

## 8. Rollback architecture

P9 rollback is local proof only because the checkout is UNBORN.

- known-good local identities are the accepted pre-P9 image digests/tag aliases recorded in audit evidence;
- candidate images get explicit local candidate identities;
- rollback never runs `alembic downgrade`, restores a DB, removes volumes, or mutates schema;
- before candidate switch, capture app/auth schema heads and non-sensitive table-count manifest;
- candidate and restored-known-good each must pass health/readiness, auth/JWKS, deterministic product smoke and `verify-parity`;
- authoritative DB manifest must remain unchanged unless the test intentionally creates isolated disposable data;
- production Git-SHA release identity remains Phase 10-blocked.

## 9. `projectctl` gate architecture

Add thin, explicit command families only after the underlying checks exist:

- `verify-security-ops` — Phase 9 application/config/security/abuse deterministic tests plus scanner prerequisite/result checks.
- `verify-backup-restore` — validates an explicitly supplied/known local backup proof; no hidden dump/restore of active DB.
- `verify-observability` — structured/redaction/backend/auth tests.
- `verify-capacity` — measures already-running parity + deterministic isolated worker harness; no service startup.
- `verify-rollback` — validates explicitly prepared candidate/known-good local identities and proof metadata; no hidden deploy.
- `release-check` — final aggregator only, materialized in P9-07.

`release-check` must not own setup. Missing scanner, image, parity runtime, backup proof, or rollback proof is BLOCKED/FAIL with explicit prerequisite text.

## 10. TDD boundaries

Each P9 implementation phase starts with a frozen RED suite:

- P9-02: security scan/config/header/non-root/public API limiter/upstream-error tests.
- P9-03: backup metadata/checksum/secret exclusion/isolation/restore integrity tests.
- P9-04: redaction/request-ID/structured HTTP/RQ/auth event tests.
- P9-05: capacity harness/budget failure tests, then runtime hardening only if measurements require it.
- P9-06: rollback identity/schema/data-preservation proof tests.
- P9-07: `release-check` projectctl contract RED before handler implementation.

Tests may not weaken existing gates or rely on live PUBG/public services.

## 11. Verification checkpoints

At each durable boundary:

1. targeted RED→GREEN proof;
2. inherited relevant regressions;
3. evidence under `.agent/evidence/`;
4. ledger advancement;
5. `python tools/projectctl.py checkpoint ...`;
6. `python tools/projectctl.py verify-state` => `CHECKPOINT_MATCH`.

Final P9 acceptance reruns all inherited Phase 8 gates, backend/frontend/build/locked-install regressions, Local Parity, restore/rollback evidence, security/ops review, then nulls Phase 9 pointers.
