# Phase 13 — Real-production Data Coverage and Stabilization Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

**Date:** 2026-09-21 KST  
**Phase:** 13  
**Purpose:** Validate the accepted Phase 12 release against naturally varying production PUBG data and stabilize only evidence-backed production defects.

## 1. Starting state

### Repository

- Baseline branch: `main`
- P13 issuance baseline HEAD: `255e378f4e37a57dcf1dfef20ba98121ecbae777`
- Phase 12 terminal checkpoint: `CHECKPOINT_MATCH`
- Phase 12 task/step pointers were null before P13 issuance.

### Live production

Accepted runtime source / OCI revision:

`3a803822ea6a33615d88df134a72f4ea55bd8b97`

Current rollback target:

`c0f31302cf675d8ea7d72d3cf72282dba95bad01`

Preserved production baseline:

- Web/API healthy; Worker running;
- PostgreSQL/Redis container and named-volume identities preserved;
- Alembic head `20260913_0003`;
- daily/weekly backup timers enabled + active;
- current P12 -> P10 rollback proof GREEN;
- final P12 release-check 60/60 PASS.

### Observation clock

Phase 12 terminal checkpoint was written at:

- UTC: `2026-09-20T15:56:46+00:00`
- KST: `2026-09-21 00:56:46`

Chronological P13 observation boundaries:

- immediate: after P13 issuance, using the accepted P12 runtime;
- +24h: **not before 2026-09-22 00:56:46 KST**;
- +7d: **not before 2026-09-28 00:56:46 KST**.

No later checkpoint may be marked done early.

## 2. Scope rule

P13 is an observation/stabilization phase.

It may:

- read current production health, logs, queue/registry state, Redis operational/rate-limit state, authoritative normalized DB state, backup state, and public product/API responses;
- use bounded normal product ingestion when required to prove idempotency/fanout;
- fix a production defect only after evidence and ledger registration;
- deploy a corrective hotfix only after normal exact-SHA security/release/backup/rollback boundaries are satisfied.

It may not:

- add product scope;
- invent analytics semantics;
- add endpoints/providers/dependencies/migrations;
- change parser/metric versions;
- change API contracts;
- update visual goldens;
- directly mutate production DB/Redis or manually inject RQ jobs;
- force upstream rate limits/outages;
- copy raw PUBG/telemetry payloads into durable evidence.

## 3. Evidence privacy model

Durable P13 evidence uses case IDs such as:

- `RANKED-A`
- `UNRANKED-A`
- `SPARSE-A`
- `SHORT-HISTORY-A`
- `NOT-FOUND-A`

By default evidence records only:

- platform category;
- case ID;
- HTTP/result class;
- season/mode category;
- presence/null/sparse structure;
- bounded counts;
- normalized row/queue deltas;
- redacted error class;
- timestamps needed for checkpoint chronology.

Do not persist:

- unnecessary real-player nicknames/account IDs;
- raw PUBG responses/telemetry;
- IPs;
- cookies/session material;
- OAuth/provider response bodies;
- email addresses;
- tokens/API keys/secrets.

Transient local diagnostics under `.ai-bridge/runtime` remain non-release artifacts and should still minimize identifying data.

## 4. Execution checklist

### P13-00 — Issuance and baseline

- [x] Confirm Phase 12 task DONE.
- [x] Confirm prior current pointers null.
- [x] Confirm terminal `CHECKPOINT_MATCH`.
- [x] Freeze repository baseline HEAD.
- [x] Freeze live P12 runtime and P10 rollback identities.
- [x] Freeze +24h/+7d chronological boundaries.
- [x] Issue P13 task contract.
- [x] Append P13 workplan.
- [x] Reconcile README/ROADMAP phase status.
- [x] Write issuance evidence and checkpoint.

### P13-01 — Real-data matrix freeze

Goal: select the minimum real-world cases needed to cover production shape variance before broad probing.

Required matrix:

