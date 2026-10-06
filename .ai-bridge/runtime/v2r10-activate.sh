#!/usr/bin/env bash
# v2 release c6e24ef (round 17): load images, install compose.production.yaml (3 workers, unchanged),
# activate web/api/worker, smoke. No schema change. PostgreSQL/Redis are never recreated.
# Failure -> previous compose file + 8c9f122 application.
set -euo pipefail
cd /opt/pubg-insight

NEW=c6e24ef762cb7ab619c66594261120afeb60ec91
PREV=8c9f1226e52c5e341ee9da6d34da871ac4cddbc2
ARCHIVE=/tmp/pubg-insight-c6e24ef-arm64-images.tar
NEW_COMPOSE=/tmp/compose.production.c6e24ef.yaml
EXPECTED_BYTES="${EXPECTED_BYTES:?}"
EXPECTED_SHA="${EXPECTED_SHA:?}"
EXPECTED_COMPOSE_SHA="${EXPECTED_COMPOSE_SHA:?}"
ENVF=/etc/pubg-insight/production.env
COMPOSE=(docker compose --env-file "$ENVF" -f infra/compose.yaml -f infra/compose.production.yaml)
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
COMPOSE_BACKUP="/opt/pubg-insight/infra/compose.production.yaml.before-c6e24ef-$STAMP"

psqlq() { sudo docker exec pubg-insight-postgres-1 psql -U pubg_insight -d pubg_insight -Atc "$1"; }
wait_healthy() {
  for _ in $(seq 1 90); do
    [ "$(sudo docker inspect "$1" --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' 2>/dev/null || true)" = healthy ] && return 0
    sleep 2
  done
  echo "health timeout: $1" >&2; return 1
}
smoke_url() {
  local code; code="$(curl -L -sS -o /dev/null -w '%{http_code}' --max-time 30 "$2")"
  printf '%s=%s\n' "$1" "$code"; test "$code" = 200
}
activate() {
  PUBG_INSIGHT_IMAGE_TAG="$1" sudo -E "${COMPOSE[@]}" up -d --no-build --no-deps --force-recreate web api worker
  wait_healthy pubg-insight-web-1
  wait_healthy pubg-insight-api-1
  test "$(sudo docker inspect pubg-insight-worker-1 --format '{{.State.Running}}')" = true
}

echo '===V2R10_PRECHECK==='
test "$(sudo docker inspect pubg-insight-web-1 --format '{{.Config.Image}}')" = "pubg-insight-web:$PREV"
test "$(sudo docker inspect pubg-insight-api-1 --format '{{.Config.Image}}')" = "pubg-insight-backend:$PREV"
BEFORE_PG="$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}')"
BEFORE_REDIS="$(sudo docker inspect pubg-insight-redis-1 --format '{{.Id}}')"
test "$(psqlq 'SELECT version_num FROM app.alembic_version;')" = 20260929_0008

echo '===V2R10_ARTIFACTS==='
test "$(wc -c < "$ARCHIVE" | tr -d '[:space:]')" = "$EXPECTED_BYTES"
test "$(sha256sum "$ARCHIVE" | awk '{print $1}')" = "$EXPECTED_SHA"
test "$(sha256sum "$NEW_COMPOSE" | awk '{print $1}')" = "$EXPECTED_COMPOSE_SHA"
sudo docker load -i "$ARCHIVE" | grep -v 'Loading layer' || true
for img in "pubg-insight-web:$NEW" "pubg-insight-backend:$NEW"; do
  meta="$(sudo docker image inspect "$img" --format '{{.Os}}/{{.Architecture}}|{{index .Config.Labels "org.opencontainers.image.revision"}}')"
  printf '%s=%s|%s\n' "$img" "$meta" "$(sudo docker image inspect "$img" --format '{{.Id}}')"
  test "$meta" = "linux/arm64|$NEW"
done

echo '===V2R10_COMPOSE==='
sudo cp -p infra/compose.production.yaml "$COMPOSE_BACKUP"
sudo install -m 0644 "$NEW_COMPOSE" infra/compose.production.yaml
PUBG_INSIGHT_IMAGE_TAG="$NEW" sudo -E "${COMPOSE[@]}" config --quiet

rollback() {
  echo '!!! activation failed: restoring compose + 8c9f122 !!!' >&2
  sudo cp -p "$COMPOSE_BACKUP" infra/compose.production.yaml || true
  activate "$PREV" || true
  sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}' >&2
  exit 1
}

echo '===V2R10_ACTIVATE==='
activate "$NEW" || rollback
WORKERS="$(sudo docker ps --filter name=pubg-insight-worker- --filter status=running --format '{{.Names}}|{{.Image}}' | grep -c ":$NEW" || true)"
echo "WORKERS_RUNNING=$WORKERS"; test "$WORKERS" = 3 || rollback

echo '===V2R10_SMOKE==='
{
  smoke_url V2_HOME https://pubginsight.com/v2
  smoke_url V2_ADMIN_USERS https://pubginsight.com/v2/admin/users
  smoke_url V2_LEADERBOARD "https://pubginsight.com/v2/leaderboards"
  smoke_url V2_PLAYER https://pubginsight.com/v2/players/steam/kwonyeoungeun
  smoke_url READY https://pubginsight.com/health/ready
  smoke_url JWKS https://pubginsight.com/api/auth/jwks
  smoke_url PRODUCT https://pubginsight.com/api/v1/players/steam/kwonyeoungeun
  smoke_url LEADERBOARD_API https://pubginsight.com/api/v1/leaderboards/pc-as/squad-fpp
} || rollback
loc="$(curl -sS -o /dev/null -w '%{redirect_url}' --max-time 20 https://pubginsight.com/account)"
echo "ACCOUNT_REDIRECT=$loc"; case "$loc" in */v2/account) ;; *) rollback ;; esac
sleep 8
sudo docker exec pubg-insight-api-1 /app/.venv/bin/python -c 'from pubg_insight.serving.eta import worker_count; print("RQ_WORKERS", worker_count())'

echo '===V2R10_STATE_AFTER==='
test "$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}')" = "$BEFORE_PG"
test "$(sudo docker inspect pubg-insight-redis-1 --format '{{.Id}}')" = "$BEFORE_REDIS"
printf 'COMPOSE_BACKUP=%s\n' "$COMPOSE_BACKUP"
sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}'
rm -f "$ARCHIVE" "$NEW_COMPOSE"
echo '===V2R10_DONE==='
