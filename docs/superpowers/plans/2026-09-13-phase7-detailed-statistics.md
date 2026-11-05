# Phase 7 Detailed Statistics and Advanced Comparison Implementation Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

> **For agentic workers:** implement task-by-task from the repository ledger. Because this checkout intentionally remains on an unborn `main` baseline, durable `.agent` checkpoints replace per-task Git commits; do not invent commits or reset the existing source tree.

**Goal:** Add an explicit Dense Statistics Layer with complete frozen recent-sample provenance, compatible weapon/attachment comparison, and authenticated saved-comparison recipes without creating a second analytics truth source.

**Architecture:** Public dense statistics and comparison reuse the existing generated Player/Recent Matches/Weapon/Attachment contracts. New production backend schema/API work is limited to bounded user-owned saved-comparison recipes under the existing Better Auth service-JWT boundary. UI enters through `/players/{platform}/{playerName}/statistics`, keeps the accepted primary route intact, and uses project-owned table/chart/comparison components with no chart dependency.

**Tech Stack:** Next.js 16.3.4, React 19.2, TypeScript 5.9.3, TanStack Query 5.102.8, Motion 13.2.0 through the existing project motion boundary, FastAPI 0.141.1, Pydantic 2.13.5, SQLAlchemy 2.0.52, Alembic 1.19.2, PostgreSQL 18.6, Vitest 4.1.11, Playwright 1.63.0.

**Spec:** `docs/superpowers/specs/2026-09-13-phase7-detailed-statistics-design.md`

## Global Constraints

- `parser_version=1.0.0` and `metric_definition_version=1.0.0` remain frozen.
- No analytics/telemetry/domain/fixture formula changes and no new statistical formula, score, percentile, population rank, or causal claim.
- No dependency or lockfile change.
- Public analytics remain usable signed out.
- Service JWT remains short-lived, memory-only, and bounded to one 401 refresh/retry.
- Better Auth remains sole owner of PostgreSQL `auth`; FastAPI/Alembic remains sole owner of `app`.
- Existing Phase 2/5/6 accepted visual goldens are read-only; Phase 7 gets its own visual suite.
- No generic KPI-card dashboard, decorative gradient/blob, blanket fade-up, hover lift, arbitrary scale entrance, or fake PUBG imagery.
- Null/partial/unknown values remain explicit; they are never converted to zero or fabricated certainty.
- Cross-player/platform comparison and weapon-vs-attachment comparison are out of Phase 7 v1 scope.
- No hidden live PUBG dependency in deterministic gates.
- Every task runs RED -> minimum production change -> GREEN and ends with evidence + `projectctl checkpoint` + `verify-state=CHECKPOINT_MATCH`.

---

## File Structure Map

### Public dense/comparison frontend

- Create `apps/web/src/api/statistics.ts`
  - Pure typed selectors/view-model builders over generated public API types.
  - Owns deterministic presentation ordering and comparison compatibility validation only; it does not reimplement analytics formulas.
- Create `apps/web/src/app/players/[platform]/[playerName]/statistics/page.tsx`
  - Route-level queries, selected weapon, comparison state, auth/save wiring.
- Modify `apps/web/src/app/players/[platform]/[playerName]/page.tsx`
  - Add one explicit `상세 통계` entry action only.
- Create `apps/web/src/ui/statistics/statistics.module.css`
  - Dense route/table/chart/comparison responsive composition using existing semantic CSS variables.
- Create `apps/web/src/ui/statistics/DenseStatisticsView.tsx`
  - Page composition and state orchestration from already-fetched typed data.
- Create `apps/web/src/ui/statistics/AnalysisContextStrip.tsx`
  - Sample/window/freshness/parser/metric provenance.
- Create `apps/web/src/ui/statistics/RecentPlacementChart.tsx`
  - Native SVG placement plot plus accessible equivalent; no derived performance score.
- Create `apps/web/src/ui/statistics/DenseWeaponTable.tsx`
  - Complete frozen weapon fields, row selection, compare actions.
- Create `apps/web/src/ui/statistics/DenseAttachmentTable.tsx`
  - Complete frozen attachment fields for one selected weapon.
