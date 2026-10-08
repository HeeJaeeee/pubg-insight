#!/usr/bin/env bash
# Web-only release: v2 served at site root (no /v2 prefix). Native ARM64 build on the host; api/worker/postgres/redis untouched.
# Failure -> previous web image 382960d (live before this release).
set -euo pipefail
NEW=$(cat /tmp/unprefix-release/sha)
PREV=382960d4a9859585d6bcd32eb229c92ad93b031f
SRC=/tmp/unprefix-release/src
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
  --build-arg NEXT_PUBLIC_TURNSTILE_SITE_KEY="$(cat /tmp/unprefix-release/turnstile)" --build-arg NEXT_PUBLIC_KAKAO_ENABLED=true \
  -f apps/web/Dockerfile -t "pubg-insight-web:$NEW" .
test "$(sudo docker image inspect "pubg-insight-web:$NEW" --format '{{.Architecture}}|{{index .Config.Labels "org.opencontainers.image.revision"}}')" = "arm64|$NEW"
cd /opt/pubg-insight

BACKUP=/opt/pubg-insight/infra/compose.production.yaml.before-unprefix-$(date -u +%Y%m%dT%H%M%SZ)
sudo cp -p infra/compose.production.yaml "$BACKUP"
# Server compose pins the web image on its own line; the backend keeps its current tag.
BACKEND_TAG="$(sudo docker inspect pubg-insight-api-1 --format '{{.Config.Image}}' | cut -d: -f2)"
activate() {
  sudo sed -i -E "s#^(    image: pubg-insight-web:).*#\1$1#" infra/compose.production.yaml
  PUBG_INSIGHT_IMAGE_TAG="$BACKEND_TAG" sudo -E "${COMPOSE[@]}" up -d --no-build --no-deps --force-recreate web
  wait_healthy pubg-insight-web-1
}
rollback() { echo '!!! rollback to 382960d !!!' >&2; activate "$PREV" || true; sudo cp -p "$BACKUP" infra/compose.production.yaml; exit 1; }

echo '===ACTIVATE==='
activate "$NEW" || rollback
test "$(sudo docker inspect pubg-insight-web-1 --format '{{.Config.Image}}')" = "pubg-insight-web:$NEW" || rollback

echo '===SMOKE==='
loc() { curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 30 "$1"; }
{
  smoke HOME https://pubginsight.com/
  smoke LOGIN https://pubginsight.com/login
  smoke LEADERBOARDS https://pubginsight.com/leaderboards
  smoke PLAYER https://pubginsight.com/players/steam/kwonyeoungeun
  smoke EN_HOME https://pubginsight.com/en
  smoke FAVICON https://pubginsight.com/favicon.ico
  smoke READY https://pubginsight.com/health/ready
  test "$(loc 'https://pubginsight.com/v2/login?next=%2Faccount')" = "307 https://pubginsight.com/login?next=%2Faccount"
  test "$(loc https://pubginsight.com/v2)" = "307 https://pubginsight.com/"
  ! curl -sS --max-time 30 https://pubginsight.com/ | grep -q 'href="/v2'
} || rollback
echo '===STATE_AFTER==='
test "$(sudo docker inspect pubg-insight-api-1 --format '{{.Id}}')" = "$API_ID"
test "$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}')" = "$PG_ID"
sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}'
echo '===DONE==='
