# Phase 7 Detailed Statistics and Advanced Comparison Design

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

**Status:** user/orchestrator-issued Phase 7 design
**Date:** 2026-09-13 KST
**Task contract:** `P7-advanced-comparison-analysis`
**Source of truth:** `PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md`, `docs/PRODUCT.md`, frozen Phase 1 data/API contracts, accepted Phase 2/5/6 UI and runtime evidence.

## 1. Goal

Phase 7 adds the product's deliberately separate **Dense Statistics Layer** and a bounded advanced-comparison experience without changing the frozen analytics semantics.

The protocol scope is exactly:

```text
Phase 7 — Detailed Statistics Layer
- dense table/chart
- sample/provenance
- advanced comparison
```

The primary experience remains the accepted low-density Player -> Match -> Weapon -> Attachment flow. Phase 7 is an explicit deeper view for users who want compact scanning and comparison.

Phase 7 does **not** change parser behavior, metric formulas, match eligibility, telemetry normalization, canonical fixtures, authentication ownership, dependencies, or the accepted Phase 2/5/6 visual language.

## 2. Accepted baseline

Fresh `P7-01-01` evidence proves the inherited baseline is GREEN:

- parser/metric versions remain `1.0.0`;
- public Player/Recent Matches/Weapon/Attachment APIs are real and generated through Pydantic -> OpenAPI -> TypeScript;
- weapon analytics already expose usage count, valid count, usage rate, kills, damage, average placement, Top 10 rate, and full provenance;
- attachment analytics already expose attachment/weapon usage counts, usage rate, average placement, Top 10 rate, and full provenance;
- recent matches already expose match id, serving state, `ended_at`, and player placement;
- Phase 6 account persistence/JWT-sub isolation/deletion cleanup is accepted;
- public analytics remain usable signed out;
- inherited contract/auth/security/data/ingestion/UI/visual/parity/E2E gates are fresh GREEN.

This means Phase 7 must **reuse** the existing public analytics boundary rather than inventing a parallel detailed-statistics backend.

## 3. Product decisions

### 3.1 Dense Statistics is a separate route, not a replacement screen

Canonical route:

```text
/players/{platform}/{playerName}/statistics
```

The accepted player result route keeps its current primary hierarchy. It gains one explicit action:

```text
상세 통계
```

The dense route provides the inverse navigation action:

```text
기본 분석으로 돌아가기
```

No automatic redirect into the dense layer is allowed.

### 3.2 Public dense statistics reuse existing generated API responses

No new public analytics endpoint is required for the Phase 7 v1 dense layer.

The dense route composes these existing generated boundaries:

```text
GET /api/v1/players/{platform}/{player_name}
GET /api/v1/players/{platform}/{player_name}/matches
GET /api/v1/players/{platform}/{player_name}/weapons
GET /api/v1/players/{platform}/{player_name}/weapons/{weapon_item_id}/attachments
```

Reason:

- recent placement trend is already representable from `RecentMatchSummary.ended_at` + `.placement`;
- the weapon dense table already has every frozen weapon metric plus provenance;
- the attachment dense table already has every frozen attachment metric plus provenance;
- adding a duplicate `DetailedStatisticsResponse` would duplicate contract shape, increase drift risk, and provide no new product data.

Frontend code may create **derived view models/selectors** from generated response types. It must not hand-maintain duplicate REST response interfaces.

### 3.3 Dense information architecture

The dense route has four ordered regions.

#### A. Player + analysis context

Always visible at the top:

- player identity and platform;
- serving state;
- sample size;
- valid match count;
- partial match count;
- window start / window end;
- updated time;
- parser version;
- metric-definition version.

Copy must state that this is the player's recent sample, not population-wide PUBG statistics.

#### B. Recent placement trend chart

A compact chart plots each available recent match placement against match time/order.

Rules:

- source fields are only `ended_at` and `placement` from the existing recent-match response;
- no smoothing, percentile, ranking model, trend score, or inferred performance index is introduced;
- missing placement remains missing and is not converted to zero;
- chart points use match time when available and stable response order as fallback display order;
- the chart has an accessible tabular/text equivalent so information is not visual-only;
- native SVG/CSS/HTML is used; no chart dependency is added.

This chart is a visualization of frozen/raw served values, not a new analytics formula.