- Create `apps/web/src/ui/statistics/ComparisonMatrix.tsx`
  - 2..4 compatible operand matrix; no winner/composite result.
- Create `apps/web/src/ui/statistics/index.ts`
  - Statistics boundary exports.

### Saved comparison backend

- Modify `backend/src/pubg_insight/repositories/models.py`
  - Add `SavedComparisonModel`, `SavedComparisonItemModel` only.
- Create `backend/alembic/versions/20260913_0003_phase7_saved_comparisons.py`
  - Additive migration for exactly the two Phase 7 tables and justified owner-order index.
- Create `backend/src/pubg_insight/repositories/comparison.py`
  - Owner-scoped list/create/rename/delete and bounded-count operations.
- Create `backend/src/pubg_insight/services/comparison.py`
  - Validate title/kind/2..4 unique operands/context; enforce owner limit; map repository values to API models.
- Modify `backend/src/pubg_insight/repositories/account.py`
  - Extend `delete_subject_data()` so account purge removes Phase 7 saved comparisons; child items cascade.
- Modify `backend/src/pubg_insight/api/contract.py`
  - Add generated-source Pydantic request/response models for saved comparisons.
- Modify `backend/src/pubg_insight/api/dependencies.py`
  - Provide `ComparisonService` from the existing request DB session.
- Create `backend/src/pubg_insight/api/comparison_routes.py`
  - `/api/v1/me/comparisons` GET/POST/PATCH/DELETE; ownership from verified principal only.
- Modify `backend/src/pubg_insight/api/app.py`
  - Include the comparison router.
- Modify `docs/API_CONTRACT.md`
  - Record exact new protected endpoint/models after generated contract is GREEN.

### Saved comparison frontend

- Create `apps/web/src/api/comparison.ts`
  - Generated saved-comparison types, service-JWT API calls, list query options.
- Modify `apps/web/src/api/queryKeys.ts`
  - Add stable account comparison query key.
- Create `apps/web/src/ui/statistics/SavedComparisonActions.tsx`
  - Save/rename/delete controls and auth-required/failure states.
- Modify dense route/component files only as needed to wire saved recipes.

### Tests/evidence

- Create `apps/web/tests/product/detailed-statistics-data.test.ts`
- Create `apps/web/tests/product/detailed-statistics-ui.test.tsx`
- Create `apps/web/tests/product/comparison-model.test.ts`
- Create `apps/web/tests/product/saved-comparison-api.test.ts`
- Create `apps/web/tests/product/saved-comparison-ui.test.tsx`
- Create `backend/tests/test_phase7_saved_comparison_models.py`
- Create `backend/tests/test_phase7_saved_comparison_migration.py`
- Create `backend/tests/test_phase7_saved_comparison_repository.py`
- Create `backend/tests/test_phase7_saved_comparison_routes.py`
- Create `apps/web/tests/phase7-e2e/detailed-statistics.spec.ts`
- Create `apps/web/tests/phase7-e2e/saved-comparison.spec.ts`
- Create `apps/web/playwright.phase7.config.ts`
- Create `apps/web/tests/visual/phase7/detailed-statistics.spec.ts`
- Create/update Phase 7 Storybook stories under `apps/web/src/stories/`.
- Modify `tests/test_projectctl.py` and `tools/projectctl.py` only when materializing the final Phase 7 gate after its executable checks exist.

---

## Task 1 — P7-02: Prove and materialize the public Dense Statistics data boundary

**Files:**
- Create: `apps/web/tests/product/detailed-statistics-data.test.ts`
- Create: `apps/web/src/api/statistics.ts`
- Inspect only unless RED proves otherwise: `backend/src/pubg_insight/api/contract.py`, `backend/src/pubg_insight/services/product.py`, `apps/web/src/api/product.ts`
- Evidence: `.agent/evidence/2026-09-13-phase7-p7-02-data-boundary.md`

**Interfaces:**

`apps/web/src/api/statistics.ts` produces these local view types/functions; they are not REST response duplicates:

```ts
export type ComparisonKind = "weapon" | "attachment";

export interface PlacementPoint {
  matchId: string;
  endedAt: string | null;
  placement: number | null;
  sourceIndex: number;
}

export interface WeaponDenseRow {
  weaponItemId: string;
  usageMatchCount: number;
  validMatchCount: number;
  usageRate: number | null;
  kills: number;
  damage: number;
  averagePlacementWhenUsed: number | null;
  top10RateWhenUsed: number | null;
  parserVersion: string;
  metricDefinitionVersion: string;
}

export interface AttachmentDenseRow {
  weaponItemId: string;
  attachmentItemId: string;
  attachmentUsageMatchCount: number;
  weaponUsageMatchCount: number;
  attachmentUsageRate: number | null;
  averagePlacementWhenUsed: number | null;
  top10RateWhenUsed: number | null;
  parserVersion: string;
  metricDefinitionVersion: string;
}

export function buildPlacementPoints(matches: readonly RecentMatch[]): PlacementPoint[];
export function buildWeaponDenseRows(collection: WeaponAnalyticsCollection): WeaponDenseRow[];
export function buildAttachmentDenseRows(collection: AttachmentAnalyticsCollection): AttachmentDenseRow[];
```

`buildPlacementPoints()` may reorder only by real `ended_at` when both timestamps exist; it retains stable source order for null/equal times. It must never invent a placement for null data.

`buildWeaponDenseRows()` defaults to `usage_match_count DESC, weapon_item_id ASC` and copies fields verbatim.

`buildAttachmentDenseRows()` copies fields verbatim and uses deterministic raw-ID order unless the UI explicitly sorts another visible column.

- [ ] **Step 1: Write RED contract-sufficiency tests**
  - Assert generated `WeaponAnalyticsCollection` contains every design-required weapon field and `AnalysisProvenance`.
  - Assert generated `AttachmentAnalyticsCollection` contains every design-required attachment field and provenance.
  - Assert `RecentMatchSummary` carries nullable `ended_at` and `placement`.
  - Assert the selector module is absent/not yet callable so the test is genuinely RED before production implementation.

- [ ] **Step 2: Run the focused test and capture RED**

```text
corepack pnpm --filter @pubg-insight/web exec vitest run tests/product/detailed-statistics-data.test.ts
```

Expected RED reason: missing `@/api/statistics` exports, not a weakened assertion.

- [ ] **Step 3: Implement only the typed selectors**
  - Import types from `@/api/product`.
  - Copy existing served values; no analytics arithmetic beyond display ordering.
  - Preserve nullable metrics unchanged.
  - Do not add a new public FastAPI endpoint because repository evidence proves the existing contract sufficient.

- [ ] **Step 4: Run focused GREEN and inherited contract checks**

```text
corepack pnpm --filter @pubg-insight/web exec vitest run tests/product/detailed-statistics-data.test.ts tests/product/product-api-boundary.test.ts
corepack pnpm --filter @pubg-insight/web run typecheck
python tools/projectctl.py verify-contract
python tools/projectctl.py verify-data
```

- [ ] **Step 5: Record evidence and durable checkpoint**
  - Mark `P7-02-01`, `P7-02-02`, `P7-02-03` done only after focused + inherited gates are GREEN.
  - Explicitly record that no new public analytics endpoint was needed.
  - Advance to `P7-03-01-dense-ui-red` and require `CHECKPOINT_MATCH`.

---

## Task 2 — P7-03: Build the explicit Dense Statistics route and UI

**Files:**
- Create: `apps/web/src/app/players/[platform]/[playerName]/statistics/page.tsx`
- Modify: `apps/web/src/app/players/[platform]/[playerName]/page.tsx`
- Create: `apps/web/src/ui/statistics/statistics.module.css`
- Create: `apps/web/src/ui/statistics/AnalysisContextStrip.tsx`
- Create: `apps/web/src/ui/statistics/RecentPlacementChart.tsx`
- Create: `apps/web/src/ui/statistics/DenseWeaponTable.tsx`
- Create: `apps/web/src/ui/statistics/DenseAttachmentTable.tsx`
- Create: `apps/web/src/ui/statistics/DenseStatisticsView.tsx`
- Create: `apps/web/src/ui/statistics/index.ts`
- Create: `apps/web/tests/product/detailed-statistics-ui.test.tsx`
- Add Storybook state(s): `apps/web/src/stories/Phase7DetailedStatistics.stories.tsx`
- Evidence: `.agent/evidence/2026-09-13-phase7-p7-03-dense-ui.md`

