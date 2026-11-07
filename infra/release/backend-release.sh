#!/usr/bin/env bash
# Backend (api + worker) production release with a forward-only additive migration and automatic
# rollback. Run on the OCI host. Inputs under $REL (default /tmp/backend-release): sha (full git
# SHA), alembic_before / alembic_head (expected head before and after migrating), src/ (git archive
# of that SHA), smoke.txt (optional "NAME URL" lines that must return 200), anon401.txt (optional
# "NAME URL" admin endpoints that must refuse an anonymous caller with 401).
# Copy from a Windows checkout? Strip CR first: tr -d '\r' < backend-release.sh > run.sh
# PostgreSQL/Redis are never recreated, nothing is downgraded, and a fresh OCI backup is taken
# before the migration. Rollback restarts the previous backend image: additive migrations keep the
# old image working (it ignores new tables).
set -euo pipefail
REL=${REL:-/tmp/backend-release}
NEW=$(cat "$REL/sha")
HEAD=$(cat "$REL/alembic_head")
EXPECT_BEFORE=$(cat "$REL/alembic_before")
SRC=$REL/src
ENVF=/etc/pubg-insight/production.env
cd /opt/pubg-insight
COMPOSE=(docker compose --env-file "$ENVF" -f infra/compose.yaml -f infra/compose.production.yaml)
PREV=$(sudo docker inspect pubg-insight-api-1 --format '{{.Config.Image}}' | cut -d: -f2)
echo "backend: $PREV -> $NEW (alembic -> $HEAD)"

psqlq() { sudo docker exec pubg-insight-postgres-1 psql -U pubg_insight -d pubg_insight -Atc "$1"; }
wait_healthy() {
  for _ in $(seq 1 90); do
    [ "$(sudo docker inspect "$1" --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' 2>/dev/null || true)" = healthy ] && return 0
    sleep 2
  done
  echo "health timeout: $1" >&2; return 1
}
smoke() { local c; c="$(curl -L -sS -o /dev/null -w '%{http_code}' --max-time 30 "$2")"; printf '%s=%s\n' "$1" "$c"; test "$c" = 200; }
activate() {
  # Both consumers remain present on rollback too: old images know these job functions.
  PUBG_INSIGHT_IMAGE_TAG="$1" sudo -E "${COMPOSE[@]}" up -d --no-build --no-deps --force-recreate --scale worker=2 --scale worker-metered=1 api worker worker-metered || return 1
  wait_healthy pubg-insight-api-1 || return 1
  local service id ids want
  for service in worker worker-metered; do
    want=1; [ "$service" = worker ] && want=2 # match consumers (CPU-bound parsing); the metered lane stays single
    ids="$(PUBG_INSIGHT_IMAGE_TAG="$1" sudo -E "${COMPOSE[@]}" ps -q "$service")" || return 1
    # Exactly the expected consumers per queue lane; an empty docker-ps loop must never pass.
    test "$(printf '%s
' "$ids" | grep -c .)" = "$want" || return 1
    for id in $ids; do
      test "$(sudo docker inspect "$id" --format '{{.Config.Image}}')" = "pubg-insight-backend:$1" || return 1
      wait_healthy "$id" || return 1
    done
  done
}

echo '===PRECHECK==='
# The host Compose must be synchronized before release; reject an old topology before mutation.
for service in worker worker-metered; do
  PUBG_INSIGHT_IMAGE_TAG="$NEW" sudo -E "${COMPOSE[@]}" config --services | grep -Fx "$service" > /dev/null
