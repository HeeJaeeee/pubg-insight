# PUBG Insight logo — B1 Insignia (approved 2026-10-08)

**Idea:** a chamfered steel insignia with the *i* of Insight cut out of it. The dot is the site's attachment-anchor diamond; the stem carries the armory chamfer.

## Files
- `masters/` — outlined SVG masters (no live text). `symbol-*` (full mark), `symbol-small-*` (small-size cut), `horizontal-*`, `stacked-*`, `app-icon.svg`, `maskable.svg`.
- `web/` — favicon.ico/svg, PNG icons, webmanifest. Applied in `apps/web/src/app/{favicon.ico,icon.svg,apple-icon.png,manifest.webmanifest}` and `apps/web/public/icon-*.png`.
- `kit.py` regenerates everything (needs `fontTools` + `brotli`; Barlow Condensed from `apps/web/src/v2/fonts`, OFL).

## Rules
| | |
|---|---|
| Full mark | 48 px and up |
| Small cut | 16–40 px (header, favicon); no rim, heavier i |
| Clear space | ≥ the rim-to-panel inset × 2 (≈ 8 % of mark height) on every side |
| Colours | Signal `#f2c230` mark · Ink `#eceae4` INSIGHT · Ink-2 `#a7a9a4` PUBG · Canvas `#0b0e10`. One-colour black/white versions for print and embroidery |
| Type | Barlow Condensed — PUBG 500, INSIGHT 700, tracking ≈ 0.045 em |

## PUBG trademark guardrails (developer.pubg.com/tos)
- Never use or imitate the official PUBG logo. "PUBG" stays in plain Barlow Condensed — no custom letterforms, ligatures or stencil cuts.
- "PUBG" is always the lighter, secondary word and never sits on a yellow field.
- Keep the footer attribution: "PUBG, PLAYERUNKNOWN'S BATTLEGROUNDS and all related logos are trademarks of PUBG Corporation or its affiliates." plus the unofficial / not-affiliated statement.
- No merchandise with the lockup (it contains the PUBG trademark). The symbol alone carries no PUBG mark.
- The name "PUBG Insight" should be re-reviewed against the guideline's "non-generic word" rule; the symbol + INSIGHT survive a rename.

## Misuse
Don't recolour the badge per page, add gradients/shadows, rotate, stretch, outline, or put the full mark (with rim) below 48 px.
