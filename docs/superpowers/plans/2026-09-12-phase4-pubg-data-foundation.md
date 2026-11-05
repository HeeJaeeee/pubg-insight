# Phase 4 PUBG Data Foundation Implementation Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Materialize the production PUBG client, rate-limit boundary, normalized app-schema persistence, RQ ingestion orchestration, and deterministic fixture pipeline required by Phase 4 without implementing the Phase 5 public data vertical slice.

**Architecture:** The backend keeps Phase 1 parser/metric semantics frozen at `1.0.0`. A server-only `PubgClient` validates upstream requests, classifies rate limits/errors, and feeds player/match normalizers; the existing telemetry parser produces normalized evidence persisted atomically in PostgreSQL schema `app`. RQ schedules one player-discovery job and bounded per-match jobs, while deterministic tests use `httpx.MockTransport` and the pinned repository fixtures instead of live network data.

**Tech Stack:** Python 3.13.15, FastAPI 0.141.1, Pydantic 2.13.5, SQLAlchemy 2.0.52, Alembic 1.19.2, HTTPX 0.28.1, Redis client 8.1.0, RQ 2.12.0, PostgreSQL 18.6, Redis 8.10.1, pytest 9.1.1, Ruff 0.16.6, mypy 2.3.1.

**Spec:** `docs/superpowers/specs/2026-09-12-phase4-pubg-data-foundation-design.md`

## Global Constraints

1. Run `python tools/projectctl.py context` before every implementation worker edits; require `verify-state = CHECKPOINT_MATCH` before starting a new durable subtask.
2. Phase 0–3 DONE history is immutable without fresh contradictory evidence.
3. No dependency addition, removal, upgrade, or lockfile drift is authorized in Phase 4. The frozen backend graph already contains HTTPX, SQLAlchemy, Alembic, Redis, and RQ.
4. Better Auth alone owns PostgreSQL schema `auth`; Phase 4 may only migrate/write schema `app` through Alembic.
5. Do not modify Phase 1 parser/metric semantics or versions (`parser_version=1.0.0`, `metric_definition_version=1.0.0`).
6. Existing canonical PUBG fixtures are frozen by default. Never replace expected evidence to obtain GREEN.
7. Raw PUBG API/telemetry documents are never product DB models or frontend/API contracts.
8. PUBG API keys are server-only; no URL/query/log/client exposure.
9. Upstream redirect destinations are revalidated; telemetry hosts are allowlisted; automatic redirect following is prohibited.
10. RQ uses JSONSerializer, deterministic idempotent job IDs, explicit timeout, bounded retry, failed registry observability, and duplicate-ingestion protection.
11. User/API request paths must never serially wait for up to 32 telemetry downloads. Match ingestion is asynchronous and bounded by queue/worker concurrency.
12. Phase 4 does not implement the Phase 5 public product response bodies or frontend vertical slice.
13. Existing Phase 2 visual goldens and Phase 3 auth/security behavior are frozen.
14. This repository is intentionally unborn. The repository-owned ledger/checkpoint workflow replaces template commit steps: after every durable verified subtask, advance `.agent/workplan.json`, write evidence, run `projectctl checkpoint`, and require `verify-state = CHECKPOINT_MATCH`.

---

### Task 1: Phase 4 baseline and upstream client boundary

**Files:**
- Modify: `.env.example`
- Modify: `backend/src/pubg_insight/settings.py`
- Create: `backend/src/pubg_insight/pubg/__init__.py`
- Create: `backend/src/pubg_insight/pubg/errors.py`
- Create: `backend/src/pubg_insight/pubg/validation.py`
- Create: `backend/src/pubg_insight/pubg/client.py`
- Test: `backend/tests/test_pubg_client.py`

**Interfaces:**
- Produces `PubgClient`, `PubgClientConfig`, typed upstream exceptions, `validate_platform()`, `validate_player_name()`.
- `PubgClient` exposes `get_player(platform, player_name)`, `get_match(platform, match_id)`, `get_telemetry(url)` and accepts an optional injected `httpx.Client`/transport for deterministic tests.
- Later tasks consume returned JSON objects only through normalizers; repository code never receives raw upstream documents.

- [ ] **Step 1: Run fresh Phase 3 terminal baseline**

Run:
```text
python tools/projectctl.py context
python tools/projectctl.py verify-state
python tools/projectctl.py doctor
python tools/projectctl.py verify
python tools/projectctl.py verify-contract
python tools/projectctl.py verify-auth
python tools/projectctl.py verify-security
```

