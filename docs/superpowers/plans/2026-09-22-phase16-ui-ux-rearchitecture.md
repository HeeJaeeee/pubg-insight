# Phase 16 — PUBG Insight Information Architecture and Visual Rebuild

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

**Date:** 2026-09-22 KST
**Task:** P16-ui-ux-rearchitecture

## Goal

Make PUBG Insight feel like a mature PUBG stat product at first glance while making its telemetry-backed Weapon -> Attachment -> Performance analysis unmistakably different after the baseline overview.

## Execution sequence

### P16-00 — Research/contract freeze
- Reconstruct historical differentiation.
- Audit current UI/source/assets.
- Record 2026-09-22 competitor, official-asset and web-performance evidence.
- Freeze navigation and page hierarchy before implementation.

### P16-01 — Global/player shell
- Replace ad-hoc inline page headers with one reusable AppShell/primary nav.
- Rebuild home search page with clear product promise and compact account/recent/favorite utilities.
- Player routes get sticky/anchored Overview, Matches, Weapons and Detailed Statistics navigation.

### P16-02 — Baseline player overview
- Rebuild season/ranked/lifetime presentation into a legible summary hierarchy.
- Add core familiar stats derived only from already-returned summary fields.
- Rebuild recent-match presentation with human context where the API already exposes it.
- Put baseline stats before telemetry analysis.

### P16-03 — Weapon/attachment insight + assets
- Audit registry/manifest mismatches and missing materialized assets.
- Use richer official PUBG.com weapon renders locally for supported live weapons where provenance is available.
- Keep official API-assets icon fallback for items without richer renders.
- Replace text-only weapon toolbar with compact image/name selector.
- Recompose attachment information as slots/categories tied to selected weapon.
- Preserve truthful UNKNOWN behavior.

### P16-04 — Perceived loading/performance
- Audit query start order and duplicate rendering.
- Keep player identity/summary independent from slower secondary summaries.
- Add stable skeletons and section-local status.
- Apply below-fold rendering deferral only where it does not break a11y/tests.
- Preserve P15P staleTime/gc/refetch rules.

### P16-05 — Dense Statistics IA
- Add consistent player navigation shell to dense route.
- Keep dense tables/comparison/methodology in the secondary layer.
- Provide obvious transitions back to Overview / Weapons.

### P16-06 — Regression gates
- RED/GREEN focused component tests for nav hierarchy, baseline summary, asset fallback and loading behavior.
- typecheck; existing Phase 5/6/7/8 product gates; security; canonical visual tests.
- no golden rewrite and no assertion weakening.

### P16-07 — Fresh browser acceptance
- Run canonical 390/1024/1440 Dark/Light screenshots.
- Record visual/performance findings.
- Reconcile ROADMAP/ENVIRONMENT/handoff/workplan and close only with CHECKPOINT_MATCH.
