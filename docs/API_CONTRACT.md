# PUBG Insight API Contract Baseline

**Status:** Phase 1 frozen initial `/api/v1` contract inventory and Pydantic/OpenAPI/generated-TypeScript source of truth.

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

## `/api/v1` endpoint inventory (Phase 7 Detailed Statistics)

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

Public inventory excludes: Better Auth auth endpoints (owned by `/api/auth/*` via Next.js), tournaments, clans, samples, mastery, leaderboards, status — out of approved product scope.

## Contract response models (canonical Pydantic)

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

## Phase 2+ deliverables
- Fixture-backed real response bodies for the initial endpoint inventory as ingestion lands.
- Contract drift test extension to cover new schemas.
- Deterministic fixture-backed contract examples per endpoint.