Expected: Phase 3 terminal history remains DONE, the new Phase 4 pointer is current, and inherited gates are GREEN.

- [ ] **Step 2: Write RED validation/client tests**

`backend/tests/test_pubg_client.py` must cover at least:

```python
def test_supported_platforms_are_explicit() -> None:
    for value in ("steam", "kakao", "psn", "xbox"):
        assert validate_platform(value) == value
    with pytest.raises(PubgValidationError):
        validate_platform("../../steam")


def test_player_name_rejects_control_characters() -> None:
    with pytest.raises(PubgValidationError):
        validate_player_name("name\x00bad")


def test_api_key_is_authorization_header_not_url() -> None:
    seen: list[httpx.Request] = []
    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={"data": []})
    client = PubgClient(
        PubgClientConfig.for_test(api_key="server-secret"),
        transport=httpx.MockTransport(handler),
    )
    client.get_player("steam", "WiskyNINJA")
    assert seen[0].headers["Authorization"] == "Bearer server-secret"
    assert "server-secret" not in str(seen[0].url)


def test_telemetry_redirect_revalidates_allowed_host() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(302, headers={"Location": "https://evil.example/telemetry.json"})
    client = PubgClient(
        PubgClientConfig.for_test(api_key="server-secret"),
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(PubgUnsafeRedirect):
        client.get_telemetry(
            "https://telemetry-cdn.pubg.com/steam/fixture-telemetry.json"
        )
```

Run:
```text
uv run --project backend pytest backend/tests/test_pubg_client.py -q
```
Expected: RED because the PUBG client boundary does not exist.

- [ ] **Step 3: Implement configuration and validation**

Add safe placeholders to `.env.example`:

```text
PUBG_API_KEY=
PUBG_API_BASE_URL=https://api.pubg.com
PUBG_TELEMETRY_ALLOWED_HOSTS=telemetry-cdn.pubg.com
PUBG_HTTP_CONNECT_TIMEOUT_SECONDS=5
PUBG_HTTP_READ_TIMEOUT_SECONDS=20
PUBG_HTTP_MAX_REDIRECTS=3
PUBG_API_MAX_BYTES=8388608
PUBG_TELEMETRY_MAX_BYTES=134217728
```

`settings.py` must keep the API key out of repr/log output and parse the host allowlist as a tuple.

- [ ] **Step 4: Implement the minimal safe `PubgClient`**

Required behavior:

```python
class PubgClient:
    def get_player(self, platform: str, player_name: str) -> dict[str, object]:
        platform = validate_platform(platform)
        player_name = validate_player_name(player_name)
        return self._request_object(
            f"{self._config.api_base_url}/shards/{platform}/players",
            params={"filter[playerNames]": player_name},
            response_kind="api",
        )

    def get_match(self, platform: str, match_id: str) -> dict[str, object]:
        platform = validate_platform(platform)
        return self._request_object(
            f"{self._config.api_base_url}/shards/{platform}/matches/{quote(match_id, safe='')}",
            params=None,
            response_kind="api",
        )

    def get_telemetry(self, url: str) -> list[dict[str, object]]:
        return self._request_event_array(url, response_kind="telemetry")
```

Construct the internal HTTP client with `httpx.Client(follow_redirects=False, timeout=httpx.Timeout(connect=config.connect_timeout_seconds, read=config.read_timeout_seconds, write=config.connect_timeout_seconds, pool=config.connect_timeout_seconds))`; manually process at most the configured redirect count and revalidate every destination. API calls may only target the configured API origin; telemetry calls may only target HTTPS and the configured telemetry host allowlist outside local test transport.

- [ ] **Step 5: GREEN and checkpoint**

Run:
```text
uv run --project backend pytest backend/tests/test_pubg_client.py -q
uv run --project backend ruff check backend/src backend/tests
uv run --project backend mypy backend/src backend/tests
python tools/projectctl.py verify-state
```

Record evidence, mark P4-01 client boundary step DONE, advance the ledger, and checkpoint.

---

### Task 2: Rate-limit state and upstream error classification

**Files:**
- Create: `backend/src/pubg_insight/pubg/rate_limit.py`
- Modify: `backend/src/pubg_insight/pubg/client.py`
- Test: `backend/tests/test_pubg_rate_limit.py`

