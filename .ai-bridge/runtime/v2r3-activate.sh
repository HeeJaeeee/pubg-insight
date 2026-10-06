#!/usr/bin/env bash
# v2 release e1987bd (rounds 10 + 11): load images, install the updated compose.production.yaml
# (log rotation anchor only), activate web/api/worker. No schema change (Alembic stays
# 20260928_0007, no auth migration). PostgreSQL/Redis are never recreated. App + compose file
# roll back to 3c2e955 on any failure.
set -euo pipefail
cd /opt/pubg-insight

NEW=e1987bd68df0dfebc02b413599cbb701dced2986
PREV=3c2e9556212131e52446d0b935d2475e0ef86095
ARCHIVE=/tmp/pubg-insight-e1987bd-arm64-images.tar
NEW_COMPOSE=/tmp/compose.production.e1987bd.yaml
EXPECTED_BYTES="${EXPECTED_BYTES:?}"
EXPECTED_SHA="${EXPECTED_SHA:?}"
EXPECTED_COMPOSE_SHA="${EXPECTED_COMPOSE_SHA:?}"
ENVF=/etc/pubg-insight/production.env
COMPOSE=(docker compose --env-file "$ENVF" -f infra/compose.yaml -f infra/compose.production.yaml)
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
COMPOSE_BACKUP="/opt/pubg-insight/infra/compose.production.yaml.before-e1987bd-$STAMP"

psqlq() { sudo docker exec pubg-insight-postgres-1 psql -U pubg_insight -d pubg_insight -Atc "$1"; }
wait_healthy() {
  local name="$1"
  for _ in $(seq 1 90); do
    local status
    status="$(sudo docker inspect "$name" --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' 2>/dev/null || true)"
    if [ "$status" = healthy ]; then return 0; fi
    sleep 2
  done
  echo "health timeout: $name" >&2
  return 1
}
smoke_url() {
  local label="$1" url="$2" code
  code="$(curl -L -sS -o /dev/null -w '%{http_code}' --max-time 30 "$url")"
  printf '%s=%s\n' "$label" "$code"
  test "$code" = 200
}
activate() {
  PUBG_INSIGHT_IMAGE_TAG="$1" sudo -E "${COMPOSE[@]}" up -d --no-build --no-deps --force-recreate web api worker
  wait_healthy pubg-insight-web-1
  wait_healthy pubg-insight-api-1
  test "$(sudo docker inspect pubg-insight-worker-1 --format '{{.State.Running}}')" = true
}

echo '===V2R3_PRECHECK==='
test "$(sudo docker inspect pubg-insight-web-1 --format '{{.Config.Image}}')" = "pubg-insight-web:$PREV"
test "$(sudo docker inspect pubg-insight-api-1 --format '{{.Config.Image}}')" = "pubg-insight-backend:$PREV"
BEFORE_PG="$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')"
BEFORE_REDIS="$(sudo docker inspect pubg-insight-redis-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')"
ALEMBIC_BEFORE="$(psqlq 'SELECT version_num FROM app.alembic_version;')"
printf 'ALEMBIC_BEFORE=%s\n' "$ALEMBIC_BEFORE"
test "$ALEMBIC_BEFORE" = 20260928_0007
printf 'COMPOSE_PROD_BEFORE_SHA=%s\n' "$(sha256sum infra/compose.production.yaml | awk '{print $1}')"

echo '===V2R3_ARCHIVE==='
test "$(wc -c < "$ARCHIVE" | tr -d '[:space:]')" = "$EXPECTED_BYTES"
test "$(sha256sum "$ARCHIVE" | awk '{print $1}')" = "$EXPECTED_SHA"
test "$(sha256sum "$NEW_COMPOSE" | awk '{print $1}')" = "$EXPECTED_COMPOSE_SHA"
sudo docker load -i "$ARCHIVE"
for img in "pubg-insight-web:$NEW" "pubg-insight-backend:$NEW"; do
  meta="$(sudo docker image inspect "$img" --format '{{.Os}}/{{.Architecture}}|{{index .Config.Labels "org.opencontainers.image.revision"}}')"
  printf '%s=%s|%s\n' "$img" "$meta" "$(sudo docker image inspect "$img" --format '{{.Id}}')"
  test "$meta" = "linux/arm64|$NEW"
