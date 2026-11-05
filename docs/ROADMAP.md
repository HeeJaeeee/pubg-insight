# PUBG Insight Development Roadmap

**현재 문서 기준:** 2026-11-05. 개발은 `.agent/task.yaml`과 `.agent/workplan.json`의 작업 계약으로 진행한다. v2는 2026-10-08부터 루트 경로에서 운영한다. P29–P31의 옛 인증 경로는 v2 전환으로 대체됐으며, 당시 62행 완료를 현재 제품 전체 인증으로 재사용하지 않는다.

현재 운영은 웹 `35db219`, API/워커 `41d493e`, Alembic `20261101_0010`이다. 이번 문서 감사와 push는 별도 작업이고 배포가 아니다. [현재 구현·검증 상태](CURRENT_STATUS.md), [전체 변경 이력](CHANGELOG.md), [문서별 성격](DOCUMENTATION_INDEX.md)을 우선한다.

## 현재 작업과 보류 범위

- 진행 원천: `.agent/task.yaml` / `.agent/workplan.json`. 문서 동기화와 push는 사용자 2026-11-05 요청으로 진행한다.
- 완료된 후속 제품 작업: 루트 경로 v2, 비교/저장 비교, 브랜드·SEO, 리플레이 공간 파서 v3, 홈 3개 시연, 패치노트 수집·검토·배지, 맵 분포, 회원 보관·랭크 이력·패치 알림, 공유 카드, 무기 랭킹, 라이트 테마, 원천 오류 상태, 튜토리얼, 한글 Neo/기존 영문 분리.
- 남은 검증: `light-mode / lm-verify`의 실제 로그인 전용 화면과 실기기. 기존 공개 경로 검사와 11월 5일 36개 실사이트 글꼴 화면 검사를 넘어 전체 완료로 확대하지 않는다.
- 외부 시점 대기: `patch-notes-followups`의 다음 무기 패치 전후 사용량 관측.
- 조사만 완료: 3D/2D 모딩 가능성. 별도 제품 구현으로 간주하지 않는다.
- 환경 제한: 로컬 `doctor` 9 PASS / 5 FAIL. 고정 버전·Docker·프로토콜 바이트 차이를 문서로 기록하며 검사 완화를 하지 않는다.

## 아래 단계 기록의 성격

아래 P0–P31 내용은 **2026년 9월 개발·승격 계획 및 당시 결과**다. 그 안의 “현재 P21”, 롤백 SHA, DB 0004, ACTIVE/PLANNED와 미완료 체크박스는 당시 시점의 기록으로 보존한다. 오늘의 운영 상태나 자동 실행할 다음 작업으로 해석하지 않는다. 기록 이전 Git 객체·로컬 증거가 복구 체크아웃에 없을 수 있으며, 원래 검증 결과를 다시 통과시켰다고 주장하지 않는다.

---

## 1. Roadmap rule

Phase 16 closes the approved **PUBG Insight UI/UX rearchitecture implementation task**. It does **not** by itself promote a new production release.

The accepted production runtime is now Phase 21 at source SHA `461f79807b93d3a3bb5a908df35a46e397c130d6`, with Phase 19 `3c337b68bc361bd69f89ae0b5e8cc3d494292d68` as the immediate known-good rollback target. PostgreSQL/Redis identities and named volumes remained unchanged through the P21 -> P19 -> P21 application-only rollback/forward drill and the additive app Alembic head remains `20260922_0004`.

Phase 20's accepted user-facing simplification, direct-mode interaction, progressive-disclosure, rich-weapon completeness, and responsive/motion repair is therefore live in production through P21. The release proved real-origin 390/1024/1440 Dark/Light acceptance, reduced-motion final-state equivalence, same-origin rich imagery, exact P21 -> P19 -> P21 application-only rollback/forward restoration, public health/product acceptance, and preserved authoritative state without database downgrade/reset/restore.

Further work remains task-contract driven. Deferred B/C items are not automatically started.

Future phases must remain evidence-driven. They may not silently add product semantics, analytics formulas, providers, dependencies, migrations, or architecture.

## 2. Progress to date

