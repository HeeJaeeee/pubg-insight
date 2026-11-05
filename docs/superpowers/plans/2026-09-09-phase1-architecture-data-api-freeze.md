# Phase 1 Architecture / Data / API Freeze Implementation Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

> **For agentic workers:** Execute this plan strictly task-by-task from `.agent/workplan.json`. Do not create alternate architecture or reorder tasks. Repository Source of Truth and `.agent/task.yaml` override model preference.

**Goal:** Turn the Phase 0 architecture/data/API skeleton into a source-accurate, versioned, executable Phase 1 contract baseline with deterministic fixtures, metric definitions, OpenAPI generation, generated frontend types, contract drift detection, and fresh evidence.

**Architecture:** Preserve the already-approved ownership boundaries: Better Auth owns `auth`, FastAPI/Alembic owns `app`, FastAPI/Pydantic owns product REST schemas, raw PUBG payloads are normalized before analytics, and generated OpenAPI is the only frontend REST type source. Phase 1 freezes contracts and offline evidence; it does not implement live PUBG ingestion, Better Auth flows, product UI, or production migrations.

**Tech Stack:** Python 3.13.15, FastAPI 0.141.1, Pydantic 2.13.5, SQLAlchemy 2.0.52, pytest 9.1.1, TypeScript 5.9.3 fallback, openapi-typescript 7.13.0, openapi-fetch 0.17.0, existing `projectctl` gates.

**Spec:** `PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md` Phase 1 + `docs/PRODUCT.md` + `docs/ARCHITECTURE.md` + `docs/DATA_DEFINITIONS.md` + `docs/API_CONTRACT.md`.

## Global constraints

1. No dependency additions or upgrades. Existing frozen locks remain unchanged.
2. No architecture ownership change without ADR/Exception path.
3. No Better Auth implementation, OAuth, TOTP, Turnstile, HIBP, or account UI in Phase 1; those belong to Phase 3.
4. No live PUBG ingestion/job implementation in Phase 1; those belong to Phase 4.
5. No product UI or visual foundation in Phase 1; those belong to Phase 2 and later.
6. No production DB migration or schema reset. `auth` remains Better Auth-owned; `app` remains FastAPI/Alembic-owned.
7. Do not fabricate PUBG upstream fields. If a required field/event shape cannot be verified from an authoritative upstream reference or source-accurate fixture, mark the affected subtask BLOCKED and record the missing evidence.
8. Do not describe 32-match sample metrics as population-wide truth.
9. Unknown item IDs must remain processable as `UNKNOWN`; they must not crash fixture replay.
10. Raw PUBG payloads must not become React/API contract objects directly.
11. Product response TypeScript interfaces must be generated from FastAPI/Pydantic OpenAPI; no handwritten duplicates.
12. Every meaningful discovered subtask must be recorded in `.agent/workplan.json` before implementation.
13. Every verified subtask boundary requires a fresh durable checkpoint and `verify-state` must be `CHECKPOINT_MATCH` before handoff.
14. Existing Phase 0 DONE entries are historical facts; do not restart or rewrite them unless fresh evidence proves them invalid.

---

## Task P1-01: Architecture ownership and authentication boundary freeze

**Primary files**
- Modify: `docs/ARCHITECTURE.md`
- Modify: `docs/API_CONTRACT.md`
- Modify if necessary: `docs/DATA_DEFINITIONS.md`
- Create/modify only if executable contract code is needed: `backend/src/pubg_insight/authz/**`, `backend/src/pubg_insight/domain/**`
- Test: `backend/tests/**`

**Produces**
- Explicit database ownership contract.
- Explicit identity/authentication boundary contract.
- Explicit product API ownership/routing contract.
- Architecture review evidence with no unresolved ownership contradiction.

### P1-01-01 Fresh Phase 1 baseline
- Run `python tools/projectctl.py context` and read the complete output.
- Read all `.agent/task.yaml` required docs.
- Run `python tools/projectctl.py verify-state`; require `CHECKPOINT_MATCH` before changes.
- Inspect current architecture/API/data docs, current FastAPI app/settings, tests, contract directory, and Git state.
- Run fresh Phase 0 regression baseline: doctor, verify, pytest, Ruff, strict mypy. Do not alter runtime topology to make the baseline pass.

### P1-01-02 Freeze database ownership and identity references
Document and test the following invariants without creating production tables:
- Better Auth is the sole migration/write owner of PostgreSQL `auth`.
- FastAPI/Alembic is the sole migration/write owner of PostgreSQL `app`.
- FastAPI must not ORM-map Better Auth tables as an authentication shortcut.
- Product rows refer to authenticated users only by opaque `auth_subject`.
- No password, OAuth token, Better Auth session, or auth-row duplication exists in the app model.
- Cross-schema direct writes are prohibited.
- Account deletion/application purge coordination remains idempotent and is implemented in its later feature phase, not here.

