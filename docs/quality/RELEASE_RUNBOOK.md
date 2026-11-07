# PUBG Insight Release Runbook Baseline

**Status:** Release procedures reconciled 2026-11-05; dated phase/release entries below are historical records

See [current production status](../CURRENT_STATUS.md) for observed runtime identities and limitations, and [available history](../CHANGELOG.md) for the complete available committed history. Every old "current"/"production runs" identity, rollback target, scan and PASS count below applies only to its named release date. September objects and evidence not present in the recovered checkout cannot be freshly verified from these records. Compose `.before-*` backups and `.ai-bridge/runtime/*` activation scripts named in those entries are historical host artifacts, not supported local repository commands. Do not select today's rollback target from an old entry.

## Current checked-in release adapters

- `infra/release/web-release.sh` builds the supplied Git-SHA source as ARM64, verifies its revision label, reads the previous running Web tag, pins/recreates only Web, waits for health and checks supplied `NAME URL` smoke lines (or readiness alone if omitted), with rollback on activation/smoke failure. It captures/asserts API/PostgreSQL container IDs and all matching worker container IDs; Redis identity, volume preservation and product/browser correctness require separate evidence.
- `infra/release/backend-release.sh` builds API/workers as ARM64, checks expected pre/post app Alembic heads, requires successful execution of the daily backup unit, applies a forward migration from the supplied source, recreates API/workers and runs health/optional public and anonymous-admin smoke. It checks PostgreSQL/Redis container and mount identities plus the Web container ID. Its application rollback preserves the forward schema and requires proven additive compatibility. Successful backup-unit execution alone is not checksum/download/isolated-restore proof.
- Inputs live under each script's `REL` directory; source is an archive of the exact full SHA. Supply the documented public Turnstile build input for Web. Copied shell scripts **and input lists** from Windows must use LF: the 2026-11-05 release rejected CRLF smoke URLs, rolled back, then passed with identical LF-only URLs. Never strip or print production secrets to prepare a release.
- These adapters do not execute all contract/security/visual/whole-product gates. Run the applicable checks and preserve their evidence separately. A health/HTTP-200 smoke does not certify all UI, authenticated flows, upstream availability or physical devices.
- The checked-in production Compose template uses `${PUBG_INSIGHT_IMAGE_TAG}` for Web and backend. The actual host release file has a literal Web tag that the Web adapter replaces, independently of the API/worker tag; it is not byte-identical to the template after a split release. Old all-service `PUBG_INSIGHT_IMAGE_TAG=<sha>` rollback examples below describe their historical topology and must not be copied as a current Web rollback procedure.

### 2026-11-06 candidate: split worker release

Before backend activation, synchronize the host's worker and worker-metered definitions, their RQ health checks, both scales=1, and API/worker budget environment settings from the candidate. Preserve the literal Web image pin, other host configuration and PostgreSQL/Redis identities; validate the rendered config. The backend script intentionally rejects an unsynchronized host missing either worker service before build/migration. Copy the updated archive systemd unit and reload its definition when applying this release; it resolves Compose service `worker-metered`. Both archive and patch-note units use Compose `exec -T` rather than container ordinals; patch notes use service `worker`. The accepted release assigned the match consumer `worker-2`. Persist the accepted backend tag in the root-only environment after successful activation.

Supply `alembic_before` from the actual current DB and `alembic_head=20261106_0011`; retain backup/forward-only migration requirements. The additive nonunique name index is built CONCURRENTLY outside a transaction block. A failed concurrent build may leave an invalid index: inspect it and resolve it before retrying, rather than declaring the migration complete.

Activation and rollback both recreate API, worker and worker-metered, require one healthy consumer in each lane and verify their image tags. Rollback uses the prior backend image with the two queue consumers retained, so existing/new metered scheduled jobs remain consumable; it never flushes/deletes/re-enqueues a whole queue. Legacy metered jobs already in `pubg-insight` remain consumable there and keep their original per-job timeout/retry configuration until completed. Verify old-queue drain and fresh 65s waits on newly enqueued jobs during runtime acceptance. Restoring the old image restores its old application behavior, so do not call rollback evidence proof of CPU improvement.

After release, check RQ registration/health for both containers, upstream calls/minute, scheduled retry timing, queue drain, pending age, worker CPU and PostgreSQL active/idle-transaction states. Compose rendering and offline tests are not substitutes for those runtime checks.

Release order is fixed at the protocol level:
1. frozen dependency check
2. applicable full tests
3. security scan
4. production build
5. backup requirement decision
6. migration check
7. deploy
8. health/readiness
9. smoke
10. auth smoke
11. main product smoke

## Rollback principle
Release artifacts/images use Git SHA identity. A failed release stops further traffic expansion, evaluates migration compatibility, restores the prior known-good artifact when safe, and runs fresh health/smoke checks.

### Phase 9 local rollback proof
At Phase 9 acceptance the repository was pre-deployment and `UNBORN`, so that Phase 9 rollback proof is explicitly local-only and must never be represented as a production Git-SHA release proof.

- Known-good and candidate web/backend images are identified by explicit local tags plus immutable `sha256:` image digests.
- Candidate build/tag and candidate/known-good runtime switching are explicit operator preparation outside `verify-rollback`; the verifier only reads a prepared proof.
- PostgreSQL and Redis named volumes remain the same across the switch. No `alembic downgrade`, active-database restore/reset/drop/truncate, `pg_restore --clean`, `docker compose down -v`, or Docker volume deletion is permitted.
- The authoritative PostgreSQL `auth`/`app` schema set, app Alembic head, and non-sensitive table row counts must exactly match before candidate, on candidate, and after known-good restoration.
- Both candidate and restored-known-good states require health/readiness, JWKS/auth boundary, deterministic product smoke, worker/PostgreSQL/Redis health, and Local Parity GREEN.
- `python tools/projectctl.py verify-rollback --proof <proof.json>` validates the explicit local proof and performs no hidden build, switch, migration, restore, or external-network setup.
- Phase 10 subsequently satisfied this prerequisite with a distinct real Git-SHA-backed known-good artifact and a non-destructive production rollback proof.

### Phase 10 production Git-SHA rollback proof
Production rollback is an application-artifact switch, never a database downgrade.

