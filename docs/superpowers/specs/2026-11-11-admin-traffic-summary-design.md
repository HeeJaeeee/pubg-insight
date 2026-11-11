# Admin traffic summary — design

Date: 2026-11-11. Owner request (same day): with the zone DNS-only (ADR 0012) the Cloudflare Traffic tab no longer sees requests; show a comparable summary inside the Admin area. Approved approach: host timer → Redis → FastAPI → admin panel.

## Goal and success criteria

An administrator opens the existing admin user page and sees, without SSH or the Cloudflare dashboard, how the site is being used. Done when:

* the panel shows, for the last 24 hours and the last 7 days: total requests, approximate unique visitors, status-class split (2xx/3xx/4xx/5xx), bytes sent, top 10 paths, top 10 referrer hosts, and the human / known-bot split;
* the data is at most 10 minutes old and the panel says when it was computed; when the data is missing or stale it says so instead of showing zeros;
* nothing personally identifying leaves the host: client IPs are used only to count distinct visitors and are never stored or returned;
* a non-admin or a signed-in admin without two-factor gets 401/403 exactly like `/api/v1/admin/pubg-usage`.

Not in scope: Cloudflare Web Analytics numbers (needs a Cloudflare API token), WAF/security events (no equivalent), GeoIP countries (no database on the host), historical retention beyond 7 days.

## Components

1. **Aggregator** `infra/ops/pubg-traffic-summary.py` (Python stdlib only, runs on the OCI host). Reads `/var/log/apache2/other_vhosts_access.log` plus rotated `.1` and `*.gz` for the 7-day window, keeps lines for `pubginsight.com`/`www.pubginsight.com`, and parses timestamps with their `%z` offset. Self-traffic is dropped entirely: loopback, the host's own public address `158.179.173.213` (release smokes and container calls to the public name loop back through Apache since the DNS switch) and the Docker bridge range `172.16.0.0/12`. Static asset paths (`/_next/`, `/assets/`, `/fonts/`, `/demo/`, `/favicon.ico`) still count as requests and bytes but are excluded from the top-path list. Output is one JSON document (schema below) printed to stdout. Pure function `summarize(lines, now)` is unit-tested; file reading is a thin wrapper.
2. **Publisher** `infra/ops/pubg-traffic-publish.sh` + systemd `pubg-traffic.service` / `pubg-traffic.timer` (every 5 minutes, `Persistent=false`). Pipes the aggregator into Redis with `docker exec -i -e REDISCLI_AUTH pubg-insight-redis-1 redis-cli -x SETEX traffic:summary 1800`. The JSON goes on stdin (`-x` makes stdin the last argument, which for `SETEX` is the value). The password never appears on any command line (`ps`-visible): the unit loads `REDIS_PASSWORD` from the root-only `/etc/pubg-insight/production.env` through `EnvironmentFile=`, the script exports it as `REDISCLI_AUTH`, and `docker exec -e REDISCLI_AUTH` (name only, no `=value`) makes Docker copy the value from the caller's environment; that behaviour is verified on the host before the unit is enabled. Failure leaves the previous key to expire; the panel then shows "no recent data".
3. **API** `backend/src/pubg_insight/api/traffic_routes.py`: `GET /api/v1/admin/traffic`, `Depends(require_admin)`, reads `traffic:summary`, validates it with a Pydantic `TrafficSummaryResponse` (added to `contract.py` so OpenAPI types flow to the web client), sets `stale: true` when `generated_at` is more than 15 minutes old (the aggregator runs every 5 minutes, so "at most 10 minutes old" is the normal case and 15 minutes is the testable alarm line), returns `{available: false}` when the key is absent, expired or fails validation, and when Redis is down (same degrade as `_unavailable` in `pubg_usage_routes.py`). Registered next to `admin_usage_router`.
4. **Web** `apps/web/src/api/traffic.ts` (copy of the `pubgUsage.ts` pattern, poll 60 s) and `apps/web/src/v2/scenes/admin/TrafficPanel.tsx`, rendered under `<PubgUsagePanel />` in `UserAdmin.tsx`. Existing v2 tokens, no new boxes or helper sentences (ADR 0004). Korean and English strings through the existing i18n files. A link to the Cloudflare Web Analytics dashboard sits in the panel footer for the visitor / Web Vitals numbers.

## Data contract (`traffic:summary`)

```json
{
  "generated_at": 1780000000,
  "windows": {
    "24h": {"covered_since": 1779990000, "visitors_since": 1779990000,
            "requests": 0, "visitors": 0, "bytes": 0,
            "status": {"2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0},
            "bots": 0, "humans": 0,
            "top_paths": [{"path": "/", "count": 0}],
            "top_referrers": [{"host": "google.com", "count": 0}]},
    "7d": "same shape as 24h"
  }
}
```

