# Phase 5 First Production Vertical Slice Design

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

**Status:** User-approved design for contract issuance
**Date:** 2026-09-12 KST
**Protocol phase:** Phase 5 — First Production Vertical Slice

## 1. Goal

Phase 5 converts the already-verified Phase 4 data foundation into the first complete production-quality user flow:

```text
Player Search
→ Match
→ Weapon
→ Attachment
→ Visual UI
```

The objective is not broad feature coverage. One public, unauthenticated vertical slice must be end-to-end functional, visually/motion accepted, and free of generic placeholder UI.

## 2. Accepted baseline

Phase 0–4 are terminal DONE and immutable unless fresh contradictory evidence proves an acceptance regression.

Phase 5 builds on these frozen baselines:

- Phase 1 parser semantics: `parser_version=1.0.0`.
- Phase 1 metric semantics: `metric_definition_version=1.0.0`.
- Phase 1 `/api/v1` Pydantic → OpenAPI → generated TypeScript contract pipeline.
- Phase 2 PUBG-specific visual language, official weapon/attachment asset registry, canonical 390/1024/1440 viewports, Dark/Light behavior, object-level motion, reduced-motion behavior, and visual regression infrastructure.
- Phase 3 Better Auth/account/security/JWT/JWKS baseline. Public PUBG search remains unauthenticated.
- Phase 4 PubgClient, rate-limit boundary, normalized PostgreSQL `app` persistence, RQ per-match ingestion, deterministic fixtures, `verify-data`, `verify-ingestion`, and Local Fast/Parity runtime.

Phase 5 does not reimplement or redefine any of those subsystems.

## 3. Architecture decision

Use a **bounded read-through player lookup plus asynchronous per-match fan-out**.

### Search flow

```text
browser search
  ↓
GET /api/v1/players/{platform}/{player_name}
  ↓
validate platform/player_name
  ↓
lookup app.players by platform + player_name
  ├─ hit → return persisted identity/state
  └─ miss → exactly one bounded PubgClient.get_player() call
             ↓
             normalize + persist player/match refs
             ↓
             enqueue deterministic RQ match jobs, max 32
             ↓
             return current player state immediately
```

The request path may perform only the bounded player lookup needed to resolve a new public search. It must never synchronously fetch the 32 match/telemetry documents. Match and telemetry work remains Phase 4 RQ-owned asynchronous ingestion.

### Serving flow

```text
app persistence
  ↓
IngestionRepository / Phase 5 read service
  ↓
MatchSample (max 32)
  ↓
frozen weapon_metrics()/attachment_metrics()
  ↓
Pydantic response models + provenance
  ↓
OpenAPI/generated TypeScript
  ↓
openapi-fetch + TanStack Query
  ↓
PUBG object hierarchy UI
```

No raw PUBG JSON shape becomes a public API or React component contract.

## 4. Why this approach

A queue-only search protocol would require a new public search-job resource and additional polling lifecycle before the product can even resolve a nickname. That is unnecessary for the first vertical slice.

A fully synchronous search that downloads up to 32 match and telemetry documents would violate the accepted Phase 4 architecture, duplicate retry behavior, create unacceptable request latency, and discard the already-tested RQ fan-out boundary.

The bounded read-through approach keeps first-use search useful while retaining asynchronous match ingestion.

## 5. Phase 5 public endpoint scope

Phase 5 materializes only the endpoints required for the approved vertical slice:

```text
GET /api/v1/players/{platform}/{player_name}
GET /api/v1/players/{platform}/{player_name}/matches
GET /api/v1/matches/{platform}/{match_id}
GET /api/v1/players/{platform}/{player_name}/weapons
GET /api/v1/players/{platform}/{player_name}/weapons/{weapon_item_id}/attachments
```

These Phase 1 declarations remain explicit `not_implemented` in Phase 5 because they are outside this vertical slice:

```text
GET /api/v1/players/{platform}/{player_name}/seasons/{season_id}
GET /api/v1/players/{platform}/{player_name}/seasons/{season_id}/ranked
GET /api/v1/players/{platform}/{player_name}/lifetime
```

This is intentional scope control, not incomplete implementation.

## 6. Public serving-state model

The product must explicitly represent ingestion/freshness state instead of hiding asynchronous behavior.

Canonical serving states:

```text
pending
partial
ready
stale
```

Meaning:

- `pending`: player is resolved but none or insufficient recent match evidence is ready yet; ingestion jobs may be active.
- `partial`: at least some normalized match evidence is available, while one or more selected recent matches are pending/failed/missing required evidence.
- `ready`: the currently persisted recent-match window is fully usable for the requested response family.
- `stale`: usable persisted data exists but a refresh attempt could not complete because upstream is unavailable/rate-limited or freshness policy requires refresh.

A serving state never fabricates missing evidence. `partial` is a product state, not an error masquerading as `ready`.

## 7. API response families

### Player identity/summary

`PlayerSummaryResponse` exposes only product-facing identity and ingestion context:

- `platform`
- `player_name`
- `state`
- `discovered_match_count`
- `ready_match_count`
- `partial_match_count`
- `updated_at`

The internal PUBG `account_id` may exist in backend domain/service code but is not required in the public player summary response.

### Recent matches

`RecentMatchesResponse` contains at most 32 items in deterministic discovery order. Each `RecentMatchSummary` contains:

- `match_id`
- `state`
- `ended_at` or persisted match timestamp when completion evidence exists
- `placement` for the searched player when known
- no raw telemetry payload

Pending/failed matches do not cause the entire collection to fail.

### Match detail

`MatchDetailResponse` contains product-facing normalized match evidence needed by this slice:

- `match_id`
- `state`
- `ended_at`
- `participants: list[MatchParticipantSummary]` with `player_name`, `placement`, and opaque account identity only when required for frontend correlation
- normalized weapon IDs grouped by participant/account identity so the current player view can correlate its own evidence without exposing raw telemetry events
- provenance/status metadata needed to explain partial evidence

Because the route is match-scoped rather than player-scoped, it must not pretend that one participant is implicitly the searched player. The frontend correlates the active player context with the normalized participant list. It is not a raw telemetry event dump.

### Weapon analytics

`WeaponAnalyticsCollection` contains:

- player identity
- serving state
- `AnalysisProvenance`
- `weapons: list[WeaponAnalytics]`

The endpoint enumerates raw weapon IDs present in the persisted recent sample, then calls the frozen `weapon_metrics(sample, account_id, weapon_item_id)` for each ID. It does not reimplement formulas in SQL, API code, or TypeScript.

### Attachment analytics

`AttachmentAnalyticsCollection` contains:

- player identity
- selected `weapon_item_id`
- serving state
- `AnalysisProvenance`
- `attachments: list[AttachmentAnalytics]`

Attachment IDs are derived only from persisted normalized transitions for the selected weapon. Metrics use frozen `attachment_metrics(...)`. Unknown raw IDs remain valid data.

## 8. Provenance and semantic rules

Every aggregate response preserves the Phase 1 semantics:

- analysis window: maximum recent 32 matches;
- `sample_size`;
- `valid_match_count`;
- `partial_match_count`;
- `window_start` / `window_end`;
- runtime `updated_at`;
- `parser_version=1.0.0`;
- `metric_definition_version=1.0.0`;
- zero denominator → `null`;
- partial evidence remains partial;
- duplicate evidence never double-counts;
- unknown item IDs remain raw IDs;
- placement metrics are descriptive sample statistics, never causal effectiveness claims.

Phase 5 may not “fix” or reinterpret frozen metric formulas. Any desired semantic change is a separate versioned/orchestrator-approved task.

## 9. Search refresh and failure behavior

### Persisted player hit

A persisted player is returned immediately. If the application decides a refresh is needed, it may enqueue/perform the bounded player discovery path without blocking on match telemetry.

### New player

One validated upstream player lookup is allowed. A successful result is normalized and persisted, recent match refs are persisted, and per-match jobs are enqueued.

### Player not found

Return an explicit product not-found response. Do not convert upstream 404 into an empty successful player.

### Rate limited/upstream unavailable

- If usable persisted data exists, return it as `stale` with non-sensitive state metadata.
- If no persisted data exists, return the typed upstream/rate-limit error envelope.
- Do not retry inside the HTTP request beyond Phase 4 boundaries.

### Validation

Reuse the Phase 4 exact platform allowlist and player-name validation. Public routes must not invent a second validation policy.

## 10. Repository/service boundary

Phase 5 adds read-oriented operations around the existing Phase 4 repository rather than bypassing it.

Required repository capabilities include:

```python
load_player_by_name(platform: str, player_name: str) -> PlayerSnapshot | None
load_player_match_refs(platform: str, account_id: str) -> tuple[str, ...]
load_persisted_match(match_id: str) -> PersistedMatch | None
load_match_sample(platform: str, account_id: str, limit: int = 32) -> MatchSample
```

A dedicated Phase 5 service should own player resolution and response assembly. API route functions remain thin HTTP adapters.

No route performs ad-hoc SQL or reads the Better Auth schema.

## 11. Frontend data architecture

The frontend continues the frozen source-of-truth direction:

```text
FastAPI Pydantic
→ generated OpenAPI
→ contracts/generated/api.d.ts
→ apps/web/src/api/*
→ openapi-fetch
→ TanStack Query
→ feature/UI compositions
```

Rules:

- No hand-written duplicate product response interfaces.
- Feature components do not raw-`fetch()` `/api/v1`.
- TanStack Query owns request caching and bounded state refresh.
- Product query keys include platform/player identity and selected weapon/match identifiers.
- Pending ingestion polling is bounded and stops when the response reaches a non-pending stable state; it must not become unbounded high-frequency traffic.
- Auth JWT storage behavior is unchanged; public search does not require signin.

## 12. URL/navigation model

The search entry lives on `/` and results use a shareable canonical route:

```text
/players/{platform}/{encodedPlayerName}
```

