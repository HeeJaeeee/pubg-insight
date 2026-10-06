from __future__ import annotations

import hashlib
import json
from dataclasses import replace
from datetime import datetime, timezone
from pathlib import Path

import pytest

from tools.ops.backup import (
    BackupMetadata,
    apply_oci_retention,
    build_generation_id,
    build_oci_generation_object_names,
    download_oci_generation,
    run_backup,
    select_retained_generations,
    serialize_backup_metadata,
    upload_oci_generation,
)
from tools.ops.restore_smoke import (
    BackupIntegrityError,
    RestoreIsolationError,
    assert_isolated_restore_target,
    compare_restore_manifest,
    verify_artifact_checksum,
)

EXPECTED_METADATA_KEYS = {
    "schema_version",
    "created_at_utc",
    "logical_database_name",
    "postgres_version",
    "dump_format",
    "artifact_filename",
    "artifact_bytes",
    "sha256",
    "retention_class",
    "destination_kind",
    "status",
}


def _metadata(day: int, retention_class: str) -> BackupMetadata:
    created = datetime(2026, 9, day, 3, 0, tzinfo=timezone.utc)
    return BackupMetadata(
        schema_version=1,
        created_at_utc=created.isoformat().replace("+00:00", "Z"),
        logical_database_name="pubg_insight",
        postgres_version="18.6",
        dump_format="custom",
        artifact_filename=f"pubg-insight-{day:02d}.dump",
        artifact_bytes=1024 + day,
        sha256=f"{day:064x}",
        retention_class=retention_class,
        destination_kind="local",
        status="success",
    )


