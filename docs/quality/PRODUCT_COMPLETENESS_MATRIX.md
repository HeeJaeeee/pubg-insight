# PUBG Insight Whole-Product Completeness Matrix

**Status:** P28 current-build reclassification accepted — authoritative whole-product gate input
**Date:** 2026-09-26 KST

**Historical scope notice (2026-11-05):** the classifications, 62-row count, evidence keys and PASS counts below describe the September P22–P28 build. They are preserved acceptance records, not current v2/live certification. The recovered history starts on 2026-10-06; the E1/E2 evidence paths below are not present in this checkout. The [2026-10-08 v2 audit](V2_MATRIX_REAUDIT.md) and later changes supersede the old runtime context. See [current status](../CURRENT_STATUS.md) and [available history](../CHANGELOG.md); the whole-product closure requirements remain binding and have not been waived by later route smoke.

## Status meanings

- `UNASSESSED`: not yet inspected in the P22 recovery audit.
- `MISSING`: frozen requirement has no usable current user-facing implementation.
- `PARTIAL`: some required behavior exists but the full requirement/journey/evidence is incomplete.
- `LEGACY`: functionality exists but is outside the accepted current product UI/interaction system.
- `COMPLETE`: current implementation satisfies function, UX, navigation, state handling, responsive/theme, and evidence requirements.

Only `COMPLETE` is GREEN for P29/P31.

## Current-build evidence key

- **E1 — P22-01 inventory:** `.agent/evidence/2026-09-25-phase22-p22-01-full-surface-inventory.md`
  - current route/component/API/user-flow cross-inventory.
- **E2 — P22-02 visual/state baseline:** `.agent/evidence/2026-09-25-phase22-p22-02-current-visual-baseline.md`
  - 48 canonical route/theme/viewport screenshots + 17 applicable-state screenshots;
  - 390/1024/1440 Dark/Light; 0 horizontal-overflow records;
  - Match Detail candidate route 404 in 6/6 canonical combinations.
- **E3 — P22-03 focused current regression:** 21 Vitest files / 150 tests PASS.
  - Player summaries, weapon/attachment analytics, Dense, saved comparison UI, responsive, motion, a11y, Auth/Account states and auth policy.
- **E4 — current Auth browser E2E:** 6/6 PASS.
  - signup → verification → signin → account → reset;
  - Kakao PKCE; TOTP generation endpoint; auth deletion/session invalidation; impersonation 403.
- **E5 — current Phase 6 persistence browser E2E:** 2/2 PASS.
  - favorite/default/history/reload/home reflection and cross-user isolation.
- **E6 — current Phase 7 saved-comparison browser E2E:** 1/1 PASS.
  - create/reload/rename/re-login/isolation/delete/direct app-data cleanup.
- **E7 — current Phase 8 keyboard/reflow browser E2E:** 26/26 PASS.
  - keyboard critical flows; 390/1024/1440; 320 reflow proxy for 200% zoom; touch targets.
- **E8 — current reduced-motion browser proof:** 1/1 PASS.
  - direct mode final-state equivalence with reduced motion.
- **E9 — legacy Phase 5 browser spec:** 3/3 FAIL because it still expects P20-removed developer copy/raw identifiers and lacks current Auth env requirements.
  - search submit/navigation occurred before the stale-copy assertions; this is test drift, not a reason to restore developer copy.
- **E10 — legacy Phase 7 detailed-statistics spec:** 1/2 PASS, 1/2 FAIL because it expects the old always-visible `분석 기준` region rather than the current progressive disclosure.
  - current Dense behavior is separately covered by E2/E3; attachment/negative comparison browser recertification remains incomplete.
- **E11 — Phase 23 shared secondary-surface recovery:**
  - shared-shell contract 3/3 PASS;
  - Korean-first Account/Auth copy gate and inherited Account/Auth state tests PASS;
  - divider-led secondary visual-language gate PASS;
  - production build/typecheck PASS;
  - P23 browser acceptance 8/8 PASS;
  - 42 current screenshots + 6 matrix JSON;
  - shared-shell missing 0; horizontal overflow 0;
  - Dark/Light distinct 21/21;
  - P22 -> P23 secondary screenshot pairs changed 24/24;
  - reduced-motion information equivalence PASS;
  - keyboard skip/focus PASS;
  - full UI suite 72/72 files, 392/392 tests PASS;
  - contract drift 3/3 PASS.
