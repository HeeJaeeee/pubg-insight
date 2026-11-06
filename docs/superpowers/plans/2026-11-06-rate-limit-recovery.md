# Rate-limit Recovery Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this approved plan task-by-task. Track durable results in `.agent/workplan.json`.

**Goal:** Bound rate-limit failure churn and DB resource use without modifying RQ's parent dequeue loop.

**Architecture:** One metered RQ worker waits up to 65 seconds per metered request, with reset-aware bounded retry and shared per-job cooldown. Repositories release transactions/connections before network/parse work and start new atomic writes afterward. Match pending state is recoverable after 600 seconds; fingerprint semantics remain unchanged.

**Tech Stack:** Existing Python/SQLAlchemy/RQ/Redis/PostgreSQL pins; Docker Compose and Bash release scripts. No new application dependency.

**Spec:** `docs/reports/2026-11-06-rate-limit-cpu-audit.md`, amended by the user's 2026-11-06 implementation instructions: 65s wait instead of a custom parent worker.

## Global Constraints

- Work in the existing user-selected checkout; preserve pre-existing audit changes and `tools/week6_lab.db`. No automatic commit/push/production deployment.
- Keep maximum three retries. Rate-limit delay `max(retry_after or 60, 60 * 2**attempt) + jitter(0..5)`.
- Use a shared Redis job-ID cooldown; preserve queued/started/scheduled jobs and do not reset their retry budget.
- SQLAlchemy `Session.close()` releases active DB resources; its lightweight handle may be reused for a fresh transaction. Commit only explicit short read/pending/result boundaries; never hold a connection during HTTP, budget waits or telemetry parsing.
- Keep full backfill stats and spatial writes atomic; close clients on every job exit. End failure transactions before persisting final failure separately.
- Add only app-owned nonunique index `(platform, lower(player_name))`; preserve primary keys, fingerprints, parser and metric versions.
- Keep API response types unchanged. No custom RQ dequeue/heartbeat behavior.

## Review Focus

- Budget contention can span more than one window or several upstream requests in one job: finite request waits and sufficient job timeout, with reset-aware retry afterward.
- Final failed jobs, scheduled jobs, Redis failures and concurrent producers: no immediate fresh retry budget, duplicate job or fictitious success.
- Killed jobs and concurrent header/full ingestion: stale pending recovered, fresh pending protected from header downgrade, complete results preserved on failures.
- Multiple evidence rows/fingerprints and repeated ingestion: idempotent chunked inserts on both PostgreSQL and SQLite, bounded bind parameters, no per-event SELECT.
- Deployment failure after queue split: both worker services checked and prior consumers restored so neither new nor legacy scheduled jobs are stranded.

## Task 1 — Queue and rate limiting

Files: `jobs/queue.py`, `jobs/ingestion.py`, `pubg/budget.py`, `backend/tests/test_rate_limit_recovery.py`.

- [x] RED: exhausted default background budget sleeps through one 61s window with the worker client; player/summary route to metered queue; 61s retry respected with bounded attempts; cooldown suppresses fresh enqueue after terminal failure and schedules recovery without losing IDs.
- [x] Implement `METERED_QUEUE_NAME`, 65s worker wait, adequate player/summary timeouts, Redis job cooldown and retry adjustment; retain existing transient-error policy.
- [x] GREEN: new tests plus request-budget/RQ/service baseline. Checkpoint result and advance ledger.

## Task 2 — DB boundaries and pending recovery

Files: `pubg/ingestion.py`, `repositories/ingestion.py`, `services/product.py`, `jobs/ingestion.py`, transaction regression tests.

- [x] RED: real SQLite Session has no transaction at every mocked HTTP and parse boundary; failures do not persist partial backfill; stale pending at 600s recovers and fresh pending is not overwritten by header-only jobs.
- [x] Implement resource-release boundary, move all backfill fetch/parse before writes, commit before fan-out/invalidation; close job clients. Include existing pending rows in bounded orphan recovery when stale.
- [x] GREEN: fixture ingestion/repository/product/serving regression tests. Checkpoint and advance.

## Task 3 — SQL cost and migration

Files: `repositories/ingestion.py`, `repositories/models.py`, `alembic/versions/20261106_0011_player_name_lookup.py`, SQL regression tests.

- [x] RED: persist a many-event fixture and replay it with constant/chunk-bounded SELECT count and exact row/fingerprint equality; exercise duplicate rows and >chunk-size inputs; metadata/migration generates the nonunique expression index.
- [x] Implement chunked dialect-specific conflict-ignore insert with no per-row existence query; add concurrent PostgreSQL additive index migration and matching metadata.
- [x] GREEN: repository/pipeline/parser tests; PostgreSQL integration where an isolated runtime exists. Checkpoint and advance.

## Task 4 — Infrastructure and release safety

Files: production/parity Compose, `infra/release/backend-release.sh`, applicable systemd unit, `tools/projectctl.py` parity worker checks, release and topology tests, ADR/runbook.

- [x] RED: rendered topology has one metered and one match/backfill worker with the same backend image/settings; missing/wrong worker rejected; shell harness fails activation when a worker is missing and restores prior topology after release failure.
- [x] Implement explicit services/env and release checks for both workers; stage candidate topology with preserved previous Compose for rollback. Ensure legacy queued jobs have a consumer during transition; no flush/delete.
- [x] GREEN: Compose config, shell syntax and controlled-command harness, parity-check unit tests. Record actual runtime limits. Checkpoint and advance.

## Task 5 — Verification and review

- [x] Run canonical verify-data, applicable repository gates and full backend test collection/execution with bounded missing-service failures; report all failures honestly.
- [x] Run Ruff and mypy on affected production paths. No weakening gates or test expectations.
- [x] Obtain one independent whole-change code review per executing-plans skill; address material findings with regression evidence.
- [x] Record changed files, tests and unverified live/runtime scope; checkpoint then require CHECKPOINT_MATCH before handoff.


## Final evidence and rulings

- Implementation steps complete locally; runtime acceptance PARTIAL, current ledger target rlf-verify.
- Independent Important producer admission race fixed: 2 concurrent regressions RED→GREEN, immediate and cooldown paths.
- Independent Important state transition race fixed: 3 interleavings RED→GREEN; conditional upserts + pending timestamp preserve complete/fresh-owner state.
- Release self-review image-tag propagation fixed: controlled Bash regression RED→GREEN.
- Concentrated regression226PASS; verify-data6/6PASS, verify-contract3/3PASS. Full backend376PASS/2FAIL/31PGsetupERROR/15existingSKIP. Rootops218PASS/1pre-existingAPI-memory-expectationFAIL. All details and names in implementation report/evidence; no test weakening.
- Final: Ruling: live PostgreSQL locking/query plan/migration execution remains unverified without runtime; SQLite/SQL evidence is not production acceptance. Cost if wrong: PG-specific locks or migration failures; integration required before release.
- Final: Ruling: Linux forked RQ and actual activation/rollback remain unverified without runtime; controlled CLI tests only. Cost if wrong: runtime registration/drain/rollback failures; verify both consumers before release.