done
# The host Compose file is not shipped with the release: a worker command change (module preload, queues, scale) only
# takes effect once the host file carries it. Refuse to release against a drifted host file instead of silently skipping it.
PUBG_INSIGHT_IMAGE_TAG="$NEW" sudo -E "${COMPOSE[@]}" config | grep -q 'pubg_insight.jobs.preload' || { echo "host compose lacks the worker preload (-c pubg_insight.jobs.preload): sync it first" >&2; exit 3; }
PG_ID="$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}};{{end}}')"
REDIS_ID="$(sudo docker inspect pubg-insight-redis-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}};{{end}}')"
WEB_ID="$(sudo docker inspect pubg-insight-web-1 --format '{{.Id}}')"
BEFORE_HEAD="$(psqlq 'SELECT version_num FROM app.alembic_version;')"
echo "ALEMBIC_BEFORE=$BEFORE_HEAD"
test "$BEFORE_HEAD" = "$EXPECT_BEFORE"
test -f "$SRC/backend/alembic/versions/${HEAD}"_*.py

echo '===BUILD==='
(cd "$SRC" && sudo docker buildx build --platform linux/arm64 --load --build-arg VCS_REF="$NEW" \
  -f backend/Dockerfile -t "pubg-insight-backend:$NEW" .)
test "$(sudo docker image inspect "pubg-insight-backend:$NEW" --format '{{.Architecture}}|{{index .Config.Labels "org.opencontainers.image.revision"}}')" = "arm64|$NEW"

echo '===BACKUP==='
SINCE="$(date '+%Y-%m-%d %H:%M:%S')"
sudo systemctl start pubg-insight-backup-daily.service
# a skipped oneshot (failed ConditionPathExists) also reports Result=success: check it really ran
test "$(systemctl show pubg-insight-backup-daily.service --property=Result --value)" = success
test "$(systemctl show pubg-insight-backup-daily.service --property=ConditionResult --value)" = yes
test "$(systemctl show pubg-insight-backup-daily.service --property=ExecMainStatus --value)" = 0
sudo journalctl -u pubg-insight-backup-daily.service --since "$SINCE" --no-pager | tail -n 5

echo '===MIGRATE==='
PUBG_INSIGHT_IMAGE_TAG="$NEW" sudo -E "${COMPOSE[@]}" run --rm --no-deps -v "$SRC/backend:/migration:ro" -w /migration \
  --entrypoint /app/.venv/bin/alembic api -c alembic.ini upgrade head
test "$(psqlq 'SELECT version_num FROM app.alembic_version;')" = "$HEAD"

rollback() {
  echo "!!! rollback backend to $PREV (schema stays at $HEAD, additive) !!!" >&2
  activate "$PREV" || true
  sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}' >&2
  exit 1
}

echo '===ACTIVATE==='
activate "$NEW" || rollback
test "$(sudo docker inspect pubg-insight-api-1 --format '{{.Config.Image}}')" = "pubg-insight-backend:$NEW" || rollback

echo '===SMOKE==='
if [ -f "$REL/smoke.txt" ]; then
  while read -r name url; do [ -n "$name" ] && smoke "$name" "$url"; done < "$REL/smoke.txt" || rollback
else
  smoke READY https://pubginsight.com/health/ready || rollback
fi
if [ -f "$REL/anon401.txt" ]; then
  while read -r name url; do
    [ -n "$name" ] || continue
    c="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "$url")"; printf '%s=%s\n' "$name" "$c"
    test "$c" = 401 || rollback
  done < "$REL/anon401.txt"
fi

echo '===STATE_AFTER==='
test "$(sudo docker inspect pubg-insight-postgres-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}};{{end}}')" = "$PG_ID"
test "$(sudo docker inspect pubg-insight-redis-1 --format '{{.Id}}|{{range .Mounts}}{{.Name}};{{end}}')" = "$REDIS_ID"
test "$(sudo docker inspect pubg-insight-web-1 --format '{{.Id}}')" = "$WEB_ID"
printf 'ALEMBIC_AFTER=%s\nROLLBACK_TAG=%s\n' "$(psqlq 'SELECT version_num FROM app.alembic_version;')" "$PREV"
sudo docker ps --filter name=pubg-insight- --format '{{.Names}}|{{.Image}}|{{.Status}}'
echo '===DONE==='
