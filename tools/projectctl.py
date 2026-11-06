from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import tomllib

ROOT = Path(__file__).resolve().parents[1]
if sys.platform == "win32":
    codex_node = Path(r"C:\Users\Jaehee\AppData\Local\OpenAI\Codex\bin\5b9024f90663758b")
    if codex_node.is_dir():
        _current_path = os.environ.get("PATH", "")
        _parts = [p for p in _current_path.split(os.pathsep) if p and Path(p) != codex_node]
        os.environ["PATH"] = str(codex_node) + os.pathsep + os.pathsep.join(_parts)

PROTOCOL = ROOT / "PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md"
PROTOCOL_SHA256 = "84e8b19058b9ae3c5a20368da8ba856d5dc7a23f471fb75466cca190f38368be"
AGENT_CONTEXT_COMMAND = "python tools/projectctl.py context"

REQUIRED_PHASE0_FILES = (
    "AGENTS.md",
    ".agent/task.yaml",
    ".agent/handoff.md",
    ".agent/workplan.json",
    ".agent/checkpoint.json",
    ".env.example",
    ".node-version",
    ".python-version",
    "package.json",
    "pnpm-workspace.yaml",
    "apps/web/package.json",
    "backend/pyproject.toml",
    "docs/PRODUCT.md",
    "docs/ARCHITECTURE.md",
    "docs/DATA_DEFINITIONS.md",
    "docs/API_CONTRACT.md",
    "docs/DEPENDENCY_BASELINE.md",
    "docs/ENVIRONMENT.md",
    "docs/design/UI_UX_SYSTEM.md",
    "docs/design/MOTION_SYSTEM.md",
    "docs/quality/EXECUTION_PROTOCOL.md",
    "docs/quality/QUALITY_GATES.md",
    "docs/quality/HANDOFF_PROTOCOL.md",
)

EXPECTED_COMMAND_VERSIONS = {
    "node": ("node", "--version", "v24.14.0"),
    "python": (sys.executable, "--version", "Python 3.13.15"),
    "uv": ("uv", "--version", "uv 0.10.9"),
}


@dataclass(frozen=True)
class Check:
    name: str
    ok: bool
    detail: str


@dataclass(frozen=True)
class Reconciliation:
    status: str
    added: tuple[str, ...] = ()
    modified: tuple[str, ...] = ()
    removed: tuple[str, ...] = ()


def run(*args: str, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    command = list(args)
    if sys.platform == "win32" and command:
        resolved = shutil.which(command[0]) if Path(command[0]).name == command[0] else command[0]
        if resolved and resolved.lower().endswith((".cmd", ".bat")):
            command = [resolved, *command[1:]]

    merged_env = None
    if env is not None:
        merged_env = os.environ.copy()
        merged_env.update(env)

    return subprocess.run(
        command,
        cwd=ROOT,
        text=True,
        encoding="utf-8",
        errors="replace",
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        check=False,
        env=merged_env,
    )


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def print_checks(checks: list[Check]) -> bool:
    width = max(len(check.name) for check in checks)
    for check in checks:
        state = "PASS" if check.ok else "FAIL"
        print(f"[{state}] {check.name:<{width}}  {check.detail}")
    failures = [check for check in checks if not check.ok]
    print(f"\nsummary: {len(checks) - len(failures)} passed, {len(failures)} failed")
    return not failures


def check_command_version(name: str, executable: str, flag: str, expected: str) -> Check:
    if shutil.which(executable) is None and Path(executable).name == executable:
        return Check(name, False, f"command not found: {executable}")
    result = run(executable, flag)
    actual = result.stdout.strip()
    comparable = " ".join(actual.split()[:2]) if name == "toolchain uv" else actual
    return Check(
        name,
        result.returncode == 0 and comparable == expected,
        f"expected={expected!r} actual={actual!r}",
    )


def check_corepack_pnpm() -> list[Check]:
    if shutil.which("corepack") is None:
        return [
            Check("toolchain pnpm", False, "corepack command not found"),
            Check("toolchain pnpm runtime node", False, "corepack command not found"),
        ]

    version = run("corepack", "pnpm", "--version")
    user_agent = run("corepack", "pnpm", "config", "get", "user-agent")
    actual_version = version.stdout.strip()
    actual_user_agent = user_agent.stdout.strip()
    return [
        Check(
            "toolchain pnpm",
            version.returncode == 0 and actual_version == "10.18.0",
            f"expected='10.18.0' actual={actual_version!r}",
        ),
        Check(
            "toolchain pnpm runtime node",
            user_agent.returncode == 0 and "node/v24.14.0" in actual_user_agent,
            f"expected node/v24.14.0 in {actual_user_agent!r}",
        ),
    ]


def check_docker_runtime() -> Check:
    if shutil.which("docker") is None:
        return Check("docker", False, "command not found")

    version = run("docker", "--version")
    version_detail = version.stdout.strip()
    if version.returncode != 0:
        return Check("docker", False, version_detail or "docker --version failed")

    daemon = run("docker", "info", "--format", "{{.ServerVersion}}")
    daemon_detail = daemon.stdout.strip()
    server_version = re.fullmatch(r"\d+\.\d+\.\d+(?:[-+][0-9A-Za-z._-]+)?", daemon_detail)
    if daemon.returncode != 0 or server_version is None:
        return Check(
            "docker",
            False,
            f"{version_detail}; daemon unavailable: {daemon_detail or 'docker info failed'}",
        )

    return Check("docker", True, f"{version_detail}; daemon={daemon_detail}")


def production_image_identity_check(
    image_name: str,
    inspect_data: dict[str, Any],
    expected_revision: str,
) -> Check:
    labels = inspect_data.get("Config", {}).get("Labels", {}) or {}
    revision = str(labels.get("org.opencontainers.image.revision", "")).strip()
    if not revision:
        return Check(
            f"production image identity {image_name}",
            False,
            "missing or empty org.opencontainers.image.revision label",
        )
    image_id = str(inspect_data.get("Id", "")).strip()
    if not image_id:
        return Check(
            f"production image identity {image_name}",
            False,
            "missing immutable Docker image Id",
        )
    platform = f"{str(inspect_data.get('Os', '')).strip()}/{str(inspect_data.get('Architecture', '')).strip()}"
    if platform != "linux/arm64":
        return Check(
            f"production image identity {image_name}",
            False,
            f"expected platform linux/arm64; actual={platform}",
        )
    return Check(
        f"production image identity {image_name}",
        revision == expected_revision,
        f"image_id={image_id}; platform={platform}; revision={revision}",
    )


def check_agent_persistent_state() -> Check:
    try:
        workplan = load_workplan()
        checkpoint = load_checkpoint()
    except (OSError, json.JSONDecodeError, TypeError) as exc:
        return Check("agent persistent state", False, str(exc))

    errors = validate_workplan(workplan) + _checkpoint_errors(checkpoint, workplan)
    return Check(
        "agent persistent state",
        not errors,
        "workplan/checkpoint valid" if not errors else "; ".join(errors),
    )


def check_agent_checkpoint_freshness() -> Check:
    persistent = check_agent_persistent_state()
    if not persistent.ok:
        return Check("agent checkpoint freshness", False, persistent.detail)
    try:
        checkpoint = load_checkpoint()
        current_manifest = repository_manifest()
    except (OSError, json.JSONDecodeError, TypeError, RuntimeError) as exc:
        return Check("agent checkpoint freshness", False, str(exc))
    result = reconcile_checkpoint(checkpoint, current_manifest)
    detail_parts = [result.status]
    for label, paths in (
        ("modified", result.modified),
        ("added", result.added),
        ("removed", result.removed),
    ):
        if paths:
            detail_parts.append(f"{label}={','.join(paths)}")
    return Check(
        "agent checkpoint freshness",
        result.status == "CHECKPOINT_MATCH",
        "; ".join(detail_parts),
    )


def check_agent_continuation_contract() -> Check:
    try:
        agents = (ROOT / "AGENTS.md").read_text(encoding="utf-8")
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
    except OSError as exc:
        return Check("agent continuation contract", False, str(exc))

    requirements = {
        "AGENTS context command": AGENT_CONTEXT_COMMAND in agents,
        "README context command": AGENT_CONTEXT_COMMAND in readme,
        "same-checkout rule": "same checkout" in agents.lower(),
        "remote-not-required rule": "remote" in agents.lower() and "not required" in agents.lower(),
        "persistent workplan rule": ".agent/workplan.json" in agents and "workplan" in readme.lower(),
        "persistent checkpoint rule": ".agent/checkpoint.json" in agents and "checkpoint" in readme.lower(),
        "verify-state handoff rule": "python tools/projectctl.py verify-state" in agents
        and "verify-state" in readme.lower(),
        "uncheckpointed recovery rule": "uncheckpointed" in agents.lower(),
    }
    missing = [name for name, present in requirements.items() if not present]
    return Check(
        "agent continuation contract",
        not missing,
        "mandatory context bootstrap present" if not missing else "missing: " + ", ".join(missing),
    )


def console_safe(text: str) -> str:
    encoding = sys.stdout.encoding or "utf-8"
    return text.encode(encoding, errors="backslashreplace").decode(encoding)


def load_workplan() -> dict[str, Any]:
    path = ROOT / ".agent/workplan.json"
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict):
        raise TypeError(".agent/workplan.json root must be an object")
    return payload


