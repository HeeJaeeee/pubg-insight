# Phase 9 Security / Performance / Operations Hardening Implementation Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Materialize deterministic pre-deployment security, abuse, backup/restore, observability, capacity, Local Parity resilience, rollback, and a non-stub release gate while preserving all Phase 0–8 product/data/auth/UI contracts.

**Architecture:** Harden existing ownership boundaries in place. Security/abuse stays at the current Better Auth/FastAPI/Apache boundaries; backup/restore and capacity/rollback are repository-owned operational tools under `tools/ops`; observability is project-owned structured JSON without a new dependency. Verification remains thin `projectctl` aggregation with no hidden setup or live external dependency.

**Tech Stack:** Next.js 16.3.4 / React 19.2 / Better Auth 1.7.3, FastAPI 0.141.1 / Python 3.13.15, PostgreSQL 18.6, Redis 8.10.1, RQ 2.12.0, Apache 2.4, Docker Compose, pytest/Vitest/Playwright, Trivy protocol requirement plus Docker Scout baseline evidence.

**Spec:** `docs/superpowers/specs/2026-09-15-phase9-security-performance-operations-design.md`

## Global Constraints

- No dependency/lock/runtime-version pin changes.
- No architecture, product API schema, analytics, auth ownership, migration, fixture, or visual-golden changes.
- No DB reset/destructive migration or active-data restore.
- Deterministic acceptance must not call live PUBG/public services.
- `parser_version=1.0.0` and `metric_definition_version=1.0.0` remain unchanged.
- Security severity/capacity thresholds are frozen by `.agent/evidence/2026-09-15-phase9-p9-01-security-ops-audit-freeze.md` and cannot be weakened.
- Operational gates never start/rebuild Docker, install tools, update snapshots, or mutate active data implicitly.
- Repository is UNBORN; durable boundaries use `projectctl checkpoint`/`verify-state`, not fabricated Git-SHA release identity.

---

### Task 1: P9-02 Security / Abuse RED contract

**Files:**
- Create: `backend/tests/test_phase9_security_abuse.py`
- Create: `tests/ops/test_security_contract.py`
- Modify: `tests/test_projectctl.py`
- Evidence: `.agent/evidence/2026-09-15-phase9-p9-02-security-abuse-red.md`

**Interfaces:**
- Consumes: frozen P9-01 matrix and existing `PubgAuthenticationError`, Better Auth policies, Apache templates, Dockerfiles.
- Produces: executable failing assertions for `ApiAdmissionLimiter`, upstream error mapping, required headers, non-root containers, scan prerequisites, and `verify-security-ops` projectctl command.

- [ ] **Step 1: Write backend RED tests for API admission and upstream failure mapping**

Test requirements:

```python
# general public bucket permits 120/60s and rejects request 121 with 429 + Retry-After
# player-summary bucket permits 30/60s and rejects request 31
# Redis failure returns 503 code ABUSE_CONTROL_UNAVAILABLE
# health endpoints bypass admission limiter
# trusted X-Real-IP is used in parity/production; spoofed X-Forwarded-For is not
# PubgAuthenticationError maps to 502 code UPSTREAM_AUTHENTICATION_FAILED
# returned body does not include upstream 401 body, key, Authorization header, or DSN
```

- [ ] **Step 2: Write operations RED tests for edge/container/security policy**

Assertions read repository files without network:

```text
infra/apache/parity.conf + pubg-insight.conf contain exact frozen headers
Apache version disclosure directives are present
web/backend Dockerfiles define non-root runtime users
production/parity web/api/worker set no-new-privileges and drop capabilities where specified
release/runtime config contains no real secrets
```

- [ ] **Step 3: Write projectctl RED contract**

`tests/test_projectctl.py` asserts `verify-security-ops` exists, is non-stub, owns no service startup/reset/network fetch, and fails/BLOCKS explicitly when required scanner/image prerequisites are absent.

- [ ] **Step 4: Run RED suite**

Run:

```text
uv run --project backend pytest backend/tests/test_phase9_security_abuse.py -q
uv run --project backend pytest tests/ops/test_security_contract.py -q
uv run --project backend pytest tests/test_projectctl.py -q
```

Expected: failures specifically because limiter/header/non-root/new gate implementation is absent; no unrelated inherited failure.

- [ ] **Step 5: Record RED evidence and checkpoint**

Advance ledger to `P9-02-02-security-abuse-green`, checkpoint with RED evidence, require `CHECKPOINT_MATCH`.

---

### Task 2: P9-02 Security / Abuse GREEN

