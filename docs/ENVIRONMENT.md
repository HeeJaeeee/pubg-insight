# PUBG Insight Environment Contract

**Status:** Current environment contract reconciled 2026-11-05; September acceptance records below are historical

Current production observations and their verification limits are recorded in [current status](CURRENT_STATUS.md); see [available history](CHANGELOG.md) for later releases. The 2026-11-05 read-only inventory observed Web `35db219b7c8b47bed052a31e0be5aa3461296850`, API and three workers `41d493e2e8adfc93edcc5cb33561df665a395e34`, and app Alembic head `20261101_0010`. This does not recertify the old whole-product acceptance matrix.

## Local port inventory
Fresh probe on 2026-09-08 KST found these project-selected ports free at probe time:

| Purpose | Port |
|---|---:|
| Next.js | 3000 |
| FastAPI | 8000 |
| PostgreSQL host mapping | 55432 |
| Redis host mapping | 56379 |
| Mailpit web UI | 58025 |
| Mailpit SMTP | 51025 |
| Local parity Apache | 18080 |

These are defaults, not a promise that the ports remain free. Preflight must re-check conflicts before starting services.

The same probe observed unrelated listeners including 135, 445, 1521, 3306, 5040, 5357, 7070, 33060, 2030, 5500, 6463, 7676, and 29999. PUBG Insight must not reuse or alter those services.

## Toolchain invocation
The September host probe found two Node installations and an older WinGet Node 24.13.1 `pnpm` shim; it verified `corepack pnpm` under the frozen Node 24.14.0. The November font acceptance instead recorded host Node 24.19. Repository engines and Dockerfiles still pin Node 24.14.0/pnpm 10.18.0; `projectctl doctor` checks the actual runtime pairing. Recheck the host rather than treating the September inventory as current.

Fresh 2026-11-05 `doctor`: 9 passing/5 failing checks, including Node 24.19, uv 0.12.23, pnpm 10.18.0 using the mismatched Node, Docker CLI 29.8.1 without a responding Linux daemon, and the raw-CRLF protocol hash mismatch. Local Docker-backed gates are therefore not certified by this documentation audit; the pins and checks remain unchanged.

## Environment separation
### Local Fast
- Next.js and FastAPI run on the host for fast iteration.
- PostgreSQL, Redis, and Mailpit run in Docker.
- Apache is optional.

### Local Parity
- Production web/backend images.
- Same backend image for API and RQ worker with different commands.
- PostgreSQL 18.6 and Redis 8.10.1.
- Apache-compatible proxy path.
- Production-like build, health, migration, auth proxy/header behavior.

### OCI Production
- Approved host: OCI `ap-chuncheon-1`, ARM64/aarch64, with Apache2 terminating public HTTP/TLS.
- Canonical public origin: `https://pubginsight.com`; `www.pubginsight.com` is redirect-only.
- DNS root resolves to the approved OCI endpoint and `www` is a CNAME to the canonical root.
- Apache exposes only public ports 80/443. Next.js binds only `127.0.0.1:15000 -> 3000`; FastAPI binds only `127.0.0.1:15001 -> 8000`.
- PostgreSQL, Redis, and RQ worker have no host port publication and remain on the project-private Docker network.
- The production certificate covers both root and `www`, is managed by Certbot, and renewal is verified with a successful dry-run.
- HTTP root/www redirect permanently to the canonical HTTPS root. HTTPS `www` redirects permanently to the canonical HTTPS root.
- Production HSTS is bounded to `max-age=15552000`; `includeSubDomains` and `preload` are intentionally absent.
- `/.well-known/acme-challenge/` remains available over HTTP from the dedicated ACME webroot so certificate renewal does not depend on the application upstream.
- Current repository container memory limits are: web `1536m`, API `1024m`, match/backfill worker `2048m` (one), metered worker `2048m` (one), PostgreSQL `1024m`, Redis `256m`. The two-worker topology is the 2026-11-06 source candidate; the dated production inventory above remains unchanged until deployment. API and both workers explicitly receive the same PUBG budget/reserve variables. No CPU caps are introduced.
  - API was `384m` until 2026-11-03 (`3d0d7bb`); production OOM kills prompted the increase to `1024m`. The underlying analytics memory cost was not resolved by that limit increase.
  - Worker was `512m` until 2026-09-29. Production `dmesg` showed memory-cgroup OOM kills of the RQ work horse (anon-rss ≈ 488 MB) while parsing large match telemetry, which left those matches unanalysed. The host has 24 GB; three 2 GB workers stay inside it with the other tenants.
  - Web was `384m` until 2026-11-02. It idled at ~250 MiB, and rendering link-preview images (next/og: Satori + resvg) pushed it over: the kernel OOM-killed it at 14:12:07 KST, and Apache answered `/api/og/parts` with 502/503 (`busy.json`) while it restarted. 768m was not enough either: the renderer's wasm heap grows by ~330 MB on the first burst and then stays flat (measured locally over 3x15 concurrent map cards: 418/426/441 MB RSS), so with the ~250 MiB server the container peaked over 768 MiB. Cards render one at a time behind one route handler; the map density layer is a single PNG. Production after the raise (8 bursts of 15 concurrent cards, web b9f97cc): 0 restarts, anon memory settles at 750-850 MiB.