- **E12 — Phase 24 Search / Player Overview recovery:**
  - recent-performance visualization and non-visual equivalent implemented from existing placement semantics;
  - explicit Player-body next actions to Weapon Insight and Dense Statistics;
  - focused P24 + inherited Player contracts PASS;
  - production build/typecheck PASS;
  - P24 browser acceptance **12/12 PASS**;
  - anonymous Home -> Search -> Player journey PASS across 390/1024/1440 Dark/Light;
  - sparse/partial/stale/long-name Player states PASS;
  - reduced-motion information equivalence PASS;
  - keyboard search/Weapon/Dense navigation PASS;
  - 16 screenshots; canonical Dark/Light pairs distinct 6/6;
  - no horizontal overflow, external image hotlinks, raw IDs, or developer copy in the accepted P24 browser matrix.
- **E13 — Phase 25 Match Detail / Player-to-Match journey recovery:**
  - canonical refresh-safe Player-scoped Match route implemented and Recent Match entries navigate to it;
  - player-centric ready/partial/stale/pending/not-found Match states use normalized existing evidence without raw Match IDs;
  - evidenced Match weapons link into the existing Player Weapon/Attachment analysis and preserve a Match return path;
  - P25 focused Match/Player regression **26/26 PASS**;
  - typecheck and production build PASS;
  - P25 production-build browser acceptance **13/13 PASS**;
  - Player -> Match -> M416 analysis -> Match passes across 390/1024/1440 Dark/Light;
  - direct URL/reload/browser back-forward PASS;
  - partial/stale/pending/not-found PASS without raw serving/error vocabulary;
  - keyboard/focus and reduced-motion information equivalence PASS;
  - 12 canonical screenshots; Dark/Light pairs distinct 6/6; horizontal overflow 0.
- **E14 — Phase 26 Weapon / Attachment analytical continuity:**
  - Weapon and Attachment selections are URL-backed; Match origin survives explicit object selection, reload, and browser Back/Forward;
  - changing Weapon clears incompatible Attachment context without breaking the direct Player -> Weapon -> Attachment path;
  - attachment loading/pending/partial/stale/error and empty evidence are presented truthfully; null outcome metrics remain unavailable rather than fabricated;
  - existing complete Weapon and Attachment frozen metric sets, progressive provenance, official verified imagery, and unknown no-fabrication behavior remain GREEN;
  - focused P26 Weapon/Attachment regression **21/21 PASS**;
  - full Web UI suite **78/78 files, 413/413 tests PASS**;
  - generated contract drift check PASS; typecheck and production build PASS;
  - P26 production-build browser acceptance **12/12 PASS**;
  - direct Player and Match-origin Weapon/Attachment journeys, reload, Back/Forward, partial/stale, keyboard focus, and reduced-motion equivalence PASS;
  - 6 canonical screenshots across 390/1024/1440 Dark/Light; Dark/Light pairs distinct 3/3; horizontal overflow 0; no external image hotlinks or raw identifier/state vocabulary.