- [x] ranked player — `RANKED-A`;
- [x] unranked player — `UNRANKED-A`;
- [x] sparse recent history — `UNRANKED-A`;
- [x] fewer than 32 eligible matches — `UNRANKED-A` / `PARTIAL-A`;
- [x] current-season data — `UNRANKED-A` / `RANKED-A`;
- [x] lifetime data — `UNRANKED-A` / `RANKED-A`;
- [x] multiple already-supported game modes — six normal modes observed;
- [x] partial/missing upstream statistics — `RANKED-A` has five null ranked fields;
- [x] upstream not-found — `NOT-FOUND-A` observation slot frozen as NOT OBSERVED until naturally bound;
- [x] rate-limited/transient failure boundary — `TRANSIENT-A` observation slot frozen as NOT OBSERVED until naturally bound.

Rules:

- [x] derive cases from public/production-observable data, not invented fixtures;
- [x] minimize identities in durable evidence;
- [x] define evidence field allowlist before capture;
- [x] define what is structural-only/redacted;
- [x] do not intentionally cause rate limiting;
- [x] do not perform production write merely to discover a case.

Exit:

- [x] matrix frozen;
- [x] privacy/redaction rules frozen;
- [x] no secret/PII/raw payload in evidence;
- [x] checkpoint.

### P13-02 — Real upstream semantics

For each observable case:

- [x] current season resolves to the actual current season ID;
- [x] ranked data is typed/truthful;
- [x] unranked does not fabricate rank/stat values;
- [x] lifetime sparse/null values stay sparse/null — live sparse Lifetime NOT OBSERVED; deterministic null contract GREEN;
- [x] fewer-than-32 sample remains truthful;
- [x] supported mode variants map correctly;
- [x] unknown upstream stat/mode fields fail safe or are ignored per existing contract;
- [x] not-found maps to the accepted product/API state — live event NOT OBSERVED; deterministic 404 contract GREEN;
- [x] primary player view remains isolated from summary-upstream failures;
- [x] no raw upstream key/payload leaks into the public UI/API contract.

Season turnover rule:

- If no actual turnover has occurred during P13, record `NOT OBSERVED`; validate the frozen deterministic alias-resolution contract and leave actual-turnover observation for the next naturally occurring turnover. Do not manufacture a season transition.

Rate-limit/transient rule:

- Use naturally occurring production observations if available.
- Otherwise retain deterministic typed-error gates as the acceptance evidence and record the live condition `NOT OBSERVED`.
- Never generate load to force a 429/outage.

Exit:

- [x] all currently observable semantic cases classified;
- [x] unavailable events truthfully marked;
- [x] defect(s), if any, ledgered before code change — none found in P13-02;
- [x] checkpoint.

### P13-03 — Production ingestion/runtime

Read-only baseline:

- [ ] RQ queue size/registries;
- [ ] failed registry;
- [ ] worker state;
- [ ] Redis rate-limit/operational namespace shape without printing token/key values;
- [ ] ingestion issue classes/counts;
- [ ] current normalized table counts and growth;
- [ ] unknown item/mode incidence.

Bounded idempotency/fanout proof:

- [ ] select one matrix case suitable for existing normal ingestion;
- [ ] capture pre-state;
- [ ] invoke only the existing bounded ingestion path;
- [ ] wait for normal RQ completion;
- [ ] capture post-state;
- [ ] repeat once only if needed for idempotency proof;
- [ ] prove no duplicate normalized occupancy;
- [ ] prove match/job fanout stays within the frozen recent-match bound;
- [ ] prove no failed-job growth attributable to the probe;
- [ ] record only structural deltas.

Direct SQL write, manual queue push, Redis mutation, reseed, and backfill remain forbidden.

Exit:

- [x] runtime/queue/DB evidence GREEN or defect ledgered;
- [x] bounded ingestion proof complete;
- [x] authoritative state not directly mutated;
- [x] checkpoint.

### P13-04 — Post-release observation checkpoints

#### Immediate

- [x] public health/readiness/JWKS;
- [x] Web/API/Worker status;
- [x] production logs for post-release errors;
- [x] RQ failed registry;
- [x] PUBG rate-limit/transient error incidence;
- [x] auth/provider error incidence — privacy-safe aggregate unavailable; recorded NOT OBSERVED rather than fabricated zero;
- [x] latest backup service/timer state;
- [x] current capacity/resource snapshot;
- [x] unknown item/mode incidence.