### P1-01-03 Freeze JWT/JWKS and routing boundary
Document and, where appropriate, express as testable interfaces:
- Browser session Source of Truth: Better Auth HttpOnly cookie at Next.js.
- FastAPI protected endpoints: short-lived Bearer JWT from Better Auth JWT plugin.
- FastAPI must validate `iss`, `aud`, `exp`, `sub`, `kid`, and signature through JWKS.
- Unknown `kid`: at most one bounded JWKS refresh per verification attempt.
- FastAPI never receives Better Auth signing private material.
- `/api/auth/*` -> Next.js/Better Auth; `/api/v1/*` -> FastAPI; `/*` -> Next.js.
- Phase 1 freezes the boundary only; cryptographic verification implementation is Phase 3.

### P1-01-04 Architecture review gate
- Verify no Phase 0 architecture invariant was silently changed.
- If a real contradiction appears, use the existing ADR/Exception path; do not patch around it.
- Record fresh evidence and checkpoint before advancing.

**Acceptance**
- DB ownership and auth boundary are explicit enough that a later worker cannot reasonably infer an alternate ownership model.
- No Phase 3 auth implementation has leaked into Phase 1.
- Existing quality gates remain GREEN.

---

## Task P1-02: Telemetry domain and metric-definition freeze

**Primary files**
- Modify: `docs/DATA_DEFINITIONS.md`
- Modify if domain types are required for executable tests: `backend/src/pubg_insight/domain/**`
- Modify if normalized event/state contracts are required: `backend/src/pubg_insight/telemetry/**`
- Modify if pure metric contracts are required: `backend/src/pubg_insight/analytics/**`
- Test: `backend/tests/**`
- Fixture inputs: `tests/fixtures/pubg/**`

**Produces**
- Versioned normalized telemetry/domain contract.
- Versioned metric formulas for approved minimum weapon/attachment outputs.
- Explicit duplicate/partial/unknown/window semantics.

### P1-02-01 Verify upstream evidence vocabulary before defining fields
Before adding normalized fields, inspect authoritative PUBG Game Data/Telemetry semantics and repository source-accurate fixtures. Do not invent event keys or nested field names. The minimum evidence categories required by the product are player/match identity, placement, weapon attribution, attack/damage/kill evidence, and attachment attach/detach state.

If any required upstream evidence cannot be verified, set this subtask BLOCKED with the exact missing field/event reference. Do not fabricate a fixture to unblock yourself.

### P1-02-02 Freeze normalized domain/event contract
The normalized layer must separate upstream wire names from analytics objects. At minimum define stable internal concepts for:
- player reference
- match reference
- match result / placement
- weapon reference with raw upstream ID retained
- attachment reference with raw upstream ID retained
- weapon-use evidence
- damage evidence
- kill evidence
- attachment state transition
- partial/unknown evidence marker

Unknown item IDs normalize to `UNKNOWN` while retaining the raw ID.

### P1-02-03 Freeze match eligibility and provenance
Canonical recent analysis window:
- at most 32 most-recent eligible matches per player query.
- `sample_size`: number of matches selected into the requested analysis sample.
- `valid_match_count`: matches with sufficient required evidence for the metric family.
- `partial_match_count`: selected matches missing required telemetry/evidence and therefore not silently treated as valid.
- Preserve `window_start`, `window_end`, `updated_at`, `parser_version`, and `metric_definition_version`.
- Sparse samples are valid when provenance exposes them.

### P1-02-04 Freeze weapon metrics
The minimum canonical outputs are:
- `usage_match_count`: distinct valid matches in which normalized telemetry proves the player used the weapon. Inventory/equip presence alone is insufficient.
- `usage_rate`: `usage_match_count / valid_match_count`, null/not-applicable when denominator is zero.
- `kills`: normalized kill events attributed to the weapon for the player.
- `damage`: normalized player-caused damage attributed to the weapon; self/environmental damage must not be misattributed.
- placement-oriented outputs: descriptive sample statistics only, at minimum `average_placement_when_used` and `top10_rate_when_used`; never describe these as causal weapon effectiveness or population-wide performance.

The exact upstream evidence mapping for each numerator must be supported by source-accurate fixtures/tests before this subtask is DONE.

### P1-02-05 Freeze attachment metrics
Attachment analytics are evaluated as weapon+attachment state, not simple inventory presence.
- Reconstruct active attachment state from normalized attach/detach transitions.
- A weapon+attachment combination counts as used only when that attachment is active at a qualifying weapon-use evidence point.
- `attachment_usage_match_count`: distinct weapon-usage matches meeting the condition above.
- `attachment_usage_rate`: `attachment_usage_match_count / weapon_usage_match_count` for the analyzed weapon/sample, null when denominator is zero.
- Placement-oriented attachment outputs use only attachment-usage matches and remain descriptive sample statistics.
- Missing attach/detach evidence yields partial/unknown state rather than invented certainty.