#### C. Weapon dense table

One row per served `WeaponAnalytics` item.

Columns:

1. weapon identity/display name; raw ID remains available;
2. usage matches;
3. valid matches;
4. usage rate;
5. kills;
6. damage;
7. average placement when used;
8. Top 10 rate when used;
9. evidence/provenance state.

Null metrics display as an explicit unavailable marker, never `0`.
Unknown item IDs display raw ID + `UNKNOWN`, never a substitute image.

Default presentation order is `usage_match_count` descending, then raw weapon ID ascending as a deterministic tie-break. This is a display sort only; it is not a new product metric.

Selecting a row sets the weapon context for attachment statistics. It does not navigate away from the dense route.

#### D. Attachment dense table

Only the **currently selected weapon** fetches attachment analytics. Phase 7 must not issue one attachment request per weapon just to fill the dense page.

Columns:

1. attachment identity/display name; raw ID remains available;
2. attachment usage matches;
3. weapon usage matches;
4. attachment usage rate;
5. average placement when used;
6. Top 10 rate when used;
7. evidence/provenance state.

Unknown/null/partial behavior matches the weapon table.

## 4. Advanced comparison model

### 4.1 Compatibility rule

Phase 7 v1 compares **like with like inside one player's current recent-32 analysis context**.

Supported comparison families:

```text
weapon comparison
  same platform
  same player
  2..4 WeaponAnalytics operands

attachment comparison
  same platform
  same player
  same parent weapon
  2..4 AttachmentAnalytics operands
```

Prohibited/incompatible in v1:

- weapon vs attachment;
- attachments from different parent weapons;
- mixing different players;
- mixing different platforms;
- season/ranked/lifetime comparisons;
- population-wide leaderboard/ranking claims;
- comparing derived values whose metric-definition version differs.

Cross-player comparison is intentionally deferred. The frozen protocol says “advanced comparison” but does not define cross-player normalization or equivalence semantics. Adding that without a separate approved model would silently invent product/data meaning.

### 4.2 Comparison presentation

Each dense table row exposes the concrete action:

```text
비교에 추가
```

Selection rules:

- first selected row fixes the comparison family/context;
- incompatible rows cannot be silently mixed;
- selecting a fifth operand is rejected with a clear state message rather than dropping an existing selection;
- deselection is always available;
- comparison can be cleared without affecting analytics queries.

The comparison surface is a compact matrix, not a generic KPI-card grid.

Weapon matrix fields:

- usage matches / valid matches;
- usage rate;
- kills;
- damage;
- average placement when used;
- Top 10 rate when used.

Attachment matrix fields:

- attachment usage matches / weapon usage matches;
- attachment usage rate;
- average placement when used;
- Top 10 rate when used.

No “winner”, composite score, weighted score, recommendation, causal effectiveness label, or population rank is computed.

### 4.3 Provenance in comparison

Comparison never hides denominator differences.

The comparison surface must show:

- current sample/window context;
- valid/partial counts applicable to the compared family;
- parser version;
- metric-definition version;
- updated time.

If operands have incompatible metric-definition versions, comparison is blocked rather than coerced.

If data is partial/stale, the comparison remains viewable when usable data exists, with the existing warning semantics visible.

## 5. Saved analysis/comparison semantics

### 5.1 What is saved

A saved comparison is a **saved comparison recipe/bookmark**, not an immutable snapshot of metric values.

Persisted data identifies:

- owner (`auth_subject`, server-derived only);
- comparison id;
- user title;
- comparison kind (`weapon` or `attachment`);
- player identity (`platform`, `account_id`);
- optional parent weapon ID for attachment comparisons;
- ordered operand raw IDs (2..4);
- created/updated timestamps.

Metric values and provenance are **not duplicated into the saved table**. Opening a saved comparison fetches current public analytics and shows current provenance/freshness.

Rationale:

- avoids stale duplicated analytics becoming a second truth source;
- preserves the existing frozen metric implementation as the only analytics source;
- avoids trusting client-supplied metric snapshots;
- keeps persistence small and deletion semantics simple.

The UI must label saved entries as saved comparison configurations, not historical immutable snapshots.

### 5.2 Persistence schema

One additive Phase 7 migration may create exactly these two app-owned tables after P7 design acceptance:

```text
app.saved_comparisons
  comparison_id           varchar(36) PK
  auth_subject            varchar(64) NOT NULL
  title                   varchar(80) NOT NULL
  comparison_kind         varchar(16) NOT NULL CHECK weapon|attachment
  platform                varchar(32) NOT NULL
  account_id              varchar(64) NOT NULL
  parent_weapon_item_id   varchar(64) NULL
  created_at              timestamptz NOT NULL
  updated_at              timestamptz NOT NULL

  FK (platform, account_id) -> app.players(platform, account_id) ON DELETE CASCADE
  CHECK weapon => parent_weapon_item_id IS NULL
  CHECK attachment => parent_weapon_item_id IS NOT NULL

app.saved_comparison_items
  comparison_id           varchar(36) NOT NULL
  position                integer NOT NULL
  item_id                 varchar(64) NOT NULL

  PK (comparison_id, position)
  FK comparison_id -> app.saved_comparisons(comparison_id) ON DELETE CASCADE
  UNIQUE (comparison_id, item_id)
  CHECK position >= 0 AND position < 4
```

A query-supported index on `(auth_subject, updated_at DESC)` is justified because listing is always owner-scoped and freshness ordered.

There is no foreign key to Better Auth `auth` schema.

### 5.3 Persistence limits

- each saved comparison has exactly 2..4 operands;
- title is trimmed, non-empty, maximum 80 characters;
- at most 20 saved comparisons per `auth_subject`;
- reaching 20 returns an explicit limit error; the system never silently deletes an older saved comparison;
- item IDs remain raw bounded identifiers and are not required to exist in the curated visual registry;
- creating an attachment comparison requires a parent weapon ID;
- duplicate operands are rejected.

The 20-item owner limit is a deliberate bounded user-data policy aligned with Phase 6's bounded persistence approach; it prevents unbounded application storage without silently pruning user-created records.

### 5.4 Protected API

The minimum new user-owned REST surface is:

```text
GET    /api/v1/me/comparisons
POST   /api/v1/me/comparisons
PATCH  /api/v1/me/comparisons/{comparison_id}
DELETE /api/v1/me/comparisons/{comparison_id}
```

`GET` returns the owner's bounded list including ordered operands, so a separate single-item GET endpoint is unnecessary for v1.

POST request fields:

```text
title
comparison_kind
platform
account_id
parent_weapon_item_id? 
item_ids[2..4]
```

PATCH changes title only in Phase 7 v1. Changing operands creates a new saved comparison, keeping mutation semantics simple and auditable.

`auth_subject` never appears in request body/path/query. It is derived only from verified JWT `sub`.

Cross-user lookup/mutation by comparison id behaves as not-found rather than revealing another owner's record.

Account deletion and `/api/v1/me/account-data` cleanup delete both Phase 7 tables for the authenticated subject.

### 5.5 Frontend account boundary

Phase 7 extends the existing memory-only service-JWT + generated openapi-fetch + TanStack Query boundary.

Feature components do not call protected raw `fetch()`.

Signed-out users may:

- open dense statistics;
- build and clear an in-memory comparison;
- inspect all public comparison metrics.

Signed-out users may not persist comparisons. Save/rename/delete actions expose a clear authentication-required state without blocking public analytics.

## 6. State model

Dense/comparison views define these explicit states before implementation:

### Public analytics states

- initial/no selection;
- pending;
- partial;
- ready;
- stale;
- empty recent matches;
- empty weapons;
- empty attachments for selected weapon;
- sparse sample;
- unknown weapon/attachment ID;
- null/zero-denominator metric;
- public API validation/not-found/rate-limit/upstream failure.

### Comparison-specific states

- fewer than two operands selected;
- ready comparison;
- incompatible family/context selection;
- maximum-four selection reached;
- selected operand disappears after data refresh;
- metric-definition version mismatch;
- partial/stale comparison with usable data retained.

### Persistence-specific states

- signed out save attempt;
- save pending;
- saved;
- duplicate/invalid operand request;
- saved-comparison limit reached;
- rename pending/failure;
- delete pending/failure;
- saved recipe references a player/item no longer present in current analytics.

Failures in user-owned persistence never blank or corrupt the public dense/comparison view.

## 7. Visual and interaction model

### 7.1 Dense layer language

