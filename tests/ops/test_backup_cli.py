from __future__ import annotations

from pathlib import Path

import pytest

from tools.ops.backup import (
    OCI_BUCKET,
    OCI_NAMESPACE,
    OCI_OBJECT_PREFIX,
    OCI_REGION,
    OciObjectStorageDestination,
    build_oci_generation_object_names,
    build_oci_namespace_get_command,
    build_oci_object_delete_command,
    build_oci_object_get_command,
    build_oci_object_list_command,
    build_oci_object_put_command,
    build_parser,
    build_pg_dump_command,
)
from tools.ops.restore_smoke import build_pg_restore_command


def test_pg_dump_command_uses_frozen_custom_portable_flags_without_credentials(tmp_path: Path) -> None:
    artifact = tmp_path / "backup.dump"
    command = build_pg_dump_command("pg_dump", artifact)

    assert command[0] == "pg_dump"
    assert "--format=custom" in command
    assert "--no-owner" in command
    assert "--no-acl" in command
    assert "--file" in command
    assert str(artifact) in command
    joined = " ".join(command).lower()
    assert "postgresql://" not in joined
    assert "password=" not in joined
    assert "secret" not in joined


def test_pg_restore_command_targets_only_explicit_disposable_database(tmp_path: Path) -> None:
    artifact = tmp_path / "backup.dump"
    command = build_pg_restore_command("pg_restore", artifact, "pubg_insight_restore_20260915")

    assert command[0] == "pg_restore"
    assert "--no-owner" in command
    assert "--no-acl" in command
    assert "--dbname" in command
    assert "pubg_insight_restore_20260915" in command
    assert "--clean" not in command
    assert "--create" not in command


def test_backup_and_restore_cli_modules_expose_main_without_implicit_execution() -> None:
    from tools.ops import backup, restore_smoke

    assert callable(backup.main)
    assert callable(restore_smoke.main)


def test_backup_cli_accepts_oci_destination_and_explicit_oci_executable(tmp_path: Path) -> None:
    args = build_parser().parse_args(
        [
            "--container",
            "pubg-insight-postgres",
            "--user",
            "pubg_insight",
            "--database",
            "pubg_insight",
            "--artifact",
            str(tmp_path / "backup.dump"),
            "--retention-class",
            "daily",
            "--destination-kind",
            "oci",
            "--oci-executable",
            "/home/ubuntu/bin/oci",
        ]
    )

    assert args.destination_kind == "oci"
    assert args.oci_executable == "/home/ubuntu/bin/oci"


def test_build_pg_restore_command_rejects_suspicious_database_identifier(tmp_path: Path) -> None:
    artifact = tmp_path / "backup.dump"
    with pytest.raises(ValueError):
        build_pg_restore_command("pg_restore", artifact, "pubg_insight; DROP DATABASE pubg_insight")


def _assert_frozen_oci_scope(command: list[str]) -> None:
    assert command[:3] == ["oci", "os", "object"]
    assert ["--auth", "instance_principal"] == command[command.index("--auth") : command.index("--auth") + 2]
    assert ["--region", OCI_REGION] == command[command.index("--region") : command.index("--region") + 2]
    assert ["--namespace-name", OCI_NAMESPACE] == command[
        command.index("--namespace-name") : command.index("--namespace-name") + 2
    ]
    assert ["--bucket-name", OCI_BUCKET] == command[
        command.index("--bucket-name") : command.index("--bucket-name") + 2
    ]


def test_oci_generation_object_names_follow_frozen_deterministic_prefix() -> None:
    dump_key, metadata_key, manifest_key = build_oci_generation_object_names(
        retention_class="daily",
        generation_id="20260918T151500Z-ab12cd34",
        artifact_filename="pubg-insight.dump",
    )

    assert dump_key == "postgres/daily/20260918T151500Z-ab12cd34/pubg-insight.dump"
    assert metadata_key == dump_key + ".metadata.json"
    assert manifest_key == dump_key + ".manifest.json"