Before switching:
- freeze the accepted candidate Git SHA plus immutable Web/Backend image digests;
- freeze a distinct prior known-good Git SHA plus immutable Web/Backend image digests;
- capture the current `auth`/`app` schema set, app Alembic head, per-table row counts, and PostgreSQL/Redis volume identities;
- prove the known-good application is compatible with the current forward schema. If compatibility is not proven, do not switch and do not downgrade the database.

Switch only Web/API/worker to the known-good Git-SHA image tags. PostgreSQL and Redis containers/volumes remain authoritative and unchanged.

Known-good acceptance requires fresh:
- Web/API health and readiness;
- JWKS/auth boundary;
- primary player/match/weapon/attachment product smoke;
- RQ worker registration;
- PostgreSQL and Redis health;
- exact schema/Alembic and authoritative-table row-count equality when no intentional write occurred. A live proof may explicitly declare only validator-allowlisted non-authoritative derived tables; those tables must not lose rows, while every other captured table remains exact.

For a reversible drill, restore the accepted candidate Git-SHA Web/API/worker images and repeat the same smoke and manifest comparison.

Forbidden rollback actions include:
- Alembic downgrade;
- active database restore/reset/drop/truncate;
- `pg_restore --clean`;
- `docker compose down -v`;
- PostgreSQL/Redis volume deletion or replacement.

The prepared production proof uses schema version 2 and `identity_kind=production-git-sha`. Validate it with:

```text
python tools/projectctl.py verify-rollback --proof <production-rollback-proof.json>
```

The verifier is read-only: it validates Git-SHA/image identity, smoke results, same-volume preservation, non-destructive actions, exact authoritative schema/head/table counts, and any explicitly declared allowlisted non-authoritative table policy. `app.serving_cache_snapshots` is the only current production exception and may grow during live cache fills but may not decrease. It never performs the switch itself.

Accepted Phase 10 production identities are:
- candidate: `c0f31302cf675d8ea7d72d3cf72282dba95bad01`;
- known-good rollback target: `792bf2909fd4cb6cc13187198be10131dede7a75`.

The accepted production drill switched only Web/API/worker to the known-good artifact, revalidated health/readiness/JWKS/product/worker/PostgreSQL/Redis, proved exact authoritative manifest equality, then restored the candidate and repeated the same checks. PostgreSQL/Redis named volumes remained unchanged.

### Phase 11 read-only final recovery review
Phase 11 does **not** repeat the real production rollback or isolated restore merely to duplicate Phase 10 proof.

Final acceptance instead:
1. reruns the proof-only local backup/restore validator against the retained local proof;
2. rereads the actual P10 OCI restore evidence and verifies its immutable proof-copy identity;
3. accepts the documented locality distinction that the copied production restore JSON references OCI-server absolute dump/metadata/manifest paths that are intentionally not materialized into the repository;
4. reruns the production Git-SHA rollback proof validator;
5. read-only verifies the live candidate image IDs, PostgreSQL/Redis named-volume identities, `app`/`auth` row-count manifest, Alembic head, backup timer/service state, health/readiness/JWKS, and the preserved actual Phase 10 product-smoke target.

Do not substitute deterministic local fixture identities for the preserved production smoke target when evaluating current production. Deterministic fixtures and real production evidence are separate evidence domains.

If current production read-only evidence contradicts the accepted manifest, record the contradiction before any correction and diagnose current image/volume/database state first. Do **not** immediately restore/reseed/rollback, because doing so can destroy root-cause evidence and mutate authoritative state.

The Phase 11 checkout included accepted source corrections that were not part of the then-live Phase 10 candidate. Phase 12 subsequently materialized those changes into an explicit immutable production release.

### Phase 12 accepted production release and rollback anchor

Current accepted production candidate:

- Git/runtime SHA: `3a803822ea6a33615d88df134a72f4ea55bd8b97`;
- production architecture: ARM64/aarch64;
- Web server-side image/config digest: `sha256:b4ea9cbd33bf1b48d4bbe747fe70255fbfe43daed169db6efc072311179fe654`;
- Backend/API/worker server-side image/config digest: `sha256:9abd664de1675babdd4c16015768dca0d759d2f77ae3bd4d3a542205e0674ed2`.

Current known-good rollback target:

- accepted Phase 10 Git/runtime SHA: `c0f31302cf675d8ea7d72d3cf72282dba95bad01`;
- Web image digest: `sha256:dd097ccb06fa034305a2b7b1a2e13d6f6368540c9dd2ee8bfcbb1c74c3b0284f`;
- Backend image digest: `sha256:322348dea433a9869ac5c8d70d5a4334dad548bcb53509e1f80d2c178bc99800`.

Phase 12 is a no-schema-change release. Rollback and forward-restore switch Web/API/worker only with `--no-build --no-deps`; PostgreSQL/Redis containers, named volumes, and Alembic head must remain unchanged.

The accepted Phase 12 controlled rollback drill switched application artifacts from P12 to the P10 target, proved health/JWKS/primary-product behavior and unchanged dependency container/volume identities, then restored P12 and repeated current health plus Season/Ranked/Lifetime acceptance. The authoritative 20-table manifest and Alembic head `20260913_0003` were unchanged before and after the drill.

For Web release builds, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is a required public build-time input. Before production activation, inspect the compiled candidate bundle and fail the release if the public site key is empty. This check does not authorize reading or recording `TURNSTILE_SECRET_KEY`.

### Phase 13 accepted serving hotfix

Current accepted runtime:

- Git/runtime SHA: `d262fc977238abba45974bbacfafe2f6275611d4`;
- Web server-side image/config digest: `sha256:ca95b2ed3ecd0eb34aac13200bdec13e5a64917b2d910c5b18122e9999d69d19`;
- Backend/API/worker server-side image/config digest: `sha256:25ae38a25b694e5e92f45bd56912a302bb10b6f180f4a1f6e3621ae7b7789dde`.

Immediate rollback target:

- prior accepted Phase 12 SHA: `3a803822ea6a33615d88df134a72f4ea55bd8b97`;
- Web digest: `sha256:b4ea9cbd33bf1b48d4bbe747fe70255fbfe43daed169db6efc072311179fe654`;
- Backend digest: `sha256:9abd664de1675babdd4c16015768dca0d759d2f77ae3bd4d3a542205e0674ed2`.

The Phase 13 hotfix is no-schema-change and preserves raw evidence. It changes only the serving projection so empty/missing weapon identities are excluded from user-facing weapon lists while non-empty unknown upstream item IDs remain preserved. The accepted release passed exact Trivy artifact review, same-source amd64 Local Parity/capacity, a fresh production backup, public product smoke, a controlled `d262fc9 -> 3a803822 -> d262fc9` application-only rollback drill, manifest/volume preservation, and the aggregate 60/60 release matrix.