- table-first, data-object-first composition;
- near-square panel geometry and existing semantic tokens;
- tabular numerals;
- sticky/anchored labels only where they materially aid scanning;
- official curated PUBG imagery may be used for subject identity, but dense tables do not repeat large images in every row;
- no generic analytics-dashboard cards.

### 7.2 Responsive behavior

Desktop 1440:

```text
player/context header
placement trend
weapon dense table
attachment dense table
comparison matrix
```

Tablet 1024 keeps tables scroll-contained only when column compression would destroy meaning.

Mobile 390:

- the page hierarchy remains vertical;
- dense tables use a deliberate horizontally scrollable table region with a visible first identity column rather than converting every cell into generic cards;
- comparison operands remain 2..4, but mobile may show metrics as rows and operands as columns;
- page-level horizontal overflow remains zero.

### 7.3 Motion

Motion is limited to:

- comparison-selection continuity;
- dense section expansion/collapse if used;
- data transition on active weapon/attachment change;
- feedback for save/delete actions.

No blanket section fade-up, hover lift, arbitrary scale, or decorative animation.
Reduced motion preserves all state and information.

## 8. Accessibility

- semantic `<table>` structures for dense tabular data;
- proper header associations and captions/accessible names;
- chart has a text/table equivalent;
- comparison selection is keyboard reachable and not color-only;
- current selection, incompatible state, partial/stale state, and save status are exposed semantically;
- focus remains visible;
- 200% zoom and 390px viewport remain usable;
- touch targets follow existing floor rules.

## 9. Data and API change boundary

### Public dense/comparison analytics

**No backend analytics change is expected.**

P7-02 first writes RED/contract sufficiency tests around the fields required by this design. If those tests prove the existing generated public contracts are sufficient, the GREEN result is intentionally “reuse the existing API unchanged” plus frontend typed selectors/view models.

A new public aggregation endpoint is prohibited unless fresh evidence proves a specific required field cannot be represented by the existing responses. Such evidence must be recorded before expanding the API.

### Saved comparison persistence

P7-05 is the only planned backend schema/API expansion in this design. It remains additive and `app`-owned.

## 10. Explicit non-goals

Phase 7 v1 does not implement:

- cross-player comparison;
- cross-platform comparison;
- season/ranked/lifetime analytics;
- new parser/metric version;
- new statistical formula or composite score;
- population-wide percentiles/rankings;
- causal “weapon effectiveness” claims;
- prediction/recommendation/ML scoring;
- persisted metric snapshots;
- export/PDF/CSV;
- shareable public saved-comparison URLs;
- live collaborative comparisons;
- chart-library dependency;
- Phase 8 global responsive/motion/a11y hardening;
- Phase 9 operational/security hardening or deployment.

## 11. Verification strategy

Phase 7 implementation follows RED -> minimum production change -> GREEN.

Required deterministic coverage includes:

- typed dense selectors preserve generated null/partial/unknown values;
- recent-placement chart uses served values without deriving a new performance metric;
- weapon/attachment tables expose the complete applicable frozen field set;
- comparison accepts only compatible 2..4 operands and blocks incompatible mixes;
- no winner/composite/ranking formula appears;
- saved comparison schema/repository is owner-isolated and bounded;
- JWT `sub` is the only ownership source;
- account deletion removes Phase 7 persistence;
- signed-out dense/comparison remains functional;
- public analytics remains functional when persistence fails;
- 390/1024/1440 Dark/Light Phase 7 visual suite;
- pending/partial/stale/sparse/unknown/null/empty/incompatible/auth-failure states;
- inherited Phase 2/5/6 visual goldens remain unchanged;
- inherited contract/auth/security/data/ingestion/UI/vertical/core/parity gates stay GREEN.

A new executable Phase 7 project gate is materialized only after its exact checks exist; it may aggregate tests but may not mutate Docker, data, fixtures, or snapshots as hidden setup.

## 12. Design success criterion

Phase 7 succeeds when a user can remain in the simple primary experience by default, explicitly enter a high-density statistical view, inspect the complete frozen recent-sample evidence with provenance, compare compatible weapons or attachments without misleading statistical inference, and optionally persist that comparison configuration under their authenticated account.

The implementation must remain smaller than an architecture that invents duplicate detailed-statistics APIs or a second analytics truth source.
