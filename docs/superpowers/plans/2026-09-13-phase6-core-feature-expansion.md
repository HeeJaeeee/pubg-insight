# Phase 6 Core Feature Expansion Implementation Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add per-user favorites/history/default-player/theme persistence, complete the frozen weapon/attachment primary analysis, and make error/partial/stale states production-ready without pulling Phase 7 dense statistics forward.

**Architecture:** Phase 6 adds one additive `app`-schema migration and authenticated FastAPI `/api/v1/me/*` endpoints keyed only by verified JWT `sub`. Frontend account mutations obtain short-lived Better Auth service JWTs in memory and use the existing generated OpenAPI/openapi-fetch/TanStack Query boundary. Public analytics remain signed-out capable and continue using frozen Phase 1 metrics and Phase 4 persistence.

**Tech Stack:** FastAPI, Pydantic, SQLAlchemy 2.0, Alembic, PostgreSQL, Better Auth JWT/JWKS, React 19, Next.js 16, TanStack Query, openapi-fetch, Astryx, Motion, Vitest, Playwright, projectctl.

**Spec:** `docs/superpowers/specs/2026-09-13-phase6-core-feature-expansion-design.md`

## Global Constraints

- Phase 0-5 DONE history is immutable unless fresh contradictory evidence proves an acceptance failure.
- No dependency or lockfile changes are authorized.
- Exactly one additive `app`-schema migration is authorized for Phase 6 account persistence tables.
- Better Auth remains sole owner of schema `auth`; FastAPI/Alembic must not read/write it.
- `parser_version=1.0.0` and `metric_definition_version=1.0.0` remain frozen.
- `weapon_metrics()` and `attachment_metrics()` remain the only analytics formulas for the existing metric families.
- Existing PUBG fixtures, Phase 2/5 accepted visual goldens, PubgClient/RQ ingestion semantics, and Phase 3 auth behavior remain frozen.
- Season/ranked/lifetime remain `not_implemented` in Phase 6.
- Saved analysis/comparison and dense tables/charts are Phase 7 scope and are prohibited here.
- JWTs are memory-only in browser code; no localStorage/sessionStorage/indexedDB token persistence.
- Deterministic acceptance does not require public network or a live PUBG API key.

---

### Task 1: Phase 6 contract baseline and persistence schema RED

**Files:**
- Create: `backend/tests/test_account_persistence_models.py`
- Create: `backend/tests/test_account_persistence_migration.py`
- Modify: `.agent/workplan.json`
- Create/modify: `.agent/evidence/2026-09-13-phase6-p6-01-baseline.md`

**Interfaces:**
- Consumes terminal Phase 5 checkout and current Alembic head `20260912_0001`.
- Produces RED tests for `AccountPreferenceModel`, `PlayerFavoriteModel`, `RecentPlayerSearchModel`, and one additive Phase 6 revision.

- [ ] **Step 1: Run mandatory continuation baseline**

Run:

```text
python tools/projectctl.py context
python tools/projectctl.py verify-state
python tools/projectctl.py doctor
python tools/projectctl.py preflight
python tools/projectctl.py verify
python tools/projectctl.py verify-contract
python tools/projectctl.py verify-auth-schema
python tools/projectctl.py verify-auth
python tools/projectctl.py verify-security
python tools/projectctl.py verify-data
python tools/projectctl.py verify-ingestion
python tools/projectctl.py verify-ui
python tools/projectctl.py visual
python tools/projectctl.py verify-vertical-slice
```

Expected: inherited Phase 0-5 gates GREEN and `CHECKPOINT_MATCH` before Phase 6 source changes.

- [ ] **Step 2: Write RED model tests**

Create tests that import:

```python
from pubg_insight.repositories.models import (
    AccountPreferenceModel,
    PlayerFavoriteModel,
    RecentPlayerSearchModel,
)
```

and assert:

```python
assert AccountPreferenceModel.__table__.schema == "app"
assert PlayerFavoriteModel.__table__.schema == "app"
assert RecentPlayerSearchModel.__table__.schema == "app"
assert AccountPreferenceModel.__table__.c.auth_subject.primary_key
assert {c.name for c in PlayerFavoriteModel.__table__.primary_key.columns} == {
    "auth_subject", "platform", "account_id"
}
assert {c.name for c in RecentPlayerSearchModel.__table__.primary_key.columns} == {
    "auth_subject", "platform", "account_id"
}
```

- [ ] **Step 3: Write RED migration test**

Require the Phase 6 Alembic head to create only:

```text
app.account_preferences
app.player_favorites
app.recent_player_searches
```

and to leave schema `auth` untouched.

- [ ] **Step 4: Run RED tests**

Run:

```text
uv run --project backend pytest backend/tests/test_account_persistence_models.py backend/tests/test_account_persistence_migration.py -q
```

Expected: FAIL because models/revision do not exist.

- [ ] **Step 5: Record RED evidence and checkpoint**

Advance ledger to `P6-02-account-persistence-schema` only after the observed RED is recorded.

---

### Task 2: Additive account persistence migration and repository

**Files:**
- Modify: `backend/src/pubg_insight/repositories/models.py`
- Create: `backend/src/pubg_insight/repositories/account.py`
- Create: `backend/alembic/versions/20260913_0002_account_persistence.py`
- Create: `backend/tests/test_account_repository.py`
- Modify: `apps/web/src/auth/account-lifecycle.ts`
- Modify/create relevant auth cleanup tests under existing Phase 3 auth test locations allowed by the task contract.

**Interfaces:**
- Produces `AccountRepository` with these exact callable signatures:
  - `get_preferences(auth_subject: str) -> AccountPreferences`
  - `update_preferences(auth_subject: str, update: AccountPreferencesUpdate) -> AccountPreferences`
  - `list_favorites(auth_subject: str) -> Sequence[FavoritePlayer]`
  - `add_favorite(auth_subject: str, platform: str, account_id: str) -> FavoritePlayer`
  - `remove_favorite(auth_subject: str, platform: str, account_id: str) -> bool`
  - `list_history(auth_subject: str, limit: int = 20) -> Sequence[RecentPlayerSearch]`
  - `record_history(auth_subject: str, platform: str, account_id: str) -> RecentPlayerSearch`
  - `clear_history(auth_subject: str) -> int`
  - `delete_subject_data(auth_subject: str) -> None`

Concrete frozen dataclasses `AccountPreferences`, `AccountPreferencesUpdate`, `FavoritePlayer`, and `RecentPlayerSearch` live in the same repository module or a focused account domain module.

- [ ] **Step 1: Write repository RED tests**

Use real PostgreSQL integration to prove:

```python
repo.add_favorite("user-a", "steam", account_id)
assert len(repo.list_favorites("user-a")) == 1
assert repo.list_favorites("user-b") == ()
```

and history prune behavior:

```python
for index in range(25):
    repo.record_history("user-a", "steam", seeded_account_ids[index])
assert len(repo.list_history("user-a")) == 20
```

Also prove default player validation and subject cleanup.

- [ ] **Step 2: Implement models and migration**

Create only the three tables from the spec with FK/PK/check constraints. `theme_mode` must be constrained to `system`, `light`, or `dark`.

- [ ] **Step 3: Implement repository**

Every query/mutation must include `auth_subject` filtering. `record_history()` performs upsert + count increment + prune-to-20 in one transaction boundary.

- [ ] **Step 4: Wire account deletion cleanup boundary**

Extend the existing Phase 3 `AppAccountCleanup` boundary so Phase 6 application data cleanup can call a real app cleanup handler before auth deletion. Do not change freshness/password reauthentication rules.

- [ ] **Step 5: Run migration/repository/auth cleanup GREEN**

Run migration on existing Local Fast DB, rerun Alembic to prove no pending migration, then run repository/auth lifecycle tests.

- [ ] **Step 6: Regression and checkpoint**

Run `verify-auth-schema`, `verify-security`, backend pytest, Ruff, strict mypy, record evidence, checkpoint.

---

### Task 3: JWT-protected account persistence API

