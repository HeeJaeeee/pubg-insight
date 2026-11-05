# Phase 4 PUBG Data Foundation Design

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

**Status:** User-approved orchestrator design for Phase 4 issuance.
**Date:** 2026-09-12 KST
**Protocol exit criterion:** deterministic fixture pipeline GREEN.

## 1. Goal

Phase 4 materializes the backend PUBG data foundation without implementing the Phase 5 production user-facing vertical slice. The runtime path is:

```text
PUBG Game Data Service
  -> PubgClient
  -> upstream validation / rate-limit boundary
  -> player + match normalizer
  -> frozen telemetry parser 1.0.0
  -> app-schema repository
  -> RQ orchestration
```

Phase 1 already froze telemetry semantics, parser version `1.0.0`, metric-definition version `1.0.0`, duplicate/partial/UNKNOWN behavior, and deterministic fixtures. Phase 4 does not redefine those semantics; it connects them to production-quality ingestion, persistence, queueing, and executable fixture-backed gates.

## 2. Architectural boundaries

### 2.1 Ownership

- `auth` PostgreSQL schema remains Better Auth-owned and is not read or written by the ingestion pipeline.
- `app` PostgreSQL schema is owned exclusively by FastAPI/SQLAlchemy/Alembic.
- `/api/auth/*` ownership remains Next.js/Better Auth.
- `/api/v1/*` remains FastAPI-owned, but Phase 4 does not replace the Phase 1 `not_implemented` product responses with live production data. That happens in Phase 5.
- No frontend feature implementation is part of Phase 4.

### 2.2 Frozen Phase 1 semantics

The following files/contracts are read-only semantic inputs for Phase 4 unless fresh contradictory evidence triggers the Exception/ADR path:

- `docs/DATA_DEFINITIONS.md`
- `backend/src/pubg_insight/telemetry/events.py`
- `backend/src/pubg_insight/telemetry/state.py`
- `backend/src/pubg_insight/analytics/metrics.py`
- existing canonical PUBG fixtures under `tests/fixtures/pubg/`

In particular:

- `parser_version = 1.0.0`
- `metric_definition_version = 1.0.0`
- unknown item IDs remain raw-ID data, never parser failures;
- duplicate events do not double-count;
- partial evidence remains partial rather than invented certainty;
- raw telemetry is not stored indefinitely as the production database model.

## 3. Upstream client boundary

### 3.1 Configuration

`Settings` gains server-only PUBG configuration. Tracked environment files contain names/placeholders only.

Required runtime concepts:

- `PUBG_API_KEY` — optional for deterministic tests, required for manual/live calls; never logged or sent to a client.
- `PUBG_API_BASE_URL=https://api.pubg.com`
- `PUBG_TELEMETRY_ALLOWED_HOSTS=telemetry-cdn.pubg.com`
- bounded HTTP timeouts;
- maximum redirect count;
- maximum accepted JSON/telemetry response size.

Production/parity configuration must use HTTPS for upstream PUBG/telemetry endpoints. Deterministic tests use `httpx.MockTransport` against the same `PubgClient` code instead of alternate product logic.

### 3.2 Input validation

Supported initial platform/shard identifiers are explicitly allowlisted:

```text
steam
kakao
psn
xbox
```

Player names are treated as opaque user input. They must be non-empty, bounded in length, free of control/NUL characters, and passed as encoded query parameters rather than string-concatenated URLs. Phase 4 does not invent a stricter composition rule than required for safe transport.

### 3.3 HTTP/security behavior

`PubgClient` uses the pinned `httpx` dependency and:

- sends the PUBG API key only in the server-side Authorization header;
- uses the expected JSON API Accept header for API calls;
- never places secrets in URL/query/log/error strings;
- disables automatic redirects;
- revalidates every redirect destination before following it;
- permits API redirects only within the approved API host and telemetry redirects only within the telemetry host allowlist;
- rejects non-HTTPS telemetry destinations in parity/production;
- bounds redirects and body sizes;
- classifies errors into validation/not-found/rate-limited/transient/permanent categories.

## 4. Rate-limit contract

The HTTP client does not perform hidden unbounded retries or sleeps. A project-owned rate-limit boundary parses:

- `X-RateLimit-Limit`
- `X-RateLimit-Remaining`
- `X-RateLimit-Reset`
- `Retry-After` when present

A `RateLimitStore` interface tracks a temporary upstream block-until time. Production/Local Fast uses Redis with a `cache:pubg-rate-limit:` prefix; deterministic unit tests use an in-memory implementation.

Before an upstream API request, a known future block window fails fast with a typed `PubgRateLimited` result instead of generating more upstream traffic. Response metadata refreshes the store. HTTP 429 records the bounded retry time and returns a typed rate-limit error to the RQ layer.

