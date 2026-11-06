# PUBG Insight Quality Gates

**Status:** Executable gate reference reconciled 2026-11-05; phase acceptance requirements retain their historical scope

The canonical command entrypoint is `python tools/projectctl.py <command>`. A gate may report BLOCKED when an external prerequisite is unavailable; it must not silently downgrade a required check.

See [current status](../CURRENT_STATUS.md) for fresh results and remaining verification, and [available history](../CHANGELOG.md) for later changes. Old phase outcomes and test counts do not certify the current product. `python tools/projectctl.py --help` lists the actual command surface: `verify-backend` and `handoff` are registered placeholders that return BLOCKED; `verify-product-completeness` below describes a required equivalent whole-product gate, not an implemented CLI command. Use the explicit handoff procedure in [HANDOFF_PROTOCOL](HANDOFF_PROTOCOL.md).

## Phase 0 gates
### doctor
Must check at least:
- Git repository exists.
- required Phase 0 Source of Truth files exist.
- active `.agent/task.yaml`, `.agent/workplan.json`, `.agent/checkpoint.json`, and `.agent/handoff.md` exist.
- workplan/checkpoint schema and current task/step pointers are internally valid.
- mandatory same-checkout agent continuation bootstrap remains present in both `AGENTS.md` and `README.md`; removal/drift is a failing gate.
- Node/Python/pnpm/uv versions match the frozen local baseline.
- Docker is available for Docker-backed environment gates.
- `pnpm-lock.yaml` exists.
- `backend/uv.lock` exists.

### context
Mandatory first command for implementation workers. It must expose completed/current/upcoming ledger tasks, current subtask progress, the last durable checkpoint, checkpoint-to-source reconciliation, active task contract, current handoff, latest evidence, and actual Git branch/status/log. It must explicitly state that agents with direct access to the same checkout do not require a Git remote for state sharing.

If source content changed after the last checkpoint, `context` must report `UNCHECKPOINTED_CHANGES` with exact added/modified/removed paths and require the incoming worker to inspect them before continuation. Missing/invalid task/workplan/checkpoint/handoff/evidence or unreadable Git/source state must BLOCK rather than silently reconstruct state.

### task-status / checkpoint / verify-state
- `task-status` validates and renders the persistent ordered task/subtask ledger.
- `checkpoint` records the current ledger pointer plus a SHA-256 manifest of Git-visible repository content. It must work on an unborn repository and must not rely on `git diff` alone.
- `verify-state` is the mandatory handoff state gate. It passes only when the workplan/checkpoint are valid and the current repository content matches the durable checkpoint exactly.

### preflight
Must include doctor plus:
- current branch
- current Git status
- recent log when commits exist
- active task contract presence

### verify
Must include doctor/preflight-safe structural validation, Phase 0 local syntax checks, and checkpoint freshness. A source tree with uncheckpointed changes cannot be a handoff-ready GREEN state. Once implementation exists, this command expands by Phase according to the Execution Protocol rather than replacing task-specific gates.

## Protocol gate families
Materialized protocol-owned gate families include:
- `verify-ui`
- `verify-auth-schema`
- `verify-auth`
- `verify-security`
- `verify-contract`
- `verify-data`
- `verify-ingestion`
- `verify-vertical-slice`
- `verify-core-features`
- `verify-detailed-statistics`
- `verify-hardening`
- `verify-security-ops`
- `verify-backup-restore`
- `verify-observability`
- `verify-capacity`
- `verify-rollback`
- `verify-parity`
- `visual`
- `release-check`

The protocol also reserves `handoff`, but its current handler is a BLOCKED placeholder, not a materialized gate.

These names are protocol-owned. Implementations must remain thin command aggregators, not an LLM orchestration platform.

## Phase 9 release gate

### release-check
`python tools/projectctl.py release-check --backup-proof <restore-proof.json> --rollback-proof <rollback-proof.json> --parity-image-tag <local-validation-tag> --env-file .env.example` is the pre-deployment aggregate gate. The explicit Parity tag prevents the aggregate from scanning one artifact identity while capacity/Parity accidentally execute another.

It aggregates the already-materialized contract, auth-schema ownership, security, frozen data-semantics, security-ops, backup/restore proof, observability, capacity, rollback proof, and already-running Local Parity checks. The backup and rollback proofs are explicit required inputs.

The gate owns no setup: it must not build/start/stop Docker, create/drop active databases, run migrations/restores, update snapshots/fixtures, install scanners/dependencies, fetch production credentials, or call live PUBG/public services. Missing Trivy, required built images, proof artifacts, or running Local Parity therefore fails/blocks explicitly rather than being repaired inside the gate.

