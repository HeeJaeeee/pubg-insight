# Phase 12 — P11 Accepted Changes Production Release Plan

> **과거 단계 기록 / Historical scope (reviewed 2026-11-05):** This is the original September phase plan/specification, not the current task or deployment status. Original dates, unchecked steps, version references and acceptance results are preserved. The v2 route promotion and later user amendments supersede conflicting implementation-status statements. See [current implementation and verification](../../CURRENT_STATUS.md), [complete available commit history](../../CHANGELOG.md), and the active `.agent` ledger. Do not restart this phase from its old checkboxes.

**Date:** 2026-09-20 KST
**Phase:** 12
**Purpose:** Promote the Phase 11 accepted source state into a new immutable OCI production release.

## 1. Starting state

### Repository

- Branch: `main`
- HEAD before P12 issuance: `58ecca9fd9ffd0be80bfab027fb89a8d7e0fa2a7`
- P11 terminal checkpoint: `CHECKPOINT_MATCH`
- P11 terminal checkpoint manifest includes the accepted uncommitted Phase 11 source state.
- Phase 11 source changes are intentionally not yet represented by a post-P10 Git commit.

### Live production

- Current accepted candidate: `c0f31302cf675d8ea7d72d3cf72282dba95bad01`
- Current known-good rollback artifact for the live release: `792bf2909fd4cb6cc13187198be10131dede7a75`
- App Alembic head: `20260913_0003`
- PostgreSQL authoritative data and Redis volume identity were reconfirmed during P11.
- Live production still exposes the pre-P11 Season/Ranked/Lifetime contract.

### P11 source that must be promoted

The release candidate must include only accepted P11 source corrections and their required contracts/tests/docs:

- Recent-match placement distribution.
- Season summary.
- Ranked summary.
- Lifetime summary.
- Official-current-season alias resolution.
- Stats normalization boundary.
- Generated OpenAPI/TypeScript changes.
- Frontend typed queries and PlayerSeasonSummary.
- Deterministic tests/E2E.
- ADR 0002 and API contract documentation.
- P11 documentation reconciliation.

It must not accidentally include volatile local artifacts.

## 2. Release invariants

- No dependency/lockfile change by default.
- No new migration is expected.
- No DB reset, truncate, restore-over-active, downgrade, or volume deletion.
- No fixture mutation.
- No visual-golden update.
- No parser/metric semantic change.
- Better Auth remains sole owner of `auth`; Alembic/FastAPI remains sole owner of `app`.
- Production secret values never enter source/evidence.
- Current Phase 10 production release is the rollback target until the P12 release is fully accepted.
- No code is deployed by tag/name alone; all production artifacts bind to the final P12 Git SHA.
- The release commit is created only after the P11 source diff is fully reviewed.

## 3. Execution checklist

### P12-00 — Issuance / baseline recovery

- [ ] Run `python tools/projectctl.py context`.
- [ ] Read:
  - `docs/ROADMAP.md`;
  - P11 final evidence;
  - P11 final checkpoint;
  - P11 handoff;
  - ADR 0002;
  - release/security runbooks.
- [ ] Verify P11 task remains DONE and old current pointers were null before P12 issuance.
- [ ] Record P12 issuance evidence.
- [ ] Run `git status --short --branch`.
- [ ] Save the exact P11 terminal worktree manifest digest as the P12 source baseline.
- [ ] Checkpoint.

### P12-01 — Release-source audit

#### 01A — Inventory

- [ ] List every modified/untracked path.
- [ ] Compare every path to P11 allowed/accepted scope.
- [ ] Identify volatile/pre-existing artifacts:
  - `.ai-bridge/`;
  - `apps/web/tsconfig.tsbuildinfo`;
  - `nul`;
  - transient test/build output.
- [ ] Confirm they are excluded from the release commit.

#### 01B — Source review

- [ ] Review backend contract/client/normalizer/service/route diff.
- [ ] Review frontend API/query/page/UI/statistics diff.
- [ ] Review tests.
- [ ] Review OpenAPI/generated TypeScript drift.
- [ ] Review ADR/API contract/docs.
- [ ] Confirm recent-match distribution uses existing data only.
- [ ] Confirm Season/Ranked/Lifetime remain the three existing paths.
- [ ] Confirm no raw PUBG payload leaks.
- [ ] Confirm missing values remain null.

#### 01C — Protected paths

- [ ] Dependency manifests/locks unchanged.
- [ ] Alembic versions unchanged.
- [ ] fixture JSON unchanged.
- [ ] visual goldens unchanged.
- [ ] protocol/product/architecture/data frozen docs unchanged unless explicitly authorized.

