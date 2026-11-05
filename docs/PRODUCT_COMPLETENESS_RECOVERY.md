# PUBG Insight Product Completeness Recovery Roadmap

**Status:** Historical recovery roadmap and retained whole-product acceptance requirements
**Date:** 2026-09-25 KST
**Historical continuation at this record:** P29 — Whole-Product Completeness Gate in Development / Local Parity
**Production baseline during September recovery:** P21 runtime `461f79807b93d3a3bb5a908df35a46e397c130d6`

**Reconciled 2026-11-05:** this roadmap preserves the September audit, repairs, status counts and acceptance rules. Its references to the "current" App Router, P21 production and active P29 are scoped to that historical build. The current checkout has a Match Detail route and later v2 releases; see [current status](CURRENT_STATUS.md), [available history](CHANGELOG.md) and the [October v2 audit](quality/V2_MATRIX_REAUDIT.md). Historical COMPLETE rows and later narrow release smoke do not establish fresh whole-product/P31 certification. Current work is selected by `.agent/workplan.json`, not this old phase pointer.

## 1. Why this roadmap exists

Phase 21 proved deployment, backup, rollback, security, responsive containment, selected P20 browser assertions, and selected rich-asset behavior. It did **not** prove that the complete original PUBG Insight contract remained implemented and coherent across every user-facing surface.

The 2026-09-25 production review exposed that distinction:
- `/account` is visually/linguistically inconsistent with the current Player surface and reads as a legacy subsystem.
- the Player overview works but does not express the full Player → Match → Weapon → Attachment product hierarchy strongly enough.
- the current App Router has no dedicated user-facing Match Detail route even though Match Detail is frozen PRODUCT scope and part of the Phase 5 API vertical slice.
- therefore a historical phase can remain technically DONE while the current whole-product experience is incomplete.

This roadmap prevents recurrence by separating feature implementation, whole-product completeness acceptance, production promotion, and final live-product certification.

## 2. Source contracts that may not be narrowed

1. `docs/PRODUCT.md`
2. `docs/superpowers/specs/2026-09-12-phase5-first-production-vertical-slice-design.md`
3. `docs/superpowers/specs/2026-09-13-phase6-core-feature-expansion-design.md`
4. `docs/superpowers/specs/2026-09-13-phase7-detailed-statistics-design.md`
5. `docs/design/UI_UX_SYSTEM.md`
6. `docs/design/ANTI_GENERIC_RULES.md`
7. `docs/quality/PRODUCT_COMPLETENESS_MATRIX.md`

Later phases may improve implementation but may not silently narrow these requirements.

## 3. Non-negotiable completion rules

### Historical DONE is not current product completeness
A historical DONE means that phase-scoped contract passed at that time. It does not prove the same capability is still complete, reachable, coherent, or visually accepted in the current build.

### No subset acceptance may certify the whole product
A regression matrix covering selected routes, strings, images, or controls is not a whole-product gate. Deployment/health/backup/rollback/security, selected screenshots, selected weapon images, responsive containment, or selected Player assertions are necessary but insufficient evidence for a whole-product completion claim.

### Requirement status vocabulary
Every row in `PRODUCT_COMPLETENESS_MATRIX.md` must be one of:
- `UNASSESSED`
- `MISSING`
- `PARTIAL`
- `LEGACY`
- `COMPLETE`

Only `COMPLETE` counts as GREEN for P29/P31.

### Production promotion is not terminal acceptance
P30 may deploy an accepted candidate. P30 may never declare the product complete. Only P31 may produce a final product-completeness/terminal claim after rerunning the complete P29 matrix against the live production origin.

### Failure after P29/P30 reopens the product
If any P31 row becomes MISSING/PARTIAL/LEGACY, P31 stays RED. Correct the defect and rerun the complete affected whole-product matrix plus global journey matrix. A narrow hotfix smoke cannot waive this.

---

# Phase 22 — Original Product Contract Recovery & Full-Surface Audit