### Phase 14 accepted mapping-only maintenance release

Current accepted runtime:

- Git/runtime SHA: `dd0f7ed372c37cd808f0ead878df0fe145092c65`;
- production Web config digest after verified archive load: `sha256:4c48beeb0389fcbf3111d559f3059b02c3f112280014ce5a43f3658fe3b0fd67`;
- production Backend/API/worker config digest after verified archive load: `sha256:fbcf2b171a195e30ce535cdb3a03662f2bb75f074d9a1a28ba713f88c489a392`.

Immediate rollback target:

- accepted Phase 13 SHA: `d262fc977238abba45974bbacfafe2f6275611d4`;
- Web digest: `sha256:ca95b2ed3ecd0eb34aac13200bdec13e5a64917b2d910c5b18122e9999d69d19`;
- Backend digest: `sha256:25ae38a25b694e5e92f45bd56912a302bb10b6f180f4a1f6e3621ae7b7789dde`.

Phase 14 is no-schema-change and no-semantic-change. It preserves parser/metric versions at `1.0.0`, raw telemetry evidence, PostgreSQL/Redis state, and genuine future-ID UNKNOWN fallback while expanding official PUBG item identity/asset presentation from pinned upstream evidence. The accepted release used a verified fresh production backup, exact security scan binding, same-source amd64 Local Parity/capacity, production known/unknown presentation smoke, a controlled `dd0f7ed -> d262fc9 -> dd0f7ed` application-only rollback/forward drill, unchanged 20-table manifest/Alembic head, and aggregate `60/60` release acceptance.

### Phase 15-A accepted Kakao OAuth release

Accepted Phase 15-A runtime (now the immediate P15P rollback target):

- Git/runtime SHA: `ac14733c7b9174012f7885fd0687560f298b888c`;
- production Web config digest: `sha256:3b70bcdb741e3d22381fd6d56d316bbc626ee2963417d2e4f2ffc8b030a91809`;
- production Backend/API/worker config digest: `sha256:e7b5a0e60d660fd9daeb2033e34f9450d831dd406479399d087028722f105d3e`.

Immediate rollback target:

- accepted Phase 14 SHA: `dd0f7ed372c37cd808f0ead878df0fe145092c65`.

Phase 15-A adds Kakao as a first-class direct social sign-in method alongside Google/Discord without changing application schema, parser/metric semantics, or dependencies. The accepted release passed exact Trivy artifact review, same-source amd64 Local Parity/capacity, a fresh production backup, public auth/product smoke, a real human Kakao consent/callback login, a controlled P15A -> P14 -> P15A application-only rollback/forward drill, manifest/volume preservation, and aggregate `60/60` release acceptance. During rollback, P14 must run with `KAKAO_ENABLED=false` because the P14 fail-closed auth boundary intentionally rejects a production Kakao-enabled environment it does not implement.

### Phase 15-P accepted serving-cache/performance release

Accepted Phase 15-P runtime (now the immediate P17 rollback target):

- Git/runtime SHA: `b4b5bcf3d9132890c04978c81ed6eef1dd69a974`;
- production Web config digest: `sha256:b5f0afa95366231c801d691791ebbf9d238c904f99ff52d389ee8c399e7333b8`;
- production Backend/API/worker config digest: `sha256:6a565e1b6476e08b13898648364d5c844a3ffbbbd51c1a8562cb7bb40b45e51a`.

Historical P15-P rollback target:

- accepted Phase 15-A SHA: `ac14733c7b9174012f7885fd0687560f298b888c`.

Phase 15-P adds an additive normalized PostgreSQL serving cache plus bounded stale-while-revalidate refresh, browser/API cache tuning, and revisioned local official assets without changing parser/metric semantics or public response schemas. The P15-P release drill switched only Web/API/worker between P15P and P15A; PostgreSQL/Redis remained authoritative and unchanged, and Alembic remained forward at `20260922_0004` during rollback.

### Phase 17 accepted P16 production promotion

Historical Phase 17 production runtime:

- Git/runtime SHA: `ac715866a837a069bfa447d05999715660fe9815`;
- production Web image ID: `sha256:e497435cda6be51fa8735a143946d55e221c044e8d6987cdb538190e1690f1d6`;
- production Backend/API/worker image ID: `sha256:a39db413b892221aa47c5316cd1da988430b831276e8306b204a2f7a1dda8a49`.

Immediate rollback target:

- accepted Phase 15-P SHA: `b4b5bcf3d9132890c04978c81ed6eef1dd69a974`.

The P17 release promoted the accepted P16 UI/UX rearchitecture without changing database schema, parser/metric semantics, providers, or production topology. The production drill switched only Web/API/worker P17 -> P15-P -> P17. PostgreSQL container `880f89053907f616364a94d589e0a4110f67f2aa0a91a5217cf595145ef1bf2a` and Redis container `ae6585c51044ef15b7a9a110ef2f1392f8b7b84008ad86b8da29f0375f2ffcce`, their named volumes, and Alembic head `20260922_0004` remained unchanged. Authoritative captured table counts remained exact. `app.serving_cache_snapshots` is explicitly classified as the normalized derived serving cache and may grow during live cache fills but may not lose rows. The schema-v2 production rollback proof passed `projectctl verify-rollback`.

### Phase 19 accepted P18 production promotion

Current accepted production runtime:

- Git/runtime SHA: `3c337b68bc361bd69f89ae0b5e8cc3d494292d68`;
- production Web image ID: `sha256:9a8754668012c1d4532fd63bfccd2d49fe87f488c8d22495d4ab34e83bb5126f`;
- production Backend/API/worker image ID: `sha256:fa5f790579af7c42c5a3e7e62101652b7524384c0ef9ebb543bd239335579da9`.

Immediate rollback target:

- accepted Phase 17 SHA: `ac715866a837a069bfa447d05999715660fe9815`;
- P17 Web image ID: `sha256:e497435cda6be51fa8735a143946d55e221c044e8d6987cdb538190e1690f1d6`;
- P17 Backend/API/worker image ID: `sha256:a39db413b892221aa47c5316cd1da988430b831276e8306b204a2f7a1dda8a49`.