- **E15 — Phase 27 Account/Auth/Persistence/Admin recovery (fresh current-build user journeys):**
  - R01 controlled Google/Discord recertification: provider config/scopes/fail-closed/origin policy 15/15 plus controlled browser authorization initiation, state/callback rejection, and secret non-disclosure 4/4;
  - R02 explicit link/unlink: unit/UI 25/25 plus authenticated browser explicit-link/allowed-unlink/final-method-blocked/reload-consistency/no-implicit-link 2/2;
  - R03 session lifecycle: UI 17/17 plus authenticated multi-session revoke-one/revoke-all-other/explicit-logout/redirect browser 1/1;
  - R04 normal-user TOTP: UI 27/27 plus real server-state enrollment/verification/TOTP-login/disable browser 1/1 with literal temporary-password path absent;
  - R05 admin TOTP enforcement: contract/unit 14/14 plus admin-without-TOTP 403 / usable enrollment / admin-with-TOTP 200 / impersonation-403 browser-API 1/1;
  - R06 backup codes: UI 23/23 plus one-time login/consumed-rejection/rotation-invalidation browser 1/1 through backup-code (not TOTP) verification;
  - R07 account deletion: UI 31/31 plus backend 5/5 plus credential and OAuth-only browser deletion with pre-created persistence, identity removal, post-delete auth failure, and idempotent cleanup 2/2;
  - R08 restricted admin management: 29/29 plus non-admin-blocked/admin-listing/role-action/no-TOTP-negative/with-TOTP-positive/impersonation-403-no-affordance browser 2/2;
  - R09 theme persistence: regression 25/25 plus system/light/dark mutation, reload, Home/Player/Statistics/Account/Auth reflection, fresh-context re-login, no-flash browser 1/1, Dark/Light screenshots, production build PASS;
  - R10 saved-recipe integration: focused 3/3 plus combined web 28/28 plus backend 13/13 plus owner-scoped Account exposure with player-filtered Statistics and no P28 restore semantics browser 1/1;
  - P27-12 integrated gates: auth E2E 27/27, security suite 47/47, full UI 87 files 445/445, hardening 5/5 (vitest 147, browser 32, visual 26, web vitals 32), keyboard 4/4, responsive/reflow 22/22, contract drift clean, typecheck and production build PASS;
  - preserved COMPLETE rows re-verified in P27-13 with no P27-caused regression: auth E2E 27/27, Phase 6 persistence browser 2/2, full UI 87 files 445/445, contract drift 3/3.
- **E16 — Phase 28 Dense/Comparison/Integration recovery (fresh current-build journeys):**
  - R01 attachment comparison: new browser 1/1 (2..4 operands, 5 column headers, truthful parent-switch clearing, no reload fabrication) plus harness-only attachment expansion;
  - R02 negative proof: new browser 3/3 (mixed-kind, max-operands, version-mismatch with no divergent-version leakage) plus unit guards 4/4;
  - R03 saved reopen/apply: restore helpers + explicit 불러오기 (refuse/partial/clean paths), unit 5/5, UI regression 42/42, authenticated browser 2/2 across reload and re-login with stale truthfulness, combined 5/5 with deletion/isolation recheck;
  - R04 stale-contract migration: phase5 harness Auth env currented; phase5 3/3, phase6 4/4, phase7 7/7 on current copy/disclosure semantics with no raw-copy reintroduction;
  - R05 cross-surface inventory: static fail-closed map 4/4 (8 routes, every frozen capability mapped) plus public navigation journey 1/1 with raw-token audit;
  - R06 assembled review: hardening 5/5, P24 12/12, P25 13/13, P26 12/12, anti-generic/shell/copy 15/15, P29 input journey/state matrix;
  - P28-08 integrated gates: production build PASS; prod-build browser P24 12/12 + P25 13/13 + P26 12/12; contract 3/3; security 7/7 (47); core-features 7/7 (browser 4/4); detailed-statistics 7/7 (browser 8/8); auth 5/5 (browser 29/29); full UI 90 files 457/457; backend 276/277 with the parity-capacity probe BLOCKED on missing runtime (backend tree clean); typecheck and diff-check PASS.

## P22 baseline classification summary

| Status | Count |
|---|---:|
| COMPLETE | 38 |
| PARTIAL | 20 |
| MISSING | 3 |
| LEGACY | 1 |
| UNASSESSED | **0** |
| **Total** | **62** |

## Current classification after P23

| Status | Count |
|---|---:|
| COMPLETE | **40** |
| PARTIAL | **19** |
| MISSING | **3** |
| LEGACY | **0** |
| UNASSESSED | **0** |
| **Total** | **62** |

P23 reclassified only UX-06 and UX-16. All other P22 statuses remain unchanged.

## Current classification after P24

| Status | Count |
|---|---:|
| COMPLETE | **41** |
| PARTIAL | **18** |
| MISSING | **3** |
| LEGACY | **0** |
| UNASSESSED | **0** |
| **Total** | **62** |

P24 reclassified PUB-10 to COMPLETE. UX-07 remains PARTIAL because P24-R02 is complete but its frozen repair path still includes P26-R01. UX-02 and JRN-01 remain PARTIAL because the P25 first-class Match journey is not implemented yet.

## Current classification after P25

