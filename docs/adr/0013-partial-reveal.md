# ADR 0013 — Player page opens after the newest matches are analysed

Status: accepted by the owner 2026-11-12 ("부분 공개 구현"). Reverses the round 11 gate rule "no incomplete statistics" for the match analysis only.

## Problem

A new player's 32 recent matches take about 70–100 s to analyse with two match workers (measured 2026-11-12: 84 s and 99 s, `docs/reports/2026-11-12-worker-capacity-assessment.md`). The loading screen held the page until all 32 were done, so every new search waited that long even when nobody else was in the queue.

## Decision

The first-load gate treats the match analysis as done once the newest `PARTIAL_REVEAL_MATCHES` (8) are analysed, in both the match list and the weapon analytics (`partialRevealReady`). Every other section (profile, season, ranked, lifetime, recent matches, weapons, the selected weapon's parts) is still required. Jobs are queued newest first, but the count is of analysed matches in the window (matches already stored through other players count too, and two workers finish slightly out of order), so "the newest 8" is the intent, not a guarantee.

- The loading screen counts to the target ("경기 분석 n/8"). Its time estimate takes only the player's own skipped work off the server estimate (`revealEtaSeconds`): the server estimate is the larger of the player's own work and the queue ahead of the player's last job, and a queue wait is not shortened by opening early.
- Once opened, the page never returns to the loading screen. The player, matches, weapons and parts queries keep polling while work remains (`SERVING_MAX_POLLS`), so figures update in place.
- While the rest are still being analysed the status line under the name reads "경기 분석 n/32" with the existing spinner; no new badge.
- A player with 8 or fewer recent matches waits for all of them as before. The 180 s wait cap and the 45 s stall offer are unchanged.

## Consequences

- Statistics shown first are based on the analysed matches so far and change as the others arrive. The default weapon is pinned when weapon data first appears (`usePlayerData`), as before this change, so the parts view keeps that weapon until the player picks another or it leaves the list.
- Returning players whose stored matches already cover 8 open immediately instead of waiting for their newest matches to be analysed.
- A crowd still queues first-in-first-out: all 32 jobs of one player sit ahead of the next player's 8. Splitting each player's newest 8 into a lane drained before the rest is a separate, ask-first backend change.
- Open: whether to also shrink the analysis window itself (32 to 8–10) is a separate data-definition decision and is not made here.