#### 01D — Fresh release-source gates

- [ ] `git diff --check`.
- [ ] `verify-contract`.
- [ ] P11 summary backend tests.
- [ ] product frontend tests.
- [ ] typecheck.
- [ ] current-source Storybook build.
- [ ] canonical visual if any UI diff changed after P11 terminal.

#### 01E — Release commit

- [ ] Stage only accepted release paths.
- [ ] Inspect staged diff.
- [ ] Create dedicated release-source commit.
- [ ] Record full SHA.
- [ ] Verify commit tree matches the accepted P11 source subset.
- [ ] Require clean/stable release-source state except approved generated/local artifacts.
- [ ] Checkpoint.

### P12-02 — Candidate artifact materialization

- [ ] Set candidate identity to the P12 release-source full Git SHA.
- [ ] Build Web Docker image tagged with full SHA.
- [ ] Build Backend Docker image tagged with full SHA.
- [ ] Verify Worker uses Backend image.
- [ ] Record immutable local image IDs.
- [ ] Run exact-candidate repository Trivy scan.
- [ ] Run exact-candidate Web runtime scan.
- [ ] Run exact-candidate Backend runtime scan.
- [ ] Review only exact frozen runtime exception fingerprints.
- [ ] Run frozen installs.
- [ ] Run production Web build.
- [ ] Run backend wheel/sdist build.
- [ ] Preserve Phase 10 live candidate as rollback target.
- [ ] Write artifact evidence/checkpoint.

### P12-03 — Candidate verification in Local Fast / Parity

#### Deterministic

- [ ] doctor.
- [ ] preflight.
- [ ] verify.
- [ ] verify-contract.
- [ ] verify-auth-schema.
- [ ] verify-auth.
- [ ] verify-security.
- [ ] verify-data.
- [ ] verify-ingestion.
- [ ] verify-ui.
- [ ] verify-vertical-slice.
- [ ] verify-core-features.
- [ ] verify-detailed-statistics.
- [ ] verify-hardening.
- [ ] full canonical visual.
- [ ] verify-security-ops.
- [ ] verify-observability.
- [ ] verify-capacity.

#### P11 behavior

- [ ] Season current deterministic API response.
- [ ] Ranked deterministic API response.
- [ ] Lifetime deterministic API response.
- [ ] current alias resolution.
- [ ] explicit season ID bypasses catalog lookup.
- [ ] null/missing upstream stats remain truthful.
- [ ] frontend summary failure isolation.
- [ ] recent-match placement distribution deterministic rendering.

#### Local Parity

- [ ] Keep the production P12 candidate as the exact SHA-bound `linux/arm64` artifact pair.
- [ ] Build separate native `linux/amd64` Local Parity validation images from the exact same P12 release-source SHA and record their OCI revision/image IDs.
- [ ] verify-parity with the explicit amd64 validation image tag; fail if running Web/API/Worker image names do not match.
- [ ] private dependency ports.
- [ ] Apache path ownership.
- [ ] Worker registration.
- [ ] PostgreSQL/Redis health.
- [ ] P12 summary routes through parity edge.
- [ ] release-check with `PUBG_INSIGHT_IMAGE_TAG` bound to the production ARM64 candidate and `--parity-image-tag` bound to the same-SHA native amd64 validation pair.
- [ ] Keep the frozen capacity budgets unchanged; cross-architecture QEMU measurements are diagnostic only and never acceptance evidence.
- [ ] Checkpoint.

### P12-04 — Production preflight / backup decision

- [ ] Restore production SSH profile/access safely.
- [ ] Read current live image IDs.
- [ ] Read PostgreSQL/Redis volume identities.
- [ ] Read current app/auth table-count manifest.
- [ ] Read app Alembic head.
- [ ] Confirm current product smoke.
- [ ] Confirm backup timers/services.
- [ ] Decide whether latest scheduled backup is fresh enough under the runbook.
- [ ] If not, create fresh manual predeploy backup using the existing production-safe backup path.
- [ ] Verify dump checksum/metadata.
- [ ] Verify private Object Storage upload.
- [ ] Verify no secret/PII in backup evidence.
- [ ] Confirm P12 has no schema migration.
- [ ] Freeze rollback target = current Phase 10 candidate.
- [ ] Freeze deployment command set.
- [ ] Checkpoint immediately before production mutation.

### P12-05 — Production activation

