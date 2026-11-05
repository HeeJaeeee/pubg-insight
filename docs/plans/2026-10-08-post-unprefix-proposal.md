# Post-unprefix proposal (awaiting user approval)

**상태 갱신 — 2026-11-05:** 아래는 10월 8일 제안과 당시 실행 로그다. 이후 A1 감사와 A2 v2 무기/파츠 비교·저장 비교 연결은 `868aee5`로 구현되고 `51ab3bd` 릴리스 기록으로 종료됐다. 서명된 로그인 저장/복원 여정의 실제 재검증과는 구분한다. 공통 웹 릴리스 스크립트는 이후 실제 배포에 사용됐으며 Windows 복사 입력의 LF 주의사항은 [현재 운영 상태](../CURRENT_STATUS.md)와 [릴리스 절차](../quality/RELEASE_RUNBOOK.md)를 따른다. 아래의 '승인 대기/미배포'는 작성 당시 상태이고 새로운 작업 지시가 아니다.

---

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

- **B5 (partial)**: removed the 5 one-off scripts (`codemod_*.js`, `fix_*.js`, `extract.ts`), `src/ko-extracted.json`, and untracked `tsconfig.tsbuildinfo` (now in `.gitignore`; `projectctl` already treated it as volatile). tsc 0, vitest 591/591. **Deferred on purpose**: a reachability scan from `src/app` finds 66 unreachable source files (`src/ui/{product 13, statistics 9, compositions 8, primitives 7, account 6, auth 6, navigation 4}`, `src/stories` 3, `src/api/statistics.ts`, plus `auth/{hibp,migrate,password-policy}.ts` which may be used by scripts). `ui/statistics` and `api/statistics.ts` hold the logic A2 would reuse, and removing the rest also removes tests that import them, so delete only after the A2 decision.
- **B6 (partial)**: added `infra/release/web-release.sh` (+ `smoke.txt`), a checked-in parametrised version of the copied activate scripts (previous image read from the running container, rollback automatic, syntax-checked on the host, not yet exercised end-to-end). Unifying the compose image pin is a production config change and still needs approval.
- **B7 measured (no change made)**: player page = 67 KB HTML chars, of which one 58 KB inline RSC script; 20 JS chunks = 411 KB gzip (largest 73 KB). The inline script carries the whole ko message catalog (`messages` map, ~80 KB source, keys equal values for Korean). Proposal: for `ko` skip sending identity messages and prune dead legacy keys; expected ~58 KB less HTML per page. Behaviour-sensitive (i18n), so not changed here.
- **B8 done**: ROADMAP header corrected; v2 PROGRESS rows 12-14 DONE.

## A2 outcome (option 1, 2026-10-08)
Implemented in v2 detail view (`?view=detail`): row checkboxes in the weapon and part tables, a `비교` section with a metric table for 2..4 same-kind operands (attachments under one parent weapon, no winner/ranking), version-mismatch and max-4 notices, and signed-in save / load / delete of saved comparisons (`ComparePanel.tsx`, selection rules reused from `src/api/statistics.ts`; load never fabricates missing operands). Gates: tsc 0, vitest 593/593, `next build` OK. Browser-checked on the lab fixture with Edge (3 weapons, 5th refused with notice, attachment comparison); the signed-in save/load path needs a real session and is **not** exercised end-to-end. Not deployed. Rename of saved comparisons is not offered in v2 (as in the v2 account page). B5 deletion of `src/ui/statistics` etc. is now unblocked (`api/statistics.ts` is live again).