P19 promotes the accepted P18 corrective anti-slop, image-led UI/UX result without changing backend/API/schema/parser/metric semantics or production topology. The release proved 390/1024/1440 Dark/Light real-origin Home/Player/Dense geometry, local official imagery with no runtime PUBG/Krafton CDN hotlinks, and normal/reduced-motion final-state equivalence. The controlled production drill switched only Web/API/worker P19 -> P17 -> P19. PostgreSQL container `880f89053907f616364a94d589e0a4110f67f2aa0a91a5217cf595145ef1bf2a`, Redis container `ae6585c51044ef15b7a9a110ef2f1392f8b7b84008ad86b8da29f0375f2ffcce`, their named volumes, selected authoritative counts, and Alembic head `20260922_0004` remained unchanged. Machine-readable proof: `.agent/evidence/2026-09-24-phase19-p19-06-production-rollback-proof.json`; `projectctl verify-rollback` passed 2/2.

### Phase 21 accepted P20 production promotion

Current accepted production runtime:

- Git/runtime SHA: `461f79807b93d3a3bb5a908df35a46e397c130d6`;
- production Web image ID: `sha256:5d4d75677e24de53898a005e03c72ac12ea2579c010e4134165aee881fa89b3e`;
- production Backend/API/worker image ID: `sha256:f92fad5b216d0e18ddc7a79ab721d01e5d15ce1bcb1af9f744fc412d39cc93f9`.

Immediate rollback target:

- accepted Phase 19 SHA: `3c337b68bc361bd69f89ae0b5e8cc3d494292d68`;
- P19 Web image ID: `sha256:9a8754668012c1d4532fd63bfccd2d49fe87f488c8d22495d4ab34e83bb5126f`;
- P19 Backend/API/worker image ID: `sha256:fa5f790579af7c42c5a3e7e62101652b7524384c0ef9ebb543bd239335579da9`.

P21 promotes the accepted P20 user-facing simplification and asset/motion repair without backend/API/schema/parser/metric/dependency drift. The fresh pre-release OCI backup is 34,269,652 bytes with SHA-256 `16a941503602d995389c2c2f5a94d8d7d241cbb3ee978e00d216de2ed3f195ae`; exact re-download and isolated restore both passed. Real-origin acceptance passed 7/7 across 390/1024/1440 Dark/Light plus reduced motion, including direct lifetime mode switching and same-origin FAMAS/RPD/S12K WebP delivery. The controlled production drill switched only Web/API/worker P21 -> P19 -> P21. PostgreSQL container `880f89053907f616364a94d589e0a4110f67f2aa0a91a5217cf595145ef1bf2a`, Redis container `ae6585c51044ef15b7a9a110ef2f1392f8b7b84008ad86b8da29f0375f2ffcce`, their named volumes, full captured authoritative app/auth state, and Alembic head `20260922_0004` remained preserved. Machine-readable proof: `.agent/evidence/2026-09-25-phase21-p21-06-production-rollback-proof.json`; `projectctl verify-rollback` passed 2/2.

## v2 Armory product release (2026-09-28 KST)

This release makes v2 the product surface. Production now runs source `3c2e9556212131e52446d0b935d2475e0ef86095` on branch `redesign/frontend-v2`.

- Images:
  - web `pubg-insight-web:3c2e955…`, host image ID `sha256:2dfa30d51613e3206c80027d20d43460ce4691b8d07880c0b5f796539dc717e6`.
  - backend (api and worker) `pubg-insight-backend:3c2e955…`, host image ID `sha256:0293de46cb60197a9360b83538043aa0bd1747ce974c4a37927fcd4d5ed73a96`.
  - Both were built with ARM64 buildx from a `git archive` of the SHA, with `NEXT_PUBLIC_KAKAO_ENABLED=true` and the production Turnstile site key recovered from the live bundle (24 chars).
- Trivy: web has 0 HIGH/CRITICAL. The backend's 2 HIGH are the existing accepted exceptions `GHSA-6v7p-g79w-8964` and `CVE-2025-47273`.
- Routes: legacy public routes 307-forward to `/v2` (`/`, `/login`, `/signup`, `/reset-password`, `/players/**`). `/account` (admin tools) stays. `/lab/**` stays 404 in production.
- Migrations, all forward-only and additive:
  - Alembic `20260922_0004 → 0005 → 0006 → 0007`. 0007 widens `ck_serving_cache_snapshots_kind` to allow `mastery` and `leaderboard`. The first activation, `ac6f47f`, returned HTTP 500 on those two endpoints until 0007 was applied.
  - Better Auth `auth migrate` (pinned 1.7.3 CLI, Linux ARM64 bundle at `/opt/pubg-insight/migrations/release-ac6f47f`) added only `user.termsVersion`, `user.ageConfirmed` and `user.termsAcceptedAt`.
- Backups before migration:
  - A fresh OCI daily backup `postgres/daily/20260928T054134Z-696542fc24ed` (89,900,411 bytes, SHA-256 `763a8f0d…c24ed`) was re-downloaded, and an isolated restore passed.
  - A second fresh backup was taken before 0007.
- Unchanged: the PostgreSQL container `880f8905…` and Redis container `ae6585c5…` and their volumes.
- Real-origin acceptance: `apps/web/scripts/v2-prod-acceptance.mjs` passed fully at 1440/1024/390. It covers:
  - redirects, the private lab, and mode-filter validation;
  - live pages with no failed requests, no broken images and no overflow;
  - the Kakao button, and the published operator identity on the privacy page.
- Rollback: app-only.
  - `ac6f47f` and P21 `461f7980…` images are still loaded. Both are compatible with the forward schema (every change is additive or nullable, or widens a constraint).
  - Switch back with `PUBG_INSIGHT_IMAGE_TAG=<sha> docker compose … up -d --no-build --no-deps --force-recreate web api worker`.
  - Never run `alembic downgrade`.
  - With P21 the root serves the legacy UI again. The v2 auth consent columns are simply ignored.

## v2 rounds 10–11 release (2026-09-28 19:12 KST)

Production runs `e1987bd68df0dfebc02b413599cbb701dced2986` (rounds 10 and 11 together).

