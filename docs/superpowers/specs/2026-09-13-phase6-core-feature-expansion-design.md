# Phase 6 Core Feature Expansion Design

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

**Status:** user/orchestrator-issued design for Phase 6
**Date:** 2026-09-13 KST
**Source of truth:** frozen `PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md`, `docs/PRODUCT.md`, accepted Phase 0-5 evidence, repository-owned contracts/tests.

## 1. Goal

Phase 6 expands the accepted Phase 5 production vertical slice without changing its frozen data semantics or visual identity. The phase adds authenticated application persistence for the concrete account-level product features already approved in PRODUCT.md, exposes the remaining frozen weapon/attachment metrics in the primary experience, and makes error/partial/stale recovery production-ready.

The frozen protocol scope is:

```text
Phase 6 — Core Feature Expansion
- remaining weapon/attachment analysis
- account persistence features
- favorites/history
- error/partial states
```

Phase 6 does **not** start Phase 7 dense statistics/advanced comparison, Phase 8 hardening, Phase 9 operations work, or OCI deployment.

## 2. Accepted baseline

Phase 5 is terminal DONE and remains immutable unless fresh contradictory evidence proves a regression. The accepted baseline includes:

- Player Search -> Match -> Weapon -> Attachment -> Visual UI end-to-end;
- five real public `/api/v1` product endpoints;
- three honest `not_implemented` endpoints: season, ranked, lifetime;
- parser/metric versions `1.0.0`;
- Phase 2 PUBG-specific visual/motion direction and existing canonical goldens;
- Better Auth/JWT/JWKS/TOTP/admin/account security baseline;
- PostgreSQL schema ownership: Better Auth owns `auth`; FastAPI/Alembic owns `app`;
- Phase 4 bounded PubgClient/RQ ingestion architecture;
- deterministic fixture-backed E2E and executable data/ingestion/vertical-slice gates.

## 3. Scope decisions

### 3.1 Account persistence included in Phase 6

Phase 6 implements these concrete persisted user features:

1. favorite PUBG players;
2. bounded recent successful player-search history;
3. one optional default PUBG player;
4. persisted theme preference: `system | light | dark`.

These are the concrete PRODUCT.md persistence requirements needed by the current product flow.

Phase 6 deliberately does **not** create a generic JSON settings bucket or speculative settings framework. Saved analysis/comparison is deferred to Phase 7 because it depends on the detailed-statistics/comparison product model.

### 3.2 Public analytics expansion included in Phase 6

No new statistical formulas are introduced. Phase 6 surfaces the full already-frozen weapon/attachment metric set in the primary experience:

Weapon:
- usage match count;
- valid match count;
- usage rate;
- kills;
- damage;
- average placement when used;
- top-10 rate when used;
- provenance/sample context.

Attachment:
- attachment usage match count;
- weapon usage match count;
- attachment usage rate;
- average placement when used;
- top-10 rate when used;
- provenance/sample context.

Every aggregate continues to delegate to frozen `weapon_metrics()` / `attachment_metrics()` and preserves raw unknown IDs.

### 3.3 Explicitly deferred

Phase 6 does not implement:

- season summary;
- ranked summary;
- lifetime summary;
- dense statistics tables/charts;
- advanced comparison;
- saved analysis/comparison persistence;
- population-wide claims;
- new metric formulas or parser behavior;
- new live-PUBG deterministic requirements;
- production deployment/operations.

## 4. Application persistence ownership

All Phase 6 persistence lives in PostgreSQL schema `app` and references Better Auth users only by opaque JWT subject string `auth_subject`.

FastAPI must not read or join Better Auth `auth` tables.

### 4.1 `app.account_preferences`

One row per authenticated subject:

```text
auth_subject           text PK
theme_mode             text NOT NULL, one of system/light/dark
default_platform        nullable text
default_account_id      nullable text
created_at              timestamptz NOT NULL
updated_at              timestamptz NOT NULL
```

When a default player is set, `(default_platform, default_account_id)` must refer to an existing normalized `app.players` identity. Clearing the default sets both columns to NULL.

### 4.2 `app.player_favorites`

```text
auth_subject           text
platform               text
account_id              text
created_at              timestamptz NOT NULL
PRIMARY KEY (auth_subject, platform, account_id)
FOREIGN KEY (platform, account_id) -> app.players(platform, account_id)
```

Favorites store identity keys only. The current player name comes from `app.players`, avoiding stale duplicated profile data.

### 4.3 `app.recent_player_searches`

```text
auth_subject           text
platform               text
account_id              text
last_searched_at        timestamptz NOT NULL
search_count            integer NOT NULL >= 1
PRIMARY KEY (auth_subject, platform, account_id)
FOREIGN KEY (platform, account_id) -> app.players(platform, account_id)
```

