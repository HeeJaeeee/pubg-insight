# PUBG Insight API Contract Baseline

**Status:** Phase 1 frozen initial `/api/v1` contract inventory and Pydantic/OpenAPI/generated-TypeScript source of truth.

## Current inventory — 2026-11-05

The ownership and generated-contract rules remain binding. The Phase 7 table and abbreviated model descriptions later in this document are historical snapshots, not the complete current API. Current `contracts/openapi.json` has **43 product operations plus two health operations**. Exact fields, query constraints and response models come from `backend/src/pubg_insight/api/contract.py` and generated OpenAPI, not a second handwritten schema in this document. See [CURRENT_STATUS.md](CURRENT_STATUS.md) for release/verification limits.

| Endpoint below `/api/v1` | Methods | Access / behavior |
|---|---|---|
| `/players/{platform}/{player_name}` | GET | Public identity/ingestion summary |
| `/players/{platform}/{player_name}/seasons/{season_id}` | GET | Public official season summary; `current` alias |
| `/players/{platform}/{player_name}/seasons/{season_id}/ranked` | GET | Public official ranked summary; `current` alias |
| `/players/{platform}/{player_name}/lifetime` | GET | Public official lifetime summary |
| `/players/{platform}/{player_name}/matches` | GET | Public recent/stored per-mode match list, progress and sample context |
| `/players/{platform}/{player_name}/refresh` | GET, POST | Public cooldown status / queue manual refresh; never cached |
| `/matches/{platform}/{match_id}` | GET | Public match detail |
| `/matches/{platform}/{match_id}/combat` | GET | Public spatial combat detail |
| `/matches/{platform}/{match_id}/replay` | GET | Public player routes, fights and zones |
| `/players/{platform}/{player_name}/combat` | GET | Public recent-sample combat aggregate |
| `/players/{platform}/{player_name}/mastery` | GET | Public weapon/survival mastery |
| `/leaderboards/{shard}/{game_mode}` | GET | Public regional ranked board |
| `/players/{platform}/{player_name}/weapons` | GET | Public weapon analytics |
| `/players/{platform}/{player_name}/weapons/{weapon_item_id}/attachments` | GET | Public attachment analytics |
| `/me/preferences` | GET, PUT | JWT owner preferences/default player |
| `/me/favorites` | GET, POST | JWT owner favorites |
| `/me/favorites/{platform}/{account_id}` | DELETE | JWT owner removal |
| `/me/history` | GET, POST, DELETE | JWT owner search history |
| `/me/account-data` | DELETE | JWT owner application-data purge |
| `/me/archive` | GET | JWT owner tracked players and stored-match status |
| `/me/rank-history` | GET | JWT owner tracked-player ranked snapshots |
| `/me/comparisons` | GET, POST | JWT owner saved recipes; metrics are not copied |
| `/me/comparisons/{comparison_id}` | PATCH, DELETE | JWT owner rename/removal |
| `/notices` | GET | Public published notices |
| `/admin/notices` | GET, POST | Admin + enabled 2FA list/create |
| `/admin/notices/{notice_id}` | PATCH, DELETE | Admin + enabled 2FA update/delete |
| `/maintenance` | GET | Public maintenance state (always reachable) |
| `/admin/maintenance` | GET, PUT, DELETE | Admin + enabled 2FA: read, turn on (message, end time, expiry), turn off. While on, every other `/api/v1` request needs an admin bearer token, else 503 `MAINTENANCE_MODE` (ADR 0011) |
| `/admin/pubg-usage` | GET | Admin + enabled 2FA usage and effective budget |
| `/admin/pubg-usage/limit` | PUT | Admin + enabled 2FA budget override/clear |
| `/maps` | GET | Public bounded map sample inventory |
| `/maps/{map_name}` | GET | Public landing/death distribution, distances/top weapons |
| `/weapons/ranking` | GET | Public background-computed collected-match weapon ranking |
| `/patch-notes` | GET | Public published structured official patch changes |
| `/admin/patch-notes` | GET | Admin + enabled 2FA review inventory |
| `/admin/patch-notes/{news_id}/approve` | POST | Admin + enabled 2FA approval |

`GET /health/live` and `GET /health/ready` are outside the product prefix. Readiness verifies PostgreSQL/Redis, not upstream PUBG availability or analytics completeness. Better Auth `/api/auth/*`, Next account-coordination `/api/account/*`, and generated image `/api/og/{parts|map|compare|match}` routes are owned by Next.js and are not included in this FastAPI inventory.