| Phase | State | Outcome |
|---|---|---|
| P0 | DONE | Specification, repository, toolchain, Local Fast/Parity bootstrap |
| P1 | DONE | Architecture/data/API ownership and metric freeze |
| P2 | DONE | PUBG-specific UI/motion foundation and canonical visual gates |
| P3 | DONE | Better Auth, OAuth, JWT/JWKS, TOTP, abuse/Turnstile, account UI |
| P4 | DONE | Secure PUBG client, normalization, PostgreSQL persistence, Redis/RQ ingestion |
| P5 | DONE | Player -> Match -> Weapon -> Attachment production vertical slice |
| P6 | DONE | Account persistence, favorites/history/default player/theme, expanded core states |
| P7 | DONE | Dense statistics, compatible comparison, saved comparison |
| P8 | DONE | Responsive, accessibility, motion, Web Vitals hardening |
| P9 | DONE | Security ops, backup/restore, observability, capacity, rollback/release gates |
| P10 | DONE | Real OCI production deployment, providers, TLS, backup, real rollback proof |
| P11 | DONE | Full PRD/E2E/visual/security/recovery acceptance and corrective source changes |
| P12 | DONE | Immutable ARM64 production promotion, Season/Ranked/Lifetime release, theme/Turnstile hotfix, preservation and rollback proof |
| P13 | DONE | Real-production data coverage, serving hotfix, and explicitly waived time-only observations |
| **P14** | **DONE** | **Official PUBG item/asset drift coverage and immutable production maintenance release** |
| P15-A | DONE | Kakao direct OAuth production release and rollback proof |
| **P15-P** | **DONE** | **PostgreSQL-first serving cache, bounded SWR refresh, browser/API/asset cache optimization, production performance release** |
| **P16** | **DONE** | **Player-first IA rebuild, baseline-stat prominence, rich official weapon imagery, progressive loading, and Dense Statistics separation accepted in the development checkout** |
| **P17** | **DONE** | **Immutable production promotion of the accepted P16 checkout, real Phase 15-P rollback/forward proof, and terminal production acceptance** |
| **P18** | **DONE** | **Corrective anti-slop, image-led, object-continuity UI/UX rearchitecture accepted in the development checkout with perceptual/browser terminal evidence** |
| **P19** | **DONE** | **Immutable production promotion of the accepted P18 result, real-origin perceptual/motion acceptance, and P19 -> P17 -> P19 rollback proof** |
| **P20** | **DONE** | **User-facing simplification, direct mode selection, progressive disclosure, 64-item rich weapon coverage, and responsive/motion acceptance completed and promoted through P21** |
| **P21** | **DONE** | **Immutable production promotion of accepted P20; technically GREEN but not sufficient whole-product completion evidence** |
| **P22** | **DONE** | **Current-build whole-product audit complete: 62/62 rows classified (38 COMPLETE / 20 PARTIAL / 3 MISSING / 1 LEGACY / 0 UNASSESSED) and all 24 non-COMPLETE rows mapped to P23-P28 repair work** |
| **P23** | **DONE** | **P23-R01 complete: Account/Auth share AppShell, Korean-first copy and divider-led PUBG product language; UX-06/UX-16 reclassified COMPLETE with 8/8 browser acceptance** |
| **P24** | **DONE** | **P24-R01 complete: Player recent-performance visualization + accessible equivalent; P24-owned analytical hierarchy/next actions browser-accepted; PUB-10 reclassified COMPLETE while UX-07 truthfully remains PARTIAL pending P26-R01** |
| **P25** | **DONE** | **Refresh-safe Match Detail, Recent Match navigation, searched-player truthful states, used-Weapon -> existing Player analysis continuity, and 13/13 production-build browser acceptance** |
| **P26** | **DONE** | **Context-preserving Weapon/Attachment primary analysis complete; UX-02/UX-07/JRN-01 reclassified COMPLETE with 12/12 production-build browser acceptance** |
| **P27** | **DONE** | **Account/Auth/Persistence/Admin recovery complete: OAuth recertification, link/unlink safety, session lifecycle, user/admin TOTP, backup codes, deletion cleanup, admin management, theme persistence, saved-recipe integration; 12 rows reclassified COMPLETE with fresh journey evidence, no production mutation** |
| **P28** | **DONE** | **Dense/Comparison/Integration complete: attachment comparison, negative proof, saved restore/apply, stale-contract migration, cross-surface inventory, integration review; final 4 rows reclassified COMPLETE (62/62 in development), no production mutation** |
| **P29** | **ACTIVE** | **Whole-product completeness certification in development/Local Parity; all matrix rows must be COMPLETE** |
| **P30** | **PLANNED** | **Immutable production promotion only; cannot declare final/terminal product** |
| **P31** | **PLANNED / FINAL GATE** | **Independent live whole-product certification; only phase allowed to declare FINAL / PRODUCT-COMPLETE / TERMINAL** |
| P15 | CONDITIONAL | Further explicit product/dependency expansion only |

## 3. Phase 12 — P11 Accepted Changes Production Release

**Status: DONE — accepted production runtime `3a803822ea6a33615d88df134a72f4ea55bd8b97`.**

### Goal

Create a new real Git-SHA release from the Phase 11 accepted worktree, build immutable Web/Backend artifacts, validate them through the frozen release gates, safely deploy them over the existing Phase 10 production release, and prove the newly accepted Season/Ranked/Lifetime and recent-match-distribution behavior in production.

### Non-goals

Phase 12 does **not**:

- invent new analytics;
- add a new endpoint family;
- change metric/parser semantics;
- add migrations unless fresh evidence proves one is unavoidable and a new Exception is approved;
- change dependencies/lockfiles by default;
- change auth ownership;
- change production topology;
- enable Kakao without its external prerequisites;
- implement cross-player comparison;
- upgrade TypeScript merely because a newer major exists.

### P12-00 — Issuance and release baseline

- [ ] Re-read the Phase 11 terminal checkpoint/evidence.
- [ ] Confirm HEAD is still the Phase 10 docs commit and Phase 11 accepted source is intentionally uncommitted.
- [ ] Enumerate every modified/untracked Phase 11 path.
- [ ] Classify paths into:
  - release source;
  - generated contract artifacts;
  - accepted docs/evidence;
  - pre-existing/generated local artifacts that must **not** be committed.
- [ ] Confirm protected paths remain unchanged:
  - dependency manifests/lockfiles;
  - Alembic version scripts;
  - deterministic PUBG fixtures;
  - canonical visual goldens.
- [ ] Update stale repository-facing phase status such as README.
- [ ] Require `CHECKPOINT_MATCH`.

### P12-01 — P11 source diff review and Git release identity

- [ ] Review the complete Phase 11 source diff, not only filenames.
- [ ] Verify ADR 0002 scope remains bounded to the three existing summary routes.
- [ ] Verify recent-match distribution uses existing accepted match data.
- [ ] Re-run:
  - contract drift;
  - product tests;
  - backend summary tests;
  - typecheck;
  - `git diff --check`.
- [ ] Ensure these local/generated artifacts are excluded from the release commit:
  - `.ai-bridge/`;
  - `apps/web/tsconfig.tsbuildinfo`;
  - `nul`;
  - volatile runtime output.
- [ ] Create a dedicated Git commit containing the accepted Phase 11 source/contracts/docs/evidence required for continuation.
- [ ] Record the new full candidate Git SHA.
- [ ] Prove working-tree release source matches the committed candidate before image build.
- [ ] Checkpoint.

### P12-02 — Immutable candidate artifacts

- [ ] Build Web image tagged with the new full Git SHA.
- [ ] Build Backend/API/Worker image tagged with the same full Git SHA.
- [ ] Record immutable local image IDs/digests.
- [ ] Verify API and Worker use the same Backend image.
- [ ] Run exact-candidate Trivy repository and runtime-image security scans.
- [ ] Require zero **unreviewed** HIGH/CRITICAL findings.
- [ ] Run frozen install and production build verification.
- [ ] Establish current Phase 10 production candidate as the P12 known-good rollback target.
- [ ] Checkpoint.

### P12-03 — Local Fast / Local Parity release candidate

- [ ] Apply no schema migration unless a fresh approved migration exists.
- [ ] Run contract/auth/data/ingestion gates.
- [ ] Run Phase 5/6/7/8 browser suites.
- [ ] Run full canonical visual suite without updating goldens.
- [ ] Run security-ops, observability, capacity.
- [ ] Build/start Local Parity using the new P12 candidate images.
- [ ] Verify private PostgreSQL/Redis/RQ topology.
- [ ] Verify Apache route ownership.
- [ ] Verify Season/Ranked/Lifetime typed responses in Local Parity.
- [ ] Verify recent-match distribution in real page rendering.
- [ ] Run `release-check` against the new candidate identity.
- [ ] Checkpoint.

### P12-04 — Pre-deploy production safety boundary

- [ ] Read-only inventory current production:
  - Web/API/worker image IDs;
  - PostgreSQL/Redis volume identities;
  - table-count manifest;
  - Alembic head;
  - backup timers;
  - public health/JWKS/product smoke.
- [ ] Confirm current production is still the accepted Phase 10 candidate.
- [ ] Create or select a fresh verified pre-deploy PostgreSQL backup according to the runbook.
- [ ] Verify backup checksum/metadata and private Object Storage destination.
- [ ] Confirm no DB migration is expected for P12.
- [ ] Freeze rollback target = Phase 10 accepted candidate.
- [ ] Freeze exact deployment commands before mutation.
- [ ] Checkpoint before production mutation.

### P12-05 — Production deployment

- [ ] Transfer/pull exact P12 SHA-bound images to OCI.
- [ ] Verify transferred image IDs before activation.
- [ ] Update only Web/API/Worker candidate artifact identity.
- [ ] Preserve PostgreSQL and Redis named volumes.
- [ ] Do not reset, truncate, restore-over, or downgrade the active DB.
- [ ] Run only accepted forward/no-op migration command if required by the runbook.
- [ ] Start/restart application containers in the bounded release order.
- [ ] Verify container health before public acceptance.
- [ ] Record non-sensitive release evidence.

### P12-06 — Production functional acceptance

Infrastructure:

- [ ] HTTPS root 200.
- [ ] liveness 200.
- [ ] readiness 200.
- [ ] JWKS 200.
- [ ] HTTP -> HTTPS canonical redirect.
- [ ] `www` -> canonical root.
- [ ] PostgreSQL healthy/private.
- [ ] Redis healthy/private.
- [ ] Worker registered/healthy.

Existing product regression:

- [ ] Player search.
- [ ] recent matches.
- [ ] match detail.
- [ ] weapon analytics.
- [ ] attachment analytics.
- [ ] dense statistics.
- [ ] comparison.
- [ ] auth/JWT boundary.

New P11 behavior:

- [ ] `/seasons/current` returns typed Season summary, not `NotImplementedEnvelope`.
- [ ] current alias resolves to an actual upstream season ID.
- [ ] Ranked summary returns truthful typed data or truthful sparse/null state.
- [ ] Lifetime summary returns truthful typed data or truthful sparse/null state.
- [ ] missing upstream values remain null rather than fabricated zero.
- [ ] recent-match placement distribution renders from actual recent match data.
- [ ] distribution and trend remain visually distinct.
- [ ] failures in Season/Ranked/Lifetime do not break the primary player experience.

Provider regression:

- [ ] Google configuration still valid.
- [ ] Discord configuration still valid.
- [ ] Resend adapter/config still valid.
- [ ] Turnstile production mode still valid.
- [ ] PUBG upstream access still valid.
- [ ] no production secret appears in logs/evidence.

### P12-07 — Data preservation and rollback proof

- [ ] Capture post-deploy authoritative manifest.
- [ ] Prove the manifest equals pre-deploy authoritative state except for explicitly expected runtime-owned values.
- [ ] Verify PostgreSQL/Redis named volumes are unchanged.
- [ ] Verify Alembic head is unchanged unless an approved migration was explicitly introduced.
- [ ] Create a new P12 rollback proof bound to:
  - P12 candidate Git SHA;
  - Phase 10 known-good Git SHA.
- [ ] If the release contract requires a live rollback drill:
  - switch only Web/API/Worker to Phase 10;
  - preserve DB/Redis volumes;
  - run health/JWKS/primary-product smoke;
  - prove authoritative manifest equality;
  - restore P12 candidate;
  - rerun all required smoke.
- [ ] If a live rollback drill is not required, document why machine-readable rollback proof is sufficient.
- [ ] Checkpoint.

### P12-08 — Post-deploy documentation and terminal acceptance

- [ ] Update ENVIRONMENT with the new live candidate identity.
- [ ] Update RELEASE_RUNBOOK rollback anchors.
- [ ] Update README current phase/status.
- [ ] Update security/recovery evidence with non-sensitive identities only.
- [ ] Run final full release matrix.
- [ ] Run final secret/PII scan.
- [ ] Write Phase 12 final acceptance evidence.
- [ ] Mark all P12 tasks DONE.
- [ ] Null current task/step pointers.
- [ ] Require terminal `CHECKPOINT_MATCH`.

## 4. Phase 13 — Real-production Data Coverage and Stabilization

**Trigger:** P12 has deployed successfully and reached terminal acceptance.

### Goal

Prove that the newly deployed summaries and existing analytics behave correctly against real, naturally varying PUBG production data rather than only deterministic fixtures.

### Checklist

#### P13-01 real-data matrix freeze

- [ ] Define a non-PII-safe test matrix of public PUBG identities/data shapes without storing unnecessary real-user data in evidence.
- [ ] Cover:
  - ranked player;
  - unranked player;
  - sparse recent history;
  - fewer than 32 eligible matches;
  - current season;
  - lifetime;
  - multiple supported game modes;
  - partial/missing upstream statistics;
  - upstream not-found;
  - rate-limited/transient upstream failure.
- [ ] Define which responses may be recorded as redacted structural evidence only.

#### P13-02 real upstream semantics

- [ ] Verify current-season resolution after an actual season turnover if available.
- [ ] Verify ranked/unranked behavior does not fabricate stats.
- [ ] Verify Lifetime sparse/null behavior.
- [ ] Verify unknown upstream game-mode/stat fields fail safely or are ignored per contract.
- [ ] Verify no raw upstream payload leaks into UI/API contract.

#### P13-03 production ingestion/runtime

- [ ] Inspect RQ queue/failed registry.
- [ ] Inspect Redis rate-limit state behavior.
- [ ] Inspect ingestion issues for unknown IDs/partial telemetry.
- [ ] Verify idempotent repeated player ingestion.
- [ ] Verify no uncontrolled queue fanout beyond the frozen recent-match bound.
- [ ] Verify database growth remains within expected normalized-data model.

#### P13-04 post-release observation checkpoints

- [ ] Immediate post-release review.
- [ ] +24h review:
  - health/readiness;
  - application/security logs;
  - RQ failures;
  - PUBG rate-limit errors;
  - auth/provider failures;
  - backup result.