**Files:**
- Modify: `backend/src/pubg_insight/api/contract.py`
- Create: `backend/src/pubg_insight/services/account.py`
- Create: `backend/src/pubg_insight/api/account_routes.py`
- Modify: `backend/src/pubg_insight/api/app.py`
- Modify: `backend/src/pubg_insight/api/dependencies.py`
- Create: `backend/tests/test_account_service.py`
- Create: `backend/tests/test_account_routes.py`
- Modify: `docs/API_CONTRACT.md`
- Regenerate: `contracts/openapi.json`, `contracts/generated/api.d.ts`

**Interfaces:**
- Protected endpoints:

```text
GET    /api/v1/me/preferences
PUT    /api/v1/me/preferences
GET    /api/v1/me/favorites
POST   /api/v1/me/favorites
DELETE /api/v1/me/favorites/{platform}/{account_id}
GET    /api/v1/me/history
POST   /api/v1/me/history
DELETE /api/v1/me/history
DELETE /api/v1/me/account-data
```

- Service methods receive verified `AuthPrincipal`, never a body/query subject.

- [ ] **Step 1: Write RED route tests**

Prove missing bearer token is 401, invalid token is 401, and two principals cannot see/mutate each other's rows.

- [ ] **Step 2: Write RED contract tests**

Define generated response/request models with no `auth_subject` request field.

- [ ] **Step 3: Implement account service and routes**

Use existing JWKS verifier dependency. Map nonexistent default/favorite/history player identity to stable `PLAYER_NOT_FOUND` without creating product rows.

- [ ] **Step 4: Generate contract and verify drift**

Run:

```text
python tools/projectctl.py generate-contract
python tools/projectctl.py verify-contract
```

- [ ] **Step 5: Run API GREEN/regression and checkpoint**

Run account tests, all backend tests, `verify-auth-schema`, `verify-security`, Ruff, mypy, then checkpoint.

---

### Task 4: Frontend authenticated product-data boundary

**Files:**
- Create: `apps/web/src/api/serviceToken.ts`
- Create: `apps/web/src/api/account.ts`
- Modify: `apps/web/src/api/client.ts`
- Create: `apps/web/tests/product/account-api.test.ts`
- Create: `apps/web/tests/product/account-query.test.tsx`

**Interfaces:**

```ts
export async function getServiceToken(): Promise<string | null>
export async function withServiceToken<T>(request: (token: string) => Promise<T>): Promise<T>
```

`getServiceToken()` calls same-origin `/api/auth/token`, returns the token in memory, and writes nothing to web storage.

Account query/mutation functions use generated `/api/v1/me/*` types through `openapi-fetch`.

- [ ] **Step 1: Write RED storage/security tests**

Static/runtime tests assert no `localStorage`, `sessionStorage`, or IndexedDB token persistence and no feature-level raw `/api/v1` fetch calls.

- [ ] **Step 2: Write RED JWT retry test**

Simulate protected call returning 401 once. Require exactly one fresh token attempt and no third request loop.

- [ ] **Step 3: Implement service-token boundary**

Use same-origin auth token fetch only. The token remains function-local/in-memory.

- [ ] **Step 4: Implement account TanStack Query boundary**

Create stable query keys for preferences, favorites, history. Mutations invalidate only relevant keys.

- [ ] **Step 5: Run frontend tests/typecheck and checkpoint**

---

### Task 5: Favorites, history, default player, and theme UI

**Files:**
- Modify: `apps/web/src/app/account/page.tsx`
- Modify: `apps/web/src/app/page.tsx`
- Modify: `apps/web/src/app/players/[platform]/[playerName]/page.tsx`
- Modify: `apps/web/src/ui/providers.tsx`
- Create: `apps/web/src/ui/account/PersistedPlayerSettings.tsx`
- Create: `apps/web/src/ui/account/FavoritePlayers.tsx`
- Create: `apps/web/src/ui/account/RecentPlayerHistory.tsx`
- Create: `apps/web/src/ui/product/FavoritePlayerAction.tsx`
- Create/modify focused stories and product UI tests.