Source registration: `backend/src/pubg_insight/api/app.py` and its product/account/comparison/notice/usage/map/weapon/patch routers. Extensions include `38f1e95` (spatial v3/death times), `d7bce49` (patch API), `64e0894` (maps), `af90a8c` (archive/rank history), and `737a756` (weapon ranking); features already in the recovered `5f00ad6` baseline are not inferred to originate in that recovery commit.

### Current admission, refresh and unavailable-data behavior

- Redis fixed-window admission is per trusted client IP: general 120/minute, player-summary 30/minute, refresh POST 6/minute (`security.py`). Over-limit returns 429 `API_RATE_LIMITED` with `Retry-After`; unavailable admission control returns 503 `ABUSE_CONTROL_UNAVAILABLE`. Parity/production require Apache's trusted `X-Real-IP`; arbitrary forwarded chains are not trusted.
- Manual refresh also has a per-player cooldown shared across callers, default 120 seconds (`settings.py`, `serving/refresh.py`). A refresh queues discovery/summary work; it does not make upstream calls on the request path. GET cooldown status is an ordinary admission read.
- Upstream metered-call budgeting is separate: API and workers share a Redis budget, with effective limit from administrator override, then observed PUBG header, then configured default 10/minute. The default interactive reserve is 3; match-document/telemetry reads are counted separately from PUBG's metered requests (`pubg/budget.py`).
- Privacy-protected player lookup returns 403 `PLAYER_PRIVACY_PROTECTED` (`097345b`), not an internal 500. Upstream/network failures are distinct from player-not-found. An empty leaderboard is not proof of maintenance or preseason; empty boards cache 5 minutes instead of the normal 30. No `is_offseason` response field has been added (P18 §12b).
- Original weapon parser/metric provenance stays `1.0.0`/`1.0.0`; separate spatial `telemetry_version=3` and compatibility with v2 are described in [DATA_DEFINITIONS.md](DATA_DEFINITIONS.md). Current screen theme uses browser storage; persisted account `theme_mode` remains a separate API capability.

## Source-of-truth direction

```text
FastAPI Pydantic schemas
  -> generated OpenAPI (`contracts/openapi.json`) via `python tools/projectctl.py generate-contract`
  -> openapi-typescript (pinned 7.13.0)
  -> generated TypeScript (`contracts/generated/`)
  -> openapi-fetch boundary (`apps/web/src/api/`)
  -> TanStack Query
```

Rules:
- Frontend product response interfaces are not hand-maintained duplicates.
- React feature components do not call raw product `fetch()` directly.
- Generated contract drift is a failing gate (`python tools/projectctl.py verify-contract`).
- Breaking product REST changes require accepted ADR or a versioned endpoint.

## Routing ownership
- `/api/auth/*`: Next.js / Better Auth (account management lives here exclusively).
- `/api/v1/*`: FastAPI (product analytics API).
- `/*`: Next.js UI.

## Historical `/api/v1` inventory (Phase 7 Detailed Statistics)

Phase 5 materialized real response contracts for the five vertical slice endpoints. Phase 11 ADR 0002 replaces the previously reserved Season, Ranked, and Lifetime `not_implemented` declarations with truthful typed summary contracts backed by official PUBG season/player-season/ranked/lifetime responses.

Phase 6 introduced authenticated `/api/v1/me/*` account persistence endpoints protected by Better Auth service JWTs with ownership derived exclusively from verified JWT `sub`.

Phase 7 keeps dense public analytics on the existing player/match/weapon/attachment responses and adds only bounded authenticated saved-comparison recipe persistence. Metric values/provenance are never copied into saved-comparison rows.

