# Phase 5 First Production Vertical Slice Implementation Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver one production-quality public Player Search → Match → Weapon → Attachment → Visual UI flow using the already-frozen Phase 1 analytics semantics, Phase 2 visual/motion system, Phase 3 security baseline, and Phase 4 ingestion/persistence foundation.

**Architecture:** A bounded player read-through resolves a new public nickname and immediately persists/enqueues recent match work; match/telemetry ingestion stays asynchronous in Phase 4 RQ. FastAPI serves only normalized persisted data and frozen analytics results. OpenAPI-generated TypeScript feeds `openapi-fetch` + TanStack Query, and the approved PUBG-specific UI is wired to real product data without representative/fake analytics.

**Tech Stack:** FastAPI 0.141.1, Pydantic 2.13.5, SQLAlchemy 2.0.52, PostgreSQL 18, Redis 8.10.1, RQ 2.12.0, Next.js 16.3.4, React 19.2.0, TypeScript 5.9.3, openapi-fetch 0.17.0, TanStack Query 5.102.8, Motion 13.2.0, Playwright, Vitest.

**Spec:** `docs/superpowers/specs/2026-09-12-phase5-first-production-vertical-slice-design.md`

## Global Constraints

- Phase 0–4 DONE history remains immutable unless fresh contradictory evidence proves an acceptance failure.
- `parser_version=1.0.0` and `metric_definition_version=1.0.0` remain frozen; do not change Phase 1 parser/metric formulas or fixture semantics.
- No dependency changes or lockfile changes are authorized.
- No database migration is authorized by default; a proven schema need is a STOP/Exception condition.
- Public PUBG search/match/weapon/attachment endpoints are unauthenticated per `docs/PRODUCT.md`.
- `/api/auth/*` remains Next/Better Auth-owned; FastAPI must not read/write PostgreSQL `auth` schema.
- HTTP request paths may do at most the bounded player lookup required for a new search; they may not synchronously fetch recent match/telemetry documents.
- Phase 4 RQ remains the only owner of asynchronous per-match ingestion/retry.
- Public APIs expose normalized/product models only; raw PUBG API/telemetry JSON is never a response contract.
- Approved Phase 2 visual/motion behavior is reused rather than redesigned.
- Season/ranked/lifetime endpoints remain honest `not_implemented` during Phase 5.
- Deterministic fixture-backed end-to-end behavior is authoritative; live PUBG API-key/network smoke is optional only.
- Every task follows RED → observed RED → minimal GREEN → regression → evidence → ledger advance → durable checkpoint → `CHECKPOINT_MATCH`.

---

## File structure locked for Phase 5

### Backend

- `backend/src/pubg_insight/api/contract.py` — public Pydantic response/state/error models.
- `backend/src/pubg_insight/api/routes.py` — thin `/api/v1` HTTP adapters only.
- `backend/src/pubg_insight/api/dependencies.py` — Phase 5 service/repository/client construction for route dependencies.
- `backend/src/pubg_insight/services/product.py` — player resolution, serving-state derivation, recent-match/match-detail assembly, weapon/attachment aggregation.
- `backend/src/pubg_insight/repositories/ingestion.py` — add read-only lookup helpers required by product serving.
- `backend/tests/test_product_contract.py` — response model and route-scope contract tests.
- `backend/tests/test_product_service.py` — pure/service behavior using deterministic repository/session fixtures.
- `backend/tests/test_product_routes.py` — FastAPI route/status/error tests.
- `backend/tests/test_phase5_vertical_slice.py` — deterministic PostgreSQL-backed Phase 4→5 API integration.

### Frontend

- `apps/web/src/api/client.ts` — existing generated openapi-fetch boundary.
- `apps/web/src/api/product.ts` — typed query functions only; no hand-written response interfaces.
- `apps/web/src/api/queryKeys.ts` — stable Phase 5 TanStack Query keys.
- `apps/web/src/ui/providers.tsx` — add project QueryClient provider while preserving theme provider behavior.
- `apps/web/src/app/page.tsx` — real search entry, no representative analytics.
- `apps/web/src/app/players/[platform]/[playerName]/page.tsx` — shareable result route.
- `apps/web/src/ui/product/PlayerSearchForm.tsx` — platform/nickname search UI.
- `apps/web/src/ui/product/PlayerVerticalSlice.tsx` — result state orchestration.
- `apps/web/src/ui/product/RecentMatchRail.tsx` — recent match selection/state.
- existing `apps/web/src/ui/compositions/**` — reuse approved weapon/attachment/provenance compositions with real data adapters; only focused changes allowed.
- `apps/web/tests/product/**` — component/query/state tests.
- `apps/web/tests/phase5-e2e/**` — deterministic browser vertical-slice E2E.
- `apps/web/src/stories/Phase5VerticalSlice.stories.tsx` — deterministic state matrix for visual QA.

