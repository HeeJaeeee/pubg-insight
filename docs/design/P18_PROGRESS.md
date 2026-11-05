# P18 Progress — Anti-Slop / Image-led Interaction

**Historical P18 baseline:** 2026-09-24 KST; current-state reconciliation 2026-11-05
**Historical production boundary:** P17 remained live during the original P18 development phase; this is not today's release status. See [CURRENT_STATUS](../CURRENT_STATUS.md) and [CHANGELOG](../CHANGELOG.md).
**Binding contract:** `docs/design/P18_UI_UX_CONTRACT.md`

## Durable step ledger

| Step | State | Durable result |
|---|---|---|
| P18-00 Research/live forensic freeze | DONE | 2026-09-24 web research + live screenshot/source/test audit froze object-first direction and P18/P19 sequence |
| P18-01 Anti-slop contract + RED perceptual gates | DONE | Inherited 14/14 PASS; new structural gate 3 RED / 1 PASS; browser perceptual gate 5 RED / 1 PASS; frozen Home geometry and weapon-dominance thresholds |
| P18-02 Home Search/Object Canvas | DONE | Search-first wide canvas; Home structural 1/1 and browser geometry 4/4 PASS; official M416 above fold; inherited focused regression 31/31 PASS |
| P18-03 Player Overview TL;DR | DONE | Production-like zero-mode fixture proven; 41/41 focused/inherited tests PASS; production build PASS; P18 browser 6/6 PASS; weapon entry improved to 1.0372 viewport |
| P18-04 Match/Weapon/Attachment object flow | DONE | RED→GREEN structural object-flow gate; recent-match/selector/attachment card treatment removed; selected official attachment image continuity added; focused/inherited 41/41 PASS; build PASS; post-implementation browser 6/6 GREEN |
| P18-05 Image-led motion continuity | DONE | 4/4 RED→GREEN continuity contract; project-owned FLIP source→target motion; reduced-motion skips geometry and preserves identical final state; motion/product matrix 54/54 PASS; build PASS |
| P18-06 Dense/shared-shell harmonization | DONE | Intentional 4 RED / 1 inherited PASS → 5/5 GREEN; dense secondary marker; internal English chrome removed; provenance/chart/distribution de-carded; shared-shell tagline/glass blur removed; 78/78 regression PASS; build PASS |
| P18-07 Perceptual/browser acceptance | DONE | Local browser harness restored; dedicated P18 browser 10/10 PASS; Dense E2E 2/2; responsive/theme screenshots 6/6; Dense visual 11/11; Web Vitals 6/6; frontend regression 87/87; security 7/7; contract 3/3; real 390px overflow found and fixed |
| P18-08 Terminal acceptance | DONE | Frozen anti-slop rubric re-read; all 18 first-view screenshots manually reviewed via Home/Player/Dense contact sheets; motion source/runtime artifacts accepted; P18-only drift contains no backend/API/schema/parser/metric/dependency changes; development-checkout phase closed and handed to P19-00 |
| P18-A1 Home preview amendment (2026-10-30) | DONE (live-checked 2026-10-30 at 10501f8: map/title/controls share x=684 w=560; part card inside demo, no <dialog>; mobile no overflow) | User amended §3/§6: Home preview = manual 2-slide carousel, 2D replay demo first (autoplay exception, reduced-motion still frame, anonymized names, no player links), M416 parts second; part analysis as a non-modal card anchored at the clicked part (no backdrop, 200 ms grow-in, none under reduced motion), demo hint copy removed, replay title/controls sized to the map. "Official subject above fold" gate retargeted from weapon render to the replay map (thresholds unchanged). vitest 601/601; browser gate must run on the Docker candidate (local next dev blocked by SWC cache ACL) |

## Frozen findings

- Current Home composition is marketing-hero-first, not search-first.
- Current Home contains the exact three-equal explanatory pattern P18 rejects.
- Current desktop layout leaves excessive unused canvas.
- Current Player Overview gives repeated raw mode rows and large empty unavailable-rank space too much weight.
- Official rich weapon assets and motion infrastructure already exist but visual prominence was not enforced.
- P16 acceptance checked required DOM/data/image existence but lacked geometry/occupancy assertions.

## P18-01 frozen RED measurements

At 1440×900 on the inherited production build:

