from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any

_IDENTIFIER = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
_CONTAINER_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]*$")


class OpsCommandError(RuntimeError):
    """Raised when a bounded local operations command fails."""


def require_identifier(value: str, *, label: str) -> str:
    if not _IDENTIFIER.fullmatch(value):
        raise ValueError(f"invalid {label} identifier")
    return value


def require_container_name(value: str) -> str:
    if not _CONTAINER_NAME.fullmatch(value):
        raise ValueError("invalid container name")
    return value


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def canonical_json(value: Mapping[str, Any]) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def require_command(name: str) -> str:
    resolved = shutil.which(name)
    if resolved is None:
        raise OpsCommandError(f"required command not found: {name}")
    return resolved


def run_text(command: Sequence[str], *, stdin_text: str | None = None) -> str:
    completed = subprocess.run(
        list(command),
        text=True,
        encoding="utf-8",
        errors="replace",
        input=stdin_text,
        capture_output=True,
        check=False,
    )
    if completed.returncode != 0:
        raise OpsCommandError(
            f"operations command failed: {Path(command[0]).name} exit={completed.returncode}"
        )
    return completed.stdout


def docker_exec_text(container: str, *command: str) -> str:
    require_container_name(container)
    docker = require_command("docker")
    return run_text([docker, "exec", "-i", container, *command])


def docker_exec_to_file(container: str, output_path: Path, *command: str) -> None:
    require_container_name(container)
    docker = require_command("docker")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("wb") as output:
        completed = subprocess.run(
            [docker, "exec", "-i", container, *command],
            stdout=output,
            stderr=subprocess.PIPE,
            check=False,
        )
    if completed.returncode != 0:
        output_path.unlink(missing_ok=True)
        raise OpsCommandError(
            f"operations command failed: docker exec {container} {command[0]} exit={completed.returncode}"
        )


def docker_exec_from_file(container: str, input_path: Path, *command: str) -> None:
    require_container_name(container)
    docker = require_command("docker")
    with input_path.open("rb") as source:
        completed = subprocess.run(
            [docker, "exec", "-i", container, *command],
            stdin=source,
            capture_output=True,
            check=False,
        )
    if completed.returncode != 0:
        raise OpsCommandError(
            f"operations command failed: docker exec {container} {command[0]} exit={completed.returncode}"
        )