### P1-02-06 Freeze duplicate/partial/unknown rules and metric versions
- Duplicate telemetry fragments must not double-count events.
- Partial matches are surfaced and excluded from denominators that require missing evidence.
- Unknown IDs remain ingestible/replayable.
- Initial parser/metric versions are explicit stable identifiers; later semantic changes require version increment and test updates with evidence.

**Acceptance**
- Every approved metric has numerator, denominator, eligibility, required event evidence, duplicate behavior, partial behavior, unknown behavior, and window semantics.
- No formula depends on unverified upstream field names.
- Pure deterministic tests cover zero denominator, sparse sample, partial match, unknown ID, and duplicate evidence cases.

---

## Task P1-03: Deterministic PUBG fixture and replay baseline

**Primary files**
- Modify: `tests/fixtures/pubg/README.md`
- Create: `tests/fixtures/pubg/manifest.json`
- Create source-accurate representative files under `tests/fixtures/pubg/`
- Create/modify minimal offline replay/validation code under `backend/src/pubg_insight/pubg/**`, `domain/**`, or `telemetry/**` only as required by this phase
- Test: `backend/tests/**`

**Produces**
- Provenance-bearing canonical fixture set.
- Offline deterministic replay proving normalized contract and metric semantics.

### P1-03-01 Fixture provenance manifest
`manifest.json` must identify, for every fixture group:
- source/API/event family
- acquisition/reference provenance sufficient to establish field authenticity
- capture/reference date or version where available
- purpose
- parser/metric versions consuming it
- whether identifiers were safely minimized/redacted without changing semantic fields

Do not store API keys, auth tokens, private user data, or unnecessary identifiers.

### P1-03-02 Player/season/ranked representative fixtures
Create only source-accurate minimal payloads needed to freeze contracts. Do not make live network access part of tests.

### P1-03-03 Match and telemetry representative fixtures
Minimum telemetry families needed by Phase 1 metric evidence:
- attack/use evidence where authoritative semantics require it
- attach
- detach
- damage
- kill
- match/player placement evidence

Fixture fields must be copied/curated from authoritative source shapes, not invented from memory.

### P1-03-04 Unknown/partial/duplicate fixtures
Add explicit deterministic cases for:
- unknown weapon or attachment ID
- missing event/evidence causing partial metric state
- duplicate event fragment that must not double-count
- zero-denominator/sparse sample

### P1-03-05 Offline replay validator
Implement only enough normalizer/replay logic to prove the Phase 1 domain/formula contract. Do not build the Phase 4 live PUBG client, retry/rate-limit pipeline, RQ ingestion, or production repository persistence here.

### P1-03-06 Fixture replay gate
Run deterministic fixture replay with no network dependency. All expected normalized outputs and metric values must be asserted, not snapshot-blessed without review.

**Acceptance**
- Fixture replay is deterministic and network-free.
- Unknown/partial/duplicate behavior is executable, not prose-only.
- Fixture provenance is sufficient to prevent a later worker from silently replacing source semantics.

---

## Task P1-04: `/api/v1` Pydantic/OpenAPI/generated-client baseline

**Primary files**
- Modify: `docs/API_CONTRACT.md`
- Create/modify: `backend/src/pubg_insight/api/**`
- Create/modify: `backend/src/pubg_insight/domain/**` only for response/domain models shared by the API boundary
- Create: `contracts/openapi.json`
- Generate: `contracts/generated/**`
- Modify: `contracts/README.md`
- Modify/create: `apps/web/src/api/**`
- Modify scripts only where needed: `package.json`, `apps/web/package.json`, `tools/projectctl.py`
- Test: `backend/tests/**`, `tests/test_projectctl.py`, frontend typecheck

**Produces**
- Initial versioned endpoint inventory.
- Real Pydantic response/request schema baseline.
- Deterministic OpenAPI generation.
- Generated TypeScript client types.
- Contract drift gate.

### P1-04-01 Freeze initial endpoint inventory
The initial `/api/v1` inventory must cover the approved public product objects without implementing live data retrieval:
- player lookup/summary
- season summary
- ranked summary
- lifetime summary where upstream supports it
- recent match collection
- match detail
- weapon analytics
- attachment analytics

Endpoint names/parameters must be documented once in `docs/API_CONTRACT.md` and implemented consistently in the Pydantic/FastAPI contract. Do not add account-management endpoints under FastAPI; Better Auth owns auth/account management under `/api/auth/*`.

### P1-04-02 Define canonical Pydantic contract models
Response models must carry appropriate provenance/state fields and distinguish normal, partial, stale/cached metadata, unknown item representation, and non-sensitive errors where relevant. Do not duplicate raw PUBG payload shapes as public API models.

