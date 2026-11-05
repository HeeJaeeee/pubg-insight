# PUBG Insight Visual Reference Governance

**Status:** Phase 2 frozen visual-language rationale record

**Current scope — 2026-11-05:** the Phase 2/P16 rationale and dated acceptance below remain historical evidence. Current Armory tokens live in `apps/web/src/v2/foundation/tokens.css`; [ADR 0003](../adr/0003-frontend-v2-armory-track.md) and [ART_DIRECTION.md](v2/ART_DIRECTION.md) define its accepted palette/shape/motion differences. The current source manifest also records bounded community-source flare and Crystal/Survivor insignia exceptions in ART_DIRECTION; those files must not be described as official-source art. This does not broaden the default official-image requirement or certify today's full visual matrix.

Visual references are evidence, not a license to copy unrelated dashboard conventions.

## Reference classes
- official PUBG weapon/attachment/player imagery
- official PUBG visual language where useful for subject recognition
- approved product-specific interaction/reference captures

## Frozen Phase 2 visual-language rationale

The Phase 2 accent/state palette is derived from PUBG's own recurring in-product visual language, recorded here as evidence for each non-neutral decision:

| Decision | PUBG evidence |
|---|---|
| Selection/CTA yellow accent (`accent` role) | PUBG's interactive highlight across official pubg.com marketing UI and in-game menus — the series' most recognizable interactive color; used sparingly for selection/interactive emphasis only |
| Win/top-placement amber (`positive` role) | PUBG "WINNER WINNER CHICKEN DINNER" gold/amber family; semantically maps to placement success (top10, wins) |
| Blue-zone/safety amber (`warning` role) | PUBG's safety-zone UI amber; semantically maps to "attention but still valid" states (partial/stale evidence) |
| Red-zone red (`danger` role) | PUBG red-zone family; reserved for error/upstream-failure states only |
| Near-black desaturated panel canvas (dark theme) | PUBG lobby/in-game UI fields are near-black desaturated panels with off-white text, not pure black/white |
| Off-white text on dark (not pure white) | matches PUBG lobby typography rendering; reduces halation on dark canvases |
| Near-square panel radii | PUBG panels/menus use squared or barely-rounded corners; large playful radii read as generic SaaS |

Neutral roles (canvas/surface/text/divider) are neutral-gray decisions tuned per theme for contrast, not brand claims. No other saturated colors are permitted in production UI. This table is the required justification record for the token values implemented in `apps/web/src/ui/tokens.css`.

## Phase 16 information-architecture / current-reference addendum

**Review date:** 2026-09-22 KST

Phase 16 rechecked the current PUBG stat-site baseline and the live official PUBG weapon catalog before implementation.

### Current comparison references

- OP.GG PUBG: player search, recent/favorite access, season/mode/category/leaderboard concepts.
- DAK.GG: compact top-level navigation and familiar competitive-stat summaries.
- PUBG Lookup: explicit Overview / Combat / Survival / Matches separation and distinct match reports.
- Tracker Network PUBG: lifetime/season stats, detailed match reports, leaderboards and comparison concepts.
- Chrome Performance Insights / web.dev content-visibility guidance: LCP/CLS/INP, cache lifetime, image delivery, render-blocking work and below-fold rendering deferral.

These references define **baseline discoverability expectations only**. PUBG Insight must not copy their visual identity or collapse into a generic stat-card dashboard.

### P16 product-specific differentiation

The visual/information hierarchy remains:

1. Player identity and current competitive context.
2. Familiar baseline stats and recent form.
3. Recent match selection.
4. One selected Weapon object with current official imagery.
5. Attachment state/performance evidence attached to that weapon.
6. Dense Statistics as a separate deliberate analysis layer.

The main differentiated question remains: **what weapon was actually used, what attachment state was observed, and what match outcomes co-occurred with that choice in the accepted telemetry sample?**

### Rich official weapon imagery

P16 keeps the pinned `pubg/api-assets` set for telemetry-ID identity/fallback coverage, but supplements it with locally materialized richer renders from the official PUBG.com live weapon catalog.

Governance:
- local runtime path: `apps/web/public/assets/weapons/rich/`;
- provenance: `apps/web/public/assets/weapons/rich/provenance.json`;
- revision: `pubg-com-2026-09-22`;
- each materialized render records original official source URL, byte count and SHA-256;
- production/runtime hotlinking is forbidden;
- richer render lookup may cover a known telemetry alias such as `Item_Weapon_M416_C` -> M416;
- an unknown telemetry ID must still remain UNKNOWN rather than borrowing a visually similar asset.

### P16 visual acceptance

Fresh acceptance covers 390 / 1024 / 1440 layouts in both Dark and Light, plus the existing 320 zoom/reflow hardening lane. The canonical visual goldens were not updated merely to absorb P16 differences; the existing visual gate completed with no failed test IDs.

## Provenance requirement
Each curated reference or asset set must record:
- source
- source version/date or commit when applicable
- local curated path
- intended use
- review date

## Runtime rule
Production must not depend on mutable GitHub raw URLs or other unpinned remote asset hotlinks for core PUBG imagery. Curated production assets are stored locally with a manifest.

## Design rule
References inform subject fidelity and interaction quality. They do not override the PUBG Insight UI/UX, motion, accessibility, responsive, or anti-generic contracts.
