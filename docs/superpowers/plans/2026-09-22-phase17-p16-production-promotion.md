# Phase 17 — P16 Immutable Production Promotion

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

**Date:** 2026-09-22 KST
**State:** active
**Goal:** ship the accepted P16 checkout to production as an immutable, rollback-proven release.

## P17-00 — Release issuance and source inventory

- Run mandatory context after task/ledger issuance.
- Read P16 terminal evidence and release/security/runbook docs.
- Enumerate every tracked modification and untracked path.
- Classify release source, release evidence/docs, generated local artifacts, and unrelated user state.
- Confirm no dependency/schema/API/metric drift.
- Freeze P15-P as the known-good rollback anchor.
- Durable checkpoint.

## P17-01 — Release diff review and Git identity

- Review all accepted P16 source/evidence/docs diffs.
- Rerun final product/typecheck/build/contract/secret checks.
- Exclude .ai-bridge, tsbuildinfo, nul, volatile test output and unrelated local artifacts.
- Create one dedicated release commit from accepted P16 source/docs/evidence.
- Record the full Git SHA.
- Require release-source worktree identity to match the committed candidate.

## P17-02 — Immutable artifacts and exact security binding

- Build ARM64 Web production image from exact candidate SHA with non-empty NEXT_PUBLIC_TURNSTILE_SITE_KEY.
- Build ARM64 Backend image from exact candidate SHA; API/worker share it.
- Build same-source native Web/Backend validation images for Local Parity/capacity only.
- Record immutable IDs/config digests.
- Run repository/image Trivy and secret/config review.
- Require zero unreviewed HIGH/CRITICAL drift versus accepted reviewed baseline.
- Verify changed runtime source inside exact images where relevant.

## P17-03 — Candidate local release matrix

- Start required Local Fast/Parity dependencies without deleting volumes.
- Run contract/auth/data/ingestion/product/core/dense/hardening/security gates.
- Run production build, Phase8 browser/Web Vitals, canonical visual with no golden update.
- Run Local Parity against native same-SHA artifacts.
- Run capacity and release-check using explicit production/native identities.
- Stop only services started for the verification session if appropriate.
- Durable checkpoint.

## P17-04 — Production safety boundary

Read-only production inventory:
- live Web/API/worker tags/image IDs;
- PostgreSQL/Redis container and named-volume identities;
- Alembic head;
- authoritative non-sensitive row-count manifest;
- backup timer/service state;
- root/live/ready/JWKS and primary product smoke.

Then:
- verify/select fresh pre-deploy PostgreSQL backup;
- freeze exact activation and rollback commands;
- prove P15-P compatibility with current forward schema;
- checkpoint before any production mutation.

## P17-05 — Production deployment

- Transfer/pull exact P17 ARM64 artifacts.
- Verify IDs before activation.
- Recreate only Web/API/worker from exact P17 tags with no build and no dependency recreation.
- Preserve PostgreSQL/Redis containers and named volumes.
- No Alembic downgrade or destructive DB action.
- Verify application container health.

## P17-06 — Public P16 acceptance

Verify on the real production origin:
- root/live/ready/JWKS;
- auth entry points and provider configuration boundaries;
- player search/summary/current season/ranked/lifetime;
- recent matches;
- weapon/attachment analytics;
- Dense Statistics;
- P16 player nav and return path;
- baseline-stat hierarchy;
- M416 rich official render and local asset path/cache policy;
- no runtime rich-asset hotlinks;
- repeat-route latency versus P15-P baseline;
- browser responsive/light/dark smoke where feasible.

## P17-07 — Controlled rollback / forward proof

- Capture pre-drill manifest.
- Switch only Web/API/worker P17 -> P15-P.
- Verify health/readiness/JWKS/product/worker/PostgreSQL/Redis and manifest/volume preservation.
- Restore P17 exact artifacts.
- Repeat required smoke.
- Validate machine-readable rollback proof with projectctl.
- No DB downgrade/restore/reset.

## P17-08 — Terminal acceptance

- Update ROADMAP, ENVIRONMENT, RELEASE_RUNBOOK, handoff, release/security evidence.
- Record final production SHA and image digests.
- Rerun terminal source/secret/security checks.
- Mark P17 DONE.
- Set current task/step null.
- Write checkpoint and require CHECKPOINT_MATCH.

## Hard boundaries

- No product expansion.
- No dependency upgrades.
- No migration by default.
- No reset/revert/clean/stash-all.
- No test weakening or visual-golden rewrite.
- No secrets/tokens/cookies/real-user PII in evidence.
- Production stays P15-P until exact P17 deployment has passed acceptance.