**Files:**
- Create: `backend/src/pubg_insight/security.py`
- Modify: `backend/src/pubg_insight/api/app.py`
- Modify: `backend/src/pubg_insight/api/routes.py`
- Modify: `backend/src/pubg_insight/settings.py`
- Modify: `backend/Dockerfile`
- Modify: `apps/web/Dockerfile`
- Modify: `infra/apache/parity.conf`
- Modify: `infra/apache/pubg-insight.conf`
- Modify: `infra/compose.parity.yaml`
- Modify: `infra/compose.production.yaml`
- Modify: `tools/projectctl.py`
- Test: files from Task 1 plus inherited auth/data tests

**Interfaces:**
- Produces: `ApiAdmissionLimiter`, stable FastAPI failure envelopes, hardened edge headers/runtime identities, `verify-security-ops`.

- [ ] **Step 1: Implement Redis-backed API limiter minimally**

Core shape:

```python
@dataclass(frozen=True)
class AdmissionDecision:
    allowed: bool
    retry_after_seconds: int

class ApiAdmissionLimiter:
    def check(self, client_ip: str, bucket: str, limit: int, window_seconds: int = 60) -> AdmissionDecision:
        ...
```

Use atomic Redis increment/expiry semantics and `abuse:api:` prefix. Redis errors become explicit control-unavailable errors; do not fail open.

- [ ] **Step 2: Add middleware/request boundary and route-specific player-summary bucket**

General `/api/v1` uses 120/60s; player summary additionally uses 30/60s. Health excluded. Generate stable 429/503 envelopes and `Retry-After`.

- [ ] **Step 3: Map PUBG authentication failure**

Catch `PubgAuthenticationError` and return 502 with only:

```json
{"detail":{"code":"UPSTREAM_AUTHENTICATION_FAILED","message":"Upstream PUBG authentication failed"}}
```

No upstream body/secret in response.

- [ ] **Step 4: Harden Apache headers and disclosure**

Apply the exact P9-01 frozen header set to parity and production templates. Do not add HSTS.

- [ ] **Step 5: Harden runtime containers without changing pins**

Use non-root runtime users. Convert backend to builder/runtime multi-stage so `uv` and build tooling are absent from final runtime. Remove unused package-manager/build tooling from web runtime where safe. Apply `no-new-privileges`/capability drops to web/api/worker after parity proves compatibility.

- [ ] **Step 6: Implement `verify-security-ops` thin gate**

Aggregate deterministic security/abuse tests and repository config checks. Trivy absence returns explicit BLOCKED; Docker Scout remains evidence only. Do not start services/build images inside handler.

- [ ] **Step 7: Run targeted GREEN and inherited regression**

```text
backend Phase 9 security tests
ops security tests
projectctl tests
verify-security
verify-auth
verify-data
verify-ingestion
```

Then rebuild parity images explicitly outside the gate and re-run `verify-parity` + header/non-root runtime probes.

- [ ] **Step 8: Fresh image scan review**

Run Docker Scout and, if Trivy is available, frozen Trivy checks. Remove fixable runtime findings within allowed Dockerfile surface. A finding requiring package/lock/runtime-pin change becomes Exception/BLOCKED rather than an unauthorized dependency edit.

- [ ] **Step 9: Evidence/checkpoint**

Mark P9-02 complete only with fresh security/auth/data/parity proof and `CHECKPOINT_MATCH`.

---

### Task 3: P9-03 Backup / Restore RED

**Files:**
- Create: `tests/ops/test_backup_restore.py`
- Create: `tests/ops/test_backup_cli.py`
- Modify: `tests/test_projectctl.py`

**Interfaces:**
- Produces frozen expected `BackupMetadata`, checksum/retention/isolation behavior and `verify-backup-restore` contract.

- [ ] **Step 1: RED metadata/secret tests**

Expected metadata keys exactly match P9-01. Inject DSNs/tokens into environment and prove serialized metadata/log output never contains them.

- [ ] **Step 2: RED retention tests**

Fixtures with dated metadata prove newest 7 daily + 4 weekly are retained and no other generation survives selection.

- [ ] **Step 3: RED isolation/integrity tests**

Require refusal when restore target equals source logical DB, checksum mismatch failure before restore, and row-count/schema comparison failure on corruption.

- [ ] **Step 4: RED projectctl gate test**

`verify-backup-restore` exists but must not perform hidden backup/restore; it validates an explicit proof artifact path/state.

- [ ] **Step 5: Run RED/evidence/checkpoint**

Advance only when failures match missing tooling, not unrelated environment failures.

---