- Home search width: **340.70px / 23.66%**; minimum frozen target: **34%**.
- Home primary section width: **1180px / 81.94%**; minimum frozen target: **88%**.
- visible rich official PUBG Home image: **none**; target: above-fold and >=28% viewport width.
- marketing triptych: present.
- mixed-language primary action copy: present.
- existing weapon section entry: **1.0525 viewport heights**; accepted max **1.45**.
- selected weapon/thumb ratio: **7.11× width / 5.11× height**; accepted minima **3× / 2.5×**.

This confirms that the weapon stage is already a reusable foundation; Home/Overview hierarchy is the corrective target.

## P18-02 accepted Home geometry

At 1440×900 after the corrective Home rebuild:

- search: **573.11px / 39.80%**, y **322.66px**;
- primary canvas: **1360px / 94.44%**;
- official M416 subject: **700.5px / 48.65%**, bottom **653.5px**;
- Home structural contract: **1/1 PASS**;
- Home perceptual browser contract: **4/4 PASS**;
- focused inherited rich-asset/responsive/a11y/account UI regression: **31/31 PASS**.

## P18-03 accepted Player TL;DR

- exact observed zero-mode wall shape is now fixture-covered: only SQUAD 4경기/1승/5킬 becomes primary; five zero modes remain under `다른 모드 5`.
- unavailable rank uses compact `랭크 집계 없음` state.
- primary ranked view is bounded to 경기/승리/KD/승률/Top10/킬 plus rank/RP identity.
- primary action copy is coherent Korean.
- focused/inherited unit regression: **41/41 PASS**.
- production Next.js build: **PASS**.
- P18 browser geometry: **6/6 PASS**.
- weapon entry: **1.0372 viewport heights**; render/thumb dominance remains **7.105× / 5.105×**.

## P18-04 accepted object flow

- Match cells are compact transparent rail items; placement/time remain primary and opaque IDs secondary.
- weapon selector is official-image-led with transparent surface and localized underline selection.
- accepted dominant `WeaponVisualStage` remains intact.
- attachment options read as equipment slots rather than bordered cards.
- selected attachment evidence now reconnects the actual official attachment image to its four frozen metrics.
- exact UNKNOWN/no-fake-image semantics are preserved.
- dedicated structural object-flow RED turned GREEN.
- focused/inherited regression: **41/41 PASS**.
- production build: **PASS**.
- post-implementation full P18 browser suite: **6/6 GREEN**.
- later browser rerun is environment-blocked because local Docker containers are currently down; P18-07 will rerun the full matrix when dependencies are available.

## P18-05 accepted image-led motion continuity

- project-owned `ImageContinuityTransition` performs localized FLIP continuity inside `src/motion` only.
- weapon selector thumbnail → dominant weapon render is source/target linked.
- attachment slot thumbnail → selected attachment evidence image is source/target linked.
- official object silhouettes use uniform scale and preserve final layout geometry.
- existing spatial pattern remains 0.28 s / 16 px; no new motion category or timing system was added.
- no reveal/fade-up wall, spring, bounce, parallax, scroll-linked, loop or ambient motion was introduced.
- forced reduced motion skips geometry measurement and renders the identical final content immediately.
- dedicated P18 continuity contract: **4/4 PASS** after intentional **4/4 RED**.
- motion governance/reduced-motion: **13/13 PASS**.
- focused/inherited motion + product regression: **54/54 PASS**.
- production build: **PASS**.
- fresh browser rerun remains reserved for P18-07 because the local Docker test dependencies are currently down.

## P18-06 accepted Dense/shared-shell harmonization

- Dense Statistics is explicitly marked `data-p18-role="dense-secondary"` while retaining provenance, placement trend/table, distribution, weapon table, attachment table and comparison matrix.
- visible implementation-English eyebrow copy was removed; `Observed distribution` became `배치 분포`.
- provenance context, placement chart and distribution use divider-led transparent surfaces instead of repeated boxed dashboard cards.
- dense data tables remain bordered because their grid structure is functional information separation.
- shared AppShell is marked `data-p18-role="shared-shell"`; `Telemetry analytics` and glass `backdrop-filter` chrome were removed.
- exactly one shared `상세 통계` navigation entry remains.
- dedicated P18-06 contract: **5/5 PASS** after intentional **4 RED / 1 inherited PASS**.
- focused/inherited Dense + P18 + responsive/a11y/motion regression: **78/78 PASS**.
- production build: **PASS**.
- `git diff --check`: **PASS** after removing three whitespace-only remnants.