### P1-04-03 Materialize FastAPI contract routes without fake data
Route declarations may exist to generate/validate OpenAPI, but Phase 1 must not invent successful product payloads or call live PUBG services. If an executable handler is required, it must explicitly represent not-yet-materialized feature behavior rather than returning fabricated analytics.

### P1-04-04 Generate deterministic OpenAPI
Add a repository command that generates `contracts/openapi.json` from the actual FastAPI/Pydantic application contract. Stable generation must not depend on current time, network, or mutable external state.

### P1-04-05 Generate TypeScript REST types/client boundary
Use pinned `openapi-typescript`/`openapi-fetch` only. Generated files live under `contracts/generated/`; project API wrappers live under `apps/web/src/api/`. Do not hand-author duplicate response interfaces.

### P1-04-06 Contract drift test/gate
Materialize protocol-owned `verify-contract` if still a stub. It must be read-only and fail when regenerated OpenAPI/generated TypeScript differs from tracked canonical output. Do not weaken comparison to whitespace-insensitive or partial checks merely to obtain GREEN unless the generator itself provides canonical deterministic formatting.

### P1-04-07 Fixture-backed contract examples
Use deterministic fixture/replay outputs to prove that canonical Pydantic responses can represent normal, partial, sparse, and unknown-item states. No network dependency.

**Acceptance**
- OpenAPI is generated from FastAPI/Pydantic rather than handwritten.
- Generated TypeScript matches OpenAPI exactly under the drift gate.
- No raw product `fetch()` is introduced in feature components.
- No live PUBG/auth feature implementation is pulled forward.

---

## Task P1-05: Phase 1 freeze review and terminal handoff

**Primary files**
- `docs/ARCHITECTURE.md`
- `docs/DATA_DEFINITIONS.md`
- `docs/API_CONTRACT.md`
- `docs/quality/QUALITY_GATES.md` only if a protocol-owned gate is materialized
- `.agent/workplan.json`
- `.agent/handoff.md`
- `.agent/evidence/**`
- `.agent/checkpoint.json` through `projectctl checkpoint`

### P1-05-01 Architecture review
Confirm there is no unresolved ownership/auth/data-flow contradiction and no unauthorized architecture change.

### P1-05-02 Contract test skeleton review
Confirm executable tests cover domain/formulas/OpenAPI drift and fixture replay. Tests may be small, but required semantics must not exist only as prose.

### P1-05-03 Fixture replay exit gate
Run the canonical network-free fixture replay and require GREEN.

### P1-05-04 Full regression
At minimum run fresh:
- `python tools/projectctl.py doctor`
- `python tools/projectctl.py preflight`
- `python tools/projectctl.py verify`
- `python tools/projectctl.py verify-contract`
- `backend/.venv/Scripts/python.exe -m pytest -q backend/tests tests/test_projectctl.py`
- Ruff
- strict mypy
- `corepack pnpm install --frozen-lockfile`
- `uv sync --locked --project backend`
- frontend typecheck
- `git diff --check`
- `python tools/projectctl.py verify-state` after the final checkpoint

Existing Phase 0 parity runtime need not be torn down/rebuilt unless Phase 1 changes an applicable runtime contract or a gate requires it. Do not stop/remove persistent volumes as incidental cleanup.

### P1-05-05 Terminal Phase 1 handoff
Only when every Phase 1 exit criterion is freshly GREEN:
- mark all Phase 1 workplan tasks/steps DONE;
- set `current_task_id` and `current_step_id` to null;
- create fresh evidence and checkpoint;
- require `CHECKPOINT_MATCH`;
- update `.agent/handoff.md` to DONE;
- stop and wait for the orchestrator to issue Phase 2. Do not invent Phase 2 tasks.

**Phase 1 exit criteria**
- DB/auth/API ownership architecture review GREEN.
- Canonical normalized telemetry/domain contract frozen.
- Required weapon/attachment metrics versioned with executable semantics.
- Source-accurate deterministic fixtures with provenance exist.
- Fixture replay GREEN.
- Initial `/api/v1` inventory/Pydantic/OpenAPI/generated TypeScript baseline exists.
- Contract drift gate GREEN.
- No unresolved Phase 1 contradiction or fabricated upstream field.
- Fresh regression/evidence/checkpoint GREEN.

## Explicitly deferred after Phase 1
- Phase 2: production visual tokens, typography, Astryx boundary implementation, Motion foundation, responsive/Storybook/visual golden.
- Phase 3: Better Auth runtime/auth schema/email/social/session/2FA/admin/abuse controls.
- Phase 4: live PUBG client, rate limiting, match/telemetry ingestion, RQ production pipeline, persistence.
- Phase 5+: production vertical slice and feature UI.

A worker must not pull any of these forward merely because doing so appears convenient.