### Task 4: P9-03 Backup / Restore GREEN and isolated proof

**Files:**
- Create: `tools/ops/common.py`
- Create: `tools/ops/backup.py`
- Create: `tools/ops/restore_smoke.py`
- Modify: `infra/backup/README.md`
- Modify: `.env.example`
- Modify: `tools/projectctl.py`
- Test: Task 3 tests

**Interfaces:**
- Produces a custom-format dump + JSON metadata + row-count manifest and isolated restore result.

- [ ] **Step 1: Implement secret-safe common helpers**
- [ ] **Step 2: Implement `pg_dump -Fc --no-owner --no-acl` backup and SHA-256**
- [ ] **Step 3: Capture both-schema non-sensitive table-count manifest**
- [ ] **Step 4: Implement bounded retention selection**
- [ ] **Step 5: Implement disposable restore target and checksum guard**
- [ ] **Step 6: Compare `auth`/`app` schema presence, row counts, app Alembic head**
- [ ] **Step 7: Implement `verify-backup-restore` proof validator**
- [ ] **Step 8: Run a fresh real Local Fast backup/restore smoke into disposable DB**

Before/after active DB state must match. Never use `--clean`, `DROP` active DB, volume deletion, or `alembic downgrade`.

- [ ] **Step 9: Re-run `verify-ingestion`, evidence/checkpoint**

---

### Task 5: P9-04 Observability RED

**Files:**
- Create: `backend/tests/test_observability.py`
- Create: `apps/web/tests/auth/security-events-redaction.test.ts`
- Modify: `tests/test_projectctl.py`

**Interfaces:**
- Produces tests for `redact_sensitive`, structured JSON events, request IDs, worker events, and `verify-observability`.

- [ ] **Step 1: RED recursive redaction tests**

Nested password/token/cookie/API-key/DSN values must become `[REDACTED]`, including URI userinfo.

- [ ] **Step 2: RED FastAPI correlation tests**

Request receives `X-Request-ID`; completion JSON has service/event/status/duration/endpoint but no body/query/secret.

- [ ] **Step 3: RED RQ event tests**

Start/success/failure events contain job_id/retry/error class and no sensitive payload.

- [ ] **Step 4: RED web auth security-event tests**

Nested arbitrary `detail` is recursively redacted before `console` serialization.

- [ ] **Step 5: RED `verify-observability` contract and checkpoint**

---

### Task 6: P9-04 Observability GREEN

**Files:**
- Create: `backend/src/pubg_insight/observability.py`
- Modify: `backend/src/pubg_insight/api/app.py`
- Modify: `backend/src/pubg_insight/jobs/ingestion.py`
- Modify: `backend/src/pubg_insight/services/product.py`
- Modify: `apps/web/src/auth/security-events.ts`
- Modify: `tools/projectctl.py`

- [ ] **Step 1: Implement redaction and JSON event emitter**
- [ ] **Step 2: Add FastAPI request-ID/completion middleware**
- [ ] **Step 3: Emit worker start/success/failure and structured enqueue failure**
- [ ] **Step 4: Harden auth security-event serialization**
- [ ] **Step 5: Add `verify-observability` aggregate gate**
- [ ] **Step 6: Run targeted + auth/backend regressions, evidence/checkpoint**

---

### Task 7: P9-05 Capacity RED and deterministic harness

**Files:**
- Create: `tools/ops/capacity.py`
- Create: `tests/ops/test_capacity.py`
- Create: `backend/tests/test_phase9_worker_capacity.py`
- Modify: `tests/test_projectctl.py`

**Interfaces:**
- Produces typed capacity measurement records and a test-only deterministic worker transport seam.

- [ ] **Step 1: RED p95/budget evaluator tests**

Exact budgets come from P9-01 evidence; evaluator must fail at 100.01ms/5.01ms/768+MiB/256+MiB and must not modify thresholds dynamically.

- [ ] **Step 2: RED running-parity prerequisite test**

Missing parity returns explicit BLOCKED; tool never calls Compose up/build.

- [ ] **Step 3: RED isolated RQ fixture harness**

Single fixture match <=5s, eight-match batch <=30s, zero failed, duplicate occupancy <=1. Must not call live PUBG.

- [ ] **Step 4: RED `verify-capacity` projectctl contract, evidence/checkpoint**

---

### Task 8: P9-05 Capacity GREEN

**Files:**
- Modify/create Task 7 files plus minimal backend fixture injection seam if required under `backend/src/**`.

