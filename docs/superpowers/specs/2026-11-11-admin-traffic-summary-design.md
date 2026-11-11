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

1. **Aggregator** `infra/ops/pubg-traffic-summary.py` (Python stdlib only, runs on the OCI host). Reads `/var/log/apache2/other_vhosts_access.log` plus rotated `.1` and `*.gz` for the 7-day window, keeps lines for `pubginsight.com`/`www.pubginsight.com`, drops loopback clients (health checks) and lines with a `/_next/`, `/assets/` or `/fonts/` path for the top-path list only (they still count as requests and bytes). Output is one JSON document (schema below) printed to stdout. Pure function `summarize(lines, now)` is unit-tested; file reading is a thin wrapper.
2. **Publisher** `infra/ops/pubg-traffic-publish.sh` + systemd `pubg-traffic.service` / `pubg-traffic.timer` (every 5 minutes, `Persistent=false`). Pipes the aggregator into `redis-cli SET traffic:summary <json> EX 1800` through `docker exec pubg-insight-redis-1`, reading the Redis password from `/etc/pubg-insight/production.env` (root-only), never printing it. Failure leaves the previous key to expire; the panel then shows "no recent data".
3. **API** `backend/src/pubg_insight/api/traffic_routes.py`: `GET /api/v1/admin/traffic`, `Depends(require_admin)`, reads `traffic:summary`, validates it with a Pydantic `TrafficSummaryResponse` (added to `contract.py` so OpenAPI types flow to the web client), returns `{available: false}` when the key is absent, expired or fails validation, and when Redis is down (same degrade as `_unavailable` in `pubg_usage_routes.py`). Registered next to `admin_usage_router`.
4. **Web** `apps/web/src/api/traffic.ts` (copy of the `pubgUsage.ts` pattern, poll 60 s) and `apps/web/src/v2/scenes/admin/TrafficPanel.tsx`, rendered under `<PubgUsagePanel />` in `UserAdmin.tsx`. Existing v2 tokens, no new boxes or helper sentences (ADR 0004). Korean and English strings through the existing i18n files. A link to the Cloudflare Web Analytics dashboard sits in the panel footer for the visitor / Web Vitals numbers.

## Data contract (`traffic:summary`)

```json
{
  "generated_at": 1780000000,
  "windows": {
    "24h": {"requests": 0, "visitors": 0, "bytes": 0,
            "status": {"2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0},
            "bots": 0, "humans": 0,
            "top_paths": [{"path": "/", "count": 0}],
            "top_referrers": [{"host": "google.com", "count": 0}]},
    "7d": {}
  }
}
```

Paths are normalized: query string dropped, `/players/<platform>/<name>` and `/matches/<id>` collapsed to `/players/:platform/:name` and `/matches/:id` so player nicknames never appear in the summary. Bots are identified by a fixed User-Agent substring list (bot, crawler, spider, GPTBot, ClaudeBot, curl, python-requests, …); everything else is "human". Visitors = distinct client addresses per window, an approximation (NAT, mobile carriers) and labelled "approx" in the UI.

## Error handling

Missing/unreadable log, empty window, or malformed lines: skip the line, never raise; an empty window yields zeros with a fresh `generated_at`. Aggregator or `redis-cli` failure: no Redis write, systemd marks the unit failed (visible in `systemctl --failed`), the panel degrades through the TTL. API never 500s on bad cached data.

## Testing

* Aggregator: fixture log (plain + rotated, other vhosts, loopback, malformed line, nickname path, referrer variants) → exact expected JSON; empty-window case.
* API: Pydantic round-trip; absent key, invalid JSON, schema-invalid payload → `available: false`; 401/403 gate parity with `test_phase9_security_abuse`-style admin tests; OpenAPI regenerated (`contracts/generated/api.d.ts` stays generated, not hand-edited).
* Web: panel renders the populated, stale and unavailable states; existing web suite stays green.
* Ops: `tests/ops` check that the unit/timer files exist, the publisher never echoes the Redis password, and the aggregator imports no third-party package.

## Rollout (each step separately confirmed with the owner)

1. Merge code; backend release (new endpoint only, no migration) and web release through the existing runbooks.
2. Install the systemd timer on the host (infra change on the shared host), run the publisher once by hand, check `redis-cli TTL traffic:summary`, then enable the timer.
3. Open the panel as an administrator; compare its 24 h request total with `infra/ops/pubg-traffic-report.sh` output.

Rollback: disable the timer (the key expires in at most 30 minutes); the API and panel degrade to "no recent data"; code rollback follows the standard release rollback.