## P18-07 accepted browser/perceptual state

- local-only PostgreSQL/Redis browser dependencies were restarted and reached healthy; production remained untouched.
- dedicated P18 browser suite: **10/10 PASS**.
- final 1440 geometry: Home search **39.80%** viewport width; primary canvas **94.44%**; official Home object **48.65%** and above fold; Player weapon entry **1.0194 viewport heights**; weapon/thumb dominance **5.329× / 3.971×**.
- normal vs forced reduced-motion browser interaction reached an identical M416 + 4x ACOG final state.
- runtime Home/Player/Dense containment and local-image-only checks: **3/3 PASS** across 390/1024/1440.
- a real 390px Player overflow was found: 390→402px document width. The selection marker was contained, then an invalid undefined `--space-5` thumbnail cap was traced and replaced locally with a valid 48px existing-token combination; final 390px runtime PASS.
- Detailed Statistics browser E2E: **2/2 PASS**.
- canonical Home/Player/Dense responsive/theme screenshot matrix: **6/6 PASS**, 18 fresh screenshots.
- representative dark/light desktop and mobile screenshots were manually reviewed against the frozen hierarchy.
- Dense Storybook visual/overflow suite: **11/11 PASS**.
- Web Vitals/performance: **6/6 PASS**; shared JS gzip **166.1 kB**; Player LCP **712 ms**, CLS **0.0406**; Dense LCP **320 ms**, CLS **0**.
- frontend product/a11y/motion/asset regression: **87/87 PASS**.
- security: **7/7 PASS**, auth **47/47**; contract drift: **3/3 PASS**; build and `git diff --check`: PASS.

## P18-08 terminal acceptance

- the binding P18 UI/UX contract was re-read in full through responsive/accessibility/performance requirements.
- all 18 fresh first-view screenshots were manually reviewed as Home / Player / Dense contact sheets across 390/1024/1440 × Dark/Light; representative full desktop and mobile screenshots were also inspected separately.
- Home remains search-first and object-led; Player preserves TL;DR competitive hierarchy without KPI-card/empty-rank regression; Dense remains a deliberate secondary analytical layer.
- motion implementation review confirms project-owned localized FLIP continuity, uniform scale, 0.28 s restrained spatial timing, no reveal/spring/parallax/loop system, and immediate identical reduced-motion final state.
- P18-only Git range `8def207..f52153b` contains frontend UI/motion/tests/design-doc changes only; forbidden backend/infra/ops/API/dependency paths are empty and dependency manifests are unchanged.
- all P18-07 fresh gates remain GREEN: browser 10/10, Dense E2E 2/2, screenshot matrix 6/6, Dense visual 11/11, Web Vitals 6/6, frontend regression 87/87, security 7/7 + auth 47/47, contract drift 3/3, build/diff hygiene PASS.
- no production mutation occurred during P18; P17 remains live.
- P18 is accepted in the development checkout and closed.

## Historical continuation target (September P18 closure)

**P19-00 — Release issuance / accepted-source inventory (at that time).** Current continuation is governed by `.agent/task.yaml` and `.agent/workplan.json`; do not resume this historical target.

P19-00 may inventory and freeze the accepted P18 source and P17 rollback anchor. Exact production artifacts and any live mutation remain gated by later P19 steps; production is still P17.

## 2026-11-02 yellow-ink-map-slide

Yellow link buttons (홈으로, 랭킹 보기 ...) were light-on-yellow because `.v2-root a` out-ranked single-class colors; the reset is now `:where(.v2-root) a`. Home preview slide 3 `맵 분석` (HomeMapDemo) added with the flicker reveal. Contract amended (2026-11-02). Deployed (web cf15e137) and live-checked on a 375px viewport; phone perf of ~2000 animated rects unchecked. vitest 654 pass.

## 2026-11-03 light theme + weapon ranking

Light theme tokens, `data-v2-dark` islands, header toggle and `/weapons` ranking page implemented (contract section 12a). Backend: `GET /api/v1/weapons/ranking` (background-computed, 6 h fresh, aggregate takes about 5 min on prod). Verification status is tracked in `.agent/workplan.json` (weapon-ranking, light-mode).

## 2026-11-04 api-health-states

Contract 12b added. Web: leaderboard season label and empty copy, identity Unranked fallback and rank-failed line, busy-screen cause, compare failed vs missing. Backend: 404-empty board cached 5 min. Not released. Light-mode lm-verify remains paused.

