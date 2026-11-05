# Phase 10 OCI Production Deployment Implementation Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deploy the Phase 9 accepted PUBG Insight source to the approved ARM64 OCI host at `https://pubginsight.com` with exact Git-SHA artifacts, production providers, private Object Storage backup/restore, and non-destructive production rollback proof.

**Architecture:** Preserve the accepted Apache -> Next/FastAPI -> PostgreSQL/Redis/RQ topology. Establish real Git identity first, keep all production secrets in `/etc/pubg-insight/production.env`, implement only the missing production adapters/configuration, and promote only a final ARM64 image set rebuilt after the last source change. Production verification is additive to deterministic Local Parity/repository gates and never replaces them.

**Tech Stack:** Git, Docker Buildx/Compose, ARM64 OCI `VM.Standard.A1.Flex`, Ubuntu 24.04, Apache 2.4, Certbot, Next.js 16.3.4, Better Auth 1.7.3, FastAPI 0.141.1, PostgreSQL 18.6, Redis 8.10.1, RQ 2.12.0, Resend HTTPS API, Cloudflare Turnstile, OCI CLI Instance Principal, pytest/Vitest/Playwright/Trivy.

**Spec:** `docs/superpowers/specs/2026-09-16-phase10-oci-production-deployment-design.md`

## Global Constraints

- No dependency or lockfile changes.
- No architecture, migration, parser, metric, public API, canonical fixture, accepted UI/motion, or visual-golden changes.
- `parser_version=1.0.0` and `metric_definition_version=1.0.0` remain unchanged.
- Better Auth remains sole `auth` owner; FastAPI/Alembic remains sole `app` owner.
- Production secrets never enter repository/evidence/log/browser artifacts or command output.
- Public ingress is Apache 80/443 only; web/API are loopback `15000`/`15001`; PostgreSQL/Redis/RQ remain private.
- Production DB rollback never uses downgrade/reset/drop/truncate/active restore/`pg_restore --clean`/volume deletion.
- Exact production provider identities are `pubginsight.com`, Google/Discord callbacks under `/api/auth/callback/*`, Resend `pubginsight.com`, Turnstile `pubginsight.com`, OCI `ap-chuncheon-1` / namespace `axcefdeypwzk` / bucket `pubg-insight-backups` via Instance Principal.
- Any source/config edit after an ARM64 image build invalidates that image as the final candidate and requires a new SHA-bound build/scan before promotion.
- Every durable boundary updates `.agent/workplan.json`, writes secret-safe evidence, checkpoints, and requires `CHECKPOINT_MATCH`.

---

### Task 1: P10-02-01 Establish the first real Git-SHA baseline

**Files:**
- No product source edits required.
- Inspect: root Git-visible source tree.
- Evidence: `.agent/evidence/2026-09-17-phase10-p10-02-01-git-sha-identity.md`

**Interfaces:**
- Consumes: P10-01 frozen design/inventory and fresh Phase 9/P10 repository gates.
- Produces: `BASELINE_SHA`, the first non-synthetic Git commit representing the accepted application source plus frozen Phase 10 planning docs.

- [ ] **Step 1: Require a fresh repository baseline before creating history**

Run:

```text
python tools/projectctl.py context
python tools/projectctl.py verify-state
python tools/projectctl.py preflight
python tools/projectctl.py verify
```

Expected: checkpoint match and all required local structural checks GREEN. If Docker daemon alone is unavailable, restore Docker Desktop and rerun; do not weaken `doctor`/`verify`.

- [ ] **Step 2: Inspect the generated root `nul` artifact and prove it is not source**

Confirm it contains only generated command output/public known-host material already recorded by P10-01. Do not stage it and do not infer that it belongs in source history.

- [ ] **Step 3: Stage only explicit repository source paths**

Use explicit staging, not `git add .`:

```text
git add .dockerignore .editorconfig .env.example .gitignore .node-version .python-version AGENTS.md PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md README.md apps backend contracts docs infra package.json pnpm-lock.yaml pnpm-workspace.yaml tests tools
```

Inspect staged names and require that `.agent/`, `.ai-bridge/`, `nul`, runtime secrets, build outputs, browser results, and backup artifacts are absent.

- [ ] **Step 4: Create the baseline commit**