- [ ] **Step 1: Implement deterministic measurements without hidden setup**
- [ ] **Step 2: Implement isolated worker fixture seam unavailable as production bypass**
- [ ] **Step 3: Run explicit Local Parity measurement and worker batch proof**
- [ ] **Step 4: Apply only measured minimal tuning if a frozen budget fails**
- [ ] **Step 5: Re-run `verify-hardening` to preserve Phase 8 Web Vitals**
- [ ] **Step 6: Evidence/checkpoint**

---

### Task 9: P9-06 Rollback RED / GREEN

**Files:**
- Create: `tools/ops/rollback.py`
- Create: `tests/ops/test_rollback.py`
- Modify: `tools/projectctl.py`
- Modify: `tests/test_projectctl.py`
- Modify: `docs/quality/RELEASE_RUNBOOK.md`

**Interfaces:**
- Produces local-only rollback proof metadata with known-good/candidate digest, schema/data manifests, smoke results, and production-identity-blocked flag.

- [ ] **Step 1: RED identity tests** — synthetic/local tags can never satisfy production Git-SHA identity.
- [ ] **Step 2: RED destructive-action guard tests** — reject downgrade/reset/volume-delete instructions.
- [ ] **Step 3: RED schema/data manifest comparison tests**.
- [ ] **Step 4: Implement local proof recorder/validator**.
- [ ] **Step 5: Explicitly build/tag Phase 9 candidate outside verifier**.
- [ ] **Step 6: Run candidate parity → known-good parity switch with same volumes and no migration downgrade**.
- [ ] **Step 7: Require health/JWKS/product smoke + `verify-parity` both directions and unchanged authoritative manifest**.
- [ ] **Step 8: Implement `verify-rollback`, evidence/checkpoint**.

---

### Task 10: P9-07 Non-stub `release-check`

**Files:**
- Modify: `tools/projectctl.py`
- Modify: `tests/test_projectctl.py`
- Modify: `docs/quality/QUALITY_GATES.md`
- Modify: `docs/quality/SECURITY_QA.md`
- Modify: `docs/quality/RELEASE_RUNBOOK.md`

- [ ] **Step 1: Write RED projectctl tests**

Require real handler, explicit prerequisites, no hidden setup/mutation/network, and aggregation of security-ops, backup-restore, observability, capacity, rollback plus inherited critical gates.

- [ ] **Step 2: Run RED and record evidence**.
- [ ] **Step 3: Implement thin aggregator**.
- [ ] **Step 4: Run gate against already-prepared Phase 9 runtime/proofs**.
- [ ] **Step 5: Run full inherited regressions + Local Parity, evidence/checkpoint**.

---

### Task 11: P9-08 Final acceptance

**Files:**
- Modify: `.agent/workplan.json`
- Modify: `.agent/handoff.md`
- Create: `.agent/evidence/2026-09-15-phase9-final-acceptance.md`

- [ ] **Step 1: Run fresh full matrix**

```text
doctor / preflight / verify
contract / auth-schema / auth / security
security-ops / backup-restore / observability / capacity / rollback / release-check
data / ingestion / UI / visual
vertical-slice / core-features / detailed-statistics / hardening
backend pytest / projectctl pytest / Ruff / mypy
frontend Vitest / typecheck / production build / Storybook
frozen pnpm install / locked uv sync
git diff --check
Local Parity 20/20 or later frozen count
```

- [ ] **Step 2: Final security/operations review**

Confirm no secret in evidence/logs, no live external dependency in deterministic gates, no unauthorized dependency/lock/migration/fixture/golden drift.

- [ ] **Step 3: Explicit restore/rollback acceptance**

Confirm isolated restore proof and local rollback proof. State clearly that real production Git-SHA/Object Storage/TLS/OCI activation remains Phase 10.

- [ ] **Step 4: Terminal ledger/handoff/checkpoint**

Mark every P9 task/step DONE, null pointers, write final evidence/handoff, checkpoint, and require `CHECKPOINT_MATCH`.

## Self-review

- Spec coverage: security scan/severity, abuse/failure matrix, HTTP/container hardening, full PostgreSQL backup/restore, structured observability, capacity budgets, rollback identity, Local Parity, non-stub release gate, inherited acceptance all have explicit tasks.
- Placeholder scan: no TODO/TBD implementation steps; thresholds and outputs are explicit.
- Type/contract consistency: `ApiAdmissionLimiter`, backup/restore tools, observability helper, capacity/rollback proof and projectctl gate names are consistent across tasks.
- Repository exception: no Git commit steps are prescribed because the current baseline is intentionally UNBORN; durable task boundaries use repository-owned checkpoint/`CHECKPOINT_MATCH` instead.
