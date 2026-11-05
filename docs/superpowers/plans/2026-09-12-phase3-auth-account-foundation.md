# Phase 3 Auth / Account Foundation Implementation Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the Phase 3 Better Auth/account/security foundation so deterministic auth E2E and security gates are GREEN without pulling Phase 4+ product-data work forward.

**Architecture:** Next.js owns `/api/auth/*`, Better Auth 1.7.3 owns PostgreSQL `auth`, Redis is Better Auth secondary/abuse storage, and Mailpit is the Local Fast mail sink. FastAPI receives no Better Auth cookie/private key/auth-table access; it verifies only short-lived Better Auth JWTs against JWKS. Account UI consumes the approved Phase 2 UI/motion boundaries.

**Tech Stack:** Next.js 16.3.4, React 19.2.0, Better Auth 1.7.3, PostgreSQL 18.6, Redis 8.10.1, Mailpit 1.30.6, `auth@1.7.3`, `@better-auth/redis-storage@1.7.3`, `ioredis@5.11.1`, `nodemailer@10.0.7`, FastAPI 0.141.1, `PyJWT[crypto]==2.13.0`, Playwright 1.63.0, Vitest 4.1.11.

**Spec:** `PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md` Phase 3 plus sections 6–9, `docs/PRODUCT.md`, `docs/ARCHITECTURE.md`, `.agent/task.yaml`.

## Global Constraints

1. Run `python tools/projectctl.py context` before every worker edits; reconcile `verify-state` before implementation.
2. Phase 0–2 DONE history is immutable without fresh contradictory evidence.
3. Only the exact dependency additions authorized in `.agent/task.yaml` are permitted. No other upgrade/removal/floating version.
4. Better Auth alone owns `auth`; no handwritten auth DDL and no Alembic/FastAPI auth-table ownership.
5. `/api/auth/*` stays Next.js/Better Auth; `/api/v1/*` stays FastAPI.
6. Browser session Source of Truth is the Better Auth HttpOnly cookie. Never persist service JWTs in browser storage.
7. FastAPI trusts Better Auth only through JWKS and verifies `iss`, `aud`, `exp`, `sub`, `kid`, signature.
8. No production OAuth/Resend/Turnstile secrets, DNS/TLS/OCI work, PUBG ingestion, or Phase 5 vertical slice.
9. Existing Phase 2 canonical goldens are frozen.
10. Every implementation change is RED → observed RED → minimal GREEN → regression → ledger update → `projectctl checkpoint` → `verify-state CHECKPOINT_MATCH`.
11. This repository is intentionally unborn; repository-owned checkpointing replaces plan-template commit steps unless the user explicitly introduces commits later.

---

### Task 1: Phase 3 baseline, dependency compatibility, and auth ownership skeleton

**Files:**
- Modify: `apps/web/package.json`
- Modify: `backend/pyproject.toml`
- Modify: `pnpm-lock.yaml`, `backend/uv.lock`
- Modify: `docs/DEPENDENCY_BASELINE.md`, `docs/ENVIRONMENT.md`
- Create: `apps/web/src/auth/config.ts`, `apps/web/src/auth/server.ts`, `apps/web/src/auth/client.ts`
- Create: `apps/web/src/app/api/auth/[...all]/route.ts`
- Test: `apps/web/tests/auth/auth-boundary.test.ts`, `backend/tests/test_authz_boundary.py`

**Interfaces:**
- Produces `auth` server instance and `authClient` client instance.
- `/api/auth/[...all]` delegates only to Better Auth.
- No Phase 3 code imports Better Auth directly outside `apps/web/src/auth/**` and the route adapter.

- [ ] **Step 1: Run fresh terminal-to-P3 baseline**

Run:
```text
python tools/projectctl.py context
python tools/projectctl.py verify-state
python tools/projectctl.py doctor
python tools/projectctl.py verify
python tools/projectctl.py verify-contract
```
Expected before issuance checkpoint: current pointer is P3-01 and state reconciles.

- [ ] **Step 2: Add RED dependency/boundary tests**

The static test must assert exact authorized package versions and reject direct `better-auth` imports outside `src/auth/**` plus `app/api/auth/[...all]/route.ts`.