- Mailpit is disabled in production.
- Resend, real OAuth, real Turnstile, DNS/TLS, and object-storage backup are production configuration/adapters.
### Historical P21 environment acceptance (2026-09-25)

The following identities, backup and performance measurements apply to P21, not the November production snapshot above:

- At P21 acceptance the runtime was `461f79807b93d3a3bb5a908df35a46e397c130d6`; its immediate rollback target was P19 `3c337b68bc361bd69f89ae0b5e8cc3d494292d68`.
- P21 production image IDs: Web `sha256:5d4d75677e24de53898a005e03c72ac12ea2579c010e4134165aee881fa89b3e`; Backend/API/worker `sha256:f92fad5b216d0e18ddc7a79ab721d01e5d15ce1bcb1af9f744fc412d39cc93f9`.
- P21 app schema was at additive Alembic head `20260922_0004`; PostgreSQL/Redis pins remain 18.6 / 8.10.1. `app.serving_cache_snapshots` is the normalized persistent cache table; raw PUBG provider payloads are not stored there.
- PostgreSQL container/volume and Redis container/volume identities remained unchanged through the P21 -> P19 -> P21 application-only rollback/forward drill. No reset, reseed, truncate, restore-over-active, or Alembic downgrade occurred. The schema-v2 production rollback proof preserves Alembic and authoritative captured counts exactly while allowing only the explicitly allowlisted serving-cache table to be non-decreasing.
- P21 OCI PostgreSQL backup/restore acceptance included private Object Storage, verified isolated restore, active-state preservation, enabled persistent daily/weekly timers, and its pre-release backup (`34,269,652` bytes; SHA-256 `16a941503602d995389c2c2f5a94d8d7d241cbb3ee978e00d216de2ed3f195ae`).
- P15P runtime policy defaults: player refresh 300 s; normalized summary cache TTL 600 s; current-season identity TTL 21600 s; browser product staleTime 300 s; query retention 24 h; revisioned official assets one-year immutable caching. Auth/session/token/PII responses remain no-store.
- Historical post-activation repeat measurements were approximately 1.001 s player, 0.131 s current season, 0.154 s ranked, and 0.131 s lifetime versus P15A baselines of ~3.03 / 0.67 / 0.63 / 0.47 s.
- Kakao remains a first-class direct social sign-in method alongside Google/Discord. Parser and metric-definition versions remain `1.0.0`; public API response schemas remain unchanged by P15P.

### Current cache and parser boundaries (2026-11-05 source audit)

Backend settings defaults are automatic player refresh 900 s, manual refresh cooldown 120 s, summary TTL 1800 s and current-season identity TTL 21600 s. Production Compose explicitly defaults automatic/manual refresh to 1800/1200 s; `.env.example` instead supplies automatic refresh 300 s and summary TTL 600 s. Effective runtime overrides require environment-specific inspection. Browser public-product staleTime remains 300 s and retention 24 h. Empty leaderboard cache TTL is 300 s; populated leaderboard TTL is 1800 s.

Analytics parser/metric provenance remains `1.0.0`/`1.0.0`. Combat replay separately uses `TELEMETRY_VERSION = 3`, with older version-2 rows still servable. These are different version contracts.

## Phase 16 local acceptance boundary

Phase 16 was accepted against the development checkout on 2026-09-22 KST. It changes only the Web information architecture, visual asset presentation, and progressive-rendering behavior; it does not change production topology, public API schemas, parser/metric semantics, database schema, or the accepted Phase 15-P cache/SWR defaults.

