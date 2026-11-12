# ADR 0013 — Player page opens after the newest matches are analysed

Status: accepted by the owner 2026-11-12 ("부분 공개 구현"). Reverses the round 11 gate rule "no incomplete statistics" for the match analysis only.

## Problem

A new player's 32 recent matches take about 70–100 s to analyse with two match workers (measured 2026-11-12: 84 s and 99 s, `docs/reports/2026-11-12-worker-capacity-assessment.md`). The loading screen held the page until all 32 were done, so every new search waited that long even when nobody else was in the queue.

## Decision

The first-load gate treats the match analysis as done once the newest `PARTIAL_REVEAL_MATCHES` (8) are analysed, in both the match list and the weapon analytics (`partialRevealReady`). Every other section (profile, season, ranked, lifetime, recent matches, weapons, the selected weapon's parts) is still required. Analysis runs newest first, so the analysed matches are the newest.

- The loading screen counts to the target ("경기 분석 n/8") and scales the whole-analysis time estimate to it (`revealEtaSeconds`).
- Once opened, the page never returns to the loading screen. The player, matches, weapons and parts queries keep polling while work remains (`SERVING_MAX_POLLS`), so figures update in place.
- While the rest are still being analysed the status line under the name reads "경기 분석 n/32" with the existing spinner; no new badge.
- A player with 8 or fewer recent matches waits for all of them as before. The 180 s wait cap and the 45 s stall offer are unchanged.

## Consequences

- Statistics shown first are based on the newest 8 matches and change as the others arrive; the lead weapon may change.
- Open: whether to also shrink the analysis window itself (32 to 8–10) is a separate data-definition decision and is not made here.