| Status | Count |
|---|---:|
| COMPLETE | **43** |
| PARTIAL | **18** |
| MISSING | **1** |
| LEGACY | **0** |
| UNASSESSED | **0** |
| **Total** | **62** |

P25 reclassified PUB-07 and JRN-04 to COMPLETE. JRN-01 and UX-02 now have a real refresh-safe Player -> Match -> used Weapon -> existing Player analysis journey, but remain PARTIAL because their frozen repair path still includes P26-R01 context-preserving Weapon/Attachment analytical continuity. JRN-07 remains PARTIAL because other frozen backend-only capability gaps, including ACC-13 admin management, remain for later phases.

## Current classification after P26

| Status | Count |
|---|---:|
| COMPLETE | **46** |
| PARTIAL | **15** |
| MISSING | **1** |
| LEGACY | **0** |
| UNASSESSED | **0** |
| **Total** | **62** |

P26 reclassified UX-02, UX-07, and JRN-01 to COMPLETE from E14 fresh production-build evidence. PUB-08, PUB-09, PUB-11, UX-01, UX-03, UX-04, UX-09, UX-11, and JRN-02 remain COMPLETE after fresh P26 regression/browser re-verification. The remaining 16 non-COMPLETE rows belong to later P27/P28/P29 repair scope; P26 does not claim whole-product completion.

## Current classification after P27

| Status | Count |
|---|---:|
| COMPLETE | **58** |
| PARTIAL | **4** |
| MISSING | **0** |
| LEGACY | **0** |
| UNASSESSED | **0** |
| **Total** | **62** |

P27 reclassified ACC-04, ACC-05, ACC-07, ACC-08, ACC-09, ACC-10, ACC-11, ACC-12, ACC-13, ACC-17, ACC-19, and JRN-06 to COMPLETE from E15 fresh current-build user-journey evidence. ACC-18 remains PARTIAL because comparison-selection restore is explicitly P28 scope (P27-R10 exposed recipes coherently without restore semantics). JRN-07 remains PARTIAL pending the P28/P29 whole-product cross-inventory even though its ACC-13 gap is now closed. DEN-06 and DEN-07 remain P28-owned. P27 does not claim whole-product completion; production remains on P21.

## Current classification after P28

| Status | Count |
|---|---:|
| COMPLETE | **62** |
| PARTIAL | **0** |
| MISSING | **0** |
| LEGACY | **0** |
| UNASSESSED | **0** |
| **Total** | **62** |

P28 reclassified the last four rows — ACC-18 (saved reopen/apply, R03), DEN-06 (attachment comparison, R01), DEN-07 (negative proof, R02), JRN-07 (cross-surface inventory, R05) — to COMPLETE from E16 fresh evidence, with R04 migrated contracts and R06 assembled review as verification support. Every row is now COMPLETE in development; whole-product certification itself belongs to P29 (development/Local Parity gate) and P31 (live gate). P28 does not claim whole-product completion; production remains on P21.

## Public product

| ID | Frozen requirement | Current | Owning repair phase | Evidence required | Current evidence |
|---|---|---|---|---|---|
| PUB-01 | Platform + nickname search | COMPLETE | P24 | route + browser journey | E1 + E2 + E9: current form routes to Player; fresh legacy spec reached post-search Player state before stale-copy failure |
| PUB-02 | Player summary | COMPLETE | P24 | current real UI + state matrix | E1 + E2 + E3 |
| PUB-03 | Current Season summary | COMPLETE | P24 | typed API + visible UI + modes | E1 + E2 + E3 |
| PUB-04 | Ranked summary | COMPLETE | P24 | typed API + visible sparse/normal UI | E1 + E3 |
| PUB-05 | Lifetime summary | COMPLETE | P24 | typed API + visible UI + modes | E1 + E3 |
| PUB-06 | Recent match collection, bounded analysis window | COMPLETE | P24/P25 | UI + API + ordering/state evidence | E1 + E2 + E3 |
| PUB-07 | Match Detail user-facing flow | COMPLETE | P25 | shareable/refresh-safe user journey | E13: canonical Player-scoped Match route, Recent Match navigation, direct URL/reload/back-forward, truthful states, six-view Dark/Light and keyboard/reduced-motion browser evidence are GREEN |
| PUB-08 | Weapon analytics complete frozen metric set | COMPLETE | P26 | UI values + generated contract + states | E3 + E14: the full frozen Weapon metric set remains visible in Primary UI; focused/full regression and production-build browser acceptance are GREEN |
| PUB-09 | Attachment analytics complete frozen metric set | COMPLETE | P26 | selected weapon/attachment UI + states | E3 + E14: selected Attachment metrics, URL-backed selection, truthful null/empty/partial/stale states, and verified imagery are fresh-browser accepted |
| PUB-10 | Recent-match distribution/performance-change visualization | COMPLETE | P24/P28 | chart + accessible equivalent | E12: Player primary experience now includes bounded recent-placement/performance flow plus a non-visual list equivalent; normal/sparse/partial/stale/long-name and canonical viewport/theme browser evidence pass |
| PUB-11 | Pending/partial/stale/upstream failure presented truthfully | COMPLETE | P24/P25/P26 | deterministic state matrix | E2 + E3 + E14: P26 independently proves attachment loading/pending/partial/stale/error without false-empty replacement |