Only successful resolved player searches are recorded. Anonymous searches are not recorded. History is bounded to the 20 most-recent distinct players per `auth_subject`; after an upsert, older rows beyond 20 are pruned in the same repository transaction.

No raw failed query text is retained.

## 5. Authenticated FastAPI boundary

Phase 6 adds protected application endpoints under `/api/v1/me/*`. They use the existing FastAPI JWKS verifier and derive `auth_subject` exclusively from verified JWT `sub`.

The subject is never accepted from request JSON/path/query.

### 5.1 Preferences

```text
GET  /api/v1/me/preferences
PUT  /api/v1/me/preferences
```

`GET` returns default values (`theme_mode=system`, no default player) when no row exists.

`PUT` accepts only concrete fields:

```json
{
  "theme_mode": "system|light|dark",
  "default_player": {
    "platform": "steam|kakao|psn|xbox",
    "account_id": "..."
  } | null
}
```

Default player must already exist in `app.players`; nonexistent identities return stable `PLAYER_NOT_FOUND` rather than inventing a row.

### 5.2 Favorites

```text
GET    /api/v1/me/favorites
POST   /api/v1/me/favorites
DELETE /api/v1/me/favorites/{platform}/{account_id}
```

`POST` is idempotent. A duplicate favorite remains one row.

### 5.3 History

```text
GET    /api/v1/me/history
POST   /api/v1/me/history
DELETE /api/v1/me/history
```

`POST` records a successfully resolved existing player and updates recency/count. It is idempotent with respect to row identity while incrementing `search_count`.

The frontend records history after a successful player-resolution response when the user is authenticated. Public search itself stays side-effect-free with respect to account data.

## 6. JWT/browser handling

The browser session source of truth remains the Better Auth HttpOnly cookie.

For protected `/api/v1/me/*` calls:

1. frontend asks same-origin Better Auth `/api/auth/token` for a short-lived service JWT;
2. JWT is held in memory only for the immediate request/query lifecycle;
3. product request sends `Authorization: Bearer <token>`;
4. JWT is never written to localStorage/sessionStorage/indexedDB;
5. 401 causes a bounded auth refresh/retry path at most once, not an unbounded loop.

Raw product API calls remain behind `apps/web/src/api/**`; UI components do not call `/api/v1` directly.

## 7. Frontend product behavior

### 7.1 Favorites

On an authenticated player result view:

- one project-owned favorite control is shown near player identity;
- optimistic-looking animation is allowed only after the mutation returns success; no false optimistic state is required;
- duplicate add is harmless;
- anonymous users see a sign-in affordance rather than a broken protected request.

Favorites appear in a compact player-oriented list on the account surface and optionally on the search entry surface. The list remains object-centric, not a generic card grid.

### 7.2 Recent search history

Authenticated users see up to 20 most-recent successful distinct player searches ordered by `last_searched_at DESC`.

Each row can reopen the canonical `/players/{platform}/{encodedPlayerName}` result route. A clear-history control deletes only that user's app history.

### 7.3 Default player

A user can set or clear one default player from an already-resolved player/favorite. The search entry surface may show a direct “open default player” action, but Phase 6 must not auto-redirect every signed-in user and must not make the default player mandatory.

### 7.4 Theme preference

Authenticated users may persist `system`, `light`, or `dark`. The provider applies the remote preference after session/account preference resolution and falls back to `system` when signed out or unavailable.

No flash-blocking synchronous network dependency is introduced into first paint. Existing accessibility and reduced-motion behavior remain unchanged.

## 8. Remaining weapon/attachment primary analysis

Phase 5 already serves all frozen metrics, but the production UI may not expose every field. Phase 6 completes the low-density primary analysis without creating the Phase 7 dense layer.

### Weapon analysis presentation

For the selected weapon, expose:

- usage match count / valid match count;
- usage rate;
- kills;
- damage;
- average placement when used;
- top-10 rate when used;
- sample/provenance summary.

### Attachment analysis presentation

For the selected attachment, expose:

- attachment usage match count / weapon usage match count;
- attachment usage rate;
- average placement when used;
- top-10 rate when used;
- sample/provenance summary.

Known items retain official PUBG imagery and project registry labels. Unknown item IDs remain visible as raw IDs with `UNKNOWN` text and no fabricated image.

No new chart or high-density table is added in Phase 6.

## 9. Error / partial / stale UX contract

Phase 6 makes all core product states actionable and distinct.

### Required states

- validation error;
- player not found;
- upstream rate limited;
- upstream temporarily unavailable;
- pending ingestion;
- partial analytics;
- stale cached analytics;
- empty weapon evidence;
- empty attachment evidence;
- authenticated persistence unavailable;
- unauthorized/expired service JWT for account actions.

