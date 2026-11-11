#!/usr/bin/env bash
# Publish the pubginsight.com traffic summary to Redis (key traffic:summary, TTL 1800 s).
# Run by pubg-traffic.service as root. REDIS_PASSWORD comes from the unit's EnvironmentFile and
# reaches redis-cli only as REDISCLI_AUTH passed by name, so it never shows up in `ps`.
# The summary is captured first: if the aggregator fails or prints nothing, Redis is not touched
# and the previous document simply expires (the admin panel then reports "no recent data").
set -euo pipefail
: "${REDIS_PASSWORD:?REDIS_PASSWORD must be loaded from /etc/pubg-insight/production.env}"
export REDISCLI_AUTH="$REDIS_PASSWORD"
summary="$(python3 "$(dirname "$0")/traffic_summary.py")"
[ -n "$summary" ] || { echo "empty traffic summary, Redis left untouched" >&2; exit 1; }
printf '%s\n' "$summary" | docker exec -i -e REDISCLI_AUTH pubg-insight-redis-1 redis-cli -x SETEX traffic:summary 1800