For production-release acceptance, `PUBG_INSIGHT_IMAGE_TAG` must be set explicitly to the accepted production Git-SHA artifact before `verify-security-ops` or `release-check`. When the production host architecture differs from the Local Parity host architecture, `--parity-image-tag` names a separate native validation pair built from the same Git SHA; this tag is used only for Local Parity/capacity identity. The production artifact remains the security/runtime-scan target. Neither path may weaken the frozen capacity or security policy.

Local Fast-only browser/visual/hardening/ingestion regressions remain separate P9-07/P9-08 full-matrix checks and are not hidden inside the Parity release aggregator.

## Local Parity gate
`python tools/projectctl.py verify-parity --env-file .env.local` verifies the running Phase 0 topology; use `--env-file .env.example` for the local placeholder-credential smoke environment, `--port` when overriding 18080, and `--expected-image-tag <tag>` to bind the running Web/API/Worker containers to an explicit validation artifact tag.

The current gate checks Compose validity, all eight service states (including match/backfill and metered workers), DB/web/API/worker healthchecks, private dependency/application ports, loopback-only Apache binding, project network membership, shared API/both-worker image identity, expected Web/API/Worker image tags, separate JSON queue commands and both Redis registrations, current app migration head, real PostgreSQL/Redis versions, PGDATA, Redis authentication, API readiness/liveness, Mailpit health, Apache syntax, and HTTP routing ownership. It does not start or rebuild services. Phase 0 product/auth paths intentionally return their owning framework's 404; actual auth flows/proxy security and product contracts are verified in their implementation phases.

When switching from the Local Fast loopback overlay back to Local Parity, reapply the Parity topology without `down -v` or volume deletion, verify PostgreSQL/Redis named-volume identity, and re-register/recreate only the worker if Redis recreation invalidated its RQ registration. Final acceptance still requires a fresh 20/20 Parity gate.

## Phase 4 data foundation gates

### verify-data
`python tools/projectctl.py verify-data` is the offline-safe Phase 4 data contract gate. It must aggregate and fail on drift in:
- frozen parser/metric versions (`1.0.0` / `1.0.0`);
- deterministic fixture manifest/replay;
- PUBG client validation/secret/redirect boundary;
- typed rate-limit/error classification;
- player/match ingestion normalizer;
- `app` schema model ownership.

It must not start Docker, reset databases, mutate fixtures, call live PUBG, or require a real PUBG API key.

### verify-ingestion
`python tools/projectctl.py verify-ingestion` is the Local Fast Phase 4 runtime gate. It must aggregate and fail on:
- `app` Alembic migration-head mismatch;
- deterministic fixture-backed PostgreSQL persistence pipeline failure;
- non-idempotent repository replay;
- RQ JSON serializer/job-id/retry/orchestration regression.

It may inspect the already-running Local Fast PostgreSQL/Redis dependencies but must not silently start/rebuild Docker services, reset data, mutate snapshots/fixtures, or call live PUBG.

Phase 4 is not DONE unless both commands are real non-stub handlers and GREEN together with the inherited contract/auth/security/UI/visual/parity gates.

## Phase 7 detailed statistics gate

### verify-detailed-statistics
`python tools/projectctl.py verify-detailed-statistics` is the deterministic Phase 7 aggregate gate. It must fail on any regression in:
- generated FastAPI/OpenAPI/TypeScript contract drift;
- dense-statistics, comparison, state-matrix, and saved-comparison frontend product tests;
- saved-comparison model/migration/repository/route backend tests;
- deterministic Phase 7 browser E2E for public dense/comparison and authenticated save/reload/isolation/cleanup;
- the separate Phase 7 visual suite.

The handler may invoke those executable checks only. It must not start/rebuild Docker, reset or migrate databases, update snapshots, mutate canonical fixtures, or call live PUBG. Local services required by the deterministic E2E must already be running.

## UI acceptance
For UI-affecting work, applicable gates include:
- unit/component
- E2E
- visual
- 390/1024/1440
- dark/light
- responsive
- motion behavior
- reduced motion
- state matrix
- accessibility/axe plus manual critical flow
- copy review
- anti-generic review
- no clipping/overflow
- official asset integrity

## Auth acceptance
For auth-affecting work, applicable gates include:
- signup/verification/signin/invalid signin
- enumeration behavior
- rate limiting/abuse protection
- password reset
- session revoke
- explicit account linking and unlink guard
- TOTP/backup codes
- account deletion
- admin restrictions
- proxy/origin trust
- local Mailpit
- production config validation

## Phase 11 final-acceptance matrix
Phase 11 is an acceptance/release-audit layer over the already accepted Phase 10 production release. It does not create a new deployment implicitly.