- [ ] +7d review:
  - same operational matrix;
  - capacity trend;
  - unknown item/game-mode incidence;
  - backup retention state;
  - real Web Vitals sampling if available.
- [ ] Any discovered defect must enter the ledger before correction.

#### P13-05 stabilization acceptance

- [ ] Fix only evidence-backed production defects.
- [ ] Re-run affected deterministic gate.
- [ ] Re-run affected production read-only/bounded smoke.
- [ ] Re-run security/secret review if auth/provider/logging changed.
- [ ] Terminal evidence + `CHECKPOINT_MATCH`.

## 5. Phase 14 — PUBG Upstream Drift and Data-Coverage Maintenance

**Trigger:** P13 implementation/stabilization evidence is accepted and remaining time-based waiting observations are explicitly waived, or official PUBG API/assets change materially.

### Goal

Keep the service accurate as PUBG changes seasons, API schemas, telemetry fields, weapons, attachments, and assets without silently changing metric meaning.

**Status:** DONE — accepted production runtime `dd0f7ed372c37cd808f0ead878df0fe145092c65`; immediate rollback target `d262fc977238abba45974bbacfafe2f6275611d4`.

### Checklist

- [x] Re-check pinned official PUBG API documentation SHAs.
- [x] Re-check official PUBG asset registry.
- [x] Inventory UNKNOWN weapon/attachment IDs seen in production.
- [x] Classify mapping-only additions versus semantic changes.
- [x] Mapping-only update:
  - preserve parser/metric version;
  - add source evidence;
  - add deterministic coverage where required.
- [x] Semantic-change decision gate: no semantic drift was identified, so no ADR/version increment was triggered.
- [x] Verify season/game-mode vocabulary drift.
- [x] Verify telemetry duplicate/partial/unknown rules still hold.
- [x] Re-run data/ingestion/product/dense-statistics gates.
- [x] Re-run official asset/aspect-ratio visual checks.
- [x] Produce maintenance release only after normal release gate.

## 6. Phase 15 — Conditional Expansion Gate

**Trigger:** explicit user approval of one or more deferred items.

Phase 15 is **not automatically executable**. It first freezes a new product/data contract.

### Conditional backlog A — Kakao OAuth — DONE

Accepted 2026-09-22 KST:

- [x] Kakao Biz App proven;
- [x] required `account_email` scope approved;
- [x] production redirect URI confirmed;
- [x] privacy/provider requirements satisfied;
- [x] fail-closed Better Auth generic OAuth integration;
- [x] same explicit-linking/no-implicit-same-email/session/security invariants as Google/Discord;
- [x] real production direct login/consent/callback proof;
- [x] exact security, Local Parity, capacity, backup, rollback and `60/60` release gates.

### Conditional backlog P — Serving cache and UX performance — DONE

Accepted 2026-09-22 KST:

- [x] PostgreSQL-first normalized current-season/season/ranked/lifetime serving cache;
- [x] fresh cache hits perform zero PUBG upstream requests;
- [x] stale-while-revalidate returns cached data first and deduplicates refresh;
- [x] bounded player discovery refresh and cache-miss fill;
- [x] public HTTP cache policy with auth/session/PII no-store preserved;
- [x] TanStack stale/gc/refocus/reconnect policy optimized while pending/partial polling remains bounded;
- [x] official item assets remain local and revisioned with immutable browser caching;
- [x] additive Alembic head `20260922_0004` accepted without reset/downgrade;
- [x] exact ARM64 runtime `b4b5bcf3d9132890c04978c81ed6eef1dd69a974` deployed;
- [x] controlled rollback to P15A and forward restore validated with preserved PostgreSQL/Redis volumes;
- [x] repeat-route latency materially improved versus the P15A baseline.

### Conditional backlog B — Cross-player comparison

Currently deferred because the existing metric contract does not define cross-player normalization/equivalence.

Before implementation:

- [ ] define which player populations/windows are comparable;
- [ ] define normalization semantics;
- [ ] define sparse/partial data behavior;
- [ ] prohibit unsupported winner/ranking claims;
- [ ] decide whether metric-definition version changes;
- [ ] obtain explicit product/data-contract approval.

### Conditional backlog C — TypeScript 6

May start only as a dependency-maintenance task:

- [ ] verify Next.js/Better Auth/Astryx/Motion compatibility;
- [ ] run frozen install/build/typecheck;
- [ ] compare generated OpenAPI TypeScript behavior;
- [ ] update dependency baseline/ADR if accepted;
- [ ] no product behavior change bundled into the upgrade.

## 7. Phase 16 — PUBG Insight Information Architecture and Visual Rebuild

**Status: DONE — implementation accepted and subsequently promoted to production by Phase 17; P18 now corrects the perceptual/visual hierarchy that P16 acceptance gates failed to reject.**

