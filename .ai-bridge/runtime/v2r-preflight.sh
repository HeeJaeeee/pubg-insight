#!/usr/bin/env bash
set -euo pipefail
cd /opt/pubg-insight

echo '===V2R_PRE_APP==='
sudo docker ps \
  --filter name=pubg-insight-web-1 \
  --filter name=pubg-insight-api-1 \
  --filter name=pubg-insight-worker-1 \
  --format '{{.Names}}|{{.Image}}|{{.Status}}'

echo '===V2R_PRE_APP_IDS==='
sudo docker inspect pubg-insight-web-1 --format '{{.Image}}'
sudo docker inspect pubg-insight-api-1 --format '{{.Image}}'
sudo docker inspect pubg-insight-worker-1 --format '{{.Image}}'

echo '===V2R_PRE_POSTGRES==='
sudo docker inspect pubg-insight-postgres-1 \
  --format '{{.Id}}|{{.State.Health.Status}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}'

echo '===V2R_PRE_REDIS==='
sudo docker inspect pubg-insight-redis-1 \
  --format '{{.Id}}|{{.State.Health.Status}}|{{range .Mounts}}{{.Name}}={{.Destination}};{{end}}'

echo '===V2R_PRE_ALEMBIC==='
sudo docker exec pubg-insight-postgres-1 \
  psql -U pubg_insight -d pubg_insight -Atc 'SELECT version_num FROM app.alembic_version;'

echo '===V2R_PRE_AUTHORITATIVE_MANIFEST==='
sudo env PYTHONPATH=/opt/pubg-insight /usr/bin/python3 - <<'PY'
import json
from tools.ops.backup import capture_database_manifest
manifest = capture_database_manifest(
    "pubg-insight-postgres-1",
    "pubg_insight",
    "pubg_insight",
)
print(json.dumps(manifest, sort_keys=True))
PY

echo '===V2R_PRE_PUBLIC_SMOKE==='
for url in \
  'https://pubginsight.com/' \
  'https://pubginsight.com/health/live' \
  'https://pubginsight.com/health/ready' \
  'https://pubginsight.com/api/auth/jwks' \
  'https://pubginsight.com/api/v1/players/steam/kwonyeoungeun'
do
  code="$(curl -L -sS -o /dev/null -w '%{http_code}' --max-time 20 "$url")"
  printf '%s|%s\n' "$code" "$url"
done

echo '===V2R_PRE_BACKUP_TIMERS==='
printf 'daily_enabled='; systemctl is-enabled pubg-insight-backup-daily.timer
printf 'daily_active='; systemctl is-active pubg-insight-backup-daily.timer
printf 'weekly_enabled='; systemctl is-enabled pubg-insight-backup-weekly.timer
printf 'weekly_active='; systemctl is-active pubg-insight-backup-weekly.timer

echo '===V2R_PRE_RUN_FRESH_BACKUP==='
sudo systemctl start pubg-insight-backup-daily.service
sudo systemctl show pubg-insight-backup-daily.service \
  -p Result -p ExecMainStatus -p ExecMainStartTimestamp -p ExecMainExitTimestamp
sudo journalctl -u pubg-insight-backup-daily.service -n 16 --no-pager

echo '===V2R_PRE_OCI_REDOWNLOAD_AND_ISOLATED_RESTORE==='
sudo env PYTHONPATH=/opt/pubg-insight /usr/bin/python3 - <<'PY'
import json
import tempfile
from pathlib import Path

from tools.ops.backup import (
    OciObjectStorageDestination,
    _parse_remote_generation,
    _remote_object_size_map,
    download_oci_generation,
)
from tools.ops.restore_smoke import run_restore_smoke

destination = OciObjectStorageDestination(executable="/home/ubuntu/bin/oci")
namespace = destination.namespace()
object_sizes = _remote_object_size_map(destination)
metadata_keys = sorted(
    name
    for name in object_sizes
    if name.startswith("postgres/daily/") and name.endswith(".metadata.json")
)
if not metadata_keys:
    raise RuntimeError("no daily OCI backup metadata objects found")

with tempfile.TemporaryDirectory(
    prefix="v2r-preflight-",
    dir="/var/lib/pubg-insight/backups",
) as temp_dir:
    workdir = Path(temp_dir)
    parse_dir = workdir / "metadata"
    generations = [
        _parse_remote_generation(
            destination,
            metadata_key=key,
            object_sizes=object_sizes,
            workdir=parse_dir,
        )
        for key in metadata_keys
    ]
    daily = [
        generation
        for generation in generations
        if generation.metadata.retention_class == "daily"
        and generation.metadata.status == "success"
    ]
    if not daily:
        raise RuntimeError("no successful daily OCI backup generations found")

    latest = max(daily, key=lambda generation: generation.metadata.created_at_utc)
    artifact, metadata_path, manifest_path = download_oci_generation(
        destination,
        dump_key=latest.dump_key,
        target_dir=workdir / "download",
    )
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    print("OCI_NAMESPACE=" + namespace)
    print("OCI_DUMP_KEY=" + latest.dump_key)
    print("DOWNLOADED_BYTES=" + str(artifact.stat().st_size))
    print("DOWNLOADED_SHA256=" + metadata["sha256"])
    print("METADATA=" + json.dumps(metadata, sort_keys=True))
    print("MANIFEST=" + json.dumps(manifest, sort_keys=True))

    target = "pubg_insight_restore_v2r_" + metadata["sha256"][-12:]
    proof = run_restore_smoke(
        container="pubg-insight-postgres-1",
        user="pubg_insight",
        source_database="pubg_insight",
        target_database=target,
        artifact=artifact,
        metadata_path=metadata_path,
        manifest_path=manifest_path,
        proof_path=workdir / "restore-proof.json",
    )
    print("RESTORE_PROOF=" + json.dumps(proof, sort_keys=True))
PY

echo '===V2R_PRE_DONE==='