Required final-acceptance evidence includes:
- frozen install/build health plus applicable doctor/preflight/verify structural gates;
- all applicable deterministic auth, product/core, detailed-statistics, and hardening browser E2E families;
- the complete canonical visual config with existing goldens unchanged unless separately authorized;
- exact-candidate auth/security/security-ops checks, plus final secret/PII and public TLS/header review;
- inherited local backup/restore proof validation **and** separate review of the real OCI isolated-restore proof;
- production Git-SHA rollback proof validation without repeating the real rollback merely for duplication;
- read-only current production confirmation of exact image identity, PostgreSQL/Redis volume identity, authoritative database manifest/Alembic head, backup-timer status, liveness/readiness/JWKS, and the preserved actual Phase 10 product-smoke target;
- documentation/handoff reconciliation and terminal `CHECKPOINT_MATCH`.

The copied production restore JSON is intentionally not locally self-contained: OCI-server dump/metadata/manifest absolute paths are not copied into repository evidence. Running the Phase 9 local-path validator against it may therefore fail only those locality checks; acceptance must distinguish that from the actual P10 OCI restore proof rather than fabricating local artifacts or copying production data into the repository.

Current Phase 11 source may differ from the accepted Phase 10 production artifact. A source-level acceptance correction is not considered deployed until a separately authorized release creates and validates a new immutable production artifact.

## Phase 12 production-release matrix

Phase 12 keeps two same-source artifact identities explicit:

- ARM64/aarch64 Web/Backend images are the only production security/deployment artifacts;
- native amd64 Web/Backend images are Local Parity/capacity validation artifacts only.

The final aggregate release gate must therefore set the ARM64 production tag through `PUBG_INSIGHT_IMAGE_TAG` while passing the separate same-SHA native validation tag through `--parity-image-tag`. Omitting either identity is a gate invocation error, not a reason to broaden security exceptions or weaken capacity budgets.

For the production Web image, a non-empty `NEXT_PUBLIC_TURNSTILE_SITE_KEY` build argument is also a release prerequisite. Candidate verification must inspect the compiled bundle and fail if the public site key is empty; secret Turnstile material must never be read into evidence.

## Product-completeness recovery gate family

The P22-P31 recovery program adds a new whole-product acceptance layer governed by:

- `docs/PRODUCT_COMPLETENESS_RECOVERY.md`;
- `docs/quality/PRODUCT_COMPLETENESS_MATRIX.md`.

### P22 audit gate

P22 must:

- enumerate every frozen PRODUCT requirement and every current user-facing route/surface;
- distinguish backend/API availability from accepted user-facing reachability;
- classify every matrix row as `UNASSESSED`, `MISSING`, `PARTIAL`, `LEGACY`, or `COMPLETE`;
- finish with **zero UNASSESSED rows**;
- attach current-build evidence and a repair owner to every non-COMPLETE row.

P22 may not call the product complete.

### P29 whole-product gate

Before P30 exists, P29 must materialize and run a whole-product gate equivalent to `verify-product-completeness`.

It must fail unless:

- every row in `PRODUCT_COMPLETENESS_MATRIX.md` is `COMPLETE`;
- all anonymous and authenticated journeys frozen in the recovery roadmap pass;
- every major user-facing route has the required 390/1024/1440 Dark/Light evidence;
- applicable keyboard, 200% zoom, reduced-motion, long-name, sparse/normal/dense, partial/stale/error, and unknown-item states pass;
- no original PRODUCT requirement exists only as backend/API behavior without an accepted user-facing flow;
- exact-candidate Local Parity and inherited contract/security/data/ops gates remain GREEN.

Any MISSING/PARTIAL/LEGACY/UNASSESSED row blocks P30. No waiver by selected screenshot set, selected route smoke, retry inflation, or historical phase evidence is allowed.

### P30 deployment gate

P30 is a production promotion gate only. A successful P30 result may say:

`DEPLOYED — P31 LIVE PRODUCT CERTIFICATION REQUIRED`

It may not mark the product terminal/final.

### P31 live whole-product certification

P31 must consume the **same requirement matrix** accepted by P29 and rerun every production-safe row against the actual production origin.

A reduced production-only checklist is forbidden.

P31 is the only phase authorized to write `FINAL / PRODUCT-COMPLETE / TERMINAL`, and only when every row remains COMPLETE and terminal docs/handoff/checkpoint agree with `CHECKPOINT_MATCH`.

If a production-only defect appears, P31 stays RED until corrective work is completed and the affected whole-product/global-journey matrix is rerun.

## Rule
A missing required gate means PARTIAL. A failing required gate means not DONE. Snapshot update, test skip, retry inflation, assertion weakening, security bypass, dependency drift, subset-only product acceptance, or historical-DONE substitution are not acceptable ways to obtain GREEN.