**Purpose:** establish the truthful current product state before broad implementation changes.
**Production mutation:** forbidden.

## Scope
- freeze original requirements from PRODUCT, Phase 5/6/7, UI/UX System, and Anti-Generic rules into one completeness matrix;
- inventory every current public/auth/account/admin route and every user-reachable major component;
- inventory APIs separately from user-facing navigation; API existence does not count as a complete UI flow;
- capture current visual baseline at 390/1024/1440 × Dark/Light for every major route;
- exercise long-name, sparse, normal, dense, partial, stale/error, and unknown-item states where applicable;
- classify every matrix row as UNASSESSED/MISSING/PARTIAL/LEGACY/COMPLETE;
- record unreachable capabilities, dead callbacks, and visual-system divergence.

## Mandatory surfaces
`/`, Player, recent-match interaction, Match Detail reachability, Weapon, Attachment, Statistics, comparison/saved comparison, `/account`, signup, signin, reset/verification, Google/Discord/Kakao, sessions/revoke, linking/unlink guard, TOTP/backup codes, account deletion, admin role/security management, favorites, recent searches, default player, and theme persistence.

## Exit gate
P22 is DONE only when zero UNASSESSED rows remain, every row has evidence and an owning repair phase, route/component/API inventory and screenshots are frozen, no capability is marked COMPLETE based on backend/API presence alone, the P23–P28 backlog is evidence-derived, and `CHECKPOINT_MATCH` passes.

P22 does not perform the broad redesign.

---

# Phase 23 — Unified Product Shell, Navigation, Language, and Visual Identity

**Status:** DONE — P23-R01 accepted in development checkout; UX-06 and UX-16 are COMPLETE.

**Purpose:** remove the multiple-products-glued-together effect before feature-specific redesign.

## Scope
- one AppShell/navigation system across Home, Player, Statistics, Account, and Auth;
- Korean-first user-facing copy; English only for unavoidable proper nouns/product terms;
- remove duplicated bilingual headings unless technically required;
- normalize content width, gutters, header behavior, focus, buttons, fields, tabs, destructive actions, and empty states;
- make Account/Auth visually belong to the same PUBG Insight product;
- preserve PUBG near-black/neutral panels and restrained yellow accent;
- prohibit generic SaaS settings/dashboard composition;
- verify 390/1024/1440 Dark/Light and reduced motion.

## Exit gate
Every current route uses the accepted shell/tokens/typography/action patterns, no legacy isolated visual surface remains, navigation is coherent and keyboard-operable, six-view screenshot review passes for every current route, and all shell/visual rows are COMPLETE.

P23 cannot claim whole-product completion.

---

# Phase 24 — Search and Player Overview Recovery

**Purpose:** make PUBG Insight’s value obvious immediately after a player search.

## Home
- platform + nickname search;
- signed-in default-player behavior;
- recent/favorite entry where appropriate without turning Home into an account dashboard;
- strong official PUBG visual anchor;
- no generic marketing filler.

## Player Overview
- clear player identity/platform;
- Current Season, Ranked, Lifetime summaries;
- direct visible mode selection;
- recent-match distribution/performance-change visualization;
- recent match rail with meaningful data and an obvious Match Detail action;
- primary weapon insight preview with official imagery and meaningful metrics;
- explicit path into Weapon/Attachment analysis and Dense Statistics;
- integrated favorite/default-player actions;
- human partial/stale/error states.

## Exit gate
An anonymous user can complete `Home search → Player → understand current/recent performance → identify weapon-analysis value → choose a recent match or deeper analysis` without prior service knowledge. All Home/Player rows are COMPLETE.

---

# Phase 25 — Match Detail and Player → Match Journey Completion

**Purpose:** restore Match as a first-class product layer.