## 2026-11-04 api-health-states released

Released (api 41d493e2, web 688afa0f). Light-theme system/auth/loading screens use a pale wash behind dark ink. See .agent/evidence/2026-11-04-api-health-states.md.

## Update rule

This file must be updated at every durable P18 subtask boundary **before the checkpoint**. A step is not considered handoff-ready when this file, `.agent/workplan.json`, and `.agent/handoff.md` disagree.

## 2026-11-05 font anti-slop research

User-directed research only. Community findings recorded in `docs/reports/2026-11-05-font-anti-slop-research.md`; no UI contract decision or font implementation change. Coverage audit complete: 55 files across 8 families; outline counts and official-license evidence under `.agent/evidence/2026-11-05-font-*`. Research and sourced Korean report DONE; IBM Plex Sans KR / Gothic A1 / NanumSquare Neo are comparison candidates, not an approved typography change. Continuation pointer returned to the existing blocked light-mode / lm-verify. Application fonts, dependencies and deployment unchanged.

## 2026-11-05 NanumSquare Neo application

User-selected typography amendment (ADR 0007, P18 section 12d). Product-screen UI/display/numerals use the five original static NAVER WOFF2 faces; original Regular/Bold semantics preserved, no font preload or package changes. Each WOFF2 verified through Next bundled fontkit: 11,172 nonempty modern Hangul outlines. Baseline 690 UI tests passed after applying documented SWC cache environment; post-change UI gate and production build passed. Current: nanum-square-neo / nsn-verify, rendered acceptance before web-only release.

### 2026-11-05 user amendment verified

Korean-only Neo; prior Latin UI Pretendard and display/numerals Barlow restored. Exact requested queue sentence applied, English translation retained. Final UI gate/build PASS; 24 product views and 4 KO/EN fixture views verified; CDP proves all three script/role font selections. Evidence `.agent/evidence/2026-11-05-nanum-square-neo.md`. Current: nanum-square-neo / nsn-release (web only).

### 2026-11-05 typography released and live-verified

DONE: web `35db219b7c8b47bed052a31e0be5aa3461296850`, rollback `725323e29abe913c72f43cced7d856dbc509d4ca`; API unchanged. Seven smoke URLs 200; fresh UI gate PASS; 36 unstubbed public views at canonical 1440/1024/390 in both themes confirm exact Korean/Latin role font selection, no page errors/document overflow, and search. Mobile theme click + English home + console checks PASS. Exact queue sentence confirmed in deployed catalog; prolonged live queue state not forced. CRLF smoke-list failure safely rolled back; normalized only the copied server input and reran the canonical release. Evidence `.agent/evidence/2026-11-05-nanum-square-neo.md`. Continuation pointer restored to existing blocked `light-mode / lm-verify` (sign-in-only account/admin/welcome and physical-device limits remain).

## 2026-11-05 repository documentation audit

User requested all available committed history reconciled into current docs and push. Baseline: 206 commits (recovered 5f00ad6 through 975f151), 86 tracked Markdown files; no broken relative Markdown targets; fresh UI gate PASS. Independent source-based audits found stale phase/runtime/route/API/feature/dependency and release-status statements. Read-only live inventory confirms web35db219, API/workers41d493e, schema20261101_0010, spatial parser3, active archive/patch-note/backup timers. Current repository-docs-sync / rds-update; no runtime code or dependency changes.

### 2026-11-05 repository documents reconciled

Current feature/design/API/operations/dependency documents updated against all206 available commits, with86 baseline Markdown classified and91 current Markdown relative-link checks clean. Added CURRENT_STATUS/CHANGELOG/DOCUMENTATION_INDEX and dated audit report; old plans and acceptance records explicitly scoped historical, frozen protocol unchanged. Four README screenshots recaptured live. Contract gate3/3PASS; doctor9PASS/5FAIL host limitations recorded. Current repository-docs-sync / rds-verify before authorized commit/push.

### 2026-11-05 strict baseline metadata reconciled

Full verify exposed stale Next expected16.3.4 although approved security commitdc87060 and current manifest/lock are16.4.1. Corrected only the exact expected-version literal; strict comparison still rejects oldNext and unrelatedReact drift. No app/dependency/protocol/infra change or waived doctor failures. Final independent review also corrected ranking sample wording and local API/worker command context. Current repository-docs-sync/rds-verify.