- Images: web host ID `sha256:71d7359e3d408188a0bf829f2b4f4c8ffb44ad236f30f1c2647abd9071a36e94`, backend `sha256:d92f86040a851ebb77576dde249009228bb39681e0bb4789edd2fee30ba66cf0`. Archive 329,516,032 bytes, SHA-256 `94f46930…1486d7`, verified on both ends.
- No schema change: Alembic stays `20260928_0007`, no Better Auth migration. A fresh OCI daily backup (95,584,423 bytes, SHA-256 `499109c4…68d54`) was still taken first.
- `infra/compose.production.yaml` replaced (log rotation anchor, SHA-256 `b09c09b8…`). The previous file is kept at `infra/compose.production.yaml.before-e1987bd-20260928T101241Z` (`d7e3680c…`).
- Script: `.ai-bridge/runtime/v2r3-activate.sh` (precheck image/Alembic → verify archive → load → install compose → recreate web/api/worker → smoke incl. a z5 map tile and the r11 weapons contract → PG/Redis identity unchanged). On failure it restores the compose file and the 3c2e955 app.
- Trivy: web 0. Backend: the 2 accepted exceptions plus 6 pcre2 findings from the libpcre2 bundled inside the `psycopg-binary 3.3.5` wheel (reported via its auditwheel SBOM). The same 6 are present in the previously live 3c2e955 image, so not a regression; follow-up: bump to `psycopg-binary 3.3.6` and rescan.
- Acceptance: `v2-prod-acceptance.mjs` ALL PASS (1440/1024/390). Live check of the round-11 report page: 0 API calls after the page settles (was a 3 s poll forever), `/weapons` ~90 ms (was ~2 s), no film-strip overflow, no `N / N` ratios, one ranked leaderboard.
- Rollback: `PUBG_INSIGHT_IMAGE_TAG=3c2e9556212131e52446d0b935d2475e0ef86095` + restore the compose backup file. Schema-compatible.

### Host maintenance (same day)

- The host is Ubuntu 24.04 (noble). `apt full-upgrade` was simulated and **not** run: it would remove `mariadb-server` (in use on 127.0.0.1:3306) and `iptables-persistent`/`netfilter-persistent`.
- Applied only the 34 `noble-security` packages (`apt-get install --only-upgrade`, confold): Apache 2.4.52 → 2.4.58, bind9, git, perl, ncurses, mesa, udisks2, python3-jwt/requests and their t64 library transitions. Backups: `/var/backups/r11-apache2-20260928T102216Z.tgz`, `/var/backups/r11-apt-state-20260928T102216Z.tgz`.
- After: `apache2ctl -t` OK, every vhost returns the same status as before, mariadb/netfilter-persistent/docker active, no pending security updates, `dpkg --audit` clean.
- A reboot is still required (kernel/libc from earlier updates); not done because it restarts every tenant.
- `instagram-clone` (abandoned): all 12 containers stopped and removed with `docker compose down` (no `-v`). Its 3 volumes and `/opt/Instagram` are kept; this closed the public binds 3000, 4101–4108, 5432, 6379, 8333, 9333.

## v2 rounds 12–13 release (2026-09-28 22:23 KST)

Production runs `6711ac8b989a01365126d4025cfc8cfc03832e98` (rounds 12 and 13 together).

- Images: web `sha256:437fb66ae55217498edc0264e46aa8fb123118ed9a96fd87b6630be4a232b130`, backend `sha256:b1f93c4f29bd1361ed855f3d01fcd9a14d69e9912f4eafd50c8b0e5e521fbfc8`. Archive 329,589,248 bytes, SHA-256 `88a4e5d1…f61b`, verified on both ends.
- Schema: Alembic `20260928_0007` → `20260929_0008` (additive `app.notices`), run from the release source extracted at `/opt/pubg-insight/migrations/release-6711ac8/src`. No Better Auth migration.
- Pre-deploy backup: OCI `postgres/daily/20260928T130953Z-c0aa805463f9` (95,585,307 bytes, SHA-256 `7d27fc38…05463f9`), downloaded again and restored in isolation (checksum and Alembic head match).
- `infra/compose.production.yaml` replaced (worker `rq worker --with-scheduler`, SHA-256 `337b6581…b39b`). The previous file is kept at `infra/compose.production.yaml.before-6711ac8-20260928T132311Z`.
- Script: `.ai-bridge/runtime/v2r4-activate.sh` (precheck → verify archive → load → migrate 0008 → install compose → recreate web/api/worker → smoke → PG/Redis identity unchanged).
- Trivy: web 0. Backend: the same 8 findings as e1987bd (2 accepted exceptions + 6 pcre2 from the `psycopg-binary 3.3.5` wheel); no new findings.
- Acceptance: `v2-prod-acceptance.mjs` ALL PASS (1440/1024/390). Live: no ` · `, eyebrow or "나란히/봅니다" copy on home, leaderboard, player, compare, notices; the player contract carries `analysis_eta_seconds`; `/api/v1/notices` 200, anonymous `/api/v1/admin/notices` 401; one PUBG call leaves one entry in `cache:pubg-budget:*` (60 s TTL); the worker writes `cache:eta:any-job-seconds`.
- Admin: `auth."user".role = 'admin'` for bigbookstore12@gmail.com (1 row). The account is Google-only (no password credential), so it cannot turn on 2FA yet and the admin gate (role + 2FA) still refuses it.
- Rollback: `PUBG_INSIGHT_IMAGE_TAG=e1987bd68df0dfebc02b413599cbb701dced2986` + restore the compose backup file. The `app.notices` table can stay (e1987bd ignores it).

## v2 round 14 release + host maintenance (2026-09-29 00:21 KST)

Production runs `5c63615022413e9fd547a2b35dbb258c125dac17`.

- Images: web `sha256:cbd8541a6cfebac8e4ac0def1fe8ab05e9199e129d29ea1818685d671119a8c1`, backend `sha256:030ca2c7566608b389af95871f798c63a279d8ac4b1df6a11c367515b8e60c73`. Archive 329,865,728 bytes, SHA-256 `b9a1ad82…5c96`, verified on both ends.
- No schema change (Alembic stays `20260929_0008`); compose file unchanged. Pre-deploy backup OCI `postgres/daily/20260928T151040Z-f5706f00c87b` (106,319,833 bytes, SHA-256 `36e2c18a…c87b`), downloaded again and restored in isolation.
- `psycopg[binary]` 3.3.5 → 3.3.6. Trivy (`--ignore-unfixed`, HIGH/CRITICAL): web 0, backend only the 2 accepted exceptions; the 6 pcre2 findings are gone.
- Apache: `infra/apache/pubg-insight.conf` installed (live file was byte-identical to the previous repo version). Adds `ProxyTimeout 60`, `retry=0`, and `ErrorDocument 502/503/504` → `/var/www/pubginsight-fallback/busy.html` (pages) or `busy.json` (`/api/`, `/health/`). Backup: `/etc/apache2/sites-available/pubginsight.conf.before-5c63615-20260928T152122Z`. Verified by stopping web+api for a few seconds: page 503 with the busy screen, API 503 JSON, full recovery.
- Script: `.ai-bridge/runtime/v2r5-activate.sh`. Smoke incl. `/api/account/set-password` cross-origin 403 and anonymous 401.
- Acceptance: `v2-prod-acceptance.mjs` ALL PASS before and after the host reboot.
- Rollback: `PUBG_INSIGHT_IMAGE_TAG=6711ac8b989a01365126d4025cfc8cfc03832e98` (no compose change) and, if needed, restore the Apache backup file + `systemctl reload apache2`.