## Scope
- add a refresh-safe/shareable Match Detail user state;
- preferred path `/players/{platform}/{playerName}/matches/{matchId}`, unless an equivalent query-state design proves refresh/back/forward/shareability;
- recent match items navigate to Match Detail rather than dead callbacks;
- show normalized player-centric end time, placement, relevant kills/damage when available, and truthful evidence state;
- identify the searched player in match context;
- show weapons evidenced for that player in the match;
- navigate from used weapon to player Weapon/Attachment analysis;
- never expose raw telemetry events or raw match ID as normal display copy;
- preserve truthful partial evidence.

## Exit gate
`Player → Recent Match → Match Detail → Used Weapon → Weapon/Attachment analysis → back to Match/Player` is real, refresh-safe, and visually accepted. All Match rows are COMPLETE.

---

# Phase 26 — Weapon and Attachment Analytics Completion

**Purpose:** make the service visibly differentiated by deep weapon/attachment analysis rather than basic record lookup.

## Weapon metrics
usage-match count, valid-match count, usage rate, kills, damage, average placement when used, Top 10 rate when used, and sample/provenance context behind progressive disclosure.

## Attachment metrics
attachment usage-match count, weapon usage-match count, attachment usage rate, average placement when used, Top 10 rate when used, truthful sparse/null handling, and sample/provenance context.

## UX
- official rich weapon render is a dominant object anchor where available;
- verified attachment imagery where available; no fabricated fallback;
- selection changes preserve object continuity;
- Match → Weapon context can carry forward;
- unknown raw IDs stay internal;
- no generic KPI-card grid as primary IA;
- Dense Statistics remains separate.

## Exit gate
The UI answers which weapons were used/how often, selected-weapon kills/damage, placement/Top10 tendency for the recent sample, and what attachments were used with their sample outcomes. All weapon/attachment rows are COMPLETE.

---

# Phase 27 — Account, Auth, Persistence, and Secondary-Surface Unification

**Status:** DONE — accepted in development 2026-09-26; production remains on P21
**Purpose:** make the account subsystem a first-class part of the same product.

## Authentication
Re-certify and present coherently: email/password signup/signin, email verification, password reset, Google/Discord/Kakao, explicit linking, unlink guard, session list/revoke, optional user TOTP, mandatory admin TOTP, backup codes, account deletion, user/admin role management without impersonation, and abuse/Turnstile behavior.

## Persistence
favorites, bounded recent successful searches, default PUBG player, theme, saved comparison recipes, and account-deletion cleanup.

## UX
- `/account` is rebuilt inside the unified shell;
- destructive actions have clear hierarchy/confirmation;
- no duplicated Korean/English headings;
- auth/account loading/empty/error states match the product system;
- mobile/tablet/desktop are designed, not merely clipped;
- account surfaces are not navigation dead ends.

## Exit gate
Every Account/Auth/Persistence row is COMPLETE based on real user journeys, not component existence.

**Result 2026-09-26:** P27-R01..R10 accepted. ACC-04, ACC-05, ACC-07, ACC-08, ACC-09, ACC-10, ACC-11, ACC-12, ACC-13, ACC-17, ACC-19, and JRN-06 reclassified COMPLETE from fresh journey evidence (E15). ACC-18 remains PARTIAL because comparison-selection restore is P28 scope. JRN-07 remains PARTIAL pending the P28/P29 whole-product cross-inventory. Matrix now 58 COMPLETE / 4 PARTIAL / 0 MISSING / 0 LEGACY / 0 UNASSESSED. No production promotion; P27 claims no whole-product completion.

---

# Phase 28 — Dense Statistics, Comparison, Cross-Surface Integration, and Accessibility

**Status:** DONE — accepted in development 2026-09-26; production remains on P21
**Purpose:** finish the advanced layer and prove all product surfaces behave as one system.

## Dense Statistics
Explicit deeper route; recent placement trend plus accessible equivalent; complete weapon table; selected-weapon attachment table; one progressive `분석 기준` disclosure; truthful null/partial/stale semantics; no raw IDs/developer versions as normal copy.