**Interfaces:**

`DenseStatisticsView` receives data, not query clients:

```ts
export interface DenseStatisticsViewProps {
  player: PlayerSummary;
  matches: readonly RecentMatch[];
  weapons: WeaponAnalyticsCollection;
  attachments?: AttachmentAnalyticsCollection;
  selectedWeaponId: string | null;
  onSelectWeapon: (weaponId: string) => void;
  comparisonSelection: ComparisonSelection;
  onToggleComparison: (operandId: string) => void;
  onClearComparison: () => void;
}
```

The route owns TanStack Query and state. UI components remain deterministic from props.

- [ ] **Step 1: Write RED UI tests for information architecture**
  - Dense route/view has a semantic heading and analysis-context region.
  - Provenance renders sample/valid/partial/window/updated/parser/metric version.
  - Recent placement chart has an accessible equivalent with the same match placements.
  - Weapon table renders all design columns and explicit null marker.
  - Selecting one weapon causes only that weapon's attachment context to be requested/wired; test the component boundary so there is no “all weapons attachments” fan-out.
  - Unknown weapon/attachment renders raw ID + `UNKNOWN`.
  - Primary experience exposes one `상세 통계` link and otherwise retains its existing structure.

- [ ] **Step 2: Run focused RED**

```text
corepack pnpm --filter @pubg-insight/web exec vitest run tests/product/detailed-statistics-ui.test.tsx
```

- [ ] **Step 3: Implement minimal route and project-owned statistics components**
  - Route uses the existing `playerQueryOptions`, `recentMatchesQueryOptions`, `weaponAnalyticsQueryOptions`, and one active `attachmentAnalyticsQueryOptions`.
  - Reuse existing state notices/polling policy instead of introducing a second refresh mechanism.
  - Native SVG chart only; include `<title>`/accessible name plus tabular equivalent.
  - Use `<table>`, `<thead>`, `<tbody>`, `<th scope>` semantics rather than CSS-div tables.
  - Do not refactor `PlayerVerticalSlice` beyond the minimum entry link/action location.

- [ ] **Step 4: Run GREEN + UI regressions**

```text
corepack pnpm --filter @pubg-insight/web exec vitest run tests/product/detailed-statistics-ui.test.tsx tests/product/ui-state.test.tsx tests/product/error-state-matrix.test.tsx
corepack pnpm --filter @pubg-insight/web run typecheck
corepack pnpm --filter @pubg-insight/web run storybook:build
python tools/projectctl.py verify-ui
python tools/projectctl.py verify-vertical-slice
```

- [ ] **Step 5: Create fresh Phase 7 visual candidates, not golden replacements**
  - Add deterministic Storybook states for ready, sparse, partial, unknown, and null metric cases.
  - Do not touch Phase 2/5/6 snapshot directories.
  - Initial P7-03 checkpoint requires buildability and component semantics; final pixel approval remains P7-06/P7-08.

- [ ] **Step 6: Evidence/checkpoint and advance to P7-04**

---

## Task 3 — P7-04: Implement bounded compatible comparison

**Files:**
- Modify: `apps/web/src/api/statistics.ts`
- Create: `apps/web/src/ui/statistics/ComparisonMatrix.tsx`
- Modify: `apps/web/src/ui/statistics/DenseWeaponTable.tsx`
- Modify: `apps/web/src/ui/statistics/DenseAttachmentTable.tsx`
- Modify: `apps/web/src/ui/statistics/DenseStatisticsView.tsx`
- Modify: dense route state wiring
- Create: `apps/web/tests/product/comparison-model.test.ts`
- Extend: `apps/web/tests/product/detailed-statistics-ui.test.tsx`
- Evidence: `.agent/evidence/2026-09-13-phase7-p7-04-comparison.md`

**Interfaces:**