done

echo '===V2R3_COMPOSE==='
sudo cp -p infra/compose.production.yaml "$COMPOSE_BACKUP"
sudo install -m 0644 "$NEW_COMPOSE" infra/compose.production.yaml
printf 'COMPOSE_PROD_AFTER_SHA=%s\n' "$(sha256sum infra/compose.production.yaml | awk '{print $1}')"
# the new file must still render and must not touch postgres/redis definitions used by running containers
PUBG_INSIGHT_IMAGE_TAG="$NEW" sudo -E "${COMPOSE[@]}" config --quiet
PUBG_INSIGHT_IMAGE_TAG="$NEW" sudo -E "${COMPOSE[@]}" config --images | sort -u

rollback() {
  echo '!!! activation failed: restoring compose.production.yaml and the 3c2e955 application !!!' >&2
  sudo cp -p "$COMPOSE_BACKUP" infra/compose.production.yaml || true
  activate "$PREV" || true
  sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}' >&2
  exit 1
}

echo '===V2R3_ACTIVATE==='
activate "$NEW" || rollback
for c in web api worker; do
  test "$(sudo docker inspect "pubg-insight-$c-1" --format '{{.Config.Image}}')" = "pubg-insight-$([ "$c" = web ] && echo web || echo backend):$NEW" || rollback
  printf 'LOGCFG_%s=%s\n' "$c" "$(sudo docker inspect "pubg-insight-$c-1" --format '{{.HostConfig.LogConfig.Type}}|{{index .HostConfig.LogConfig.Config "max-size"}}|{{index .HostConfig.LogConfig.Config "max-file"}}')"
done

echo '===V2R3_SMOKE==='
{
  smoke_url ROOT https://pubginsight.com/
  smoke_url V2_HOME https://pubginsight.com/v2
  smoke_url V2_LEADERBOARD "https://pubginsight.com/v2/leaderboards?shard=pc-as"
  smoke_url V2_PLAYER https://pubginsight.com/v2/players/steam/kwonyeoungeun
  smoke_url LIVE https://pubginsight.com/health/live
  smoke_url READY https://pubginsight.com/health/ready
  smoke_url JWKS https://pubginsight.com/api/auth/jwks
  smoke_url SESSION https://pubginsight.com/api/auth/get-session
  smoke_url PRODUCT https://pubginsight.com/api/v1/players/steam/kwonyeoungeun
  smoke_url WEAPONS https://pubginsight.com/api/v1/players/steam/kwonyeoungeun/weapons
  smoke_url REFRESH_STATUS https://pubginsight.com/api/v1/players/steam/kwonyeoungeun/refresh
  smoke_url TILE https://pubginsight.com/assets/v2/MapTiles/Erangel/5/16_16.webp
} || rollback
curl -sS --max-time 30 https://pubginsight.com/api/v1/players/steam/kwonyeoungeun/weapons | grep -q '"pending_match_count"' && echo 'WEAPONS_CONTRACT=r11' || rollback
for _ in $(seq 1 30); do
  if sudo docker logs --tail 80 pubg-insight-worker-1 2>&1 | grep -q 'Listening on pubg-insight'; then echo WORKER=LISTENING; break; fi
  sleep 2
done

echo '===V2R3_STATE_AFTER==='
test "$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')" = "$BEFORE_PG"
test "$(sudo docker inspect pubg-insight-redis-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')" = "$BEFORE_REDIS"
printf 'ALEMBIC_AFTER=%s\n' "$(psqlq 'SELECT version_num FROM app.alembic_version;')"
printf 'COMPOSE_BACKUP=%s\n' "$COMPOSE_BACKUP"
sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}'
rm -f "$ARCHIVE" "$NEW_COMPOSE"
echo '===V2R3_DONE==='