## Comparison
2–4 compatible weapon operands; 2–4 compatible attachment operands under one parent weapon; incompatible comparison blocked clearly; no fabricated winner/composite score; saved comparison create/reload/delete for signed-in users.

## Integration and hardening
Bidirectional navigation among Player, Match, Weapon, Attachment, Dense Statistics, Account/persistence; keyboard critical journeys; visible focus; 200% zoom; long names; canonical viewports/themes; reduced motion; semantic/axe review; no clipping/overflow; anti-generic manual review.

## Exit gate
All remaining feature/integration/accessibility rows are COMPLETE. P28 still does not authorize production.

**Result 2026-09-26:** P28-R01..R06 accepted. ACC-18, DEN-06, DEN-07, and JRN-07 reclassified COMPLETE from fresh journey evidence (E16). Matrix now 62 COMPLETE / 0 PARTIAL / 0 MISSING / 0 LEGACY / 0 UNASSESSED in development. Whole-product certification itself belongs to P29/P31.

---

## P22-04 evidence-derived repair backlog

This backlog is frozen from the P22 current-build audit. It does not authorize implementation during P22.

Each item below has a concrete matrix target and must leave fresh current-build evidence. A phase may close only after all rows assigned to that phase are reclassified COMPLETE.

### P23 repair items — unified product shell / identity

#### P23-R01 — Shared AppShell and Korean-first secondary surfaces

**Targets:** UX-06, UX-16

Work:
- move Account, Login, Signup, and Reset Password into the accepted shared product shell/navigation vocabulary;
- remove duplicated Korean/English headings and legacy English empty-state copy;
- normalize width/gutters/header/actions/fields/empty/error/destructive patterns against Home/Player/Dense;
- keep PUBG object-led near-black/yellow visual identity without turning Account/Auth into a generic SaaS settings dashboard.

Required evidence:
- 390/1024/1440 Dark/Light screenshots for all four secondary routes;
- keyboard/focus and reduced-motion checks;
- direct visual comparison showing no isolated legacy subsystem.

### P24 repair items — Search / Player Overview

#### P24-R01 — Player recent-performance visualization

**Targets:** PUB-10

Work:
- add an understandable recent-match placement/performance-change visualization to the Player primary experience;
- preserve bounded recent-match semantics and provide a non-visual accessible equivalent;
- keep Dense Statistics as the deeper layer rather than duplicating the dense table UI.

Required evidence:
- normal/sparse/partial Player browser states;
- chart + accessible equivalent;
- 390/1024/1440 Dark/Light and keyboard proof.

#### P24-R02 — Analytical Player hierarchy and obvious next actions

**Targets:** UX-07; contributes to UX-02 and JRN-01

Work:
- make current/ranked/lifetime performance, recent matches, weapon-analysis value, and next actions legible without prior service knowledge;
- make the recent-match affordance obviously lead toward Match Detail once P25 exists;
- retain direct mode tabs and direct Player → Weapon/Attachment entry.

Required evidence:
- anonymous Home → Search → Player journey;
- manual product-value review;
- normal/partial/stale/long-name screenshots.

### P25 repair items — Match as a first-class product layer

#### P25-R01 — Refresh-safe Match Detail route and navigation

**Targets:** PUB-07, JRN-04; primary repair for UX-02

Work:
- add the frozen shareable/refresh-safe Match Detail user state, preferably `/players/{platform}/{playerName}/matches/{matchId}`;
- change Recent Match items from local selected styling to actual navigation;
- consume the existing typed Match Detail query;
- preserve searched-player context, end time, placement, truthful evidence state, and player-relevant match metrics without exposing raw match IDs.

Required evidence:
- direct URL load, reload, browser back/forward, Player ↔ Match navigation;
- not-found/partial Match states;
- canonical responsive/theme screenshots.

#### P25-R02 — Match → used Weapon → Player analysis continuity

**Targets:** JRN-01; contributes to UX-02 and JRN-07