```ts
export type WeaponComparisonSelection = {
  kind: "weapon";
  platform: string;
  playerName: string;
  itemIds: readonly string[];
};

export type AttachmentComparisonSelection = {
  kind: "attachment";
  platform: string;
  playerName: string;
  parentWeaponItemId: string;
  itemIds: readonly string[];
};

export type ComparisonSelection =
  | WeaponComparisonSelection
  | AttachmentComparisonSelection
  | null;

export type ComparisonToggleResult =
  | { ok: true; selection: ComparisonSelection }
  | { ok: false; reason: "incompatible" | "max_operands" | "metric_version_mismatch" };

export function toggleWeaponComparison(...): ComparisonToggleResult;
export function toggleAttachmentComparison(...): ComparisonToggleResult;
```

The helpers only manage compatibility and IDs. They do not compute metric deltas/scores.

- [ ] **Step 1: RED tests**
  - 2..4 weapon operands same player/context accepted.
  - fifth rejected without dropping an existing selection.
  - attachment selection locks parent weapon.
  - weapon/attachment family mixing rejected.
  - metric-definition mismatch rejected.
  - deselection/clear deterministic.
  - null/partial values pass through to matrix unchanged.
  - assert no `winner`, `score`, `rank`, or recommendation value is produced.

- [ ] **Step 2: Run focused RED**

```text
corepack pnpm --filter @pubg-insight/web exec vitest run tests/product/comparison-model.test.ts
```

- [ ] **Step 3: Implement compatibility helpers and `ComparisonMatrix`**
  - Metrics are rows, operands are columns.
  - Show operand identity and raw ID fallback.
  - Show provenance context adjacent to the matrix.
  - Use explicit status copy for max/incompatible/version mismatch.

- [ ] **Step 4: Focused and inherited GREEN**

```text
corepack pnpm --filter @pubg-insight/web exec vitest run tests/product/comparison-model.test.ts tests/product/detailed-statistics-ui.test.tsx
corepack pnpm --filter @pubg-insight/web run typecheck
python tools/projectctl.py verify-ui
python tools/projectctl.py verify-data
```

- [ ] **Step 5: Evidence/checkpoint and advance to P7-05**

---

## Task 4 — P7-05: Add bounded saved-comparison persistence

**Files:**
- Modify: `backend/src/pubg_insight/repositories/models.py`
- Create: `backend/alembic/versions/20260913_0003_phase7_saved_comparisons.py`
- Create: `backend/src/pubg_insight/repositories/comparison.py`
- Create: `backend/src/pubg_insight/services/comparison.py`
- Modify: `backend/src/pubg_insight/repositories/account.py`
- Modify: `backend/src/pubg_insight/api/contract.py`
- Modify: `backend/src/pubg_insight/api/dependencies.py`
- Create: `backend/src/pubg_insight/api/comparison_routes.py`
- Modify: `backend/src/pubg_insight/api/app.py`
- Modify: `docs/API_CONTRACT.md`
- Generated after Pydantic is GREEN: `contracts/openapi.json`, `contracts/generated/**`
- Create tests listed in File Structure Map
- Create: `apps/web/src/api/comparison.ts`
- Modify: `apps/web/src/api/queryKeys.ts`
- Create: `apps/web/src/ui/statistics/SavedComparisonActions.tsx`
- Create frontend saved-comparison tests
- Evidence: `.agent/evidence/2026-09-13-phase7-p7-05-saved-comparisons.md`

**Backend interfaces:**

```py
ComparisonKind = Literal["weapon", "attachment"]

@dataclass(frozen=True)
class SavedComparison:
    comparison_id: str
    auth_subject: str
    title: str
    comparison_kind: ComparisonKind
    platform: str
    account_id: str
    player_name: str | None
    parent_weapon_item_id: str | None
    item_ids: tuple[str, ...]
    created_at: datetime
    updated_at: datetime

class ComparisonRepository:
    def list_for_subject(self, auth_subject: str, limit: int = 20) -> Sequence[SavedComparison]: ...
    def count_for_subject(self, auth_subject: str) -> int: ...
    def create(self, comparison: SavedComparison) -> SavedComparison: ...
    def rename(self, auth_subject: str, comparison_id: str, title: str) -> SavedComparison | None: ...
    def delete(self, auth_subject: str, comparison_id: str) -> bool: ...
```

