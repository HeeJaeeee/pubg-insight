#!/usr/bin/env bash
# v2 release 5c63615 (round 14): load images, activate web/api/worker (no schema change, compose
# unchanged), then install the Apache busy/timeout fallback. PostgreSQL/Redis are never recreated.
# App failure -> back to 6711ac8. Apache step only runs when the live vhost equals the previous repo
# version; a failed configtest restores the previous file.
set -euo pipefail
cd /opt/pubg-insight

NEW=5c63615022413e9fd547a2b35dbb258c125dac17
PREV=6711ac8b989a01365126d4025cfc8cfc03832e98
ARCHIVE=/tmp/pubg-insight-5c63615-arm64-images.tar
EXPECTED_BYTES="${EXPECTED_BYTES:?}"
EXPECTED_SHA="${EXPECTED_SHA:?}"
APACHE_NEW=/tmp/r14-pubginsight.conf
APACHE_PREV_REPO=/tmp/r14-pubginsight.prev.conf
FALLBACK_TGZ=/tmp/r14-fallback.tgz
LIVE_CONF=/etc/apache2/sites-available/pubginsight.conf
ENVF=/etc/pubg-insight/production.env
COMPOSE=(docker compose --env-file "$ENVF" -f infra/compose.yaml -f infra/compose.production.yaml)
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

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

echo '===V2R5_PRECHECK==='
test "$(sudo docker inspect pubg-insight-web-1 --format '{{.Config.Image}}')" = "pubg-insight-web:$PREV"
test "$(sudo docker inspect pubg-insight-api-1 --format '{{.Config.Image}}')" = "pubg-insight-backend:$PREV"
BEFORE_PG="$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')"
BEFORE_REDIS="$(sudo docker inspect pubg-insight-redis-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')"
test "$(psqlq 'SELECT version_num FROM app.alembic_version;')" = 20260929_0008
echo "ALEMBIC=20260929_0008 (unchanged by this release)"

echo '===V2R5_ARTIFACTS==='
test "$(wc -c < "$ARCHIVE" | tr -d '[:space:]')" = "$EXPECTED_BYTES"
test "$(sha256sum "$ARCHIVE" | awk '{print $1}')" = "$EXPECTED_SHA"
sudo docker load -i "$ARCHIVE" | grep -v 'Loading layer' || true
for img in "pubg-insight-web:$NEW" "pubg-insight-backend:$NEW"; do
  meta="$(sudo docker image inspect "$img" --format '{{.Os}}/{{.Architecture}}|{{index .Config.Labels "org.opencontainers.image.revision"}}')"
  printf '%s=%s|%s\n' "$img" "$meta" "$(sudo docker image inspect "$img" --format '{{.Id}}')"
  test "$meta" = "linux/arm64|$NEW"
done

rollback() {
  echo '!!! activation failed: restoring the 6711ac8 application !!!' >&2
  activate "$PREV" || true
  sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}' >&2
  exit 1
}

echo '===V2R5_ACTIVATE==='
activate "$NEW" || rollback
for c in web api worker; do
  test "$(sudo docker inspect "pubg-insight-$c-1" --format '{{.Config.Image}}')" = "pubg-insight-$([ "$c" = web ] && echo web || echo backend):$NEW" || rollback
done
sudo docker exec pubg-insight-api-1 /app/.venv/bin/python -c 'import psycopg; print("PSYCOPG=" + psycopg.__version__ + "/" + psycopg.pq.__impl__)' || rollback

echo '===V2R5_SMOKE==='
{
  smoke_url V2_HOME https://pubginsight.com/v2
  smoke_url V2_TERMS https://pubginsight.com/v2/terms
  smoke_url V2_ACCOUNT https://pubginsight.com/v2/account
  smoke_url V2_PLAYER https://pubginsight.com/v2/players/steam/kwonyeoungeun
  smoke_url READY https://pubginsight.com/health/ready
  smoke_url JWKS https://pubginsight.com/api/auth/jwks
  smoke_url NOTICES_API https://pubginsight.com/api/v1/notices
  smoke_url PRODUCT https://pubginsight.com/api/v1/players/steam/kwonyeoungeun
} || rollback
code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 -X POST -H 'content-type: application/json' -H 'origin: https://evil.example' -d '{"newPassword":"x"}' https://pubginsight.com/api/account/set-password)"
printf 'SET_PASSWORD_CROSS_ORIGIN=%s\n' "$code"; test "$code" = 403 || rollback
code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 -X POST -H 'content-type: application/json' -H 'origin: https://pubginsight.com' -d '{"newPassword":"correct-horse-battery-staple-42"}' https://pubginsight.com/api/account/set-password)"
printf 'SET_PASSWORD_ANON=%s\n' "$code"; test "$code" = 401 || rollback
code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 https://pubginsight.com/api/v1/admin/notices)"
printf 'ADMIN_API_ANON=%s\n' "$code"; test "$code" = 401 || rollback

echo '===V2R5_APACHE==='
if sudo cmp -s "$LIVE_CONF" "$APACHE_PREV_REPO"; then
  sudo cp -p "$LIVE_CONF" "$LIVE_CONF.before-5c63615-$STAMP"
  sudo mkdir -p /var/www/pubginsight-fallback
  sudo tar -xzf "$FALLBACK_TGZ" -C /var/www/pubginsight-fallback
  sudo chown -R root:root /var/www/pubginsight-fallback
  sudo chmod 0755 /var/www/pubginsight-fallback
  sudo chmod 0644 /var/www/pubginsight-fallback/*
  sudo install -m 0644 "$APACHE_NEW" "$LIVE_CONF"
  if sudo apache2ctl -t; then
    sudo systemctl reload apache2
    echo "APACHE=reloaded backup=$LIVE_CONF.before-5c63615-$STAMP"
  else
    sudo cp -p "$LIVE_CONF.before-5c63615-$STAMP" "$LIVE_CONF"
    echo "APACHE=configtest-failed-restored" >&2
  fi
else
  echo "APACHE=skipped (live vhost differs from the previous repo version)"
  sudo diff "$APACHE_PREV_REPO" "$LIVE_CONF" | head -40 || true
fi
sleep 2
smoke_url FALLBACK_PAGE https://pubginsight.com/_fallback/busy.html || true
smoke_url V2_HOME_AFTER_APACHE https://pubginsight.com/v2 || rollback
smoke_url PRODUCT_AFTER_APACHE https://pubginsight.com/api/v1/players/steam/kwonyeoungeun || rollback

echo '===V2R5_STATE_AFTER==='
test "$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')" = "$BEFORE_PG"
test "$(sudo docker inspect pubg-insight-redis-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}')" = "$BEFORE_REDIS"
sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}'
rm -f "$ARCHIVE" "$APACHE_NEW" "$APACHE_PREV_REPO" "$FALLBACK_TGZ"
echo '===V2R5_DONE==='