Work:
- expose weapons evidenced for the searched player in that Match;
- link a used weapon into the Player Weapon/Attachment analysis while carrying useful context;
- preserve return navigation to Match and Player.

Required evidence:
- full Search → Player → Match → used Weapon → Attachment → Match/Player browser journey;
- reload/back/forward safety.

### P26 repair items — Weapon / Attachment analytical continuity

#### P26-R01 — Context-preserving Weapon/Attachment primary analysis

**Targets:** contributes to UX-02, UX-07, JRN-01

Work:
- preserve the already-complete frozen weapon/attachment metric sets;
- accept context from Match without breaking the direct Player → Weapon → Attachment path;
- keep rich official weapon imagery dominant where verified, truthful unknown fallbacks, and progressive methodology;
- do not regress into KPI-card-grid primary IA.

Required evidence:
- direct Player → Weapon → Attachment and Match → Weapon → Attachment journeys;
- selected-object motion + reduced-motion equivalence;
- unknown/sparse/partial states.

### P27 repair items — Account / Auth / Persistence / Admin

#### P27-R01 — Controlled Google and Discord OAuth recertification

**Targets:** ACC-04, ACC-05

Work:
- add deterministic controlled browser proof for Google and Discord authorization initiation/callback boundaries equivalent in rigor to current Kakao evidence;
- verify no secret leakage and correct callback/origin handling.

Required evidence:
- current browser controlled flows for both providers;
- provider configuration unit proof remains GREEN.

#### P27-R02 — Explicit link/unlink user journey

**Targets:** ACC-07

Work:
- recertify explicit social linking from Account;
- wire/centralize final-authentication-method protection so UI and server policy agree;
- prove allowed unlink and blocked unsafe unlink without implicit linking.

Required evidence:
- authenticated link/unlink browser flow;
- negative final-method case;
- cross-provider state reload.

#### P27-R03 — Session lifecycle and explicit logout

**Targets:** ACC-08

Work:
- retain session list, revoke-one-other, and revoke-all-other behavior;
- add an explicit current-session logout/termination action;
- verify current session is not accidentally revoked through another-session controls.

Required evidence:
- real multi-session browser E2E;
- current-session logout and post-logout redirect/state.

#### P27-R04 — Complete normal-user TOTP enrollment / disable / login

**Targets:** ACC-09

Work:
- remove the literal `temporary-password` path;
- request real re-authentication/password confirmation where required;
- render/handle the enrollment TOTP URI/QR or equivalent secret setup state;
- perform real server disable rather than local-state-only disable;
- verify TOTP login.

Required evidence:
- enrollment → verification → logout → TOTP login → disable browser journey.

#### P27-R05 — Admin TOTP enforcement and usable admin security state

**Targets:** ACC-10

Work:
- preserve server mandatory-admin-TOTP policy;
- ensure an admin without TOTP is clearly blocked from admin actions and given a usable enrollment path;
- prove an admin with TOTP can reach permitted management actions.

Required evidence:
- negative admin-without-TOTP and positive admin-with-TOTP browser cases.

#### P27-R06 — Backup-code lifecycle

**Targets:** ACC-11

Work:
- route recovery-code input to Better Auth backup-code verification rather than always `verifyTotp`;
- provide generation display and safe rotation/regeneration behavior;
- keep one-time semantics.

Required evidence:
- generate → logout → login with backup code → used code rejected → rotation/regeneration proof.

#### P27-R07 — Transactional user account deletion + app-persistence cleanup

**Targets:** ACC-12, ACC-19

Work:
- make the real Account deletion journey remove Better Auth identity and all app-owned persistence;
- connect the auth deletion lifecycle to the app cleanup boundary through a registered production cleanup hook or another explicitly owned transactional/idempotent mechanism;
- cover credential and OAuth-only account confirmation requirements.

Required evidence:
- browser deletion with pre-created favorites/history/default/saved comparison;
- post-delete auth failure;
- database/API proof that app-owned records are gone;
- repeated cleanup remains idempotent.