**Interfaces:**
- Produces `RateLimitState`, `RateLimitStore`, `MemoryRateLimitStore`, `RedisRateLimitStore`, `PubgRateLimited`, `PubgTransientError`, `PubgNotFound`, `PubgPermanentError`.
- `PubgClient` consults the store before API calls and updates it from PUBG rate-limit headers.
- Client performs zero automatic retries; RQ owns retries in Task 5.

- [ ] **Step 1: Write RED header/state tests**

Required cases:

```python
def test_remaining_zero_blocks_until_reset() -> None:
    now = datetime(2026, 9, 12, tzinfo=timezone.utc)
    state = parse_rate_limit_headers(
        {"X-RateLimit-Limit": "10", "X-RateLimit-Remaining": "0", "X-RateLimit-Reset": "30"},
        now=now,
    )
    assert state.blocked_until == now + timedelta(seconds=30)


def test_retry_after_429_updates_block_window() -> None:
    store = MemoryRateLimitStore()
    now = datetime(2026, 9, 12, tzinfo=timezone.utc)
    store.apply_response("steam", status_code=429, headers={"Retry-After": "15"}, now=now)
    assert store.get_blocked_until("steam") == now + timedelta(seconds=15)


def test_known_block_window_prevents_upstream_call() -> None:
    store = MemoryRateLimitStore()
    store.set_blocked_until("steam", datetime.now(timezone.utc) + timedelta(minutes=1))
    client = make_client(rate_limit_store=store, handler=lambda _request: pytest.fail("upstream called"))
    with pytest.raises(PubgRateLimited):
        client.get_player("steam", "WiskyNINJA")


def test_404_is_permanent_not_retryable() -> None:
    client = make_client(handler=lambda _request: httpx.Response(404, json={"errors": []}))
    with pytest.raises(PubgNotFound):
        client.get_match("steam", "missing-match")


def test_500_and_timeout_are_transient() -> None:
    client = make_client(handler=lambda _request: httpx.Response(503))
    with pytest.raises(PubgTransientError):
        client.get_player("steam", "WiskyNINJA")


def test_rate_limit_redis_key_uses_cache_namespace() -> None:
    assert RedisRateLimitStore.key_for("steam") == "cache:pubg-rate-limit:steam"
```

Run:
```text
uv run --project backend pytest backend/tests/test_pubg_rate_limit.py -q
```
Expected RED.

- [ ] **Step 2: Implement header parser and store interface**

`RateLimitStore` must have explicit operations:

```python
class RateLimitStore(Protocol):
    def get_blocked_until(self, bucket: str) -> datetime | None:
        raise NotImplementedError

    def set_blocked_until(self, bucket: str, until: datetime) -> None:
        raise NotImplementedError
```

Redis keys start with `cache:pubg-rate-limit:`. Do not store API keys or raw authorization values.

- [ ] **Step 3: Integrate typed error classification**

Before a request, fail fast if blocked. After a response, parse supported headers. HTTP 429 raises `PubgRateLimited`; timeout/network/5xx raises `PubgTransientError`; 404 raises `PubgNotFound`; other non-success statuses raise `PubgPermanentError` with non-sensitive metadata only.

- [ ] **Step 4: GREEN/checkpoint**

Run focused tests plus full client tests, Ruff, mypy, then evidence/ledger/checkpoint.

---

### Task 3: Player/match normalizer on frozen telemetry semantics

**Files:**
- Create: `backend/src/pubg_insight/domain/ingestion.py`
- Create: `backend/src/pubg_insight/pubg/normalizer.py`
- Test: `backend/tests/test_pubg_normalizer.py`
- Read-only inputs: `backend/src/pubg_insight/telemetry/events.py`, `backend/src/pubg_insight/domain/match.py`, `tests/fixtures/pubg/**`

**Interfaces:**
- Produces immutable `PlayerSnapshot`, `ParticipantSnapshot`, `MatchSnapshot`, `IngestionIssue`, `NormalizedMatchBundle`.
- Produces `normalize_player_document()`, `normalize_match_document()`, `normalize_match_bundle()`.
- `normalize_match_bundle()` calls the existing `parse_telemetry_events()` and preserves `parser_version=1.0.0`.

- [ ] **Step 1: Write RED fixture normalizer tests**

Use the existing canonical fixtures and assert:

```python
player.account_id == "account.0000000000000001"
player.platform == "steam"
player.match_ids[:2] == (
    "00000000-0000-0000-0000-000000000001",
    "00000000-0000-0000-0000-000000000002",
)
match.participants[0].placement == 3
match.telemetry_url.startswith("https://telemetry-cdn.pubg.com/")
bundle.parser_version == "1.0.0"
```

Also prove malformed required identity fields fail with a typed normalization error rather than being silently invented.

- [ ] **Step 2: Implement ingestion domain dataclasses**

Keep raw upstream keys out of public service interfaces. Do not add UI/API response models here.

- [ ] **Step 3: Implement player/match normalizers**

Player normalizer retains source match relationship order and bounds discovery to the configured ingestion window. Match normalizer extracts participant placement and telemetry asset URL. Telemetry content is JSON-canonicalized only as needed to call the frozen parser and record deterministic issue fingerprints.

- [ ] **Step 4: Prove duplicate/unknown/partial semantics remain unchanged**

Run:
```text
uv run --project backend pytest backend/tests/test_fixture_replay.py backend/tests/test_pubg_normalizer.py -q
```

Existing fixture replay must remain byte-for-behavior GREEN.

- [ ] **Step 5: checkpoint**

Ruff/mypy, evidence, ledger advance, durable checkpoint.

---

### Task 4: PostgreSQL `app` schema, Alembic migration, and repository

**Files:**
- Create: `backend/alembic.ini`
- Create: `backend/alembic/env.py`
- Create: `backend/alembic/script.py.mako`
- Create: `backend/alembic/versions/20260912_0001_phase4_data_foundation.py`
- Create: `backend/src/pubg_insight/repositories/database.py`
- Create: `backend/src/pubg_insight/repositories/models.py`
- Create: `backend/src/pubg_insight/repositories/ingestion.py`
- Test: `backend/tests/test_app_schema.py`
- Test: `backend/tests/test_ingestion_repository.py`

**Interfaces:**
- Produces SQLAlchemy `Base`, session/engine boundary, app-schema models, and `IngestionRepository`.
- Repository accepts only normalized domain objects from Task 3.
- Public write operations: `upsert_player`, `replace_player_match_refs`, `mark_match_pending`, `persist_normalized_match`, `mark_match_failed`.
- Readback operations: `load_persisted_match(match_id)` for deterministic integration evidence and `load_match_sample(platform: str, account_id: str, limit: int = 32) -> MatchSample` for the frozen analytics boundary. Neither is exposed as a Phase 4 public REST response.

- [ ] **Step 1: Write RED ownership/model tests**

Tests must fail until:

- all new tables declare `schema="app"`;
- no model references schema `auth`;
- no JSON/raw-telemetry payload column exists;
- evidence tables have `(match_id, event_fingerprint)` uniqueness;
- migration creates only `app` objects.

- [ ] **Step 2: Implement SQLAlchemy models**

Materialize the tables from the design spec exactly: players, player_match_refs, matches, match_participants, four normalized evidence tables, ingestion_issues, ingestion_runs. Use integrity PK/FK/unique constraints only; do not add speculative performance indexes.

- [ ] **Step 3: Implement Alembic environment and migration**

Alembic owns only `app`. Creating schema `app` with `CREATE SCHEMA IF NOT EXISTS app` is permitted because FastAPI/Alembic is its frozen owner. The migration must not touch `auth` and must not reset/drop existing data during upgrade.

Preview migration SQL before applying against Local Fast. Any destructive or auth-schema operation is a STOP condition.

- [ ] **Step 4: Apply migration and prove idempotence**

Run the pinned local Alembic binary through the backend environment. Apply `upgrade head`, inspect `app` table ownership, then run `upgrade head` again and require no new migration action.

- [ ] **Step 5: Implement idempotent repository**

`persist_normalized_match()` runs in one transaction. Existing deterministic keys are updated/upserted or left unchanged rather than duplicated. A repeated bundle must produce identical row counts and values.

- [ ] **Step 6: GREEN/checkpoint**

Run app-schema/repository tests on Local Fast PostgreSQL, plus existing auth-schema gate to prove ownership isolation:

```text
python tools/projectctl.py verify-auth-schema
uv run --project backend pytest backend/tests/test_app_schema.py backend/tests/test_ingestion_repository.py -q
```

Then Ruff/mypy/evidence/checkpoint.

---

### Task 5: Ingestion service and RQ orchestration