The route owns the Player → Match → Weapon → Attachment hierarchy. Match and weapon selection may be represented by URL query/search params when doing so preserves back/forward and shareability without introducing routing complexity.

Minimum requirement: platform + player identity is always shareable and refresh-safe.

## 13. Visual composition

Phase 5 does not redesign the approved visual system.

The current representative fixture UI is converted into real product hierarchy:

1. Search masthead / platform + nickname input.
2. `PlayerIdentityHeader` with real player identity and serving state.
3. Recent-match rail/list with explicit pending/partial indicators.
4. Weapon selection tied to real aggregated weapon IDs.
5. Existing `WeaponAnalyticsScene` / weapon visual stage using official registry assets when a mapping exists.
6. Attachment rail tied to real aggregated attachment IDs.
7. Provenance strip displaying real sample/valid/partial/version context.

Unknown weapon/attachment IDs must render a stable textual UNKNOWN/raw-ID state without substituting AI-generated or fake imagery.

## 14. Motion behavior

Preserve accepted Phase 2 motion semantics:

- weapon selection: localized cross-slide + cross-fade only;
- attachment selection: shared selection motion within compatible geometry;
- provenance expansion: accepted existing motion;
- stage/layout labels remain stable;
- no blanket fade-up, scale entrance, hover lift, or generic dashboard animation;
- reduced motion changes state immediately while preserving all information.

New search/result transitions may use existing project Motion patterns only. New motion primitives require a focused visual/motion proof before adoption.

## 15. Responsive and state matrix

Canonical verification matrix:

```text
390 × dark/light
1024 × dark/light
1440 × dark/light
```

Required deterministic UI states:

- initial search
- validating/error
- player not found
- pending ingestion
- partial data
- ready data
- stale cached data
- unknown weapon ID
- weapon selected
- attachment selected
- no attachment evidence

No horizontal clipping, unreadable metric compression, or placeholder card grid is acceptable.

## 16. Deterministic end-to-end acceptance

The authoritative Phase 5 E2E uses repository-owned deterministic data, not the public PUBG network.

Pipeline:

```text
pinned PUBG fixture transport
→ Phase 4 PubgClient/IngestionService
→ PostgreSQL app schema
→ FastAPI /api/v1 real response
→ generated TypeScript/openapi-fetch
→ browser Player Search
→ recent Match state
→ Weapon selection
→ Attachment selection
→ visual/provenance UI
```

The deterministic E2E must prove:

- new player search resolves through the same production service path with fixture transport;
- match ingestion remains asynchronous/fan-out bounded;
- persisted ready/partial data is served correctly;
- repeated search is idempotent;
- API response and browser state agree on provenance;
- no representative fake analytics remain in production page code.

A live PUBG API key/network smoke is optional diagnostic evidence only.

## 17. Authentication/security boundaries

Public player/search/match/weapon/attachment endpoints remain unauthenticated per PRODUCT.md public scope.

Phase 5 must still preserve Phase 3 security invariants:

- `/api/auth/*` remains Next/Better Auth-owned;
- FastAPI does not read/write `auth` schema;
- no auth token/private material is added to public product responses;
- server-only `PUBG_API_KEY` remains server-only;
- user-controlled platform/player/match/weapon values are validated/encoded before any upstream use;
- errors expose non-sensitive codes/details only.

## 18. Explicit non-goals

Phase 5 does not implement:

- season summary;
- ranked summary;
- lifetime summary;
- favorites/history/default player/account persistence features;
- dense advanced statistics tables/charts;
- population-wide comparison;
- new metric formulas;
- parser/metric version changes;
- new PUBG fixture semantics;
- OCI production deployment;
- Phase 6+ feature expansion.

## 19. Dependency and schema policy

No dependency changes are authorized for Phase 5. Existing FastAPI/Pydantic/SQLAlchemy/OpenAPI/openapi-fetch/TanStack Query/React/Motion/Playwright stack is sufficient.

No database migration is expected for the first vertical slice. If implementation proves a new column/table is truly required, that is a STOP/Exception condition requiring orchestrator review rather than an implicit schema change.

## 20. Exit criterion

Phase 5 becomes terminal DONE only when all are freshly true:

- Player Search → Match → Weapon → Attachment → Visual UI is deterministic end-to-end functional.
- Real `/api/v1` response bodies replace `not_implemented` only for the five approved slice endpoints.
- Season/ranked/lifetime remain explicit and honest `not_implemented`.
- OpenAPI/generated TypeScript is drift-free.
- Phase 4 deterministic data/ingestion gates remain GREEN.
- Auth/security/parity inherited gates remain GREEN.
- 390/1024/1440 × dark/light state matrix is GREEN.
- reduced motion/keyboard/accessibility critical path is GREEN.
- no fake representative analytics remain in production page code.
- final visual/motion review is explicitly accepted.
- all P5 workplan tasks are DONE, current pointers are null, final evidence/handoff/checkpoint exist, and `verify-state = CHECKPOINT_MATCH`.

Do not issue or begin Phase 6 from inside Phase 5.
