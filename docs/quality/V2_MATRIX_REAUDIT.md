# v2 matrix re-audit (A1) — 2026-10-08

**Historical source audit, reconciled 2026-11-05:** the table records the October 8 audit and subsequent source closure; "not deployed" and pre-closure caller observations below apply to that time. Comparison/save/reopen implementation was committed in `868aee5`, and later Web releases supersede the audit's runtime state. This record does not certify current signed-in browser journeys or the complete September matrix. See [current status](../CURRENT_STATUS.md) and [available history](../CHANGELOG.md).

Method: the 62-row matrix was certified on legacy pages removed in `3b970f1`. Each family was probed in `apps/web/src/{v2,app}` for the implementing code (read-only). "Present" means code exists; it is not browser-certified on v2.

| Family | Rows | v2 status | Evidence |
|---|---|---|---|
| Search, player, season/ranked/lifetime, recent matches, states | PUB-01..06, PUB-11 | Present | `HeaderSearch`, `IdentityScene`, ranked/lifetime hits, `stale`/`partial` handling in `PlayerExperience` |
| Match detail + Player/Match continuity | PUB-07, JRN-01/04, UX-02 | Present | `matches/[matchId]/page.tsx` -> `MatchScene`; `?weapon=` produced by Match and consumed by `players/[..]/page.tsx:197`; `?view=detail` round-trip |
| Weapon/attachment analytics, provenance disclosure | PUB-08/09, UX-09 | Present | `LoadoutScene`/`LoadoutBench`, `WeaponTables`, `분석 기준` |
| Recent-form chart + accessible equivalent | PUB-10, DEN-02 | Present | `FormRibbon` |
| Dense tables | DEN-01/03/04 | Present | `DetailView`, `WeaponTables`, part tables |
| Account/auth/persistence | ACC-01..17, 19 | Present | `AccountScene`, `UserAdmin`, auth pages, favorites/recent/default/theme hits |
| Weapon / attachment comparison (2..4 operands, same parent) | DEN-05/06/07 | Closed in source 2026-10-08 (`ComparePanel.tsx`), not deployed at this audit | Pre-closure: v2 `/compare` was player-vs-player and no v2 statistics API caller existed. Closure: `scenes/detail/ComparePanel.tsx` imports the statistics API; the player comparison route remains separate. |
| Saved comparison create / reopen-apply | ACC-18, DEN-09 | Closed in source 2026-10-08, signed-in path not e2e-tested, not deployed at this audit | Pre-closure: `AccountScene` only listed/deleted and v2 had no create caller. Closure: `ComparePanel.tsx` calls `createSavedComparison`, `applySavedComparisonToSelection` and `resolveSavedComparisonOperands`. |

Notes:
- Pre-closure observation: backend `comparison_routes.py` (`/api/v1/me/comparisons`: list/create/rename/delete) already existed, as did `applySavedComparisonToSelection` and `resolveSavedComparisonOperands` in `src/api/statistics.ts` (then used only by legacy `src/ui/statistics`). The later comparison closure supersedes that caller inventory.
- Product tension to decide: v2 `/compare` already compares players and marks the better value ("better: high/low"), while the deferred roadmap item "cross-player comparison" says that needs a metric contract. Not changed here; flagged for the user.
- Browser re-certification of the Present rows on v2 is not done by this audit.