**Files:**
- Create: `backend/src/pubg_insight/pubg/ingestion.py`
- Create: `backend/src/pubg_insight/jobs/__init__.py`
- Create: `backend/src/pubg_insight/jobs/queue.py`
- Create: `backend/src/pubg_insight/jobs/ingestion.py`
- Modify: `backend/src/pubg_insight/settings.py`
- Modify: `infra/compose.parity.yaml`
- Modify: `infra/compose.production.yaml`
- Test: `backend/tests/test_ingestion_service.py`
- Test: `backend/tests/test_rq_ingestion.py`

**Interfaces:**
- `IngestionService.discover_player(platform, player_name) -> PlayerSnapshot`
- `IngestionService.ingest_match(platform, match_id, player_account_id) -> NormalizedMatchBundle`
- RQ wrappers: `ingest_player_job(platform: str, player_name: str) -> dict[str, object]`, `ingest_match_job(platform: str, match_id: str, player_account_id: str) -> dict[str, object]`.
- Queue helpers return deterministic job IDs and configure JSON serialization, timeout, retry policy.

- [ ] **Step 1: RED service orchestration tests**

Prove one player discovery schedules at most 32 match jobs and does not download telemetry itself. Prove one match job fetches exactly one match document and one telemetry document.

- [ ] **Step 2: RED RQ contract tests**

Assert:

- JSONSerializer;
- deterministic job IDs without raw player-name text;
- explicit timeout;
- at most three attempts for retryable errors;
- permanent errors use no retry;
- duplicate enqueue does not create a second active job;
- failed jobs remain compatible with `FailedJobRegistry`.

- [ ] **Step 3: Implement ingestion service**

Service dependencies are injected (`PubgClient`, `IngestionRepository`, enqueue callback) so deterministic tests do not need live network. Player discovery persists player/ref state before enqueue. Match ingestion marks pending, normalizes/persists atomically, and marks failure with a non-sensitive error code on classified failure.

- [ ] **Step 4: Implement RQ wrappers/config**

Use Redis namespace/queue `pubg-insight` and existing worker JSONSerializer contract. Add only required PUBG environment variables to parity/production worker/api configuration; never add secrets to tracked values.

- [ ] **Step 5: GREEN/checkpoint**

Run focused tests, compose config validation, Ruff/mypy, then checkpoint.

---

### Task 6: Deterministic fixture-backed end-to-end ingestion pipeline

**Files:**
- Create: `backend/tests/support/__init__.py`
- Create: `backend/tests/support/pubg_fixture_transport.py`
- Create: `backend/tests/test_ingestion_pipeline.py`
- Read-only: `tests/fixtures/pubg/**`

**Interfaces:**
- Test-only `build_fixture_transport()` returns an `httpx.MockTransport` mapping canonical PUBG requests to existing fixture documents.
- The test exercises production `PubgClient`, normalizers, frozen parser, repository, and ingestion service.

- [ ] **Step 1: Write RED full pipeline test**

The test must use Local Fast PostgreSQL and no public network. It must prove player -> match -> telemetry -> persistence -> readback.

- [ ] **Step 2: Add deterministic fixture transport**

Map only the canonical URLs required by pinned fixtures. Unknown/unexpected URLs fail the test immediately. Do not add an alternate product client.

- [ ] **Step 3: Prove idempotent replay**

Run the same deterministic match ingestion twice and assert row counts/content are unchanged.

- [ ] **Step 4: Prove edge semantics**

Use existing edge fixtures to prove:

- exact duplicate fragments do not increase persisted evidence counts;
- unknown weapon IDs persist exactly as raw upstream IDs;
- partial match/evidence remains partial;
- parser/metric versions remain `1.0.0`.

- [ ] **Step 5: GREEN/checkpoint**

Run pipeline repeatedly (minimum three fresh invocations against the same Local Fast DB state) to prove deterministic idempotence. Checkpoint.

---

### Task 7: Local Fast and Local Parity worker/runtime proof

**Files:**
- Modify: `infra/compose.local.yaml` only if Local Fast worker exposure/config is required without changing private-port policy
- Modify: `infra/compose.parity.yaml`
- Modify: `tools/projectctl.py`
- Test: `tests/test_projectctl.py`
- Test: `backend/tests/test_rq_ingestion.py`

**Interfaces:**
- Extends existing parity checks without weakening Phase 3 routing/security coverage.
- Produces read-only worker/queue/data-foundation runtime checks used by Task 8.

