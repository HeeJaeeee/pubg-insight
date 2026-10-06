# ADR 0002 — Materialize Season, Ranked, and Lifetime summary contracts

**Status:** Accepted by explicit user authorization
**Date:** 2026-09-20
**Protocol path:** Exception Protocol -> Architecture/Data/UI contract impact -> ADR

## Context

Phase 11 PRD acceptance found a frozen-contract contradiction.

`docs/PRODUCT.md` requires public Season, Ranked, and Lifetime summaries where the upstream PUBG API supports them, but the three already-reserved FastAPI routes still return `NotImplementedEnvelope`.

Fresh evidence confirms that official PUBG API documentation supports:

- player season stats: `/shards/{platform}/players/{playerId}/seasons/{seasonId}`;
- ranked stats: the same path with `/ranked`;
- lifetime stats: the season path with `lifetime` as the season ID;
- a seasons collection with `isCurrentSeason` metadata.

Phase 1 already pinned the official `season`, `gameModeStats`, and `rankedGameModeStats` schemas and repository fixtures contain representative player-season/ranked shapes.

Leaving these routes as `NotImplementedEnvelope` is therefore inconsistent with the frozen PRODUCT contract.

The user explicitly authorized the bounded contract-change exception on 2026-09-20.

## Decision

Replace only the three existing `NotImplementedEnvelope` route contracts with truthful typed summary contracts.

No new public endpoint family is added.

### Season route

`GET /api/v1/players/{platform}/{player_name}/seasons/{season_id}`

Returns `SeasonSummaryResponse`.

The path accepts either:

- an upstream PUBG season ID; or
- the project convenience alias `current`, resolved server-side from the official seasons collection.

### Ranked route

`GET /api/v1/players/{platform}/{player_name}/seasons/{season_id}/ranked`

Returns `RankedSummaryResponse`.

The same `current` alias is supported.

### Lifetime route

`GET /api/v1/players/{platform}/{player_name}/lifetime`

Returns `LifetimeSummaryResponse` and queries upstream with the season ID `lifetime`.

### Normalized public fields

Season/Lifetime game-mode summaries expose only a bounded subset of official aggregate fields:

- game mode
- rounds played
- wins
- losses
- top 10s
- kills
- assists
- damage dealt
- headshot kills
- longest kill
- revives
- time survived
- walk distance
- ride distance
- swim distance

Ranked game-mode summaries expose only bounded official ranked fields represented by the pinned schema/evidence:

- game mode
- matches played
- rounds played
- wins
- top 10s
- kills
- deaths
- assists
- current rank point
- best rank point
- rank
- rank tier
- tier

Missing upstream values remain `null`; they are never fabricated as zero.

## Data-flow boundary

```text
nickname
  -> persisted player identity or bounded PUBG player lookup
  -> account_id
  -> PUBG season/ranked/lifetime endpoint
  -> project-owned normalization
  -> typed Pydantic response
  -> generated OpenAPI / TypeScript
  -> openapi-fetch / TanStack Query
  -> project-owned UI
```

Raw upstream JSON remains outside the frontend/UI contract.

No PostgreSQL schema change is required because these are bounded upstream summaries, not new authoritative persisted entities.

## User-facing current-season resolution

The project does not require users to know PUBG internal season IDs.

The already-existing `{season_id}` route accepts `current`; the backend resolves it from the official seasons collection and returns the actual season ID in the typed response.

This does not create a fourth public product endpoint.

## Consequences

Permitted by this ADR:

- Pydantic response-model changes for the three routes;
- PubgClient methods required to read seasons/player-season/ranked/lifetime;
- bounded normalization/service logic;
- generated OpenAPI and generated TypeScript updates;
- `docs/API_CONTRACT.md` reconciliation;
- frontend query/UI integration for these summaries;
- deterministic tests and test transport changes that consume existing fixtures read-only.

Still prohibited:

- dependency or lockfile changes;
- migrations or database ownership changes;
- fixture-file mutation;
- parser/metric-definition version changes;
- unrelated endpoint or product-scope expansion;
- raw PUBG payload exposure to React;
- visual golden updates merely to obtain GREEN.

## Compatibility

This is a deliberate accepted contract amendment to endpoints that previously advertised `not_implemented`. It does not rename or remove the endpoint paths.

Clients that treated these endpoints as permanently returning `NotImplementedEnvelope` must regenerate from the accepted OpenAPI contract.

## Verification

The amendment requires:

1. TDD RED against current `NotImplementedEnvelope` behavior;
2. deterministic upstream-client and normalization tests;
3. backend route/service tests;
4. generated OpenAPI/TypeScript drift GREEN;
5. frontend typed query/UI tests;
6. deterministic E2E for current Season, Ranked, and Lifetime;
7. P11-01 PRD acceptance re-run before advancing to P11-02.