The client itself does not retry. RQ owns bounded retry policy so retry multiplication cannot occur across two layers.

## 5. Normalized ingestion domain

Phase 4 adds ingestion-only domain models without changing `SelectedMatch`/metric semantics:

```text
PlayerSnapshot
  platform
  account_id
  player_name
  match_ids (source order, bounded to ingestion window)

MatchSnapshot
  platform
  match_id
  created_at
  participants[]
  telemetry_url

ParticipantSnapshot
  account_id
  player_name
  placement

NormalizedMatchBundle
  MatchSnapshot
  frozen NormalizedEvents
  issues[]
  parser_version = 1.0.0
```

The match normalizer validates the upstream-shaped player/match fixtures, extracts participant placement evidence and the telemetry asset URL, and then hands telemetry event content to the existing frozen parser.

`IngestionIssue` records operational/data-quality evidence such as exact duplicate fragments or missing required evidence without storing the full raw payload.

## 6. Persistence model

Alembic materializes PostgreSQL schema `app`; no database reset is permitted. Phase 4 introduces only normalized/product evidence required by subsequent phases.

### 6.1 Tables

#### `app.players`

- `platform`
- `account_id`
- `player_name`
- `updated_at`
- primary key: `(platform, account_id)`

#### `app.player_match_refs`

- `platform`
- `account_id`
- `match_id`
- `source_order`
- `discovered_at`
- primary key: `(platform, account_id, match_id)`

This preserves discovery order while match ingestion completes asynchronously.

#### `app.matches`

- `match_id` primary key
- `platform`
- `created_at`
- `ended_at` nullable until completion evidence is present
- `ingestion_status`: bounded string state (`pending`, `partial`, `complete`, `failed`)
- `parser_version`
- `updated_at`

#### `app.match_participants`

- `match_id`
- `account_id`
- `player_name`
- `placement` nullable when evidence is absent
- primary key: `(match_id, account_id)`

#### Normalized evidence tables

- `app.weapon_use_evidence`
- `app.damage_evidence`
- `app.kill_evidence`
- `app.attachment_transitions`

Each row includes `match_id`, a deterministic normalized-event fingerprint, and only the fields defined by the Phase 1 normalized domain. Primary key is `(match_id, event_fingerprint)` so repeated ingestion is idempotent and exact duplicates cannot double-count.

#### `app.ingestion_issues`

- `match_id`
- deterministic `issue_fingerprint`
- `issue_code`
- non-sensitive `detail` when required
- `created_at`
- primary key: `(match_id, issue_fingerprint)`

#### `app.ingestion_runs`

- deterministic `ingestion_key` primary key
- `kind` (`player` or `match`)
- `platform`
- optional `account_id`
- optional `match_id`
- `status`
- `retry_count`
- `parser_version`
- `started_at`
- `completed_at`
- nullable non-sensitive `error_code`

No table stores a full raw telemetry document or PUBG API key/token.

### 6.2 Index policy

Phase 4 creates primary/unique/FK indexes required for integrity only. Additional performance indexes require actual query/EXPLAIN evidence in later phases; speculative index proliferation is prohibited by the PostgreSQL contract.

## 7. Repository and transaction contract

A project repository boundary owns SQLAlchemy persistence. Public service methods accept normalized domain objects, not raw PUBG JSON.

Expected operations include:

```text
upsert_player(PlayerSnapshot)
replace_player_match_refs(platform, account_id, match_ids)
mark_match_pending(MatchSnapshot)
persist_normalized_match(NormalizedMatchBundle)
mark_match_failed(match_id, error_code)
load_match_sample(platform: str, account_id: str, limit: int = 32) -> MatchSample
```

A match persistence transaction is atomic: participant/evidence/issue rows and final match status become visible together. Re-running the same normalized bundle must leave row counts and values unchanged.

Phase 4 may add readback helpers needed to prove the deterministic pipeline. Phase 5 owns public REST response integration.

## 8. RQ orchestration

### 8.1 Queue behavior

RQ uses the already pinned `rq==2.12.0` and Redis client. The existing worker command remains JSONSerializer-based.

Top-level importable job functions take JSON-serializable arguments only.

```text
ingest_player_job(platform, player_name)
ingest_match_job(platform, match_id, player_account_id)
```

Player ingestion fetches/normalizes the player, persists discovery state, then schedules at most the configured recent ingestion window of match jobs. It does not synchronously download up to 32 telemetry documents inside the user request or one discovery job.

Match ingestion fetches one match plus its telemetry, parses/persists it atomically, and updates status.

### 8.2 Idempotency

Deterministic job IDs:

```text
ingest-player:v1:<platform>:<sha256-normalized-name-prefix>
ingest-match:v1:<platform>:<match-id>
```