Paths are normalized by **allow-list, not by patterns**, so nicknames cannot leak: the query string is dropped, a leading locale segment (`/en`) is stripped, and every remaining segment that is not in a fixed list of static route words is replaced with `:id`. The word list is derived from the app, not guessed: the static directories under `apps/web/src/app` (`players`, `matches`, `maps`, `leaderboards`, `weapons`, `notices`, `patch-notes`, `admin`, `account`, `login`, `compare`, `og`, ...) and the static segments of the FastAPI routes in `backend/src/pubg_insight/api` (`api`, `v1`, `players`, `matches`, `favorites`, `leaderboards`, `combat`, `replay`, `mastery`, `weapons`, `attachments`, `seasons`, `current`, `lifetime`, `ranked`, `refresh`, `maps`, `notices`, `patch-notes`, `me`, `admin`, ...). Dynamic positions in those routes are `[platform]`, `[playerName]`, `[matchId]`, `[map]`, `[kind]` (web) and `{platform}`, `{player_name}`, `{account_id}`, `{match_id}`, `{shard}`, `{game_mode}`, `{weapon_item_id}`, `{comparison_id}`, `{map_name}`, `{news_id}`, `{notice_id}` (API); platform words (`steam`, `kakao`, `psn`, `xbox`) are kept, so `/en/players/steam/Nick/matches/abc` becomes `/players/steam/:id/matches/:id` and `/api/v1/players/steam/Nick/seasons/current` becomes `/api/v1/players/steam/:id/seasons/current`. A test feeds one fixture line per form (locale-prefixed page, un-prefixed page, `/api/v1/...`, `/api/og/...`, unknown route) and asserts that no input nickname appears anywhere in the output JSON. Bots are identified by a fixed User-Agent substring list (bot, crawler, spider, GPTBot, ClaudeBot, curl, python-requests, …); everything else is "human". Visitors = distinct client addresses per window, an approximation (NAT, mobile carriers) and labelled "approx" in the UI. Referrers exclude `pubginsight.com` / `www.pubginsight.com` (internal navigation). Until 2026-11-18 the 7-day window includes log lines written while the zone was proxied (before about 23:45 KST on 2026-11-11), where the client field held Cloudflare edge addresses, so visitor counts for them are meaningless: each window carries `covered_since` (the earliest line it actually used) and `visitors_since` (the later of `covered_since` and the fixed cutover constant `2026-11-11T23:45+09:00`); visitors are counted only from `visitors_since` and the panel shows that timestamp next to the figure.

## Error handling

Missing/unreadable log, empty window, or malformed lines: skip the line, never raise; an empty window yields zeros with a fresh `generated_at`. Aggregator or `redis-cli` failure: no Redis write, systemd marks the unit failed (visible in `systemctl --failed`), the panel degrades through the TTL. API never 500s on bad cached data.

## Testing

* Aggregator: fixture log (plain + rotated, other vhosts, loopback, malformed line, nickname path, referrer variants) → exact expected JSON; empty-window case.
* API: Pydantic round-trip; absent key, invalid JSON, schema-invalid payload → `available: false`; 401/403 gate parity with `test_phase9_security_abuse`-style admin tests; OpenAPI regenerated (`contracts/generated/api.d.ts` stays generated, not hand-edited).
* Web: panel renders the populated, stale and unavailable states; existing web suite stays green.
* Ops: `tests/ops` check that the unit/timer files exist, no command line in the publisher contains `-a ` or `REDISCLI_AUTH=`, the publisher never echoes the password, and the aggregator imports no third-party package.
* Line endings: `.gitattributes` forces LF for `infra/ops/**` (systemd units, scripts) so a CR cannot break `ExecStart=` parsing; a test asserts `git archive` output for those files has no CR.

## Rollout (each step separately confirmed with the owner)

1. Merge code; backend release (new endpoint only, no migration; `infra/release/backend-release.sh`, which needs the daily backup proof and rollback evidence per `docs/quality/RELEASE_RUNBOOK.md`; ask-first per owner rule) and web release (`infra/release/web-release.sh`). The order does not matter: the web client treats a 404 or `available: false` as "no data yet".
2. Install the systemd timer on the host (infra change on the shared host; its own owner confirmation), run the publisher once by hand, check `redis-cli TTL traffic:summary`, then enable the timer.
3. Open the panel as an administrator; compare its 24 h request total with `infra/ops/pubg-traffic-report.sh` output.

Rollback: disable the timer (the key expires in at most 30 minutes); the API and panel degrade to "no recent data"; code rollback follows the standard release rollback.