Fresh P16 acceptance used:
- production `next build` from the P16 worktree;
- PostgreSQL/Redis Local Fast dependencies on the existing named volumes and Alembic head `20260922_0004`;
- a host-specific Mailpit SMTP override of `51125` because Windows reported TCP `50967-51066` as an excluded range, which contains the default `51025`; this is a verification-host exception, not a new repository default;
- Phase 8 production-build browser/Web Vitals 32/32 PASS;
- P16 browser acceptance 6/6 scenarios producing 18 Home/Player/Dense screenshots for 390/1024/1440 × Dark/Light;
- locally materialized official PUBG.com rich weapon assets with revision `pubg-com-2026-09-22` and one-year immutable caching only when that revision query is present.

Phase 17 completed that separate immutable promotion for Phase 16 and was the immediate P19 rollback target. Phase 19 subsequently promoted the accepted Phase 18 corrective image-led UI/UX result to production source SHA `3c337b68bc361bd69f89ae0b5e8cc3d494292d68`, preserving the same PostgreSQL/Redis instances, named volumes, and Alembic head.

## Phase 20 local acceptance boundary

Phase 20 was accepted in the development checkout and then promoted unchanged at runtime-source level through Phase 21. It did not mutate production topology, backend/API/schema/parser/metric semantics, database state, dependencies, or migrations.

Fresh P20 checkout acceptance uses:
- official rich weapon revision `pubg-com-2026-09-24`;
- 64 provenance-tracked local official rich weapon renders, including 27 newly materialized official WebP assets for previously missing/silhouette-heavy categories;
- complete Web regression: 69 files / 383 tests PASS;
- TypeScript typecheck PASS and production Next.js build PASS;
- independent Playwright acceptance 7/7 across 390/1024/1440 × Dark/Light plus reduced-motion final-state equivalence;
- 18 Home/Player/Dense screenshots from the P20 acceptance matrix;
- no runtime external rich-image hotlinks in the P20 browser acceptance;
- no normal-user exposure of the frozen P20 forbidden implementation vocabulary/raw identifier set;
- six still-unverified production-observed weapon IDs retained internally on the unknown fallback with no fabricated name or image.

Phase 21 promoted the exact P20 runtime source `461f79807b93d3a3bb5a908df35a46e397c130d6` to production. Its real-origin 7/7 acceptance, OCI backup/isolated restore, and P21 -> P19 -> P21 rollback proof were GREEN at that time. Later releases supersede that runtime; these historical results are not fresh November acceptance.

## Configuration rule
Application code is identical across environments. Only hostnames, ports, secrets, providers/adapters, TLS, logging verbosity, volumes, and resource/restart policy may vary.

## Legal operator identity (v2 privacy policy / terms)

The product legal pages (`/privacy`, `/terms`, optionally under `/en`) publish the operator identity that the operator provided. Legacy `/v2` paths redirect to the canonical routes. Identity is set in `apps/web/src/v2/legal/operator.ts` (`PUBLISHED_OPERATOR`). Build-time env can override it:

- `NEXT_PUBLIC_LEGAL_OPERATOR_NAME`: operator (representative) name or trade name.
- `NEXT_PUBLIC_LEGAL_CONTACT_EMAIL`: privacy contact / rights-request address.
- `NEXT_PUBLIC_LEGAL_PRIVACY_OFFICER` (optional): privacy officer name; defaults to the operator (개인정보 보호법 제31조 제2항).
- `NEXT_PUBLIC_LEGAL_CONTACT_PHONE` (optional).

If both the published values and the env are empty, the pages render a visible "설정 필요" warning.

The privacy policy also states two retention periods that are operational, not enforced in code: security events and web-server access logs are kept for 3 months. Host log rotation must keep them at or below that.

## Secrets
Only names/default-safe placeholders are tracked in `.env.example`.
Real API keys, OAuth secrets, Better Auth secrets, DB/Redis passwords, Resend keys, Turnstile secrets, and production runtime secrets must not be committed.

## Historical local runtime verification (2026-09-09)
The September continuation probes confirmed Docker CLI/server 29.7.2 and Compose v5.5.1 on `desktop-linux`, with Linux kernel `6.18.33.2-microsoft-standard-WSL2`. All 14 `projectctl doctor` checks passed then. The earlier Virtual Machine Platform/reboot blocker was resolved in that environment.

Local Fast dependency startup, real dependency health, API/worker connectivity, and Local Parity require fresh evidence when applicable. The current continuation target is defined by `.agent/workplan.json`, not this historical probe. `projectctl doctor` probes the daemon rather than treating CLI presence as sufficient; no mock GREEN is allowed.
