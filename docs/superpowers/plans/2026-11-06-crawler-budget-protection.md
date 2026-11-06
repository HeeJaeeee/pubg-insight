# Crawler Budget Protection Implementation Plan

> Use superpowers:executing-plans inline. Preserve the same-checkout continuation state and all earlier uncommitted rate-limit changes. Do not commit or deploy the combined candidate without its required acceptance.

**Goal:** Public crawls spend zero PUBG API requests or queue jobs; guests can acquire after server-verified human checks; reduce player analytics memory without changing results.

**Architecture:** ADR0009. HTTP ProductService is read-only absent an IP/resource-bound Redis grant. The browser retries428 once after a same-origin Turnstile verification. SSR and OG never forward grants. Workers retain their existing bounded behavior.

**Tech Stack:** Existing FastAPI/Redis/Next/React/Turnstile, no new dependencies.

**Spec:** docs/adr/0009-human-verified-acquisition.md; user selected guest plus human verification.

## Global Constraints
- Preserve existing rate-limit recovery changes and tools/week6_lab.db; no resets, gate weakening or dependency changes.
- Grant TTL600s, random256bits, SHA256 Redis keys, exact resource scope and trusted IP binding; no account/cookie shortcut.
- HTTP428 means verification needed, not404. Existing cache-only data remains public. Invalid/expired proof never permits acquisition.
- No change to parser/metric versions or quantities. No event truncation or memory-limit increase.

## Review Focus
- Spoofed headers, direct API access and missing Redis must not enable upstream calls or enqueue.
- Cold SSR must remain a crawlable200 shell rather than a false404; verified browser may resolve true404.
- Parallel queries share one challenge per resource; cancellation and expiry do not cause unbounded retries.
- Grants for one player/IP cannot acquire another player's data or survive beyond600s.
- Scoped SQL must preserve metrics for reused attack IDs, self damage, suicide and attachment transitions; unrelated match-detail behavior stays intact.

## Task1 — Server acquisition boundary
Files: security/acquisition module, api/dependencies.py, api/app.py, services/product.py, backend/tests/test_human_acquisition.py.
- [x] RED: cache-only cold/stale/refresh and queue paths make zero upstream/job calls; validate scoped grants and failures.
- [x] Add HumanVerificationRequired and HTTP428 handler; service flag defaults true for trusted workers, real HTTP defaults false.
- [x] GREEN: acquisition + product/cache/security regressions, canonical verify-data/contract; checkpoint.

## Task2 — Guest challenge and browser retry
Files: app/api/pubg/verify/route.ts, api/humanVerification.ts, api/client.ts, TurnstileWidget, UIProvider, tests/human-verification.test.ts(x).
- [x] RED: same-origin validation, action/hostname/expiry, issuance bounds, one challenge for parallel same-player requests, bounded retry/cancel.
- [x] Verify Turnstile, issue scoped Redis grants, display existing widget in accessible dialog; no grants forwarded by SSR/OG.
- [x] GREEN: UI DOM challenge/cached/expired/cancel/navigation tests, typecheck/build.
- [x] Actual browser QA: user manually started preview after automatic launch rejection; desktop1440/mobile390 automatic fixture flow and screenshots passed.

## Task3 — Analytics memory
Files: repositories/ingestion.py, backend/tests/test_analytics_sample_scope.py.
- [x] RED: instrument SQL/loaded evidence to prove only player-specific records loaded; compare every metric with unfiltered fixture results.
- [x] Load selected player evidence at SQL boundary while keeping full-match API unchanged.
- [x] GREEN: repository/metrics/product suites; checkpoint.

## Task4 — Verification and handoff
- [x] Applicable executable gates, independent review and material RED/GREEN fixes; runtime constraints recorded.
- [x] Origin/edge error distinctions and outstanding acceptance documented in report.
Final source checkpoint and verify-state are the handoff gate. Actual browser, fullParity23, fullbackend430, ordinary forkedRQ, image security and quiet capacity passed; authorized production release is in progress.

## Evidence-backed verification amendment

Isolated PostgreSQL18/Redis8 and unchanged Linux fixture capacity probe became available through loopback-only SSH QA. The probe initially failed8idempotent batches because its existing code assumed ingest_match never returnedNone, contrary to the existing HEAD contract. It now requires a complete persisted result for that path, preserving every capacity/failure threshold. Exact probe GREEN:single0.082s,batch0.305s,failed0,duplicate1,queue0,network0; ops22PASS. This does not certify fullLocalParity or ordinary forkedRQ timing.

## Continuation update — dedicated automatic verification and isolated acceptance

Created a dedicated Non-interactive Turnstile widget for pubginsight.com, without pre-clearance. Acquisition uses NEXT_PUBLIC_PUBG_ACQUISITION_TURNSTILE_SITE_KEY and PUBG_ACQUISITION_TURNSTILE_SECRET_KEY; existing login keys remain independent. Secret stored root-only and production.env backed up before merge. Images have not yet been activated.

The user manually started the preview after automatic launch was rejected. Actual Edge browser1440/390 automatic fixture flow passed: SSR200, one grant,6 proof retries each, zero runtime errors/overflow. This is not a live Turnstile token acceptance claim. Dedicated-key regressions, canonical UI and optimized build passed.

Fresh ops/projectctl220PASS. Corrected obsolete384m test expectation to the approved1024m baseline; both384m and1536m negative controls still fail. Account-route principal overrides now restore between tests (combined41PASS).

Full Parity on the shared OCI host must use a separate COMPOSE_PROJECT_NAME, network and both named volumes; no production volumes/environment are mounted. Compose namespace overrides retain production defaults. verify-parity --network checks exact expected network membership; wrong-network negative control fails. Remaining: isolated fullParity/ordinaryRQ and release gates, then authorized canonical deployment.
