# Phase 10 OCI Production Deployment Design

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

**Status:** Frozen implementation design candidate for `P10-oci-production-deployment`  
**Date:** 2026-09-16 KST  
**Inventory evidence:** `.agent/evidence/2026-09-16-phase10-p10-01-02-production-inventory.md`  
**Prior acceptance:** `.agent/evidence/2026-09-16-phase9-final-acceptance.md`

## 1. Goal

Deploy the Phase 9 accepted PUBG Insight application to the approved OCI Compute host with truthful Git-SHA release identity, ARM64 production images, private PostgreSQL/Redis/RQ runtime, Apache-managed public HTTPS, production Google/Discord OAuth, Resend email, risk-triggered Cloudflare Turnstile, and private OCI Object Storage PostgreSQL backups.

Phase 10 is complete only when the exact promoted Git SHA is healthy at `https://pubginsight.com`, production backup/restore is proven non-destructively, a distinct Git-SHA-backed rollback artifact is proven, inherited Local Parity/repository gates remain GREEN, and the durable repository checkpoint is reconciled.

## 2. Non-goals and frozen invariants

Phase 10 does not redesign the product, change metrics, add migrations, change API contracts, change accepted visual/motion language, update canonical PUBG fixtures, or change dependency locks/runtime pins.

The following remain frozen:

- `parser_version=1.0.0`;
- `metric_definition_version=1.0.0`;
- Better Auth owns the `auth` schema and web session/account lifecycle;
- FastAPI/Alembic owns the `app` schema;
- FastAPI authenticates protected product requests only through Better Auth JWT/JWKS;
- production migrations are forward-only through the already-accepted chain;
- no active DB reset/drop/truncate, no `pg_restore --clean`, no Alembic downgrade, no `docker compose down -v`, and no production-volume deletion;
- deterministic repository gates remain independent of live providers;
- no test skip, retry inflation, assertion weakening, scan weakening, or security bypass is authorized;
- production secrets never enter the repository, evidence, handoff prose, screenshots, captured command output, browser artifacts, or logs.

## 3. Frozen production inventory

### 3.1 Compute host

- SSH endpoint: `ubuntu@158.179.173.213`;
- hostname: `mcserver`;
- OCI region: `ap-chuncheon-1`;
- shape: `VM.Standard.A1.Flex`;
- architecture: ARM64 / `aarch64`;
- CPU: 4 Neoverse-N1 vCPU;
- OS: Ubuntu 24.04.4 LTS;
- Docker: 28.1.1 `linux/arm64`;
- Docker Compose: v2.35.1;
- `/opt/pubg-insight`: existing, empty, `root:root` mode 755;
- UFW: active, default-deny incoming;
- external 80/443 reachable; external 5432/6379 not reachable;
- Apache 2.4.52 already owns public 80/443 for other sites;
- Certbot timer is enabled;
- host capacity snapshot: 23 GiB RAM, about 12 GiB available, no swap, about 91 GiB disk free;
- existing services, especially Minecraft and unrelated Docker projects, are not to be stopped/resized merely to obtain GREEN.

### 3.2 Canonical domain

- canonical origin: `https://pubginsight.com`;
- `pubginsight.com` A -> `158.179.173.213`;
- `www.pubginsight.com` CNAME -> `pubginsight.com`;
- registrar/DNS: Spaceship;
- Google Search Console ownership: verified;
- no PUBG Insight Apache vhost or certificate exists yet.

`www.pubginsight.com` is an alias only. Public application identity, Better Auth base URL, trusted origin, JWT issuer, OAuth callback, canonical links, and HSTS policy are rooted at `https://pubginsight.com`.

### 3.3 Production provider readiness

- Google OAuth Web client: ready; callback `https://pubginsight.com/api/auth/callback/google`;
- Discord OAuth application: ready; callback `https://pubginsight.com/api/auth/callback/discord`;
- Resend sending domain `pubginsight.com`: verified;
- Cloudflare Turnstile widget for `pubginsight.com`: ready, Managed mode;
- credentials/keys are retained outside repository/evidence/chat.

### 3.4 OCI Object Storage