| Endpoint | Method | Purpose | Auth | Contract Models |
|---|---|---|---|---|
| `/api/v1/players/{platform}/{player_name}` | GET | Player lookup/summary | Public | `PlayerSummaryResponse` |
| `/api/v1/players/{platform}/{player_name}/seasons/{season_id}` | GET | Season summary (`season_id=current` resolves the upstream current season) | Public | `SeasonSummaryResponse` |
| `/api/v1/players/{platform}/{player_name}/seasons/{season_id}/ranked` | GET | Ranked summary (`season_id=current` resolves the upstream current season) | Public | `RankedSummaryResponse` |
| `/api/v1/players/{platform}/{player_name}/lifetime` | GET | Lifetime summary (`lifetime` upstream season ID) | Public | `LifetimeSummaryResponse` |
| `/api/v1/players/{platform}/{player_name}/matches` | GET | Recent match collection (32-match window) | Public | `RecentMatchesResponse` |
| `/api/v1/matches/{platform}/{match_id}` | GET | Match detail | Public | `MatchDetailResponse` |
| `/api/v1/players/{platform}/{player_name}/weapons` | GET | Weapon analytics | Public | `WeaponAnalyticsCollection` |
| `/api/v1/players/{platform}/{player_name}/weapons/{weapon_item_id}/attachments` | GET | Attachment analytics for a weapon | Public | `AttachmentAnalyticsCollection` |
| `/api/v1/me/preferences` | GET | Get account preferences (theme, default player) | JWT Bearer | `AccountPreferencesResponse` |
| `/api/v1/me/preferences` | PUT | Update account preferences | JWT Bearer | `UpdatePreferencesRequest` -> `AccountPreferencesResponse` |
| `/api/v1/me/favorites` | GET | List saved favorite players | JWT Bearer | `FavoritePlayersResponse` |
| `/api/v1/me/favorites` | POST | Add player to favorites (idempotent) | JWT Bearer | `AddFavoriteRequest` -> `FavoritePlayerItem` |
| `/api/v1/me/favorites/{platform}/{account_id}` | DELETE | Remove player from favorites | JWT Bearer | `AccountOperationStatus` |
| `/api/v1/me/history` | GET | List recent search history (max 20) | JWT Bearer | `RecentPlayerSearchesResponse` |
| `/api/v1/me/history` | POST | Record resolved player search in history | JWT Bearer | `RecordSearchRequest` -> `RecentPlayerSearchItem` |
| `/api/v1/me/history` | DELETE | Clear user's search history | JWT Bearer | `AccountOperationStatus` |
| `/api/v1/me/account-data` | DELETE | Delete all account persistence data, including saved comparisons | JWT Bearer | `AccountOperationStatus` |
| `/api/v1/me/comparisons` | GET | List saved comparison recipes for the authenticated owner | JWT Bearer | `SavedComparisonsResponse` |
| `/api/v1/me/comparisons` | POST | Save a bounded weapon/attachment comparison recipe | JWT Bearer | `CreateSavedComparisonRequest` -> `SavedComparisonItem` |
| `/api/v1/me/comparisons/{comparison_id}` | PATCH | Rename one owner-scoped saved comparison | JWT Bearer | `UpdateSavedComparisonRequest` -> `SavedComparisonItem` |
| `/api/v1/me/comparisons/{comparison_id}` | DELETE | Delete one owner-scoped saved comparison | JWT Bearer | `AccountOperationStatus` |

At the Phase 7 inventory date, the public inventory excluded tournaments, clans, samples, mastery, leaderboards and status. Mastery and leaderboards were subsequently implemented and are included in the current inventory above. Better Auth endpoints remain owned exclusively by Next.js under `/api/auth/*`.

## Historical response-model summary (canonical definitions remain Pydantic)