```text
git commit -m "chore: establish accepted production baseline"
```

Then capture:

```text
git rev-parse HEAD
```

Record only the commit SHA and clean/non-sensitive staging facts in evidence.

- [ ] **Step 5: Re-run repository gates against committed state**

Run `projectctl verify` and relevant frozen tests. A post-commit regression invalidates the baseline identity.

- [ ] **Step 6: Advance/checkpoint**

Mark `P10-02-01-git-sha-identity` DONE, checkpoint with evidence, require `CHECKPOINT_MATCH`.

---

### Task 2: P10-02-02/03 Bind ARM64 images to Git SHA and establish the rollback artifact

**Files:**
- Modify: `apps/web/Dockerfile`
- Modify: `backend/Dockerfile`
- Modify if required by scan identity: `tools/ops/trivy_runtime_exceptions.json`
- Test: `tests/ops/test_security_scan.py`
- Test: `tests/ops/test_security_contract.py`
- Evidence: `.agent/evidence/2026-09-17-phase10-p10-02-arm64-artifacts.md`

**Interfaces:**
- Consumes: exact baseline Git SHA.
- Produces: SHA-labeled web/backend ARM64 image digests and a distinct prior known-good rollback image identity.

- [ ] **Step 1: Write RED artifact-identity tests**

Add assertions that both Dockerfiles require `VCS_REF` and expose:

```text
org.opencontainers.image.revision
```

and that an empty revision cannot satisfy the Phase 10 production artifact verifier.

- [ ] **Step 2: Run RED**

Run focused ops/projectctl tests. Expected failure: image revision label contract absent.

- [ ] **Step 3: Add behavior-neutral OCI revision labels**

In each Dockerfile runtime stage add the equivalent of:

```dockerfile
ARG VCS_REF
LABEL org.opencontainers.image.revision=$VCS_REF
```

Do not change runtime version pins or dependencies.

- [ ] **Step 4: Run targeted GREEN and inherited Docker/security tests**

Require security-contract, projectctl, web/backend build-contract tests GREEN.

- [ ] **Step 5: Commit the artifact-binding change**

Create a real commit and capture `IDENTITY_SHA=$(git rev-parse HEAD)`.

- [ ] **Step 6: Build exact ARM64 images from that SHA**

Use Buildx with explicit platform and full SHA tag:

```text
docker buildx build --platform linux/arm64 --load --build-arg VCS_REF=$IDENTITY_SHA -f apps/web/Dockerfile -t pubg-insight-web:$IDENTITY_SHA .
docker buildx build --platform linux/arm64 --load --build-arg VCS_REF=$IDENTITY_SHA -f backend/Dockerfile -t pubg-insight-backend:$IDENTITY_SHA .
```

Inspect each image and require:

- OS/arch = `linux/arm64`;
- revision label exactly `IDENTITY_SHA`;
- immutable image ID/digest captured.

- [ ] **Step 7: Run fresh image security review**

Run Trivy using the frozen HIGH/CRITICAL fail-closed policy. P9 exception records are artifact-bound and may not be copied blindly to new ARM64 artifact IDs. Any new/changed finding is unreviewed until explicitly reconciled against actual package/fix availability and documented evidence.

- [ ] **Step 8: Freeze known-good rollback identities**

Build/tag the baseline commit as the distinct prior known-good application artifact if it remains compatible with the current schema/runtime. Record baseline SHA + immutable ARM64 image digests separately from the identity/candidate SHA.

- [ ] **Step 9: State the invalidation rule in evidence**

Evidence must say that these images are not automatically the final promoted candidate: any later P10 source change requires a final rebuild from the new HEAD.

- [ ] **Step 10: Checkpoint P10-02**

Run `verify-state` and relevant release/security gates; then close P10-02 only with real SHA/digest evidence.

---

### Task 3: P10-03 Production Compose and shared-host runtime boundary

**Files:**
- Modify: `infra/compose.production.yaml`
- Modify: `tests/ops/test_security_contract.py`
- Modify: `tests/test_projectctl.py` only if a deterministic production-config validation command is required.
- Modify: `docs/ENVIRONMENT.md`
- Evidence: `.agent/evidence/2026-09-17-phase10-p10-03-host-runtime.md`