### Contracts / gates / docs

- `contracts/openapi.json` and `contracts/generated/api.d.ts` — generated only through projectctl contract flow.
- `tests/test_projectctl.py`, `tools/projectctl.py` — add executable Phase 5 vertical-slice gate only if required by the issued workplan.
- `docs/API_CONTRACT.md`, `docs/quality/QUALITY_GATES.md`, `docs/quality/SECURITY_QA.md` — update implementation-state documentation without changing frozen metric semantics.
- `.agent/**` — evidence, ledger, handoff, checkpoint.

---

### Task 1: Materialize Phase 5 public response/state contract

**Files:**
- Modify: `backend/src/pubg_insight/api/contract.py`
- Modify: `backend/src/pubg_insight/api/routes.py`
- Create: `backend/tests/test_product_contract.py`
- Modify: `docs/API_CONTRACT.md`
- Generate: `contracts/openapi.json`
- Generate: `contracts/generated/api.d.ts`

**Interfaces:**
- Produces `ServingState`, `ProductErrorEnvelope`, `PlayerSummaryResponse`, `RecentMatchSummary`, `RecentMatchesResponse`, `MatchParticipantSummary`, `ParticipantWeaponSummary`, `MatchDetailResponse`, `WeaponAnalyticsCollection`, `AttachmentAnalyticsCollection`.
- Existing `AnalysisProvenance`, `WeaponAnalytics`, `AttachmentAnalytics`, `NotImplementedEnvelope` remain source types, with `WeaponAnalytics.valid_match_count` added to match the already-frozen API contract prose.
- Five Phase 5 endpoints advertise real response models; season/ranked/lifetime keep `NotImplementedEnvelope`.

- [ ] **Step 1: Write RED contract-model tests**

Create focused tests such as:

```python
from pubg_insight.api.contract import ServingState, WeaponAnalytics


def test_serving_state_is_closed_literal() -> None:
    assert set(ServingState.__args__) == {"pending", "partial", "ready", "stale"}


def test_weapon_analytics_exposes_valid_match_count() -> None:
    assert "valid_match_count" in WeaponAnalytics.model_fields
```

Also assert the five Phase 5 route operations no longer expose `NotImplementedEnvelope`, while season/ranked/lifetime still do.

- [ ] **Step 2: Run RED**

Run:

```text
uv run --project backend pytest backend/tests/test_product_contract.py -q
```

Expected: RED because the Phase 5 response/state families do not yet exist and the routes still return `not_implemented`.

- [ ] **Step 3: Implement the minimal Pydantic contract**

Use `typing.Literal` for `ServingState`. Keep aggregate metric numbers delegated to existing analytics types. Add explicit non-sensitive error code/message/state fields rather than upstream exception text.

- [ ] **Step 4: Wire route response-model declarations without implementing service behavior yet**

Route bodies may temporarily call a small `_phase5_not_wired()` helper that raises `HTTPException(status_code=503, detail={"code": "VERTICAL_SLICE_NOT_READY"})`; the purpose of this step is contract materialization only. Do not fabricate a success response.

- [ ] **Step 5: Generate and verify contract**

Run:

```text
python tools/projectctl.py generate-contract
python tools/projectctl.py verify-contract
uv run --project backend pytest backend/tests/test_product_contract.py -q
```

Expected: GREEN.

- [ ] **Step 6: Record evidence/checkpoint and advance ledger**

Update `.agent/evidence/2026-09-12-phase5-p5-01-contract.md`, mark task step DONE, checkpoint, and require `CHECKPOINT_MATCH`.

---

### Task 2: Implement bounded public Player Search/read-through

**Files:**
- Modify: `backend/src/pubg_insight/repositories/ingestion.py`
- Create: `backend/src/pubg_insight/services/__init__.py`
- Create: `backend/src/pubg_insight/services/product.py`
- Create: `backend/src/pubg_insight/api/dependencies.py`
- Modify: `backend/src/pubg_insight/api/routes.py`
- Create: `backend/tests/test_product_service.py`
- Create: `backend/tests/test_product_routes.py`