- [ ] **Step 1: RED worker-parity assertions**

Add tests that require API/worker image identity, JSONSerializer worker command, private Redis/Postgres, app migration head, worker registration, and ingestion queue availability.

- [ ] **Step 2: Implement minimal parity verification**

Do not start/rebuild services inside read-only gate functions. The gate inspects a topology started explicitly by the worker and fails if worker registration/image/queue/schema state is missing.

- [ ] **Step 3: Run Local Fast integration**

Bring up PostgreSQL/Redis using existing compose/environment conventions, apply app migration, run fixture pipeline and RQ integration.

- [ ] **Step 4: Run Local Parity integration**

Build the locked backend image, start full parity topology, require all seven services healthy, same backend image for API/worker, private dependencies, worker Redis registration, and deterministic ingestion smoke without internet/PUBG key.

- [ ] **Step 5: checkpoint**

Record topology evidence and checkpoint.

---

### Task 8: Materialize `verify-data` and `verify-ingestion`

**Files:**
- Modify: `tools/projectctl.py`
- Modify: `tests/test_projectctl.py`
- Modify: `docs/quality/QUALITY_GATES.md`
- Modify: `docs/quality/SECURITY_QA.md`

**Interfaces:**
- Adds `python tools/projectctl.py verify-data`.
- Adds `python tools/projectctl.py verify-ingestion`.
- Both are thin deterministic aggregators and return non-zero on missing/RED required checks.

- [ ] **Step 1: Add RED projectctl contract tests**

Tests require both CLI commands to be real handlers rather than stubs, verify failure propagation, and check their expected component inventory.

- [ ] **Step 2: Implement `verify-data`**

Aggregate offline-safe checks only:

```text
frozen parser/metric versions
fixture manifest/replay
PubgClient security/validation
rate-limit classification
normalizer
app migration/model ownership static checks
```

- [ ] **Step 3: Implement `verify-ingestion`**

Aggregate Local Fast checks:

```text
app migration head/schema ownership
fixture-backed persistence pipeline
idempotent replay
RQ job/serializer/retry integration
Redis worker/queue registration where applicable
```

It must not silently start Docker, mutate snapshots, call live PUBG, or reset the database.

- [ ] **Step 4: GREEN/checkpoint**

Run projectctl unit tests, both new gates, backend full regression, Ruff/mypy, and checkpoint.

---

### Task 9: Phase 4 acceptance and terminal handoff

**Files:**
- Modify: `README.md`
- Modify: `.agent/workplan.json`
- Modify: `.agent/handoff.md`
- Create/modify: `.agent/evidence/2026-09-12-phase4-p4-09-acceptance.md`
- Modify: `.agent/checkpoint.json` only through `projectctl checkpoint`

**Interfaces:**
- Produces terminal Phase 4 repository continuation state only; does not issue Phase 5.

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
python tools/projectctl.py verify-ui
python tools/projectctl.py visual
python tools/projectctl.py verify-data
python tools/projectctl.py verify-ingestion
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

No gate may be skipped because Phase 4 is backend-focused; inherited UI/auth contracts must remain intact.

- [ ] **Step 2: Manual security/data review**

Confirm from fresh evidence:

- PUBG API key never appears in tracked/log/client output;
- telemetry redirects are allowlisted/revalidated;
- rate-limit behavior cannot generate unbounded retries;
- PostgreSQL `auth` remains untouched;
- full raw telemetry is not persisted;
- unknown/partial/duplicate semantics match Phase 1;
- worker/Redis/Postgres remain private;
- deterministic pipeline requires no live PUBG network.

- [ ] **Step 3: Mark Phase 4 terminal**

Only after every P4 task is DONE:

```text
current_task_id: null
current_step_id: null
```

Update handoff/evidence, run:

```text
python tools/projectctl.py checkpoint --summary "Phase 4 PUBG Data Foundation terminal complete; deterministic fixture pipeline GREEN" --evidence .agent/evidence/2026-09-12-phase4-p4-09-acceptance.md
python tools/projectctl.py verify-state
python tools/projectctl.py context
```

Required final state: `CHECKPOINT_MATCH`, terminal ledger, and `context` blocks new work pending orchestrator Phase 5 issuance.

- [ ] **Step 4: Stop**

Do not invent Phase 5. Report Phase 4 terminal status and wait for explicit orchestrator issuance.
