# PUBG Insight Architecture Baseline

**Status:** Phase 1 frozen architecture ownership contract

## Current implementation map — 2026-11-05

The ownership/authentication/parity boundaries below remain binding. Statements about what Phase 1 had not implemented describe that phase only. Current release identity and verification limits are tracked in [CURRENT_STATUS.md](CURRENT_STATUS.md), not inferred from this original baseline.

- Current public UI routes live in `apps/web/src/app/[locale]/(armory)/`; presentation is `apps/web/src/v2/`. The Armory is at `/`, with optional `/en`, and old `/v2` routes redirect 307 (`3b970f1`). Lab routes are `apps/web/src/app/[locale]/lab/` and remain production-gated.
- Astryx imports remain in `src/ui`; Motion and GSAP imports remain in `src/motion`, including `src/motion/v2` (ADR 0003). Current screen fonts and theme are governed by P18 amendments 12a–12d and ADR 0007, rather than the original system-font/dark-only design snapshots.
- Product REST still flows from Pydantic to `contracts/openapi.json`, generated TypeScript and `src/api`. Implemented endpoint families are listed in [API_CONTRACT.md](API_CONTRACT.md); these include combat/replay, mastery, rankings, maps, notices, patch notes and member archive/history beyond the original vertical slice.
- Patch discovery/extraction/review is under `backend/src/pubg_insight/patchnotes` and `services/patch_notes.py` (ADR 0005); `infra/systemd/pubg-insight-patchnotes.timer` schedules sync. The member sweep under `archive/` is scheduled by `pubg-insight-archive.timer`, collecting default/favorite players and rank snapshots (`af90a8c`). Both timers run every six hours with separate offsets; timer installation status requires live inventory.
- Map aggregates read already stored complete matchmaking rows and cache results. Global weapon ranking computes its heavy aggregate in a background thread, with Redis freshness/stale retention and a cross-process single-flight marker (`services/map_overview.py`, `services/weapon_ranking.py`, `64e0894`, `737a756`, `68941c1`). This is separate from RQ ingestion jobs.
- Next.js owns `/api/og/[kind]` (`parts`, `map`, `compare`, `match`) and account coordination routes under `/api/account/*`; these are not FastAPI product REST endpoints. OG rendering reads the product API through `API_INTERNAL_URL`, forwards the trusted Apache-set client IP, and serializes image rendering per web process. Last-good PNGs are bounded process-local memory, not durable storage; the parts card returns 503/no-store on an API outage when no remembered image exists (`8ea44cc`, `b9f97cc`, `87b582b`, `1c4868a`).
- Current display preference is browser-local `v2-theme`, unset=dark; the account API's stored `theme_mode` is a separate persistence capability. No JWT is stored there.

## Runtime topology

```text
Internet
  -> Apache2 :80/:443
      -> /api/auth/* -> Next.js / Better Auth
      -> /api/v1/*   -> FastAPI
      -> /*           -> Next.js

Next.js / Better Auth
  -> PostgreSQL auth schema
  -> Redis auth/abuse/session support

FastAPI
  -> PostgreSQL app schema
  -> Redis cache/RQ namespaces
  -> RQ worker
  -> PUBG Game Data Service / telemetry
```

## Ownership boundaries

### Database schema ownership (frozen)
- PostgreSQL is split into exactly two owning applications; no third owner exists.
- `auth` schema: Better Auth is the sole migration and write owner. Only Better Auth CLI/migrations (`pnpm exec auth migrate`) create, alter, or write `auth` tables. FastAPI/Alembic never creates, alters, writes, or ORM-maps any `auth` table. FastAPI never uses Better Auth table reads as an authentication shortcut; authentication crosses the boundary only via the JWT/JWKS contract below.
- `app` schema: FastAPI/SQLAlchemy/Alembic is the sole migration and write owner.
- Cross-schema direct writes are prohibited from both directions. The coupling between account lifecycle and application data is coordination (events/idempotent purge flows implemented in their later feature phase), not foreign-key or write coupling.
- Application tables refer to authenticated users only via the opaque `auth_subject` external identity key. No password, password hash, OAuth token, Better Auth session, or auth-row duplicate is stored in the `app` schema.
- Destructive migration and schema-reset rules remain owned by the Execution Protocol release gates; Phase 1 creates no production tables or migrations.