@pytest.mark.parametrize(
    ("retention_class", "generation_id", "artifact_filename"),
    [
        ("monthly", "20260918T151500Z", "pubg-insight.dump"),
        ("daily", "../escape", "pubg-insight.dump"),
        ("daily", "20260918T151500Z", "../pubg-insight.dump"),
        ("weekly", "bad/id", "pubg-insight.dump"),
        ("weekly", "20260918T151500Z", r"bad\name.dump"),
    ],
)
def test_oci_generation_object_names_reject_non_frozen_or_unsafe_components(
    retention_class: str,
    generation_id: str,
    artifact_filename: str,
) -> None:
    with pytest.raises(ValueError):
        build_oci_generation_object_names(
            retention_class=retention_class,
            generation_id=generation_id,
            artifact_filename=artifact_filename,
        )


def test_oci_namespace_probe_uses_instance_principal_and_frozen_region() -> None:
    command = build_oci_namespace_get_command()

    assert command == [
        "oci",
        "os",
        "ns",
        "get",
        "--auth",
        "instance_principal",
        "--region",
        OCI_REGION,
        "--query",
        "data",
        "--raw-output",
    ]


def test_oci_object_commands_are_scoped_to_frozen_bucket_and_postgres_prefix(tmp_path: Path) -> None:
    source = tmp_path / "backup.dump"
    target = tmp_path / "download.dump"
    object_name = f"{OCI_OBJECT_PREFIX}backup.dump"

    list_command = build_oci_object_list_command()
    put_command = build_oci_object_put_command(source, object_name)
    get_command = build_oci_object_get_command(object_name, target)
    delete_command = build_oci_object_delete_command(object_name)

    for command in (list_command, put_command, get_command, delete_command):
        _assert_frozen_oci_scope(command)

    assert ["--prefix", OCI_OBJECT_PREFIX] == list_command[
        list_command.index("--prefix") : list_command.index("--prefix") + 2
    ]
    assert "--all" in list_command
    assert ["--name", object_name] == put_command[put_command.index("--name") : put_command.index("--name") + 2]
    assert ["--file", str(source)] == put_command[put_command.index("--file") : put_command.index("--file") + 2]
    assert "--no-overwrite" in put_command
    assert ["--name", object_name] == get_command[get_command.index("--name") : get_command.index("--name") + 2]
    assert ["--file", str(target)] == get_command[get_command.index("--file") : get_command.index("--file") + 2]
    assert delete_command[1:4] == ["os", "object", "delete"]
    assert ["--name", object_name] == delete_command[
        delete_command.index("--name") : delete_command.index("--name") + 2
    ]
    assert "--force" in delete_command
    assert "bucket" not in delete_command[1:3]


@pytest.mark.parametrize(
    "object_name",
    [
        "backup.dump",
        "postgres/",
        "postgres/../backup.dump",
        "postgres//backup.dump",
        r"postgres\backup.dump",
        "/postgres/backup.dump",
    ],
)
def test_oci_object_commands_reject_out_of_prefix_or_ambiguous_names(
    tmp_path: Path,
    object_name: str,
) -> None:
    with pytest.raises(ValueError):
        build_oci_object_put_command(tmp_path / "backup.dump", object_name)
    with pytest.raises(ValueError):
        build_oci_object_delete_command(object_name)


def test_oci_destination_executes_argument_lists_without_shell_or_static_credentials(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[tuple[list[str], dict[str, object]]] = []

    class Result:
        stdout = '{"data": []}'

    def fake_run(command: list[str], **kwargs: object) -> Result:
        calls.append((command, kwargs))
        return Result()

    monkeypatch.setattr("tools.ops.backup.subprocess.run", fake_run)

    destination = OciObjectStorageDestination()
    assert destination.list_objects() == []

    assert len(calls) == 1
    command, kwargs = calls[0]
    assert command == build_oci_object_list_command()
    assert kwargs == {
        "check": True,
        "capture_output": True,
        "text": True,
    }
    joined = " ".join(command).lower()
    assert "api_key" not in joined
    assert "private_key" not in joined
    assert "password" not in joined
    assert "secret" not in joined