**Interfaces:**
- Consumes: frozen host ports/resource budgets and image-tag contract.
- Produces: renderable production topology with private dependency services and bounded memory.

- [ ] **Step 1: Write RED production-topology tests**

Require production Compose to render:

```text
web -> 127.0.0.1:15000:3000
api -> 127.0.0.1:15001:8000
postgres -> no host port
redis -> no host port
worker -> no host port
```

Require memory limits:

```text
web 384m
api 384m
worker 512m
postgres 1024m
redis 256m
```

Require `no-new-privileges`, capability drop, non-root images, and Mailpit disabled.

- [ ] **Step 2: Run RED and prove only missing production config fails**

- [ ] **Step 3: Implement minimal Compose production changes**

Keep ports environment-driven but freeze production env values to 15000/15001. Add memory limits without public DB/cache mappings. Do not add CPU caps.

- [ ] **Step 4: Render production Compose with a secret-safe synthetic env**

Use non-secret test values only. Validate YAML/config; do not start production containers locally as a substitute for Local Parity.

- [ ] **Step 5: Re-run security config and Local Parity regressions**

Production configuration changes must not alter Local Fast/Parity ownership or versions.

- [ ] **Step 6: Read-only re-inventory `mcserver` immediately before host mutation**

Capture existing Apache site list, listeners, Docker networks/volumes/containers, free disk/RAM, and verify 15000/15001 remain unused.

- [ ] **Step 7: Back up every host file that will later be replaced**

Do not overwrite Apache/systemd/production env files without a timestamped root-owned copy when a prior file exists.

- [ ] **Step 8: Materialize `/opt/pubg-insight` runtime source/config boundary**

Transfer only the exact committed source/config needed for Compose/ops; do not transfer `.git` secrets, `.agent/evidence`, `.ai-bridge`, `nul`, local `.env*`, browser output, or backups.

- [ ] **Step 9: Checkpoint host/runtime readiness**

No public traffic activation yet. Record only non-sensitive host state.

---

### Task 4: P10-04-01/02/03 Production secret boundary, OAuth, and Resend

**Files:**
- Create: `apps/web/src/auth/resend.ts`
- Create: `apps/web/src/auth/mail.ts`
- Modify: `apps/web/src/auth/server.ts`
- Modify: `apps/web/src/auth/config.ts`
- Modify: `infra/compose.production.yaml`
- Create/Modify tests under: `apps/web/tests/auth/**`
- Modify: `tests/ops/test_security_contract.py`
- Evidence: `.agent/evidence/2026-09-17-phase10-p10-04-mail-oauth.md`

**Interfaces:**
- Consumes: existing `MailMessage`, `MailSendResult`, Better Auth provider config, root-owned env-file boundary.
- Produces: `createAuthMailProvider()` with Mailpit for local/parity and native-fetch Resend for production; production Google/Discord env propagation.

- [ ] **Step 1: Write RED production mail selection tests**

Tests must prove:

```text
APP_ENV=local/parity -> Mailpit path
APP_ENV=production -> Resend path
production missing RESEND_API_KEY -> fail closed
production missing RESEND_FROM -> fail closed
failure output/log -> no API key, recipient address, authorization header, provider response body
```

- [ ] **Step 2: Write RED OAuth Compose/config tests**

Require production web service to receive:

```text
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
DISCORD_CLIENT_ID
DISCORD_CLIENT_SECRET
```

and retain exact scopes/trusted providers already frozen in `config.ts`.

- [ ] **Step 3: Run RED**

Expected failure: production mail adapter/selection and Compose provider propagation absent.

- [ ] **Step 4: Implement `createResendProvider` with native `fetch`**

Use server-side request to Resend `/emails`; send `from`, `to`, `subject`, `text`, optional `html`. Return the existing generic success/failure shape. Do not serialize response bodies on error.

- [ ] **Step 5: Implement `createAuthMailProvider`**

Environment switch only:

```text
production -> Resend
local/parity -> existing Mailpit
```

No automatic fallback from failed Resend to Mailpit in production.

- [ ] **Step 6: Replace unconditional Mailpit creation in `server.ts`**

Both reset and verification flows use the selected provider without changing message semantics or Better Auth ownership.

- [ ] **Step 7: Propagate production OAuth/Resend env names through Compose**

Only variable references enter Git; never values.

