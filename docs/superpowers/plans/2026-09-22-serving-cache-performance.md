# Phase 15-P — Serving Cache and UX Performance

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

## Baseline

- Repository HEAD at issuance: `f71d3ed17a414186dcaa955ae4797a84a3fa81e2`
- Accepted production runtime source: `ac14733c7b9174012f7885fd0687560f298b888c`
- Immediate rollback target: `dd0f7ed372c37cd808f0ead878df0fe145092c65`
- Production PostgreSQL/Redis remain authoritative/non-authoritative respectively.
- Alembic head before this task: `20260913_0003`
- Parser and metric-definition versions remain `1.0.0`.

## Goal

Make repeat player-page loads feel immediate while sharply reducing PUBG upstream traffic.

## Policy

- player discovery refresh interval: 300 s;
- normalized summary snapshot TTL: 600 s;
- current-season-id TTL: 21600 s;
- browser/TanStack public product staleTime: 300 s;
- query retention: 24 h;
- versioned official assets: 1-year immutable browser cache.

The values are safe defaults and may be overridden through non-secret environment settings.

## Steps

### P15P-00 — Audit and contract freeze
Record current request paths, persisted data boundaries, upstream calls, browser query policy, local asset provenance and the TTL/SWR policy.

### P15P-01 — Persistent normalized summary cache TDD
Add an additive PostgreSQL cache snapshot table/repository for normalized:
- current season identity;
- season summary;
- ranked summary;
- lifetime summary.

No raw provider payload.

### P15P-02 — Stale-while-revalidate orchestration
- cached fresh → return immediately, no upstream;
- cached stale → return immediately + deterministic RQ refresh;
- cache miss → one bounded synchronous fill + persistence;
- duplicate refresh jobs deduped;
- player identity/match discovery gets the same 5-minute stale background refresh behavior.

### P15P-03 — Serving/HTTP cache policy
Add cache-aware public GET response headers without changing response schemas.
Preserve explicit no-store auth endpoints.

### P15P-04 — Browser/TanStack query optimization
Set bounded stale/gc policies and disable focus/reconnect refetch for public analytics while preserving pending/partial polling.

### P15P-05 — Versioned local asset cache
- keep all official item assets server-local;
- derive browser asset revision from the pinned manifest source commit;
- serve versioned local URLs;
- add `Cache-Control: public, max-age=31536000, immutable` for `/assets/**`;
- never hotlink PUBG images.

### P15P-06 — Integrated performance regression
Run product/data/ingestion/type/build/core/hardening/visual gates and deterministic upstream-call-count tests proving cache hit/miss/stale behavior.

### P15P-07 — Production performance release
Immutable artifact/security/backup/parity/capacity/deploy/rollback; compare repeat-route latency and upstream-call behavior before/after.

### P15P-08 — Terminal acceptance
Reconcile docs/evidence and close with terminal `CHECKPOINT_MATCH`.

## Non-goals

- no metric formula change;
- no parser version change;
- no cross-player comparison implementation;
- no TypeScript dependency upgrade;
- no database reset/reseed;
- no storing raw PUBG provider payloads as cache blobs;
- no browser caching of auth/session/PII responses.