## Account, auth, persistence

| ID | Frozen requirement | Current | Owning repair phase | Evidence required | Current evidence |
|---|---|---|---|---|---|
| ACC-01 | Email/password signup/signin | COMPLETE | P27 | browser E2E | E4 |
| ACC-02 | Email verification | COMPLETE | P27 | Mailpit/controlled flow | E4 |
| ACC-03 | Password reset | COMPLETE | P27 | browser E2E | E4 |
| ACC-04 | Google OAuth | COMPLETE | P27 | config + controlled flow | E15: provider config fail-closed/scopes/origin policy plus controlled browser authorization initiation, state/callback rejection, and secret non-disclosure (P27-02) |
| ACC-05 | Discord OAuth | COMPLETE | P27 | config + controlled flow | E15: provider config fail-closed/scopes/origin policy plus controlled browser authorization initiation, state/callback rejection, and secret non-disclosure (P27-02) |
| ACC-06 | Kakao OAuth | COMPLETE | P27 | config + controlled flow | E3 + E4 |
| ACC-07 | Explicit account linking only | COMPLETE | P27 | link/unlink flow | E15: explicit-link/allowed-unlink browser flow, final-authentication-method unlink blocked in UI and server (400), cross-provider reload consistency, no implicit linking (P27-03) |
| ACC-08 | Session list and revoke | COMPLETE | P27 | multi-session E2E | E15: multi-session list, revoke-one-other with real tokens, revoke-all-other, explicit current-session logout with redirect and signed-out state; current session cannot be revoked through other-session controls (P27-04) |
| ACC-09 | Optional normal-user TOTP | COMPLETE | P27 | enrollment/login/recovery | E15: real password re-auth, setup URI/secret enrollment, verification enabling server state, logout then TOTP login, real server disable; literal temporary-password path absent (P27-05) |
| ACC-10 | Mandatory admin TOTP | COMPLETE | P27 | admin restriction evidence | E15: admin without TOTP blocked from protected admin actions (403 ADMIN_TOTP_REQUIRED), usable enrollment path, admin with TOTP reaches permitted management actions, policy enforced at the route boundary (P27-06) |
| ACC-11 | Backup codes | COMPLETE | P27 | generation/use/rotation | E15: one-time generation/presentation, logout then backup-code login, consumed-code rejection, rotation invalidating the prior set; recovery input uses backup-code verification, not TOTP verification (P27-07) |
| ACC-12 | Account deletion | COMPLETE | P27 | destructive flow + cleanup | E15: browser deletion with pre-created favorite/history/default/saved-comparison data, Better Auth identity deletion, post-delete auth failure, transactional app cleanup, idempotent repeat, credential and OAuth-only confirmations (P27-08) |
| ACC-13 | User/admin management, no impersonation | COMPLETE | P27 | role/security UI + backend | E15: non-admin blocked, admin user listing, approved set-role action, no-TOTP-negative/with-TOTP-positive integration, impersonation HTTP 403 with no UI affordance (P27-09) |
| ACC-14 | Favorite players | COMPLETE | P27 | add/remove/reload | E1 + E3 + E5 |
| ACC-15 | Recent successful searches | COMPLETE | P27 | persistence/bounded clear | E1 + E3 + E5 |
| ACC-16 | Default PUBG player | COMPLETE | P27 | set/clear/home behavior | E1 + E3 + E5 |
| ACC-17 | Theme preference persistence | COMPLETE | P23/P27 | account + reload + system/light/dark | E15: system/light/dark mutation, reload persistence, Home/Player/Statistics/Account/Auth reflection, fresh-context re-login, no-flash first paint, Dark/Light screenshots (P27-10) |
| ACC-18 | Saved comparison recipes | COMPLETE | P27/P28 | create/reload/delete | E16: explicit 불러오기 reopen/apply restores player, kind, parent weapon, and item selections across reload/re-login with truthful stale handling and no fabricated replacements; persistence/isolation/cleanup remain GREEN (P28-04) |
| ACC-19 | Account deletion persistence cleanup | COMPLETE | P27 | DB/API/browser evidence | E15: transactional app-owned cleanup (preferences/favorites/history/saved comparisons with FK cascade) through the owned boundary, idempotent repeat, verified in browser deletion journeys (P27-08) |