- [ ] **Step 8: Run focused GREEN**

Run auth unit tests, auth security tests, TypeScript typecheck, and production build.

- [ ] **Step 9: Create root-owned secret boundary on `mcserver`**

Create `/etc/pubg-insight` mode 700 and `/etc/pubg-insight/production.env` mode 600, owned root:root. Actual values are entered by the operator through a non-echoing secure method; evidence records names/presence only.

- [ ] **Step 10: Validate presence without printing values**

Require all frozen names and reject Turnstile test mode/Kakao enablement. Never `cat` the env file into evidence.

- [ ] **Step 11: Checkpoint**

---

### Task 5: P10-04-04 Turnstile risk-triggered production wiring

**Files:**
- Modify: `apps/web/src/auth/abuse.ts`
- Modify: `apps/web/src/auth/turnstile.ts`
- Create: `apps/web/src/auth/turnstile-policy.ts`
- Modify: `apps/web/src/app/api/auth/[...all]/route.ts`
- Create: `apps/web/src/app/(auth)/turnstile-widget.tsx`
- Modify: `apps/web/src/app/(auth)/login/page.tsx`
- Modify: `apps/web/src/app/(auth)/signup/page.tsx`
- Modify: `apps/web/src/app/(auth)/reset-password/page.tsx`
- Modify: `apps/web/Dockerfile`
- Modify/Create: `apps/web/tests/auth/turnstile.test.ts`
- Modify/Create: `apps/web/tests/auth/abuse.test.ts`
- Modify: `apps/web/tests/auth-e2e/security-account.spec.ts`
- Modify: `infra/apache/pubg-insight.conf`
- Evidence: `.agent/evidence/2026-09-17-phase10-p10-04-turnstile.md`

**Interfaces:**
- Consumes: `calculateProgressiveBackoff`, Redis auth client, `resolveClientIp`, `verifyTurnstileToken`.
- Produces: server-owned `evaluateAuthChallenge(...)` and stable `TURNSTILE_REQUIRED`/backoff behavior; client-only ephemeral token header.

- [ ] **Step 1: Write RED policy tests**

Require:

```text
attempts <=3 -> no challenge
attempts 4..5 -> challenge required
attempts >=6 -> blocked with frozen progressive retry
production missing X-Real-IP -> fail closed
medium risk missing/invalid token -> TURNSTILE_REQUIRED or invalid challenge response
valid token -> request delegated
successful sign-in -> relevant failed-attempt buckets cleared
raw email -> never present in Redis account key
```

- [ ] **Step 2: Write RED browser behavior tests**

First normal login/signup/reset must not display or require Turnstile. A deterministic elevated-risk fixture/test boundary must display the widget and submit only after a valid test token in Local/Parity.

- [ ] **Step 3: Run RED**

Expected failure: current helper functions have no production route/UI call site.

- [ ] **Step 4: Implement server challenge decision**

Add a focused policy module that reads current Redis risk, combines account/IP risk conservatively, applies high-risk backoff, and calls `verifyTurnstileToken` only when risk requires it.

- [ ] **Step 5: Wrap protected Better Auth POST routes**

Protect only email sign-in/sign-up/password-reset request actions. Read `X-Turnstile-Token`; never trust a client-provided risk level. Delegate unchanged requests to Better Auth after policy passes.

- [ ] **Step 6: Record attempts without account enumeration leakage**

Sign-in failure updates pseudonymous account/IP buckets; success clears them. Signup/reset request policy preserves generic public responses and may use IP risk where account existence must not affect observable behavior.

- [ ] **Step 7: Implement client widget wrapper and public site-key build boundary**

Load the exact Cloudflare script from `https://challenges.cloudflare.com/turnstile/v0/api.js`; read only `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in browser code; hold the solved token only in React memory; reset it after submission/failure. Add a web-Dockerfile build argument/environment bridge for `NEXT_PUBLIC_TURNSTILE_SITE_KEY`. The value is the operator-approved public site key supplied to the final Buildx command, while `TURNSTILE_SECRET_KEY` remains runtime-only and never enters the client bundle.

- [ ] **Step 8: Send token through Better Auth `fetchOptions.headers`**

Use header:

```text
X-Turnstile-Token
```

Do not alter Better Auth request-body schemas.

- [ ] **Step 9: Expand CSP minimally**

Add only `https://challenges.cloudflare.com` to `script-src`, `connect-src`, and `frame-src`; preserve the inherited security header set.

