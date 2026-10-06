from __future__ import annotations

import argparse
import json
import subprocess
import tempfile
from collections.abc import Iterable
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from tools.ops.common import (
    canonical_json,
    docker_exec_text,
    docker_exec_to_file,
    require_container_name,
    require_identifier,
    sha256_file,
)

DAILY_RETENTION = 7
WEEKLY_RETENTION = 4

OCI_REGION = "ap-chuncheon-1"
OCI_NAMESPACE = "axcefdeypwzk"
OCI_BUCKET = "pubg-insight-backups"
OCI_OBJECT_PREFIX = "postgres/"
OCI_AUTH = "instance_principal"


def _require_oci_object_name(object_name: str) -> str:
    if not object_name.startswith(OCI_OBJECT_PREFIX) or object_name == OCI_OBJECT_PREFIX:
        raise ValueError(f"OCI object name must be under {OCI_OBJECT_PREFIX!r}")
    if object_name.startswith("/") or "\\" in object_name or "//" in object_name:
        raise ValueError("OCI object name contains an ambiguous path form")
    relative = object_name[len(OCI_OBJECT_PREFIX) :]
    if any(part in {"", ".", ".."} for part in relative.split("/")):
        raise ValueError("OCI object name contains an unsafe path segment")
    return object_name


def _oci_object_command(action: str, *, executable: str = "oci") -> list[str]:
    if action not in {"list", "put", "get", "delete"}:
        raise ValueError("unsupported OCI object action")
    return [
        executable,
        "os",
        "object",
        action,
        "--auth",
        OCI_AUTH,
        "--region",
        OCI_REGION,
        "--namespace-name",
        OCI_NAMESPACE,
        "--bucket-name",
        OCI_BUCKET,
    ]


def _require_oci_path_component(value: str, *, label: str) -> str:
    if not value or value in {".", ".."} or "/" in value or "\\" in value:
        raise ValueError(f"{label} must be a single safe path component")
    if not all(character.isalnum() or character in {".", "_", "-"} for character in value):
        raise ValueError(f"{label} contains unsupported characters")
    return value


def build_oci_generation_object_names(
    *,
    retention_class: str,
    generation_id: str,
    artifact_filename: str,
) -> tuple[str, str, str]:
    if retention_class not in {"daily", "weekly"}:
        raise ValueError("retention_class must be daily or weekly")
    generation_id = _require_oci_path_component(generation_id, label="generation_id")
    artifact_filename = _require_oci_path_component(artifact_filename, label="artifact_filename")
    dump_key = f"{OCI_OBJECT_PREFIX}{retention_class}/{generation_id}/{artifact_filename}"
    _require_oci_object_name(dump_key)
    return (
        dump_key,
        dump_key + ".metadata.json",
        dump_key + ".manifest.json",
    )


def build_oci_namespace_get_command(*, executable: str = "oci") -> list[str]:
    return [
        executable,
        "os",
        "ns",
        "get",
        "--auth",
        OCI_AUTH,
        "--region",
        OCI_REGION,
        "--query",
        "data",
        "--raw-output",
    ]


def build_oci_object_list_command(*, executable: str = "oci") -> list[str]:
    return [
        *_oci_object_command("list", executable=executable),
        "--prefix",
        OCI_OBJECT_PREFIX,
        "--all",
    ]


def build_oci_object_put_command(
    source: Path,
    object_name: str,
    *,
    executable: str = "oci",
) -> list[str]:
    _require_oci_object_name(object_name)
    return [
        *_oci_object_command("put", executable=executable),
        "--name",
        object_name,
        "--file",
        str(source),
        "--no-overwrite",
    ]


def build_oci_object_get_command(
    object_name: str,
    target: Path,
    *,
    executable: str = "oci",
) -> list[str]:
    _require_oci_object_name(object_name)
    return [
        *_oci_object_command("get", executable=executable),
        "--name",
        object_name,
        "--file",
        str(target),
    ]


def build_oci_object_delete_command(
    object_name: str,
    *,
    executable: str = "oci",
) -> list[str]:
    _require_oci_object_name(object_name)
    return [
        *_oci_object_command("delete", executable=executable),
        "--name",
        object_name,
        "--force",
    ]