## UX and visual system

| ID | Frozen requirement | Current | Owning repair phase | Evidence required | Current evidence |
|---|---|---|---|---|---|
| UX-01 | Low-density Primary Experience | COMPLETE | P23/P24/P26 | manual visual review | E1 + E2 + E14: P26 preserves the object-led low-density Primary layer and does not duplicate Dense Statistics |
| UX-02 | Player → Match → Weapon → Attachment object hierarchy | COMPLETE | P24/P25/P26 | complete journey evidence | E13 + E14: Player -> Match -> evidenced Weapon -> Attachment now preserves selected-object and Match return context through reload and browser Back/Forward |
| UX-03 | Strong official PUBG visual anchor | COMPLETE | P23/P24/P26 | screenshots + asset provenance | E2 + E3 + E14: accepted P26 browser states retain dominant verified official Weapon/Attachment imagery with no external hotlinks |
| UX-04 | Meaningful object/state motion | COMPLETE | P23/P24/P26 | normal + reduced-motion | E3 + E8 + E14: selected Weapon/Attachment continuity and reduced-motion final-state equivalence are production-build browser proven |
| UX-05 | Direct controls for meaningful mode changes | COMPLETE | P24 | tab/control journey | E2 + E3 + E8 |
| UX-06 | Account/Auth visually unified with product | COMPLETE | P23/P27 | six-view route comparison | E11: Account/Login/Signup/Reset now use shared AppShell/SecondaryShell; Korean-first copy, divider-led visual language, 6-view Dark/Light, reduced-motion and keyboard/focus acceptance are GREEN |
| UX-07 | Player view communicates analytical differentiation | COMPLETE | P24/P26 | manual product-value review | E12 + E14: Player now visibly carries the full Weapon/Attachment analytical layer through direct and Match-origin object journeys while keeping Dense Statistics separate |
| UX-08 | Developer/raw identifiers absent from normal copy | COMPLETE | P23-P28 | static + browser text audit | E2 + E3; E9 confirms old raw/developer-copy assertions are obsolete |
| UX-09 | Progressive disclosure for methodology | COMPLETE | P24/P26/P28 | collapsed-default interaction | E2 + E3 + E14: P26 preserves the collapsed `분석 기준` provenance disclosure while extending object continuity |
| UX-10 | Dense Statistics separate from Primary Experience | COMPLETE | P28 | navigation + route semantics | E1 + E2 |
| UX-11 | Official rich imagery / no fabricated subject imagery | COMPLETE | P26 | asset manifest + browser | E2 + E3 + E14: six-view P26 acceptance shows same-origin verified imagery and zero fabricated/external subject-image fallbacks |
| UX-12 | 390/1024/1440 designed layouts | COMPLETE | P23-P29 | six-view matrix | E2 + E7 |
| UX-13 | Independently designed Dark/Light themes | COMPLETE | P23-P29 | six-view matrix | E2: all 24 Dark/Light pairs render distinct images |
| UX-14 | Reduced motion preserves function/information | COMPLETE | P23-P29 | reduced-motion journeys | E3 + E8 |
| UX-15 | 200% zoom and keyboard critical flows | COMPLETE | P28/P29 | manual/automated a11y | E3 + E7 |
| UX-16 | Anti-generic PUBG-specific composition | COMPLETE | P23-P29 | manual anti-generic review | E11: the last legacy/generic Account/Auth subsystem was removed; all seven audited major surfaces share the governed shell and secondary surfaces no longer use raised dashboard-card composition |