**Interfaces:**
- Repository produces `load_player_by_name(platform: str, player_name: str) -> PlayerSnapshot | None`.
- Service produces `ProductService.resolve_player(platform: str, player_name: str) -> PlayerSummaryResponse`.
- `ProductService` consumes injected `IngestionRepository`, `IngestionService`, and time provider; tests do not use public network.

- [ ] **Step 1: Write RED repository/service tests**

Required test shape:

```python
class ExplodingMatchClient:
    player_calls = 0

    def get_player(self, platform: str, player_name: str) -> dict[str, object]:
        self.player_calls += 1
        return fixture_player_document(player_name)

    def get_match(self, platform: str, match_id: str) -> dict[str, object]:
        raise AssertionError("player search must not fetch matches synchronously")

    def get_telemetry(self, url: str) -> list[dict[str, object]]:
        raise AssertionError("player search must not fetch telemetry synchronously")


def test_resolve_player_cache_miss_only_discovers_player(product_harness) -> None:
    result = product_harness.service.resolve_player("steam", "WiskyNINJA")
    assert result.player_name == "WiskyNINJA"
    assert result.state == "pending"
    assert product_harness.client.player_calls == 1
    assert product_harness.enqueued_match_count <= 32


def test_resolve_player_cache_hit_uses_persisted_identity(product_harness) -> None:
    product_harness.persist_player("steam", "WiskyNINJA")
    result = product_harness.service.resolve_player("steam", "WiskyNINJA")
    assert result.player_name == "WiskyNINJA"
    assert product_harness.client.player_calls == 0
```

The same file must add explicit not-found and stale-cache tests. `fixture_player_document`, `product_harness.persist_player`, and the enqueue counter are test-only helpers created in `backend/tests/test_product_service.py`; they must use repository/service interfaces rather than production test switches.

- [ ] **Step 2: Observe RED**

Run the focused product service tests. Expected RED because lookup/service APIs do not exist.

- [ ] **Step 3: Implement exact persisted lookup and state summarization**

`load_player_by_name` must filter by `platform` and exact persisted `player_name`; do not invent fuzzy search. `ProductService` reuses Phase 4 validators/normalizer/ingestion service rather than duplicating upstream parsing.

- [ ] **Step 4: Implement player route error mapping**

Map typed Phase 4 errors to stable product HTTP states:

```text
validation          -> 400
not found           -> 404
rate limited/no cache -> 429
upstream transient/no cache -> 503
unexpected internal -> 500 non-sensitive code
```

Persisted usable data may return `stale` instead of failing when refresh fails.

- [ ] **Step 5: GREEN and regression**

Run focused tests plus Phase 4 client/ingestion tests, Ruff, strict mypy, `verify-data`, and `verify-ingestion`.

- [ ] **Step 6: Evidence/checkpoint**

Record `.agent/evidence/2026-09-12-phase5-p5-02-player-search.md`, advance, checkpoint.

---

### Task 3: Serve recent matches and normalized match detail

**Files:**
- Modify: `backend/src/pubg_insight/services/product.py`
- Modify: `backend/src/pubg_insight/api/routes.py`
- Modify: `backend/tests/test_product_service.py`
- Modify: `backend/tests/test_product_routes.py`

**Interfaces:**
- Produces `ProductService.recent_matches(platform, player_name) -> RecentMatchesResponse`.
- Produces `ProductService.match_detail(platform, match_id) -> MatchDetailResponse`.
- `MatchDetailResponse` is match-scoped and returns participant summaries; it does not imply a hidden searched-player identity.

- [ ] **Step 1: Add RED tests for bounded ordering/state**

Assert:

- at most 32 refs;
- deterministic persisted source order;
- pending missing persisted match becomes `pending` item rather than collection failure;
- complete match includes ended_at and participant placement;
- failed/partial evidence yields `partial` state;
- no raw telemetry event JSON appears in serialized output.

- [ ] **Step 2: Observe RED**

Run focused tests and confirm failure is due to missing serving methods.

- [ ] **Step 3: Implement recent-match assembly**

Use repository refs and persisted match records only. Do not call PubgClient from recent-match or match-detail reads.

- [ ] **Step 4: Implement match-detail assembly**