`ComparisonService` owns input validation and `uuid4()` generation. Repository queries/mutations always include `auth_subject` where an existing comparison is addressed.

**Pydantic contract:**

```py
ComparisonKindLiteral = Literal["weapon", "attachment"]

class CreateSavedComparisonRequest(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    comparison_kind: ComparisonKindLiteral
    platform: str
    account_id: str
    parent_weapon_item_id: str | None = None
    item_ids: list[str] = Field(min_length=2, max_length=4)

class UpdateSavedComparisonRequest(BaseModel):
    title: str = Field(min_length=1, max_length=80)

class SavedComparisonItem(BaseModel):
    comparison_id: str
    title: str
    comparison_kind: ComparisonKindLiteral
    platform: str
    account_id: str
    player_name: str | None = None
    parent_weapon_item_id: str | None = None
    item_ids: list[str]
    created_at: str
    updated_at: str

class SavedComparisonsResponse(BaseModel):
    items: list[SavedComparisonItem] = Field(default_factory=list)
```

`auth_subject` is deliberately absent from every public request/response model.

**Error codes:**

- `SAVED_COMPARISON_NOT_FOUND` -> 404 for missing or other-owner IDs.
- `SAVED_COMPARISON_LIMIT_REACHED` -> 409 at 20 records.
- `INVALID_COMPARISON` -> 422 for duplicate operands/context mismatch not already caught by Pydantic shape.
- existing JWT failure semantics remain unchanged.

- [ ] **Step 1: RED model/migration/repository tests**
  - Assert exactly two new `app` tables and required constraints.
  - Upgrade an existing Phase 6 DB head to Phase 7 head without reset.
  - Create/list/rename/delete owner A.
  - Owner B cannot read/mutate owner A by comparison id.
  - 20-record cap rejects 21st and does not prune.
  - duplicate operand / bad parent rule rejected.
  - deleting subject data removes parent + cascading items.

- [ ] **Step 2: Run backend RED**

```text
uv run --project backend pytest backend/tests/test_phase7_saved_comparison_models.py backend/tests/test_phase7_saved_comparison_migration.py backend/tests/test_phase7_saved_comparison_repository.py -q
```

- [ ] **Step 3: Implement migration/models/repository/service minimally**
  - No auth-table FK/read.
  - No metric snapshot columns.
  - No unrelated indexes.
  - No database reset.

- [ ] **Step 4: Add RED route/auth contract tests**
  - No `auth_subject` accepted in body/query/path.
  - principal `sub` controls ownership.
  - list/create/rename/delete shape.
  - other-owner ID -> same 404 as absent.
  - account cleanup covers saved comparisons.

- [ ] **Step 5: Implement routes/dependency wiring and generate contract**

```text
python tools/projectctl.py generate-contract
python tools/projectctl.py verify-contract
```

Update `docs/API_CONTRACT.md` only after generated shapes are final.

- [ ] **Step 6: Add frontend API RED then GREEN**
  - `comparison.ts` imports only generated schema types.
  - Every protected request uses `withServiceToken`.
  - one-401-retry remains owned by existing token helper.
  - stable query key `accountQueryKeys.comparisons()`.

- [ ] **Step 7: Integrate `SavedComparisonActions`**
  - Signed out: public comparison still works; save action communicates auth requirement.
  - Signed in: save recipe, list current saved recipes, rename title, delete.
  - Persistence failure is non-blocking to current public comparison.

- [ ] **Step 8: Run P7 persistence GREEN matrix**

```text
uv run --project backend pytest backend/tests/test_phase7_saved_comparison_models.py backend/tests/test_phase7_saved_comparison_migration.py backend/tests/test_phase7_saved_comparison_repository.py backend/tests/test_phase7_saved_comparison_routes.py -q
uv run --project backend pytest backend/tests/test_account_repository.py backend/tests/test_account_service.py backend/tests/test_account_routes.py -q
uv run --project backend ruff check backend
uv run --project backend mypy backend/src
python tools/projectctl.py verify-contract
python tools/projectctl.py verify-auth-schema
python tools/projectctl.py verify-security
corepack pnpm --filter @pubg-insight/web exec vitest run tests/product/saved-comparison-api.test.ts tests/product/saved-comparison-ui.test.tsx
corepack pnpm --filter @pubg-insight/web run typecheck
```