**Interfaces:**
- Signed-out result view remains fully functional.
- Signed-in player result provides add/remove favorite and set/clear default actions.
- Account surface shows persisted theme/default/favorites/history.
- Search entry may show default/favorites/history shortcuts.

- [ ] **Step 1: Add deterministic RED component states**

Cover signed-out, signed-in-empty, populated, mutation-error, and loading states without fake progress bars.

- [ ] **Step 2: Implement favorite/default/history UI**

Use project-owned primitives and existing object hierarchy. Do not create a generic card dashboard.

- [ ] **Step 3: Record successful authenticated searches**

After a real successful player resolution, POST the existing player identity to `/me/history` only when authenticated. History write failure must not fail public analytics.

- [ ] **Step 4: Apply persisted theme**

Hydrate `system|light|dark` into the existing provider after account preference resolution; signed-out/unavailable falls back to system.

- [ ] **Step 5: Run UI/a11y/regression and checkpoint**

---

### Task 6: Complete frozen weapon/attachment primary analysis

**Files:**
- Modify: `apps/web/src/ui/product/**`
- Modify: `apps/web/src/ui/compositions/**`
- Modify/add focused product tests and stories.
- Backend API changes only if a frozen metric field is absent from the generated Phase 5 response; no formula changes are allowed.

**Interfaces:**
- Selected weapon presents all existing `WeaponAnalytics` fields.
- Selected attachment presents all existing `AttachmentAnalytics` fields.
- Provenance remains visible and sample-labeled.

- [ ] **Step 1: Write RED coverage tests for every frozen field**

Require rendered labels/values for usage counts/rates, kills, damage, average placement, top-10 rate, and provenance.

- [ ] **Step 2: Implement low-density detail composition**

Extend the approved object composition rather than introducing dense tables/charts.

- [ ] **Step 3: Prove unknown IDs**

Unknown weapon/attachment raw IDs remain selectable/renderable as text with `UNKNOWN` and no fabricated imagery.

- [ ] **Step 4: Motion/reduced-motion regression**

Preserve accepted cross-slide/cross-fade, attachment selection, provenance expansion, and reduced-motion semantics.

- [ ] **Step 5: Checkpoint**

---

### Task 7: Expand error, pending, partial, and stale states

**Files:**
- Modify: `apps/web/src/ui/product/**`
- Modify: `apps/web/src/ui/compositions/StateNotice.tsx`
- Modify: `apps/web/src/api/productQueries.ts`
- Add focused backend route/error tests only where existing product error envelopes need mapping coverage.
- Create: `apps/web/tests/product/error-state-matrix.test.tsx`

**Interfaces:**
- Distinct product states: validation, not-found, rate-limit, upstream unavailable, pending, partial, stale, empty weapon evidence, empty attachment evidence, account persistence error, unauthorized account action.

- [ ] **Step 1: Write RED state-matrix tests**

Each state must have distinct semantic copy and recovery action where applicable.

- [ ] **Step 2: Implement bounded recovery actions**

Validation preserves input; rate-limit uses real retry-after only; upstream unavailable has explicit retry; stale data remains visible; account write failure is local to the account action.

- [ ] **Step 3: Verify polling boundaries**

Keep Phase 5 policy exactly:

```text
pending -> 1500ms
partial -> 3000ms while active
ready/stale -> no interval polling
```

- [ ] **Step 4: Accessibility tests**

Focus management, live-region use where appropriate, keyboard actions, no color-only status semantics.

- [ ] **Step 5: Checkpoint**

---

### Task 8: Deterministic core-feature E2E, visual suite, and executable gate

**Files:**
- Create: `apps/web/playwright.phase6.config.ts`
- Create: `apps/web/tests/phase6-e2e/account-persistence.spec.ts`
- Create: `apps/web/tests/phase6-e2e/core-errors.spec.ts`
- Create: `apps/web/tests/visual/phase6/core-features.spec.ts`
- Create phase6-only snapshots under `apps/web/tests/visual/phase6/**`.
- Modify: `tools/projectctl.py`
- Modify: `tests/test_projectctl.py`
- Modify: `docs/quality/QUALITY_GATES.md`
- Modify: `docs/quality/SECURITY_QA.md`

