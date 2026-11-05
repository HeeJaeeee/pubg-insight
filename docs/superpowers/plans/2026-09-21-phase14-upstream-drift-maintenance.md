# Phase 14 — PUBG Upstream Drift and Data-Coverage Maintenance Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

**Date:** 2026-09-21 KST
**Phase:** 14
**Purpose:** Expand official PUBG item/name/asset coverage and keep production presentation accurate without changing frozen metric semantics.

## 1. Starting state

- P13 production hotfix runtime: `d262fc977238abba45974bbacfafe2f6275611d4`.
- Immediate rollback target: `3a803822ea6a33615d88df134a72f4ea55bd8b97`.
- P13 +24h/+7d observation waits were explicitly waived by the user; no early observation was relabeled as completed evidence.
- Production drift inventory already showed:
  - 71 non-empty weapon IDs, 9 not covered by the current known mapping;
  - 61 attachment IDs, 6 not covered by the current known mapping.
- The current frontend asset registry contains only three weapon entries and six attachment entries, so valid production PUBG IDs can render as raw internal IDs plus `UNKNOWN`.

## 2. Scope

Phase 14 is maintenance, not new analytics.

Allowed:

- refresh official PUBG API/documentation and `pubg/api-assets` evidence;
- inventory production unknown weapon/attachment/mode IDs using privacy-safe structural evidence;
- add mapping-only item display names/classes/slots;
- materialize official assets locally with pinned provenance;
- improve product presentation so officially known IDs do not fall through to raw-ID/UNKNOWN UI;
- preserve explicit raw-ID fallback for truly unknown future IDs;
- add deterministic tests for newly covered mappings and fallback behavior;
- produce a normal immutable maintenance release after the existing security/parity/release gates.

Not allowed without a separate ADR/Exception:

- change parser or metric definitions;
- reinterpret historical telemetry;
- fabricate names/classes/assets not proven by official upstream evidence;
- remove unknown-ID preservation;
- add a new endpoint family, provider, migration, dependency, or database reset;
- replace official subject imagery with unofficial/stock substitutes.

## 3. Execution checklist

### P14-00 — Issuance baseline

- [x] Record P13 time-observation waiver without fabricating +24h/+7d evidence.
- [x] Preserve the accepted d262 production runtime and rollback identity.
- [x] Confirm Phase 14 already exists in the repository roadmap.
- [x] Freeze P14 mapping-only/semantic-change decision rule.
- [x] Set P14 as the current ledger task.

### P14-01 — Production drift inventory

- [ ] Read the current official item dictionary/asset source identity.
- [ ] Extract the exact production unknown weapon IDs.
- [ ] Extract the exact production unknown attachment IDs.
- [ ] Inspect game-mode/stat vocabulary drift.
- [ ] Classify every observed unknown as:
  - mapping-only;
  - known upstream item without local asset;
  - genuinely unknown/future upstream value;
  - semantic change requiring STOP/ADR.
- [ ] Record privacy-safe inventory evidence.

### P14-02 — Official mapping and asset provenance

- [ ] Re-check the pinned official PUBG item dictionary.
- [ ] Re-check official asset paths/blob identities for mapping-only items.
- [ ] Add only evidence-backed display name/class/slot mappings.
- [ ] Materialize available official assets locally.
- [ ] Extend `apps/web/public/assets/manifest.json` with upstream path/blob/natural-size provenance.
- [ ] Preserve natural aspect ratio and no-hotlink rule.
- [ ] Do not fabricate an image when official render evidence is unavailable.

### P14-03 — Product presentation coverage

- [ ] Extend `weaponRegistry.ts` / attachment registry to cover newly proven items.
- [ ] Ensure known production IDs render human display names instead of raw internal IDs.
- [ ] Ensure officially mapped assets render instead of an empty UNKNOWN stage when available.
- [ ] Preserve raw ID + UNKNOWN fallback for genuinely unknown future IDs.
- [ ] Keep non-gun damage items truthfully named/classified rather than pretending they are firearms.
- [ ] Verify attachment labels and slots.

### P14-04 — Deterministic and visual regression

- [ ] Add mapping coverage tests for the production drift set.
- [ ] Retain a synthetic future-ID case proving unknown fallback still works.
- [ ] Run product/core/detailed-statistics tests.
- [ ] Run typecheck/lint/build.
- [ ] Run visual checks without rewriting goldens merely to hide a regression.
- [ ] Verify dark/light/responsive behavior of expanded item labels/assets.

### P14-05 — Data/ingestion drift gates

- [ ] Verify duplicate/partial/unknown telemetry rules remain unchanged.
- [ ] Re-run data and ingestion gates.
- [ ] Verify parser_version remains `1.0.0`.
- [ ] Verify metric_definition_version remains `1.0.0`.
- [ ] If any semantic change is discovered, STOP and issue an ADR/Exception instead of silently mapping it.

### P14-06 — Maintenance release

- [ ] Create a dedicated Git SHA for accepted P14 source/assets.
- [ ] Build exact amd64 validation and ARM64 production artifacts.
- [ ] Run exact security scan/review.
- [ ] Run Local Parity/capacity as applicable.
- [ ] Take a fresh predeploy backup decision.
- [ ] Preserve PostgreSQL/Redis volumes and Alembic head.
- [ ] Activate app-only Web/API/Worker artifacts.
- [ ] Verify production known-item presentation and unknown fallback.
- [ ] Perform rollback/forward-restore proof if required by the runbook.
- [ ] Run aggregate release-check.

### P14-07 — Terminal acceptance

- [ ] Reconcile README/ENVIRONMENT/ROADMAP/runbook only for material changes.
- [ ] Record final production unknown-item counts after mapping coverage.
- [ ] Run secret/PII/raw-payload review.
- [ ] Write final P14 evidence/handoff.
- [ ] Mark P14 DONE and require `CHECKPOINT_MATCH`.

## 4. First acceptance target

The first visible production target is the currently deployed player analytics screen. Valid official PUBG item IDs such as ACE32, M24, MP5K, Mini14, Mk12, SKS and observed damage items must no longer appear as raw internal identifiers merely because the local registry is incomplete.

This target does **not** remove the generic unknown-ID safety path. A future ID not proven by official evidence must still render safely as unknown rather than receive an invented name or image.
