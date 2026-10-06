#!/usr/bin/env bash
# v2 release 6711ac8 (rounds 12 + 13): load images, install compose.production.yaml (worker
# --with-scheduler), forward-only Alembic 20260928_0007 -> 20260929_0008 (additive app.notices),
# activate web/api/worker, smoke. PostgreSQL/Redis are never recreated; no downgrade.
# On activation failure the app and compose file go back to e1987bd (schema-compatible: 0008 only
# adds a table older images never read).
set -euo pipefail
cd /opt/pubg-insight

NEW=6711ac8b989a01365126d4025cfc8cfc03832e98
PREV=e1987bd68df0dfebc02b413599cbb701dced2986
ARCHIVE=/tmp/pubg-insight-6711ac8-arm64-images.tar
SRC_TGZ=/tmp/release-src-6711ac8.tgz
NEW_COMPOSE=/tmp/compose.production.6711ac8.yaml
EXPECTED_BYTES="${EXPECTED_BYTES:?}"
EXPECTED_SHA="${EXPECTED_SHA:?}"
EXPECTED_SRC_SHA="${EXPECTED_SRC_SHA:?}"
EXPECTED_COMPOSE_SHA="${EXPECTED_COMPOSE_SHA:?}"
B=/opt/pubg-insight/migrations/release-6711ac8
ENVF=/etc/pubg-insight/production.env
COMPOSE=(docker compose --env-file "$ENVF" -f infra/compose.yaml -f infra/compose.production.yaml)
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
COMPOSE_BACKUP="/opt/pubg-insight/infra/compose.production.yaml.before-6711ac8-$STAMP"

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

echo '===V2R4_PRECHECK==='
test "$(sudo docker inspect pubg-insight-web-1 --format '{{.Config.Image}}')" = "pubg-insight-web:$PREV"
test "$(sudo docker inspect pubg-insight-api-1 --format '{{.Config.Image}}')" = "pubg-insight-backend:$PREV"
BEFORE_PG="$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')"
BEFORE_REDIS="$(sudo docker inspect pubg-insight-redis-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')"
test "$(psqlq 'SELECT version_num FROM app.alembic_version;')" = 20260928_0007
echo "ALEMBIC_BEFORE=20260928_0007"

echo '===V2R4_ARTIFACTS==='
test "$(wc -c < "$ARCHIVE" | tr -d '[:space:]')" = "$EXPECTED_BYTES"
test "$(sha256sum "$ARCHIVE" | awk '{print $1}')" = "$EXPECTED_SHA"
test "$(sha256sum "$SRC_TGZ" | awk '{print $1}')" = "$EXPECTED_SRC_SHA"
test "$(sha256sum "$NEW_COMPOSE" | awk '{print $1}')" = "$EXPECTED_COMPOSE_SHA"
sudo mkdir -p "$B/src"
sudo tar -xzf "$SRC_TGZ" -C "$B/src"
test -f "$B/src/backend/alembic/versions/20260929_0008_notices.py"
sudo docker load -i "$ARCHIVE" | grep -v 'Loading layer' || true
for img in "pubg-insight-web:$NEW" "pubg-insight-backend:$NEW"; do
  meta="$(sudo docker image inspect "$img" --format '{{.Os}}/{{.Architecture}}|{{index .Config.Labels "org.opencontainers.image.revision"}}')"
  printf '%s=%s|%s\n' "$img" "$meta" "$(sudo docker image inspect "$img" --format '{{.Id}}')"
  test "$meta" = "linux/arm64|$NEW"
done

echo '===V2R4_MIGRATE==='
PUBG_INSIGHT_IMAGE_TAG="$NEW" sudo -E "${COMPOSE[@]}" run --rm --no-deps -v "$B/src/backend:/migration:ro" -w /migration --entrypoint /app/.venv/bin/alembic api -c alembic.ini upgrade head
test "$(psqlq 'SELECT version_num FROM app.alembic_version;')" = 20260929_0008
printf 'NOTICES_TABLE=%s\n' "$(psqlq "SELECT count(*) FROM information_schema.tables WHERE table_schema='app' AND table_name='notices';")"

echo '===V2R4_COMPOSE==='
sudo cp -p infra/compose.production.yaml "$COMPOSE_BACKUP"
sudo install -m 0644 "$NEW_COMPOSE" infra/compose.production.yaml
PUBG_INSIGHT_IMAGE_TAG="$NEW" sudo -E "${COMPOSE[@]}" config --quiet

rollback() {
  echo '!!! activation failed: restoring compose.production.yaml and the e1987bd application !!!' >&2
  sudo cp -p "$COMPOSE_BACKUP" infra/compose.production.yaml || true
  activate "$PREV" || true
  sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}' >&2
  exit 1
}

echo '===V2R4_ACTIVATE==='
activate "$NEW" || rollback
for c in web api worker; do
  test "$(sudo docker inspect "pubg-insight-$c-1" --format '{{.Config.Image}}')" = "pubg-insight-$([ "$c" = web ] && echo web || echo backend):$NEW" || rollback
done
printf 'WORKER_CMD=%s\n' "$(sudo docker inspect pubg-insight-worker-1 --format '{{join .Config.Cmd " "}}' | sed 's#redis://[^ ]*#redis://***#')"

echo '===V2R4_SMOKE==='
{
  smoke_url V2_HOME https://pubginsight.com/v2
  smoke_url V2_NOTICES https://pubginsight.com/v2/notices
  smoke_url V2_ADMIN_NOTICES https://pubginsight.com/v2/admin/notices
  smoke_url V2_LEADERBOARD "https://pubginsight.com/v2/leaderboards?shard=pc-as"
  smoke_url V2_PLAYER https://pubginsight.com/v2/players/steam/kwonyeoungeun
  smoke_url READY https://pubginsight.com/health/ready
  smoke_url JWKS https://pubginsight.com/api/auth/jwks
  smoke_url NOTICES_API https://pubginsight.com/api/v1/notices
  smoke_url PRODUCT https://pubginsight.com/api/v1/players/steam/kwonyeoungeun
  smoke_url LEADERBOARD_API https://pubginsight.com/api/v1/leaderboards/pc-as/squad-fpp
} || rollback
code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 https://pubginsight.com/api/v1/admin/notices)"
printf 'ADMIN_API_ANON=%s\n' "$code"
test "$code" = 401 || rollback
curl -sS --max-time 30 https://pubginsight.com/api/v1/players/steam/kwonyeoungeun | grep -q '"analysis_eta_seconds"' && echo 'SUMMARY_CONTRACT=r13' || rollback
for _ in $(seq 1 30); do
  if sudo docker logs --tail 80 pubg-insight-worker-1 2>&1 | grep -q 'Listening on pubg-insight'; then echo WORKER=LISTENING; break; fi
  sleep 2
done
sudo docker logs --tail 80 pubg-insight-worker-1 2>&1 | grep -qi 'scheduler' && echo WORKER_SCHEDULER=ON || echo WORKER_SCHEDULER=not-logged

echo '===V2R4_STATE_AFTER==='
test "$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')" = "$BEFORE_PG"
test "$(sudo docker inspect pubg-insight-redis-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')" = "$BEFORE_REDIS"
printf 'ALEMBIC_AFTER=%s\n' "$(psqlq 'SELECT version_num FROM app.alembic_version;')"
printf 'COMPOSE_BACKUP=%s\n' "$COMPOSE_BACKUP"
sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}'
rm -f "$ARCHIVE" "$NEW_COMPOSE" "$SRC_TGZ"
echo '===V2R4_DONE==='
