# ADR 0003 — Frontend v2 ("Armory") presentation-layer track

**Status:** Accepted by explicit user authorization (2026-09-27). Art Direction content is pending user screenshot approval.
**Date:** 2026-09-27 KST
**Protocol path:** Exception Protocol → UI language / motion language / dependency / design-contract impact → ADR
**Branch:** `redesign/frontend-v2` (git worktree `E:\Dev\PUBG Insight-v2`, forked from `07775e6` = P30 candidate `2e92dc7` + P30 security-policy binding only)

## Current implementation / supersession record — 2026-11-05

This accepted ADR records the 2026-09-27 track decision; its branch, worktree, pending-approval and planned-removal wording is historical. The recovered Armory is now on `main` and served at the site root (`3b970f1`), with presentation in `src/v2` and lab files in `src/app/[locale]/lab`. Legacy `src/ui/product` and `src/ui/statistics` still exist: the later dead-code audit (`0a31f7d`) removed only a proven orphan rather than the wholesale removal anticipated below. Do not delete the rest based on this original plan alone.

Subsequent user-approved amendments supersede the original dark-only/system-font choices: P18 §12a–12a-3 implements light plus dark, with unset=dark and explicit system preference (`737a756`, `b916484`, `6b2f728`); ADR 0007 retains Latin Pretendard/Barlow and uses Korean-only NanumSquare Neo (`35db219`). Home replay autoplay/map reveal and tutorial helper-copy/outside-click behavior are scoped exceptions in P18 §3 and §12c–12c-2. Official-source art remains the default; the existing flare and Crystal/Survivor community-source replacements are explicitly bounded and provenance-recorded in [ART_DIRECTION.md](../design/v2/ART_DIRECTION.md), not asserted to be official. These records do not authorize unrelated design/dependency/scope changes or certify a new P31.

Use [CURRENT_STATUS.md](../CURRENT_STATUS.md) and `.agent` for present release/continuation state. Original decisions and rationale below remain intact.

## Context

P29 certified the product as 62/62 COMPLETE. The user reviewed the resulting frontend and judged it wireframe-level ("AI slop"). Fresh review of the P29 capture `test-results/p29-visual/players_steam_WiskyNINJA-1440-dark.png` agrees. It shows:

- an empty weapon stage;
- 3 of 4 weapon tabs rendered as "알 수 없는 무기";
- concatenated labels ("SCAR-L알 수 없는 무기", "무기 인사이트 보기상세 통계 보기");
- a nearly empty recent-form chart;
- duplicated notices.

Root causes:

1. The design contracts (`UI_UX_SYSTEM.md`, `P18_UI_UX_CONTRACT.md`, `ANTI_GENERIC_RULES.md`) are almost entirely prohibitions: system font only, radius ≤ 4px, no gradient/glow, a single accent, no hero, no ambient motion. "No slop" collapsed into "no design".
2. Acceptance was machine-only (DOM presence and bounding boxes), with no human visual approval.
3. Only weapon and attachment images were imported. Maps, insignias, killfeed icons, vehicles and dictionaries from `pubg/api-assets` were unused.

The user decided on 2026-09-27:

- P30 continues unchanged. P31 "FINAL" language is deferred. v2 is a separate track.
- Mood: in-game lobby / armory, dark only.
- Frontend-first on existing APIs, with one approved backend exception: Match API field exposure (plan Task 8).
- Dependencies allowed: self-hosted fonts, GSAP (+ `@gsap/react`), Lottie only if genuinely needed.
- Lightweight governance: typecheck, build, unit/a11y, visual regression, and a user screenshot approval per scene.
- Scene mode and detail mode share a page via `?view=detail`.
- Baseline tracker features (dak.gg, op.gg, PUBG Lookup, tracker.gg) must be supported.

## Decision

1. **Separate track.** v2 is developed on branch `redesign/frontend-v2` in its own git worktree, so that the P30 checkout, its `.agent/` ledger and its `CHECKPOINT_MATCH` are never touched.
   - Main `.agent/workplan.json` is part of the P30 checkpoint manifest (`tools/projectctl.py` `_manifest_excluded`). Editing it now would break P30 `CHECKPOINT_MATCH`.
   - Therefore v2 progress is tracked in `docs/design/v2/PROGRESS.md` on the v2 branch. The v2 track is registered in the main ledger only after P30 closes (P30-08), as a new task preceding P31.