### Product direction recovered and frozen

- Player -> Match -> Weapon -> Attachment remains the primary exploration path.
- Familiar baseline stats must be readable before advanced telemetry detail.
- Dense Statistics remains a deliberate secondary layer rather than competing above the fold.
- Official PUBG subject imagery is used where available; runtime hotlinking and fabricated/AI substitute item imagery remain forbidden.
- Attachment/weapon observations remain descriptive telemetry evidence, not causal recommendations.

### Implemented

- [x] Rebuilt the landing/search hierarchy around immediate player lookup and the product's telemetry differentiation.
- [x] Added a reusable global/player AppShell with clear Overview / Recent Matches / Weapon Insight / Detailed Statistics navigation.
- [x] Promoted current rank, RP, season/lifetime, K/D, win rate, Top-10 rate, average damage and recent-form context ahead of weapon telemetry.
- [x] Unified recent-match rendering and restored explicit time/placement context.
- [x] Materialized 37 richer current official PUBG.com weapon renders locally with URL/byte/SHA-256 provenance while retaining the pinned `pubg/api-assets` identity fallback.
- [x] Added the real telemetry alias `Item_Weapon_M416_C` so live/fixture M416 data resolves to the truthful M416 identity/render instead of UNKNOWN.
- [x] Removed the Season -> Ranked serial waterfall and kept season/ranked/lifetime requests independent.
- [x] Changed Dense Statistics from whole-route blocking to immediate shell + stable skeleton + progressive body rendering.
- [x] Added below-fold dense rendering deferral and lazy rich weapon rendering without changing P15P query-cache semantics.
- [x] Preserved compact labeled Default Player / Favorites / Recent Search utilities on the landing page.
- [x] Removed the duplicate body Detailed Statistics entry while retaining one shared-nav entry and an explicit return path to the primary analysis.

### Fresh acceptance

- [x] official rich asset SHA/provenance: 37/37;
- [x] final product Vitest: 141/141, including the real `Item_Weapon_M416_C` telemetry alias coverage;
- [x] TypeScript typecheck and production Next.js build: PASS;
- [x] Phase 5 backend vertical slice 4/4 and browser vertical slice 3/3 in their owner-correct deterministic environments;
- [x] Phase 6 core/account aggregate 7/7;
- [x] Phase 7 Dense Statistics aggregate 7/7;
- [x] Phase 8 hardening unit layer 140/140 and responsive visual 26/26;
- [x] security gate 7/7;
- [x] fresh production-build Phase 8 browser/Web Vitals 32/32;
- [x] canonical visual target 91 tests / 7 files, last run PASS with no golden update;
- [x] P16 browser acceptance: 6/6 scenarios and 18 Home/Player/Dense screenshots across 390/1024/1440 × Dark/Light.

### Performance evidence from the fresh P16 production build

- shared first-load JS gzip: 166.1 kB (budget <= 250 kB);
- Player route: TTFB 5.3 ms, FCP 80 ms, LCP 356 ms, CLS 0.0196;
- Dense Statistics: TTFB 4.4 ms, FCP 92 ms, LCP 284 ms, CLS 0.

### Production boundary

P16 was promoted by Phase 17 and is the current live P17 runtime. Subsequent live review showed that P16's DOM/asset-presence acceptance did not adequately verify perceptual hierarchy, canvas use, image dominance, empty-state geometry, or AI-default layout avoidance. Phase 18 is the corrective development phase; production remains P17 until Phase 19.

## 8. Phase 18 — Anti-Slop / Image-led Interaction Corrective Rearchitecture

**Status: DONE — development-checkout corrective work accepted; no production mutation occurred in P18.**

### Frozen conclusion

- PUBG Insight must look like PUBG data being inspected, not like a SaaS site describing a PUBG analytics product.
- Search and real PUBG objects carry the visual hierarchy; marketing copy is secondary and minimal.
- Player Overview exposes meaningful competitive state and at most 4–6 familiar values before telemetry detail.
- Repeated zero-value modes, giant empty rank panels, generic KPI/card walls, three-equal-feature strips, mixed-language primary CTAs, and ambient template motion are explicitly rejected.
- Weapon/attachment imagery is the signature visual surface, with object continuity and reduced-motion equivalence.
- Existing Dark/Light tokens, data contracts, auth/cache semantics, official asset provenance and accessibility/performance budgets remain unless fresh evidence explicitly changes them.

### Execution sequence