- region: `ap-chuncheon-1`;
- namespace: `axcefdeypwzk`;
- private bucket: `pubg-insight-backups`;
- dynamic group: `PUBGInsightProductionBackup`;
- IAM policy: `PUBGInsightBackupPolicy`;
- auth: Instance Principal;
- no user API signing key, auth token, customer secret key, or OCI config private key is required for the production backup path.

Effective Instance Principal access is not assumed from configuration alone; P10-06 must prove it from `mcserver` before backup activation.

## 4. Production topology

The accepted runtime remains:

```text
Internet
  -> Apache2 :80/:443 on mcserver
      -> /api/auth/* -> 127.0.0.1:15000 -> Next.js / Better Auth
      -> /api/v1/*   -> 127.0.0.1:15001 -> FastAPI
      -> /*           -> 127.0.0.1:15000 -> Next.js

Docker network pubg-insight-app
  web      -> postgres + redis
  api      -> postgres + redis + PUBG upstream
  worker   -> postgres + redis + PUBG upstream
  postgres -> named volume pubg-insight-postgres-data
  redis    -> named volume pubg-insight-redis-data
```

Frozen host bindings:

- web: `127.0.0.1:15000:3000`;
- API: `127.0.0.1:15001:8000`;
- PostgreSQL: no host publication;
- Redis: no host publication;
- RQ worker: no host publication;
- Mailpit: disabled in production.

The existing Compose project/network/volume names remain:

- project `pubg-insight`;
- network `pubg-insight-app`;
- PostgreSQL volume `pubg-insight-postgres-data`;
- Redis volume `pubg-insight-redis-data`.

## 5. Release identity and artifact model

### 5.1 First real Git identity

The repository is currently UNBORN. P10-02 creates the first real commit only after fresh inherited gates are GREEN.

The generated root `nul` artifact and `.ai-bridge` coordination output are never staged as product source. The initial commit is created by explicit path staging rather than `git add .`.

The first commit represents the accepted Phase 9 source baseline and becomes the initial Git-SHA-backed known-good source identity.

### 5.2 ARM64 images

Current Phase 9 candidate images are AMD64 and are validation evidence only. Production images are built specifically for `linux/arm64` from an exact checked-out Git SHA.

Both Dockerfiles gain OCI image revision metadata through a build argument/label without changing runtime behavior:

```text
ARG VCS_REF
LABEL org.opencontainers.image.revision=$VCS_REF
```

Images are tagged with the full Git SHA and recorded by immutable image digest. Deployment never uses `latest` or a mutable environment tag as release identity.

### 5.3 Candidate invalidation rule

P10-02 proves the Git-SHA/image-binding mechanism and establishes the rollback artifact. Any source/configuration change after an image was built invalidates that image as the final production candidate.

Therefore Resend/Turnstile/Compose/Apache/backup-adapter source changes performed later in Phase 10 require a new commit SHA and fresh ARM64 web/backend image build plus exact scan/release evidence before P10-07 promotion.

The final deployed candidate is always the last fully verified SHA after all authorized repository changes, never an earlier P10-02 image merely because it once passed.

## 6. Secret delivery boundary

Production secrets live only at:

```text
/etc/pubg-insight/production.env
```

Host ownership/mode:

- directory `/etc/pubg-insight`: `root:root`, mode 700;
- file `/etc/pubg-insight/production.env`: `root:root`, mode 600.

Production Compose is invoked through `sudo` with an explicit env file. No copy of the secret file is stored under `/opt/pubg-insight`, Git, `.agent/evidence`, `.ai-bridge`, screenshots, or captured logs.

The production environment must define at least these names:

```text
APP_ENV=production
PUBG_INSIGHT_IMAGE_TAG is set at deployment time to the exact full promoted Git SHA
WEB_PORT=15000
API_PORT=15001
POSTGRES_DB=pubg_insight
POSTGRES_USER=pubg_insight
POSTGRES_PASSWORD
REDIS_PASSWORD
DATABASE_URL
REDIS_URL
PUBG_API_KEY
PUBG_API_BASE_URL=https://api.pubg.com
PUBG_TELEMETRY_ALLOWED_HOSTS=telemetry-cdn.pubg.com
BETTER_AUTH_URL=https://pubginsight.com
BETTER_AUTH_SECRET
BETTER_AUTH_TRUSTED_ORIGINS=https://pubginsight.com
BETTER_AUTH_JWT_ISSUER=https://pubginsight.com
BETTER_AUTH_JWT_AUDIENCE=pubg-insight-api
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
DISCORD_CLIENT_ID
DISCORD_CLIENT_SECRET
RESEND_API_KEY
RESEND_FROM="PUBG Insight <no-reply@pubginsight.com>"
TURNSTILE_MODE=live
TURNSTILE_SECRET_KEY
OCI_REGION=ap-chuncheon-1
OCI_NAMESPACE=axcefdeypwzk
OCI_BUCKET=pubg-insight-backups
```