#### P27-R08 — User/admin management surface without impersonation

**Targets:** ACC-13; contributes to JRN-07

Work:
- add the frozen restricted admin user/role management surface using Better Auth admin APIs;
- support only approved list/role/security actions;
- keep impersonation prohibited at UI and route boundaries.

Required evidence:
- admin/non-admin authorization browser matrix;
- user listing and approved role/security action;
- impersonation remains HTTP 403 and has no UI affordance.

#### P27-R09 — Theme persistence and public-product reflection

**Targets:** ACC-17, JRN-06

Work:
- prove and, if needed, repair system/light/dark preference mutation, reload persistence, new-navigation persistence, and Home/Player/Statistics/Account/Auth reflection;
- integrate with the P23 shared shell without a flash or split theme state.

Required evidence:
- change theme → reload → navigate across product routes;
- fresh browser context/re-login persistence where contractually expected;
- Dark/Light screenshots.

#### P27-R10 — Saved-recipe account integration

**Targets:** contributes to ACC-18

Work:
- keep owner-scoped saved-comparison persistence and account cleanup;
- expose saved recipes coherently from the unified Account/Statistics product context;
- defer actual comparison-selection restore mechanics to P28-R03.

Required evidence:
- authenticated persistence/isolation suite stays GREEN after P23/P27 shell changes.

### P28 repair items — Dense / Comparison / integration / gates

#### P28-R01 — Attachment comparison browser recertification

**Targets:** DEN-06

Work:
- add current browser coverage for 2–4 attachment operands constrained to one parent weapon;
- prove switching parent weapon clears/inhibits incompatible attachment selections truthfully.

Required evidence:
- positive attachment-comparison E2E with selected parent weapon.

#### P28-R02 — Incompatible comparison negative browser proof

**Targets:** DEN-07

Work:
- add current negative browser cases for mixed kinds, wrong parent weapon, max operands, and metric-version mismatch where deterministically representable;
- show human-facing rejection without developer version leakage.

Required evidence:
- negative E2E for every supported incompatibility reason.

#### P28-R03 — Saved comparison reopen / apply

**Targets:** ACC-18

Work:
- add an explicit Open/Apply action for a saved recipe;
- restore the correct Player, comparison kind, parent weapon when applicable, and item selections;
- handle stale/missing recipe operands truthfully rather than silently fabricating replacements.

Required evidence:
- save → reload/re-login → open/apply → comparison matrix restored;
- stale operand recovery;
- delete remains GREEN.

#### P28-R04 — Replace stale Phase 5 / Phase 7 browser contracts

**Targets:** verification support for PUB-01, PUB-11, UX-08, UX-09, DEN-05, DEN-06, DEN-07

Work:
- update legacy browser specs to current human-facing copy and progressive-disclosure semantics;
- add current mandatory Auth env setup to old harnesses;
- never reintroduce raw `partial`, parser/metric version copy, or `PLAYER_NOT_FOUND` display solely to satisfy stale tests.

Required evidence:
- migrated browser suites pass against the same current production-build semantics.

#### P28-R05 — Cross-surface backend-only capability invariant

**Targets:** JRN-07

Work:
- rerun route/API/component cross-inventory after P25 and P27;
- fail the gate if any frozen product requirement still exists only as backend/API/client code without a reachable accepted UI;
- explicitly include Match Detail and admin-management checks.

Required evidence:
- automated/static route-to-capability inventory plus complete browser navigation proof for every frozen user-facing capability.

#### P28-R06 — Whole-product anti-generic and integration review

**Targets:** UX-16; final integration support for UX-02, UX-07, JRN-01, JRN-06

Work:
- review the assembled P23–P28 product rather than isolated pages;
- verify Player/Match/Weapon/Attachment/Dense/Account/Auth share one visual/interaction language while preserving the low-density primary / dense-secondary distinction;
- rerun keyboard, 200% reflow, reduced motion, long names, sparse/partial/stale/error/unknown states.