- [x] P18-00: live screenshot forensic analysis, historical contract recovery, fresh 2026-09-24 web research, and P18/P19 freeze.
- [x] P18-01: materialize anti-slop design contract and RED structural/perceptual geometry gates.
- [x] P18-02: replace Home marketing hero/three-column strip with Search/Object Canvas.
- [x] P18-03: rebuild Player Overview as TL;DR competitive state with bounded information density.
- [x] P18-04: recompose Player -> Match -> Weapon -> Attachment as the primary object flow.
- [x] P18-05: implement image-led shared-object/localized transitions through the project Motion boundary.
- [x] P18-06: harmonize Dense Statistics/shared shell without turning dense analysis into decorative motion.
- [x] P18-07: run perceptual geometry, responsive, a11y, motion, performance, visual and security acceptance.
- [x] P18-08: development-checkout terminal acceptance and P19 handoff.

Detailed plan: `docs/superpowers/plans/2026-09-24-phase18-anti-slop-image-motion-rearchitecture.md`.

## 9. Phase 19 — P18 Immutable Production Promotion

**Status: DONE — exact P19 source `3c337b68bc361bd69f89ae0b5e8cc3d494292d68` is the accepted production runtime; P17 is the immediate rollback anchor.**

- [x] Freeze P17 as the production rollback anchor.
- [x] Create exact P18 release identity and immutable ARM64 artifacts after P18 terminal acceptance.
- [x] Re-run the P18 perceptual/motion gates in the release matrix.
- [x] Preserve PostgreSQL/Redis identities, named volumes, and Alembic `20260922_0004`.
- [x] Perform real-origin Home/Player/Dense visual geometry acceptance across 390/1024/1440 and Dark/Light.
- [x] Prove normal/reduced-motion final-state equivalence and local official image delivery without runtime hotlinks.
- [x] Prove P19 -> P17 -> P19 application-only rollback/forward restoration with schema-v2 machine-readable proof.
- [x] Reconcile production docs/evidence and close with terminal `CHECKPOINT_MATCH`.

## 10. Phase 20 — User-facing Simplification, Asset Completeness, and Motion Repair

**Status: DONE — accepted P20 result is live in production through Phase 21.**

P20 corrects the residual user-facing implementation leakage and incomplete visual coverage that remained after P19.

- [x] Remove normal-user exposure of raw season/match/item IDs, parser/metric versions, telemetry/cache/stale/partial terminology, raw error codes, UNKNOWN labels, redundant English labels, and decorative middle-dot copy.
- [x] Replace hidden count-only mode disclosure with directly visible mode tabs for modes that actually contain play history.
- [x] Keep provenance/methodology behind a single user-facing `분석 기준` disclosure instead of a permanent diagnostic wall.
- [x] Expand the local official rich-weapon provenance set to 64 items and prefer rich official renders whenever the current official catalog provides one.
- [x] Add verified current identities/renders for G36C, FAMAS, Pickaxe, RPD, Mortar and the previously silhouette-only shotgun/handgun/melee/throwable set.
- [x] Keep six still-unverified production-observed IDs explicitly on the internal unknown fallback rather than inventing names/images: `Item_Weapon_CoverStructDropHandFlare_C`, `Item_Weapon_Juju_C`, `Item_Weapon_Julies_Kar98k_C`, `Item_Weapon_PackageFlare_C`, `Item_Weapon_PackageFlare_nonDest_C`, `Item_Weapon_Ziplinegun_C`.
- [x] Make direct mode changes use localized object/state transitions and preserve identical final information under reduced motion.
- [x] Fix responsive overflow found by real browser acceptance in the recent-match rail and localized mode transition region.
- [x] Verify 390/1024/1440 × Dark/Light plus reduced-motion browser acceptance, with no runtime external image hotlinks and no forbidden internal strings in normal UI.
- [x] Verify frontend typecheck/build and the complete Web regression suite.

Fresh terminal P20 evidence:
- Web regression: 69 files / 383 tests PASS.
- TypeScript: PASS.
- Production Next.js build: PASS.
- P20 browser acceptance: 7/7 PASS.
- 18 Home/Player/Dense screenshots captured across 390/1024/1440 × Dark/Light.
- Rich official provenance items: 64.
- Normal product-source forbidden-string search: 0 matches for the frozen P20 leakage set.

Phase 21 subsequently promoted this exact accepted P20 result to production without backend/API/schema/dependency drift.

## 11. Phase 21 — Immutable Production Promotion of Accepted P20

**Status: DONE — accepted production runtime `461f79807b93d3a3bb5a908df35a46e397c130d6`.**