**Interfaces:**
- Adds `python tools/projectctl.py verify-core-features`.

- [ ] **Step 1: Add RED projectctl contract tests**

Require a non-stub handler and failure propagation for account persistence, account API security, core feature UI, and Phase 6 browser E2E.

- [ ] **Step 2: Implement deterministic browser setup**

Use Local Fast Better Auth/PostgreSQL/Redis/Mailpit plus repository-owned PUBG fixtures. No public PUBG network.

- [ ] **Step 3: Prove persistence E2E**

Browser flow:

```text
signup/signin
-> search fixture player
-> favorite
-> set default
-> verify history
-> set theme
-> reload
-> persisted state remains
-> sign out/sign in
-> persisted state remains
-> delete account/app data
-> subject persistence removed
```

- [ ] **Step 4: Prove cross-user isolation E2E/integration**

Second user must not see first user's favorites/history/preferences.

- [ ] **Step 5: Add Phase 6 visual states**

Capture 390/1024/1440 dark/light where the new state materially changes layout. Existing Phase 2 and Phase 5 accepted goldens remain byte-identical.

- [ ] **Step 6: Implement `verify-core-features` and run GREEN**

The gate must not start Docker, reset DB, update snapshots, or call live PUBG.

- [ ] **Step 7: Local Parity and checkpoint**

Prove migration head, protected `/api/v1/me/*` routing, same backend image, private dependencies, and no regression to public vertical slice.

---

### Task 9: Phase 6 acceptance and terminal handoff

**Files:**
- Modify: `README.md`
- Modify: `.agent/workplan.json`
- Modify: `.agent/handoff.md`
- Create: `.agent/evidence/2026-09-13-phase6-p6-09-acceptance.md`

**Interfaces:**
- Produces terminal Phase 6 repository state only. Does not issue Phase 7.

- [ ] **Step 1: Run full fresh gate matrix**

At minimum:

```text
python tools/projectctl.py doctor
python tools/projectctl.py preflight
python tools/projectctl.py verify
python tools/projectctl.py verify-contract
python tools/projectctl.py verify-auth-schema
python tools/projectctl.py verify-auth
python tools/projectctl.py verify-security
python tools/projectctl.py verify-data
python tools/projectctl.py verify-ingestion
python tools/projectctl.py verify-ui
python tools/projectctl.py visual
python tools/projectctl.py verify-vertical-slice
python tools/projectctl.py verify-core-features
python tools/projectctl.py verify-parity --env-file .env.example
uv sync --project backend --locked
uv run --project backend pytest
uv run --project backend ruff check backend tools/projectctl.py tests/test_projectctl.py
uv run --project backend mypy backend/src backend/tests
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @pubg-insight/web test:ui
corepack pnpm --filter @pubg-insight/web run typecheck
corepack pnpm --filter @pubg-insight/web run build
corepack pnpm --filter @pubg-insight/web run storybook:build
git diff --check
```

- [ ] **Step 2: Manual security/data/product review**

Confirm:

- all `/me` subject scoping derives only from verified JWT sub;
- no auth-schema read/write from FastAPI;
- no JWT browser persistence;
- account deletion removes Phase 6 app data;
- favorites/history/default/theme cross-user isolation;
- public signed-out analytics remain functional;
- frozen parser/metric semantics unchanged;
- no Phase 7 dense statistics/comparison scope pulled forward;
- existing accepted visual goldens unchanged.

- [ ] **Step 3: Obtain explicit visual/motion acceptance**

Present the Phase 6 production candidate. If rejected, add bounded corrective P6 steps without reopening accepted backend/data work.

- [ ] **Step 4: Terminalize ledger**

Only after all P6 tasks are DONE:

```text
current_task_id: null
current_step_id: null
```

Write final evidence/handoff, checkpoint, then require:

```text
python tools/projectctl.py verify-state
-> CHECKPOINT_MATCH
```

- [ ] **Step 5: Stop**

Do not invent or begin Phase 7. Wait for explicit orchestrator issuance.
