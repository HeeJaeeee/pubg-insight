# PUBG Insight UI/UX System Baseline

**Status:** Phase 2 frozen semantic-role/token/typography contract

**Current scope — 2026-11-05:** this is the original Phase 2 baseline. For the current Armory presentation, [ADR 0003](../adr/0003-frontend-v2-armory-track.md) and [ART_DIRECTION.md](v2/ART_DIRECTION.md) supersede its listed typography/radius/light-gradient/palette/motion clauses. The original system-font and `data-theme` behavior below is not the current v2 font/theme implementation. P18 [§12a–12d](P18_UI_UX_CONTRACT.md) govern independently tuned light/dark, unset=dark (`data-v2-theme`, browser `v2-theme`), first-visit tour and Korean-only NanumSquare Neo with retained Latin faces. The account API's theme field exists separately. Official-source imagery remains the default with only the explicitly recorded flare/insignia provenance exceptions in ART_DIRECTION. Frozen original values and phase outcomes are retained below for traceability.

## Product-specific hierarchy
The interface is structured around PUBG objects, not dashboard containers:
1. player
2. match
3. weapon
4. attachment
5. metric/provenance

A layout that still reads naturally after replacing PUBG nouns with generic business nouns is a failure candidate.

## Semantic visual roles (frozen Phase 2)

Role names describe meaning, never a color. Every production UI color resolves to a semantic custom property.

| Role | Meaning | Evidence / rationale |
|---|---|---|
| `canvas` | app background behind all surfaces | PUBG in-game/lobby dark fields are near-black desaturated panels; light theme uses neutral paper-white for daylight legibility |
| `surface` | raised content panel | PUBG UI panels sit slightly above the canvas; light theme mirrors with an elevated neutral |
| `surface-strong` | highest-contrast panel (weapon focus, identity) | PUBG weapon-inspect screens emphasize the weapon silhouette against a quieter field |
| `text` | primary copy | high-contrast neutral; dark theme uses warm-leaning off-white (PUBG lobby text is off-white, not pure white) |
| `text-muted` | secondary/provenance copy | provenance must recede without failing contrast floor (>= 4.5:1 body) |
| `divider` | structural hairlines | PUBG panels use thin edge lines rather than heavy card borders |
| `accent` | selection/interactive highlight | PUBG's signature interactive yellow (used for selection/CTA in official PUBG.com and in-game UI) — the only saturated brand accent |
| `positive` | survival/placement success | PUBG uses warm amber/gold for win/chicken-dinner moments; reuse for top placement |
| `warning` | partial/stale evidence | PUBG safety-zone amber family; semantically "attention, still valid" |
| `danger` | error/upstream failure | PUBG red-zone family; reserved for failures only, never decoration |
| `focus` | keyboard focus ring | single deterministic high-contrast ring role; must be visible on both canvases |

Non-neutral colors are restricted to `accent` (PUBG selection yellow), `positive` (PUBG win-amber), `warning` (zone amber), `danger` (red-zone red), `focus`. Everything else is neutral. No gradients, no blobs, no decorative saturation.

## Spacing / radius / shadow / focus scales (frozen)

- Spacing: 4px base grid (`--space-1` 4 … `--space-8` 32; plus `--space-page` 16/24/40 responsive page gutter).
- Radius: restrained set (`--radius-none` 0, `--radius-sm` 2, `--radius-md` 4). PUBG UI is panel-driven with near-square corners; large playful radii are prohibited.
- Shadow: two elevation roles only (`--shadow-raised`, `--shadow-overlay`) — flat panel-first hierarchy, no glow effects.
- Focus: `--focus-ring` (2px accent-equivalent, 2px offset) applied consistently; focus is never removed.

## Typography (frozen)

System font stack only (no new font dependency; deterministic rendering):
- `--font-ui` / `--font-numeric`: system UI stack; numerals use `font-variant-numeric: tabular-nums` so metrics align in tables/dense layer.
- Scale roles: `display` (player identity), `title` (weapon/section anchor), `body`, `label` (data labels), `micro` (provenance/method). Sizes via clamp() across 390/1024/1440.
- PUBG numeric identity: PUBG's stat typography is condensed/uppercase for labels. We approximate with `letter-spacing` + `text-transform` roles on system fonts — a semantic approximation, not a font swap.

## Theme contract
- Dark and Light are separate designed themes (not inversion): each role gets independently chosen values tuned for its canvas.
- Theme switch: deterministic `data-theme` attribute on `<html>` (`dark` default, `light`), no-flash inline script, system-preference default respected; persistence is a Phase 3 account feature and is not implemented here.
- All tokens are CSS custom properties consumed through StyleX/theme contract; production components never hardcode color/radius/shadow values.

## Two-layer density model
### Primary Experience
- Low density.
- One dominant PUBG data object/visual anchor at a time.
- A small number of primary metrics.
- Interaction reveals additional context rather than rendering every metric simultaneously.

### Dense Statistics Layer
- Explicitly entered deeper view.
- Compact tables/charts.
- Provenance, sample/window, freshness, and partial-state detail.
- Optimized for scanning and comparison rather than marketing presentation.

## Component boundary
- Astryx is a primitive/accessibility foundation, not the final visual identity.
- Direct Astryx imports are restricted to `apps/web/src/ui/`.
- Feature code consumes project wrappers/tokens.
- CSS Modules/custom theme may define bespoke PUBG Insight composition without bypassing token governance.

## Anti-generic requirements
Reject or redesign:
- generic KPI-card grids as the primary information architecture
- decorative gradients/blobs/random lines transferable to unrelated SaaS
- repeated rounded containers without structural necessity
- decorative icon use
- promotional subtitles explaining visible controls/data
- generic AI copy such as "Discover", "Powerful insights", or "At a glance"
- placeholder dashboard UI intended to be redesigned later

## Assets
- Official PUBG/API assets only for PUBG subject imagery.
- Preserve original weapon/attachment aspect ratio and silhouette.
- Keep a curated local production subset with provenance manifest; no runtime GitHub raw hotlink dependency.

## Canonical visual QA
Every major production screen eventually requires:
- 390 dark/light
- 1024 dark/light
- 1440 dark/light
- long names
- sparse/normal/dense data
- partial/error/stale/unknown item where applicable
- 200% zoom and keyboard review

Phase 0 intentionally creates no generic temporary screen.
