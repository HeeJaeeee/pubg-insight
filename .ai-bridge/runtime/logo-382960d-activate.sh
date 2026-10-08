#!/usr/bin/env bash
# Web-only release 382960d (B1 logo + favicon). Native ARM64 build on the host; api/worker/postgres/redis untouched.
# Failure -> previous web image 952b834.
set -euo pipefail
NEW=$(cat /tmp/logo-release/sha)
PREV=952b8343c697c2602076529597200934b78b4723
SRC=/tmp/logo-release/src
ENVF=/etc/pubg-insight/production.env
cd /opt/pubg-insight
COMPOSE=(docker compose --env-file "$ENVF" -f infra/compose.yaml -f infra/compose.production.yaml)

wait_healthy() {
  for _ in $(seq 1 90); do
    [ "$(sudo docker inspect "$1" --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' 2>/dev/null || true)" = healthy ] && return 0
    sleep 2
  done
  echo "health timeout: $1" >&2; return 1
}
smoke() { local c; c="$(curl -L -sS -o /dev/null -w '%{http_code}' --max-time 30 "$2")"; printf '%s=%s\n' "$1" "$c"; test "$c" = 200; }

echo '===PRECHECK==='
test "$(sudo docker inspect pubg-insight-web-1 --format '{{.Config.Image}}')" = "pubg-insight-web:$PREV"
API_ID="$(sudo docker inspect pubg-insight-api-1 --format '{{.Id}}')"
PG_ID="$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}')"

echo '===BUILD==='
cd "$SRC"
sudo docker buildx build --platform linux/arm64 --load --build-arg VCS_REF="$NEW" \
  --build-arg NEXT_PUBLIC_TURNSTILE_SITE_KEY="$(cat /tmp/logo-release/turnstile)" --build-arg NEXT_PUBLIC_KAKAO_ENABLED=true \
  -f apps/web/Dockerfile -t "pubg-insight-web:$NEW" .
test "$(sudo docker image inspect "pubg-insight-web:$NEW" --format '{{.Architecture}}|{{index .Config.Labels "org.opencontainers.image.revision"}}')" = "arm64|$NEW"
cd /opt/pubg-insight

BACKUP=/opt/pubg-insight/infra/compose.production.yaml.before-logo-$(date -u +%Y%m%dT%H%M%SZ)
sudo cp -p infra/compose.production.yaml "$BACKUP"
# Server compose pins the web image on its own line; the backend keeps its current tag.
BACKEND_TAG="$(sudo docker inspect pubg-insight-api-1 --format '{{.Config.Image}}' | cut -d: -f2)"
activate() {
  sudo sed -i -E "s#^(    image: pubg-insight-web:).*#\1$1#" infra/compose.production.yaml
  PUBG_INSIGHT_IMAGE_TAG="$BACKEND_TAG" sudo -E "${COMPOSE[@]}" up -d --no-build --no-deps --force-recreate web
  wait_healthy pubg-insight-web-1
}
rollback() { echo '!!! rollback to 952b834 !!!' >&2; activate "$PREV" || true; sudo cp -p "$BACKUP" infra/compose.production.yaml; exit 1; }

echo '===ACTIVATE==='
activate "$NEW" || rollback
test "$(sudo docker inspect pubg-insight-web-1 --format '{{.Config.Image}}')" = "pubg-insight-web:$NEW" || rollback

echo '===SMOKE==='
{
  smoke V2_HOME https://pubginsight.com/v2
  smoke V2_LOGIN https://pubginsight.com/v2/login
  smoke V2_PLAYER https://pubginsight.com/v2/players/steam/kwonyeoungeun
  smoke FAVICON https://pubginsight.com/favicon.ico
  smoke ICON_SVG https://pubginsight.com/icon.svg
  smoke MANIFEST https://pubginsight.com/manifest.webmanifest
  smoke READY https://pubginsight.com/health/ready
} || rollback

echo '===STATE_AFTER==='
test "$(sudo docker inspect pubg-insight-api-1 --format '{{.Id}}')" = "$API_ID"
test "$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}')" = "$PG_ID"
sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}'
echo '===DONE==='