2. **Binding design source for v2 code** is `docs/design/v2/ART_DIRECTION.md`. For code under the v2 paths, it supersedes these clauses:

   | Superseded clause | v2 replacement |
   |---|---|
   | `UI_UX_SYSTEM.md` Typography: system font only | Pretendard + Barlow Condensed, self-hosted via `next/font/local`, OFL (ART_DIRECTION §4) |
   | `UI_UX_SYSTEM.md` Radius 0/2/4 only | 0 / 2 / 6 plus chamfer clip-path signature (§5) |
   | `UI_UX_SYSTEM.md` "No gradients, no blobs" and two shadows only | Gradients allowed **only as light** (spotlight, vignette, floor reflection). Blobs, rainbow and brand gradients remain forbidden (§3, §5) |
   | `UI_UX_SYSTEM.md` single non-neutral accent set | v2 semantic palette: signal / win / top10 / zone / danger, each meaning-bound (§3) |
   | `UI_UX_SYSTEM.md` Theme contract: independently verified Dark and Light | Dark only in v2. Theme persistence API/account code is retained but the UI is hidden |
   | `P18_UI_UX_CONTRACT.md` §2 "oversized hero forbidden" | Scene-per-screen composition with one dominant PUBG object (§6) |
   | `P18_UI_UX_CONTRACT.md` §6 timing envelope (≤320 ms) and "hover scale everywhere" ban | v2 choreography table (§7): entrance ≤ 700 ms once per route, Flip 380–450 ms, hover scale ≤ 1.04 on thumbnails only |
   | `MOTION_SYSTEM.md` motion via `motion` package only | `motion` + GSAP (+ React `ViewTransition`), all inside `apps/web/src/motion/` |

   Unchanged and still binding:

   - security, auth and data rules;
   - OpenAPI-generated types;
   - unknown IDs are never substituted with look-alike assets;
   - official assets only, with no generated PUBG imagery;
   - accessibility (contrast ≥ 4.5:1 body, 44 px targets, keyboard, reduced-motion equivalence);
   - performance budgets.
3. **Code layout.**
   - Presentation code: `apps/web/src/v2/**`.
   - Motion boundary: `apps/web/src/motion/v2/**`. This keeps the existing single motion boundary; GSAP is also confined there.
   - Dev-only lab routes: `apps/web/src/app/lab/**`, returning 404 in production unless `PUBG_INSIGHT_LAB=1`.
   - Legacy `ui/product` and `ui/statistics` are removed in plan Task 13, when routes swap to v2.
4. **Test replacement, not weakening.**
   - Legacy restriction tests keep guarding legacy code until it is deleted.
   - Where a legacy global scan would reject v2 rules, the scan is scoped to non-v2 paths **and** a v2 equivalent test is added in the same change:
     - `motion-hardening` hover scan → v2 hover rule test;
     - motion boundary → extended to `gsap`.
   - v2 adds: token presence and contrast tests, motion-boundary import tests covering GSAP, reduced-motion final-state tests, asset manifest hash tests, and registry unknown-ID tests.
5. **Dependencies** (exact pins, web workspace only): `gsap`, `@gsap/react`. Fonts are vendored woff2 files with license and provenance, not npm packages. Lottie is not added unless a concrete scene requires it (a new ADR addendum is required).
6. **Assets.**
   - `pubg/api-assets` at pinned commit `32b13b51128b8d8909ae5e77f3b833e01230b24d` (same revision as the existing manifest), imported by `tools/import_api_assets.mjs` with sha256 provenance.
   - Excluded: `Assets/Logos` (official-brand confusion risk), `Assets/Teams` (esports team IP, out of scope), deprecated rank folders, and Git LFS pointer stubs (`*_High_Res.png`).
   - pubg.com key art is not used (ART_DIRECTION §9).

## Consequences

- P29/P30 certification applies to the legacy frontend only. A v2 release requires its own acceptance and a redefined P31 matrix (plan Task 14).
- Production deployment of v2 requires separate explicit user approval.
- The Task 8 backend exposure is limited to already-ingested Match API fields. If a migration is needed, work stops for separate approval.