Required evidence:
- complete development visual/journey matrix suitable as direct input to P29.

### P22-04 row-to-repair mapping

| Matrix row | P22 status | Primary repair item | Required result before row may become COMPLETE |
|---|---|---|---|
| PUB-07 | MISSING | P25-R01 | reachable refresh-safe Match Detail |
| PUB-10 | PARTIAL | P24-R01 | Player recent-performance visualization + accessible equivalent |
| ACC-04 | PARTIAL | P27-R01 | controlled Google browser flow |
| ACC-05 | PARTIAL | P27-R01 | controlled Discord browser flow |
| ACC-07 | PARTIAL | P27-R02 | explicit link/unlink including negative guard |
| ACC-08 | PARTIAL | P27-R03 | multi-session revoke + explicit logout |
| ACC-09 | PARTIAL | P27-R04 | real user TOTP enrollment/login/disable |
| ACC-10 | PARTIAL | P27-R05 | admin TOTP negative/positive journey |
| ACC-11 | PARTIAL | P27-R06 | backup-code use + one-time/rotation proof |
| ACC-12 | PARTIAL | P27-R07 | real account deletion includes app cleanup |
| ACC-13 | MISSING | P27-R08 | restricted admin user/role UI exists and impersonation remains blocked |
| ACC-17 | PARTIAL | P27-R09 | theme change/reload/cross-route persistence |
| ACC-18 | PARTIAL | P28-R03 | saved recipe can reopen/apply after reload/re-login |
| ACC-19 | PARTIAL | P27-R07 | auth deletion invokes complete idempotent app cleanup |
| UX-02 | PARTIAL | P25-R01 + P25-R02 + P26-R01 | first-class Player → Match → Weapon → Attachment hierarchy |
| UX-06 | LEGACY | P23-R01 | Account/Auth use the accepted product shell/visual language |
| UX-07 | PARTIAL | P24-R02 + P26-R01 | Player clearly communicates analytical differentiation |
| UX-16 | PARTIAL | P23-R01 + P28-R06 | no legacy/generic subsystem remains in assembled product |
| DEN-06 | PARTIAL | P28-R01 | same-parent attachment comparison browser proof |
| DEN-07 | PARTIAL | P28-R02 | incompatible comparison blocked in browser |
| JRN-01 | PARTIAL | P25-R02 + P26-R01 | complete Search → Player → Match → Weapon → Attachment journey |
| JRN-04 | MISSING | P25-R01 | Match ↔ Player context survives back/forward/reload |
| JRN-06 | PARTIAL | P27-R09 | favorite/default/theme persistence reflected across public product |
| JRN-07 | PARTIAL | P28-R05 | no frozen user capability remains backend/API-only |

**Coverage rule:** this table must contain exactly the current non-COMPLETE matrix set. Any later P22/P23 finding that changes the set requires this mapping and the matrix to be updated together.

---

# Phase 29 — Whole-Product Completeness Gate in Development / Local Parity

**Purpose:** prove the entire original product, not a selected regression subset.
**New feature implementation:** prohibited except evidence-backed corrections followed by complete rerun.

## Required anonymous journeys
1. Home → Search → Player.
2. Player → current/ranked/lifetime mode switching.
3. Player → Recent Match → Match Detail.
4. Match → used Weapon → Attachment analysis.
5. Player → Weapon → Attachment without Match first.
6. Player → Dense Statistics → comparison → back.
7. partial/stale/not-found/rate-limit recovery where deterministically testable.

## Required authenticated journeys
8. signup/verification/signin/reset.
9. Google/Discord/Kakao controlled flow evidence.
10. favorite add/remove.
11. recent-search persistence/clear.
12. default-player set/clear.
13. theme persistence.
14. saved comparison create/reload/delete.
15. sessions/revoke.
16. TOTP + backup codes.
17. explicit link/unlink guard.
18. account deletion cleanup.
19. admin restrictions + mandatory-admin-TOTP behavior.

