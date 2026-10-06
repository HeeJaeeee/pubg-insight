from __future__ import annotations

import argparse
import json
from collections.abc import Mapping
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from tools.ops.backup import capture_database_manifest
from tools.ops.common import (
    canonical_json,
    docker_exec_from_file,
    docker_exec_text,
    require_container_name,
    require_identifier,
    sha256_file,
)


class BackupIntegrityError(RuntimeError):
    """Raised when a backup/restore integrity invariant fails."""


class RestoreIsolationError(RuntimeError):
    """Raised before any restore when the target is not disposable/isolated."""


def assert_isolated_restore_target(source_database: str, target_database: str) -> None:
    require_identifier(source_database, label="source database")
    require_identifier(target_database, label="restore target database")
    if source_database == target_database:
        raise RestoreIsolationError("restore target must not equal the active source database")
    if not target_database.startswith(f"{source_database}_restore_"):
        raise RestoreIsolationError("restore target must use the disposable source_restore_* namespace")


def verify_artifact_checksum(artifact: Path, expected_sha256: str) -> None:
    if not artifact.is_file():
        raise BackupIntegrityError("backup artifact is missing")
    actual = sha256_file(artifact)
    if actual != expected_sha256:
        raise BackupIntegrityError("backup artifact checksum mismatch")


def compare_restore_manifest(source: Mapping[str, Any], restored: Mapping[str, Any]) -> None:
    source_schemas = set(source.get("schemas") or [])
    restored_schemas = set(restored.get("schemas") or [])
    if not {"auth", "app"}.issubset(source_schemas):
        raise BackupIntegrityError("source manifest does not contain auth and app schemas")
    if restored_schemas != source_schemas:
        raise BackupIntegrityError("restored schema set does not match source manifest")

    source_tables = source.get("tables")
    restored_tables = restored.get("tables")
    if not isinstance(source_tables, Mapping) or not isinstance(restored_tables, Mapping):
        raise BackupIntegrityError("restore manifest table counts are missing")
    if dict(restored_tables) != dict(source_tables):
        raise BackupIntegrityError("restored table row counts do not match source manifest")

    source_head = source.get("app_alembic_head")
    restored_head = restored.get("app_alembic_head")
    if not isinstance(source_head, str) or not source_head or restored_head != source_head:
        raise BackupIntegrityError("restored app Alembic head does not match source manifest")


def build_pg_restore_command(pg_restore: str, artifact: Path, target_database: str) -> list[str]:
    require_identifier(target_database, label="restore target database")
    return [
        pg_restore,
        "--no-owner",
        "--no-acl",
        "--dbname",
        target_database,
        str(artifact),
    ]


def _psql_admin(container: str, user: str, sql: str) -> str:
    require_identifier(user, label="PostgreSQL user")
    return docker_exec_text(
        container,
        "psql",
        "-X",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        user,
        "-d",
        "postgres",
        "-At",
        "-c",
        sql,
    )


def _database_exists(container: str, user: str, database: str) -> bool:
    require_identifier(database, label="PostgreSQL database")
    result = _psql_admin(
        container,
        user,
        f"SELECT 1 FROM pg_database WHERE datname = '{database}';",
    )
    return result.strip() == "1"


def _create_database(container: str, user: str, database: str) -> None:
    require_identifier(database, label="PostgreSQL database")
    if _database_exists(container, user, database):
        raise RestoreIsolationError("disposable restore target already exists")
    _psql_admin(container, user, f'CREATE DATABASE "{database}";')


def _drop_database(container: str, user: str, database: str) -> None:
    require_identifier(database, label="PostgreSQL database")
    if _database_exists(container, user, database):
        _psql_admin(container, user, f'DROP DATABASE "{database}";')


def run_restore_smoke(
    *,
    container: str,
    user: str,
    source_database: str,
    target_database: str,
    artifact: Path,
    metadata_path: Path,
    manifest_path: Path,
    proof_path: Path,
) -> dict[str, Any]:
    assert_isolated_restore_target(source_database, target_database)
    require_container_name(container)
    require_identifier(user, label="PostgreSQL user")

    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    source_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if not isinstance(metadata, dict) or not isinstance(source_manifest, dict):
        raise BackupIntegrityError("backup metadata/manifest must be JSON objects")
    if metadata.get("logical_database_name") != source_database:
        raise BackupIntegrityError("backup metadata source database mismatch")
    expected_sha = metadata.get("sha256")
    if not isinstance(expected_sha, str) or len(expected_sha) != 64:
        raise BackupIntegrityError("backup metadata checksum is invalid")
    verify_artifact_checksum(artifact, expected_sha)

    created = False
    try:
        _create_database(container, user, target_database)
        created = True
        docker_exec_from_file(
            container,
            artifact,
            "pg_restore",
            "-U",
            user,
            "-d",
            target_database,
            "--no-owner",
            "--no-acl",
        )
        restored_manifest = capture_database_manifest(container, user, target_database)
        compare_restore_manifest(source_manifest, restored_manifest)
    except Exception:
        if created:
            _drop_database(container, user, target_database)
        raise

    _drop_database(container, user, target_database)
    proof = {
        "schema_version": 1,
        "created_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "status": "success",
        "source_database": source_database,
        "target_database": target_database,
        "artifact_path": str(artifact.resolve()),
        "artifact_filename": artifact.name,
        "artifact_sha256": expected_sha,
        "metadata_path": str(metadata_path.resolve()),
        "manifest_path": str(manifest_path.resolve()),
        "checksum_verified": True,
        "auth_schema_present": "auth" in restored_manifest["schemas"],
        "app_schema_present": "app" in restored_manifest["schemas"],
        "row_counts_match": True,
        "app_alembic_head_match": True,
        "target_cleanup": "dropped",
    }
    proof_path.parent.mkdir(parents=True, exist_ok=True)
    proof_path.write_text(json.dumps(proof, sort_keys=True, indent=2) + "\n", encoding="utf-8")
    return proof


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Restore a Phase 9 backup into an isolated disposable database")
    parser.add_argument("--container", required=True)
    parser.add_argument("--user", required=True)
    parser.add_argument("--source-database", required=True)
    parser.add_argument("--target-database", required=True)
    parser.add_argument("--artifact", type=Path, required=True)
    parser.add_argument("--metadata", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--proof", type=Path, required=True)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    proof = run_restore_smoke(
        container=args.container,
        user=args.user,
        source_database=args.source_database,
        target_database=args.target_database,
        artifact=args.artifact,
        metadata_path=args.metadata,
        manifest_path=args.manifest,
        proof_path=args.proof,
    )
    print(canonical_json(proof))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