#### Corrective hotfix before +24h

- [x] reproduce and ledger the empty-weapon serving defect before correction;
- [x] TDD RED -> GREEN while preserving non-empty unknown item IDs and raw evidence;
- [x] exact runtime SHA d262fc977238abba45974bbacfafe2f6275611d4;
- [x] exact ARM64 security scan and reviewed fingerprint binding;
- [x] same-source native amd64 Local Parity 21/21;
- [x] capacity 3/3;
- [x] fresh predeploy production backup;
- [x] app-only Web/API/Worker activation;
- [x] production defect acceptance: zero blank weapon identities in weapon analytics and 11 inspected match details;
- [x] unchanged 20-table manifest / Alembic head / PostgreSQL and Redis identities;
- [x] controlled d262fc9 -> 3a803822 -> d262fc9 rollback drill;
- [x] rollback proof 2/2;
- [x] aggregate release-check 60/60.

#### +24h — not before 2026-09-22 00:56:46 KST

- [ ] repeat immediate operational matrix;
- [ ] compare error/queue/database-growth deltas;
- [ ] inspect backup result;
- [ ] classify any new defect before correction.

#### +7d — not before 2026-09-28 00:56:46 KST

- [ ] repeat operational matrix;
- [ ] capacity/resource trend;
- [ ] unknown item/game-mode incidence;
- [ ] backup retention state;
- [ ] real Web Vitals sample if the existing production telemetry actually provides one;
- [ ] if unavailable, record `NOT OBSERVED`, not fabricated GREEN.

Exit:

- [ ] all three chronological checkpoints complete;
- [ ] every discovered defect ledgered;
- [ ] checkpoint.

### P13-05 — Stabilization and terminal acceptance

If no production defect requires source change:

- [ ] preserve source/runtime unchanged;
- [ ] do not create a no-op release.

If a defect requires correction:

- [ ] one recorded defect/hypothesis at a time;
- [ ] TDD/focused RED -> GREEN;
- [ ] rerun directly affected deterministic gates;
- [ ] rerun security/secret review if auth/provider/logging changed;
- [ ] if production deployment is needed, create exact Git SHA/artifacts;
- [ ] security-scan exact production artifact;
- [ ] run applicable parity/capacity/release gates;
- [ ] fresh predeploy backup decision;
- [ ] app-only activation unless separately authorized otherwise;
- [ ] production acceptance + preservation + rollback evidence.

Terminal:

- [ ] reconcile README/ENVIRONMENT/ROADMAP/quality docs only for material changes;
- [ ] final production smoke;
- [ ] final secret/PII/raw-payload review;
- [ ] write Phase 13 final acceptance evidence;
- [ ] update durable handoff;
- [ ] mark P13 DONE;
- [ ] set current task/step pointers null;
- [ ] final checkpoint;
- [ ] require `CHECKPOINT_MATCH`.

## 5. Stop conditions

Stop and record a blocker before mutation if:

- live runtime/image/volume/database state contradicts Phase 12 terminal evidence;
- production data would need direct correction/reseed/backfill;
- a migration/dependency/API-contract/metric/parser change appears necessary;
- evidence requires storing raw upstream payload or sensitive user/provider data;
- an upstream schema/asset change is maintenance rather than an immediate production defect (route to P14);
- an observation checkpoint has not reached its chronological boundary;
- a hotfix cannot satisfy normal security/backup/rollback gates.

## 6. Exit condition

P13 is DONE only when:

1. a privacy-minimized real-data matrix exists;
2. real upstream semantics are classified truthfully;
3. ingestion/RQ/Redis/database behavior is proven stable or corrected;
4. immediate, +24h, and +7d checkpoints are all complete at the real times;
5. every P13 defect is resolved or truthfully deferred only where observation itself is unavailable;
6. no secret/PII/raw upstream payload exists in durable evidence;
7. docs/handoff reflect actual production state;
8. all P13 ledger entries are DONE;
9. current pointers are null;
10. `projectctl verify-state` returns `CHECKPOINT_MATCH`.

Phase 14 is not started by P13 issuance or completion.