```ts
expect(pkg.dependencies["better-auth"]).toBe("1.7.3");
expect(pkg.dependencies["@better-auth/redis-storage"]).toBe("1.7.3");
expect(pkg.dependencies["ioredis"]).toBe("5.11.1");
expect(pkg.dependencies["nodemailer"]).toBe("10.0.7");
expect(pkg.devDependencies["auth"]).toBe("1.7.3");
```

Run and require RED because the Phase 3 additions/config do not yet exist.

- [ ] **Step 3: Materialize only the approved dependency delta**

Run package-manager operations with exact versions, then freeze the new lockfiles. Add `PyJWT[crypto]==2.13.0` to backend project dependencies. Do not upgrade any existing pin.

- [ ] **Step 4: Implement strict server/client env parsing and route ownership**

`config.ts` must reject missing `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, DB/Redis settings and invalid production test modes. `server.ts` creates Better Auth but must keep feature-specific plugins in later tasks. Route:

```ts
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/auth/server";
export const { GET, POST } = toNextJsHandler(auth);
```

- [ ] **Step 5: GREEN + lock/hash evidence**

Run frozen installs, frontend typecheck/build, backend locked sync, pytest/Ruff/mypy. Record new canonical lock SHA-256 hashes in `docs/DEPENDENCY_BASELINE.md`. Checkpoint.

---

### Task 2: Better Auth PostgreSQL `auth` schema and migration ownership

**Files:**
- Create: `apps/web/src/auth/database.ts`
- Create: `apps/web/src/auth/migrate.ts`
- Modify: `apps/web/src/auth/server.ts`
- Test: `apps/web/tests/auth/auth-schema.test.ts`
- Modify: `tools/projectctl.py`, `tests/test_projectctl.py`

**Interfaces:**
- `database.ts` exports the Better Auth PostgreSQL connection using the existing pinned `pg` package.
- `migrate.ts` executes the schema plan produced by the pinned `auth@1.7.3` CLI/runtime migration surface against schema `auth` only.
- `projectctl verify-auth-schema` becomes a read-only drift/ownership gate after migration is materialized.

- [ ] **Step 1: RED ownership/schema tests**

Tests must fail if `auth` tables appear in `public`, if FastAPI/Alembic owns them, if handwritten auth DDL exists, or if required plugin schema is missing.

- [ ] **Step 2: Configure PostgreSQL ownership**

Create/use schema `auth` through Better Auth’s own migration flow. Connection/search path must make Better Auth-created tables live in `auth`; do not reset existing volumes/databases.

- [ ] **Step 3: Run pinned Better Auth migration**

Use installed `auth@1.7.3`; never use floating `npx auth@latest` and never install mismatched `@better-auth/cli@1.4.21`. Generate/inspect the plan before apply; refuse unsafe/destructive migration output.

- [ ] **Step 4: Implement `verify-auth-schema`**

Read-only gate checks schema ownership, expected Better Auth/plugin tables/columns/indexes, and absence of auth-table ownership under Alembic/app.

- [ ] **Step 5: GREEN and checkpoint**

Prove clean Local Fast DB migration and repeat migration idempotence without reset.

---

### Task 3: Email/password, password policy, HIBP, and local Mailpit

**Files:**
- Create: `apps/web/src/auth/mail/provider.ts`, `mailpit.ts`, `templates.ts`
- Create: `apps/web/src/auth/password-policy.ts`
- Modify: `apps/web/src/auth/server.ts`
- Test: `apps/web/tests/auth/email-password.test.ts`, `password-policy.test.ts`
- E2E: `apps/web/tests/auth-e2e/email-password.spec.ts`

**Interfaces:**
- `MailProvider.send(message)` returns an explicit success/failure result; failures are never rendered as success.
- Local `MailpitMailProvider` uses SMTP via pinned Nodemailer and only configured local/private host/port.
- Better Auth config uses `emailAndPassword.enabled=true`, `minPasswordLength=15`, `maxPasswordLength=128`, `requireEmailVerification=true`, `revokeSessionsOnPasswordReset=true`.

- [ ] **Step 1: RED password-policy/HIBP tests**

Required cases: 14-char reject, 15-char accept, 128 accept, >128 reject, Unicode/space passphrase accept, no composition rule, local compromised list reject, HIBP prefix-only request, HIBP outage remote fail-open + event log.

- [ ] **Step 2: Implement HIBP boundary**

Use Better Auth 1.7.3 HIBP capability or a project wrapper where outage semantics require it. Never transmit full SHA-1 or password; only five-character k-anonymity prefix. Never log password/hash/token.

- [ ] **Step 3: RED Mailpit/signup/verification/signin tests**

Start from real Local Fast Mailpit. E2E must prove signup emits verification mail, unverified signin does not establish session, verification link succeeds, verified signin succeeds, invalid signin is generic.

- [ ] **Step 4: Implement email provider and Better Auth callbacks**

Verification/reset/delete mail callbacks call `MailProvider`; production `MAIL_PROVIDER=resend` is config-validated but live Resend implementation/credential smoke remains Phase 10.

- [ ] **Step 5: Password reset/change/session revocation GREEN**

Reset token expiry is explicit; reset revokes sessions; change-password defaults `revokeOtherSessions=true`. Add generic reset response and no enumeration leaks. Checkpoint.

---

### Task 4: Session, JWT/JWKS, and FastAPI verifier

**Files:**
- Modify: `apps/web/src/auth/server.ts`, `client.ts`
- Create: `backend/src/pubg_insight/authz/jwks.py`, `jwt.py`, `dependencies.py`
- Test: `apps/web/tests/auth/session-jwt.test.ts`, `backend/tests/test_jwt_authz.py`

**Interfaces:**
- Better Auth JWT plugin exposes short-lived service JWT + JWKS.
- Backend `JwtVerifier.verify(token) -> AuthPrincipal` validates only public-key/JWKS trust.
- `AuthPrincipal.sub` is the opaque `auth_subject` used by future app persistence.

- [ ] **Step 1: RED cookie/session/JWT tests**

Assert HttpOnly, host-only, explicit SameSite, Secure in production, cross-subdomain disabled; JWT never written to local/session storage.

- [ ] **Step 2: Configure session/JWT plugin**

Use public canonical issuer and `pubg-insight-api` audience with short lifetime. JWT plugin is service auth only, not web-session replacement.

- [ ] **Step 3: RED backend verifier tests**

Cases: valid, expired, wrong issuer, wrong audience, missing sub, bad signature, unknown kid refresh once then fail, unknown kid refresh once then succeed after rotation, cache reuse.

- [ ] **Step 4: Implement bounded JWKS cache/verifier**

Use pinned PyJWT crypto support and HTTPX. Algorithm allowlist is explicit; never trust token-supplied arbitrary algorithm. Never read auth DB or signing private key.

- [ ] **Step 5: GREEN/checkpoint**

Prove JWKS endpoint and verifier integration with deterministic local keys/HTTP fixture; do not create fake `/api/v1` auth/account routes.

---

### Task 5: Google/Discord support and explicit social-account linking policy

**Files:**
- Modify: `apps/web/src/auth/server.ts`, `client.ts`, `config.ts`
- Create: `apps/web/src/auth/linking.ts`
- Test: `apps/web/tests/auth/social-linking.test.ts`
- E2E: `apps/web/tests/auth-e2e/social-linking.spec.ts`

**Interfaces:**
- Google/Discord provider config loads only when both provider credentials exist.
- `account.encryptOAuthTokens=true`.
- `account.accountLinking.disableImplicitLinking=true`, `allowDifferentEmails=false`, `allowUnlinkingAll=false`.

- [ ] **Step 1: RED provider/linking policy tests**

Require no implicit same-email merge, no different-email link, explicit authenticated link allowed, final method unlink blocked, minimal scopes, encrypted token storage configuration.

- [ ] **Step 2: Implement Google/Discord configuration**

Do not fake live provider success. Deterministic tests use Better Auth test/mocked provider transport. Live OAuth remains release smoke only.

- [ ] **Step 3: Keep Kakao conditional-off**

`KAKAO_ENABLED=true` without separately proven Biz App/email-scope enablement must fail config validation; do not implement/enable provider by guess.

- [ ] **Step 4: GREEN/checkpoint**

Verify callback/link-state/CSRF behavior and provider-unavailable fallback to other auth methods.

---

### Task 6: Redis abuse controls, risk-triggered Turnstile, proxy/origin security

**Files:**
- Create: `apps/web/src/auth/redis.ts`, `abuse.ts`, `turnstile.ts`, `security-events.ts`
- Modify: `apps/web/src/auth/server.ts`, `config.ts`
- Test: `apps/web/tests/auth/abuse.test.ts`, `turnstile.test.ts`, `origin-proxy.test.ts`
- E2E: `apps/web/tests/auth-e2e/abuse.spec.ts`

**Interfaces:**
- Better Auth `secondaryStorage` uses `@better-auth/redis-storage` + ioredis with project key prefix.
- Built-in rate limiting uses secondary storage and endpoint-specific rules.
- Project abuse layer maintains IP + HMAC(identifier) buckets and returns a risk decision.
- Turnstile server verifier is called only when risk decision requires challenge.

- [ ] **Step 1: RED Redis/rate-limit tests**

Prove secondary storage is Redis-backed, atomic increment TTL behavior works, auth endpoint custom rules exist, and no raw email is used as Redis bucket key.

- [ ] **Step 2: Implement abuse keying/backoff**

Normalize account identifiers then HMAC with server secret; never store/log raw credential identifiers for abuse counters. Progressive backoff is temporary; no permanent account lock.

- [ ] **Step 3: RED Turnstile risk tests**

First normal signin: no challenge. Suspicious threshold: challenge required. Missing/invalid token at challenged state: reject. Established normal session must not be gratuitously challenged.

- [ ] **Step 4: Implement Turnstile verifier**

Local/test uses deterministic test mode/adapter; production config forbids bypass/test secrets. Server-side verification only.

- [ ] **Step 5: Trusted origin/proxy tests**

Explicit `BETTER_AUTH_URL` and allowlisted trusted origins. Production client IP accepts Apache-overwritten `X-Real-IP` only through the trusted deployment path; spoofed external forwarding headers cannot choose another rate-limit identity.

- [ ] **Step 6: GREEN/checkpoint**

Structured security events contain event type/outcome/pseudonymous keys but no password/token/secret/raw OAuth payload.

---

### Task 7: TOTP/backup codes, restricted admin baseline, sessions, account deletion

**Files:**
- Modify: `apps/web/src/auth/server.ts`, `client.ts`
- Create: `apps/web/src/auth/admin.ts`, `account-lifecycle.ts`
- Test: `apps/web/tests/auth/two-factor.test.ts`, `admin.test.ts`, `account-delete.test.ts`
- E2E: `apps/web/tests/auth-e2e/security-account.spec.ts`

**Interfaces:**
- Better Auth two-factor plugin: TOTP + backup codes only for Phase 3.
- Admin plugin/custom access role must exclude `impersonate` and `impersonate-admins` permissions.
- Account deletion invokes `AppAccountCleanup.request(authSubject)` boundary; no future product table is fabricated.

- [ ] **Step 1: RED 2FA tests**

Enable → verify TOTP → signin challenge → backup code consumes once → regenerate invalidates old codes → repeated failure temporary lockout. Normal user 2FA optional.

- [ ] **Step 2: Implement mandatory admin-TOTP gate**

Admin account without active 2FA may not enter/admin-operate. No bypass flag. No automatic production test admin creation.

- [ ] **Step 3: RED restricted-admin permissions**

Allowed: user lookup/list, ban/unban, session list/revoke, limited approved account management. Explicitly assert impersonation permission/action is absent/unusable.

- [ ] **Step 4: Session UI/server behavior**

List own sessions, revoke one, revoke others/all. Password change/reset revocation behavior remains consistent.

- [ ] **Step 5: Account deletion E2E**

Credential account uses password/fresh-session rule; OAuth-only account uses verification path. Deletion invalidates sessions, is idempotent, and calls the cleanup boundary exactly once per durable cleanup request. No app persistence schema is invented here.

- [ ] **Step 6: GREEN/checkpoint**

Run schema drift gate again because 2FA/admin plugins add auth schema fields/tables.

---

### Task 8: Production-quality auth/account UI and deterministic E2E surface

**Files:**
- Create/modify: `apps/web/src/app/(auth)/**`, `apps/web/src/app/account/**`
- Create: `apps/web/src/ui/auth/**`
- Create: `apps/web/stories/AuthStates.stories.tsx`
- E2E: `apps/web/tests/auth-e2e/**`

**Interfaces:**
- UI calls only project `authClient`/server actions and approved P2 UI/motion primitives.
- No direct Astryx/Motion import leakage outside project boundaries.

- [ ] **Step 1: RED route/state/accessibility tests**

Required deterministic states: signup, verification-pending, signin, invalid/generic error, reset-requested, reset-invalid/expired, sessions, linked providers, 2FA setup/backup codes, deletion confirmation, admin restricted/2FA-required.

- [ ] **Step 2: Implement flows without making login a public-product gate**

Public product shell remains usable unauthenticated. Auth screens are focused account flows, not a generic dashboard.

- [ ] **Step 3: Accessibility/responsive QA**

390/1024/1440, Dark/Light, keyboard/focus, 44px touch target, 200% zoom, password-manager/autofill/paste, reduced motion. Do not update accepted Phase 2 canonical goldens.

- [ ] **Step 4: Real Local Fast Mailpit E2E**

Use real Postgres/Redis/Mailpit and deterministic browser flows. Do not make live Google/Discord network access a PR gate.

- [ ] **Step 5: GREEN/checkpoint**

Storybook/build/typecheck/E2E GREEN and account UX copy does not leak account existence.

---

### Task 9: Materialize protocol-owned auth/security gates and Local Parity proof

**Files:**
- Modify: `tools/projectctl.py`, `tests/test_projectctl.py`
- Modify: `docs/quality/QUALITY_GATES.md`, `SECURITY_QA.md`, `ENVIRONMENT.md`
- Modify if required: `infra/**`

**Interfaces:**
- Add `verify-auth` and/or `verify-security` as deterministic read-only commands.
- Gates never create users, migrate DB, update snapshots, or weaken assertions; setup belongs in explicit test fixtures/commands.

- [ ] **Step 1: RED projectctl gate tests**

Gate must fail if auth E2E suite absent, schema ownership wrong, security suite absent, test-mode production config enabled, or required local dependency unavailable.

- [ ] **Step 2: Implement read-only gate orchestration**

Aggregate schema/boundary/static/security/E2E results with clear failures.

- [ ] **Step 3: Local Parity auth smoke**

Apache routes `/api/auth/*` to Next, `/api/v1/*` to FastAPI; Postgres/Redis remain private; same runtime config code is used. Validate cookie/origin/client-IP behavior through parity entrypoint.

- [ ] **Step 4: GREEN/checkpoint**

Record exact commands/evidence; production secrets remain absent.

---

### Task 10: Phase 3 security acceptance and terminal handoff

**Files:**
- Modify: `.agent/workplan.json`, `.agent/handoff.md`, `.agent/evidence/**`, `.agent/checkpoint.json`
- Modify: `README.md` only if status wording needs terminal update

- [ ] **Step 1: Fresh full gate matrix**

Run at minimum:
```text
python tools/projectctl.py doctor
python tools/projectctl.py preflight
python tools/projectctl.py verify
python tools/projectctl.py verify-contract
python tools/projectctl.py verify-ui
python tools/projectctl.py visual
python tools/projectctl.py verify-auth
python tools/projectctl.py verify-security
```
Plus backend pytest/Ruff/strict mypy, locked uv sync, frozen pnpm install, frontend Vitest/typecheck/Next build/Storybook build, auth Playwright E2E, Local Fast/Parity auth smoke, `git diff --check`.

- [ ] **Step 2: Security review**

Explicitly re-check: no secret/client exposure, no sensitive logging, enumeration behavior, CSRF/origin, forwarded-header spoof, token persistence, JWT claim validation, OAuth implicit linking, last-method unlink, 2FA/admin bypass, impersonation absence, CAPTCHA production bypass absence, account deletion.

- [ ] **Step 3: Terminal ledger**

Only after every P3 task/step is DONE: set `current_task_id` and `current_step_id` to null, write final evidence/handoff, create final durable checkpoint, and require `verify-state = CHECKPOINT_MATCH`.

- [ ] **Step 4: Stop**

Do not invent Phase 4. The next task contract must be issued by the orchestrator.

---

## Self-review result

- Phase 3 protocol items covered: Better Auth, auth schema, email/password, Mailpit, session, Google/Discord, rate limit, Turnstile, linking policy, TOTP, admin baseline.
- Cross-contract security covered: HIBP, JWT/JWKS, account deletion, enumeration, proxy/origin, Redis, structured logs.
- Deferred correctly: live provider OAuth smoke, production Resend/Turnstile credentials, DNS/TLS/OCI, PUBG ingestion, product persistence features.
- No placeholder/TODO implementation steps are permitted; each task has a RED-first executable boundary and durable checkpoint.