### Web
- Next.js App Router.
- UI shell and routing.
- Better Auth and account-management surfaces.
- Browser server-state through TanStack Query.
- Generated OpenAPI client boundary under `apps/web/src/api/`.
- Astryx direct imports confined to `apps/web/src/ui/`.
- Motion direct imports confined to `apps/web/src/motion/`.

### Backend
- FastAPI product REST API.
- Pydantic schemas are the REST contract source.
- PUBG API client, normalizer, telemetry parser, analytics, repositories, and RQ orchestration.
- SQLAlchemy application persistence.
- Alembic owns `app` schema migrations.

### Authentication boundary (frozen)
- Browser web session source of truth is the Better Auth HttpOnly cookie at Next.js. FastAPI never sets, reads, or replicates that cookie.
- FastAPI protected endpoints accept a short-lived Bearer JWT issued by the Better Auth JWT plugin and verify `iss`, `aud`, `exp`, `sub`, `kid`, and signature against Better Auth JWKS. An unknown `kid` triggers at most one bounded JWKS refresh per verification attempt.
- FastAPI never receives Better Auth signing private material; JWKS verification is the only trust path.
- JWTs are not persisted in localStorage or sessionStorage.
- Phase 1 freezes this boundary only; cryptographic verification implementation belongs to Phase 3.

### Routing ownership (frozen)
- `/api/auth/*` — Next.js/Better Auth exclusively. FastAPI serves nothing under `/api/auth/`.
- `/api/v1/*` — FastAPI exclusively. Better Auth account-management endpoints never appear under `/api/v1/`.
- `/*` — Next.js UI.
- Apache2 preserves this split in every environment; no runtime path bypasses it.

## Data flow

```text
PUBG API
  -> PubgClient
  -> Normalizer
  -> Internal domain model
  -> Telemetry parser
  -> Aggregator
  -> Repository/API
  -> generated frontend client
  -> TanStack Query
  -> UI
```

Raw upstream payloads do not cross directly into React components or aggregation formulas.

## Worker/runtime model
- API and RQ worker use the same Python package/image with different commands.
- RQ uses JSONSerializer, idempotent jobs, bounded retry, explicit timeouts, duplicate-ingestion protection, and failed registry handling.
- Redis namespaces remain separated (`auth:`, `cache:`, `rq:`, `abuse:`).
- The 2026-11-06 source change isolates player/summary jobs on `pubg-insight-metered` (one worker) from match/backfill (one worker), using ordinary RQ heartbeat/dequeue behavior and a bounded 65-second request-budget wait. See [ADR 0008](adr/0008-metered-worker-recovery.md) for transaction release, cooldown and rollback compatibility. This describes the candidate configuration, not a new production observation.
- The 2026-11-06 crawler-protection candidate makes HTTP ProductService instances read-only unless a server-verified, IP/resource-bound guest acquisition grant exists (ADR0009). Next.js owns `/api/pubg/verify`, verifies Turnstile and issues ten-minute opaque Redis grants; these confer no account identity. SSR/OG never forward grants. Trusted jobs retain the shared PUBG budget. Deployed as1c61afa on2026-11-06 after fullParity acceptance. Temporary Apache GPTBot/l9scan containment was retired after the live grant boundary passed.

## Environment parity

### Local Fast
- Next.js host process.
- FastAPI host process.
- PostgreSQL/Redis/Mailpit via Docker.

### Local Parity
- Production Next.js image.
- Production FastAPI image.
- Same worker image.
- Same PostgreSQL/Redis versions.
- Apache-compatible proxy path.

### OCI Production
- Host Apache2.
- Next.js and FastAPI bind to loopback/private container network only.
- PostgreSQL and Redis are not public.
- RQ is private.
- Resend, real OAuth credentials, Turnstile, TLS, and backups are production adapters/configuration, not alternate application code.

## Monorepo policy
No Turborepo or Nx in Phase 0. Cross-platform task orchestration is provided only by `tools/projectctl.py`.

## Architecture change rule
This document materializes the approved protocol. Any future change to an ownership boundary, authentication boundary, API source-of-truth direction, runtime topology, or data flow requires the accepted ADR/Exception path before implementation.

## Phase 1 review statement
Fresh architecture review (2026-09-09) confirms: the DB ownership table, identity-reference rule, authentication/JWT/JWKS boundary, and routing ownership above introduce no contradiction with the Phase 0 baseline or the Execution Protocol; they make the previously prose-level invariants explicit and testable. No Phase 3 auth runtime, Phase 4 ingestion, or Phase 2 UI work was pulled forward.
