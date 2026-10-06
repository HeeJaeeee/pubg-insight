#!/usr/bin/env bash
# v2 Armory release ac6f47f: load images, forward-only migrations, activate web/api/worker.
# PostgreSQL/Redis are never recreated. No downgrade/reset/restore. App-only rollback to P21 on
# activation failure (P21 is schema-compatible: every change in 0005/0006 and the auth
# consent columns is additive and nullable).
set -euo pipefail
cd /opt/pubg-insight

NEW=3c2e9556212131e52446d0b935d2475e0ef86095
P21=ac6f47f69193e74b698a3b69bad61e20d7fd19e9
ARCHIVE=/tmp/pubg-insight-3c2e955-arm64-images.tar
EXPECTED_BYTES="${EXPECTED_BYTES:?}"
EXPECTED_SHA="${EXPECTED_SHA:?}"
B=/opt/pubg-insight/migrations/release-3c2e955
ENVF=/etc/pubg-insight/production.env
COMPOSE=(docker compose --env-file "$ENVF" -f infra/compose.yaml -f infra/compose.production.yaml)

psqlq() { sudo docker exec pubg-insight-postgres-1 psql -U pubg_insight -d pubg_insight -Atc "$1"; }
manifest() {
  sudo env PYTHONPATH=/opt/pubg-insight /usr/bin/python3 - <<'PY'
import json
from tools.ops.backup import capture_database_manifest
print(json.dumps(capture_database_manifest('pubg-insight-postgres-1','pubg_insight','pubg_insight'), sort_keys=True, separators=(',', ':')))
PY
}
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

echo '===V2R_PRECHECK==='
test "$(sudo docker inspect pubg-insight-web-1 --format '{{.Config.Image}}')" = "pubg-insight-web:$P21"
test "$(sudo docker inspect pubg-insight-api-1 --format '{{.Config.Image}}')" = "pubg-insight-backend:$P21"
BEFORE_PG="$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')"
BEFORE_REDIS="$(sudo docker inspect pubg-insight-redis-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')"
printf 'ALEMBIC_BEFORE=%s\n' "$(psqlq 'SELECT version_num FROM app.alembic_version;')"
printf 'AUTH_USER_COLUMNS_BEFORE=%s\n' "$(psqlq "SELECT string_agg(column_name, ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema='auth' AND table_name='user';")"
printf 'MANIFEST_BEFORE=%s\n' "$(manifest)"

echo '===V2R_ARCHIVE==='
test "$(wc -c < "$ARCHIVE" | tr -d '[:space:]')" = "$EXPECTED_BYTES"
test "$(sha256sum "$ARCHIVE" | awk '{print $1}')" = "$EXPECTED_SHA"
sudo docker load -i "$ARCHIVE"
for img in "pubg-insight-web:$NEW" "pubg-insight-backend:$NEW"; do
  meta="$(sudo docker image inspect "$img" --format '{{.Os}}/{{.Architecture}}|{{index .Config.Labels "org.opencontainers.image.revision"}}')"
  printf '%s=%s|%s\n' "$img" "$meta" "$(sudo docker image inspect "$img" --format '{{.Id}}')"
  test "$meta" = "linux/arm64|$NEW"
done

echo '===V2R_MIGRATE_APP==='
PUBG_INSIGHT_IMAGE_TAG="$NEW" sudo -E "${COMPOSE[@]}" run --rm --no-deps -v "$B/src/backend:/migration:ro" -w /migration --entrypoint /app/.venv/bin/alembic api -c alembic.ini upgrade head
test "$(psqlq 'SELECT version_num FROM app.alembic_version;')" = 20260928_0007

echo '===V2R_MIGRATE_AUTH==='
PUBG_INSIGHT_IMAGE_TAG="$NEW" sudo -E "${COMPOSE[@]}" run --rm --no-deps -v "/opt/pubg-insight/migrations/release-ac6f47f/src:/work:ro" -w /work/apps/web --entrypoint /bin/sh web -lc './node_modules/.bin/auth migrate --config src/auth/server.ts --yes'
AFTER_COLS="$(psqlq "SELECT string_agg(column_name, ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema='auth' AND table_name='user';")"
printf 'AUTH_USER_COLUMNS_AFTER=%s\n' "$AFTER_COLS"
for col in termsVersion ageConfirmed termsAcceptedAt; do echo "$AFTER_COLS" | tr ',' '\n' | grep -qx "$col"; done

echo '===V2R_ACTIVATE==='
PUBG_INSIGHT_IMAGE_TAG="$NEW" sudo -E "${COMPOSE[@]}" config --images | sort -u
rollback() {
  echo '!!! activation failed: switching the application back to P21 (schema stays forward) !!!' >&2
  activate "$P21" || true
  sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}' >&2
  exit 1
}
activate "$NEW" || rollback
for c in web api worker; do
  test "$(sudo docker inspect "pubg-insight-$c-1" --format '{{.Config.Image}}')" = "pubg-insight-$([ "$c" = web ] && echo web || echo backend):$NEW" || rollback
done

echo '===V2R_SMOKE==='
{
  smoke_url ROOT https://pubginsight.com/
  smoke_url V2_HOME https://pubginsight.com/v2
  smoke_url V2_LOGIN https://pubginsight.com/v2/login
  smoke_url V2_SIGNUP https://pubginsight.com/v2/signup
  smoke_url V2_PRIVACY https://pubginsight.com/v2/privacy
  smoke_url V2_TERMS https://pubginsight.com/v2/terms
  smoke_url V2_PLAYER https://pubginsight.com/v2/players/steam/kwonyeoungeun
  smoke_url LIVE https://pubginsight.com/health/live
  smoke_url READY https://pubginsight.com/health/ready
  smoke_url JWKS https://pubginsight.com/api/auth/jwks
  smoke_url SESSION https://pubginsight.com/api/auth/get-session
  smoke_url PRODUCT https://pubginsight.com/api/v1/players/steam/kwonyeoungeun
  smoke_url MATCHES https://pubginsight.com/api/v1/players/steam/kwonyeoungeun/matches
  smoke_url MODE_MATCHES "https://pubginsight.com/api/v1/players/steam/kwonyeoungeun/matches?match_type=official&game_mode=squad-fpp"
} || rollback
ROOT_FINAL="$(curl -sS -o /dev/null -w '%{url_effective}' -L --max-time 30 https://pubginsight.com/)"
printf 'ROOT_FINAL_URL=%s\n' "$ROOT_FINAL"
curl -sS --max-time 30 https://pubginsight.com/v2/privacy | grep -q '김재희' && echo 'PRIVACY_OPERATOR=present'
for _ in $(seq 1 30); do
  if sudo docker logs --tail 80 pubg-insight-worker-1 2>&1 | grep -q 'Listening on pubg-insight'; then echo WORKER=LISTENING; break; fi
  sleep 2
done

echo '===V2R_STATE_AFTER==='
test "$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')" = "$BEFORE_PG"
test "$(sudo docker inspect pubg-insight-redis-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')" = "$BEFORE_REDIS"
printf 'ALEMBIC_AFTER=%s\n' "$(psqlq 'SELECT version_num FROM app.alembic_version;')"
printf 'MANIFEST_AFTER=%s\n' "$(manifest)"
sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}'
rm -f "$ARCHIVE"
echo '===V2R_DONE==='