### 2026-11-05 documentation verification complete

Independent final review reports no remaining blocking findings after source-backed corrections. Final UI gatePASS, contract3/3PASS,91Markdown targets/control checks clean,206commit index exact, strict Next pin negative controls preserved. Whole verify15PASS/5FAIL retains known host limitations. No deployment/app/dependency changes. Current repository-docs-sync/rds-push under explicit user authorization.

### 2026-11-05 documentation synchronization pushed

DONE:84-file content commit4066cc801c7036ec80bee7e2b6a4fb4c9a833918 pushed and origin/main SHA matched, including prior typography commits. Final closeout metadata follows as a separate commit. Current continuation restored to existing blocked light-mode/lm-verify; fresh sign-in/physical-device limitations are unchanged. No runtime deployment.

## 2026-11-05 site fixes investigation

User-authorized new task site-fixes-20261105; blocked light-mode remains unchanged. Fresh UI baseline PASS; dotted-URL matcher bypass reproduced, live robots/sitemap/home200 and Googlebot-UA requests found in Apache logs. Contract12e records user-specified default/favorite rows, latest20 recent dropdown and English notices language warning. Current sf-fix. Evidence `.agent/evidence/2026-11-05-site-fixes.md`.

### Site fixes implementation checkpoint

Dotted-URL matcher, five public route metadata, English notice warning, default/favorite rows and bounded latest20 history implemented. Targeted11tests/build/typecheckPASS; full UI gate failure under diagnosis. Current site-fixes-20261105/sf-verify, browser desktop/mobile both-theme acceptance pending. Evidence `.agent/evidence/2026-11-05-site-fixes.md`.

### Site fixes local acceptance complete

FinalUIgate/build/typecheckPASS, read-only reviewer finding corrected. Edge8contexts (1440/1024/390/844landscape x dark/light) confirm separate rows, complete20history incl default/favorite, bounded scrolling, keyboard/Escape/20th-link and manual search. Browser-found sticky-header overlap fixed against failing geometry assertion;20route/metadata/asset checksPASS. Frontend account fixtures only; no real authenticated/device or Google index certification. Current site-fixes-20261105/sf-release: commit, canonicalwebrelease, live verification, push.

### Site fixes deployed

Web268b318live/healthy, canonicalARM64releasePASS with9URLs200;API/PGidentitiesunchanged. Rollbacka62b027. Current site-fixes-20261105/sf-live, livebrowseracceptance thenauthorizedpush pending. Evidence `.agent/evidence/2026-11-05-site-fixes.md`.

### Site fixes live verified; user expanded SEO investigation

Web268b318 live8fixturecontexts/20routechecksPASS plus8unstubbed public views with clean console/pageerrors. Original UI/404 changes verified. User supplied GSC exclusion counts and requires complete noindex/canonical/SSR/status audit with findings table before source changes. Current site-fixes-20261105/sf-seo-audit; original push remains pending until expanded corrections.

### Expanded SEO audit complete, correction authorized

All executable own-code noindex sites inventoried plus implicit NextnotFound/error directives.34GooglebotUArouteprobes/7APIreads/13statefixtures establish publicdetail/match exclusion, missingmapcanonical, readySSRloading shells and soft404. User received file:line/behavior/plan table BEFORE source edits. User permits content identity query removal only with complete harmlessness proof; preservep/detail/shard, remove tracking. Contract12f recorded. Current site-fixes-20261105/sf-seo-fix (policy +SSR).

### Expanded SEO correction verified

Publicnoindex/canonical/sitemap/typedSSR fixes complete; finalUIgate/buildPASS. Actualcurl12cases confirm3true404 and9valid200/canonical; sitemap34final200;8browsercontexts/20routechecksPASS. Current sf-seo-release. Full inventory/results/latency limits in docs/reports/2026-11-05-search-indexing-audit.md.

### Site and SEO corrections complete

Web2a9b89c livehealthy; finalUIgate/build/midnightregressionPASS. Live58routevariants/34sitemapURLs and8browsercontexts/20checksPASS; SSRtimezonehydrationerror corrected. Allcodepushed2a9b89c; closeoutmetadata follows. Sourceaudit/noindexinventory/curltable in docs/reports/2026-11-05-search-indexing-audit.md. Continuation restored to blockedlight-mode/lm-verify; no real-session/device/GSCindex certification.