- [ ] **Step 10: Run GREEN matrix**

Run auth unit/security tests, auth Playwright, typecheck/build, security-ops config tests, and deterministic local/parity Turnstile tests. Live Cloudflare is not part of deterministic GREEN.

- [ ] **Step 11: Checkpoint**

---

### Task 6: P10-05 DNS, Apache, TLS, canonical redirects, HSTS

**Files:**
- Modify: `infra/apache/pubg-insight.conf`
- Modify/Create tests: `tests/ops/test_security_contract.py`
- Modify: `docs/ENVIRONMENT.md`
- Modify: `docs/quality/RELEASE_RUNBOOK.md`
- Evidence: `.agent/evidence/2026-09-17-phase10-p10-05-edge-tls.md`

**Interfaces:**
- Consumes: healthy loopback web/API services and live DNS.
- Produces: dedicated Apache site for root/www, valid certificate, canonical HTTPS route, bounded HSTS.

- [ ] **Step 1: Write RED static Apache tests**

Require ServerName `pubginsight.com`, ServerAlias `www.pubginsight.com`, proxy destinations 15000/15001, X-Real-IP overwrite, frozen headers, Turnstile CSP origin, and no public backend/dependency proxy.

- [ ] **Step 2: Implement repository Apache template**

Separate HTTP redirect and HTTPS application behavior. Canonical root is `pubginsight.com`; www redirects to root.

- [ ] **Step 3: Re-verify public DNS from at least local client and OCI host**

Both root and www must resolve to the approved endpoint/alias before certificate work.

- [ ] **Step 4: Back up Apache state and install only the dedicated site**

Copy any pre-existing target filename before replacement. Run `apache2ctl configtest` before every reload. Do not edit unrelated vhosts.

- [ ] **Step 5: Verify HTTP routing with Host header before TLS**

Require the new site to stop falling through to another domain while not yet claiming TLS success.

- [ ] **Step 6: Issue certificate for both root and www using the existing Certbot installation/account**

Use non-interactive cert issuance only after Apache HTTP validation path is correct. Do not fabricate certificate success from files alone.

- [ ] **Step 7: Activate HTTPS and canonical redirects**

Verify chain, SANs/hostnames, expiry, HTTP->HTTPS, www->root, `/api/auth/*`, `/api/v1/*`, and `/*` routing.

- [ ] **Step 8: Verify renewal path**

Use Certbot dry-run/renewal check compatible with existing host certificates; do not disrupt unrelated certificate lineages.

- [ ] **Step 9: Add bounded HSTS only after TLS is GREEN**

Exact policy:

```text
Strict-Transport-Security: max-age=15552000
```

No includeSubDomains/preload.

- [ ] **Step 10: External port/security probe and checkpoint**

Confirm 80/443 only for public app edge and that 15000/15001/5432/6379 are not externally reachable.

---

### Task 7: P10-06 OCI Object Storage adapter, real backup, isolated restore, schedule

**Files:**
- Modify: `tools/ops/backup.py`
- Modify: `tools/ops/restore_smoke.py` only if OCI download input boundary requires it.
- Modify/Create: `tests/ops/test_backup_cli.py`
- Modify/Create: `tests/ops/test_backup_restore.py`
- Modify: `infra/backup/README.md`
- Create: `infra/systemd/pubg-insight-backup-daily.service`
- Create: `infra/systemd/pubg-insight-backup-daily.timer`
- Create: `infra/systemd/pubg-insight-backup-weekly.service`
- Create: `infra/systemd/pubg-insight-backup-weekly.timer`
- Modify: `docs/quality/RELEASE_RUNBOOK.md`
- Evidence: `.agent/evidence/2026-09-17-phase10-p10-06-object-storage-restore.md`

**Interfaces:**
- Consumes: existing Phase 9 `BackupMetadata`, retention selector, checksum/manifest contract, external `oci` executable with Instance Principal.
- Produces: `destination_kind="oci"` upload/list/download/delete behavior restricted to namespace `axcefdeypwzk`, bucket `pubg-insight-backups`, prefix `postgres/`.