def test_backup_metadata_serialization_uses_exact_frozen_non_sensitive_fields(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://secret-user:secret-pass@db.example/pubg_insight")
    monkeypatch.setenv("BETTER_AUTH_SECRET", "super-secret-auth-token")
    monkeypatch.setenv("PUBG_API_KEY", "super-secret-pubg-token")
    monkeypatch.setenv("REDIS_URL", "redis://:secret-redis@redis:6379/0")

    payload = serialize_backup_metadata(_metadata(15, "daily"))
    decoded = json.loads(payload)

    assert set(decoded) == EXPECTED_METADATA_KEYS
    assert decoded["logical_database_name"] == "pubg_insight"
    assert decoded["destination_kind"] == "local"
    for secret in (
        "secret-user",
        "secret-pass",
        "super-secret-auth-token",
        "super-secret-pubg-token",
        "secret-redis",
    ):
        assert secret not in payload


def test_retention_keeps_newest_seven_daily_and_four_weekly_only() -> None:
    daily = [_metadata(day, "daily") for day in range(1, 11)]
    weekly = [_metadata(day, "weekly") for day in range(11, 17)]

    retained = select_retained_generations([*daily, *weekly])

    assert len(retained) == 11
    retained_daily = [item for item in retained if item.retention_class == "daily"]
    retained_weekly = [item for item in retained if item.retention_class == "weekly"]
    assert [item.created_at_utc for item in retained_daily] == [
        item.created_at_utc for item in reversed(daily[-7:])
    ]
    assert [item.created_at_utc for item in retained_weekly] == [
        item.created_at_utc for item in reversed(weekly[-4:])
    ]


def test_restore_refuses_same_source_and_target_logical_database() -> None:
    with pytest.raises(RestoreIsolationError):
        assert_isolated_restore_target("pubg_insight", "pubg_insight")

    assert_isolated_restore_target("pubg_insight", "pubg_insight_restore_20260915")


def test_checksum_mismatch_fails_before_restore(tmp_path: Path) -> None:
    artifact = tmp_path / "backup.dump"
    artifact.write_bytes(b"actual backup bytes")

    with pytest.raises(BackupIntegrityError):
        verify_artifact_checksum(artifact, "0" * 64)

    expected = hashlib.sha256(artifact.read_bytes()).hexdigest()
    verify_artifact_checksum(artifact, expected)


def test_restore_manifest_requires_auth_and_app_schema_and_exact_table_counts() -> None:
    source = {
        "schemas": ["app", "auth"],
        "tables": {
            "app.players": 3,
            "app.matches": 12,
            "auth.user": 4,
            "auth.session": 2,
        },
        "app_alembic_head": "phase7_saved_comparisons",
    }
    compare_restore_manifest(source, dict(source))

    missing_auth = {**source, "schemas": ["app"]}
    with pytest.raises(BackupIntegrityError):
        compare_restore_manifest(source, missing_auth)

    bad_count = {
        **source,
        "tables": {**source["tables"], "app.matches": 11},
    }
    with pytest.raises(BackupIntegrityError):
        compare_restore_manifest(source, bad_count)

    bad_head = {**source, "app_alembic_head": "older_head"}
    with pytest.raises(BackupIntegrityError):
        compare_restore_manifest(source, bad_head)


class _FakeOciDestination:
    def __init__(self) -> None:
        self.objects: dict[str, bytes] = {}
        self.deleted: list[str] = []
        self.size_overrides: dict[str, int] = {}
        self.namespace_calls = 0

    def namespace(self) -> str:
        self.namespace_calls += 1
        return "axcefdeypwzk"

    def upload_file(self, source: Path, object_name: str) -> None:
        self.objects[object_name] = source.read_bytes()

    def download_file(self, object_name: str, target: Path) -> None:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(self.objects[object_name])

    def list_objects(self) -> list[dict[str, object]]:
        return [
            {
                "name": name,
                "size": self.size_overrides.get(name, len(payload)),
            }
            for name, payload in sorted(self.objects.items())
        ]

    def delete_object(self, object_name: str) -> None:
        self.deleted.append(object_name)
        self.objects.pop(object_name, None)


def test_generation_id_is_deterministic_from_created_at_and_checksum() -> None:
    metadata = replace(_metadata(15, "daily"), destination_kind="oci")

    assert build_generation_id(metadata) == "20260915T030000Z-00000000000f"


def test_oci_upload_writes_exact_three_generation_objects_and_verifies_remote_sizes(tmp_path: Path) -> None:
    artifact = tmp_path / "pubg-insight.dump"
    artifact.write_bytes(b"dump-bytes")
    metadata = replace(
        _metadata(15, "daily"),
        destination_kind="oci",
        artifact_filename=artifact.name,
        artifact_bytes=artifact.stat().st_size,
        sha256=hashlib.sha256(artifact.read_bytes()).hexdigest(),
    )
    metadata_path = tmp_path / "pubg-insight.dump.metadata.json"
    metadata_path.write_text(serialize_backup_metadata(metadata) + "\n", encoding="utf-8")
    manifest_path = tmp_path / "pubg-insight.dump.manifest.json"
    manifest_path.write_text('{"app_alembic_head":"head","schemas":["app","auth"],"tables":{}}\n', encoding="utf-8")

    destination = _FakeOciDestination()
    keys = upload_oci_generation(
        destination,
        metadata=metadata,
        artifact=artifact,
        metadata_path=metadata_path,
        manifest_path=manifest_path,
    )

    generation_id = build_generation_id(metadata)
    assert keys == build_oci_generation_object_names(
        retention_class="daily",
        generation_id=generation_id,
        artifact_filename=artifact.name,
    )
    assert set(destination.objects) == set(keys)
    assert destination.deleted == []


def test_oci_download_materializes_exact_verified_generation(tmp_path: Path) -> None:
    destination = _FakeOciDestination()
    metadata = replace(_metadata(15, "daily"), destination_kind="oci")
    dump_key, metadata_key, manifest_key = _seed_remote_generation(destination, metadata)
    destination.objects[dump_key] = b"x" * metadata.artifact_bytes
    metadata = replace(metadata, sha256=hashlib.sha256(destination.objects[dump_key]).hexdigest())
    generation_id = build_generation_id(metadata)
    dump_key, metadata_key, manifest_key = build_oci_generation_object_names(
        retention_class="daily",
        generation_id=generation_id,
        artifact_filename=metadata.artifact_filename,
    )
    destination.objects = {
        dump_key: b"x" * metadata.artifact_bytes,
        metadata_key: (serialize_backup_metadata(metadata) + "\n").encode(),
        manifest_key: b'{"app_alembic_head":"head","schemas":["app","auth"],"tables":{}}\n',
    }

    artifact, metadata_path, manifest_path = download_oci_generation(
        destination,
        dump_key=dump_key,
        target_dir=tmp_path / "download",
    )

    assert artifact.name == metadata.artifact_filename
    assert artifact.read_bytes() == destination.objects[dump_key]
    assert json.loads(metadata_path.read_text(encoding="utf-8"))["sha256"] == metadata.sha256
    assert json.loads(manifest_path.read_text(encoding="utf-8"))["schemas"] == ["app", "auth"]


def test_oci_download_fails_closed_on_downloaded_checksum_mismatch(tmp_path: Path) -> None:
    destination = _FakeOciDestination()
    metadata = replace(_metadata(15, "daily"), destination_kind="oci")
    dump_key, _metadata_key, _manifest_key = _seed_remote_generation(destination, metadata)
    destination.objects[dump_key] = b"x" * metadata.artifact_bytes

    with pytest.raises(RuntimeError, match="checksum"):
        download_oci_generation(
            destination,
            dump_key=dump_key,
            target_dir=tmp_path / "download",
        )


def test_oci_upload_fails_closed_on_remote_size_mismatch(tmp_path: Path) -> None:
    artifact = tmp_path / "pubg-insight.dump"
    artifact.write_bytes(b"dump-bytes")
    metadata = replace(
        _metadata(15, "daily"),
        destination_kind="oci",
        artifact_filename=artifact.name,
        artifact_bytes=artifact.stat().st_size,
        sha256=hashlib.sha256(artifact.read_bytes()).hexdigest(),
    )
    metadata_path = tmp_path / "pubg-insight.dump.metadata.json"
    metadata_path.write_text(serialize_backup_metadata(metadata) + "\n", encoding="utf-8")
    manifest_path = tmp_path / "pubg-insight.dump.manifest.json"
    manifest_path.write_text("{}\n", encoding="utf-8")

    destination = _FakeOciDestination()
    dump_key, _metadata_key, _manifest_key = build_oci_generation_object_names(
        retention_class="daily",
        generation_id=build_generation_id(metadata),
        artifact_filename=artifact.name,
    )
    destination.size_overrides[dump_key] = artifact.stat().st_size + 1

    with pytest.raises(RuntimeError, match="size"):
        upload_oci_generation(
            destination,
            metadata=metadata,
            artifact=artifact,
            metadata_path=metadata_path,
            manifest_path=manifest_path,
        )


def _seed_remote_generation(destination: _FakeOciDestination, metadata: BackupMetadata) -> tuple[str, str, str]:
    metadata = replace(metadata, destination_kind="oci")
    keys = build_oci_generation_object_names(
        retention_class=metadata.retention_class,
        generation_id=build_generation_id(metadata),
        artifact_filename=metadata.artifact_filename,
    )
    dump_key, metadata_key, manifest_key = keys
    destination.objects[dump_key] = b"x" * metadata.artifact_bytes
    destination.objects[metadata_key] = (serialize_backup_metadata(metadata) + "\n").encode()
    destination.objects[manifest_key] = b"{}\n"
    return keys


def test_oci_retention_deletes_only_expired_complete_successful_generations(tmp_path: Path) -> None:
    destination = _FakeOciDestination()
    daily = [replace(_metadata(day, "daily"), destination_kind="oci") for day in range(1, 9)]
    weekly = [replace(_metadata(day, "weekly"), destination_kind="oci") for day in range(11, 16)]

    daily_keys = {item.created_at_utc: _seed_remote_generation(destination, item) for item in daily}
    weekly_keys = {item.created_at_utc: _seed_remote_generation(destination, item) for item in weekly}

    deleted = apply_oci_retention(destination, workdir=tmp_path / "retention")

    expected = {
        *daily_keys[daily[0].created_at_utc],
        *weekly_keys[weekly[0].created_at_utc],
    }
    assert set(deleted) == expected
    assert set(destination.deleted) == expected
    assert len(destination.objects) == 11 * 3


def test_run_backup_oci_connects_dump_upload_verification_and_retention(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    destination = _FakeOciDestination()
    executables: list[str] = []

    def fake_destination(*, executable: str) -> _FakeOciDestination:
        executables.append(executable)
        return destination

    def fake_dump(_container: str, target: Path, *_args: str) -> None:
        target.write_bytes(b"production-dump")

    monkeypatch.setattr(
        "tools.ops.backup.capture_database_manifest",
        lambda *_args: {
            "schemas": ["app", "auth"],
            "tables": {"app.players": 0, "auth.user": 0},
            "app_alembic_head": "phase7_saved_comparisons",
        },
    )
    monkeypatch.setattr("tools.ops.backup._psql", lambda *_args: "18.6")
    monkeypatch.setattr("tools.ops.backup.docker_exec_to_file", fake_dump)
    monkeypatch.setattr("tools.ops.backup.OciObjectStorageDestination", fake_destination)

    artifact = tmp_path / "pubg-insight.dump"
    metadata, _manifest, metadata_path, manifest_path = run_backup(
        container="pubg-insight-postgres",
        user="pubg_insight",
        database="pubg_insight",
        artifact=artifact,
        retention_class="daily",
        destination_kind="oci",
        oci_executable="/home/ubuntu/bin/oci",
    )

    assert executables == ["/home/ubuntu/bin/oci"]
    assert destination.namespace_calls == 1
    assert metadata.destination_kind == "oci"
    assert metadata.status == "success"
    assert artifact.is_file()
    assert metadata_path.is_file()
    assert manifest_path.is_file()
    assert len(destination.objects) == 3
    assert destination.deleted == []


def test_oci_retention_fails_closed_when_generation_sidecar_is_incomplete(tmp_path: Path) -> None:
    destination = _FakeOciDestination()
    metadata = replace(_metadata(1, "daily"), destination_kind="oci")
    dump_key, _metadata_key, _manifest_key = _seed_remote_generation(destination, metadata)
    del destination.objects[dump_key]

    with pytest.raises(RuntimeError, match="incomplete"):
        apply_oci_retention(destination, workdir=tmp_path / "retention")

    assert destination.deleted == []