### Host maintenance (same night)

- dosu configuration removed (data kept): Apache vhosts `dosuvirtual.kro.kr(.conf, -le-ssl)`, its Let's Encrypt certificate, `/etc/dosu`, and the system `caddy.service` whose Caddyfile only served dosu (disabled). Backups: `/var/backups/r14-dosu-config-20260928T152652Z.tgz`, `/var/backups/r14-dosu-caddy-20260928T154726Z.tgz`. Kept: `/opt/dosu-securities`, `/var/www/dosu`, dosu images.
- tteokppong data deleted: volumes `tteokppong_rc_*` (5) and `docker_*` (4, its first compose project), images `tteokppong-*`, `/home/ubuntu/tteokppong-*.tar`.
- instagram-clone data deleted: volumes `instagram-clone_*` (3), 9 images, `/opt/Instagram`. Unused base images (uptime-kuma, caddy, seaweedfs) removed. Disk 113 G → 101 G used.
- Not touched: Minecraft (25565/25575/8192), vanillatalk-upload (3002), every other vhost (same status before/after).
- Reboot: Minecraft stopped with `/opt/heefarm/stop_heefarm.sh` and started again with `/opt/heefarm/start_heefarm.sh` (screen `heefarm`). No reboot pending afterwards, 0 pending security updates, `dpkg --audit` clean, `apache2ctl -t` OK.
- Found after the reboot: `/etc/resolv.conf` pointed at systemd-resolved, which was not installed, so the host and containers had no DNS for ~3 minutes (the Discord bot crash-looped until it came back). Fixed by installing `systemd-resolved` 255.4-1ubuntu8.17 (OCI resolver 169.254.169.254) and restarting docker. `heefarm-healthcheck` re-run: success; no failed units.
- Admin: bigbookstore12@gmail.com stays `role=admin`; it gets admin tools once the owner sets a password on 내 계정 → 보안 and turns on TOTP.

## v2 round 15 release (2026-09-29 10:41 KST)

Production runs `2a5de9c34937d61a2d654ef70a61869d8fdd96f1`.

- Images: web `sha256:6c07c68a0153ded04c72d8793bd5572ef4d23dfbabf60ceeff541df58ba2a31c`, backend `sha256:30343114b4c3e07ffcb7bc2ba27711f7423c14409be13bf4485400c93f9011e8`. Archive 329,888,768 bytes, SHA-256 `180691f5…883b`.
- No schema change (Alembic `20260929_0008`). Pre-deploy backup OCI `postgres/daily/20260929T013509Z-01d6ce876525` (130,747,797 bytes, SHA-256 `934c09f5…876525`), re-downloaded and restored in isolation.
- `infra/compose.production.yaml`: worker `scale: 3` (compose SHA-256 `56d9a706…ad1a`); the cache settings from 32f98ae (player 30 min, manual refresh 20 min) are part of the file. Backup: `infra/compose.production.yaml.before-2a5de9c-20260929T014130Z`.
- Script: `.ai-bridge/runtime/v2r6-activate.sh` (3 workers running, `/account` → `/v2/account`, `/v2/admin/users` 200, RQ worker count 3 seen by the ETA).
- Trivy (`--ignore-unfixed`): web 0, backend the 2 accepted exceptions. Acceptance `v2-prod-acceptance.mjs` ALL PASS; live podium opacity 1, no auto-demo control.
- Rollback: `PUBG_INSIGHT_IMAGE_TAG=5c63615022413e9fd547a2b35dbb258c125dac17` + restore the compose backup (1 worker).

## v2 round 16 releases (2026-09-29 13:00–13:20 KST)

Production runs `8c9f1226e52c5e341ee9da6d34da871ac4cddbc2` (after e21bd92 and f471379 the same morning; no schema change, Alembic `20260929_0008`).

- Pre-deploy backup OCI `postgres/daily/20260929T031251Z-61ffed01963e` (132,292,980 bytes, SHA-256 `3a40780e…1963e`), re-downloaded and restored in isolation.
- Images (8c9f122): web `sha256:009ed6e0…193810`, backend `sha256:9e44670b…ad67f`; archive 329,894,400 bytes, SHA-256 `9dfe2801…2989`. Trivy (`--ignore-unfixed`): web 0, backend the 2 accepted exceptions.
- Root cause of "one match never finishes": the worker's work horse was killed by the memory cgroup at 512 MB (`dmesg` OOM, anon-rss ≈ 488 MB) while parsing large telemetry. A killed job never reaches its failure handler, and the job-level failure mark was rolled back with the job transaction, so the match stayed without a row and every player page waited for it.
  - Worker `mem_limit` 512m → 2048m (frozen budget updated in `tests/ops/test_security_contract.py` and `docs/ENVIRONMENT.md` with this evidence).
  - A final job failure now commits `failed` in its own transaction; orphaned recent matches are re-queued (throttled, max 3) and then marked failed.
  - Older-history header jobs run on `pubg-insight-backfill`; workers listen to `pubg-insight pubg-insight-backfill`.
  - Verified live: the two stuck matches completed; Yy37768_Gunerge and EYuum_ 32/32.
- Compose backup: `infra/compose.production.yaml.before-8c9f122-20260929T041917Z`. Acceptance ALL PASS.
- Rollback: `PUBG_INSIGHT_IMAGE_TAG=f47137915304b8355c0dd575c0d9929a481962f9` + restore the compose backup.

## v2 round 17 release (2026-09-29 15:17 KST)

Production runs `c6e24ef762cb7ab619c66594261120afeb60ec91` (no schema change, Alembic `20260929_0008`; compose unchanged, SHA-256 `2e1075b6…8b3f`).

