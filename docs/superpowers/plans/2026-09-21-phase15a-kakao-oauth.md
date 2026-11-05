# Phase 15-A — Kakao OAuth

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

## Baseline

- Accepted production runtime: `dd0f7ed372c37cd808f0ead878df0fe145092c65`.
- Immediate rollback target: `d262fc977238abba45974bbacfafe2f6275611d4`.
- Better Auth remains sole owner of the auth schema/runtime.
- Existing providers: Google and Discord.
- Better Auth 1.7.3 has no native Kakao provider, but its bundled `genericOAuth` plugin registers generic providers as standard `signIn.social` providers without an added dependency.

## Official Kakao boundary

Use only the documented REST OAuth endpoints:

- authorization: `https://kauth.kakao.com/oauth/authorize`
- token: `https://kauth.kakao.com/oauth/token`
- user info: `https://kapi.kakao.com/v2/user/me`
- production callback: `https://pubginsight.com/api/auth/callback/kakao`

Required identity semantics:

- provider id: `kakao`
- stable provider account subject: Kakao service user `id`
- required app data: Kakao Account email (`account_email`)
- local email verification may be true only when Kakao reports a valid and verified email
- profile nickname/image may be mapped only when returned by Kakao
- missing/unavailable email is a login/link failure, not a fabricated placeholder

## External prerequisites

Production enablement is forbidden until all are separately proven:

1. Kakao app is a Biz App or otherwise has the required production email consent capability.
2. `account_email` consent item is configured at the required level for the service.
3. Kakao Login is enabled.
4. Production redirect URI exactly matches `https://pubginsight.com/api/auth/callback/kakao`.
5. Privacy/provider requirements are satisfied.
6. Production REST API client id and client secret are provisioned without entering evidence/logs.

Local deterministic tests must not require real Kakao credentials.

## Security/account-linking invariants

- implicit same-email linking remains disabled;
- different-email linking remains forbidden;
- final authentication method cannot be unlinked;
- Kakao becomes trusted/allowed only when the Kakao feature gate is valid;
- OAuth access/refresh tokens remain encrypted by Better Auth;
- no raw Kakao profile/token payload in evidence;
- no provider secret in client code, logs, docs, or test fixtures.

## Steps

### P15A-00 — Issue and freeze
Record sequence approval, accepted P14 baseline, official Kakao endpoints, callback, and external prerequisites.

### P15A-01 — Provider contract TDD
Add deterministic tests for:
- disabled-by-default behavior;
- incomplete prerequisites fail closed;
- exact Kakao endpoints/scopes/provider id;
- stable account subject;
- nested Kakao profile mapping;
- missing email rejection;
- verified-email semantics.

### P15A-02 — Server integration
Implement the bundled Better Auth generic OAuth provider without dependency changes and wire it into `getAuth()`.

### P15A-03 — Login/link/unlink UX
Add Kakao to:
- login actions;
- account provider name/linking UI;
- linking allowlist/invariants;
while preserving Google/Discord behavior.

### P15A-04 — Deterministic auth/browser gates
Run focused TDD, auth unit/integration, build/typecheck, account linking, browser E2E and applicable visual/hardening gates with a deterministic/mock provider boundary.

### P15A-05 — Production prerequisite proof
Inspect only presence/state, never secret values. Production enablement requires durable proof of all external Kakao prerequisites. If they are unavailable, stop here and record the external blocker rather than enabling by guess.

### P15A-06 — Immutable production release
Only if P15A-05 is GREEN:
- exact Git-SHA artifact build/security;
- verified production backup;
- app-only activation;
- real Kakao interactive direct-login / consent / callback proof;
- retain deterministic explicit linking/unlinking security regression coverage as a separate account-management capability;
- rollback/forward proof;
- aggregate release gate.

The user clarified in production that Kakao must behave like Google/Discord as a first-class direct sign-in method. A real production link/unlink cycle is therefore not a prerequisite for Kakao direct-login release acceptance.

### P15A-07 — Terminal acceptance
Reconcile docs/evidence, perform secret/PII review, close with null pointers and `CHECKPOINT_MATCH`.

## Sequence after A

User-approved order is A → B → C → D.

B, C, and D are queued but are not current work until A reaches its durable terminal boundary.