- [ ] **Step 9: Evidence/checkpoint and advance to P7-06**

---

## Task 5 — P7-06: Complete state matrix and separate Phase 7 visual/motion acceptance

**Files:**
- Extend/create Phase 7 product tests and stories only.
- Create: `apps/web/tests/visual/phase7/detailed-statistics.spec.ts`
- Modify statistics CSS/components only as required by failing Phase 7 state/visual tests.
- Evidence: `.agent/evidence/2026-09-13-phase7-p7-06-states-visual.md`

- [ ] **Step 1: RED state-matrix tests**
  Cover:
  - pending, partial, stale;
  - empty matches/weapons/attachments;
  - sparse sample;
  - unknown IDs;
  - null denominator metrics;
  - comparison <2 operands;
  - incompatible selection;
  - max-four reached;
  - selected item disappeared after refresh;
  - metric-version mismatch;
  - signed-out save;
  - persistence failure while public data stays visible.

- [ ] **Step 2: Minimal state UX fixes only**
  - Reuse `StateNotice` where semantics fit.
  - Keep usable partial/stale tables visible.
  - No generic full-page error replacement when usable data exists.

- [ ] **Step 3: Phase 7 visual suite**
  Required deterministic states:
  - 390 dark/light ready dense;
  - 1024 dark/light ready dense;
  - 1440 dark/light ready dense;
  - partial/sparse at representative viewport;
  - comparison 4 operands desktop;
  - comparison mobile matrix;
  - unknown/null representative state.

- [ ] **Step 4: Run visual/motion/accessibility regressions**

```text
corepack pnpm --filter @pubg-insight/web run storybook:build
corepack pnpm --filter @pubg-insight/web exec playwright test --config playwright.visual.config.ts
python tools/projectctl.py visual
python tools/projectctl.py verify-ui
```

The existing `visual` gate must still leave accepted old goldens unchanged; Phase 7 tests are added separately and only promoted after explicit review.

- [ ] **Step 5: Evidence/checkpoint and advance to P7-07**

---

## Task 6 — P7-07: Deterministic Phase 7 E2E and executable gate

**Files:**
- Create: `apps/web/tests/phase7-e2e/detailed-statistics.spec.ts`
- Create: `apps/web/tests/phase7-e2e/saved-comparison.spec.ts`
- Create: `apps/web/playwright.phase7.config.ts`
- Modify: `tests/test_projectctl.py`
- Modify: `tools/projectctl.py`
- Evidence: `.agent/evidence/2026-09-13-phase7-p7-07-e2e-gate.md`

- [ ] **Step 1: Write RED `projectctl` contract tests first**
  Define the exact future command name:

```text
python tools/projectctl.py verify-detailed-statistics
```

Contract tests must require it to aggregate existing executable checks rather than inspect source with superficial grep only.

Minimum gate checks:

1. generated API contract drift;
2. Phase 7 dense/comparison product tests;
3. saved-comparison backend schema/repository/route tests;
4. Phase 7 browser E2E;
5. Phase 7 visual suite command/result.

The handler must not start Docker, reset databases, mutate snapshots, mutate fixtures, or call live PUBG.

- [ ] **Step 2: Run the gate tests and require RED because handler is absent**

```text
uv run --project backend python -m pytest -o pythonpath=. tests/test_projectctl.py -k "detailed_statistics" -q
```

- [ ] **Step 3: Build deterministic Phase 7 browser E2E**
  `detailed-statistics.spec.ts` proves:
  - primary player result -> `상세 통계`;
  - provenance visible;
  - placement chart/table visible;
  - weapon selection -> one attachment context;
  - 2..4 weapon comparison;
  - incompatible/max selection behavior;
  - return to primary.

  `saved-comparison.spec.ts` proves:
  - public comparison works signed out;
  - authenticated save -> reload -> recipe present;
  - rename -> reload;
  - signout/signin -> persistence;
  - user B cannot observe user A recipe;
  - delete removes recipe;
  - account-data cleanup removes saved comparisons.

No external PUBG/OAuth/mail network is required.