- [ ] **Step 1: Write RED destination-adapter tests**

Mock subprocess execution and require exact CLI command structure includes:

```text
--auth instance_principal
--region ap-chuncheon-1
--namespace-name axcefdeypwzk
--bucket-name pubg-insight-backups
```

Require object names remain under `postgres/`, and forbid bucket-wide delete.

- [ ] **Step 2: Write RED retention/upload-integrity tests**

Require dump + metadata + manifest upload, object presence/size verification, newest 7 daily + 4 weekly retention, and delete only expired successful generation keys.

- [ ] **Step 3: Run RED**

Expected failure: current parser allows only `local` and `run_backup` rejects OCI.

- [ ] **Step 4: Implement OCI CLI adapter without adding Python dependency**

Keep local adapter behavior unchanged. Build subprocess arguments as lists, never shell interpolation. Do not include credentials because Instance Principal is the auth mechanism.

- [ ] **Step 5: Run focused GREEN + inherited backup tests**

All Phase 9 local backup/restore tests must still pass.

- [ ] **Step 6: Provision OCI CLI operational prerequisite on `mcserver`**

Use an Oracle-supported installation/container mechanism, record the actual version/digest, and do not add it to application dependency locks.

- [ ] **Step 7: Prove Instance Principal read access before writing**

Run namespace lookup with `--auth instance_principal`; require exact returned namespace `axcefdeypwzk`. Then list bucket/prefix. A 401/403 is BLOCKED; do not substitute static user keys.

- [ ] **Step 8: Run one real production daily backup**

Produce PostgreSQL custom dump + checksum + metadata + manifest, upload all three, verify remote presence/size, and record only non-sensitive identifiers/checksums.

For the approved Protocol v1.1 first-production exception, if fresh evidence proves the PUBG Insight production PostgreSQL state is still absent at this point, Steps 8-12 pause without fabricating state. Execute P10-07 Steps 1-7 and the private-only portion of Step 8 (PostgreSQL/Redis start + accepted auth/app migrations with web/API/worker still stopped), then immediately resume here and complete Steps 8-12 before P10-07 application startup or public smoke.

- [ ] **Step 9: Download and run isolated restore proof**

Download the exact verified generation to a disposable root-owned working directory. Restore only to a uniquely named disposable database, compare `auth`/`app` schemas, row-count manifest, and app Alembic head, then drop only that disposable DB.

- [ ] **Step 10: Prove active production DB preservation**

Before/after authoritative manifest must match except for explicitly documented legitimate production writes that occurred during the bounded interval; no restore touches active DB.

- [ ] **Step 11: Install systemd timer units only after manual proof is GREEN**

Daily 03:15 KST and Sunday weekly 04:15 KST, `Persistent=true`, root-owned environment/working directory. Run `systemd-analyze verify` before enablement.

- [ ] **Step 12: Checkpoint backup/restore acceptance**

---

### Task 8: P10-07 Final SHA rebuild, production deploy, migrations, and smoke

**Files:**
- Modify only if a verified defect is discovered within Phase 10 allowlist.
- Evidence: `.agent/evidence/2026-09-17-phase10-p10-07-production-deploy.md`

**Interfaces:**
- Consumes: all finalized source/config, provider secret presence, TLS edge, OCI backup destination proof, known-good rollback artifact. For an existing production database, a current real backup proof remains mandatory before state change. For the approved v1.1 first-production bootstrap exception, the real backup proof is created immediately after private DB bootstrap+migrations and before web/API/worker startup or public traffic expansion.
- Produces: exact final production SHA + ARM64 digests running publicly.

- [ ] **Step 1: Freeze final source identity after all repository edits**

Run full relevant tests, then commit authorized P10 changes. Capture `FINAL_SHA=$(git rev-parse HEAD)`.

- [ ] **Step 2: Rebuild both images from FINAL_SHA**

Use ARM64 Buildx, `VCS_REF=$FINAL_SHA`, full-SHA tags. The web build additionally receives the operator-approved public Turnstile site key as `NEXT_PUBLIC_TURNSTILE_SITE_KEY`; the secret key is not a build argument. Any older P10-02 candidate image is non-promotable after source drift.

- [ ] **Step 3: Fresh Trivy/security review for final digests**