### Recovery behavior

- validation: keep entered form values and focus/associate field error;
- not found: return to editable search without fake suggestions;
- rate limit: show non-sensitive retry guidance; do not display fake countdown unless real retry-after is available;
- upstream unavailable: allow explicit retry; if stale data exists, keep it visible with stale label;
- pending/partial: preserve the accepted bounded polling policy from Phase 5;
- account write failure: keep public analytics usable and show account-action-local error;
- 401 on protected app API: refresh service JWT once, then require sign-in if still unauthorized.

No blanket page error replaces usable stale/partial data.

## 10. Data and security invariants

- `auth_subject` is opaque and comes only from verified JWT `sub`.
- FastAPI/Alembic write only schema `app`.
- No password/OAuth/session/private JWT signing material enters app persistence.
- Favorites/history/preferences are isolated by `auth_subject` in every repository query and mutation.
- Cross-user reads/writes are impossible through request-supplied subject values because none are accepted.
- Account deletion Phase 3 cleanup boundary must be extended so deleting an account removes Phase 6 `app` persistence for that `auth_subject`.
- Public analytics remain usable while signed out.
- No client-side secret/JWT persistence.
- No new dependency is required.

## 11. Migration policy

Unlike Phase 5, Phase 6 explicitly authorizes **one additive Alembic app-schema migration** for the three tables above.

Allowed:

- create `app.account_preferences`;
- create `app.player_favorites`;
- create `app.recent_player_searches`;
- required PK/FK/check constraints and indexes supporting actual Phase 6 query patterns.

Forbidden:

- reset/recreate database;
- alter Better Auth `auth` schema;
- destructive changes to Phase 4 normalized ingestion tables;
- speculative unrelated indexes/tables.

Migration must be forward-only, reproducible on existing Local Fast/Parity data, and idempotent at Alembic-head level.

## 12. Verification strategy

Phase 6 is RED-first and deterministic.

Required layers:

1. model/migration contract tests;
2. real PostgreSQL repository integration for cross-user isolation, favorites/history/preferences, history prune-to-20;
3. JWT-protected route tests proving subject comes from verified principal;
4. generated OpenAPI/TypeScript drift check;
5. frontend API/query tests proving JWT memory-only behavior and no raw `/api/v1` feature fetch;
6. product UI state tests for account persistence and error/partial states;
7. deterministic browser E2E for signup/signin -> player search -> history/favorite/default/theme -> reload -> persistence;
8. visual tests for new account/core-feature states while preserving existing Phase 2/5 goldens;
9. executable `python tools/projectctl.py verify-core-features` gate;
10. full inherited regression and Local Parity.

The deterministic gate requires no live PUBG API/network.

## 13. Phase 6 task decomposition

1. `P6-01-core-contract-baseline` — fresh inherited baseline, freeze Phase 6 contracts/schema/API paths.
2. `P6-02-account-persistence-schema` — additive `app` migration/models/repository and deletion cleanup integration.
3. `P6-03-account-persistence-api` — JWT-protected `/api/v1/me/preferences|favorites|history` contract/service/routes.
4. `P6-04-frontend-account-data-boundary` — generated types, ephemeral JWT product client, TanStack Query mutations/queries.
5. `P6-05-favorites-history-default-theme-ui` — production account/search/player integration for persisted features.
6. `P6-06-weapon-attachment-core-expansion` — expose all frozen primary weapon/attachment metrics without new formulas/dense tables.
7. `P6-07-error-partial-state-expansion` — complete actionable validation/not-found/rate-limit/upstream/pending/partial/stale/account-error UX.
8. `P6-08-deterministic-core-e2e-gates` — deterministic E2E, separate Phase 6 visual suite, `verify-core-features`, parity proof.
9. `P6-09-phase6-acceptance` — full fresh acceptance, visual/motion review, terminal handoff.

## 14. Exit criterion

Phase 6 is terminal DONE only when all are true:

- favorites, recent history, default player, and theme preference persist per authenticated user and remain cross-user isolated;
- account deletion cleans Phase 6 app persistence;
- all protected app APIs require valid Better Auth service JWT and derive subject only from verified `sub`;
- public signed-out analytics remain functional;
- all frozen weapon/attachment metrics are exposed in the primary product experience without new formulas;
- required error/pending/partial/stale states are distinct and actionable;
- deterministic browser E2E proves persistence across reload/signout-signin where applicable;
- `verify-core-features` and all inherited gates are fresh GREEN;
- new Phase 6 visual/motion artifacts are accepted;
- every P6 task is DONE, pointers are null, final checkpoint is `CHECKPOINT_MATCH`;
- Phase 7 has not been started or invented inside Phase 6.