Return normalized participant summaries and participant-correlated weapon IDs derived from persisted weapon-use evidence. Keep match scope explicit.

- [ ] **Step 5: GREEN/checkpoint**

Run focused service/route tests, backend regression, contract drift gate, evidence/checkpoint.

---

### Task 4: Serve frozen Weapon analytics over recent MatchSample

**Files:**
- Modify: `backend/src/pubg_insight/services/product.py`
- Modify: `backend/src/pubg_insight/api/routes.py`
- Modify: `backend/tests/test_product_service.py`
- Modify: `backend/tests/test_product_routes.py`

**Interfaces:**
- Produces `ProductService.weapon_analytics(platform, player_name) -> WeaponAnalyticsCollection`.
- Consumes `IngestionRepository.load_match_sample(platform, account_id, limit=32)`.
- Consumes frozen `weapon_metrics(sample, account_id, weapon_item_id)` without reimplementation.

- [ ] **Step 1: RED tests for weapon ID discovery and frozen metric delegation**

Required assertions:

- raw weapon IDs are discovered from persisted sample evidence for the target account only;
- IDs are deterministically ordered;
- unknown raw IDs remain present;
- every output equals the frozen `weapon_metrics()` result for the same sample/ID;
- provenance versions are exactly `1.0.0`;
- `updated_at` is serving-layer runtime data;
- no SQL/API-side alternate usage-rate formula exists.

- [ ] **Step 2: Observe RED**

Run focused test selection.

- [ ] **Step 3: Implement metric adapter**

Construct `AnalysisProvenance` from sample and metric results. Use eligible persisted times for `window_start/window_end`. Preserve null zero-denominator values.

- [ ] **Step 4: Wire route and generated contract**

Run contract generation/check and focused route tests.

- [ ] **Step 5: Regression/checkpoint**

Run frozen analytics tests unchanged plus Phase 4 deterministic pipeline, then evidence/checkpoint.

---

### Task 5: Serve Attachment analytics for selected weapon

**Files:**
- Modify: `backend/src/pubg_insight/services/product.py`
- Modify: `backend/src/pubg_insight/api/routes.py`
- Modify: `backend/tests/test_product_service.py`
- Modify: `backend/tests/test_product_routes.py`

**Interfaces:**
- Produces `ProductService.attachment_analytics(platform, player_name, weapon_item_id) -> AttachmentAnalyticsCollection`.
- Consumes frozen `attachment_metrics(sample, account_id, weapon_item_id, attachment_item_id)`.

- [ ] **Step 1: Write RED attachment tests**

Prove:

- attachment IDs are derived only from normalized transitions relevant to target account/weapon;
- missing transition evidence does not invent attachment use;
- unknown raw attachment IDs remain valid outputs;
- every metric matches frozen `attachment_metrics()`;
- no-attachment evidence returns an empty collection with valid provenance/state rather than fabricated defaults.

- [ ] **Step 2: Observe RED**

Run focused tests.

- [ ] **Step 3: Implement minimal adapter and route**

Reuse frozen state reconstruction indirectly through `attachment_metrics`; do not duplicate attachment activity rules in serving code.

- [ ] **Step 4: Contract/backend regression/checkpoint**

Generate contract, verify drift, run analytics/product/backend suites, evidence/checkpoint.

---

### Task 6: Materialize generated frontend data/query boundary

**Files:**
- Modify: `apps/web/src/api/client.ts`
- Create: `apps/web/src/api/queryKeys.ts`
- Create: `apps/web/src/api/product.ts`
- Modify: `apps/web/src/ui/providers.tsx`
- Modify: `apps/web/src/app/layout.tsx`
- Create: `apps/web/tests/product/product-api-boundary.test.ts`
- Create: `apps/web/tests/product/query-policy.test.ts`

**Interfaces:**
- `productQueryKeys.player(platform, playerName)` and nested match/weapon/attachment keys.
- Query functions consume only `apiClient` generated paths.
- Query provider exposes a single app-owned `QueryClient` per browser lifetime.

- [ ] **Step 1: RED static/boundary tests**

Assert production feature files do not raw `fetch("/api/v1` and do not define duplicate `PlayerSummaryResponse`/analytics interfaces. Assert TanStack Query provider exists and generated contract types are imported through the API boundary.

- [ ] **Step 2: RED query-policy tests**

Pending player/match responses may refetch on a bounded interval; ready/partial/stale stable responses stop high-frequency polling. Exact policy:

```text
pending -> 1500 ms
partial -> 3000 ms for at most the active result view
ready/stale -> false
```

No global background interval is allowed.

- [ ] **Step 3: Implement API/query boundary**

Use exact generated operations, for example `apiClient.GET("/players/{platform}/{player_name}", { params: { path: { platform, player_name: playerName } } })`, and generated response types. Do not introduce manual response interfaces.

- [ ] **Step 4: Integrate QueryClient provider**

Preserve Astryx theme provider behavior. Use a client component provider wrapper and stable `useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }))` construction; feature-specific refetch policy stays in Phase 5 query options rather than global defaults.

- [ ] **Step 5: GREEN/checkpoint**

Run frontend product tests, full 179+ inherited suite, typecheck, contract drift, evidence/checkpoint.

---

### Task 7: Build the production Player → Match → Weapon → Attachment UI

**Files:**
- Modify: `apps/web/src/app/page.tsx`
- Create: `apps/web/src/app/players/[platform]/[playerName]/page.tsx`
- Create: `apps/web/src/ui/product/PlayerSearchForm.tsx`
- Create: `apps/web/src/ui/product/PlayerVerticalSlice.tsx`
- Create: `apps/web/src/ui/product/RecentMatchRail.tsx`
- Create: `apps/web/src/ui/product/index.ts`
- Modify focused composition adapters under `apps/web/src/ui/compositions/**` only as needed
- Create: `apps/web/src/stories/Phase5VerticalSlice.stories.tsx`
- Create/modify: `apps/web/tests/product/**`

**Interfaces:**
- Search form navigates to `/players/{platform}/{encodeURIComponent(playerName)}`.
- Result page feeds generated API/TanStack queries into existing project-owned compositions.
- `WeaponAnalyticsScene` receives real formatted metrics and real attachment options, never representative constants.

- [ ] **Step 1: RED production-source test removing representative data**

Assert `apps/web/src/app/page.tsx` does not contain `RepresentativePlayer`, `REPRESENTATIVE_WEAPONS`, or `REPRESENTATIVE_ATTACHMENTS`.

- [ ] **Step 2: RED UI state tests**

Cover deterministic states: initial search, validation error, not found, pending, partial, ready, stale, unknown weapon, no attachment evidence. Tests assert semantic headings/status text and keyboard-visible controls rather than snapshot-only assertions.

- [ ] **Step 3: Implement search entry**

Use existing primitives/tokens. Platform control is project-owned and exact-allowlisted. Nickname input supports paste/autofill-like normal text behavior; no arbitrary client-side transformations that alter PUBG names.

- [ ] **Step 4: Implement result hierarchy**

Use real player identity → recent match rail → weapon selector/stage → attachment rail → provenance. Do not add generic KPI card grids, gradients/blobs, blanket entrance animations, or new fake percentage progress bars.

- [ ] **Step 5: Preserve official asset behavior**

Known IDs use existing `weaponRegistry`/official assets. Unknown IDs render raw ID + `UNKNOWN` textual state without fake imagery.

- [ ] **Step 6: Add deterministic Storybook states**

Stories must not depend on public network or live API. They use typed fixture adapters matching generated response types and cover 390/1024/1440 and Dark/Light targets.

- [ ] **Step 7: GREEN/checkpoint**

Run frontend unit/UI tests, typecheck, Storybook build, inherited visual gate without snapshot update, evidence/checkpoint.

---

### Task 8: Deterministic end-to-end vertical slice and visual/motion acceptance candidate

**Files:**
- Create: `backend/tests/test_phase5_vertical_slice.py`
- Create: `apps/web/tests/phase5-e2e/vertical-slice.spec.ts`
- Create: `apps/web/playwright.phase5.config.ts`
- Modify: `tools/projectctl.py`
- Modify: `tests/test_projectctl.py`
- Modify: `docs/quality/QUALITY_GATES.md`
- Modify: `docs/quality/SECURITY_QA.md`
- Create: `.agent/evidence/2026-09-12-phase5-p5-08-e2e-visual.md`

**Interfaces:**
- Adds executable `python tools/projectctl.py verify-vertical-slice` only after RED gate tests exist.
- Deterministic harness uses Phase 4 fixture transport and real Local Fast PostgreSQL/Redis, not public PUBG network.

- [ ] **Step 1: RED backend integration**