## Dense statistics and comparison

| ID | Frozen requirement | Current | Owning repair phase | Evidence required | Current evidence |
|---|---|---|---|---|---|
| DEN-01 | Explicit `/statistics` deeper layer | COMPLETE | P28 | route/navigation | E1 + E2 |
| DEN-02 | Recent placement chart + accessible equivalent | COMPLETE | P28 | chart/table E2E | E2 + E3 |
| DEN-03 | Dense weapon table complete metrics | COMPLETE | P28 | table contract/UI | E2 + E3 |
| DEN-04 | Selected-weapon attachment table | COMPLETE | P28 | lazy selected-weapon E2E | E1 + E2 + E3 |
| DEN-05 | Weapon comparison 2..4 compatible operands | COMPLETE | P28 | comparison E2E | E2 state capture + E3 |
| DEN-06 | Attachment comparison same parent weapon | COMPLETE | P28 | comparison E2E | E16: current browser proves 2..4 operands under one parent weapon with truthful parent-switch clearing and no reload fabrication (P28-02) |
| DEN-07 | Incompatible comparison blocked | COMPLETE | P28 | negative E2E | E16: unit guards plus current browser proof for mixed kinds, wrong-parent structure, max operands, and version mismatch with human-facing rejection and no version leakage (P28-03) |
| DEN-08 | No winner/composite effectiveness fabrication | COMPLETE | P28 | static/UI audit | E1 + E2 + E3 |
| DEN-09 | Saved comparison create/reload/delete | COMPLETE | P28 | authenticated E2E | E6 |

## Cross-surface journeys

| ID | Frozen requirement | Current | Owning repair phase | Evidence required | Current evidence |
|---|---|---|---|---|---|
| JRN-01 | Search → Player → Match → Weapon → Attachment | COMPLETE | P24-P26 | refresh-safe end-to-end browser journey | E12 + E13 + E14: the frozen journey now reaches selected Attachment with Match origin, reload, Back/Forward, and return context preserved |
| JRN-02 | Player → Weapon → Attachment direct path | COMPLETE | P24/P26 | browser journey | E1 + E2 + E3 + E14: direct Player selection and Attachment reload persistence are fresh production-build browser proven |
| JRN-03 | Player ↔ Dense Statistics | COMPLETE | P28 | bidirectional navigation | E1 + E2 |
| JRN-04 | Match ↔ Player context preserved | COMPLETE | P25 | back/forward/reload | E13: direct Match URL, reload, Match -> Player analysis, browser Back/Forward and explicit 경기로 돌아가기 preserve usable Match/Player context |
| JRN-05 | Analytical product ↔ Account not a dead end | COMPLETE | P23/P27 | navigation journey | E1 + E2 + E11: Player/Dense reach Account/Login and Account returns to Home; P23 removed the previous visual-shell discontinuity |
| JRN-06 | Signed-in persistence changes reflected in public product | COMPLETE | P27 | favorite/default/theme flow | E5 (favorite/default/history reflection) + E15 (theme mutation/reload/navigation/re-login/no-flash browser acceptance, P27-10) |
| JRN-07 | No frozen requirement exists only as backend/API with no accepted UI | COMPLETE | P22/P29 | route/API cross-inventory | E16: rerun static fail-closed inventory (8 routes, every frozen capability mapped) plus complete public navigation proof and referenced authenticated proofs; no backend-only capability remains (P28-06) |

## P22 closure rule

P22 may not finish while any row is `UNASSESSED`.

**P22-03 current result: UNASSESSED = 0.**

P22 is still not complete until P22-04 maps every MISSING/PARTIAL/LEGACY row to concrete P23–P28 repair work and P22-05 reconciles the audit/handoff/checkpoint.

## P29 closure rule

P29 requires **every row above = COMPLETE**. Any MISSING/PARTIAL/LEGACY/UNASSESSED row blocks P30.

## P31 closure rule

P31 reruns this same matrix against the live production origin. A reduced production-only checklist is forbidden. Final/terminal product language is allowed only if every row remains COMPLETE.