class OciObjectStorageDestination:
    def __init__(self, *, executable: str = "oci") -> None:
        self.executable = executable

    @staticmethod
    def _run(command: list[str]) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            command,
            check=True,
            capture_output=True,
            text=True,
        )

    def namespace(self) -> str:
        result = self._run(build_oci_namespace_get_command(executable=self.executable))
        namespace = result.stdout.strip()
        if namespace != OCI_NAMESPACE:
            raise RuntimeError("OCI Object Storage namespace does not match the frozen production inventory")
        return namespace

    def list_objects(self) -> list[dict[str, Any]]:
        result = self._run(build_oci_object_list_command(executable=self.executable))
        payload = json.loads(result.stdout)
        if not isinstance(payload, dict) or not isinstance(payload.get("data"), list):
            raise TypeError("OCI object list response does not contain a data array")
        objects: list[dict[str, Any]] = []
        for item in payload["data"]:
            if not isinstance(item, dict):
                raise TypeError("OCI object list contains a non-object entry")
            name = item.get("name")
            if not isinstance(name, str):
                raise TypeError("OCI object list entry is missing a name")
            _require_oci_object_name(name)
            objects.append(item)
        return objects

    def upload_file(self, source: Path, object_name: str) -> None:
        if not source.is_file():
            raise FileNotFoundError(source)
        self._run(build_oci_object_put_command(source, object_name, executable=self.executable))

    def download_file(self, object_name: str, target: Path) -> None:
        target.parent.mkdir(parents=True, exist_ok=True)
        self._run(build_oci_object_get_command(object_name, target, executable=self.executable))

    def delete_object(self, object_name: str) -> None:
        self._run(build_oci_object_delete_command(object_name, executable=self.executable))


@dataclass(frozen=True)
class BackupMetadata:
    schema_version: int
    created_at_utc: str
    logical_database_name: str
    postgres_version: str
    dump_format: str
    artifact_filename: str
    artifact_bytes: int
    sha256: str
    retention_class: str
    destination_kind: str
    status: str


def serialize_backup_metadata(metadata: BackupMetadata) -> str:
    """Serialize only the frozen non-sensitive metadata contract."""

    return canonical_json(asdict(metadata))


@dataclass(frozen=True)
class RemoteBackupGeneration:
    metadata: BackupMetadata
    dump_key: str
    metadata_key: str
    manifest_key: str