`DATABASE_URL` and `REDIS_URL` use Docker service names (`postgres`, `redis`), not `localhost`.

Validation prints only variable names and present/missing state; values are never echoed.

## 7. Production provider adapters

### 7.1 Google and Discord OAuth

The existing Better Auth social-provider boundary remains unchanged. Production Compose adds the four provider environment variables to the web service.

Exact production callbacks:

- Google: `https://pubginsight.com/api/auth/callback/google`;
- Discord: `https://pubginsight.com/api/auth/callback/discord`.

Google scopes remain `openid email profile`. Discord scopes remain `identify email`.

Kakao stays disabled unless its separate Biz App/email-scope prerequisites are proven; Phase 10 does not infer readiness.

### 7.2 Resend

Local Fast/Parity retain Mailpit. Production selects Resend behind the existing `MailMessage` / `MailSendResult` behavior rather than changing Better Auth ownership.

No new npm dependency is added. The production Resend adapter uses server-side `fetch()` to the Resend HTTPS API with:

- Authorization header from `RESEND_API_KEY`;
- From from `RESEND_FROM`;
- recipient/subject/text/html from the existing message contract;
- bounded generic failure result/logging with no response body, API key, recipient PII, or credential leakage.

`apps/web/src/auth/server.ts` requests an environment-aware auth mail provider instead of unconditionally constructing Mailpit.

Production startup/config validation fails closed if the Resend key/from identity is absent.

### 7.3 Turnstile

Turnstile remains risk-triggered, not mandatory for the first normal authentication attempt.

Existing frozen thresholds stay:

- failed attempts 1-3: low risk, no Turnstile;
- 4-5: medium risk, Turnstile required;
- >=6: high risk, bounded progressive backoff plus challenge where applicable.

The server-side `/api/auth/*` request boundary owns enforcement. The browser can never claim a lower risk level.

The protected email actions are:

- `/api/auth/sign-in/email`;
- `/api/auth/sign-up/email`;
- `/api/auth/request-password-reset`.

The client sends a solved token only when challenged through an `X-Turnstile-Token` request header using Better Auth per-request `fetchOptions`. The token is not persisted in localStorage/sessionStorage, not placed in the URL, and not added to the Better Auth JSON body.

The route wrapper resolves the trusted client IP through Apache-overwritten `X-Real-IP`, reads/updates Redis abuse state, decides whether challenge/backoff is required, verifies tokens server-side using the existing `verifyTurnstileToken()`, and only then delegates to Better Auth.

A low-risk request continues directly to Better Auth. A medium-risk request without a valid token returns a stable challenge-required error. High-risk backoff returns a bounded retry response without leaking account-existence information.

The auth pages render a small project-owned Turnstile wrapper under `apps/web/src/app/(auth)/**`; accepted product UI primitives under the frozen `src/ui/**` boundary are not changed merely to insert the provider widget.

The Turnstile site key is public configuration, not a runtime secret. The final web image build receives the operator-approved site key as `NEXT_PUBLIC_TURNSTILE_SITE_KEY` through an explicit Docker build argument; the Dockerfile copies that value only into the Next.js build environment. `TURNSTILE_SECRET_KEY` remains runtime-only in `/etc/pubg-insight/production.env` and is never exposed to browser code.

Cloudflare loads from `https://challenges.cloudflare.com`. The production CSP is expanded only for that origin:

```text
script-src ... https://challenges.cloudflare.com
connect-src ... https://challenges.cloudflare.com
frame-src 'self' https://challenges.cloudflare.com
```

No unrelated third-party origin is added.

## 8. Apache, TLS, and canonical edge

