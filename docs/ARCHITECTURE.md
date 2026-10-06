# PUBG Insight Architecture Baseline

**Status:** Phase 1 frozen architecture ownership contract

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