- [ ] **Step 4: Implement minimum `projectctl` aggregator and make contract tests GREEN**
  Reuse the existing `Check`/run/print pattern.
  Do not duplicate test logic in Python.

- [ ] **Step 5: Run complete P7 candidate gates**

```text
python tools/projectctl.py verify-detailed-statistics
python tools/projectctl.py verify-contract
python tools/projectctl.py verify-auth
python tools/projectctl.py verify-auth-schema
python tools/projectctl.py verify-security
python tools/projectctl.py verify-data
python tools/projectctl.py verify-ingestion
python tools/projectctl.py verify-ui
python tools/projectctl.py verify-vertical-slice
python tools/projectctl.py verify-core-features
python tools/projectctl.py visual
```

- [ ] **Step 6: Evidence/checkpoint and advance to P7-08**

---

## Task 7 — P7-08: Full Phase 7 acceptance and terminal handoff

**Files:**
- Evidence: `.agent/evidence/2026-09-13-phase7-p7-08-acceptance.md`
- Update: `.agent/workplan.json`, `.agent/handoff.md`, `.agent/checkpoint.json`
- Production changes only if a fresh failing acceptance gate requires a bounded corrective P7 step recorded in the ledger first.

- [ ] **Step 1: Fresh full regression matrix**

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
python tools/projectctl.py verify-detailed-statistics
uv run --project backend pytest backend/tests -q
uv run --project backend python -m pytest -o pythonpath=. tests/test_projectctl.py -q
uv run --project backend ruff check backend tools/projectctl.py tests/test_projectctl.py
uv run --project backend mypy backend/src
corepack pnpm --filter @pubg-insight/web exec vitest run
corepack pnpm --filter @pubg-insight/web run typecheck
corepack pnpm --filter @pubg-insight/web run build
corepack pnpm --filter @pubg-insight/web run storybook:build
corepack pnpm install --frozen-lockfile
uv sync --project backend --locked
git diff --check
```

Bring Local Parity up explicitly, run `verify-parity --env-file .env.example`, then restore the prior Local Fast runtime without resetting volumes.

- [ ] **Step 2: Security/data/product review**
  Confirm with source and tests:
  - no `auth_subject` in saved-comparison requests;
  - every existing-record query/mutation owner-scoped;
  - account cleanup deletes comparison rows;
  - no metric snapshot second truth source;
  - no formula/version change;
  - no population/causal/winner claims;
  - signed-out dense/comparison remains public;
  - no dependency/lock drift.

- [ ] **Step 3: Explicit final visual review**
  Review Phase 7 canonical candidates at 390/1024/1440 Dark/Light plus partial/sparse/comparison states. Rejection creates a bounded P7 corrective ledger step; do not alter old accepted goldens.

- [ ] **Step 4: Terminal state only after all acceptance is fresh GREEN**
  - Mark every P7 task/step done.
  - Set `current_task_id=null`, `current_step_id=null`.
  - Write final acceptance evidence and COMPLETE handoff.
  - Create terminal checkpoint.
  - Run `python tools/projectctl.py verify-state` and require `CHECKPOINT_MATCH`.
  - `python tools/projectctl.py context` should then intentionally return the terminal “new task contract not issued” blocker for Phase 8, matching the continuation protocol.

---

## Self-review against the Phase 7 design

- Dense route is explicit and does not replace primary UX: covered by Task 2.
- Full frozen metrics + provenance: Tasks 1-2.
- Raw recent-placement chart only, no new metric: Tasks 1-2.
- Compatible 2..4 weapon/attachment comparison with no score/winner: Task 3.
- Saved recipe, not metric snapshot: Task 4.
- JWT-sub ownership / cross-user isolation / account cleanup: Task 4 + Task 7.
- Signed-out public analytics: Tasks 2-4 + E2E Task 6.
- State matrix / unknown/null/partial/stale: Task 5.
- Separate Phase 7 visual suite and old golden immutability: Task 5 + Task 7.
- Non-stub deterministic project gate: Task 6.
- Full inherited acceptance/parity: Task 7.
- Cross-player/season/ranked/lifetime/exports/share URLs remain absent by design.

No placeholder implementation step or unspecified new dependency is required by this plan.