def validate_workplan(workplan: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    if workplan.get("schema_version") != 1:
        errors.append("schema_version must be 1")

    tasks_raw = workplan.get("tasks")
    if not isinstance(tasks_raw, list) or not tasks_raw:
        errors.append("tasks must be a non-empty list")
        return errors

    valid_statuses = {"pending", "in_progress", "blocked", "done"}
    task_ids: set[str] = set()
    step_ids: set[str] = set()
    tasks: list[dict[str, Any]] = []
    in_progress_count = 0

    for index, raw_task in enumerate(tasks_raw):
        if not isinstance(raw_task, dict):
            errors.append(f"tasks[{index}] must be an object")
            continue
        task = raw_task
        tasks.append(task)
        task_id = task.get("id")
        if not isinstance(task_id, str) or not task_id:
            errors.append(f"tasks[{index}].id must be a non-empty string")
        elif task_id in task_ids:
            errors.append(f"duplicate task id: {task_id}")
        else:
            task_ids.add(task_id)

        status = task.get("status")
        if status not in valid_statuses:
            errors.append(f"task {task_id!r} has invalid status {status!r}")
        if status == "in_progress":
            in_progress_count += 1
        if status == "blocked" and not str(task.get("blocker", "")).strip():
            errors.append(f"blocked task {task_id!r} requires blocker")

        steps_raw = task.get("steps", [])
        if not isinstance(steps_raw, list):
            errors.append(f"task {task_id!r} steps must be a list")
            continue

        unfinished_steps = False
        for step_index, raw_step in enumerate(steps_raw):
            if not isinstance(raw_step, dict):
                errors.append(f"task {task_id!r} steps[{step_index}] must be an object")
                continue
            step_id = raw_step.get("id")
            if not isinstance(step_id, str) or not step_id:
                errors.append(f"task {task_id!r} steps[{step_index}].id must be a non-empty string")
            elif step_id in step_ids:
                errors.append(f"duplicate step id: {step_id}")
            else:
                step_ids.add(step_id)

            step_status = raw_step.get("status")
            if step_status not in valid_statuses:
                errors.append(f"step {step_id!r} has invalid status {step_status!r}")
            if step_status != "done":
                unfinished_steps = True
            if step_status == "blocked" and not str(raw_step.get("blocker", "")).strip():
                errors.append(f"blocked step {step_id!r} requires blocker")
            if status == "pending" and step_status != "pending":
                errors.append(f"pending task {task_id!r} contains non-pending step {step_id!r}")

        if status == "done" and unfinished_steps:
            errors.append(f"done task {task_id!r} contains unfinished steps")

    if in_progress_count > 1:
        errors.append("at most one task may be in_progress")

    current_task_id = workplan.get("current_task_id")
    current_step_id = workplan.get("current_step_id")
    current_task: dict[str, Any] | None = None
    for task in tasks:
        if task.get("id") == current_task_id:
            current_task = task
            break
    if current_task_id is None and current_step_id is None:
        if all(task.get("status") == "done" for task in tasks):
            return errors
        errors.append("current pointers are required until the ledger is terminal (all tasks done)")
        return errors
    if not isinstance(current_task_id, str) or current_task is None:
        errors.append("current_task_id must resolve to a task")
        return errors
    if current_task.get("status") not in {"in_progress", "blocked"}:
        errors.append("current task must be in_progress or blocked")

    current_steps = current_task.get("steps", [])
    resolved_step: dict[str, Any] | None = None
    if isinstance(current_steps, list):
        for raw_step in current_steps:
            if isinstance(raw_step, dict) and raw_step.get("id") == current_step_id:
                resolved_step = raw_step
                break
    if not isinstance(current_step_id, str) or resolved_step is None:
        errors.append("current_step_id must resolve inside current_task_id")
    elif resolved_step.get("status") == "done":
        errors.append("current_step_id may not point to a done step")

    return errors


def workplan_sections(
    workplan: dict[str, Any],
) -> tuple[list[dict[str, Any]], dict[str, Any] | None, list[dict[str, Any]]]:
    tasks_raw = workplan.get("tasks", [])
    tasks = [task for task in tasks_raw if isinstance(task, dict)] if isinstance(tasks_raw, list) else []
    current_id = workplan.get("current_task_id")
    completed = [task for task in tasks if task.get("status") == "done"]
    current = next((task for task in tasks if task.get("id") == current_id), None)
    upcoming = [task for task in tasks if task.get("status") != "done" and task.get("id") != current_id]
    return completed, current, upcoming


def workplan_is_terminal(workplan: dict[str, Any]) -> bool:
    tasks_raw = workplan.get("tasks")
    if not isinstance(tasks_raw, list) or not tasks_raw:
        return False
    return all(isinstance(task, dict) and task.get("status") == "done" for task in tasks_raw)


def _task_label(task: dict[str, Any]) -> str:
    return f"{task.get('id', '(missing-id)')} [{task.get('status', 'unknown')}] {task.get('title', '')}".rstrip()


def _manifest_excluded(relative_path: str) -> bool:
    return (
        relative_path == ".agent/checkpoint.json"
        or relative_path == ".agent/handoff.md"
        or relative_path.startswith((".agent/evidence/", ".ai-bridge/"))
        or relative_path == "apps/web/next-env.d.ts"
        or relative_path == "apps/web/tsconfig.tsbuildinfo"
    )


def repository_manifest() -> dict[str, str]:
    visible = run("git", "ls-files", "--cached", "--others", "--exclude-standard", "-z")
    if visible.returncode != 0:
        raise RuntimeError(visible.stdout.strip() or "git ls-files failed")

    manifest: dict[str, str] = {}
    for raw_path in visible.stdout.split("\0"):
        if not raw_path:
            continue
        relative_path = raw_path.replace("\\", "/")
        if _manifest_excluded(relative_path):
            continue
        candidate = ROOT / relative_path
        if candidate.is_file():
            manifest[relative_path] = file_sha256(candidate)
    return dict(sorted(manifest.items()))


def manifest_digest(manifest: dict[str, str]) -> str:
    serialized = json.dumps(manifest, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


def reconcile_checkpoint(checkpoint: dict[str, Any], current_manifest: dict[str, str]) -> Reconciliation:
    checkpoint_manifest = checkpoint.get("manifest")
    if not isinstance(checkpoint_manifest, dict) or not all(
        isinstance(path, str) and isinstance(digest, str) for path, digest in checkpoint_manifest.items()
    ):
        return Reconciliation("INVALID_STATE")

    old_manifest = {str(path): str(digest) for path, digest in checkpoint_manifest.items()}
    old_paths = set(old_manifest)
    current_paths = set(current_manifest)
    added = tuple(sorted(current_paths - old_paths))
    removed = tuple(sorted(old_paths - current_paths))
    modified = tuple(
        sorted(path for path in old_paths & current_paths if old_manifest[path] != current_manifest[path])
    )
    if added or modified or removed:
        return Reconciliation("UNCHECKPOINTED_CHANGES", added, modified, removed)
    return Reconciliation("CHECKPOINT_MATCH")


def cmd_task_status(_: argparse.Namespace) -> int:
    try:
        workplan = load_workplan()
    except (OSError, json.JSONDecodeError, TypeError) as exc:
        print(console_safe(f"INVALID_STATE: cannot load .agent/workplan.json: {exc}"))
        return 2

    errors = validate_workplan(workplan)
    if errors:
        print("INVALID_STATE: workplan validation failed")
        for error in errors:
            print(console_safe(f"- {error}"))
        return 2

    completed, current, upcoming = workplan_sections(workplan)
    print("PUBG Insight task ledger")
    print("\nCOMPLETED")
    for task in completed:
        print(console_safe(f"- {_task_label(task)}"))
    print("\nCURRENT")
    if current is not None:
        print(console_safe(f"- {_task_label(current)}"))
        current_step_id = workplan.get("current_step_id")
        steps_raw = current.get("steps", [])
        if isinstance(steps_raw, list):
            current_step = next(
                (step for step in steps_raw if isinstance(step, dict) and step.get("id") == current_step_id),
                None,
            )
            if current_step is not None:
                print(console_safe(f"CURRENT STEP: {_task_label(current_step)}"))
                blocker = str(current_step.get("blocker", "")).strip()
                next_action = str(current_step.get("next_action", "")).strip()
                if blocker:
                    print(console_safe(f"BLOCKER: {blocker}"))
                if next_action:
                    print(console_safe(f"NEXT ACTION: {next_action}"))
    print("\nUPCOMING")
    for task in upcoming:
        print(console_safe(f"- {_task_label(task)}"))
    return 0


def load_checkpoint() -> dict[str, Any]:
    path = ROOT / ".agent/checkpoint.json"
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict):
        raise TypeError(".agent/checkpoint.json root must be an object")
    return payload


def _checkpoint_errors(checkpoint: dict[str, Any], workplan: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    if checkpoint.get("schema_version") != 1:
        errors.append("checkpoint schema_version must be 1")
    if checkpoint.get("current_task_id") != workplan.get("current_task_id"):
        errors.append("checkpoint current_task_id does not match workplan")
    if checkpoint.get("current_step_id") != workplan.get("current_step_id"):
        errors.append("checkpoint current_step_id does not match workplan")
    manifest = checkpoint.get("manifest")
    if not isinstance(manifest, dict) or not all(
        isinstance(path, str) and isinstance(digest, str) for path, digest in manifest.items()
    ):
        errors.append("checkpoint manifest must map paths to SHA-256 strings")
    else:
        normalized_manifest = {str(path): str(digest) for path, digest in manifest.items()}
        if checkpoint.get("manifest_digest") != manifest_digest(normalized_manifest):
            errors.append("checkpoint manifest_digest does not match manifest")
    return errors


def _atomic_write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    temporary.replace(path)


def cmd_checkpoint(args: argparse.Namespace) -> int:
    try:
        workplan = load_workplan()
    except (OSError, json.JSONDecodeError, TypeError) as exc:
        print(console_safe(f"INVALID_STATE: cannot load .agent/workplan.json: {exc}"))
        return 2
    workplan_errors = validate_workplan(workplan)
    if workplan_errors:
        print("INVALID_STATE: workplan validation failed")
        for error in workplan_errors:
            print(console_safe(f"- {error}"))
        return 2

    try:
        manifest = repository_manifest()
    except RuntimeError as exc:
        print(console_safe(f"INVALID_STATE: cannot inspect repository content: {exc}"))
        return 2

    evidence_raw = getattr(args, "evidence", [])
    evidence = [str(item) for item in evidence_raw] if isinstance(evidence_raw, list) else []
    payload: dict[str, Any] = {
        "schema_version": 1,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "current_task_id": workplan.get("current_task_id"),
        "current_step_id": workplan.get("current_step_id"),
        "summary": str(args.summary),
        "evidence": evidence,
        "manifest": manifest,
        "manifest_digest": manifest_digest(manifest),
    }
    checkpoint_path = ROOT / ".agent/checkpoint.json"
    try:
        _atomic_write_json(checkpoint_path, payload)
    except OSError as exc:
        print(console_safe(f"INVALID_STATE: failed to write checkpoint: {exc}"))
        return 2
    print(console_safe(f"CHECKPOINT_WRITTEN: {checkpoint_path.relative_to(ROOT).as_posix()}"))
    print(console_safe(f"task={payload['current_task_id']} step={payload['current_step_id']}"))
    print(console_safe(f"manifest_digest={payload['manifest_digest']}"))
    return 0


def _print_reconciliation(result: Reconciliation) -> None:
    print(result.status)
    for path in result.modified:
        print(console_safe(f"MODIFIED: {path}"))
    for path in result.added:
        print(console_safe(f"ADDED: {path}"))
    for path in result.removed:
        print(console_safe(f"REMOVED: {path}"))


def cmd_verify_state(_: argparse.Namespace) -> int:
    try:
        workplan = load_workplan()
    except (OSError, json.JSONDecodeError, TypeError) as exc:
        print(console_safe(f"INVALID_STATE: cannot load .agent/workplan.json: {exc}"))
        return 2
    workplan_errors = validate_workplan(workplan)
    if workplan_errors:
        print("INVALID_STATE: workplan validation failed")
        for error in workplan_errors:
            print(console_safe(f"- {error}"))
        return 2

    checkpoint_path = ROOT / ".agent/checkpoint.json"
    if not checkpoint_path.is_file():
        print("NO_CHECKPOINT: .agent/checkpoint.json is missing")
        return 1
    try:
        checkpoint = load_checkpoint()
    except (OSError, json.JSONDecodeError, TypeError) as exc:
        print(console_safe(f"INVALID_STATE: cannot load checkpoint: {exc}"))
        return 2
    checkpoint_errors = _checkpoint_errors(checkpoint, workplan)
    if checkpoint_errors:
        print("INVALID_STATE: checkpoint validation failed")
        for error in checkpoint_errors:
            print(console_safe(f"- {error}"))
        return 2

    try:
        current_manifest = repository_manifest()
    except RuntimeError as exc:
        print(console_safe(f"INVALID_STATE: cannot inspect repository content: {exc}"))
        return 2
    result = reconcile_checkpoint(checkpoint, current_manifest)
    _print_reconciliation(result)
    return 0 if result.status == "CHECKPOINT_MATCH" else 1


def _print_context_workplan(workplan: dict[str, Any]) -> None:
    completed, current, upcoming = workplan_sections(workplan)
    print("\n--- TASK LEDGER ---")
    print("COMPLETED")
    for task in completed:
        print(console_safe(f"- {_task_label(task)}"))

    print("CURRENT")
    if current is not None:
        print(console_safe(f"- {_task_label(current)}"))
        steps_raw = current.get("steps", [])
        current_step_id = workplan.get("current_step_id")
        if isinstance(steps_raw, list):
            done_steps = [step for step in steps_raw if isinstance(step, dict) and step.get("status") == "done"]
            remaining_steps = [
                step
                for step in steps_raw
                if isinstance(step, dict)
                and step.get("status") != "done"
                and step.get("id") != current_step_id
            ]
            if done_steps:
                print("CURRENT TASK COMPLETED STEPS")
                for step in done_steps:
                    print(console_safe(f"  - {_task_label(step)}"))
            current_step = next(
                (step for step in steps_raw if isinstance(step, dict) and step.get("id") == current_step_id),
                None,
            )
            if current_step is not None:
                print(console_safe(f"CURRENT STEP: {_task_label(current_step)}"))
                blocker = str(current_step.get("blocker", current.get("blocker", ""))).strip()
                next_action = str(current_step.get("next_action", current.get("next_action", ""))).strip()
                if blocker:
                    print(console_safe(f"BLOCKER: {blocker}"))
                if next_action:
                    print(console_safe(f"NEXT ACTION: {next_action}"))
            if remaining_steps:
                print("CURRENT TASK REMAINING STEPS")
                for step in remaining_steps:
                    print(console_safe(f"  - {_task_label(step)}"))

    print("UPCOMING")
    for task in upcoming:
        print(console_safe(f"- {_task_label(task)}"))


def cmd_context(_: argparse.Namespace) -> int:
    task_path = ROOT / ".agent/task.yaml"
    handoff_path = ROOT / ".agent/handoff.md"
    workplan_path = ROOT / ".agent/workplan.json"
    checkpoint_path = ROOT / ".agent/checkpoint.json"
    evidence_dir = ROOT / ".agent/evidence"

    missing: list[str] = []
    if not task_path.is_file():
        missing.append(".agent/task.yaml")
    if not handoff_path.is_file():
        missing.append(".agent/handoff.md")
    if not workplan_path.is_file():
        missing.append(".agent/workplan.json")
    if not checkpoint_path.is_file():
        missing.append(".agent/checkpoint.json")
    evidence_files = list(evidence_dir.glob("*.md")) if evidence_dir.is_dir() else []
    if not evidence_files:
        missing.append(".agent/evidence/*.md")

    if missing:
        print("BLOCKED: repository continuation context is incomplete.")
        print("Missing: " + ", ".join(missing))
        print("Do not infer project state from conversational memory, Git remote state, or guesses.")
        return 1

    if workplan_is_terminal(load_workplan()):
        print(
            "BLOCKED: repository ledger is terminal (all tasks DONE) but a new task contract has not been issued. "
            "Wait for the user/orchestrator to create the next .agent/task.yaml and workplan entries; do not invent new work."
        )
        return 1

    try:
        task_text = task_path.read_text(encoding="utf-8").rstrip()
        handoff_text = handoff_path.read_text(encoding="utf-8").rstrip()
        workplan = load_workplan()
        checkpoint = load_checkpoint()
        latest_evidence = max(evidence_files, key=lambda path: (path.stat().st_mtime_ns, path.name))
        evidence_text = latest_evidence.read_text(encoding="utf-8").rstrip()
    except (OSError, json.JSONDecodeError, TypeError) as exc:
        print(console_safe(f"BLOCKED: failed to read repository continuation context: {exc}"))
        return 1

    workplan_errors = validate_workplan(workplan)
    checkpoint_errors = _checkpoint_errors(checkpoint, workplan)
    if workplan_errors or checkpoint_errors:
        print("BLOCKED: INVALID_STATE in persistent agent continuation data.")
        for error in [*workplan_errors, *checkpoint_errors]:
            print(console_safe(f"- {error}"))
        return 1
    try:
        current_manifest = repository_manifest()
    except RuntimeError as exc:
        print(console_safe(f"BLOCKED: actual repository content is unreadable: {exc}"))
        return 1
    reconciliation = reconcile_checkpoint(checkpoint, current_manifest)

    branch = run("git", "branch", "--show-current")
    status = run("git", "status", "--short", "--branch")
    log = run("git", "log", "-5", "--oneline", "--decorate")
    if branch.returncode != 0 or status.returncode != 0:
        print("BLOCKED: actual Git state is unreadable; do not continue from prose alone.")
        return 1

    print("PUBG Insight repository continuation context")
    print("=" * 44)
    print("MUST CONTINUE EXISTING WORK")
    print(console_safe(f"workspace: {ROOT}"))
    print(console_safe(f"branch: {branch.stdout.strip() or '(unresolved)'}"))
    print(console_safe(f"latest evidence: {latest_evidence.relative_to(ROOT).as_posix()}"))
    print()
    print("Repository files in this same checkout are the cross-agent Source of Truth.")
    print("A Git remote is not required when another agent can access this same checkout.")
    print("Do NOT conclude that shared progress is unavailable because Git has no remote or no commits.")
    print("Do NOT ask the user to restate prior progress before reading this repository state.")
    print("The task ledger and durable checkpoint define completed/current/upcoming work.")
    print("If uncheckpointed paths exist, inspect every listed path and relevant tests before continuing.")
    print("If the current step is locally executable, MUST continue it instead of stopping after a summary.")
    print("Do not restart DONE tasks or invent a replacement plan unless the user/orchestrator changes the contract.")
    print("Before editing: read AGENTS.md, required_docs, relevant source/tests, then run a fresh baseline.")

    _print_context_workplan(workplan)
    print("\n--- LAST DURABLE CHECKPOINT ---")
    print(console_safe(f"created_at: {checkpoint.get('created_at', '(unknown)')}"))
    print(console_safe(f"task: {checkpoint.get('current_task_id')}"))
    print(console_safe(f"step: {checkpoint.get('current_step_id')}"))
    print(console_safe(f"summary: {checkpoint.get('summary', '')}"))
    print("\n--- CHECKPOINT RECONCILIATION ---")
    _print_reconciliation(reconciliation)
    if reconciliation.status == "UNCHECKPOINTED_CHANGES":
        print("MUST INSPECT EVERY UNCHECKPOINTED PATH BEFORE CONTINUING")

    print("\n--- ACTIVE TASK (.agent/task.yaml) ---")
    print(console_safe(task_text))
    print("\n--- CURRENT HANDOFF (.agent/handoff.md) ---")
    print(console_safe(handoff_text))
    print(console_safe(f"\n--- LATEST EVIDENCE ({latest_evidence.relative_to(ROOT).as_posix()}) ---"))
    print(console_safe(evidence_text))
    print("\n--- ACTUAL GIT STATUS ---")
    print(console_safe(status.stdout.rstrip() or "(empty)"))
    print("\n--- RECENT GIT LOG ---")
    log_text = log.stdout.rstrip() if log.returncode == 0 and log.stdout.strip() else "(no commits yet)"
    print(console_safe(log_text))
    return 0


def doctor_checks() -> list[Check]:
    checks: list[Check] = []

    git = run("git", "rev-parse", "--is-inside-work-tree")
    checks.append(Check("git repository", git.returncode == 0 and git.stdout.strip() == "true", git.stdout.strip()))

    protocol_exists = PROTOCOL.is_file()
    checks.append(Check("frozen protocol exists", protocol_exists, str(PROTOCOL.relative_to(ROOT))))
    if protocol_exists:
        actual_hash = file_sha256(PROTOCOL)
        checks.append(
            Check(
                "frozen protocol hash",
                actual_hash == PROTOCOL_SHA256,
                f"expected={PROTOCOL_SHA256} actual={actual_hash}",
            )
        )

    missing = [path for path in REQUIRED_PHASE0_FILES if not (ROOT / path).is_file()]
    checks.append(
        Check(
            "phase0 source files",
            not missing,
            "all required files present" if not missing else "missing: " + ", ".join(missing),
        )
    )
    checks.append(check_agent_continuation_contract())
    checks.append(check_agent_persistent_state())

    for name, (executable, flag, expected) in EXPECTED_COMMAND_VERSIONS.items():
        checks.append(check_command_version(f"toolchain {name}", executable, flag, expected))
    checks.extend(check_corepack_pnpm())

    checks.append(check_docker_runtime())

    checks.append(
        Check(
            "pnpm lockfile",
            (ROOT / "pnpm-lock.yaml").is_file(),
            "pnpm-lock.yaml present" if (ROOT / "pnpm-lock.yaml").is_file() else "pnpm-lock.yaml missing",
        )
    )
    checks.append(
        Check(
            "uv lockfile",
            (ROOT / "backend/uv.lock").is_file(),
            "backend/uv.lock present" if (ROOT / "backend/uv.lock").is_file() else "backend/uv.lock missing",
        )
    )
    return checks


def cmd_doctor(_: argparse.Namespace) -> int:
    print("PUBG Insight doctor\n")
    return 0 if print_checks(doctor_checks()) else 1


def print_git_preflight() -> list[Check]:
    checks: list[Check] = []
    branch = run("git", "branch", "--show-current")
    branch_name = branch.stdout.strip()
    checks.append(Check("current branch", branch.returncode == 0 and bool(branch_name), branch_name or "unresolved"))

    status = run("git", "status", "--short", "--branch")
    print("\n--- git status ---")
    print(status.stdout.rstrip() or "(empty)")
    checks.append(Check("git status readable", status.returncode == 0, f"exit={status.returncode}"))

    log = run("git", "log", "-5", "--oneline", "--decorate")
    print("\n--- recent git log ---")
    if log.returncode == 0:
        print(log.stdout.rstrip() or "(no commits)")
    else:
        # An unborn repository is valid during initial Phase 0 bootstrap.
        print("(no commits yet)")
    checks.append(Check("task contract", (ROOT / ".agent/task.yaml").is_file(), ".agent/task.yaml"))
    return checks


def cmd_preflight(_: argparse.Namespace) -> int:
    print("PUBG Insight preflight")
    preflight = print_git_preflight()
    print("\n--- doctor ---")
    all_checks = preflight + doctor_checks()
    return 0 if print_checks(all_checks) else 1


def structural_checks() -> list[Check]:
    checks: list[Check] = []

    try:
        root_package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
        checks.append(Check("root package.json", root_package.get("private") is True, "valid JSON/private workspace"))
    except (OSError, json.JSONDecodeError) as exc:
        checks.append(Check("root package.json", False, str(exc)))

    try:
        web_package = json.loads((ROOT / "apps/web/package.json").read_text(encoding="utf-8"))
        dependencies = {**web_package.get("dependencies", {}), **web_package.get("devDependencies", {})}
        expected = {
            "next": "16.4.1",
            "react": "19.2.0",
            "react-dom": "19.2.0",
            "typescript": "5.9.3",
            "better-auth": "1.7.3",
            "@astryxdesign/core": "0.5.2",
            "motion": "13.2.0",
        }
        drift = {name: (expected_version, dependencies.get(name)) for name, expected_version in expected.items() if dependencies.get(name) != expected_version}
        checks.append(Check("web dependency pins", not drift, "exact pins" if not drift else f"drift={drift}"))
    except (OSError, json.JSONDecodeError) as exc:
        checks.append(Check("web dependency pins", False, str(exc)))

    try:
        with (ROOT / "backend/pyproject.toml").open("rb") as handle:
            backend = tomllib.load(handle)
        checks.append(
            Check(
                "backend python pin",
                backend.get("project", {}).get("requires-python") == "==3.13.15",
                str(backend.get("project", {}).get("requires-python")),
            )
        )
    except (OSError, tomllib.TOMLDecodeError) as exc:
        checks.append(Check("backend pyproject", False, str(exc)))

    protocol_index = (ROOT / "docs/quality/EXECUTION_PROTOCOL.md").read_text(encoding="utf-8")
    checks.append(Check("protocol index hash", PROTOCOL_SHA256 in protocol_index, "frozen SHA referenced"))

    compose_files = list((ROOT / "infra").glob("compose*.yaml")) if (ROOT / "infra").exists() else []
    floating = []
    for path in compose_files:
        for line_number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
            if ":latest" in line:
                floating.append(f"{path.relative_to(ROOT)}:{line_number}")
    checks.append(Check("no floating docker latest", not floating, "none" if not floating else ", ".join(floating)))
    checks.append(check_agent_checkpoint_freshness())

    return checks


def cmd_verify(_: argparse.Namespace) -> int:
    print("PUBG Insight verify\n")
    checks = doctor_checks() + structural_checks()
    return 0 if print_checks(checks) else 1


PARITY_SERVICES = ("postgres", "redis", "mailpit", "web", "api", "worker", "worker-metered", "apache")


def parity_container_checks(
    containers: dict[str, Any],
    port: int,
    expected_image_tag: str | None = None,
    expected_network: str = "pubg-insight-app",
) -> list[Check]:
    checks: list[Check] = []
    for service in PARITY_SERVICES:
        container = containers.get(service, {})
        state = container.get("State", {})
        running = state.get("Status") == "running"
        if service != "apache":
            running = running and state.get("Health", {}).get("Status") == "healthy"
        checks.append(Check(f"parity {service} runtime", running, "running/healthy" if running else "missing, stopped, or unhealthy"))
    exposed = [
        service for service in PARITY_SERVICES if service != "apache"
        and any(containers.get(service, {}).get("HostConfig", {}).get("PortBindings", {}).values())
    ]
    checks.append(Check("parity private ports", not exposed, "private" if not exposed else ", ".join(exposed)))
    bindings = containers.get("apache", {}).get("HostConfig", {}).get("PortBindings", {})
    expected = {"80/tcp": [{"HostIp": "127.0.0.1", "HostPort": str(port)}]}
    checks.append(Check("parity proxy binding", bindings == expected, f"required 127.0.0.1:{port}->80"))
    api_image = containers.get("api", {}).get("Image")
    checks.append(Check("parity shared backend image", bool(api_image) and all(api_image == containers.get(s, {}).get("Image") for s in ("worker", "worker-metered")), "API/both worker image identity"))
    if expected_image_tag:
        expected_web = f"pubg-insight-web:{expected_image_tag}"
        expected_backend = f"pubg-insight-backend:{expected_image_tag}"
        actual_web = containers.get("web", {}).get("Config", {}).get("Image")
        actual_api = containers.get("api", {}).get("Config", {}).get("Image")
        actual_worker = containers.get("worker", {}).get("Config", {}).get("Image")
        actual_metered = containers.get("worker-metered", {}).get("Config", {}).get("Image")
        expected_images_ok = (
            actual_web == expected_web
            and actual_api == expected_backend
            and actual_worker == expected_backend
            and actual_metered == expected_backend
        )
        checks.append(
            Check(
                "parity expected candidate images",
                expected_images_ok,
                (
                    f"expected web={expected_web}, backend={expected_backend}"
                    if expected_images_ok
                    else f"running web={actual_web!r}, api={actual_api!r}, worker={actual_worker!r}, metered={actual_metered!r}"
                ),
            )
        )
    command = containers.get("worker", {}).get("Config", {}).get("Cmd", [])
    json_command = any(command[index:index + 2] == ["--serializer", "json"] for index in range(len(command)))
    checks.append(Check("parity worker JSON command", json_command and {"pubg-insight", "pubg-insight-backfill"}.issubset(command) and "pubg-insight-metered" not in command, "explicit JSON serializer and match/backfill queues"))
    command = containers.get("worker-metered", {}).get("Config", {}).get("Cmd", [])
    json_command = any(command[index:index + 2] == ["--serializer", "json"] for index in range(len(command)))
    checks.append(Check("parity metered worker JSON command", json_command and "pubg-insight-metered" in command and not {"pubg-insight", "pubg-insight-backfill"}.intersection(command), "explicit JSON serializer and metered-only queue"))
    network_ok = all(expected_network in containers.get(service, {}).get("NetworkSettings", {}).get("Networks", {}) for service in PARITY_SERVICES)
    checks.append(Check("parity project network", network_ok, f"{expected_network} membership"))
    return checks


def parity_checks(args: argparse.Namespace) -> list[Check]:
    compose = (
        "docker", "compose", "--env-file", str(args.env_file),
        "-f", "infra/compose.yaml", "-f", "infra/compose.parity.yaml", "--profile", "parity",
    )
    expected_image_tag = (
        getattr(args, "expected_image_tag", None)
        or os.environ.get("PUBG_INSIGHT_IMAGE_TAG")
        or "dev"
    )
    compose_env = {"PUBG_INSIGHT_IMAGE_TAG": expected_image_tag}
    checks: list[Check] = []
    config = run(*compose, "config", "--quiet", env=compose_env)
    checks.append(Check("parity compose config", config.returncode == 0, f"exit={config.returncode}"))
    containers: dict[str, Any] = {}
    for service in PARITY_SERVICES:
        result = run(*compose, "ps", "-a", "-q", service, env=compose_env)
        ids = result.stdout.strip().splitlines()
        if result.returncode != 0 or len(ids) != 1:
            continue
        inspected = run("docker", "inspect", ids[0])
        if inspected.returncode == 0:
            try:
                payload = json.loads(inspected.stdout)
                if isinstance(payload, list) and len(payload) == 1 and isinstance(payload[0], dict):
                    containers[service] = payload[0]
            except json.JSONDecodeError:
                pass
    checks.extend(parity_container_checks(containers, args.port, expected_image_tag, getattr(args, "network", "pubg-insight-app")))
    if not all(check.ok for check in checks):
        return checks

    syntax = run(*compose, "exec", "-T", "apache", "httpd", "-t", env=compose_env)
    checks.append(Check("parity Apache syntax", syntax.returncode == 0 and "Syntax OK" in syntax.stdout, f"exit={syntax.returncode}"))
    # Credentials stay inside the container environment; never print inspect/config payloads.
    runtime_probe = """import json, os, urllib.request
from sqlalchemy import create_engine, text
from redis import Redis
from redis.exceptions import AuthenticationError
from rq import Worker
from rq.serializers import JSONSerializer
engine = create_engine(os.environ['DATABASE_URL'])
with engine.connect() as c:
    assert c.execute(text('SHOW server_version')).scalar_one().split()[0] == '18.6'
    assert c.execute(text('SHOW data_directory')).scalar_one().startswith('/var/lib/postgresql/18/')
    assert c.execute(text('SELECT version_num FROM app.alembic_version')).scalar_one() == '20261106_0011'
engine.dispose()
with Redis.from_url(os.environ['REDIS_URL'], socket_timeout=3) as r:
    assert r.ping() and r.info('server')['redis_version'] == '8.10.1'
    workers = Worker.all(connection=r, serializer=JSONSerializer)
    assert any({'pubg-insight','pubg-insight-backfill'} <= set(w.queue_names()) and w.get_state() in ('idle', 'busy') for w in workers)
    assert any(w.queue_names() == ['pubg-insight-metered'] and w.get_state() in ('idle', 'busy') for w in workers)
with Redis(host='redis', socket_timeout=3) as r:
    try:
        r.ping()
    except AuthenticationError:
        pass
    else:
        raise AssertionError('Redis accepted missing credentials')
for path, expected in [('/health/live', {'status': 'ok', 'service': 'api'}), ('/health/ready', {'status': 'ok', 'checks': {'postgres': True, 'redis': True}})]:
    with urllib.request.urlopen('http://127.0.0.1:8000' + path, timeout=5) as response:
        assert response.status == 200 and json.load(response) == expected
with urllib.request.urlopen('http://mailpit:8025/livez', timeout=5) as response:
    assert response.status == 200
print('Pinned database versions, PGDATA, authenticated Redis, JSON worker, API health and Mailpit verified')
"""
    runtime = run(*compose, "exec", "-T", "api", "python", "-c", runtime_probe, env=compose_env)
    checks.append(Check("parity real dependencies and worker", runtime.returncode == 0, f"exit={runtime.returncode}; pinned versions/auth/JSON worker/API health/Mailpit"))
    # Phase 3 routes: distinct product/auth endpoints prove Next/FastAPI/Better Auth routing ownership.
    for path, expected_status, kind in (
        ("/api/health", 200, "web"),
        ("/api/v1/__parity_probe", 404, "api"),
        ("/api/auth/jwks", 200, "jwks"),
        ("/api/auth/__parity_probe", 404, "auth"),
        ("/__parity_probe", 404, "html"),
    ):
        try:
            try:
                response = urllib.request.urlopen(f"http://127.0.0.1:{args.port}{path}", timeout=5)
            except urllib.error.HTTPError as error:
                response = error
            with response:
                body = response.read().decode("utf-8")
                ok = response.status == expected_status
                if kind == "html":
                    ok = ok and "text/html" in response.headers.get("Content-Type", "") and "_next/" in body
                elif kind == "jwks":
                    try:
                        payload = json.loads(body)
                        ok = ok and isinstance(payload, dict) and "keys" in payload
                    except json.JSONDecodeError:
                        ok = False
                elif kind == "auth":
                    ok = ok and response.status == 404
                else:
                    expected_payload = {"status": "ok", "service": "web"} if kind == "web" else {"detail": "Not Found"}
                    ok = ok and json.loads(body) == expected_payload
                detail = f"HTTP {response.status}; expected {expected_status}/{kind}"
        except (OSError, ValueError) as exc:
            ok, detail = False, type(exc).__name__
        checks.append(Check(f"parity route {path}", ok, detail))
    return checks


def cmd_verify_parity(args: argparse.Namespace) -> int:
    print("PUBG Insight Local Parity verification\n")
    return 0 if print_checks(parity_checks(args)) else 1


def ui_checks() -> list[Check]:
    """Real verify-ui gate: deterministic UI suite (boundary/static/state tests)."""
    result = run(
        "corepack", "pnpm", "--filter", "@pubg-insight/web", "run", "test:ui"
    )
    output = result.stdout.strip()
    summary = output.splitlines()[-1] if output else "no output"
    passed = result.returncode == 0 and "failed" not in summary.lower()
    return [
        Check(
            "ui deterministic suite",
            passed,
            "vitest boundary/static/state suite " + ("GREEN" if passed else f"failed: {summary}"),
        )
    ]


def cmd_verify_ui(_: argparse.Namespace) -> int:
    print("PUBG Insight UI boundary/state verification\n")
    return 0 if print_checks(ui_checks()) else 1


def visual_checks() -> list[Check]:
    """Real visual gate: canonical Playwright visual suite over Storybook scenes."""
    spec_dir = ROOT / "apps" / "web" / "tests" / "visual"
    foundation_spec = spec_dir / "foundation.spec.ts"
    qa_spec = spec_dir / "foundation.qa.spec.ts"
    if not foundation_spec.is_file():
        return [Check("visual suite", False, "missing apps/web/tests/visual/foundation.spec.ts")]

    snapshots = ROOT / "apps" / "web" / "tests" / "visual" / "__snapshots__"
    if not snapshots.is_dir():
        return [
            Check(
                "visual goldens",
                False,
                "no golden screenshots under apps/web/tests/visual/__snapshots__",
            )
        ]

    result = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "playwright",
        "test",
        "--config",
        "playwright.visual.config.ts",
    )
    output = result.stdout.strip()
    summary = next(
        (line for line in reversed(output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks = [
        Check(
            "playwright visual suite",
            result.returncode == 0,
            summary,
        )
    ]
    if qa_spec.is_file():
        # QA spec is part of the visual lane (keyboard/focus/touch/zoom/contrast)
        qa_result = run(
            "corepack",
            "pnpm",
            "--filter",
            "@pubg-insight/web",
            "exec",
            "playwright",
            "test",
            "--config",
            "playwright.visual.config.ts",
            "tests/visual/foundation.qa.spec.ts",
        )
        qa_summary = next(
            (
                line
                for line in reversed(qa_result.stdout.strip().splitlines())
                if "passed" in line or "failed" in line
            ),
            "no output",
        )
        checks.append(
            Check(
                "foundation qa suite",
                qa_result.returncode == 0,
                qa_summary,
            )
        )
    return checks


def cmd_visual(_: argparse.Namespace) -> int:
    print("PUBG Insight canonical visual verification\n")
    return 0 if print_checks(visual_checks()) else 1


def _backend_venv_python() -> Path | None:
    candidate = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
    return candidate if candidate.is_file() else None


def cmd_generate_contract(_: argparse.Namespace) -> int:
    print("PUBG Insight OpenAPI/TypeScript contract generation\n")
    venv_python = _backend_venv_python()
    if venv_python is not None and Path(sys.executable).resolve() != venv_python.resolve():
        result = subprocess.run(
            [venv_python.as_posix(), str(Path(__file__).resolve()), "generate-contract"],
            cwd=ROOT,
            text=True,
            check=False,
        )
        return int(result.returncode)
    checks: list[Check] = []
    try:
        from pubg_insight.api.app import (
            app,
        )
    except ImportError as exc:  # pragma: no cover - environment failure path
        print(f"BLOCKED: cannot import FastAPI app: {exc}")
        return 2

    openapi_path = ROOT / "contracts" / "openapi.json"
    openapi_path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n"
    openapi_path.write_text(payload, encoding="utf-8")
    checks.append(Check("openapi.json generated", openapi_path.is_file(), openapi_path.as_posix()))

    typescript = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "openapi-typescript",
        # Relative paths avoid a redocly resolver %20-encoding bug on spaces in the checkout path.
        "../../contracts/openapi.json",
        "--output",
        "../../contracts/generated/api.d.ts",
    )
    typescript_path = ROOT / "contracts" / "generated" / "api.d.ts"
    checks.append(
        Check(
            "api.d.ts generated",
            typescript.returncode == 0 and typescript_path.is_file(),
            f"exit={typescript.returncode}",
        )
    )
    return 0 if print_checks(checks) else 1


def contract_checks() -> list[Check]:
    checks: list[Check] = []
    required_paths = [ROOT / "contracts" / "openapi.json", ROOT / "contracts" / "generated" / "api.d.ts"]
    missing = [path for path in required_paths if not path.is_file()]
    checks.append(
        Check("contract files present", not missing, "all present" if not missing else "missing: " + ", ".join(str(p) for p in missing))
    )
    if missing:
        return checks
    venv_python = _backend_venv_python()
    if venv_python is not None and Path(sys.executable).resolve() != venv_python.resolve():
        # Delegate openapi drift verification to the backend venv where pubg_insight is importable.
        regenerate = run(venv_python.as_posix(), str(Path(__file__).resolve()), "generate-contract-check")
        if regenerate.returncode == 0:
            checks.append(Check("openapi.json drift", True, "matches FastAPI/Pydantic"))
        else:
            checks.append(Check("openapi.json drift", False, "tracked openapi.json differs from regenerated contract"))
            return checks
    else:
        try:
            from pubg_insight.api.app import app

            expected_openapi = json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n"
        except (ImportError, RuntimeError, ValueError) as exc:
            checks.append(Check("openapi regeneration", False, f"import failed: {exc}"))
            return checks
        actual_openapi = (ROOT / "contracts" / "openapi.json").read_text(encoding="utf-8")
        openapi_match = actual_openapi == expected_openapi
        checks.append(
            Check(
                "openapi.json drift",
                openapi_match,
                "matches FastAPI/Pydantic" if openapi_match else "tracked openapi.json differs from regenerated contract",
            )
        )
        if not openapi_match:
            return checks
    drift_dir = Path("C:/Users/Jaehee/AppData/Local/Temp/opencode")
    # Relative contract path avoids a redocly resolver %20-encoding bug on spaces in the checkout path.
    regenerated = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "openapi-typescript",
        "../../contracts/openapi.json",
        "--output",
        str(drift_dir / "pubg-insight-contract-drift.d.ts"),
    )
    drift_path = drift_dir / "pubg-insight-contract-drift.d.ts"
    typescript_match = (
        regenerated.returncode == 0
        and drift_path.is_file()
        and drift_path.read_text(encoding="utf-8") == (ROOT / "contracts" / "generated" / "api.d.ts").read_text(encoding="utf-8")
    )
    checks.append(
        Check(
            "generated TypeScript drift",
            typescript_match,
            "matches pinned openapi-typescript output" if typescript_match else "tracked api.d.ts differs from regenerated output",
        )
    )
    if drift_path.exists():
        drift_path.unlink()
    return checks


def _generate_contract_check_internal() -> int:
    try:
        from pubg_insight.api.app import app
    except ImportError as exc:
        print(f"cannot import FastAPI app: {exc}")
        return 2
    expected_openapi = json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n"
    actual_openapi = (ROOT / "contracts" / "openapi.json").read_text(encoding="utf-8")
    return 0 if actual_openapi == expected_openapi else 1


def cmd_verify_contract(_: argparse.Namespace) -> int:
    print("PUBG Insight contract drift verification\n")
    return 0 if print_checks(contract_checks()) else 1


def auth_schema_checks() -> list[Check]:
    """Read-only ownership checks for the Better Auth `auth` schema boundary."""
    auth_dir = ROOT / "apps" / "web" / "src" / "auth"
    alembic = ROOT / "backend" / "alembic"
    required = [auth_dir / "database.ts", auth_dir / "migrate.ts", auth_dir / "server.ts"]
    checks = [Check("auth boundary files", all(path.is_file() for path in required), "required files present")]
    forbidden: list[str] = []
    if alembic.is_dir():
        for path in alembic.rglob("*.py"):
            content = path.read_text(encoding="utf-8").lower()
            if any(token in content for token in ("create schema auth", "auth.user", "auth.session", "auth.account")):
                forbidden.append(path.as_posix())
    checks.append(
        Check("alembic auth ownership", not forbidden, "no auth-table ownership" if not forbidden else ", ".join(forbidden))
    )
    migration_path = auth_dir / "migrate.ts"
    migration = migration_path.read_text(encoding="utf-8") if migration_path.is_file() else ""
    checks.append(
        Check(
            "better-auth migration owner",
            "getMigrations" in migration and "runMigrations" in migration and "CREATE TABLE" not in migration.upper(),
            "Better Auth migration API only",
        )
    )
    return checks


def cmd_verify_auth_schema(_: argparse.Namespace) -> int:
    print("PUBG Insight Better Auth schema ownership verification\n")
    return 0 if print_checks(auth_schema_checks()) else 1


def auth_checks() -> list[Check]:
    """Executable verify-auth gate: schema ownership, auth routes, and Playwright auth E2E suite."""
    checks: list[Check] = []
    checks.extend(auth_schema_checks())

    auth_route_files = [
        ROOT / "apps/web/src/app/api/auth/[...all]/route.ts",
        ROOT / "apps/web/src/app/(auth)/login/page.tsx",
        ROOT / "apps/web/src/app/(auth)/signup/page.tsx",
        ROOT / "apps/web/src/app/(auth)/reset-password/page.tsx",
        ROOT / "apps/web/src/app/account/page.tsx",
    ]
    missing_routes = [p for p in auth_route_files if not p.is_file()]
    checks.append(
        Check(
            "auth route files",
            not missing_routes,
            "all auth route pages present" if not missing_routes else f"missing: {', '.join(str(p.relative_to(ROOT)) for p in missing_routes)}",
        )
    )

    auth_env = {
        "BETTER_AUTH_SECRET": os.environ.get("BETTER_AUTH_SECRET", "test-secret-long-enough-for-better-auth-1234567890"),
        "DATABASE_URL": os.environ.get("DATABASE_URL", "postgresql://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight"),
        "REDIS_URL": os.environ.get("REDIS_URL", "redis://:change-me-local-only@127.0.0.1:56379/0"),
    }
    result = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "playwright",
        "test",
        "--config",
        "playwright.auth.config.ts",
        env=auth_env,
    )
    output = result.stdout.strip()
    summary = next(
        (line for line in reversed(output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    passed = result.returncode == 0 and "passed" in summary and "failed" not in summary
    checks.append(
        Check(
            "playwright auth e2e suite",
            passed,
            summary,
        )
    )
    return checks


def cmd_verify_auth(_: argparse.Namespace) -> int:
    print("PUBG Insight auth foundation verification\n")
    return 0 if print_checks(auth_checks()) else 1


def security_checks() -> list[Check]:
    """Executable verify-security gate: secret scanning, HIBP policy, Turnstile config, origin trust, no impersonation, deletion lifecycle, and security tests."""
    checks: list[Check] = []

    # 1. Client secret scan
    client_dirs = [
        ROOT / "apps/web/src/app/(auth)",
        ROOT / "apps/web/src/ui",
        ROOT / "apps/web/src/auth/client.ts",
    ]
    secret_patterns = [
        r"-----BEGIN [A-Z ]*PRIVATE KEY-----",
        r"change-me-local-only",
        r"test-secret-long-enough",
    ]
    leaks: list[str] = []
    for client_target in client_dirs:
        targets = [client_target] if client_target.is_file() else list(client_target.rglob("*.ts*")) if client_target.is_dir() else []
        for target in targets:
            content = target.read_text(encoding="utf-8")
            for pattern in secret_patterns:
                if re.search(pattern, content):
                    leaks.append(f"{target.relative_to(ROOT)} matched {pattern}")
    checks.append(
        Check(
            "client secret scan",
            not leaks,
            "no secrets or private keys in client code" if not leaks else "; ".join(leaks),
        )
    )

    # 2. HIBP compromised-password policy and fallback
    hibp_file = ROOT / "apps/web/src/auth/hibp.ts"
    policy_file = ROOT / "apps/web/src/auth/password-policy.ts"
    hibp_ok = hibp_file.is_file() and policy_file.is_file()
    if hibp_ok:
        hibp_content = hibp_file.read_text(encoding="utf-8")
        policy_content = policy_file.read_text(encoding="utf-8")
        hibp_ok = "slice(0, 5)" in hibp_content and "localCompromisedPasswords" in policy_content and "password.length < 15" in policy_content
    checks.append(
        Check(
            "hibp compromised-password policy",
            hibp_ok,
            "k-anonymity SHA-1 prefix + min length 15 + local fallback blocklist present" if hibp_ok else "hibp or password policy missing required invariants",
        )
    )

    # 3. Turnstile risk configuration
    turnstile_file = ROOT / "apps/web/src/auth/turnstile.ts"
    turnstile_ok = turnstile_file.is_file()
    if turnstile_ok:
        ts_content = turnstile_file.read_text(encoding="utf-8")
        turnstile_ok = 'environment === "production" && mode === "test"' in ts_content
    prod_compose = ROOT / "infra/compose.production.yaml"
    if prod_compose.is_file():
        prod_text = prod_compose.read_text(encoding="utf-8")
        if "TURNSTILE_MODE=test" in prod_text or "TURNSTILE_MODE: test" in prod_text:
            turnstile_ok = False
    checks.append(
        Check(
            "turnstile risk configuration",
            turnstile_ok,
            "risk-triggered turnstile verification active, test mode prohibited in production" if turnstile_ok else "turnstile configuration invalid or permitted test mode in production",
        )
    )

    # 4. Origin and proxy trust
    apache_conf = ROOT / "infra/apache/pubg-insight.conf"
    proxy_ts = ROOT / "apps/web/src/auth/request-policy.ts"
    proxy_ok = apache_conf.is_file() and proxy_ts.is_file()
    if proxy_ok:
        conf_text = apache_conf.read_text(encoding="utf-8")
        proxy_text = proxy_ts.read_text(encoding="utf-8")
        proxy_ok = 'RequestHeader set X-Real-IP "expr=%{REMOTE_ADDR}"' in conf_text and "isOriginTrusted" in proxy_text and "x-real-ip" in proxy_text
    checks.append(
        Check(
            "origin proxy trust",
            proxy_ok,
            "Apache X-Real-IP trust and strict trustedOrigins origin validation active" if proxy_ok else "proxy trust or origin policy incomplete",
        )
    )

    # 5. No impersonation endpoints or handlers
    admin_ts = ROOT / "apps/web/src/auth/admin.ts"
    impersonation_leaks: list[str] = []
    if admin_ts.is_file():
        admin_content = admin_ts.read_text(encoding="utf-8")
        if "canImpersonate" not in admin_content:
            impersonation_leaks.append("admin.ts missing canImpersonate guard")
    app_dir = ROOT / "apps/web/src/app"
    if app_dir.is_dir():
        for p in app_dir.rglob("*"):
            if "impersonat" in p.name.lower():
                impersonation_leaks.append(str(p.relative_to(ROOT)))
    checks.append(
        Check(
            "no impersonation endpoints",
            not impersonation_leaks,
            "no admin impersonation endpoints, permissions, or routes" if not impersonation_leaks else "; ".join(impersonation_leaks),
        )
    )

    # 6. Account deletion lifecycle & application cleanup boundary
    lifecycle_ts = ROOT / "apps/web/src/auth/account-lifecycle.ts"
    deletion_ok = lifecycle_ts.is_file()
    if deletion_ok:
        del_content = lifecycle_ts.read_text(encoding="utf-8")
        deletion_ok = "AppAccountCleanup" in del_content and "processAccountDeletion" in del_content
    checks.append(
        Check(
            "account deletion boundary",
            deletion_ok,
            "fresh session / password reauth + AppAccountCleanup application boundary active" if deletion_ok else "account deletion lifecycle missing or incomplete",
        )
    )

    # 7. Auth security unit test suite
    sec_result = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "vitest",
        "run",
        "tests/auth/abuse.test.ts",
        "tests/auth/two-factor.test.ts",
        "tests/auth/admin.test.ts",
        "tests/auth/account-delete.test.ts",
        "tests/auth/origin-proxy.test.ts",
        "tests/auth/turnstile.test.ts",
        "tests/auth/hibp.test.ts",
        "tests/auth/password-policy.test.ts",
    )
    sec_output = sec_result.stdout.strip()
    sec_summary = next(
        (line for line in reversed(sec_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    sec_passed = sec_result.returncode == 0 and "passed" in sec_summary and "failed" not in sec_summary
    checks.append(
        Check(
            "auth security test suite",
            sec_passed,
            sec_summary,
        )
    )

    return checks


def cmd_verify_security(_: argparse.Namespace) -> int:
    print("PUBG Insight security verification\n")
    return 0 if print_checks(security_checks()) else 1


def data_checks() -> list[Check]:
    """Executable verify-data gate: offline-safe checks for frozen semantics, fixtures, client, rate limit, normalizer, and app models."""
    checks: list[Check] = []

    # 1. Frozen parser and metric versions
    manifest_path = ROOT / "tests/fixtures/pubg/manifest.json"
    events_path = ROOT / "backend/src/pubg_insight/telemetry/events.py"
    metrics_path = ROOT / "backend/src/pubg_insight/analytics/metrics.py"
    frozen_ok = False
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        events_code = events_path.read_text(encoding="utf-8")
        metrics_code = metrics_path.read_text(encoding="utf-8")
        frozen_ok = (
            manifest.get("parser_version") == "1.0.0"
            and manifest.get("metric_definition_version") == "1.0.0"
            and "def parse_telemetry_events" in events_code
            and 'PARSER_VERSION = "1.0.0"' in metrics_code
            and 'METRIC_DEFINITION_VERSION = "1.0.0"' in metrics_code
        )
    except (OSError, UnicodeError, json.JSONDecodeError):
        frozen_ok = False
    checks.append(
        Check(
            "frozen parser semantics",
            frozen_ok,
            "parser_version=1.0.0 and metric_definition_version=1.0.0 immutable" if frozen_ok else "frozen version mismatch or missing",
        )
    )

    # 2. Fixture manifest and replay
    replay_res = run("uv", "run", "--project", "backend", "pytest", "backend/tests/test_fixture_replay.py", "-q")
    replay_ok = replay_res.returncode == 0
    checks.append(
        Check(
            "fixture manifest and replay",
            replay_ok,
            "deterministic replay verified" if replay_ok else f"replay failed: exit={replay_res.returncode}",
        )
    )

    # 3. PUBG client security and validation
    client_res = run("uv", "run", "--project", "backend", "pytest", "backend/tests/test_pubg_client.py", "-q")
    client_ok = client_res.returncode == 0
    checks.append(
        Check(
            "pubg client security and validation",
            client_ok,
            "platform/player validation, redirects, secret isolation verified" if client_ok else f"client suite failed: exit={client_res.returncode}",
        )
    )

    # 4. PUBG rate limit classification
    rate_res = run("uv", "run", "--project", "backend", "pytest", "backend/tests/test_pubg_rate_limit.py", "-q")
    rate_ok = rate_res.returncode == 0
    checks.append(
        Check(
            "pubg rate limit classification",
            rate_ok,
            "typed rate-limit and error classification verified" if rate_ok else f"rate limit suite failed: exit={rate_res.returncode}",
        )
    )

    # 5. Ingestion normalizer domain
    norm_res = run("uv", "run", "--project", "backend", "pytest", "backend/tests/test_pubg_normalizer.py", "-q")
    norm_ok = norm_res.returncode == 0
    checks.append(
        Check(
            "ingestion normalizer domain",
            norm_ok,
            "player and match normalization verified" if norm_ok else f"normalizer suite failed: exit={norm_res.returncode}",
        )
    )

    # 6. App schema model ownership
    schema_res = run("uv", "run", "--project", "backend", "pytest", "backend/tests/test_app_schema.py", "-q")
    schema_ok = schema_res.returncode == 0
    checks.append(
        Check(
            "app schema model ownership",
            schema_ok,
            "app schema models and auth boundary isolation verified" if schema_ok else f"schema suite failed: exit={schema_res.returncode}",
        )
    )

    return checks


def cmd_verify_data(_: argparse.Namespace) -> int:
    print("PUBG Insight data foundation verification\n")
    return 0 if print_checks(data_checks()) else 1


def ingestion_checks() -> list[Check]:
    """Executable verify-ingestion gate: Local Fast checks for migration head, persistence pipeline, idempotence, and RQ."""
    checks: list[Check] = []

    # 1. App schema migration head
    db_url = os.environ.get(
        "DATABASE_URL",
        "postgresql+psycopg://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight",
    )
    migration_probe = (
        f"from sqlalchemy import create_engine, text; "
        f"e = create_engine({db_url!r}, connect_args={{'connect_timeout': 3}}); "
        f"c = e.connect(); "
        f"v = c.execute(text('SELECT version_num FROM app.alembic_version')).scalar(); "
        f"assert v == '20261106_0011', f'unexpected head: {{v}}'; "
        f"e.dispose()"
    )
    migration_res = run("uv", "run", "--project", "backend", "python", "-c", migration_probe)
    migration_ok = migration_res.returncode == 0
    checks.append(
        Check(
            "app schema migration head",
            migration_ok,
            "migration head verified" if migration_ok else f"migration check failed: exit={migration_res.returncode}",
        )
    )

    # 2. Fixture-backed persistence pipeline
    pipe_res = run("uv", "run", "--project", "backend", "pytest", "backend/tests/test_ingestion_pipeline.py", "-q")
    pipe_ok = pipe_res.returncode == 0
    checks.append(
        Check(
            "fixture-backed persistence pipeline",
            pipe_ok,
            "deterministic pipeline verified" if pipe_ok else f"pipeline failed: exit={pipe_res.returncode}",
        )
    )

    # 3. Idempotent repository persistence replay
    repo_res = run("uv", "run", "--project", "backend", "pytest", "backend/tests/test_ingestion_repository.py", "-q")
    repo_ok = repo_res.returncode == 0
    checks.append(
        Check(
            "idempotent repository persistence replay",
            repo_ok,
            "atomic upsert and readback verified" if repo_ok else f"repository tests failed: exit={repo_res.returncode}",
        )
    )

    # 4. RQ job queue and orchestration
    rq_res = run(
        "uv",
        "run",
        "--project",
        "backend",
        "pytest",
        "backend/tests/test_rq_ingestion.py",
        "backend/tests/test_ingestion_service.py",
        "-q",
    )
    rq_ok = rq_res.returncode == 0
    checks.append(
        Check(
            "rq job queue and orchestration",
            rq_ok,
            "JSONSerializer, deterministic IDs, bounded retries verified" if rq_ok else f"rq tests failed: exit={rq_res.returncode}",
        )
    )

    return checks


def cmd_verify_ingestion(_: argparse.Namespace) -> int:
    print("PUBG Insight ingestion pipeline verification\n")
    return 0 if print_checks(ingestion_checks()) else 1


def vertical_slice_checks() -> list[Check]:
    """Executable verify-vertical-slice gate: contract drift, product unit/state suite, backend integration, and Playwright browser E2E."""
    checks: list[Check] = []

    # 1. Contract drift check
    checks.extend(contract_checks())

    # 2. Product static invariant and state tests
    product_ui_res = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "vitest",
        "run",
        "tests/product/",
    )
    product_ui_output = product_ui_res.stdout.strip()
    product_ui_summary = next(
        (line for line in reversed(product_ui_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "product ui & state tests",
            product_ui_res.returncode == 0 and "passed" in product_ui_summary and "failed" not in product_ui_summary,
            product_ui_summary,
        )
    )

    # 3. Backend vertical slice integration & idempotence tests
    backend_res = run(
        "uv",
        "run",
        "--project",
        "backend",
        "pytest",
        "backend/tests/test_phase5_vertical_slice.py",
        "-q",
    )
    backend_output = backend_res.stdout.strip()
    backend_summary = next(
        (line for line in reversed(backend_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "backend vertical slice integration",
            backend_res.returncode == 0 and "passed" in backend_summary and "failed" not in backend_summary,
            backend_summary,
        )
    )

    # 4. Playwright Browser E2E vertical slice
    browser_res = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "playwright",
        "test",
        "--config",
        "playwright.phase5.config.ts",
    )
    browser_output = browser_res.stdout.strip()
    browser_summary = next(
        (line for line in reversed(browser_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "browser vertical slice e2e suite",
            browser_res.returncode == 0 and "passed" in browser_summary and "failed" not in browser_summary,
            browser_summary,
        )
    )

    return checks


def cmd_verify_vertical_slice(_: argparse.Namespace) -> int:
    print("PUBG Insight vertical slice verification\n")
    return 0 if print_checks(vertical_slice_checks()) else 1


def core_feature_checks() -> list[Check]:
    """Executable verify-core-features gate: contract drift, account persistence models/migration/repository, account routes & JWT security, core UI & error state matrix, and browser core features E2E suite."""
    checks: list[Check] = []

    # 1. Contract drift check
    checks.extend(contract_checks())

    # 2. Account persistence models, migration & repository
    account_db_res = run(
        "uv",
        "run",
        "--project",
        "backend",
        "pytest",
        "backend/tests/test_account_persistence_migration.py",
        "backend/tests/test_account_persistence_models.py",
        "backend/tests/test_account_repository.py",
        "-q",
    )
    account_db_output = account_db_res.stdout.strip()
    account_db_summary = next(
        (line for line in reversed(account_db_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "account persistence models, migration & repository",
            account_db_res.returncode == 0 and "passed" in account_db_summary and "failed" not in account_db_summary,
            account_db_summary,
        )
    )

    # 3. Account routes & JWT security
    account_api_res = run(
        "uv",
        "run",
        "--project",
        "backend",
        "pytest",
        "backend/tests/test_account_routes.py",
        "backend/tests/test_account_service.py",
        "backend/tests/test_jwt_authz.py",
        "-q",
    )
    account_api_output = account_api_res.stdout.strip()
    account_api_summary = next(
        (line for line in reversed(account_api_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "account routes & jwt security",
            account_api_res.returncode == 0 and "passed" in account_api_summary and "failed" not in account_api_summary,
            account_api_summary,
        )
    )

    # 4. Core UI & error state matrix
    core_ui_res = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "vitest",
        "run",
        "tests/product/",
    )
    core_ui_output = core_ui_res.stdout.strip()
    core_ui_summary = next(
        (line for line in reversed(core_ui_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "core ui & error state matrix",
            core_ui_res.returncode == 0 and "passed" in core_ui_summary and "failed" not in core_ui_summary,
            core_ui_summary,
        )
    )

    # 5. Browser core features E2E suite
    browser_res = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "playwright",
        "test",
        "--config",
        "playwright.phase6.config.ts",
    )
    browser_output = browser_res.stdout.strip()
    browser_summary = next(
        (line for line in reversed(browser_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "browser core features e2e suite",
            browser_res.returncode == 0 and "passed" in browser_summary and "failed" not in browser_summary,
            browser_summary,
        )
    )

    return checks


def cmd_verify_core_features(_: argparse.Namespace) -> int:
    print("PUBG Insight core feature verification\n")
    return 0 if print_checks(core_feature_checks()) else 1


def detailed_statistics_checks() -> list[Check]:
    """Executable Phase 7 gate for dense statistics, comparison, persistence, E2E, and visual coverage."""
    checks: list[Check] = []

    checks.extend(contract_checks())

    product_res = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "vitest",
        "run",
        "tests/product/detailed-statistics-data.test.ts",
        "tests/product/detailed-statistics-ui.test.tsx",
        "tests/product/detailed-statistics-states.test.tsx",
        "tests/product/comparison-model.test.ts",
        "tests/product/saved-comparison-api.test.ts",
        "tests/product/saved-comparison-ui.test.tsx",
    )
    product_output = product_res.stdout.strip()
    product_summary = next(
        (line for line in reversed(product_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "phase 7 dense comparison product tests",
            product_res.returncode == 0 and "passed" in product_summary and "failed" not in product_summary,
            product_summary,
        )
    )

    backend_res = run(
        "uv",
        "run",
        "--project",
        "backend",
        "pytest",
        "backend/tests/test_phase7_saved_comparison_models.py",
        "backend/tests/test_phase7_saved_comparison_migration.py",
        "backend/tests/test_phase7_saved_comparison_repository.py",
        "backend/tests/test_phase7_saved_comparison_routes.py",
        "-q",
    )
    backend_output = backend_res.stdout.strip()
    backend_summary = next(
        (line for line in reversed(backend_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "saved comparison backend",
            backend_res.returncode == 0 and "passed" in backend_summary and "failed" not in backend_summary,
            backend_summary,
        )
    )

    browser_res = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "playwright",
        "test",
        "--config",
        "playwright.phase7.config.ts",
    )
    browser_output = browser_res.stdout.strip()
    browser_summary = next(
        (line for line in reversed(browser_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "phase 7 browser e2e",
            browser_res.returncode == 0 and "passed" in browser_summary and "failed" not in browser_summary,
            browser_summary,
        )
    )

    visual_res = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "playwright",
        "test",
        "--config",
        "playwright.visual.config.ts",
        "tests/visual/phase7/detailed-statistics.spec.ts",
    )
    visual_output = visual_res.stdout.strip()
    visual_summary = next(
        (line for line in reversed(visual_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "phase 7 visual suite",
            visual_res.returncode == 0 and "passed" in visual_summary and "failed" not in visual_summary,
            visual_summary,
        )
    )

    return checks


def cmd_verify_detailed_statistics(_: argparse.Namespace) -> int:
    print("PUBG Insight detailed statistics verification\n")
    return 0 if print_checks(detailed_statistics_checks()) else 1


def hardening_checks() -> list[Check]:
    """Executable Phase 8 gate for responsive, motion, accessibility, and performance hardening."""
    checks: list[Check] = []

    # 1. Web TypeScript typecheck
    typecheck_res = run("corepack", "pnpm", "--filter", "@pubg-insight/web", "run", "typecheck")
    typecheck_output = typecheck_res.stdout.strip()
    checks.append(
        Check(
            "web typecheck",
            typecheck_res.returncode == 0,
            "typecheck passed" if typecheck_res.returncode == 0 else (typecheck_output or f"exit={typecheck_res.returncode}"),
        )
    )

    # 2. Phase 8 Vitest hardening suite (responsive reflow, a11y, motion)
    vitest_res = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "vitest",
        "run",
        "tests/product/responsive-reflow-hardening.test.tsx",
        "tests/product/a11y-hardening.test.tsx",
        "tests/product/motion-hardening.test.tsx",
        "tests/ui/",
        "tests/motion/",
    )
    vitest_output = vitest_res.stdout.strip()
    vitest_summary = next(
        (line for line in reversed(vitest_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "phase 8 vitest hardening suite",
            vitest_res.returncode == 0 and "passed" in vitest_summary and "failed" not in vitest_summary,
            vitest_summary,
        )
    )

    # 3. Phase 8 browser E2E + Web Vitals share one production-server lifecycle.
    e2e_res = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "playwright",
        "test",
        "tests/phase8-e2e/responsive-reflow.spec.ts",
        "tests/phase8-e2e/keyboard-a11y.spec.ts",
        "tests/phase8-e2e/web-vitals.spec.ts",
        "--config",
        "playwright.phase8.config.ts",
    )
    e2e_output = e2e_res.stdout.strip()
    e2e_summary = next(
        (line for line in reversed(e2e_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "phase 8 browser e2e",
            e2e_res.returncode == 0 and "passed" in e2e_summary and "failed" not in e2e_summary,
            e2e_summary,
        )
    )

    # 4. Phase 8 visual suite (Storybook-based canonical visual suite including Phase 8 responsive hardening)
    visual_res = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "playwright",
        "test",
        "tests/visual/phase8/responsive-hardening.spec.ts",
        "--config",
        "playwright.visual.config.ts",
    )
    visual_output = visual_res.stdout.strip()
    visual_summary = next(
        (line for line in reversed(visual_output.splitlines()) if "passed" in line or "failed" in line),
        "no output",
    )
    checks.append(
        Check(
            "phase 8 visual suite",
            visual_res.returncode == 0 and "passed" in visual_summary and "failed" not in visual_summary,
            visual_summary,
        )
    )

    # 5. Web Vitals is an explicit gate family, executed in the shared Phase 8 browser run above.
    checks.append(
        Check(
            "phase 8 web vitals",
            e2e_res.returncode == 0 and "passed" in e2e_summary and "failed" not in e2e_summary,
            e2e_summary,
        )
    )

    return checks


def cmd_verify_hardening(_: argparse.Namespace) -> int:
    print("PUBG Insight responsive/motion/a11y hardening verification\n")
    return 0 if print_checks(hardening_checks()) else 1


def _pytest_summary(result: subprocess.CompletedProcess[str]) -> str:
    output = result.stdout.strip()
    return next(
        (line for line in reversed(output.splitlines()) if "passed" in line or "failed" in line),
        output.splitlines()[-1] if output else f"exit={result.returncode}",
    )


def _phase9_secret_config_check() -> Check:
    """Local deterministic guard for shipped secret/config boundaries."""
    leaks: list[str] = []
    client_targets = [
        ROOT / "apps/web/src/app/(auth)",
        ROOT / "apps/web/src/ui",
        ROOT / "apps/web/src/auth/client.ts",
    ]
    forbidden_client_patterns = (
        "-----BEGIN PRIVATE KEY-----",
        "change-me-local-only",
        "test-secret-long-enough",
        "PUBG_API_KEY=",
    )
    for target in client_targets:
        files = [target] if target.is_file() else list(target.rglob("*.ts*")) if target.is_dir() else []
        for path in files:
            content = path.read_text(encoding="utf-8")
            for pattern in forbidden_client_patterns:
                if pattern in content:
                    leaks.append(f"{path.relative_to(ROOT)} contains {pattern}")

    production_compose = ROOT / "infra/compose.production.yaml"
    if production_compose.is_file():
        production_text = production_compose.read_text(encoding="utf-8")
        for pattern in ("change-me-local-only", "test-secret-long-enough", "-----BEGIN PRIVATE KEY-----"):
            if pattern in production_text:
                leaks.append(f"infra/compose.production.yaml contains {pattern}")
    else:
        leaks.append("infra/compose.production.yaml missing")

    return Check(
        "repository secret/config boundary",
        not leaks,
        "client and production runtime config contain no embedded credentials"
        if not leaks
        else "; ".join(leaks),
    )


def _find_trivy_executable() -> str | None:
    """Find Trivy even when an agent bridge sanitizes the interactive Windows PATH."""
    discovered = shutil.which("trivy")
    if discovered is not None:
        return discovered

    user_profile = os.environ.get("USERPROFILE")
    if user_profile:
        winget_link = (
            Path(user_profile)
            / "AppData"
            / "Local"
            / "Microsoft"
            / "WinGet"
            / "Links"
            / "trivy.exe"
        )
        if winget_link.is_file():
            return str(winget_link)
    return None


def _trivy_runtime_image_check(
    trivy: str,
    image_name: str,
    check_name: str,
    exceptions: list[dict[str, Any]] | tuple[dict[str, Any], ...],
) -> Check:
    """Evaluate one already-built runtime image against exact reviewed Trivy fingerprints."""

    try:
        from tools.ops.security_scan import evaluate_trivy_report
    except ModuleNotFoundError:
        from ops.security_scan import evaluate_trivy_report

    image_result = run(
        trivy,
        "image",
        "--skip-db-update",
        "--quiet",
        "--scanners",
        "vuln,secret",
        "--severity",
        "HIGH,CRITICAL",
        "--format",
        "json",
        image_name,
    )
    if image_result.returncode != 0:
        return Check(check_name, False, f"scan failed/blocked: exit={image_result.returncode}")

    try:
        report = json.loads(image_result.stdout)
    except json.JSONDecodeError:
        return Check(check_name, False, "scan returned invalid JSON")
    if not isinstance(report, dict):
        return Check(check_name, False, "scan returned a non-object JSON report")

    decision = evaluate_trivy_report(image_name, report, exceptions)
    artifact_id = str(report.get("ArtifactID", "missing"))
    detail = (
        f"artifact={artifact_id}; reviewed={decision.reviewed_exception_count}; "
        f"unreviewed={len(decision.unreviewed)}"
    )
    if decision.reasons:
        detail += "; " + "; ".join(decision.reasons[:3])
    return Check(check_name, decision.ok, detail)


def security_ops_checks() -> list[Check]:
    """Phase 9 security/abuse checks with no hidden service setup or live-network ownership."""
    checks: list[Check] = []

    backend_result = run(
        "uv",
        "run",
        "--project",
        "backend",
        "pytest",
        "backend/tests/test_phase9_security_abuse.py",
        "-q",
    )
    backend_summary = _pytest_summary(backend_result)
    checks.append(
        Check(
            "phase 9 backend security abuse tests",
            backend_result.returncode == 0 and "passed" in backend_summary and "failed" not in backend_summary,
            backend_summary,
        )
    )

    ops_result = run(
        "uv",
        "run",
        "--project",
        "backend",
        "pytest",
        "tests/ops/test_security_contract.py",
        "tests/ops/test_security_scan.py",
        "-q",
        env={"PYTHONPATH": str(ROOT)},
    )
    ops_summary = _pytest_summary(ops_result)
    checks.append(
        Check(
            "edge and container security contract",
            ops_result.returncode == 0 and "passed" in ops_summary and "failed" not in ops_summary,
            ops_summary,
        )
    )
    checks.append(_phase9_secret_config_check())

    trivy = _find_trivy_executable()
    if trivy is None:
        checks.append(
            Check(
                "trivy scanner prerequisite",
                False,
                "BLOCKED: trivy command not found; Phase 9 scanner requirement cannot be silently skipped",
            )
        )
        return checks

    fs_result = run(
        trivy,
        "fs",
        "--skip-db-update",
        "--scanners",
        "vuln,misconfig,secret",
        "--severity",
        "HIGH,CRITICAL",
        "--exit-code",
        "1",
        ".",
    )
    checks.append(
        Check(
            "trivy repository dependency config secret scan",
            fs_result.returncode == 0,
            "offline cached scan passed"
            if fs_result.returncode == 0
            else f"scan failed/blocked: exit={fs_result.returncode}",
        )
    )

    try:
        try:
            from tools.ops.security_scan import load_trivy_runtime_exceptions
        except ModuleNotFoundError:
            from ops.security_scan import load_trivy_runtime_exceptions
        runtime_exceptions = load_trivy_runtime_exceptions(
            ROOT / "tools/ops/trivy_runtime_exceptions.json"
        )
    except ValueError as exc:
        checks.append(Check("trivy runtime exception policy", False, str(exc)))
        return checks

    checks.append(
        Check(
            "trivy runtime exception policy",
            True,
            f"loaded {len(runtime_exceptions)} exact reviewed runtime fingerprints",
        )
    )
    runtime_tag = os.environ.get("PUBG_INSIGHT_IMAGE_TAG", "dev").strip() or "dev"
    if re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}", runtime_tag) is None:
        checks.append(
            Check(
                "runtime image tag prerequisite",
                False,
                f"BLOCKED: invalid local runtime image tag: {runtime_tag!r}",
            )
        )
        return checks

    for image_name, check_name in (
        (f"pubg-insight-web:{runtime_tag}", "trivy web runtime image scan"),
        (f"pubg-insight-backend:{runtime_tag}", "trivy backend runtime image scan"),
    ):
        local_image = run("docker", "image", "inspect", image_name)
        if local_image.returncode != 0:
            checks.append(
                Check(
                    check_name,
                    False,
                    f"BLOCKED: required local runtime image is missing: {image_name}",
                )
            )
            continue
        checks.append(
            _trivy_runtime_image_check(
                trivy,
                image_name,
                check_name,
                runtime_exceptions,
            )
        )

    return checks


def cmd_verify_security_ops(_: argparse.Namespace) -> int:
    print("PUBG Insight Phase 9 security / abuse verification\n")
    return 0 if print_checks(security_ops_checks()) else 1


def first_production_absence_checks(proof_path: Path) -> list[Check]:
    """Validate the approved Protocol v1.1 first-production DB absence proof."""

    resolved = proof_path if proof_path.is_absolute() else ROOT / proof_path
    if not resolved.is_file():
        return [Check("first production DB absence proof", False, f"missing proof: {resolved}")]

    try:
        proof = json.loads(resolved.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return [
            Check(
                "first production DB absence proof",
                False,
                f"invalid proof JSON: {exc.__class__.__name__}",
            )
        ]
    if not isinstance(proof, dict):
        return [Check("first production DB absence proof", False, "proof must be a JSON object")]

    required = {
        "schema_version",
        "created_at_utc",
        "status",
        "decision",
        "host",
        "project",
        "postgres_container",
        "postgres_volume",
        "container_exists",
        "volume_exists",
        "candidate_git_sha",
    }
    missing = sorted(required - set(proof))
    extra = sorted(set(proof) - required)
    schema_ok = (
        not missing
        and not extra
        and proof.get("schema_version") == 1
        and proof.get("status") == "success"
        and proof.get("decision") == "first-production-db-absent"
    )
    checks: list[Check] = [
        Check(
            "first production DB absence proof schema",
            schema_ok,
            (
                "exact approved absence-proof fields present"
                if schema_ok
                else f"missing={missing or 'none'} extra={extra or 'none'}"
            ),
        )
    ]
    if missing or extra:
        return checks

    identity_ok = (
        proof.get("host") == "mcserver"
        and proof.get("project") == "pubg-insight"
        and proof.get("postgres_container") == "pubg-insight-postgres-1"
        and proof.get("postgres_volume") == "pubg-insight-postgres-data"
    )
    checks.append(
        Check(
            "first production DB absence target identity",
            identity_ok,
            "approved mcserver/pubg-insight container+volume identity",
        )
    )

    absent_ok = proof.get("container_exists") is False and proof.get("volume_exists") is False
    checks.append(
        Check(
            "first production DB authoritative state absent",
            absent_ok,
            "container_absent=true volume_absent=true" if absent_ok else "production DB state is not absent",
        )
    )

    candidate_sha = proof.get("candidate_git_sha")
    sha_ok = isinstance(candidate_sha, str) and re.fullmatch(r"[0-9a-f]{40}", candidate_sha) is not None
    checks.append(
        Check(
            "first production DB absence candidate Git SHA",
            sha_ok,
            candidate_sha if sha_ok else "candidate_git_sha must be a lowercase full Git SHA",
        )
    )

    created_at = proof.get("created_at_utc")
    timestamp_ok = False
    if isinstance(created_at, str):
        try:
            parsed = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
        except ValueError:
            parsed = None
        timestamp_ok = parsed is not None and parsed.tzinfo is not None
    checks.append(
        Check(
            "first production DB absence timestamp",
            timestamp_ok,
            created_at if timestamp_ok else "created_at_utc must be timezone-aware ISO-8601",
        )
    )
    return checks


def backup_restore_checks(proof_path: Path) -> list[Check]:
    """Validate an explicit Phase 9 restore proof without running backup/restore setup."""

    proof_path = proof_path if proof_path.is_absolute() else ROOT / proof_path
    if not proof_path.is_file():
        return [Check("backup restore proof", False, f"missing proof: {proof_path}")]

    try:
        proof = json.loads(proof_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return [Check("backup restore proof", False, f"invalid proof JSON: {exc.__class__.__name__}")]
    if not isinstance(proof, dict):
        return [Check("backup restore proof", False, "proof must be a JSON object")]

    required = {
        "schema_version",
        "created_at_utc",
        "status",
        "source_database",
        "target_database",
        "artifact_path",
        "artifact_filename",
        "artifact_sha256",
        "metadata_path",
        "manifest_path",
        "checksum_verified",
        "auth_schema_present",
        "app_schema_present",
        "row_counts_match",
        "app_alembic_head_match",
        "target_cleanup",
    }
    missing = sorted(required - set(proof))
    checks: list[Check] = [
        Check(
            "backup restore proof schema",
            not missing and proof.get("schema_version") == 1 and proof.get("status") == "success",
            "required success proof fields present" if not missing else f"missing fields: {', '.join(missing)}",
        )
    ]
    if missing:
        return checks

    source = proof.get("source_database")
    target = proof.get("target_database")
    isolated = (
        isinstance(source, str)
        and isinstance(target, str)
        and source != target
        and target.startswith(f"{source}_restore_")
        and proof.get("target_cleanup") == "dropped"
    )
    checks.append(Check("backup restore isolation", isolated, "disposable target differs from source and was dropped" if isolated else "invalid restore isolation/cleanup"))

    booleans = (
        "checksum_verified",
        "auth_schema_present",
        "app_schema_present",
        "row_counts_match",
        "app_alembic_head_match",
    )
    integrity_ok = all(proof.get(name) is True for name in booleans)
    checks.append(Check("backup restore integrity assertions", integrity_ok, "checksum/schema/rows/migration match" if integrity_ok else "one or more integrity assertions are false"))

    artifact_value = proof.get("artifact_path")
    expected_sha = proof.get("artifact_sha256")
    artifact = Path(artifact_value) if isinstance(artifact_value, str) else Path()
    artifact_ok = (
        artifact.is_file()
        and isinstance(expected_sha, str)
        and re.fullmatch(r"[0-9a-f]{64}", expected_sha) is not None
        and file_sha256(artifact) == expected_sha
        and proof.get("artifact_filename") == artifact.name
    )
    checks.append(Check("backup artifact checksum", artifact_ok, "artifact exists and SHA-256 matches proof" if artifact_ok else "artifact/checksum mismatch"))

    sidecars_ok = True
    for key in ("metadata_path", "manifest_path"):
        value = proof.get(key)
        sidecars_ok = sidecars_ok and isinstance(value, str) and Path(value).is_file()
    checks.append(Check("backup metadata manifest artifacts", sidecars_ok, "metadata and manifest exist" if sidecars_ok else "metadata/manifest missing"))

    forbidden_fragments = ("password", "better_auth_secret", "pubg_api_key", "redis_url", "database_url", "oauth_token")
    serialized = json.dumps(proof, sort_keys=True).lower()
    secret_safe = not any(fragment in serialized for fragment in forbidden_fragments)
    checks.append(Check("backup proof secret exclusion", secret_safe, "proof contains no forbidden secret/config fields" if secret_safe else "proof contains forbidden secret/config field"))
    return checks


def cmd_verify_backup_restore(args: argparse.Namespace) -> int:
    print("PUBG Insight Phase 9 backup / restore verification\n")
    return 0 if print_checks(backup_restore_checks(Path(args.proof))) else 1


def observability_checks() -> list[Check]:
    """Phase 9 structured/redacted observability checks with no hidden runtime setup."""

    backend_result = run(
        "uv",
        "run",
        "--project",
        "backend",
        "pytest",
        "backend/tests/test_observability.py",
        "-q",
    )
    backend_summary = _pytest_summary(backend_result)
    web_result = run(
        "corepack",
        "pnpm",
        "--filter",
        "@pubg-insight/web",
        "exec",
        "vitest",
        "run",
        "tests/auth/security-events-redaction.test.ts",
    )
    web_summary = _pytest_summary(web_result)
    return [
        Check(
            "backend api/worker observability tests",
            backend_result.returncode == 0 and "passed" in backend_summary and "failed" not in backend_summary,
            backend_summary,
        ),
        Check(
            "web auth security-event redaction tests",
            web_result.returncode == 0 and "passed" in web_summary and "failed" not in web_summary,
            web_summary,
        ),
    ]


def cmd_verify_observability(_: argparse.Namespace) -> int:
    print("PUBG Insight Phase 9 observability verification\n")
    return 0 if print_checks(observability_checks()) else 1


def capacity_checks() -> list[Check]:
    """Phase 9 deterministic capacity checks; prerequisites must already be running."""

    contract_result = run(
        "uv",
        "run",
        "--project",
        "backend",
        "pytest",
        "tests/ops/test_capacity.py",
        "-q",
    )
    contract_summary = _pytest_summary(contract_result)
    worker_result = run(
        "uv",
        "run",
        "--project",
        "backend",
        "pytest",
        "backend/tests/test_phase9_worker_capacity.py",
        "-q",
    )
    worker_summary = _pytest_summary(worker_result)
    runtime_result = run(
        "uv",
        "run",
        "--project",
        "backend",
        "python",
        "tools/ops/capacity.py",
        "measure",
    )
    runtime_output = runtime_result.stdout.strip()
    runtime_summary = runtime_output.splitlines()[-1] if runtime_output else f"exit={runtime_result.returncode}"
    return [
        Check(
            "phase 9 frozen capacity evaluator tests",
            contract_result.returncode == 0 and "passed" in contract_summary and "failed" not in contract_summary,
            contract_summary,
        ),
        Check(
            "phase 9 isolated RQ worker capacity tests",
            worker_result.returncode == 0 and "passed" in worker_summary and "failed" not in worker_summary,
            worker_summary,
        ),
        Check(
            "phase 9 running Local Parity capacity probe",
            runtime_result.returncode == 0,
            runtime_summary,
        ),
    ]


def cmd_verify_capacity(_: argparse.Namespace) -> int:
    print("PUBG Insight Phase 9 capacity verification\n")
    return 0 if print_checks(capacity_checks()) else 1


def rollback_checks(proof_path: Path) -> list[Check]:
    """Validate the frozen local rollback contract and an explicitly prepared proof."""

    contract_result = run(
        "uv",
        "run",
        "--project",
        "backend",
        "pytest",
        "tests/ops/test_rollback.py",
        "-q",
    )
    contract_summary = _pytest_summary(contract_result)
    checks = [
        Check(
            "phase 9 rollback contract tests",
            contract_result.returncode == 0 and "passed" in contract_summary and "failed" not in contract_summary,
            contract_summary,
        )
    ]

    resolved = proof_path if proof_path.is_absolute() else ROOT / proof_path
    if not resolved.is_file():
        checks.append(Check("rollback proof", False, f"missing proof: {resolved}"))
        return checks

    try:
        proof = json.loads(resolved.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        checks.append(Check("rollback proof", False, f"invalid proof JSON: {exc.__class__.__name__}"))
        return checks
    if not isinstance(proof, dict):
        checks.append(Check("rollback proof", False, "proof must be a JSON object"))
        return checks

    root = str(ROOT)
    if root not in sys.path:
        sys.path.insert(0, root)
    from tools.ops.rollback import (
        RollbackProofError,
        validate_production_rollback_proof,
        validate_rollback_proof,
    )

    is_production = (
        proof.get("schema_version") == 2
        or proof.get("identity_kind") == "production-git-sha"
    )
    try:
        if is_production:
            validate_production_rollback_proof(proof)
        else:
            validate_rollback_proof(proof)
    except (RollbackProofError, KeyError, TypeError, ValueError) as exc:
        checks.append(Check("rollback proof", False, f"invalid rollback proof: {exc}"))
    else:
        detail = (
            "production Git-SHA identities, smokes, volumes, actions, and authoritative manifests verified"
            if is_production
            else "local image identity, smokes, volumes, and authoritative manifests verified"
        )
        checks.append(Check("rollback proof", True, detail))
    return checks


def cmd_verify_rollback(args: argparse.Namespace) -> int:
    print("PUBG Insight rollback verification\n")
    return 0 if print_checks(rollback_checks(Path(args.proof))) else 1


def release_check_checks(args: argparse.Namespace) -> list[Check]:
    """Aggregate already-materialized release checks without owning environment setup."""

    checks: list[Check] = []
    checks.extend(contract_checks())
    checks.extend(auth_schema_checks())
    checks.extend(security_checks())
    checks.extend(data_checks())
    checks.extend(security_ops_checks())
    backup_proof = getattr(args, "backup_proof", None)
    absence_proof = getattr(args, "first_production_absence_proof", None)
    if backup_proof:
        checks.extend(backup_restore_checks(Path(backup_proof)))
    elif absence_proof:
        checks.extend(first_production_absence_checks(Path(absence_proof)))
    else:
        checks.append(Check("backup requirement decision proof", False, "no backup/absence proof supplied"))
    checks.extend(observability_checks())
    checks.extend(capacity_checks())
    checks.extend(rollback_checks(Path(args.rollback_proof)))
    checks.extend(
        parity_checks(
            argparse.Namespace(
                env_file=args.env_file,
                port=args.port,
                expected_image_tag=args.parity_image_tag,
            )
        )
    )
    return checks


def cmd_release_check(args: argparse.Namespace) -> int:
    print("PUBG Insight release verification\n")
    return 0 if print_checks(release_check_checks(args)) else 1


def cmd_phase_gate(args: argparse.Namespace) -> int:
    print(
        f"BLOCKED: '{args.command}' is a protocol-owned gate name but has not been materialized in Phase 0. "
        "Do not substitute an ad-hoc gate."
    )
    return 2


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="PUBG Insight deterministic project quality entrypoint")
    subparsers = parser.add_subparsers(dest="command", required=True)

    commands: dict[str, Callable[[argparse.Namespace], int]] = {
        "context": cmd_context,
        "task-status": cmd_task_status,
        "verify-state": cmd_verify_state,
        "doctor": cmd_doctor,
        "preflight": cmd_preflight,
        "verify": cmd_verify,
    }
    for name, handler in commands.items():
        subparser = subparsers.add_parser(name)
        subparser.set_defaults(handler=handler)

    checkpoint = subparsers.add_parser("checkpoint")
    checkpoint.add_argument("--summary", required=True)
    checkpoint.add_argument("--evidence", action="append", default=[])
    checkpoint.set_defaults(handler=cmd_checkpoint)

    parity = subparsers.add_parser("verify-parity")
    parity.add_argument("--env-file", default=".env.local")
    parity.add_argument("--port", type=int, default=18080)
    parity.add_argument("--expected-image-tag")
    parity.add_argument("--network", default="pubg-insight-app")
    parity.set_defaults(handler=cmd_verify_parity)

    generate = subparsers.add_parser("generate-contract")
    generate.set_defaults(handler=cmd_generate_contract)

    generate_check = subparsers.add_parser("generate-contract-check")
    generate_check.set_defaults(handler=lambda _: _generate_contract_check_internal())

    verify_contract = subparsers.add_parser("verify-contract")
    verify_contract.set_defaults(handler=cmd_verify_contract)

    verify_auth_schema = subparsers.add_parser("verify-auth-schema")
    verify_auth_schema.set_defaults(handler=cmd_verify_auth_schema)

    verify_ui = subparsers.add_parser("verify-ui")
    verify_ui.set_defaults(handler=cmd_verify_ui)

    visual = subparsers.add_parser("visual")
    visual.set_defaults(handler=cmd_visual)

    verify_auth = subparsers.add_parser("verify-auth")
    verify_auth.set_defaults(handler=cmd_verify_auth)

    verify_security = subparsers.add_parser("verify-security")
    verify_security.set_defaults(handler=cmd_verify_security)

    verify_data = subparsers.add_parser("verify-data")
    verify_data.set_defaults(handler=cmd_verify_data)

    verify_ingestion = subparsers.add_parser("verify-ingestion")
    verify_ingestion.set_defaults(handler=cmd_verify_ingestion)

    verify_vertical_slice = subparsers.add_parser("verify-vertical-slice")
    verify_vertical_slice.set_defaults(handler=cmd_verify_vertical_slice)

    verify_core_features = subparsers.add_parser("verify-core-features")
    verify_core_features.set_defaults(handler=cmd_verify_core_features)

    verify_detailed_statistics = subparsers.add_parser("verify-detailed-statistics")
    verify_detailed_statistics.set_defaults(handler=cmd_verify_detailed_statistics)

    verify_hardening = subparsers.add_parser("verify-hardening")
    verify_hardening.set_defaults(handler=cmd_verify_hardening)

    verify_security_ops = subparsers.add_parser("verify-security-ops")
    verify_security_ops.set_defaults(handler=cmd_verify_security_ops)

    verify_backup_restore = subparsers.add_parser("verify-backup-restore")
    verify_backup_restore.add_argument("--proof", required=True)
    verify_backup_restore.set_defaults(handler=cmd_verify_backup_restore)

    verify_observability = subparsers.add_parser("verify-observability")
    verify_observability.set_defaults(handler=cmd_verify_observability)

    verify_capacity = subparsers.add_parser("verify-capacity")
    verify_capacity.set_defaults(handler=cmd_verify_capacity)

    verify_rollback = subparsers.add_parser("verify-rollback")
    verify_rollback.add_argument("--proof", required=True)
    verify_rollback.set_defaults(handler=cmd_verify_rollback)

    release_check = subparsers.add_parser("release-check")
    backup_decision = release_check.add_mutually_exclusive_group(required=True)
    backup_decision.add_argument("--backup-proof")
    backup_decision.add_argument("--first-production-absence-proof")
    release_check.add_argument("--rollback-proof", required=True)
    release_check.add_argument("--parity-image-tag", required=True)
    release_check.add_argument("--env-file", default=".env.local")
    release_check.add_argument("--port", type=int, default=18080)
    release_check.set_defaults(handler=cmd_release_check)

    security = subparsers.add_parser("security")
    security.set_defaults(handler=cmd_verify_security)

    for name in (
        "verify-backend",
        "handoff",
    ):
        subparser = subparsers.add_parser(name)
        subparser.set_defaults(handler=cmd_phase_gate)

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    return int(args.handler(args))


if __name__ == "__main__":
    raise SystemExit(main())
