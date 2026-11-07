# Maintenance mode (admin-only access) — plan

Owner request 2026-11-07: a service maintenance function and screen; while it is on only administrator accounts may use the site. Implement, enable it, then run `VACUUM FULL app.damage_evidence` (table lock) and switch it off. Plan, design and verification are reviewed by the advisor.

## Requirements

1. One switch. While on, every visitor except a signed-in administrator with active two-factor sees a maintenance screen (HTTP 503, `Retry-After`, `Cache-Control: no-store`, `noindex`). Administrators use the whole site normally and see that the mode is on.
2. The switch must not depend on the table being vacuumed or on PostgreSQL application tables: the flag lives in Redis.
3. Fail-open on infrastructure error (Redis unreadable means no maintenance screen), because the site being unreachable by mistake is worse than a missed maintenance window. A dead-man expiry makes forgotten maintenance end by itself.
4. Lock-out recovery without the web UI: a one-line operator command.
5. Same gate on every public surface: Next.js pages (`proxy.ts`), the FastAPI `/api/v1/*` surface, and nothing else changes for static assets, `/_next`, `/health/*` (health checks and release smoke tests keep passing), `/api/auth/*` (administrators must be able to sign in) and the maintenance screen itself.
6. UI follows ADR 0004 (no decorative pills, boxes or helper sentences) and the v2 dark visual language; ko and en.

## Design

### Flag

Redis key `service:maintenance`, JSON `{"enabled": true, "message": "...", "until": "<ISO-8601 or null>", "set_by": "<account id>", "set_at": "<ISO>"}`. Written with `EX` = 6 h by default (maximum 24 h, dead-man switch). Absent key means off. A malformed value is treated as off.

### FastAPI (backend)

* `serving/maintenance.py`: `read_state(redis) -> MaintenanceState | None`, `write_state`, `clear_state`; all Redis errors are swallowed to "off".
* `GET /api/v1/maintenance` (public, always allowed): `{enabled, message, until}`; used by the admin page and the maintenance screen.
* `PUT /api/v1/admin/maintenance` and `DELETE /api/v1/admin/maintenance`: `require_admin` (Better Auth JWT, role admin, two-factor). `message` max 300 chars, `until` optional and in the future, TTL clamp.
* Middleware `maintenance_guard` registered before the admission limiter: when the flag is on and the path starts with `/api/v1/` and is not `GET /api/v1/maintenance`, require a valid admin principal from the `Authorization` header (the same verifier and role rules as `require_admin`); otherwise answer 503 `{"detail": {"code": "MAINTENANCE_MODE", "message": ...}}` with `Retry-After`. `/health/*` is untouched.
* The pydantic models feed the generated OpenAPI contract and the generated web types (no hand-written duplicate interface).

### Next.js (web)

* `proxy.ts` (runs for page requests only; its matcher already excludes `/api`, `/health`, `/_next`, assets): read the flag from Redis (ioredis, short in-process cache of 2 s). If on:
  * allow when the request carries a session cookie and an internal call to `/api/auth/get-session` (3 s cache keyed by a hash of the cookie, capped) returns a user with role admin and `twoFactorEnabled`;
  * otherwise return the maintenance response and stop (no locale handling, no SSR, no API calls).
* The maintenance response is a self-contained route handler `app/maintenance/route.ts` rendered as one HTML document with inline CSS (no JavaScript, no chunks, so it still works when bundles are not reachable), status 503, language chosen from the path prefix or `Accept-Language`, ko default.
* `/admin/maintenance` page (client component, same pattern as `PubgUsagePanel`): current state, a message field, an optional end time, a single primary button (turn on / turn off), a confirmation step before turning on, result shown inline. Link from the admin pages.
* Admin indicator: `proxy.ts` sets a request header `x-pi-maintenance: on` for allowed administrators; the root locale layout renders one thin strip above the header (text plus link to `/admin/maintenance`). It is not rendered for anyone else (they never get this far).

### Maintenance screen design

Dark canvas `#0b0e10`, brand insignia at the top left like the site header, one heading ("점검 중입니다" / "Under maintenance"), one sentence from the message field (default: "서비스 안정화를 위한 점검을 진행하고 있습니다."), and, only when `until` is set, one line "예상 종료 HH:MM KST". No buttons, no pills, no helper copy. Yellow signal color only for the single accent line. Contrast and viewport meta for mobile; no horizontal scroll at 360 px.

### Operator recovery

`tools/ops/maintenance.py` (`on|off|status`), executed on the host through the API container (`docker exec pubg-insight-api-1 /app/.venv/bin/python -m pubg_insight.serving.maintenance off`), uses the container's Redis settings and never prints them. The module has a `__main__` entry.

### Workers

While the table is rewritten the match workers are stopped by the operator (`docker stop pubg-insight-worker-2 pubg-insight-worker-3`), queued jobs stay in Redis and resume when started. Not part of the app gate.

## Verification

1. Unit tests: state parsing, TTL clamp, fail-open, guard allow/deny matrix (anonymous, user, admin without 2FA, admin with 2FA, expired token), allowlist (`GET /api/v1/maintenance`, `/health/*`).
2. Web tests: proxy decision function (flag off, on without cookie, on with admin, on with non-admin, session endpoint failure keeps the maintenance screen, Redis failure lets the request through), maintenance route returns 503 + headers + both languages, admin page behaviour.
3. Live before the lock: turn the mode on, then check as anonymous: `/`, a player page, `/api/v1/players/...`, `/api/v1/leaderboards/...` all 503 with the maintenance body; `/health/ready`, `/_next/static/...` and `/api/auth/get-session` stay 200; as administrator (browser): pages and API work and the strip shows; turn it off and check recovery. Browser check of the maintenance screen at 1440 and 360 px.
4. Only then: stop match workers, `VACUUM FULL app.damage_evidence` in the background with a log, monitor lock and disk, `ANALYZE`, start workers, switch the mode off, verify smoke and a player page.

## Risks and answers

* Admin session lookup fails while the mode is on: administrators see the maintenance screen and use the operator command; the dead-man expiry ends the mode within 6 h at most.
* The proxy's internal session call adds latency only during maintenance and only for requests that carry a session cookie.
* Cloudflare may serve its own page for 5xx: the response is `no-store` and carries a body; checked live.
* Release and smoke tests: `/health/ready` and the release smoke URLs would turn 503 during maintenance (`HOME`, `PLAYER`...). Releases are not run while the mode is on; the runbook says so.