- [ ] Transfer or obtain exact SHA-bound P12 Web image on OCI.
- [ ] Transfer or obtain exact SHA-bound P12 Backend image on OCI.
- [ ] Verify OCI-side immutable image IDs.
- [ ] Update only Web/API/Worker artifact reference.
- [ ] Keep PostgreSQL/Redis containers and volumes unchanged.
- [ ] Run accepted no-op/forward app migration command only if the runbook requires it.
- [ ] Do not run downgrade.
- [ ] Start P12 candidate Web/API/Worker.
- [ ] Verify container health.
- [ ] Verify private network topology.
- [ ] Verify Apache routes to P12 candidate.
- [ ] Record non-sensitive deployment identity.

### P12-06 — Production acceptance of P11 features

#### Infrastructure

- [ ] root.
- [ ] live.
- [ ] ready.
- [ ] JWKS.
- [ ] HTTP canonical redirect.
- [ ] www canonical redirect.
- [ ] PostgreSQL health.
- [ ] Redis health.
- [ ] RQ worker health.

#### Existing primary product

- [ ] Player summary.
- [ ] Recent Matches.
- [ ] Match Detail.
- [ ] Weapon analytics.
- [ ] Attachment analytics.
- [ ] Dense Statistics.
- [ ] Comparison.
- [ ] authenticated account persistence.

#### New production contract

- [ ] Season route no longer returns `NotImplementedEnvelope`.
- [ ] `current` resolves actual season ID.
- [ ] Ranked returns typed response.
- [ ] Lifetime returns typed response.
- [ ] unranked/sparse results remain truthful.
- [ ] null stays null.
- [ ] upstream failures remain isolated from the primary player view.

#### New production UI

- [ ] Season / Ranked / Lifetime section visible.
- [ ] responsive at 390 / 1024 / 1440.
- [ ] Dark / Light.
- [ ] keyboard/semantic check.
- [ ] recent-match distribution visible.
- [ ] trend + distribution both understandable.
- [ ] no raw upstream key names exposed.

#### Providers

- [ ] Google provider configuration still healthy.
- [ ] Discord provider configuration still healthy.
- [ ] Resend production adapter healthy.
- [ ] Turnstile production verification healthy.
- [ ] PUBG upstream request healthy.
- [ ] no secret values in evidence.

### P12-07 — Preservation / rollback evidence

- [ ] Capture postdeploy DB manifest.
- [ ] Compare with predeploy manifest.
- [ ] Confirm PostgreSQL volume unchanged.
- [ ] Confirm Redis volume unchanged.
- [ ] Confirm Alembic head unchanged.
- [ ] Confirm backup artifacts/timers remain healthy.
- [ ] Generate new machine-readable rollback proof for:
  - P12 candidate;
  - P10 known-good rollback target.
- [ ] Review migration compatibility as no-schema-change release.
- [ ] Perform live rollback drill only if the release contract requires it or fresh evidence warrants it.
- [ ] If drilled:
  - switch app artifacts only;
  - smoke;
  - compare manifest;
  - restore P12;
  - repeat smoke.
- [ ] Checkpoint.

### P12-08 — Terminal acceptance

- [ ] Update README.
- [ ] Update ENVIRONMENT live identity.
- [ ] Update RELEASE_RUNBOOK rollback anchors.
- [ ] Update QUALITY_GATES/SECURITY_QA only for materialized P12 procedure changes.
- [ ] Run final full release matrix.
- [ ] Run public production smoke.
- [ ] Run final secret/PII scan.
- [ ] Write P12 final acceptance evidence.
- [ ] Update durable handoff.
- [ ] Mark all P12 work DONE.
- [ ] Set current task/step null.
- [ ] Final checkpoint.
- [ ] Require `CHECKPOINT_MATCH`.

## 4. Stop conditions

Stop and record a blocker before mutation if any of these occur:

- protected P11 source differs from terminal checkpoint unexpectedly;
- a dependency/lockfile/migration change appears necessary;
- a P11 deterministic gate regresses;
- candidate image security has unreviewed HIGH/CRITICAL findings;
- backup is unavailable/unverifiable;
- current production DB/volume identity differs from accepted state;
- deployment would require destructive DB action;
- Season/Ranked/Lifetime upstream semantics contradict ADR 0002;
- production provider validation exposes secret/PII risk;
- rollback target cannot be proven compatible.

## 5. Exit condition

P12 is DONE only when:

1. the P11 accepted source exists as a real Git commit/SHA;
2. production runs exact immutable P12 Web/API/Worker artifacts;
3. P11 Season/Ranked/Lifetime and recent-match distribution are proven in production;
4. old primary product/auth/provider flows remain GREEN;
5. production data/volumes are preserved;
6. rollback evidence is current for P12 -> P10;
7. docs/evidence are current and secret-safe;
8. all P12 ledger entries are DONE;
9. current pointers are null;
10. `projectctl verify-state` returns `CHECKPOINT_MATCH`.