No P9/P10-02 artifact-bound exception may be reused without exact final artifact/fingerprint reconciliation.

- [ ] **Step 4: Run predeploy release matrix**

At minimum: locked installs, applicable full tests, security/security-ops, backup proof validation, observability/capacity/rollback prerequisites, Local Parity, production build/image identity.

- [ ] **Step 5: Reconfirm production backup requirement immediately before state-changing deployment**

If authoritative production PostgreSQL state already exists, require a sufficiently current successful verified production backup before any state-changing deployment. Under the approved v1.1 first-production exception, prove that the PUBG Insight production PostgreSQL container/volume are absent and record the pre-bootstrap authoritative state as `ABSENT`; do not fabricate a backup for nonexistent state.

- [ ] **Step 6: Transfer/load exact FINAL_SHA ARM64 images and committed deployment config**

Do not rebuild different source on the server. Inspect image revision label/digest after transfer/load.

- [ ] **Step 7: Render production Compose using `/etc/pubg-insight/production.env` without printing it**

Require image tag = FINAL_SHA, ports = 15000/15001, private DB/cache, required providers present.

- [ ] **Step 8: Start dependencies and apply accepted forward migrations under the correct backup boundary**

For normal deployments with existing production state, preserve the ordinary backup-before-migration sequence and start dependencies/app as previously specified.

For the approved v1.1 first-production bootstrap exception only:

1. start only private PostgreSQL and Redis dependencies;
2. keep web/API/worker stopped and do not expand public traffic;
3. apply accepted Better Auth and app forward migrations with their existing separate ownership;
4. immediately return to P10-06 Steps 8-12 and complete the first real production backup, OCI verification, isolated restore, active-state preservation proof, and backup scheduling acceptance;
5. only after P10-06 is GREEN start web/API/worker and continue this task.

No downgrade/reset shortcut. No unrelated database may be used as backup source.

- [ ] **Step 9: Run internal health before relying on public edge**

Check container health, web 15000 loopback, API 15001 readiness, PostgreSQL, Redis, RQ worker.

- [ ] **Step 10: Run public edge/product smoke**

Verify TLS/canonical routing, web/API, player -> match -> weapon/attachment primary flow.

- [ ] **Step 11: Run bounded production provider smoke**

Google/Discord auth start/callback, Resend delivery to an operator-controlled smoke address, Turnstile elevated-risk challenge/siteverify, and PUBG upstream operation. Evidence omits tokens, addresses, provider response bodies, and PII.

- [ ] **Step 12: Measure coexistence after deploy**

Record host load, memory, disk and container RSS. Do not stop unrelated services to meet budgets.

- [ ] **Step 13: Checkpoint exact production identity**

Record FINAL_SHA and immutable digests plus non-sensitive health/provider status.

---

### Task 9: P10-08 Real production rollback proof

**Files:**
- Modify: `tools/ops/rollback.py` only if production Git-SHA proof schema needs extension.
- Modify/Create: `tests/ops/test_rollback.py`
- Modify: `docs/quality/RELEASE_RUNBOOK.md`
- Evidence: `.agent/evidence/2026-09-17-phase10-p10-08-production-rollback.md`

**Interfaces:**
- Consumes: FINAL_SHA/digests, distinct baseline known-good SHA/digests, production manifest/migration compatibility.
- Produces: real Git-SHA rollback proof with preserved authoritative data.

- [ ] **Step 1: Write/extend RED proof validation tests**

Require candidate and known-good identities to be different valid Git SHAs and image digests. Reject synthetic/local-only identities and any destructive rollback action list.

- [ ] **Step 2: Run RED then implement minimal proof-schema extension if necessary**

Do not add deployment side effects to the verifier.

- [ ] **Step 3: Capture pre-rollback production state**

Record FINAL_SHA, known-good SHA, image digests, current Alembic head, schema/table manifest, health state.

- [ ] **Step 4: Decide migration compatibility explicitly**

If known-good code cannot run against current schema, do not perform the artifact switch and do not downgrade schema. Record BLOCKED and use forward recovery.

- [ ] **Step 5: Switch only web/api/worker image identities to known-good**

Preserve PostgreSQL/Redis volumes and all production data.

- [ ] **Step 6: Run fresh known-good health/auth/product/worker/DB/cache smoke**