def build_generation_id(metadata: BackupMetadata) -> str:
    try:
        created = datetime.fromisoformat(metadata.created_at_utc.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("backup created_at_utc is invalid") from exc
    if created.tzinfo is None:
        raise ValueError("backup created_at_utc must be timezone-aware")
    if len(metadata.sha256) != 64:
        raise ValueError("backup sha256 must be 64 hex characters")
    try:
        int(metadata.sha256, 16)
    except ValueError as exc:
        raise ValueError("backup sha256 must be hexadecimal") from exc
    return f"{created.astimezone(timezone.utc):%Y%m%dT%H%M%SZ}-{metadata.sha256[-12:]}"


def _deserialize_backup_metadata(payload: str) -> BackupMetadata:
    decoded = json.loads(payload)
    if not isinstance(decoded, dict):
        raise TypeError("backup metadata must be a JSON object")
    expected = set(BackupMetadata.__dataclass_fields__)
    if set(decoded) != expected:
        raise ValueError("backup metadata fields do not match the frozen contract")
    return BackupMetadata(**decoded)


def _remote_object_size_map(destination: OciObjectStorageDestination) -> dict[str, int]:
    sizes: dict[str, int] = {}
    for item in destination.list_objects():
        name = item.get("name")
        size = item.get("size")
        if not isinstance(name, str) or not isinstance(size, int) or size < 0:
            raise TypeError("OCI object listing must contain string names and non-negative integer sizes")
        sizes[name] = size
    return sizes


def upload_oci_generation(
    destination: OciObjectStorageDestination,
    *,
    metadata: BackupMetadata,
    artifact: Path,
    metadata_path: Path,
    manifest_path: Path,
) -> tuple[str, str, str]:
    if metadata.destination_kind != "oci" or metadata.status != "success":
        raise ValueError("only successful OCI backup metadata may be uploaded")
    if metadata.artifact_filename != artifact.name:
        raise ValueError("backup metadata artifact filename does not match the dump")
    if metadata_path.name != artifact.name + ".metadata.json":
        raise ValueError("backup metadata sidecar filename does not match the dump")
    if manifest_path.name != artifact.name + ".manifest.json":
        raise ValueError("backup manifest sidecar filename does not match the dump")
    for path in (artifact, metadata_path, manifest_path):
        if not path.is_file():
            raise FileNotFoundError(path)
    if metadata.artifact_bytes != artifact.stat().st_size:
        raise RuntimeError("backup metadata artifact size does not match the local dump")
    if metadata.sha256 != sha256_file(artifact):
        raise RuntimeError("backup metadata checksum does not match the local dump")

    keys = build_oci_generation_object_names(
        retention_class=metadata.retention_class,
        generation_id=build_generation_id(metadata),
        artifact_filename=artifact.name,
    )
    for path, key in zip((artifact, metadata_path, manifest_path), keys, strict=True):
        destination.upload_file(path, key)

    remote_sizes = _remote_object_size_map(destination)
    for path, key in zip((artifact, metadata_path, manifest_path), keys, strict=True):
        if key not in remote_sizes:
            raise RuntimeError(f"uploaded OCI object is missing: {key}")
        if remote_sizes[key] != path.stat().st_size:
            raise RuntimeError(f"uploaded OCI object size mismatch: {key}")
    return keys


def download_oci_generation(
    destination: OciObjectStorageDestination,
    *,
    dump_key: str,
    target_dir: Path,
) -> tuple[Path, Path, Path]:
    _require_oci_object_name(dump_key)
    parts = dump_key.split("/")
    if len(parts) != 4 or parts[0] != OCI_OBJECT_PREFIX.rstrip("/"):
        raise RuntimeError("OCI backup dump object has an invalid generation path")
    retention_class, generation_id, artifact_filename = parts[1], parts[2], parts[3]
    if retention_class not in {"daily", "weekly"}:
        raise RuntimeError("OCI backup dump object has an invalid retention class")
    _require_oci_path_component(generation_id, label="generation_id")
    artifact_filename = _require_oci_path_component(artifact_filename, label="artifact_filename")

    expected_dump_key, metadata_key, manifest_key = build_oci_generation_object_names(
        retention_class=retention_class,
        generation_id=generation_id,
        artifact_filename=artifact_filename,
    )
    if dump_key != expected_dump_key:
        raise RuntimeError("OCI backup dump object does not match the deterministic generation path")

    object_sizes = _remote_object_size_map(destination)
    required = (dump_key, metadata_key, manifest_key)
    missing = [key for key in required if key not in object_sizes]
    if missing:
        raise RuntimeError("OCI backup generation is incomplete")

    target_dir.mkdir(parents=True, exist_ok=True)
    artifact = target_dir / artifact_filename
    metadata_path = target_dir / f"{artifact_filename}.metadata.json"
    manifest_path = target_dir / f"{artifact_filename}.manifest.json"

    for key, path in zip(required, (artifact, metadata_path, manifest_path), strict=True):
        destination.download_file(key, path)
        if not path.is_file() or path.stat().st_size != object_sizes[key]:
            raise RuntimeError(f"downloaded OCI object size mismatch: {key}")

    metadata = _deserialize_backup_metadata(metadata_path.read_text(encoding="utf-8"))
    if metadata.destination_kind != "oci" or metadata.status != "success":
        raise RuntimeError("downloaded OCI backup metadata is not a successful OCI generation")
    if metadata.retention_class != retention_class:
        raise RuntimeError("downloaded OCI backup retention class does not match its object path")
    if metadata.artifact_filename != artifact_filename:
        raise RuntimeError("downloaded OCI backup artifact filename does not match its object path")
    if build_generation_id(metadata) != generation_id:
        raise RuntimeError("downloaded OCI backup generation id does not match its metadata")
    if metadata.artifact_bytes != artifact.stat().st_size:
        raise RuntimeError("downloaded OCI backup dump size does not match its metadata")
    if sha256_file(artifact) != metadata.sha256:
        raise RuntimeError("downloaded OCI backup checksum does not match its metadata")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if not isinstance(manifest, dict):
        raise TypeError("downloaded OCI backup manifest must be a JSON object")

    return artifact, metadata_path, manifest_path


def _parse_remote_generation(
    destination: OciObjectStorageDestination,
    *,
    metadata_key: str,
    object_sizes: dict[str, int],
    workdir: Path,
) -> RemoteBackupGeneration:
    parts = metadata_key.split("/")
    if len(parts) != 4 or parts[0] != OCI_OBJECT_PREFIX.rstrip("/"):
        raise RuntimeError("OCI backup metadata object has an invalid generation path")
    retention_class, generation_id, sidecar_name = parts[1], parts[2], parts[3]
    if retention_class not in {"daily", "weekly"}:
        raise RuntimeError("OCI backup metadata object has an invalid retention class")
    _require_oci_path_component(generation_id, label="generation_id")
    suffix = ".metadata.json"
    if not sidecar_name.endswith(suffix):
        raise RuntimeError("OCI backup metadata object has an invalid sidecar suffix")
    artifact_filename = _require_oci_path_component(sidecar_name[: -len(suffix)], label="artifact_filename")
    dump_key, expected_metadata_key, manifest_key = build_oci_generation_object_names(
        retention_class=retention_class,
        generation_id=generation_id,
        artifact_filename=artifact_filename,
    )
    if metadata_key != expected_metadata_key:
        raise RuntimeError("OCI backup metadata object does not match the deterministic generation path")
    if dump_key not in object_sizes or manifest_key not in object_sizes:
        raise RuntimeError("OCI backup generation is incomplete")

    local_metadata = workdir / retention_class / generation_id / sidecar_name
    destination.download_file(metadata_key, local_metadata)
    metadata = _deserialize_backup_metadata(local_metadata.read_text(encoding="utf-8"))
    if metadata.destination_kind != "oci":
        raise RuntimeError("remote backup metadata destination kind is not OCI")
    if metadata.retention_class != retention_class:
        raise RuntimeError("remote backup retention class does not match its object path")
    if metadata.artifact_filename != artifact_filename:
        raise RuntimeError("remote backup artifact filename does not match its object path")
    if build_generation_id(metadata) != generation_id:
        raise RuntimeError("remote backup generation id does not match its metadata")
    if metadata.status == "success" and metadata.artifact_bytes != object_sizes[dump_key]:
        raise RuntimeError("remote backup dump size does not match its metadata")

    return RemoteBackupGeneration(
        metadata=metadata,
        dump_key=dump_key,
        metadata_key=metadata_key,
        manifest_key=manifest_key,
    )


def apply_oci_retention(
    destination: OciObjectStorageDestination,
    *,
    workdir: Path,
) -> list[str]:
    object_sizes = _remote_object_size_map(destination)
    metadata_keys = sorted(name for name in object_sizes if name.endswith(".metadata.json"))
    workdir.mkdir(parents=True, exist_ok=True)
    generations = [
        _parse_remote_generation(
            destination,
            metadata_key=metadata_key,
            object_sizes=object_sizes,
            workdir=workdir,
        )
        for metadata_key in metadata_keys
    ]

    known_keys = {
        key
        for generation in generations
        for key in (generation.dump_key, generation.metadata_key, generation.manifest_key)
    }
    unexpected = set(object_sizes) - known_keys
    if unexpected:
        raise RuntimeError("OCI backup prefix contains orphan or unexpected objects")

    retained = select_retained_generations(generation.metadata for generation in generations)
    retained_dump_keys = {
        build_oci_generation_object_names(
            retention_class=item.retention_class,
            generation_id=build_generation_id(item),
            artifact_filename=item.artifact_filename,
        )[0]
        for item in retained
    }

    deleted: list[str] = []
    for generation in generations:
        if generation.metadata.status != "success" or generation.dump_key in retained_dump_keys:
            continue
        for key in (generation.dump_key, generation.metadata_key, generation.manifest_key):
            destination.delete_object(key)
            deleted.append(key)
    return deleted


def select_retained_generations(items: Iterable[BackupMetadata]) -> list[BackupMetadata]:
    """Return the newest 7 daily and 4 weekly successful generations."""

    grouped: dict[str, list[BackupMetadata]] = {"daily": [], "weekly": []}
    for item in items:
        if item.status != "success" or item.retention_class not in grouped:
            continue
        grouped[item.retention_class].append(item)

    for values in grouped.values():
        values.sort(key=lambda item: item.created_at_utc, reverse=True)

    return [
        *grouped["daily"][:DAILY_RETENTION],
        *grouped["weekly"][:WEEKLY_RETENTION],
    ]


def build_pg_dump_command(pg_dump: str, artifact: Path) -> list[str]:
    return [
        pg_dump,
        "--format=custom",
        "--no-owner",
        "--no-acl",
        "--file",
        str(artifact),
    ]


def _quote_identifier(value: str) -> str:
    require_identifier(value, label="PostgreSQL")
    return f'"{value}"'


def _psql(container: str, user: str, database: str, sql: str) -> str:
    require_identifier(user, label="PostgreSQL user")
    require_identifier(database, label="PostgreSQL database")
    return docker_exec_text(
        container,
        "psql",
        "-X",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        user,
        "-d",
        database,
        "-At",
        "-F",
        "|",
        "-c",
        sql,
    )


def capture_database_manifest(container: str, user: str, database: str) -> dict[str, Any]:
    """Capture only schema names, base-table row counts, and the app Alembic head."""

    schema_output = _psql(
        container,
        user,
        database,
        "SELECT schema_name FROM information_schema.schemata "
        "WHERE schema_name IN ('app','auth') ORDER BY schema_name;",
    )
    schemas = [line.strip() for line in schema_output.splitlines() if line.strip()]

    table_output = _psql(
        container,
        user,
        database,
        "SELECT schemaname,tablename FROM pg_tables "
        "WHERE schemaname IN ('app','auth') ORDER BY schemaname,tablename;",
    )
    tables: dict[str, int] = {}
    for line in table_output.splitlines():
        if not line.strip():
            continue
        schema, table = line.split("|", 1)
        qualified = f"{schema}.{table}"
        count_output = _psql(
            container,
            user,
            database,
            f"SELECT count(*) FROM {_quote_identifier(schema)}.{_quote_identifier(table)};",
        )
        tables[qualified] = int(count_output.strip())

    alembic_head = _psql(
        container,
        user,
        database,
        "SELECT version_num FROM app.alembic_version ORDER BY version_num LIMIT 1;",
    ).strip()

    return {
        "schemas": schemas,
        "tables": tables,
        "app_alembic_head": alembic_head,
    }


def run_backup(
    *,
    container: str,
    user: str,
    database: str,
    artifact: Path,
    retention_class: str,
    destination_kind: str = "local",
    oci_executable: str = "oci",
) -> tuple[BackupMetadata, dict[str, Any], Path, Path]:
    require_container_name(container)
    require_identifier(user, label="PostgreSQL user")
    require_identifier(database, label="PostgreSQL database")
    if retention_class not in {"daily", "weekly"}:
        raise ValueError("retention_class must be daily or weekly")
    if destination_kind not in {"local", "oci"}:
        raise ValueError("destination_kind must be local or oci")

    artifact = artifact.resolve()
    artifact.parent.mkdir(parents=True, exist_ok=True)
    manifest = capture_database_manifest(container, user, database)
    postgres_version = _psql(container, user, database, "SHOW server_version;").strip()

    docker_exec_to_file(
        container,
        artifact,
        "pg_dump",
        "-U",
        user,
        "-d",
        database,
        "--format=custom",
        "--no-owner",
        "--no-acl",
    )
    if not artifact.is_file() or artifact.stat().st_size <= 0:
        raise RuntimeError("pg_dump did not produce a non-empty artifact")

    metadata = BackupMetadata(
        schema_version=1,
        created_at_utc=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        logical_database_name=database,
        postgres_version=postgres_version,
        dump_format="custom",
        artifact_filename=artifact.name,
        artifact_bytes=artifact.stat().st_size,
        sha256=sha256_file(artifact),
        retention_class=retention_class,
        destination_kind=destination_kind,
        status="success",
    )

    metadata_path = artifact.with_suffix(artifact.suffix + ".metadata.json")
    manifest_path = artifact.with_suffix(artifact.suffix + ".manifest.json")
    metadata_path.write_text(serialize_backup_metadata(metadata) + "\n", encoding="utf-8")
    manifest_path.write_text(json.dumps(manifest, sort_keys=True, indent=2) + "\n", encoding="utf-8")

    if destination_kind == "oci":
        destination = OciObjectStorageDestination(executable=oci_executable)
        destination.namespace()
        upload_oci_generation(
            destination,
            metadata=metadata,
            artifact=artifact,
            metadata_path=metadata_path,
            manifest_path=manifest_path,
        )
        with tempfile.TemporaryDirectory(prefix=".oci-retention-", dir=artifact.parent) as temp_dir:
            apply_oci_retention(destination, workdir=Path(temp_dir))

    return metadata, manifest, metadata_path, manifest_path


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Create a PostgreSQL custom-format backup")
    parser.add_argument("--container", required=True)
    parser.add_argument("--user", required=True)
    parser.add_argument("--database", required=True)
    parser.add_argument("--artifact", type=Path, required=True)
    parser.add_argument("--retention-class", choices=("daily", "weekly"), required=True)
    parser.add_argument("--destination-kind", choices=("local", "oci"), default="local")
    parser.add_argument("--oci-executable", default="oci")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    metadata, _manifest, metadata_path, manifest_path = run_backup(
        container=args.container,
        user=args.user,
        database=args.database,
        artifact=args.artifact,
        retention_class=args.retention_class,
        destination_kind=args.destination_kind,
        oci_executable=args.oci_executable,
    )
    print(
        canonical_json(
            {
                "status": metadata.status,
                "artifact_filename": metadata.artifact_filename,
                "artifact_bytes": metadata.artifact_bytes,
                "sha256": metadata.sha256,
                "metadata_filename": metadata_path.name,
                "manifest_filename": manifest_path.name,
            }
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
