# ADR 0011 — Service maintenance mode (administrators only)

Status: accepted 2026-11-07 (owner request). Plan: `docs/plans/2026-11-07-maintenance-mode.md`.

## Decision

One Redis key, `service:maintenance` (JSON `{enabled, message, until, set_by, set_at}`, always with an expiry of at most 24 h, default 6 h), switches the whole public service to administrator-only access. The key is in Redis, not PostgreSQL, so it works while application tables are locked. Every Redis problem reads as "off" (fail open): a broken flag must not take the site down. The expiry is a dead-man switch.

Gates (all read the same flag):

* **FastAPI** `maintenance_guard`, the outermost middleware: every `/api/v1/*` request except `GET|HEAD /api/v1/maintenance` needs a bearer token that passes the same administrator rule as `require_admin` (role `admin` and `twoFactorEnabled`), otherwise 503 `MAINTENANCE_MODE` with `Retry-After`. It opens no database session; the flag read is cached 1.5 s per process.
* **Next.js `proxy.ts`**, for page requests: anyone but an administrator gets a self-contained 503 HTML screen (`no-store`, `noindex`, `Retry-After`). Administrator means a session cookie whose `/api/auth/get-session` reports role admin with two-factor (the shared `isAdminActionPermitted`), cached 3 s per cookie hash. The login page stays open so administrators can sign in. The proxy strips any client-supplied `x-pi-maintenance` header and sets it only for administrators; the root layout shows one thin strip when it is present.
* **Browser client**: public product reads carry no credentials, so on a `MAINTENANCE_MODE` 503 a signed-in browser retries once with its service token and keeps attaching it after the first success (`fetchWithMaintenanceBypass`). Non-administrators are refused again; nothing is sent when nobody is signed in.

Control: `GET|PUT|DELETE /api/v1/admin/maintenance` (administrator only) and the page `/admin/maintenance`. Operator recovery without the UI: `docker exec pubg-insight-api-1 /app/.venv/bin/python -m pubg_insight.serving.maintenance status|off`.

Left open on purpose, documented: `/health/*` (container health and smoke tests), `/_next` and static assets, `/api/auth/*` (administrator sign-in), `/api/og/*` (its backend fetch gets 503, so cards fall back), `/api/account/*` (needs a session anyway) and `/api/pubg/verify`.

## Consequences

* Release smoke tests that fetch pages or `/api/v1` fail while the mode is on; releases are not run in maintenance.
* The mode does not pause background workers; operators stop them for jobs that lock tables.
* The flag format is parsed in Python and TypeScript from one shared fixture (`tests/fixtures/maintenance_flag.json`).
