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