P10-05 first re-verifies DNS immediately before mutation. It then backs up every existing Apache file that will be replaced and creates a dedicated PUBG Insight site; unrelated vhosts are not edited.

Production Apache routing uses the frozen loopback ports 15000/15001 and preserves sanitized `X-Real-IP` behavior.

Certificate scope covers both:

- `pubginsight.com`;
- `www.pubginsight.com`.

Canonical behavior:

- HTTP root and www -> HTTPS;
- HTTPS `www.pubginsight.com` -> `https://pubginsight.com$request_uri`;
- HTTPS `pubginsight.com` serves the application.

TLS chain, hostname, expiry, and Certbot renewal are verified before HSTS.

HSTS, if enabled after fresh TLS acceptance, is intentionally bounded:

```text
Strict-Transport-Security: max-age=15552000
```

No `includeSubDomains` and no `preload` are added in Phase 10.

The inherited security headers remain and the CSP receives only the Turnstile origin delta described above.

## 9. Object Storage backup/restore design

### 9.1 Authority and artifact contract

PostgreSQL remains the sole authoritative backup target. Redis is non-authoritative.

The existing Phase 9 contract is preserved:

- PostgreSQL 18 custom-format `pg_dump`;
- `--no-owner --no-acl`;
- SHA-256 before upload;
- non-sensitive metadata;
- `auth` + `app` schema/table-count manifest;
- app Alembic head;
- retention: newest 7 successful daily + newest 4 successful weekly generations;
- isolated restore only;
- no restore into active production logical database.

### 9.2 OCI destination adapter

`tools/ops/backup.py` gains an `oci` destination while keeping `local` for inherited tests.

No Python OCI SDK dependency is added to repository locks. The OCI adapter calls the OCI CLI as an external operational prerequisite with `--auth instance_principal`, using the frozen region/namespace/bucket.

Before first write, P10-06 proves from `mcserver`:

```text
oci os ns get --auth instance_principal
```

and requires the returned namespace to equal `axcefdeypwzk`.

The adapter uploads exactly three generation artifacts under a deterministic prefix:

```text
postgres/<retention-class>/<generation-id>/<dump-file>
postgres/<retention-class>/<generation-id>/<dump-file>.metadata.json
postgres/<retention-class>/<generation-id>/<dump-file>.manifest.json
```

It verifies object presence/size after upload and downloads the dump/metadata/manifest for restore smoke into a disposable host directory.

Retention deletion is calculated from metadata using the existing generation-count selector. It deletes only object keys belonging to expired successful PUBG Insight generations under `postgres/`; it never performs bucket-wide delete operations.

### 9.3 Scheduling

After one manual production backup/restore proof is GREEN, automation is enabled through root-owned systemd service/timer units stored from repository templates under `infra/systemd/`.

Schedules are explicit Asia/Seoul wall-clock times:

- daily: 03:15 KST;
- weekly: Sunday 04:15 KST.

Weekly and daily are separate successful generations. Timers use persistent catch-up semantics so a missed scheduled run after reboot is executed later rather than silently lost.

The service consumes `/etc/pubg-insight/production.env`, writes temporary artifacts under a root-owned `/var/lib/pubg-insight/backups` working directory, uploads/verifies them, applies generation retention, and removes only successfully uploaded local temporary files.

## 10. Migration and deployment ordering

The normal release order remains:

1. frozen dependency/lock checks;
2. applicable full tests;
3. security scans;
4. exact SHA ARM64 build and image-label/digest validation;
5. backup decision/proof;
6. migration compatibility check;
7. deploy exact images;
8. forward-only accepted migrations;
9. health/readiness;
10. public smoke;
11. auth/provider smoke;
12. main product smoke.

No migration runs until a verified backup exists **when authoritative production data state already exists**. Better Auth migration ownership and FastAPI/Alembic ownership remain separate.

### 10.1 Approved first-production bootstrap exception (Protocol v1.1)

When fresh evidence proves that the PUBG Insight production PostgreSQL container/volume do not yet exist, there is no authoritative production state to back up. In that one-time case:

1. record the pre-bootstrap production DB state as `ABSENT`;
2. freeze/build/scan/transfer the exact final SHA and render production Compose;
3. start only private PostgreSQL and Redis;
4. apply accepted Better Auth + app forward migrations while web/API/worker remain stopped;
5. immediately execute the complete P10-06 real backup/upload/isolated-restore/preservation proof against that newly created authoritative database;
6. require P10-06 GREEN before starting web/API/worker or continuing public/provider/product smoke;
7. after first bootstrap, revert permanently to the normal backup-before-migration rule for all later state-changing releases.

This exception may not use an unrelated database, fabricated schema, destructive reset, or migration downgrade.

## 11. Production smoke

Fresh production acceptance covers at least:

- `https://pubginsight.com` TLS/canonical redirect;
- web health;
- FastAPI liveness/readiness through Apache routing;
- JWKS and service-JWT boundary;
- Google OAuth start/callback boundary without credential disclosure;
- Discord OAuth start/callback boundary without credential disclosure;
- one bounded email verification/reset delivery through Resend using a dedicated operator-controlled smoke address, with the address omitted from evidence;
- risk-triggered Turnstile challenge and successful server-side Siteverify path;
- player search -> match -> weapon/attachment main product path using approved real production upstream configuration;
- RQ worker registered/healthy;
- PostgreSQL and Redis private connectivity;
- public probes confirm 15000/15001/5432/6379 are not Internet-exposed;
- post-deploy host memory/load/disk observation without stopping unrelated services.

Live-provider smoke is production-only evidence and never substitutes for deterministic unit/E2E/security gates.

## 12. Rollback design

Rollback is an application-artifact switch, not a database downgrade.

Before candidate activation record:

- candidate Git SHA and image digests;
- distinct prior known-good Git SHA and image digests;
- current app Alembic head;
- non-sensitive `auth`/`app` schema/table row-count manifest;
- current health state.

Rollback switches web/api/worker image identities while retaining the same PostgreSQL/Redis volumes and current forward-compatible schema.

Rollback is prohibited if the prior application artifact cannot operate against the current schema. In that case the candidate remains stopped from further promotion and recovery follows forward-fix/restore runbook decisions without destructive schema downgrade.

A successful rollback proof requires:

- known-good web/API health;
- JWKS/auth boundary;
- main product smoke;
- worker registration;
- PostgreSQL/Redis health;
- unchanged authoritative manifest where no intentional production write occurred;
- no downgrade/reset/restore/volume deletion.

If the drill is intentionally reversible, restore the accepted candidate afterward and rerun the same smoke.

## 13. Host coexistence and resource boundary

PUBG Insight must remain a bounded guest on the shared OCI host.

Initial Compose memory limits are frozen conservatively from the Phase 9 measured footprint and host headroom:

- web: 384 MiB;
- API: 384 MiB;
- worker: 512 MiB;
- PostgreSQL: 1024 MiB;
- Redis: 256 MiB.

These are safety ceilings, not performance targets. CPU is not hard-capped initially because the host already has multiple latency-sensitive workloads; instead production capacity evidence records sustained CPU/load during bounded smoke and adjusts only through a new evidenced task if required.

A memory-limit failure is not solved by stopping Minecraft or unrelated applications. It is investigated against the frozen app budgets and configuration first.

## 14. Verification/checkpoint discipline

Every durable P10 subtask requires:

1. targeted RED -> GREEN when source behavior is changed;
2. relevant inherited regression;
3. secret-safe evidence;
4. ledger advancement;
5. `python tools/projectctl.py checkpoint ...`;
6. `python tools/projectctl.py verify-state` -> `CHECKPOINT_MATCH`.

The final promoted SHA is rebuilt/scanned after the last source/config edit. Earlier image evidence cannot be reused if source identity changed.

## 15. Current fresh baseline note

At P10-01-03 entry, `projectctl verify` initially reported only Docker daemon unavailable. Docker Desktop was restarted through its own CLI; the repeated fresh result is **20 passed, 0 failed**. No production host/runtime mutation was performed to obtain this local baseline.

## 16. Phase boundary

This design authorizes only the Phase 10 paths already present in `.agent/task.yaml`. Any need to change dependency locks, migrations, public contracts, accepted analytics/UI/motion, canonical fixtures, or the frozen protocol is an exception/BLOCKED condition rather than an implicit extension of this design.