Fixture-backed pipeline must produce persisted player/matches and the five Phase 5 endpoints must return coherent real data/provenance from that persistence. Replaying the same fixture must leave row counts/analytics unchanged.

- [ ] **Step 2: RED browser E2E**

Browser path:

```text
open /
select steam
search deterministic player
land on /players/steam/<name>
observe pending/partial/ready state supported by harness
select a recent match
select known weapon
select known attachment
open provenance
```

Assert API/UI provenance version agreement and no representative fake data.

- [ ] **Step 3: Implement deterministic test harness boundary**

Inject fixture transport/service only in test/local deterministic harness; production route source remains the same service interfaces. No production “test mode” bypass may exist.

- [ ] **Step 4: RED→GREEN projectctl vertical-slice gate**

Gate inventory must include contract drift, backend Phase 5 integration, browser E2E, visual/static state tests, and must never start Docker/reset DB/call live PUBG implicitly.

- [ ] **Step 5: Generate canonical Phase 5 visual/motion artifacts**

Capture approved state matrix at 390/1024/1440 dark/light and focused motion clips for:

- pending→data-ready transition;
- weapon change;
- attachment selection;
- provenance expansion;
- reduced-motion counterparts where applicable.

Do not update pre-existing Phase 2 goldens unless Phase 5 deliberately creates a separate new canonical suite.

- [ ] **Step 6: Run full relevant regression/checkpoint**

Require `verify-vertical-slice`, `verify-data`, `verify-ingestion`, `verify-contract`, UI/visual/auth/security regression, backend/frontend full suites, then checkpoint candidate awaiting explicit visual/motion acceptance if required.

---

### Task 9: Phase 5 acceptance and terminal handoff

**Files:**
- Modify: `README.md`
- Modify: `.agent/workplan.json`
- Modify: `.agent/handoff.md`
- Create: `.agent/evidence/2026-09-12-phase5-p5-09-acceptance.md`
- Modify `.agent/checkpoint.json` only through `projectctl checkpoint`

**Interfaces:**
- Produces terminal Phase 5 repository state only.
- Does not issue or begin Phase 6.

- [ ] **Step 1: Run the full fresh acceptance matrix**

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
python tools/projectctl.py verify-parity --env-file .env.example
uv sync --project backend --locked
uv run --project backend pytest
uv run --project backend ruff check backend tools/projectctl.py tests/test_projectctl.py
uv run --project backend mypy backend/src backend/tests
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @pubg-insight/web test
corepack pnpm --filter @pubg-insight/web run test:ui
corepack pnpm --filter @pubg-insight/web run typecheck
corepack pnpm --filter @pubg-insight/web run build
corepack pnpm --filter @pubg-insight/web run storybook:build
git diff --check
```

Use the canonical Node 24.14.0 project runner on this host; do not accept system-Node engine drift as final evidence.

- [ ] **Step 2: Manual security/data/product review**

Confirm:

- no PUBG API key/client secret in web/public responses/logs;
- five slice endpoints are real and three out-of-scope endpoints remain honest `not_implemented`;
- no HTTP route downloads recent telemetry synchronously;
- no raw telemetry/API JSON is exposed;
- parser/metric `1.0.0` unchanged;
- pending/partial/stale semantics are truthful;
- generated TS is the only product response type source;
- public search works without auth while auth ownership remains unchanged;
- representative fake analytics are absent from production page code;
- unknown IDs remain raw/UNKNOWN;
- approved visual/motion language is preserved.

- [ ] **Step 3: Require explicit final visual/motion acceptance**

Do not mark terminal DONE while the new Phase 5 production vertical-slice visual/motion artifact is still under review. If rejected, create a bounded P5 corrective step without reopening accepted backend/data work.

- [ ] **Step 4: Terminalize**

Only after every P5 task and final visual/motion acceptance are DONE:

```text
current_task_id: null
current_step_id: null
```

Write final evidence/handoff, then run:

```text
python tools/projectctl.py checkpoint --summary "Phase 5 First Production Vertical Slice terminal complete; Player Search -> Match -> Weapon -> Attachment -> Visual UI accepted" --evidence .agent/evidence/2026-09-12-phase5-p5-09-acceptance.md
python tools/projectctl.py verify-state
python tools/projectctl.py context
```

Required: `CHECKPOINT_MATCH`; `context` must block further work pending orchestrator Phase 6 issuance.

- [ ] **Step 5: Stop**

Do not invent Phase 6.
