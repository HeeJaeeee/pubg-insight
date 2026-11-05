# ADR 0004: AI-tell polish (visual and copy corrections)

Status: Accepted (user chat approval 2026-10-09: "fix everything, get advisor verification, we can roll back anyway"). Rollback image: `pubg-insight-web:0a31f7df895d0377f51f0ea335820c5b098d0d94`.

## Subsequent implementation record — 2026-11-05

The changes and deliberately retained composition below describe the 2026-10-09 correction, not the current release/rollback inventory. The Home sample label and old demo treatment were removed by `10501f8`/`109a42f`; the Home map strip became real `/maps/{slug}` navigation in `64e0894`; ADR 0007 later changed Korean typography while retaining the Latin faces. Thus the old “예시” and “decorative, no destination” descriptions are historical. The recurring-tells rules remain active; [ADR 0006](0006-first-visit-player-tour.md) records the bounded tutorial-copy exception. Current [ART_DIRECTION.md](../design/v2/ART_DIRECTION.md) and [CURRENT_STATUS.md](../CURRENT_STATUS.md) resolve later visual and release state.

## Context
A live audit (see the 2026-10-09 report) found unfinished-template tells. The v2 art direction (`docs/design/v2/ART_DIRECTION.md`) defines the visual language, so each change below was checked against it.

## Changes
| Change | Files | Contract check |
|---|---|---|
| Unmatched URLs render the v2 404 (`[...rest]` catch-all), distinct "match not found" state | `app/[locale]/(armory)/[...rest]/page.tsx`, match page | No contract impact |
| Duration formatter rounds total seconds first ("13분 60초" fix) | `v2/model/player.ts`, `compare.ts`, `MatchScene.tsx` | none |
| Korean headings/body no longer fall back to Figtree (zero-specificity reset over Astryx's layer); Barlow display text now falls back to Pretendard before any system font (weapon names such as 판처파우스트 rendered in a system serif because the Barlow stack listed `system-ui` before Pretendard) | `v2/foundation/tokens.css`, `v2/foundation/fonts.ts` | Keeps Pretendard + Barlow stack of §typography |
| `word-break: keep-all` on `.v2-root` | `tokens.css` | none |
| All-zero survival mastery shown as "not provided"; average position 0 shown as "—" | `MasteryPanel.tsx` | Honors "missing stays null" |
| Home M416 demo labelled "예시" | `HomeDemo.tsx`, `home.module.css` | none |
| Spotlight cone removed from text-led heroes (Compare, Leaderboard, Match) | `Stage` `spotlight` prop, 3 scenes | ART_DIRECTION draws the spotlight on object stages (home, player, loadout), which keep it |
| Ctrl K hint chip hidden (it shifted the field width by ~40px on hover); the shortcut and the screen-reader hint stay | `headerSearch.module.css` | none |
| Home demo no longer leaves a 520px empty block on phones | `loadout.module.css` | none |
| Comparison panel uses v2 `Button`/`Field`, no inline styles; helper copy trimmed | `ComparePanel.tsx`, `detail.module.css` | none |
| Shorter status/helper strings | `IdentityScene.tsx`, `LoadoutBench.tsx` | ui-copy list respected |

## Deliberately not changed (contract-defined identity, not defects)
Chamfered corners (§signature shape), the two-line hero, the huge-number/small-label stat pattern, `#11`-style average placement (the contract's own mock shows "평균 순위 #11"), the stage floor grid, the map tile strip (decorative, no destination), and the symmetric Home cards.

## Flagged for a product decision
The `/compare` page highlights "the best value" per row, which frames the comparison as winner-picking and sits uneasily with the deferred cross-player-comparison contract and DEN-08. Not changed here.

## Recurring tells (rule, 2026-11-03)
These keep coming back; check every new screen against them before shipping.
- A small bordered or filled box (tag, pill, badge, chip) that only restates the page title or a filter that is already visible (found: "전 맵 합산" next to the weapon tabs, which already sit under a title and a sample note). A small box is allowed only when it carries data or an action the surrounding text does not. State the fact once, in plain text.
- Helper sentences under a title that explain what the control below does ("한 무기를 골라 ...", "... 그대로 정리했습니다").
- Metrics that are always 100% or otherwise constant.