## Visual matrix for every major route
390 Dark/Light, 1024 Dark/Light, 1440 Dark/Light, plus applicable 200% zoom, keyboard-only, long identity, sparse/normal/dense, partial, stale/error, and unknown item.

## Hard gate
P29 is GREEN only when every matrix row is COMPLETE; there are zero MISSING/PARTIAL/LEGACY/UNASSESSED rows; every required journey passes; all required visual states have evidence; contract/security/data/ops remain GREEN; Local Parity uses exact candidate source; and independent manual visual review confirms the PUBG object hierarchy remains obvious without relying on the logo.

**If any row is not COMPLETE, P30 is forbidden.**

---

# Phase 30 — Immutable Production Promotion

**Purpose:** deploy the exact P29-complete candidate safely.

Repeat the established immutable release discipline: exact Git-SHA ARM64 Web/Backend artifacts, security binding, same-source native parity artifact, fresh production baseline, fresh OCI backup + isolated restore, immutable rollback target, application-only activation unless a separately approved migration exists, PostgreSQL/Redis preservation, post-activation health/auth/product smoke, and rollback/forward proof.

## Critical rule
P30 success means only `DEPLOYED — P31 LIVE PRODUCT CERTIFICATION REQUIRED`. P30 may not set terminal product status.

---

# Phase 31 — Independent Live Whole-Product Certification

**Purpose:** final independent validation against the real production origin.

## Required method
- start from the frozen P29 matrix, not a reduced production checklist;
- rerun every production-safe row;
- use controlled/synthetic authenticated accounts where needed;
- verify public routes with real PUBG data shapes;
- rerun the full 390/1024/1440 Dark/Light major-route screenshots;
- rerun reduced-motion, keyboard, 200% zoom, long-name, sparse/normal/dense, and applicable partial/stale/error states;
- rerun Player → Match → Weapon → Attachment;
- rerun Dense/comparison/saved-comparison;
- rerun Account/Auth/Persistence;
- verify production image identity, data/volume preservation, backup timers, public smoke, security, and rollback proof.

## Final gate
P31 may mark PUBG Insight **FINAL / PRODUCT-COMPLETE / TERMINAL** only when all P29 rows remain COMPLETE in production, no production-only MISSING/PARTIAL/LEGACY exists, no required route is absent, no original PRODUCT requirement exists only in backend/API without an accepted user-facing flow, full production screenshot/journey evidence is archived, terminal docs/handoff/checkpoint agree, and `CHECKPOINT_MATCH` passes.

Any failure keeps P31 RED and reopens corrective work. A selected smoke rerun cannot waive it.

---

## 4. Requirement ownership map

| Frozen product area | Owning recovery phase | Final recertification |
|---|---|---|
| Whole-surface inventory/current truth | P22 | P29, P31 |
| Shell/navigation/copy/visual identity | P23 | P29, P31 |
| Search + Player + season/ranked/lifetime | P24 | P29, P31 |
| Recent Matches + Match Detail | P25 | P29, P31 |
| Weapon + Attachment primary analytics | P26 | P29, P31 |
| Account/Auth/Persistence/Admin | P27 | P29, P31 |
| Dense Statistics + Comparison + integration/a11y | P28 | P29, P31 |
| Entire development product completeness | P29 | prerequisite for P30 |
| Immutable production deployment | P30 | never terminal |
| Entire live product completeness | P31 | only terminal authority |

## 5. Allowed status language

Before P29: `phase-scoped implementation GREEN`, `route-specific regression GREEN`, or `technical release gate GREEN`.

After P29 but before P31: `development candidate product-complete`, `P29 whole-product gate GREEN`; after P30: `P29-complete candidate deployed; P31 pending`.

Only after P31: `PUBG Insight final product complete`, `all recovery phases complete`, or `terminal product acceptance`.

This wording is part of the acceptance contract.