- `ServingState`: `Literal["pending", "partial", "ready", "stale"]` — explicit closed lifecycle state for asynchronous ingestion/freshness.
- `ProductErrorEnvelope`: `code`, `message`, optional `state`, optional `details` — stable, non-sensitive product error envelope.
- `PlayerSummaryResponse`: `platform`, optional `account_id`, `player_name`, `state`, `discovered_match_count`, `ready_match_count`, `partial_match_count`, `updated_at`.
- `RecentMatchSummary`: `match_id`, `state`, `ended_at` (nullable), `placement` (nullable).
- `RecentMatchesResponse`: `platform`, `player_name`, `state`, `matches: list[RecentMatchSummary]`.
- `ParticipantWeaponSummary`: `weapon_item_id`, `kills`, `damage`.
- `MatchParticipantSummary`: `account_id`, `player_name`, `placement` (nullable), `weapons: list[ParticipantWeaponSummary]`.
- `MatchDetailResponse`: `platform`, `match_id`, `state`, `ended_at` (nullable), `participants: list[MatchParticipantSummary]`, optional `provenance`.
- `WeaponAnalyticsCollection`: `platform`, `player_name`, `state`, `provenance: AnalysisProvenance`, `weapons: list[WeaponAnalytics]`.
- `AttachmentAnalyticsCollection`: `platform`, `player_name`, `weapon_item_id`, `state`, `provenance: AnalysisProvenance`, `attachments: list[AttachmentAnalytics]`.
- `AnalysisProvenance`: `sample_size`, `valid_match_count`, `partial_match_count`, `window_start`, `window_end`, `updated_at`, `parser_version`, `metric_definition_version`.
- `WeaponAnalytics`: provenance + `weapon_item_id` (raw upstream ID retained), `valid_match_count`, `usage_match_count`, `usage_rate` (nullable on zero denominator), `kills`, `damage`, `average_placement_when_used` (nullable, descriptive), `top10_rate_when_used` (nullable, descriptive).
- `AttachmentAnalytics`: provenance + `weapon_item_id`, `attachment_item_id`, `attachment_usage_match_count`, `weapon_usage_match_count`, `attachment_usage_rate` (nullable), `average_placement_when_used` (nullable), `top10_rate_when_used` (nullable).
- `SeasonGameModeSummary`: bounded normalized official season aggregate fields per game mode; absent upstream fields remain null rather than being fabricated.
- `RankedGameModeSummary`: bounded normalized official ranked aggregate fields per game mode; absent upstream fields remain null.
- `SeasonSummaryResponse`: `platform`, `account_id`, `player_name`, resolved `season_id`, `game_modes: list[SeasonGameModeSummary]`.
- `RankedSummaryResponse`: `platform`, `account_id`, `player_name`, resolved `season_id`, `game_modes: list[RankedGameModeSummary]`.
- `LifetimeSummaryResponse`: `platform`, `account_id`, `player_name`, `season_id="lifetime"`, `game_modes: list[SeasonGameModeSummary]`.
- `NotImplementedEnvelope`: retained only as a generic legacy contract type; the approved Season/Ranked/Lifetime routes no longer use it after ADR 0002.
- `ThemeModeLiteral`: `Literal["system", "light", "dark"]` — persisted theme preference.
- `DefaultPlayerInfo`: `platform`, `account_id`, optional `player_name` — optional default PUBG player identity.
- `AccountPreferencesResponse`: `theme_mode`, optional `default_player`.
- `UpdatePreferencesRequest`: `theme_mode`, optional `default_player` (no `auth_subject` accepted).
- `FavoritePlayerItem`: `platform`, `account_id`, optional `player_name`, optional `created_at`.
- `FavoritePlayersResponse`: `items: list[FavoritePlayerItem]`.
- `AddFavoriteRequest`: `platform`, `account_id` (no `auth_subject` accepted).
- `RecentPlayerSearchItem`: `platform`, `account_id`, optional `player_name`, optional `last_searched_at`, `search_count`.
- `RecentPlayerSearchesResponse`: `items: list[RecentPlayerSearchItem]`.
- `RecordSearchRequest`: `platform`, `account_id` (no `auth_subject` accepted).
- `AccountOperationStatus`: `status`, optional `count`.
- `CreateSavedComparisonRequest`: `title`, `comparison_kind` (`weapon|attachment`), `platform`, `account_id`, optional `parent_weapon_item_id`, and ordered `item_ids[2..4]`; extra fields including `auth_subject` are rejected.
- `UpdateSavedComparisonRequest`: bounded non-empty `title` only; extra fields including `auth_subject` are rejected.
- `SavedComparisonItem`: `comparison_id`, `title`, `comparison_kind`, player identity, optional `parent_weapon_item_id`, ordered raw `item_ids`, and created/updated timestamps. It contains no copied analytics metric values or provenance snapshot.
- `SavedComparisonsResponse`: bounded owner-scoped `items: list[SavedComparisonItem]`.

## Authentication for FastAPI
Protected account persistence endpoints accept a short-lived Better Auth service JWT in the `Authorization: Bearer <token>` header.
FastAPI verifies JWKS signature (`alg=EdDSA`) plus `iss`, `aud`, `exp`, `sub`, and `kid` claims.
The application subject (`auth_subject`) is derived exclusively from verified JWT `sub`. Request bodies, path parameters, and query parameters never accept `auth_subject`.
Saved-comparison lookup, rename, and delete are owner-scoped by that subject; another owner's comparison ID has the same `SAVED_COMPARISON_NOT_FOUND` response as an absent ID.

FastAPI does not share Better Auth signing private material and does not read the auth database as an authentication shortcut.


## Error/state contract principles
Product APIs must distinguish at least:
- validation failure
- unauthorized/forbidden
- not found
- upstream PUBG failure/rate limiting
- partial result
- stale/cached result metadata where relevant
- internal failure with non-sensitive error code
- `not_implemented` (pre-feature Phase 1 contract surfaces)

Account-enumeration-sensitive auth responses are owned by Better Auth/web policy and remain generic where required.

## Historical Phase 2+ deliverables
- Fixture-backed real response bodies for the initial endpoint inventory as ingestion lands.
- Contract drift test extension to cover new schemas.
- Deterministic fixture-backed contract examples per endpoint.