Require JWKS, public main product, worker registration, DB/Redis health and unchanged authoritative manifest where expected.

- [ ] **Step 7: Restore FINAL_SHA if the drill is intentionally reversible**

Run the same fresh smoke again.

- [ ] **Step 8: Validate proof and checkpoint**

Run `verify-rollback` against the production proof artifact and require no destructive actions/secrets.

---

### Task 10: P10-09 Phase 10 terminal acceptance and handoff

**Files:**
- Modify: `docs/ENVIRONMENT.md`
- Modify: `docs/quality/QUALITY_GATES.md`
- Modify: `docs/quality/SECURITY_QA.md`
- Modify: `docs/quality/RELEASE_RUNBOOK.md`
- Modify: `.agent/workplan.json`
- Modify: `.agent/handoff.md`
- Create: `.agent/evidence/2026-09-17-phase10-final-acceptance.md`

**Interfaces:**
- Consumes: all P10 production evidence.
- Produces: terminal Phase 10 handoff to Phase 11 with null current pointers and `CHECKPOINT_MATCH`.

- [ ] **Step 1: Run fresh inherited full matrix**

Require repository doctor/preflight/verify; locked installs; backend/frontend static/unit/build tests; auth/security/data/ingestion/UI/visual/vertical/core/detailed/hardening gates; Phase 9 security-ops/observability/capacity; final image scans; Local Parity; production backup/restore proof; production rollback proof.

- [ ] **Step 2: Run final production review**

Verify:

```text
pubginsight.com -> approved OCI endpoint
TLS valid + renewal path
Apache route ownership correct
web/API loopback only
PostgreSQL/Redis/RQ private
Google/Discord ready and smoke accepted
Resend delivery accepted
Turnstile risk-trigger accepted
Object Storage Instance Principal backup/restore accepted
FINAL_SHA/digests match running images
known-good rollback SHA/digests distinct
```

- [ ] **Step 3: Secret/PII evidence review**

Scan final evidence/handoff for real credentials, private keys, authorization headers, email addresses used for smoke, connection passwords, tokens, and secret env values. Any exposure blocks completion and requires credential response appropriate to what was exposed.

- [ ] **Step 4: Update runbook/environment/quality docs with actual non-sensitive production identities**

Document exact host ports/domain/region/namespace/bucket, operational procedures, backup timers, release/rollback process, but not secret values.

- [ ] **Step 5: Write terminal evidence**

Record final Git SHA, immutable image digests, fresh gate counts, TLS/edge/provider status, backup/restore and rollback proof references, and unresolved non-blocking operational notes.

- [ ] **Step 6: Close ledger**

Mark every P10 task/step DONE and set current task/step pointers to null. Do not mark Phase 11 complete.

- [ ] **Step 7: Terminal checkpoint**

Run:

```text
python tools/projectctl.py checkpoint --summary "Phase 10 OCI production deployment accepted" --evidence .agent/evidence/2026-09-17-phase10-final-acceptance.md
python tools/projectctl.py verify-state
```

Expected: `CHECKPOINT_MATCH`.

## Self-review

- **Spec coverage:** release identity, ARM64 artifact binding, shared-host runtime, secret boundary, OAuth, Resend, risk-triggered Turnstile, CSP, Apache/DNS/TLS/HSTS, Object Storage Instance Principal backup/restore, scheduling, deployment/migration order, production smoke, coexistence capacity, and real rollback all have explicit tasks.
- **Placeholder scan:** every implementation step is concrete. Secret values are intentionally referenced by variable name only; this is a security boundary, not an unresolved placeholder.
- **Type/interface consistency:** mail uses the existing `MailMessage`/`MailSendResult`; Turnstile uses `X-Turnstile-Token`, existing risk helpers, Redis, and `verifyTurnstileToken`; OCI backup extends `destination_kind` from `local` to `oci` while preserving Phase 9 metadata/retention semantics.
- **Artifact consistency:** P10-02 image proof is explicitly invalidated by later source drift; P10-07 always rebuilds/scans from the last finalized SHA before production promotion.
- **Production safety:** no step uses active DB restore, downgrade, reset, volume deletion, broad Object Storage deletion, unrelated Apache-site replacement, or secret output as a shortcut.
