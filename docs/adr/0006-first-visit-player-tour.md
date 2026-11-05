# ADR 0006: first-visit player tour

Status: accepted (user request 2026-11-04; draft docs/plans/2026-11-04-player-tour.md)

## Context
AGENTS and ADR-0004 forbid helper sentences that explain a control. New visitors do not discover the match page, combat map, 2D replay, part analysis or gun switching on the player page.

## Decision
- Helper copy is allowed only inside a dismissible first-visit tour (`src/v2/tour`), never on the regular screens.
- The tour runs once per browser, member or guest: cookie `pi_tour=v1` (1 year, Path=/, SameSite=Lax, Secure on https), written on finish or skip. The step is kept in sessionStorage per player.
- Nine steps over the player and match pages, steps whose target is missing are skipped. Highlight and dim layer never block the page; Esc skips.
- No new dependency.

## Consequences
- `pi_tour` is a functional, non-personal cookie. The privacy policy does not list cookies; whether to add a line is the owner's decision (not changed here).
- Targets carry `data-v2-tour` attributes; removing one silently skips its step.

## User amendment and implementation correction — 2026-11-05

User-requested `3c7cfbb` supersedes the initial “never block the page” wording: pointer actions outside the highlighted target and tour card are blocked while the tour runs. The target and card remain usable, and Skip/Esc still dismiss. Copy may contain explicit bold spans and line breaks. Each step smoothly scrolls its target into view while the highlight follows; reduced motion uses immediate scrolling. Account's 튜토리얼 button clears `pi_tour` and session progress and opens an available default/favorite/recent player to replay.

Follow-up commits `e1c8250`, `5444d63`, `bd2d91f` and `bdb082a` repair changed target nodes, scrolling geometry, portal/theme inheritance and capture outside-click handling. The current layer portals into the v2 root and uses a document capture listener rather than relying only on dim-pane geometry. Sources: `apps/web/src/v2/tour/TourLayer.tsx`, `tour.ts`, `scenes/account/AccountScene.tsx`, and `tests/v2/player-tour.test.tsx`.

This amendment records existing user direction and code. It does not close the recorded authenticated Account-button, mobile or physical-device verification limits. The privacy-policy decision remains separate; no policy text is changed by this documentation reconciliation. See [P18 §12c-2](../design/P18_UI_UX_CONTRACT.md) and [CURRENT_STATUS.md](../CURRENT_STATUS.md).