- Pre-deploy backup OCI `postgres/daily/20260929T055916Z-2e6c357baae6` (160,818,489 bytes, SHA-256 `881ce3de…baae6`), re-downloaded and restored in isolation.
- Images: web `sha256:d1212d14112583b317498378f6324a73e543595f29547089cd3b85ed22a706da`, backend `sha256:9d072cf1fca659f254bb7850ab08fec34433de07f3ef57e5c45a976e400b606e`; archive 329,924,608 bytes, SHA-256 `d9dfb25f…307175`. Trivy (`--ignore-unfixed`): web 0, backend the 2 accepted exceptions.
- Build source: `git -c core.autocrlf=false archive HEAD` (LF files; an autocrlf archive gives CRLF sources and a different compose hash). Script `.ai-bridge/runtime/v2r10-activate.sh`.
- New runtime state (Redis, no migration): `cache:pubg-usage:{key-id}:{hour}`, `cache:pubg-budget:{key-id}:observed`, `config:pubg-rate-limit:{key-id}` (administrator per-minute override; delete the key or use "자동 인식으로 되돌리기" to clear).
- Live checks: acceptance ALL PASS; `/api/account/ban-notice` forged 400 / genuine (signed in the web container) 200; `/api/v1/admin/pubg-usage` 401 without a token; usage snapshot shows the PUBG limit 10 read from `X-RateLimit-Limit`. A real banned-account sign-in was not exercised in production (no test account was banned).
- Compose backup: `infra/compose.production.yaml.before-c6e24ef-20260929T061728Z`.
- Rollback: `PUBG_INSIGHT_IMAGE_TAG=8c9f1226e52c5e341ee9da6d34da871ac4cddbc2` (the new Redis keys are ignored by that build).

## Phase 9 pre-deployment release-check
Before running the Phase 9 aggregate gate, the operator must already have:
- built runtime images required by the frozen security scan;
- Trivy available with its cached vulnerability database;
- an already-running Local Parity candidate;
- a valid isolated backup/restore proof and its referenced artifact/metadata/manifest;
- a valid local rollback proof.

Set `PUBG_INSIGHT_IMAGE_TAG` explicitly to the accepted production artifact for security scanning; `--parity-image-tag` separately identifies the same-source native Local Parity/capacity images. Run for an existing production database:
```text
python tools/projectctl.py release-check --backup-proof <restore-proof.json> --rollback-proof <rollback-proof.json> --parity-image-tag <same-source-native-tag> --env-file .env.example
```

For the approved Protocol v1.1 first-production exception, use the mutually exclusive machine-readable absence proof instead:
```text
python tools/projectctl.py release-check --first-production-absence-proof <absence-proof.json> --rollback-proof <rollback-proof.json> --parity-image-tag <same-source-native-tag> --env-file .env.example
```

The absence proof must identify `mcserver`, project `pubg-insight`, container `pubg-insight-postgres-1`, volume `pubg-insight-postgres-data`, both existence flags as false, and a full candidate Git SHA. It is not a substitute once authoritative production PostgreSQL state exists. Phase 10 first bootstrap is complete, so this exception is now historical for the accepted production environment; future state-changing releases require the normal verified backup-before-migration path.

The command validates and aggregates existing checks only. It never builds or switches images, starts services, restores the active database, changes schema, deletes volumes, installs tooling, updates snapshots, or fetches production credentials. A missing prerequisite is a release-check failure/BLOCKED result.

### Approved first-production database bootstrap exception

Protocol v1.1 defines one narrow exception for the first-ever production deployment when fresh host evidence proves that the PUBG Insight production PostgreSQL container and volume are absent.

In that case, `backup requirement decision` records the prior authoritative state as `ABSENT`; it does not fabricate a backup. The exact final images/config may be prepared and transferred, then only private PostgreSQL/Redis are started and the accepted auth/app forward migrations are applied while web/API/worker remain stopped. The workflow must immediately return to P10-06 and obtain a real PostgreSQL dump, OCI three-object upload/size verification, isolated restore proof, active-state preservation proof, and backup scheduling acceptance. Web/API/worker startup and all public/provider/product smoke remain blocked until that P10-06 proof is GREEN.

This exception expires after first bootstrap. Any later state-changing release with an existing production database requires the normal verified backup-before-migration rule.

## OCI prerequisite gate
Before production deployment verify actual server ports, Apache VirtualHost backup, network/security rules, capacity, Docker namespace, secrets, DNS, production OAuth callbacks, email-domain configuration, Turnstile production configuration, backup destination, Local Parity GREEN, production image GREEN, and a rollback target.

### Phase 10 canonical edge procedure

The accepted production edge sequence is:

1. verify `pubginsight.com` and `www.pubginsight.com` resolve to the approved OCI endpoint;
2. preserve the current target Apache vhost before replacement and leave unrelated vhosts untouched;
3. configure the dedicated HTTP vhost and prove the canonical Host no longer falls through to another site;
4. issue the certificate for both root and `www` only after the HTTP validation path is correct;
5. activate HTTPS root plus redirect-only HTTPS `www`;
6. preserve `/.well-known/acme-challenge/` on the dedicated HTTP webroot while redirecting all other HTTP traffic to canonical HTTPS;
7. require `apache2ctl configtest` before activation and verify Certbot renewal with a dry-run;
8. only after TLS acceptance, enable exactly `Strict-Transport-Security: max-age=15552000` with no `includeSubDomains` and no `preload`;
9. externally verify only ports 80/443 are reachable; 15000/15001/5432/6379 must remain closed from the Internet.

The P10-05 edge may be active before the P10-07 application deployment. In that interval, a canonical HTTPS request can legitimately return Apache `503 Service Unavailable` because the loopback application upstream is not yet running. That state is not a TLS success substitute and must not be represented as application readiness; live web/API/auth/product routing and health are re-verified after the exact production candidate is deployed in P10-07.

Phase 0 does not fabricate deployment credentials, domains, TLS configuration, or a production-success claim.

## v2 round 18 release (2026-09-30 00:27 KST)

The recovered record contains the 39-character SHA suffix `8a65bb6e1ba4e1a9b0ac67914270bcb4034d616`, preceded by a backspace control character. Its full historical SHA is unverified; this is not a usable release target.

- OCI Server directly deployed with local SSH private key.
- Acceptance ALL PASS; Smoke tests 200 OK.
- Fixes Replay Layout, SMG assets, Case-insensitive Search.