Raw player names are not required in Redis job identifiers.

Duplicate enqueue attempts resolve to the existing active/recent job rather than creating duplicate ingestion. Database uniqueness remains the final duplicate-ingestion defense.

### 8.3 Retry/timeout

- explicit job timeout;
- at most three RQ attempts for classified transient/rate-limit failures;
- bounded retry intervals;
- permanent validation/not-found failures are not retried;
- failed jobs remain observable through RQ FailedJobRegistry;
- no infinite polling/retry loop.

## 9. Deterministic fixture pipeline

Phase 4's authoritative exit proof does not require internet access or a real PUBG API key.

A test-only `httpx.MockTransport` maps canonical client requests to the already pinned fixtures in `tests/fixtures/pubg/`. It exercises the same production `PubgClient`, normalizer, parser, repository, and service code.

The deterministic pipeline must prove:

1. player fixture lookup;
2. match relationship discovery;
3. match fixture normalization;
4. telemetry fixture parsing through parser `1.0.0`;
5. PostgreSQL `app` persistence;
6. readback equals normalized input;
7. second ingestion is idempotent;
8. duplicate event fixture does not increase evidence counts;
9. unknown item ID persists as its raw ID;
10. partial fixture remains partial;
11. RQ JSON/job-ID/retry behavior is deterministic;
12. no network is required for the gate.

Existing fixture files are frozen by default. If implementation discovers a genuinely missing upstream shape, STOP and use the Exception path; do not silently rewrite a fixture to make a test pass.

## 10. Runtime/environment parity

Local Fast:

- host backend code;
- Docker PostgreSQL/Redis;
- deterministic fixture pipeline may use those real dependencies;
- optional live PUBG diagnostic only when a server-side API key is explicitly supplied.

Local Parity:

- API and worker use the same backend image/package;
- separate commands only;
- same Alembic migration head;
- worker registers in Redis;
- Postgres/Redis remain private;
- deterministic ingestion smoke must not require public network access.

Live PUBG calls are diagnostic/release evidence only, never the deterministic Phase 4 PR/exit gate.

## 11. Observability

Phase 4 structured ingestion events use non-sensitive fields from the protocol where applicable:

- environment
- job_id
- match_id
- upstream_status
- duration_ms
- retry_count
- parser_version
- error_code

Never log:

- PUBG API key
- authorization header
- raw auth/JWT/OAuth material
- full telemetry body
- full sensitive payload

## 12. Executable gates

Phase 4 materializes two projectctl gates:

### `verify-data`

Offline/read-only deterministic checks covering:

- frozen parser/metric version compatibility;
- upstream client validation/security tests;
- rate-limit tests;
- normalizer and fixture replay tests;
- storage model/migration ownership static checks.

### `verify-ingestion`

Local Fast integration checks covering:

- Alembic `app` migration at head without reset;
- PostgreSQL schema/table ownership;
- fixture client -> normalizer -> parser -> repository pipeline;
- idempotent replay/readback;
- RQ JSON serializer/job configuration and Redis registration/integration;
- no live PUBG network requirement.

Both commands must fail when required tests/contracts are missing or RED. They are thin deterministic aggregators, not setup scripts and not LLM orchestration.

## 13. Non-goals / forbidden pull-forward

Phase 4 must not:

- implement Phase 5 Player Search/Match/Weapon/Attachment production responses;
- change public frontend product UI;
- replace Phase 1 metric formulas;
- change parser/metric version `1.0.0` without accepted version-change evidence;
- store complete raw telemetry indefinitely;
- read/write Better Auth `auth` tables;
- alter Phase 3 auth behavior;
- require a real PUBG API key for deterministic gates;
- use live PUBG success as the acceptance gate;
- implement unbounded retries/concurrency;
- bypass upstream rate limits;
- expose PostgreSQL/Redis/worker publicly;
- change frozen Phase 2 visual goldens.

## 14. Acceptance

Phase 4 is terminal DONE only when:

- all P4 ledger tasks are DONE;
- app-schema migrations are reproducible and non-destructive for the existing database;
- PubgClient/rate-limit/redirect/secret boundaries are GREEN;
- normalized persistence/readback/idempotency are GREEN;
- RQ job semantics and worker topology are GREEN;
- deterministic fixture pipeline is GREEN in Local Fast and compatible with Local Parity;
- `verify-data` and `verify-ingestion` are executable GREEN gates;
- full inherited regression remains GREEN;
- current ledger pointers are null;
- final evidence/handoff/checkpoint exist;
- `python tools/projectctl.py verify-state` reports `CHECKPOINT_MATCH`.

The next orchestrator phase after this terminal state is Phase 5 — First Production Vertical Slice. Workers must not invent or begin it themselves.
