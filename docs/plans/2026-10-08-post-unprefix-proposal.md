# Post-unprefix proposal (awaiting user approval)

Date: 2026-10-08 · Author: advisor review of task `v2-route-unprefix` · Status: **PROPOSAL ONLY — nothing here is authorised or in the ledger.**

Excluded by user decision: `psycopg-binary` bump, cross-player comparison, TypeScript 6.

Each item lists evidence, first check, and the approval it needs.

## A. Features and product completeness

1. **Re-audit the 62-row matrix against v2 (do first; read-only).**
   - Evidence: 62/62 COMPLETE was certified on legacy pages deleted in `3b970f1`. ACC-18 (saved-comparison apply) is a confirmed gap.
   - Check: for the contracts removed/retargeted on 2026-10-08 (recover with `git show 57dea5e:apps/web/tests/product/<file>`): dense-stats progressive loading (P16), recent-performance chart and next-action links (P24), Match→Player weapon context with `fromMatch` return path (P25), weapon/attachment selection in URL/history (P26), single entry to detailed statistics, attachment comparison DEN-06, DEN-07, saved comparisons. Per row name the v2 file or mark GAP; each GAP becomes a feature task.
   - Approval: none. This audit replaces the stale P29–P31 gate (record the supersession).
2. **Saved comparison apply/restore in v2 (ACC-18).** Backend `comparison_routes.py` exists. First check: does the generated OpenAPI client expose list/apply? If so frontend-only (Compare/Account). Approval: feature work.
3. **Match field completeness (migration `20260927_0005`).** The migration is in the released tree (commit `5f00ad6`), but whether production's DB applied it is **unverified** (a prod DB query was refused as out of scope). Non-DB check: inspect a public match response for non-null map/mode/`stats_version`. If unapplied: backup-before-migration path, separate approval. Backfill of old matches only after measuring PUBG API budget.

## B. Optimisation and maintenance

4. **Green test gate on Windows.** Evidence: `core.autocrlf=true`; registry sha failure lists `src/v2/assets/data/**/*.json`. Hypothesis: CRLF changes hashes. Check: hash one listed file with LF vs manifest. Fix: `.gitattributes` `-text`/`eol=lf` for asset data. Investigate `asset-cache-policy` native binding and local `next build` SWC cache ACL together (likely one native-binary cause). Approval: none if no gate is weakened.
5. **Dead legacy code still guarded by tests.** Likely unreachable now: `src/ui/product`, `src/ui/statistics`, `src/ui/auth` views, `SecondaryShell`; p20/a11y/p27 still assert on them. Confirm with import graph (keep `global.css`, `UIProvider`, theme, `MotionProvider`). Also 7 tracked one-offs (`codemod_*.js`, `fix_*.js`, `extract.ts`, `ko-extracted.json`, `tsconfig.tsbuildinfo`). `/lab` returns 404 in production (no exposure; not a concern). Approval: user OK to remove tests/code.
6. **Release hygiene.** Web image pinned as a literal on compose line 19, backend via `${PUBG_INSIGHT_IMAGE_TAG}` (caused the logo auto-rollback). Unify pins; replace per-release copied scripts with one checked-in script (NEW, PREV, smoke list). Approval: production compose change.
7. **Payload/perf: measure first.** TTFB 0.16–0.21 s is fine; HTML is 107–129 KB per page. Find what is inlined (RSC payload, catalog JSON) and per-route first-load JS from the build log (`/tmp/unprefix-activate.log` on host) before proposing work. Small fold-in: `/ko/v2/*` takes two redirect hops.
8. **Docs drift.** ROADMAP header still says "P29 active, production on P21"; fold fixes into item 1's write-up.

Checked and not an issue: no TODO/FIXME/`ponytail:` in `apps/web/src` or `backend/src`; no `/v2` literals in `backend/src`.

## Recording rule
`projectctl` has no "proposed" status, so these items are deliberately not in `workplan.json` (a `pending` entry would make the next worker implement unapproved work).

## Execution log (2026-10-08, task `post-unprefix-followup`)

- **A1 done** — see `docs/quality/V2_MATRIX_REAUDIT.md`. GAPs: weapon/attachment comparison (DEN-05/06/07) and saved-comparison create/apply (ACC-18/DEN-09).
- **A2 blocked** on a product decision (v2 has no weapon comparison; v2 `/compare` is player-vs-player).
- **A3 resolved without touching the DB**: the live public matches API returns non-null `map_name`, `game_mode`, `kills`, so migration `20260927_0005` is applied in production. Old-match backfill remains unproposed.
- **B4 done**: (1) `.gitattributes` marks `apps/web/src/v2/assets/data/**` as `-text`; the 19 JSON files were CRLF on this checkout and the LF blob matched the manifest sha256. (2) The "native binding" failure and the local `next build` failure were one cause: `@swc/core` rejects a cache root whose ancestor DACL grants write to other principals (`%LOCALAPPDATA%` has an AppContainer SID, drive roots grant Authenticated Users). Run with `SWC_NATIVE_BINDING_CACHE=%USERPROFILE%\.swc-cache` (any dir under the user profile outside AppData). Result: vitest 591/591 (109 files), `next build` passes locally and confirms no route collisions.