## v2 round 19 release (2026-09-30 00:53 KST)

The recovered record contains the 39-character SHA suffix `9d869022645607db3a1ef96c21e640b790d9703`, preceded by a form-feed control character. Its full historical SHA is unverified; this is not a usable release target.

- Fixes Footer text line breaking.
- Setup next-intl infrastructure for full site translation.
- Added English locale dictionary and Language selector to Footer.

## Patch notes release (2026-10-31 KST)

Production runs `e83bcec9dc605a83502a1d6d95dc432990e5b7d3` (backend and web).

- Backend via `infra/release/backend-release.sh` (first use): host ARM64 build, fresh OCI daily backup verified to have run, Alembic `20260929_0008` → `20261031_0009` (additive `app.patch_notes`), api + workers recreated, smoke and anonymous-401 admin checks, PostgreSQL/Redis/web identity unchanged.
- Web via `infra/release/web-release.sh`.
- `pubg-insight-patchnotes.timer` installed (every 6 h); runs `python -m pubg_insight.patchnotes.sync` inside `pubg-insight-worker-1`.
- Trivy not run (not installed on the host).
- Rollback: `PUBG_INSIGHT_IMAGE_TAG=e69e65a` for api/worker, web image `8cf1517…`; `app.patch_notes` can stay (older images ignore it). Disable the timer with `systemctl disable --now pubg-insight-patchnotes.timer`.

## Security release (2026-10-31 KST)

Production runs `dc87060d12fd028a4e4c8d4f495ff95b9e48a5b9` (backend and web).

- Trivy 0.76.1 is now installed on the host from the official signed apt repo. The scan runs on the host against the live image tags.
- PyJWT 2.14.0, certifi 2026.10.23, next 16.4.1, sharp 0.35.5. The backend runtime image drops the base image's unused `pip`.
- Trivy (`--ignore-unfixed`, HIGH/CRITICAL, vuln + secret): web 0, backend 0.
- Rollback: backend and web `e83bcec9dc605a83502a1d6d95dc432990e5b7d3` (no schema change).

## Member archive sweep (2026-11-01)
- Unit files: `infra/systemd/pubg-insight-archive.{timer,service}` (every 6 h, runs `python -m pubg_insight.archive.sweep` inside `pubg-insight-worker-1`).
- Install (host, after the backend release; strip CR from files copied from Windows):
  `sudo install -m 644 pubg-insight-archive.timer pubg-insight-archive.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now pubg-insight-archive.timer`
- First run by hand and check: `sudo docker exec pubg-insight-worker-1 /app/.venv/bin/python -m pubg_insight.archive.sweep` must print `errors: 0` and `snapshots` > 0 when members track a player; then `SELECT count(*), max(snapshot_date) FROM app.rank_snapshots;` and `systemctl list-timers pubg-insight-archive.timer`.
- Rollback: `sudo systemctl disable --now pubg-insight-archive.timer`; `app.rank_snapshots` can stay (older images ignore it).
- Limits: members are capped at the default player + 10 newest favourites; discovery is by nickname (a renamed player stops archiving until the name is updated).

### 2026-11-07 match consumer scale 1 -> 2 (user-approved)

First-analysis backlog: a new player's 32 recent matches each cost 9-14 s of CPU on one consumer (~6 min per player) and `/matches` plus telemetry are not rate limited by PUBG, so the shared budget was not the bottleneck. Production `worker` now runs `scale: 2` (host file edited with a `.before-scale2-*` backup; `up -d --no-build --no-deps worker` added `pubg-insight-worker-3`, `worker-2` untouched, both healthy, both completing jobs at 7-10 s). `worker-metered` stays at 1; parity stays at 1. The ETA module divides queue work by `Worker.count`, so estimates follow. Per-stage CPU cost (download vs JSON parse vs normalize vs persist) is not yet profiled.

### 2026-11-07 first-analysis CPU: telemetry re-serialization removed

Measured on synthetic 150k-event telemetry (desktop CPU; the OCI ARM host is about 2x slower): per match the old path parsed the download (0.63 s), re-serialized every event with `sort_keys` for dedupe (0.83 s), parsed and re-serialized every event again in `parse_telemetry_events` (0.99 s) and parsed every event a third time in `parse_combat_telemetry(strings)` (3.0 s) = about 5.5 s, matching the 9-14 s per job seen on the host. The new path passes the already-parsed events through (parse 0.17 s, combat 0.51 s) = about 2.1 s; results are asserted identical by `backend/tests/test_telemetry_fast_path.py` and the golden fixture replay. Dedupe keeps the canonical-string semantics. Each full match job now logs `match stages <id> {match, telemetry, normalize, persist, events}` through the RQ logger so the remaining cost (download vs parse vs persist) is read from `docker logs` instead of guessed. `backend-release.sh` now expects two `worker` containers and one `worker-metered`.

### 2026-11-07 backend fc36fb2 released

The first attempt stopped at the mandatory backup: root filesystem was 100% (Docker build cache 22.7 GB; `pg_dump` and the container health `exec` failed with `no space left on device`, which also left both match workers `unhealthy`). After the build cache was pruned by the operator the release ran: backup OK, no migration (head `20261106_0011`), api, 2 `worker`, 1 `worker-metered` on `fc36fb2`, smoke 200, anonymous admin 401, Web/PostgreSQL/Redis unchanged, rollback tag `1c61afa`. Live `match stages` per full match job (37-45k events): match 0.3-0.6 s, telemetry download+parse 1.1-1.9 s, normalize 0.8-1.1 s, persist 2.6-4.2 s, job 8-9 s with both consumers busy. Persist (PostgreSQL) is now the largest stage. Keep root disk free space as a release precondition (`df -h /`).

### 2026-11-07 host Compose drift (found while chasing the 1.5 s short-job overhead)

`backend-release.sh` builds and swaps images but never ships `infra/compose.production.yaml`; the host copy is edited by hand. The worker module preload (`rq worker -c pubg_insight.jobs.preload`) was released in three backend releases without reaching the host file, so the workers kept starting without it (worker parent process 50 MB resident, a fresh import of the job modules takes 2.7 s on the host, short jobs stayed at 1.6-1.9 s). The release PRECHECK now exits with code 3 when the rendered host Compose lacks `pubg_insight.jobs.preload`. Sync the host file (backup first, then `up -d --no-build --no-deps worker worker-metered`) before the next backend release.
