#!/usr/bin/env bash
# Web-only production release with automatic rollback (replaces the per-release copied activate scripts).
# Run on the OCI host. Inputs under $REL (default /tmp/web-release): sha (full git SHA), turnstile (public site key),
# src/ (git archive of that SHA), smoke.txt (optional; lines "NAME URL", must return 200 after redirects).
# Previous web image is read from the running container, so no hard-coded rollback SHA.
# Only the web image line of infra/compose.production.yaml is changed; api/worker/postgres/redis are asserted untouched.
set -euo pipefail
REL=${REL:-/tmp/web-release}
NEW=$(cat "$REL/sha")
SRC=$REL/src
test -s "$REL/turnstile-acquisition"
ENVF=/etc/pubg-insight/production.env
cd /opt/pubg-insight
COMPOSE=(docker compose --env-file "$ENVF" -f infra/compose.yaml -f infra/compose.production.yaml)
PREV=$(sudo docker inspect pubg-insight-web-1 --format '{{.Config.Image}}' | cut -d: -f2)
echo "web: $PREV -> $NEW"

wait_healthy() {
  for _ in $(seq 1 90); do
    [ "$(sudo docker inspect "$1" --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' 2>/dev/null || true)" = healthy ] && return 0
    sleep 2
  done
  echo "health timeout: $1" >&2; return 1
}
smoke() { local c; c="$(curl -L -sS -o /dev/null -w '%{http_code}' --max-time 30 "$2")"; printf '%s=%s\n' "$1" "$c"; test "$c" = 200; }

API_ID="$(sudo docker inspect pubg-insight-api-1 --format '{{.Id}}')"
PG_ID="$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}')"
WORKER_IDS="$(sudo docker ps --filter name=pubg-insight-worker --format '{{.ID}}' | sort)"

echo '===BUILD==='
(cd "$SRC" && sudo docker buildx build --platform linux/arm64 --load --build-arg VCS_REF="$NEW" \
  --build-arg NEXT_PUBLIC_TURNSTILE_SITE_KEY="$(cat "$REL/turnstile")" --build-arg NEXT_PUBLIC_KAKAO_ENABLED=true \
  --build-arg NEXT_PUBLIC_PUBG_ACQUISITION_TURNSTILE_SITE_KEY="$(cat "$REL/turnstile-acquisition")" \
  -f apps/web/Dockerfile -t "pubg-insight-web:$NEW" .)
test "$(sudo docker image inspect "pubg-insight-web:$NEW" --format '{{.Architecture}}|{{index .Config.Labels "org.opencontainers.image.revision"}}')" = "arm64|$NEW"

BACKUP=/opt/pubg-insight/infra/compose.production.yaml.before-web-$(date -u +%Y%m%dT%H%M%SZ)
sudo cp -p infra/compose.production.yaml "$BACKUP"
BACKEND_TAG="$(sudo docker inspect pubg-insight-api-1 --format '{{.Config.Image}}' | cut -d: -f2)"
activate() {
  # The web image is pinned on its own line (not PUBG_INSIGHT_IMAGE_TAG); the post-check below catches a missed pin.
  sudo sed -i -E "s#^(    image: pubg-insight-web:).*#\1$1#" infra/compose.production.yaml
  PUBG_INSIGHT_IMAGE_TAG="$BACKEND_TAG" sudo -E "${COMPOSE[@]}" up -d --no-build --no-deps --force-recreate web
  wait_healthy pubg-insight-web-1
}
rollback() { echo "!!! rollback to $PREV !!!" >&2; activate "$PREV" || true; sudo cp -p "$BACKUP" infra/compose.production.yaml; exit 1; }

echo '===ACTIVATE==='
activate "$NEW" || rollback
test "$(sudo docker inspect pubg-insight-web-1 --format '{{.Config.Image}}')" = "pubg-insight-web:$NEW" || rollback

echo '===SMOKE==='
if [ -f "$REL/smoke.txt" ]; then
  while read -r name url; do [ -n "$name" ] && smoke "$name" "$url"; done < "$REL/smoke.txt" || rollback
else
  smoke READY https://pubginsight.com/health/ready || rollback
fi

echo '===STATE_AFTER==='
test "$(sudo docker inspect pubg-insight-api-1 --format '{{.Id}}')" = "$API_ID"
test "$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}')" = "$PG_ID"
test "$(sudo docker ps --filter name=pubg-insight-worker --format '{{.ID}}' | sort)" = "$WORKER_IDS"
sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}'
echo '===DONE==='