- [x] Freeze P20 runtime source `461f79807b93d3a3bb5a908df35a46e397c130d6` and P19 rollback source `3c337b68bc361bd69f89ae0b5e8cc3d494292d68`.
- [x] Build same-source immutable ARM64 Web/Backend artifacts and bind exact security evidence.
- [x] Pass same-source Local Parity, P20 browser acceptance, Web regression, typecheck/build, security, and capacity gates.
- [x] Capture exact P19 production baseline and full authoritative app/auth manifest before activation.
- [x] Create a fresh OCI PostgreSQL backup, re-download it by exact generation, verify SHA-256, restore into a disposable database, and drop the disposable target.
- [x] Activate only Web/API/worker P21 images; preserve PostgreSQL/Redis container identities, named volumes, Alembic `20260922_0004`, and authoritative state.
- [x] Prove real-origin P20 acceptance across 390/1024/1440 Dark/Light plus reduced motion; verify FAMAS/RPD/S12K same-origin rich WebP delivery.
- [x] Prove P21 -> P19 -> P21 application-only rollback/forward restoration with schema-v2 machine-readable proof.
- [x] Validate rollback proof with `projectctl verify-rollback` 2/2 PASS and close terminal state with `CHECKPOINT_MATCH`.

Production identities:
- Web image ID: `sha256:5d4d75677e24de53898a005e03c72ac12ea2579c010e4134165aee881fa89b3e`
- Backend/API/worker image ID: `sha256:f92fad5b216d0e18ddc7a79ab721d01e5d15ce1bcb1af9f744fc412d39cc93f9`
- Immediate rollback source: P19 `3c337b68bc361bd69f89ae0b5e8cc3d494292d68`
- Fresh pre-release OCI backup: 34,269,652 bytes; SHA-256 `16a941503602d995389c2c2f5a94d8d7d241cbb3ee978e00d216de2ed3f195ae`
- Rollback proof: `.agent/evidence/2026-09-25-phase21-p21-06-production-rollback-proof.json`

## 12. Phase 22–31 — Whole-Product Completeness Recovery Program

**Authoritative detailed roadmap:** `docs/PRODUCT_COMPLETENESS_RECOVERY.md`

**Authoritative requirement ledger:** `docs/quality/PRODUCT_COMPLETENESS_MATRIX.md`

This recovery program exists because Phase 21 proved a technically safe release but did not prove that every original product requirement remained complete and coherent in the current user experience.

The sequence is mandatory:

- **P22: DONE** — audited every frozen requirement/current surface; 62/62 rows classified with zero UNASSESSED and all 24 non-COMPLETE rows mapped to concrete P23-P28 repair items.
- **P23:** unify shell/navigation/language/visual identity across all routes.
- **P24:** restore Home/Search/Player Overview as the primary analytical experience.
- **P25:** restore Match Detail and the real Player -> Match journey.
- **P26:** complete primary Weapon/Attachment analytics and visual hierarchy.
- **P27:** rebuild Account/Auth/Persistence/Admin as first-class product surfaces.
- **P28:** finish Dense Statistics/Comparison/integration/accessibility.
- **P29:** whole-product Local Parity gate; every matrix row must be COMPLETE or P30 is forbidden.
- **P30:** immutable production promotion only; status must remain “deployed, P31 pending”.
- **P31:** rerun the complete P29 matrix on the live origin; only this phase may declare FINAL / PRODUCT-COMPLETE / TERMINAL.

Historical phase DONE states are retained as history but are not substitutes for current whole-product completeness.

## 13. Permanent engineering checklist

Every future phase must preserve these rules.

### Evidence

- [ ] inspect actual checkout first;
- [ ] one hypothesis at a time;
- [ ] fresh evidence before DONE;
- [ ] durable boundary = evidence + ledger + checkpoint + `CHECKPOINT_MATCH`.

### Git/worktree

- [ ] never reset/revert/clean user work merely to obtain a clean tree;
- [ ] inspect every uncheckpointed path;
- [ ] do not commit volatile local artifacts.

### Data

- [ ] PostgreSQL remains authoritative;
- [ ] Redis/RQ remains non-authoritative;
- [ ] no reset/truncate/restore-over-active/downgrade;
- [ ] raw telemetry is not the product database model;
- [ ] unknown IDs remain data, not ingestion-fatal errors.

### Metrics

- [ ] recent-32 remains a player sample, not population truth;
- [ ] no fabricated zero for unknown/missing values;
- [ ] no causal claims from descriptive placement correlations;
- [ ] semantic change requires versioning and evidence.

### Security

- [ ] Better Auth owns `auth`;
- [ ] FastAPI/Alembic owns `app`;
- [ ] JWT/JWKS boundary remains intact;
- [ ] no secret/PII in evidence;
- [ ] no security severity/exception weakening for GREEN.

### UI/UX

- [ ] PUBG-specific primary experience remains distinct from dense statistics;
- [ ] official PUBG subject assets only;
- [ ] Dark/Light/responsive/reduced-motion remain verified;
- [ ] visual goldens are not updated merely to silence diffs.

### Production

- [ ] immutable Git-SHA release identity;
- [ ] fresh verified backup decision before state-changing release;
- [ ] rollback target fixed before deployment;
- [ ] database/cache volumes preserved;
- [ ] public edge + private dependency topology preserved;
- [ ] post-deploy smoke uses the actual production evidence domain, not deterministic local fixture identities.
