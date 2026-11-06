from __future__ import annotations

import argparse
import inspect
import io
import json
import subprocess
from pathlib import Path

import pytest

from tools import projectctl


def _result(returncode: int = 0, stdout: str = "5 passed\n") -> subprocess.CompletedProcess[str]:
    return subprocess.CompletedProcess((), returncode, stdout)


def _write_context_fixture(root: Path) -> None:
    agent = root / ".agent"
    evidence = agent / "evidence"
    evidence.mkdir(parents=True)
    (agent / "task.yaml").write_text(
        "task_id: P0-test\n"
        "title: Test continuation\n"
        "baseline_commit: UNBORN\n"
        "baseline_branch: main\n",
        encoding="utf-8",
    )
    (agent / "handoff.md").write_text(
        "STATUS\nPARTIAL\n\nTASK\nP0-test\n\nNEXT EXACT STEP\nRun parity verification.\n",
        encoding="utf-8",
    )
    workplan = _sample_workplan()
    (agent / "workplan.json").write_text(projectctl.json.dumps(workplan), encoding="utf-8")
    manifest = {"README.md": "same"}
    checkpoint = {
        "schema_version": 1,
        "created_at": "2026-09-09T00:00:00+00:00",
        "current_task_id": "task-2",
        "current_step_id": "task-2b",
        "summary": "durable task-2b",
        "evidence": [".agent/evidence/2026-09-09-current.md"],
        "manifest": manifest,
        "manifest_digest": projectctl.manifest_digest(manifest),
    }
    (agent / "checkpoint.json").write_text(projectctl.json.dumps(checkpoint), encoding="utf-8")
    (evidence / "2026-09-08-old.md").write_text("old\n", encoding="utf-8")
    (evidence / "2026-09-09-current.md").write_text("current\n", encoding="utf-8")


def _sample_workplan() -> dict[str, object]:
    return {
        "schema_version": 1,
        "task_contract_id": "P0-test",
        "current_task_id": "task-2",
        "current_step_id": "task-2b",
        "tasks": [
            {
                "id": "task-1",
                "title": "Completed task",
                "status": "done",
                "steps": [{"id": "task-1a", "title": "Finish baseline", "status": "done"}],
            },
            {
                "id": "task-2",
                "title": "Current task",
                "status": "in_progress",
                "steps": [
                    {"id": "task-2a", "title": "Completed subtask", "status": "done"},
                    {"id": "task-2b", "title": "Active subtask", "status": "in_progress"},
                    {"id": "task-2c", "title": "Later subtask", "status": "pending"},
                ],
            },
            {
                "id": "task-3",
                "title": "Upcoming task",
                "status": "pending",
                "steps": [{"id": "task-3a", "title": "Future work", "status": "pending"}],
            },
        ],
    }


def _parity_containers() -> dict[str, dict[str, object]]:
    containers: dict[str, dict[str, object]] = {}
    for service in ("postgres", "redis", "mailpit", "web", "api", "worker", "worker-metered", "apache"):
        containers[service] = {
            "State": {"Status": "running", "Health": {"Status": "healthy"}},
            "Image": "backend-image" if service in {"api", "worker", "worker-metered"} else service,
            "Config": {"Cmd": ["rq", "worker", "--serializer", "json", *(["pubg-insight-metered"] if service == "worker-metered" else ["pubg-insight", "pubg-insight-backfill"])]},
            "HostConfig": {
                "PortBindings": {
                    "80/tcp": [{"HostIp": "127.0.0.1", "HostPort": "18080"}]
                }
                if service == "apache"
                else {}
            },
            "NetworkSettings": {"Networks": {"pubg-insight-app": {}}},
        }
    return containers


def test_run_executes_windows_batch_shim_directly_without_cmd_requoting(monkeypatch) -> None:
    monkeypatch.setattr(projectctl.sys, "platform", "win32")
    monkeypatch.setattr(
        projectctl.shutil,
        "which",
        lambda name: "C:/Program Files/nodejs/corepack.CMD" if name == "corepack" else None,
    )
    captured: dict[str, object] = {}

    def fake_subprocess_run(command, **kwargs):
        captured["command"] = command
        captured["kwargs"] = kwargs
        return _result()

    monkeypatch.setattr(projectctl.subprocess, "run", fake_subprocess_run)

    result = projectctl.run("corepack", "pnpm", "--version")

    assert result.returncode == 0
    assert captured["command"] == [
        "C:/Program Files/nodejs/corepack.CMD",
        "pnpm",
        "--version",
    ]


def test_docker_check_requires_responding_daemon(monkeypatch) -> None:
    monkeypatch.setattr(projectctl.shutil, "which", lambda name: "docker.exe" if name == "docker" else None)

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        if args == ("docker", "--version"):
            return _result(stdout="Docker version 29.7.2, build a7dcaa6\n")
        if args == ("docker", "info", "--format", "{{.ServerVersion}}"):
            return _result(1, "failed to connect to docker engine\n")
        raise AssertionError(f"unexpected command: {args!r}")

    monkeypatch.setattr(projectctl, "run", fake_run)
    check = projectctl.check_docker_runtime()
    assert check.name == "docker"
    assert check.ok is False
    assert "daemon" in check.detail.lower()


def test_docker_check_rejects_error_text_even_when_cli_returns_zero(monkeypatch) -> None:
    monkeypatch.setattr(projectctl.shutil, "which", lambda name: "docker.exe" if name == "docker" else None)

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        if args == ("docker", "--version"):
            return _result(stdout="Docker version 29.7.2, build a7dcaa6\n")
        if args == ("docker", "info", "--format", "{{.ServerVersion}}"):
            return _result(stdout="request returned 500 Internal Server Error for API route\n")
        raise AssertionError(f"unexpected command: {args!r}")

    monkeypatch.setattr(projectctl, "run", fake_run)
    check = projectctl.check_docker_runtime()
    assert check.ok is False
    assert "daemon" in check.detail.lower()


def test_production_image_identity_verifier_rejects_empty_revision() -> None:
    assert hasattr(projectctl, "production_image_identity_check"), "Phase 10 production image verifier is missing"
    check = projectctl.production_image_identity_check(
        "pubg-insight-web:candidate",
        {
            "Id": "sha256:abcdef",
            "Os": "linux",
            "Architecture": "arm64",
            "Config": {"Labels": {"org.opencontainers.image.revision": ""}},
        },
        "792bf2909fd4cb6cc13187198be10131dede7a75",
    )
    assert check.ok is False
    assert "revision" in check.detail.lower()


def test_production_image_identity_verifier_rejects_non_arm64_platform() -> None:
    revision = "792bf2909fd4cb6cc13187198be10131dede7a75"
    check = projectctl.production_image_identity_check(
        "pubg-insight-web:candidate",
        {
            "Id": "sha256:abcdef",
            "Os": "linux",
            "Architecture": "amd64",
            "Config": {"Labels": {"org.opencontainers.image.revision": revision}},
        },
        revision,
    )
    assert check.ok is False
    assert "linux/arm64" in check.detail


def test_production_image_identity_verifier_reports_exact_immutable_identity() -> None:
    revision = "792bf2909fd4cb6cc13187198be10131dede7a75"
    image_id = "sha256:abcdef123456"
    check = projectctl.production_image_identity_check(
        "pubg-insight-web:candidate",
        {
            "Id": image_id,
            "Os": "linux",
            "Architecture": "arm64",
            "Config": {"Labels": {"org.opencontainers.image.revision": revision}},
        },
        revision,
    )
    assert check.ok is True
    assert image_id in check.detail
    assert revision in check.detail
    assert "linux/arm64" in check.detail


def test_context_command_exposes_repository_owned_continuation_state(monkeypatch, tmp_path, capsys) -> None:
    _write_context_fixture(tmp_path)
    monkeypatch.setattr(projectctl, "ROOT", tmp_path)
    monkeypatch.setattr(projectctl, "repository_manifest", lambda: {"README.md": "same"})

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        if args == ("git", "branch", "--show-current"):
            return _result(stdout="main\n")
        if args == ("git", "status", "--short", "--branch"):
            return _result(stdout="## No commits yet on main\n?? README.md\n")
        if args == ("git", "log", "-5", "--oneline", "--decorate"):
            return _result(128, "fatal: no commits\n")
        raise AssertionError(f"unexpected command: {args!r}")

    monkeypatch.setattr(projectctl, "run", fake_run)
    assert projectctl.cmd_context(argparse.Namespace()) == 0
    output = capsys.readouterr().out
    for expected in (
        "MUST CONTINUE EXISTING WORK",
        "P0-test",
        "PARTIAL",
        ".agent/evidence/2026-09-09-current.md",
        "Run parity verification.",
        "CHECKPOINT_MATCH",
    ):
        assert expected in output
    assert "git remote" in output.lower()
    assert "not required" in output.lower()


def test_context_command_handles_cp949_console(monkeypatch, tmp_path) -> None:
    _write_context_fixture(tmp_path)
    handoff = tmp_path / ".agent/handoff.md"
    handoff.write_text(handoff.read_text(encoding="utf-8") + "\nKNOWN ISSUES\nworker — continuation\n", encoding="utf-8")
    monkeypatch.setattr(projectctl, "ROOT", tmp_path)
    monkeypatch.setattr(projectctl, "repository_manifest", lambda: {"README.md": "same"})
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result(stdout="main\n" if "branch" in args else ""))
    raw = io.BytesIO()
    console = io.TextIOWrapper(raw, encoding="cp949", errors="strict")
    monkeypatch.setattr(projectctl.sys, "stdout", console)
    projectctl.cmd_context(argparse.Namespace())
    console.flush()
    output = raw.getvalue().decode("cp949")
    assert "worker" in output
    assert "\\u2014" in output


def test_context_command_reports_task_ledger_checkpoint_and_reconciliation(monkeypatch, tmp_path, capsys) -> None:
    _write_context_fixture(tmp_path)
    monkeypatch.setattr(projectctl, "ROOT", tmp_path)
    monkeypatch.setattr(projectctl, "repository_manifest", lambda: {"README.md": "same"})
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result(stdout="main\n" if "branch" in args else ""))
    assert projectctl.cmd_context(argparse.Namespace()) == 0
    output = capsys.readouterr().out
    assert "COMPLETED" in output and "task-1" in output
    assert "CURRENT" in output and "task-2" in output
    assert "CURRENT STEP" in output and "task-2b" in output
    assert "UPCOMING" in output and "task-3" in output
    assert "LAST DURABLE CHECKPOINT" in output and "durable task-2b" in output
    assert "CHECKPOINT_MATCH" in output


def test_context_command_forces_inspection_of_uncheckpointed_changes(monkeypatch, tmp_path, capsys) -> None:
    _write_context_fixture(tmp_path)
    monkeypatch.setattr(projectctl, "ROOT", tmp_path)
    monkeypatch.setattr(projectctl, "repository_manifest", lambda: {"README.md": "changed", "src/new.py": "new"})
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result(stdout="main\n" if "branch" in args else ""))
    assert projectctl.cmd_context(argparse.Namespace()) == 0
    output = capsys.readouterr().out
    assert "UNCHECKPOINTED_CHANGES" in output
    assert "MUST INSPECT EVERY UNCHECKPOINTED PATH BEFORE CONTINUING" in output
    assert "MODIFIED: README.md" in output
    assert "ADDED: src/new.py" in output


def test_context_command_blocks_when_handoff_is_missing(monkeypatch, tmp_path, capsys) -> None:
    agent = tmp_path / ".agent"
    agent.mkdir(parents=True)
    (agent / "task.yaml").write_text("task_id: P0-test\n", encoding="utf-8")
    monkeypatch.setattr(projectctl, "ROOT", tmp_path)
    assert projectctl.cmd_context(argparse.Namespace()) == 1
    output = capsys.readouterr().out
    assert "BLOCKED" in output
    assert ".agent/handoff.md" in output


def test_root_agent_entrypoints_force_projectctl_context() -> None:
    root = Path(__file__).resolve().parents[1]
    agents = (root / "AGENTS.md").read_text(encoding="utf-8")
    readme = (root / "README.md").read_text(encoding="utf-8")
    command = "python tools/projectctl.py context"
    assert command in agents and command in readme
    assert "same checkout" in agents.lower()
    assert "remote" in agents.lower()
    assert ".agent/workplan.json" in agents
    assert ".agent/checkpoint.json" in agents
    assert "python tools/projectctl.py verify-state" in agents
    assert "uncheckpointed" in agents.lower()
    assert "workplan" in readme.lower()
    assert "verify-state" in readme.lower()


def test_context_is_registered_as_a_projectctl_command() -> None:
    assert projectctl.build_parser().parse_args(["context"]).handler is projectctl.cmd_context


def test_agent_continuation_contract_is_executable_gate() -> None:
    check = projectctl.check_agent_continuation_contract()
    assert check.name == "agent continuation contract"
    assert check.ok is True


def test_agent_continuation_contract_rejects_missing_persistent_state_rules(monkeypatch, tmp_path) -> None:
    (tmp_path / "AGENTS.md").write_text("python tools/projectctl.py context\nsame checkout\nremote not required\n", encoding="utf-8")
    (tmp_path / "README.md").write_text("python tools/projectctl.py context\n", encoding="utf-8")
    monkeypatch.setattr(projectctl, "ROOT", tmp_path)
    check = projectctl.check_agent_continuation_contract()
    assert check.ok is False
    assert "persistent" in check.detail.lower() or "verify-state" in check.detail.lower()


def test_workplan_validation_and_sections_preserve_completed_current_upcoming() -> None:
    workplan = _sample_workplan()
    assert projectctl.validate_workplan(workplan) == []
    completed, current, upcoming = projectctl.workplan_sections(workplan)
    assert [task["id"] for task in completed] == ["task-1"]
    assert current is not None and current["id"] == "task-2"
    assert [task["id"] for task in upcoming] == ["task-3"]


def test_workplan_validation_rejects_duplicate_ids() -> None:
    workplan = _sample_workplan()
    tasks = workplan["tasks"]
    assert isinstance(tasks, list)
    duplicate = dict(tasks[2])
    duplicate["id"] = "task-1"
    tasks.append(duplicate)
    assert any("duplicate task id" in error.lower() for error in projectctl.validate_workplan(workplan))


def test_workplan_validation_rejects_invalid_current_pointer() -> None:
    workplan = _sample_workplan()
    workplan["current_step_id"] = "missing-step"
    assert any("current_step_id" in error for error in projectctl.validate_workplan(workplan))


def test_workplan_validation_requires_blocker_for_blocked_task() -> None:
    workplan = _sample_workplan()
    tasks = workplan["tasks"]
    assert isinstance(tasks, list)
    current = tasks[1]
    assert isinstance(current, dict)
    current["status"] = "blocked"
    steps = current["steps"]
    assert isinstance(steps, list) and isinstance(steps[1], dict)
    steps[1]["status"] = "blocked"
    assert any("blocker" in error.lower() for error in projectctl.validate_workplan(workplan))


def test_task_status_command_renders_ledger_sections(monkeypatch, tmp_path, capsys) -> None:
    agent = tmp_path / ".agent"
    agent.mkdir(parents=True)
    (agent / "workplan.json").write_text(projectctl.json.dumps(_sample_workplan()), encoding="utf-8")
    monkeypatch.setattr(projectctl, "ROOT", tmp_path)
    assert projectctl.cmd_task_status(argparse.Namespace()) == 0
    output = capsys.readouterr().out
    assert "COMPLETED" in output and "task-1" in output
    assert "CURRENT" in output and "task-2" in output
    assert "CURRENT STEP" in output and "task-2b" in output
    assert "UPCOMING" in output and "task-3" in output


def test_repository_manifest_hashes_git_visible_files_in_unborn_checkout(monkeypatch, tmp_path) -> None:
    (tmp_path / "src").mkdir()
    (tmp_path / "src/a.txt").write_text("alpha", encoding="utf-8")
    (tmp_path / "src/b.txt").write_text("beta", encoding="utf-8")
    (tmp_path / ".agent/evidence").mkdir(parents=True)
    (tmp_path / ".agent/workplan.json").write_text("{}", encoding="utf-8")
    (tmp_path / ".agent/handoff.md").write_text("volatile", encoding="utf-8")
    (tmp_path / ".agent/evidence/current.md").write_text("volatile", encoding="utf-8")
    (tmp_path / ".ai-bridge").mkdir()
    (tmp_path / ".ai-bridge/operation-journal.jsonl").write_text("volatile", encoding="utf-8")
    (tmp_path / "apps/web").mkdir(parents=True)
    (tmp_path / "apps/web/next-env.d.ts").write_text("generated", encoding="utf-8")
    (tmp_path / "apps/web/tsconfig.tsbuildinfo").write_text("generated", encoding="utf-8")
    monkeypatch.setattr(projectctl, "ROOT", tmp_path)

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        assert args == ("git", "ls-files", "--cached", "--others", "--exclude-standard", "-z")
        return _result(stdout="src/a.txt\0src/b.txt\0.agent/workplan.json\0.agent/handoff.md\0.agent/evidence/current.md\0.ai-bridge/operation-journal.jsonl\0apps/web/next-env.d.ts\0apps/web/tsconfig.tsbuildinfo\0")

    monkeypatch.setattr(projectctl, "run", fake_run)
    manifest = projectctl.repository_manifest()
    assert set(manifest) == {"src/a.txt", "src/b.txt", ".agent/workplan.json"}
    assert manifest["src/a.txt"] == projectctl.file_sha256(tmp_path / "src/a.txt")
    assert projectctl.manifest_digest(manifest) == projectctl.manifest_digest(dict(reversed(list(manifest.items()))))


def test_reconcile_checkpoint_reports_modified_added_and_removed_paths() -> None:
    checkpoint = {"schema_version": 1, "manifest": {"kept.txt": "same", "modified.txt": "old", "removed.txt": "gone"}}
    current = {"kept.txt": "same", "modified.txt": "new", "added.txt": "added"}
    result = projectctl.reconcile_checkpoint(checkpoint, current)
    assert result.status == "UNCHECKPOINTED_CHANGES"
    assert result.added == ("added.txt",)
    assert result.modified == ("modified.txt",)
    assert result.removed == ("removed.txt",)


def test_reconcile_checkpoint_reports_match_for_identical_manifest() -> None:
    manifest = {"a.txt": "one", "b.txt": "two"}
    result = projectctl.reconcile_checkpoint({"schema_version": 1, "manifest": manifest}, dict(manifest))
    assert result.status == "CHECKPOINT_MATCH"
    assert result.added == result.modified == result.removed == ()


def test_checkpoint_command_writes_current_ledger_pointer_and_manifest(monkeypatch, tmp_path, capsys) -> None:
    agent = tmp_path / ".agent"
    agent.mkdir(parents=True)
    (agent / "workplan.json").write_text(projectctl.json.dumps(_sample_workplan()), encoding="utf-8")
    monkeypatch.setattr(projectctl, "ROOT", tmp_path)
    monkeypatch.setattr(projectctl, "repository_manifest", lambda: {"src/a.py": "aaa", "tests/test_a.py": "bbb"})
    assert projectctl.cmd_checkpoint(argparse.Namespace(summary="task-2b durable", evidence=[".agent/evidence/current.md"])) == 0
    assert "CHECKPOINT_WRITTEN" in capsys.readouterr().out
    checkpoint = projectctl.json.loads((agent / "checkpoint.json").read_text(encoding="utf-8"))
    assert checkpoint["current_task_id"] == "task-2"
    assert checkpoint["current_step_id"] == "task-2b"
    assert checkpoint["summary"] == "task-2b durable"
    assert checkpoint["manifest"] == {"src/a.py": "aaa", "tests/test_a.py": "bbb"}
    assert checkpoint["manifest_digest"] == projectctl.manifest_digest(checkpoint["manifest"])


def test_verify_state_requires_matching_checkpoint(monkeypatch, tmp_path, capsys) -> None:
    agent = tmp_path / ".agent"
    agent.mkdir(parents=True)
    workplan = _sample_workplan()
    (agent / "workplan.json").write_text(projectctl.json.dumps(workplan), encoding="utf-8")
    manifest = {"src/a.py": "aaa"}
    checkpoint = {"schema_version": 1, "created_at": "2026-09-09T00:00:00+00:00", "current_task_id": "task-2", "current_step_id": "task-2b", "summary": "durable", "evidence": [], "manifest": manifest, "manifest_digest": projectctl.manifest_digest(manifest)}
    (agent / "checkpoint.json").write_text(projectctl.json.dumps(checkpoint), encoding="utf-8")
    monkeypatch.setattr(projectctl, "ROOT", tmp_path)
    monkeypatch.setattr(projectctl, "repository_manifest", lambda: dict(manifest))
    assert projectctl.cmd_verify_state(argparse.Namespace()) == 0
    assert "CHECKPOINT_MATCH" in capsys.readouterr().out


def test_verify_state_reports_exact_uncheckpointed_paths(monkeypatch, tmp_path, capsys) -> None:
    agent = tmp_path / ".agent"
    agent.mkdir(parents=True)
    (agent / "workplan.json").write_text(projectctl.json.dumps(_sample_workplan()), encoding="utf-8")
    old = {"src/a.py": "old", "removed.py": "gone"}
    checkpoint = {"schema_version": 1, "created_at": "2026-09-09T00:00:00+00:00", "current_task_id": "task-2", "current_step_id": "task-2b", "summary": "durable", "evidence": [], "manifest": old, "manifest_digest": projectctl.manifest_digest(old)}
    (agent / "checkpoint.json").write_text(projectctl.json.dumps(checkpoint), encoding="utf-8")
    monkeypatch.setattr(projectctl, "ROOT", tmp_path)
    monkeypatch.setattr(projectctl, "repository_manifest", lambda: {"src/a.py": "new", "added.py": "added"})
    assert projectctl.cmd_verify_state(argparse.Namespace()) == 1
    output = capsys.readouterr().out
    assert "UNCHECKPOINTED_CHANGES" in output
    assert "MODIFIED: src/a.py" in output
    assert "ADDED: added.py" in output
    assert "REMOVED: removed.py" in output


def test_state_commands_are_registered() -> None:
    parser = projectctl.build_parser()
    assert parser.parse_args(["task-status"]).handler is projectctl.cmd_task_status
    assert parser.parse_args(["checkpoint", "--summary", "durable"]).handler is projectctl.cmd_checkpoint
    assert parser.parse_args(["verify-state"]).handler is projectctl.cmd_verify_state


def test_persistent_agent_state_gate_validates_ledger_and_checkpoint(monkeypatch, tmp_path) -> None:
    agent = tmp_path / ".agent"
    agent.mkdir(parents=True)
    workplan = _sample_workplan()
    manifest = {"src/a.py": "aaa"}
    checkpoint = {"schema_version": 1, "created_at": "2026-09-09T00:00:00+00:00", "current_task_id": "task-2", "current_step_id": "task-2b", "summary": "durable", "evidence": [], "manifest": manifest, "manifest_digest": projectctl.manifest_digest(manifest)}
    (agent / "workplan.json").write_text(projectctl.json.dumps(workplan), encoding="utf-8")
    (agent / "checkpoint.json").write_text(projectctl.json.dumps(checkpoint), encoding="utf-8")
    monkeypatch.setattr(projectctl, "ROOT", tmp_path)
    check = projectctl.check_agent_persistent_state()
    assert check.name == "agent persistent state"
    assert check.ok is True


def test_checkpoint_freshness_gate_fails_on_uncheckpointed_source(monkeypatch, tmp_path) -> None:
    agent = tmp_path / ".agent"
    agent.mkdir(parents=True)
    (agent / "workplan.json").write_text(projectctl.json.dumps(_sample_workplan()), encoding="utf-8")
    old = {"src/a.py": "old"}
    checkpoint = {"schema_version": 1, "created_at": "2026-09-09T00:00:00+00:00", "current_task_id": "task-2", "current_step_id": "task-2b", "summary": "durable", "evidence": [], "manifest": old, "manifest_digest": projectctl.manifest_digest(old)}
    (agent / "checkpoint.json").write_text(projectctl.json.dumps(checkpoint), encoding="utf-8")
    monkeypatch.setattr(projectctl, "ROOT", tmp_path)
    monkeypatch.setattr(projectctl, "repository_manifest", lambda: {"src/a.py": "new"})
    check = projectctl.check_agent_checkpoint_freshness()
    assert check.name == "agent checkpoint freshness"
    assert check.ok is False
    assert "UNCHECKPOINTED_CHANGES" in check.detail


def test_parity_container_gate_rejects_unhealthy_private_port_and_image_drift() -> None:
    containers = _parity_containers()
    assert all(check.ok for check in projectctl.parity_container_checks(containers, 18080))
    containers["postgres"]["HostConfig"]["PortBindings"] = {"5432/tcp": [{"HostIp": "0.0.0.0", "HostPort": "5432"}]}
    containers["api"]["State"]["Health"]["Status"] = "unhealthy"
    containers["worker"]["Image"] = "different-image"
    containers["worker"]["Config"]["Cmd"] = ["rq", "worker", "pubg-insight"]
    checks = projectctl.parity_container_checks(containers, 18080)
    assert not next(check for check in checks if check.name == "parity private ports").ok
    assert not next(check for check in checks if check.name == "parity api runtime").ok
    assert not next(check for check in checks if check.name == "parity shared backend image").ok
    assert not next(check for check in checks if check.name == "parity worker JSON command").ok


def test_parity_custom_network_still_requires_exact_membership() -> None:
    containers = _parity_containers()
    for container in containers.values():
        container["NetworkSettings"] = {"Networks": {"isolated-crawler-qa": {}}}
    assert all(check.ok for check in projectctl.parity_container_checks(containers, 18080, expected_network="isolated-crawler-qa"))
    containers["api"]["NetworkSettings"] = {"Networks": {"wrong-network": {}}}
    checks = projectctl.parity_container_checks(containers, 18080, expected_network="isolated-crawler-qa")
    assert not next(check for check in checks if check.name == "parity project network").ok


def test_parity_container_gate_requires_all_services_and_loopback_proxy() -> None:
    containers = _parity_containers()
    del containers["redis"]
    containers["apache"]["HostConfig"]["PortBindings"]["80/tcp"][0]["HostIp"] = "0.0.0.0"
    checks = projectctl.parity_container_checks(containers, 18080)
    assert not next(check for check in checks if check.name == "parity redis runtime").ok
    assert not next(check for check in checks if check.name == "parity proxy binding").ok


def test_parity_container_gate_binds_expected_validation_tag() -> None:
    containers = _parity_containers()
    containers["web"]["Config"]["Image"] = "pubg-insight-web:p12-local-amd64"
    containers["api"]["Config"]["Image"] = "pubg-insight-backend:p12-local-amd64"
    containers["worker"]["Config"]["Image"] = "pubg-insight-backend:p12-local-amd64"
    containers["worker-metered"]["Config"]["Image"] = "pubg-insight-backend:p12-local-amd64"

    checks = projectctl.parity_container_checks(containers, 18080, "p12-local-amd64")
    assert next(check for check in checks if check.name == "parity expected candidate images").ok

    containers["web"]["Config"]["Image"] = "pubg-insight-web:wrong"
    checks = projectctl.parity_container_checks(containers, 18080, "p12-local-amd64")
    assert not next(check for check in checks if check.name == "parity expected candidate images").ok


def test_verify_parity_is_materialized_and_propagates_failure(monkeypatch, capsys) -> None:
    args = projectctl.build_parser().parse_args(["verify-parity", "--env-file", ".env.example"])
    assert args.handler is not projectctl.cmd_phase_gate
    monkeypatch.setattr(projectctl, "parity_checks", lambda _: [projectctl.Check("parity runtime", False, "missing")])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_workplan_validation_allows_terminal_all_done_state() -> None:
    workplan = _sample_workplan()
    tasks = workplan["tasks"]
    assert isinstance(tasks, list)
    for task in tasks:
        assert isinstance(task, dict)
        task["status"] = "done"
        steps = task["steps"]
        assert isinstance(steps, list)
        for step in steps:
            assert isinstance(step, dict)
            step["status"] = "done"
    workplan["current_task_id"] = None
    workplan["current_step_id"] = None
    assert projectctl.validate_workplan(workplan) == []
    completed, current, upcoming = projectctl.workplan_sections(workplan)
    assert len(completed) == 3
    assert current is None
    assert upcoming == []


def test_workplan_validation_rejects_missing_pointer_with_unfinished_work() -> None:
    workplan = _sample_workplan()
    workplan["current_task_id"] = None
    workplan["current_step_id"] = None
    assert any("terminal" in error.lower() for error in projectctl.validate_workplan(workplan))


def test_verify_ui_is_materialized_and_runs_ui_gate_suite(monkeypatch, capsys) -> None:
    args = projectctl.build_parser().parse_args(["verify-ui"])
    assert args.handler is not projectctl.cmd_phase_gate
    monkeypatch.setattr(projectctl, "ui_checks", lambda: [projectctl.Check("ui suite", False, "suite failed")])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_verify_ui_fails_when_ui_tests_or_boundaries_fail(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "ui_checks", lambda: [projectctl.Check("ui boundary", True, "ok"), projectctl.Check("ui suite", False, "vitest failed")])
    args = projectctl.build_parser().parse_args(["verify-ui"])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_visual_gate_is_materialized_and_requires_golden_suite(monkeypatch, capsys) -> None:
    args = projectctl.build_parser().parse_args(["visual"])
    assert args.handler is not projectctl.cmd_phase_gate
    monkeypatch.setattr(projectctl, "visual_checks", lambda: [projectctl.Check("visual suite", False, "missing goldens")])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_visual_gate_fails_when_goldens_are_absent(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "visual_checks", lambda: [projectctl.Check("visual suite", False, "no screenshots found")])
    args = projectctl.build_parser().parse_args(["visual"])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_visual_gate_green_only_when_all_visual_checks_pass(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "visual_checks", lambda: [projectctl.Check("playwright visual", True, "390 dark ok"), projectctl.Check("foundation qa", True, "ok")])
    args = projectctl.build_parser().parse_args(["visual"])
    assert args.handler(args) == 0
    assert "FAIL" not in capsys.readouterr().out


def test_verify_auth_is_materialized_and_not_stub() -> None:
    assert projectctl.build_parser().parse_args(["verify-auth"]).handler is projectctl.cmd_verify_auth


def test_verify_auth_fails_when_auth_checks_fail(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "auth_checks", lambda: [projectctl.Check("auth schema", True, "ok"), projectctl.Check("auth e2e", False, "failed")])
    args = projectctl.build_parser().parse_args(["verify-auth"])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_verify_auth_green_only_when_all_pass(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "auth_checks", lambda: [projectctl.Check("auth boundary", True, "ok"), projectctl.Check("auth e2e", True, "10 passed")])
    args = projectctl.build_parser().parse_args(["verify-auth"])
    assert args.handler(args) == 0
    assert "FAIL" not in capsys.readouterr().out


def test_verify_security_is_materialized_and_not_stub() -> None:
    parser = projectctl.build_parser()
    assert parser.parse_args(["verify-security"]).handler is projectctl.cmd_verify_security
    assert parser.parse_args(["security"]).handler is projectctl.cmd_verify_security


def test_verify_security_fails_when_security_checks_fail(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "security_checks", lambda: [projectctl.Check("secret leakage", True, "clean"), projectctl.Check("turnstile", False, "bad")])
    args = projectctl.build_parser().parse_args(["verify-security"])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_verify_security_green_only_when_all_pass(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "security_checks", lambda: [projectctl.Check("secret scan", True, "clean"), projectctl.Check("abuse controls", True, "ok")])
    args = projectctl.build_parser().parse_args(["verify-security"])
    assert args.handler(args) == 0
    assert "FAIL" not in capsys.readouterr().out


def test_auth_checks_structure(monkeypatch) -> None:
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result(stdout="10 passed\n"))
    names = {check.name.lower() for check in projectctl.auth_checks()}
    assert any("boundary" in name or "schema" in name for name in names)
    assert any("route" in name for name in names)
    assert any("e2e" in name for name in names)


def test_security_checks_structure(monkeypatch) -> None:
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result(stdout="45 passed\n"))
    names = {check.name.lower() for check in projectctl.security_checks()}
    assert any("secret" in name for name in names)
    assert any("turnstile" in name for name in names)
    assert any("origin" in name or "proxy" in name for name in names)
    assert any("impersonat" in name for name in names)
    assert any("deletion" in name for name in names)


def test_parity_container_checks_worker_and_private_topology() -> None:
    containers = _parity_containers()
    assert all(check.ok for check in projectctl.parity_container_checks(containers, 18080))
    mismatch = _parity_containers()
    mismatch["worker"]["Image"] = "other"
    assert not next(check for check in projectctl.parity_container_checks(mismatch, 18080) if check.name == "parity shared backend image").ok
    exposed = _parity_containers()
    exposed["postgres"]["HostConfig"]["PortBindings"] = {"5432/tcp": [{}]}
    assert not next(check for check in projectctl.parity_container_checks(exposed, 18080) if check.name == "parity private ports").ok
    no_json = _parity_containers()
    no_json["worker"]["Config"]["Cmd"] = ["rq", "worker", "pubg-insight"]
    assert not next(check for check in projectctl.parity_container_checks(no_json, 18080) if check.name == "parity worker JSON command").ok


def test_parity_runtime_probe_verifies_app_schema_migration_head() -> None:
    source = inspect.getsource(projectctl.parity_checks)
    assert "app.alembic_version" in source
    assert "20261106_0011" in source
    assert "20260913_0003" not in source
    assert "20260913_0002" not in source


def test_verify_data_is_materialized_and_not_stub() -> None:
    assert projectctl.build_parser().parse_args(["verify-data"]).handler is projectctl.cmd_verify_data


def test_verify_data_fails_when_data_checks_fail(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "data_checks", lambda: [projectctl.Check("frozen", True, "ok"), projectctl.Check("client", False, "bad")])
    args = projectctl.build_parser().parse_args(["verify-data"])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_verify_data_green_only_when_all_pass(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "data_checks", lambda: [projectctl.Check("frozen", True, "ok"), projectctl.Check("client", True, "ok")])
    args = projectctl.build_parser().parse_args(["verify-data"])
    assert args.handler(args) == 0
    assert "FAIL" not in capsys.readouterr().out


def test_data_checks_structure(monkeypatch) -> None:
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result())
    names = {check.name.lower() for check in projectctl.data_checks()}
    assert any("parser" in name or "frozen" in name for name in names)
    assert any("fixture" in name for name in names)
    assert any("client" in name for name in names)
    assert any("rate" in name for name in names)
    assert any("normalizer" in name for name in names)
    assert any("schema" in name or "model" in name for name in names)


def test_data_checks_accept_current_frozen_phase1_versions(monkeypatch) -> None:
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result())
    frozen = next(check for check in projectctl.data_checks() if check.name == "frozen parser semantics")
    assert frozen.ok is True


def test_verify_ingestion_is_materialized_and_not_stub() -> None:
    assert projectctl.build_parser().parse_args(["verify-ingestion"]).handler is projectctl.cmd_verify_ingestion


def test_verify_ingestion_fails_when_ingestion_checks_fail(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "ingestion_checks", lambda: [projectctl.Check("migration", True, "ok"), projectctl.Check("rq", False, "bad")])
    args = projectctl.build_parser().parse_args(["verify-ingestion"])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_verify_ingestion_green_only_when_all_pass(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "ingestion_checks", lambda: [projectctl.Check("migration", True, "ok"), projectctl.Check("rq", True, "ok")])
    args = projectctl.build_parser().parse_args(["verify-ingestion"])
    assert args.handler(args) == 0
    assert "FAIL" not in capsys.readouterr().out


def test_ingestion_checks_structure(monkeypatch) -> None:
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result())
    names = {check.name.lower() for check in projectctl.ingestion_checks()}
    assert any("migration" in name or "schema" in name for name in names)
    assert any("pipeline" in name or "persistence" in name for name in names)
    assert any("idempotent" in name or "replay" in name for name in names)
    assert any("rq" in name or "queue" in name for name in names)


def test_verify_vertical_slice_is_materialized_and_not_stub() -> None:
    assert projectctl.build_parser().parse_args(["verify-vertical-slice"]).handler is projectctl.cmd_verify_vertical_slice


def test_verify_vertical_slice_fails_when_checks_fail(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "vertical_slice_checks", lambda: [projectctl.Check("contract", True, "ok"), projectctl.Check("browser", False, "bad")])
    args = projectctl.build_parser().parse_args(["verify-vertical-slice"])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_verify_vertical_slice_green_only_when_all_pass(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "vertical_slice_checks", lambda: [projectctl.Check("contract", True, "ok"), projectctl.Check("browser", True, "ok")])
    args = projectctl.build_parser().parse_args(["verify-vertical-slice"])
    assert args.handler(args) == 0
    assert "FAIL" not in capsys.readouterr().out


def test_vertical_slice_checks_structure(monkeypatch) -> None:
    monkeypatch.setattr(projectctl, "contract_checks", lambda: [projectctl.Check("generated contract", True, "ok")])
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result())
    names = {check.name.lower() for check in projectctl.vertical_slice_checks()}
    assert any("contract" in name for name in names)
    assert any("product" in name and "ui" in name for name in names)
    assert any("backend" in name for name in names)
    assert any("browser" in name or "e2e" in name for name in names)


def test_ingestion_checks_require_current_app_schema_head(monkeypatch) -> None:
    calls: list[tuple[str, ...]] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        calls.append(tuple(args))
        return _result()

    monkeypatch.setattr(projectctl, "run", fake_run)
    projectctl.ingestion_checks()
    probe = next(call[-1] for call in calls if "app.alembic_version" in str(call[-1]))
    assert "20261106_0011" in str(probe)
    assert "20260913_0003" not in str(probe)
    assert "20260913_0002" not in str(probe)


def test_verify_core_features_is_materialized_and_not_stub() -> None:
    args = projectctl.build_parser().parse_args(["verify-core-features"])
    assert args.handler is projectctl.cmd_verify_core_features
    assert args.handler is not projectctl.cmd_phase_gate


def test_verify_core_features_fails_when_checks_fail(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "core_feature_checks", lambda: [projectctl.Check("account", True, "ok"), projectctl.Check("browser", False, "bad")])
    args = projectctl.build_parser().parse_args(["verify-core-features"])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_verify_core_features_green_only_when_all_pass(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "core_feature_checks", lambda: [projectctl.Check("account", True, "ok"), projectctl.Check("browser", True, "ok")])
    args = projectctl.build_parser().parse_args(["verify-core-features"])
    assert args.handler(args) == 0
    assert "FAIL" not in capsys.readouterr().out


def test_core_feature_checks_structure(monkeypatch) -> None:
    monkeypatch.setattr(projectctl, "contract_checks", lambda: [projectctl.Check("contract", True, "ok")])
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result())
    names = {check.name.lower() for check in projectctl.core_feature_checks()}
    assert any("account" in name or "persistence" in name for name in names)
    assert any("jwt" in name or "security" in name or "auth" in name for name in names)
    assert any("ui" in name or "state" in name for name in names)
    assert any("browser" in name or "e2e" in name for name in names)


def test_verify_detailed_statistics_is_materialized_and_not_stub() -> None:
    args = projectctl.build_parser().parse_args(["verify-detailed-statistics"])
    assert args.handler is projectctl.cmd_verify_detailed_statistics
    assert args.handler is not projectctl.cmd_phase_gate


def test_verify_detailed_statistics_fails_when_any_required_check_fails(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "detailed_statistics_checks", lambda: [projectctl.Check("contract", True, "ok"), projectctl.Check("phase 7 browser e2e", False, "bad")])
    args = projectctl.build_parser().parse_args(["verify-detailed-statistics"])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_verify_detailed_statistics_green_only_when_all_required_checks_pass(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "detailed_statistics_checks", lambda: [projectctl.Check("contract", True, "ok"), projectctl.Check("phase 7 browser e2e", True, "ok")])
    args = projectctl.build_parser().parse_args(["verify-detailed-statistics"])
    assert args.handler(args) == 0
    assert "FAIL" not in capsys.readouterr().out


def test_detailed_statistics_checks_cover_frozen_phase7_gate_families(monkeypatch) -> None:
    monkeypatch.setattr(projectctl, "contract_checks", lambda: [projectctl.Check("generated api contract drift", True, "ok")])
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result())
    names = {check.name.lower() for check in projectctl.detailed_statistics_checks()}
    assert any("contract" in name for name in names)
    assert any("dense" in name or "comparison product" in name for name in names)
    assert any("saved" in name and "backend" in name for name in names)
    assert any("browser" in name or "e2e" in name for name in names)
    assert any("visual" in name for name in names)


def test_detailed_statistics_gate_has_no_hidden_mutating_or_live_network_setup(monkeypatch) -> None:
    calls: list[tuple[str, ...]] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        calls.append(tuple(args))
        return _result()

    monkeypatch.setattr(projectctl, "contract_checks", lambda: [projectctl.Check("contract", True, "ok")])
    monkeypatch.setattr(projectctl, "run", fake_run)
    projectctl.detailed_statistics_checks()
    flattened = "\n".join(" ".join(call) for call in calls).lower()
    for forbidden in ("docker", "compose up", "alembic downgrade", "alembic upgrade", "--update-snapshots", "pubg_api_key", "api.pubg.com"):
        assert forbidden not in flattened


def test_verify_hardening_fails_on_red_checks(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "hardening_checks", lambda: [projectctl.Check("web typecheck", True, "ok"), projectctl.Check("phase 8 browser e2e", False, "bad")])
    args = projectctl.build_parser().parse_args(["verify-hardening"])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_verify_hardening_green_only_when_all_required_checks_pass(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "hardening_checks", lambda: [projectctl.Check("web typecheck", True, "ok"), projectctl.Check("phase 8 browser e2e", True, "ok")])
    args = projectctl.build_parser().parse_args(["verify-hardening"])
    assert args.handler(args) == 0
    assert "FAIL" not in capsys.readouterr().out


def test_hardening_checks_cover_frozen_phase8_gate_families(monkeypatch) -> None:
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result(stdout="32 passed\n"))
    names = {check.name.lower() for check in projectctl.hardening_checks()}
    assert any("typecheck" in name for name in names)
    assert any("vitest" in name or "hardening" in name for name in names)
    assert any("browser" in name or "e2e" in name for name in names)
    assert any("visual" in name for name in names)
    assert any("vitals" in name or "performance" in name for name in names)


def test_hardening_gate_runs_frozen_phase8_specs_without_duplicate_phase8_server_startup(monkeypatch) -> None:
    calls: list[tuple[str, ...]] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        calls.append(tuple(args))
        return _result(stdout="32 passed\n")

    monkeypatch.setattr(projectctl, "run", fake_run)
    projectctl.hardening_checks()
    flattened = "\n".join(" ".join(call) for call in calls)
    for required in (
        "tests/product/responsive-reflow-hardening.test.tsx",
        "tests/product/a11y-hardening.test.tsx",
        "tests/product/motion-hardening.test.tsx",
        "tests/phase8-e2e/responsive-reflow.spec.ts",
        "tests/phase8-e2e/keyboard-a11y.spec.ts",
        "tests/phase8-e2e/web-vitals.spec.ts",
    ):
        assert required in flattened
    phase8 = [call for call in calls if "playwright" in call and "playwright.phase8.config.ts" in call]
    assert len(phase8) == 1


def test_hardening_gate_has_no_hidden_mutating_or_live_network_setup(monkeypatch) -> None:
    calls: list[tuple[str, ...]] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        calls.append(tuple(args))
        return _result(stdout="32 passed\n")

    monkeypatch.setattr(projectctl, "run", fake_run)
    projectctl.hardening_checks()
    flattened = "\n".join(" ".join(call) for call in calls).lower()
    for forbidden in ("docker", "compose up", "alembic downgrade", "alembic upgrade", "--update-snapshots", "pubg_api_key", "api.pubg.com"):
        assert forbidden not in flattened


def test_verify_security_ops_is_materialized_and_not_stub() -> None:
    args = projectctl.build_parser().parse_args(["verify-security-ops"])
    assert args.handler is projectctl.cmd_verify_security_ops
    assert args.handler is not projectctl.cmd_phase_gate


def test_verify_security_ops_fails_when_any_required_check_fails(monkeypatch, capsys) -> None:
    monkeypatch.setattr(projectctl, "security_ops_checks", lambda: [projectctl.Check("security abuse", True, "ok"), projectctl.Check("edge", False, "bad")])
    args = projectctl.build_parser().parse_args(["verify-security-ops"])
    assert args.handler(args) == 1
    assert "FAIL" in capsys.readouterr().out


def test_security_ops_checks_report_missing_trivy_as_blocked(monkeypatch) -> None:
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result(stdout="9 passed\n"))
    monkeypatch.setattr(projectctl.shutil, "which", lambda name: None if name == "trivy" else name)
    monkeypatch.delenv("USERPROFILE", raising=False)
    checks = projectctl.security_ops_checks()
    scanner = next(check for check in checks if "trivy" in check.name)
    assert scanner.ok is False
    assert "BLOCKED" in scanner.detail


def test_trivy_discovery_uses_winget_link_when_bridge_path_is_sanitized(monkeypatch, tmp_path) -> None:
    link = tmp_path / "AppData/Local/Microsoft/WinGet/Links/trivy.exe"
    link.parent.mkdir(parents=True)
    link.write_bytes(b"trivy")
    monkeypatch.setattr(projectctl.shutil, "which", lambda _name: None)
    monkeypatch.setenv("USERPROFILE", str(tmp_path))
    assert projectctl._find_trivy_executable() == str(link)


def test_trivy_runtime_image_check_uses_json_exact_policy(monkeypatch) -> None:
    report = {
        "ArtifactID": "sha256:test-runtime-image",
        "Results": [
            {
                "Target": "pubg-insight-web:dev (debian 12.15)",
                "Class": "os-pkgs",
                "Vulnerabilities": [
                    {
                        "VulnerabilityID": "CVE-2099-0001",
                        "PkgName": "base-package",
                        "InstalledVersion": "1.0",
                        "FixedVersion": "",
                        "Severity": "HIGH",
                        "Status": "affected",
                    }
                ],
            }
        ],
    }
    exception = {
        "image": "pubg-insight-web:dev",
        "artifact_id": "sha256:test-runtime-image",
        "class": "os-pkgs",
        "target": "pubg-insight-web:dev (debian 12.15)",
        "vulnerability_id": "CVE-2099-0001",
        "installed_version": "1.0",
        "fixed_version": "",
        "severity": "HIGH",
        "status": "affected",
        "packages": ["base-package"],
        "disposition": "security-exception-unfixed-base-os",
        "reason": "reviewed exact base image exception",
        "evidence": "test evidence",
    }
    calls: list[tuple[str, ...]] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        calls.append(tuple(args))
        return _result(stdout=json.dumps(report))

    monkeypatch.setattr(projectctl, "run", fake_run)
    check = projectctl._trivy_runtime_image_check("/tools/trivy", "pubg-insight-web:dev", "trivy web runtime image scan", [exception])
    assert check.ok is True
    assert "reviewed=1" in check.detail
    assert "--quiet" in calls[0]
    assert "--format" in calls[0]
    assert "json" in calls[0]
    assert "--exit-code" not in calls[0]


def test_security_ops_checks_cover_frozen_security_families(monkeypatch) -> None:
    monkeypatch.setattr(projectctl, "run", lambda *args, **_kwargs: _result(stdout="9 passed\n"))
    monkeypatch.setattr(projectctl, "_find_trivy_executable", lambda: "/tools/trivy")
    monkeypatch.setattr(projectctl, "_trivy_runtime_image_check", lambda *args, **kwargs: projectctl.Check(str(args[2]), True, "ok"))
    checks = projectctl.security_ops_checks()
    names = {check.name.lower() for check in checks}
    assert any("security" in name and ("abuse" in name or "backend" in name) for name in names)
    assert any("edge" in name or "container" in name or "apache" in name for name in names)
    assert any("trivy" in name for name in names)
    assert any("secret" in name or "config" in name for name in names)


def test_security_ops_scans_runtime_images_selected_by_explicit_local_tag(monkeypatch) -> None:
    scanned: list[str] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        return _result(stdout="9 passed\n")

    def fake_runtime_scan(_trivy: str, image_name: str, check_name: str, _exceptions):
        scanned.append(image_name)
        return projectctl.Check(check_name, True, "ok")

    monkeypatch.setenv("PUBG_INSIGHT_IMAGE_TAG", "p9-candidate-local")
    monkeypatch.setattr(projectctl, "run", fake_run)
    monkeypatch.setattr(projectctl, "_find_trivy_executable", lambda: "/tools/trivy")
    monkeypatch.setattr(projectctl, "_trivy_runtime_image_check", fake_runtime_scan)

    projectctl.security_ops_checks()

    assert scanned == [
        "pubg-insight-web:p9-candidate-local",
        "pubg-insight-backend:p9-candidate-local",
    ]


def test_security_ops_blocks_missing_local_runtime_image_before_trivy(monkeypatch) -> None:
    scanned: list[str] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        if args[:3] == ("docker", "image", "inspect"):
            return _result(returncode=1, stdout="")
        return _result(stdout="9 passed\n")

    def fake_runtime_scan(_trivy: str, image_name: str, check_name: str, _exceptions):
        scanned.append(image_name)
        return projectctl.Check(check_name, True, "unexpected")

    monkeypatch.setattr(projectctl, "run", fake_run)
    monkeypatch.setattr(projectctl, "_find_trivy_executable", lambda: "/tools/trivy")
    monkeypatch.setattr(projectctl, "_trivy_runtime_image_check", fake_runtime_scan)

    checks = projectctl.security_ops_checks()
    blocked = [check for check in checks if "runtime image scan" in check.name]

    assert scanned == []
    assert len(blocked) == 2
    assert all(check.ok is False and "BLOCKED" in check.detail for check in blocked)


def test_security_ops_gate_has_no_hidden_setup_reset_or_live_pubg(monkeypatch) -> None:
    calls: list[tuple[str, ...]] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        calls.append(tuple(args))
        return _result(stdout="9 passed\n")

    monkeypatch.setattr(projectctl, "run", fake_run)
    monkeypatch.setattr(projectctl, "_find_trivy_executable", lambda: "/tools/trivy")
    monkeypatch.setattr(projectctl, "_trivy_runtime_image_check", lambda *args, **kwargs: projectctl.Check(str(args[2]), True, "ok"))
    projectctl.security_ops_checks()
    flattened = "\n".join(" ".join(call) for call in calls).lower()
    for forbidden in ("compose", "docker build", "docker pull", "alembic downgrade", "alembic upgrade", "--update-snapshots", "api.pubg.com", "curl", "wget"):
        assert forbidden not in flattened


def test_verify_backup_restore_is_materialized_and_requires_explicit_proof() -> None:
    args = projectctl.build_parser().parse_args(["verify-backup-restore", "--proof", "proof.json"])
    assert args.handler is projectctl.cmd_verify_backup_restore
    assert args.handler is not projectctl.cmd_phase_gate
    assert args.proof == "proof.json"


def test_backup_restore_gate_has_no_hidden_dump_restore_or_docker(monkeypatch, tmp_path) -> None:
    proof = tmp_path / "proof.json"
    proof.write_text("{}", encoding="utf-8")
    calls: list[tuple[str, ...]] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        calls.append(tuple(args))
        return _result(stdout="")

    monkeypatch.setattr(projectctl, "run", fake_run)
    projectctl.backup_restore_checks(proof)
    flattened = "\n".join(" ".join(call) for call in calls).lower()
    for forbidden in ("pg_dump", "pg_restore", "createdb", "dropdb", "docker compose", "compose up", "alembic downgrade"):
        assert forbidden not in flattened


def test_backup_restore_gate_fails_missing_or_invalid_proof(tmp_path) -> None:
    missing = projectctl.backup_restore_checks(tmp_path / "missing-proof.json")
    assert any(not check.ok for check in missing)
    invalid = tmp_path / "invalid-proof.json"
    invalid.write_text('{"status":"success"}', encoding="utf-8")
    assert any(not check.ok for check in projectctl.backup_restore_checks(invalid))


def test_verify_observability_is_materialized_and_not_stub() -> None:
    args = projectctl.build_parser().parse_args(["verify-observability"])
    assert hasattr(projectctl, "cmd_verify_observability")
    assert hasattr(projectctl, "observability_checks")
    assert args.handler is projectctl.cmd_verify_observability
    assert args.handler is not projectctl.cmd_phase_gate


def test_observability_gate_covers_backend_and_web_redaction(monkeypatch) -> None:
    assert hasattr(projectctl, "observability_checks")
    calls: list[tuple[str, ...]] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        calls.append(tuple(args))
        return _result(stdout="8 passed\n")

    monkeypatch.setattr(projectctl, "run", fake_run)
    checks = projectctl.observability_checks()
    names = {check.name.lower() for check in checks}
    flattened = "\n".join(" ".join(call) for call in calls)
    assert any("backend" in name or "api" in name for name in names)
    assert any("web" in name or "auth" in name for name in names)
    assert "backend/tests/test_observability.py" in flattened
    assert "tests/auth/security-events-redaction.test.ts" in flattened


def test_observability_gate_has_no_hidden_setup_or_live_network(monkeypatch) -> None:
    assert hasattr(projectctl, "observability_checks")
    calls: list[tuple[str, ...]] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        calls.append(tuple(args))
        return _result(stdout="8 passed\n")

    monkeypatch.setattr(projectctl, "run", fake_run)
    projectctl.observability_checks()
    flattened = "\n".join(" ".join(call) for call in calls).lower()
    for forbidden in (
        "docker compose",
        "compose up",
        "docker build",
        "alembic downgrade",
        "alembic upgrade",
        "api.pubg.com",
        "curl",
        "wget",
    ):
        assert forbidden not in flattened


def test_verify_capacity_is_materialized_and_not_stub() -> None:
    args = projectctl.build_parser().parse_args(["verify-capacity"])
    assert hasattr(projectctl, "cmd_verify_capacity")
    assert hasattr(projectctl, "capacity_checks")
    assert args.handler is projectctl.cmd_verify_capacity
    assert args.handler is not projectctl.cmd_phase_gate


def test_capacity_gate_covers_ops_evaluator_worker_harness_and_runtime_probe(monkeypatch) -> None:
    assert hasattr(projectctl, "capacity_checks")
    calls: list[tuple[str, ...]] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        calls.append(tuple(args))
        return _result(stdout="20 passed\n")

    monkeypatch.setattr(projectctl, "run", fake_run)
    checks = projectctl.capacity_checks()
    names = {check.name.lower() for check in checks}
    flattened = "\n".join(" ".join(call) for call in calls)

    assert any("capacity" in name for name in names)
    assert any("worker" in name or "rq" in name for name in names)
    assert "tests/ops/test_capacity.py" in flattened
    assert "backend/tests/test_phase9_worker_capacity.py" in flattened
    assert "tools/ops/capacity.py" in flattened


def test_capacity_gate_has_no_hidden_setup_mutation_or_live_pubg(monkeypatch) -> None:
    assert hasattr(projectctl, "capacity_checks")
    calls: list[tuple[str, ...]] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        calls.append(tuple(args))
        return _result(stdout="20 passed\n")

    monkeypatch.setattr(projectctl, "run", fake_run)
    projectctl.capacity_checks()
    flattened = "\n".join(" ".join(call) for call in calls).lower()
    for forbidden in (
        "compose up",
        "compose build",
        "docker build",
        "docker pull",
        "alembic downgrade",
        "alembic upgrade",
        "--update-snapshots",
        "api.pubg.com",
        "curl",
        "wget",
    ):
        assert forbidden not in flattened


def test_verify_rollback_is_materialized_and_requires_explicit_proof() -> None:
    args = projectctl.build_parser().parse_args(["verify-rollback", "--proof", "proof.json"])
    assert hasattr(projectctl, "cmd_verify_rollback")
    assert hasattr(projectctl, "rollback_checks")
    assert args.handler is projectctl.cmd_verify_rollback
    assert args.handler is not projectctl.cmd_phase_gate
    assert args.proof == "proof.json"


def test_rollback_gate_runs_contract_tests_and_explicit_proof_validation(monkeypatch, tmp_path) -> None:
    assert hasattr(projectctl, "rollback_checks")
    proof = tmp_path / "rollback-proof.json"
    proof.write_text("{}", encoding="utf-8")
    calls: list[tuple[str, ...]] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        calls.append(tuple(args))
        return _result(stdout="5 passed\n")

    monkeypatch.setattr(projectctl, "run", fake_run)
    projectctl.rollback_checks(proof)
    flattened = "\n".join(" ".join(call) for call in calls)
    assert "tests/ops/test_rollback.py" in flattened


def test_rollback_gate_has_no_hidden_switch_build_migration_or_volume_mutation(monkeypatch, tmp_path) -> None:
    assert hasattr(projectctl, "rollback_checks")
    proof = tmp_path / "rollback-proof.json"
    proof.write_text("{}", encoding="utf-8")
    calls: list[tuple[str, ...]] = []

    def fake_run(*args: str, **_kwargs) -> subprocess.CompletedProcess[str]:
        calls.append(tuple(args))
        return _result(stdout="5 passed\n")

    monkeypatch.setattr(projectctl, "run", fake_run)
    projectctl.rollback_checks(proof)
    flattened = "\n".join(" ".join(call) for call in calls).lower()
    for forbidden in (
        "compose up",
        "compose down",
        "compose build",
        "docker build",
        "docker tag",
        "docker volume",
        "alembic downgrade",
        "alembic upgrade",
        "pg_restore",
        "drop database",
        "truncate ",
        "api.pubg.com",
        "curl",
        "wget",
    ):
        assert forbidden not in flattened


def test_rollback_gate_fails_missing_or_invalid_proof(tmp_path) -> None:
    assert hasattr(projectctl, "rollback_checks")
    missing = projectctl.rollback_checks(tmp_path / "missing-proof.json")
    assert any(not check.ok for check in missing)

    invalid = tmp_path / "invalid-proof.json"
    invalid.write_text('{"status":"success"}', encoding="utf-8")
    assert any(not check.ok for check in projectctl.rollback_checks(invalid))


def test_rollback_cli_resolves_repository_local_ops_module(tmp_path) -> None:
    from tools.ops.rollback import create_local_rollback_proof, write_rollback_proof

    manifest = {
        "schemas": ["app", "auth"],
        "tables": {"app.alembic_version": 1, "auth.user": 1},
        "app_alembic_head": "20260913_0003",
    }
    smoke = {
        "health": True,
        "readiness": True,
        "jwks": True,
        "product": True,
        "worker": True,
        "postgres": True,
        "redis": True,
        "parity": True,
    }
    proof = create_local_rollback_proof(
        known_good_images={
            "web": {"tag": "pubg-insight-web:p8-known-good-local", "digest": "sha256:" + "3" * 64},
            "backend": {"tag": "pubg-insight-backend:p8-known-good-local", "digest": "sha256:" + "b" * 64},
        },
        candidate_images={
            "web": {"tag": "pubg-insight-web:p9-candidate-local", "digest": "sha256:" + "5" * 64},
            "backend": {"tag": "pubg-insight-backend:p9-candidate-local", "digest": "sha256:" + "c" * 64},
        },
        before_manifest=manifest,
        candidate_manifest=manifest,
        restored_manifest=manifest,
        candidate_smoke=smoke,
        restored_smoke=smoke,
        same_volumes=True,
        repository_state="UNBORN",
    )
    proof_path = tmp_path / "rollback-proof.json"
    write_rollback_proof(proof_path, proof)

    result = subprocess.run(
        [
            projectctl.sys.executable,
            str(projectctl.ROOT / "tools" / "projectctl.py"),
            "verify-rollback",
            "--proof",
            str(proof_path),
        ],
        cwd=projectctl.ROOT,
        text=True,
        capture_output=True,
        check=False,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    assert "summary: 2 passed, 0 failed" in result.stdout



def test_rollback_cli_accepts_production_git_sha_proof(tmp_path) -> None:
    from tools.ops.rollback import create_production_rollback_proof

    manifest = {
        "schemas": ["app", "auth"],
        "tables": {"app.alembic_version": 1, "auth.user": 0},
        "app_alembic_head": "20260913_0003",
    }
    smoke = {
        "health": True,
        "readiness": True,
        "jwks": True,
        "product": True,
        "worker": True,
        "postgres": True,
        "redis": True,
    }
    candidate_sha = "a" * 40
    known_good_sha = "b" * 40
    proof = create_production_rollback_proof(
        candidate_git_sha=candidate_sha,
        known_good_git_sha=known_good_sha,
        candidate_images={
            "web": {
                "tag": f"pubg-insight-web:{candidate_sha}",
                "digest": "sha256:" + "1" * 64,
            },
            "backend": {
                "tag": f"pubg-insight-backend:{candidate_sha}",
                "digest": "sha256:" + "2" * 64,
            },
        },
        known_good_images={
            "web": {
                "tag": f"pubg-insight-web:{known_good_sha}",
                "digest": "sha256:" + "3" * 64,
            },
            "backend": {
                "tag": f"pubg-insight-backend:{known_good_sha}",
                "digest": "sha256:" + "4" * 64,
            },
        },
        before_manifest=manifest,
        known_good_manifest=manifest,
        restored_manifest=manifest,
        known_good_smoke=smoke,
        restored_smoke=smoke,
        same_volumes=True,
        actions=[
            "docker compose up -d --no-deps web api worker",
            "docker compose up -d --no-deps web api worker",
        ],
    )
    proof_path = tmp_path / "production-rollback-proof.json"
    proof_path.write_text(projectctl.json.dumps(proof), encoding="utf-8")

    result = subprocess.run(
        [
            projectctl.sys.executable,
            str(projectctl.ROOT / "tools" / "projectctl.py"),
            "verify-rollback",
            "--proof",
            str(proof_path),
        ],
        cwd=projectctl.ROOT,
        text=True,
        capture_output=True,
        check=False,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    assert "production Git-SHA" in result.stdout
    assert "summary: 2 passed, 0 failed" in result.stdout


def test_release_check_is_materialized_with_explicit_proof_prerequisites() -> None:
    args = projectctl.build_parser().parse_args(
        [
            "release-check",
            "--backup-proof",
            "backup-proof.json",
            "--rollback-proof",
            "rollback-proof.json",
            "--parity-image-tag",
            "p12-local-amd64",
            "--env-file",
            ".env.example",
            "--port",
            "18080",
        ]
    )

    assert hasattr(projectctl, "cmd_release_check")
    assert hasattr(projectctl, "release_check_checks")
    assert args.handler is projectctl.cmd_release_check
    assert args.handler is not projectctl.cmd_phase_gate
    assert args.backup_proof == "backup-proof.json"
    assert args.first_production_absence_proof is None
    assert args.rollback_proof == "rollback-proof.json"
    assert args.parity_image_tag == "p12-local-amd64"
    assert args.env_file == ".env.example"
    assert args.port == 18080


def test_release_check_requires_one_backup_decision_proof_and_rollback_proof() -> None:
    parser = projectctl.build_parser()

    with pytest.raises(SystemExit):
        parser.parse_args(["release-check", "--rollback-proof", "rollback-proof.json"])
    with pytest.raises(SystemExit):
        parser.parse_args(["release-check", "--backup-proof", "backup-proof.json"])
    with pytest.raises(SystemExit):
        parser.parse_args(
            [
                "release-check",
                "--backup-proof",
                "backup-proof.json",
                "--rollback-proof",
                "rollback-proof.json",
            ]
        )
    with pytest.raises(SystemExit):
        parser.parse_args(
            [
                "release-check",
                "--backup-proof",
                "backup-proof.json",
                "--first-production-absence-proof",
                "absence-proof.json",
                "--rollback-proof",
                "rollback-proof.json",
            ]
        )

    args = parser.parse_args(
        [
            "release-check",
            "--first-production-absence-proof",
            "absence-proof.json",
            "--rollback-proof",
            "rollback-proof.json",
            "--parity-image-tag",
            "p12-local-amd64",
        ]
    )
    assert args.backup_proof is None
    assert args.first_production_absence_proof == "absence-proof.json"


def test_first_production_absence_proof_is_fail_closed(tmp_path: Path) -> None:
    proof_path = tmp_path / "absence.json"
    valid = {
        "schema_version": 1,
        "created_at_utc": "2026-09-19T00:55:00Z",
        "status": "success",
        "decision": "first-production-db-absent",
        "host": "mcserver",
        "project": "pubg-insight",
        "postgres_container": "pubg-insight-postgres-1",
        "postgres_volume": "pubg-insight-postgres-data",
        "container_exists": False,
        "volume_exists": False,
        "candidate_git_sha": "a" * 40,
    }
    proof_path.write_text(json.dumps(valid), encoding="utf-8")

    checks = projectctl.first_production_absence_checks(proof_path)
    assert checks
    assert all(check.ok for check in checks)

    invalid = dict(valid)
    invalid["container_exists"] = True
    proof_path.write_text(json.dumps(invalid), encoding="utf-8")
    checks = projectctl.first_production_absence_checks(proof_path)
    assert any(not check.ok for check in checks)


def test_release_check_aggregates_frozen_phase9_and_parity_compatible_inherited_gates(monkeypatch) -> None:
    assert hasattr(projectctl, "release_check_checks")
    calls: list[str] = []

    def family(name: str):
        def fake(*_args, **_kwargs):
            calls.append(name)
            return [projectctl.Check(name, True, "ok")]

        return fake

    for name in (
        "contract_checks",
        "auth_schema_checks",
        "security_checks",
        "data_checks",
        "security_ops_checks",
        "observability_checks",
        "capacity_checks",
    ):
        monkeypatch.setattr(projectctl, name, family(name))

    received_proofs: dict[str, Path] = {}

    def fake_backup_restore(path: Path):
        received_proofs["backup"] = path
        calls.append("backup_restore_checks")
        return [projectctl.Check("backup_restore_checks", True, "ok")]

    def fake_rollback(path: Path):
        received_proofs["rollback"] = path
        calls.append("rollback_checks")
        return [projectctl.Check("rollback_checks", True, "ok")]

    def fake_parity(args):
        assert args.env_file == ".env.example"
        assert args.port == 18080
        assert args.expected_image_tag == "p12-local-amd64"
        calls.append("parity_checks")
        return [projectctl.Check("parity_checks", True, "ok")]

    monkeypatch.setattr(projectctl, "backup_restore_checks", fake_backup_restore)
    monkeypatch.setattr(projectctl, "rollback_checks", fake_rollback)
    monkeypatch.setattr(projectctl, "parity_checks", fake_parity)

    args = argparse.Namespace(
        backup_proof="backup-proof.json",
        rollback_proof="rollback-proof.json",
        parity_image_tag="p12-local-amd64",
        env_file=".env.example",
        port=18080,
    )
    checks = projectctl.release_check_checks(args)

    assert calls == [
        "contract_checks",
        "auth_schema_checks",
        "security_checks",
        "data_checks",
        "security_ops_checks",
        "backup_restore_checks",
        "observability_checks",
        "capacity_checks",
        "rollback_checks",
        "parity_checks",
    ]
    assert received_proofs == {
        "backup": Path("backup-proof.json"),
        "rollback": Path("rollback-proof.json"),
    }
    assert len(checks) == 10
    assert all(check.ok for check in checks)


def test_release_check_routes_first_production_absence_proof_without_backup_restore(monkeypatch) -> None:
    calls: list[str] = []

    safe = lambda *_args, **_kwargs: [projectctl.Check("safe", True, "ok")]
    for name in (
        "contract_checks",
        "auth_schema_checks",
        "security_checks",
        "data_checks",
        "security_ops_checks",
        "observability_checks",
        "capacity_checks",
        "rollback_checks",
        "parity_checks",
    ):
        monkeypatch.setattr(projectctl, name, safe)

    def forbidden_backup(*_args, **_kwargs):
        raise AssertionError("first-production absence mode must not validate a fabricated backup proof")

    def absence(path: Path):
        calls.append(str(path))
        return [projectctl.Check("first production absence", True, "ok")]

    monkeypatch.setattr(projectctl, "backup_restore_checks", forbidden_backup)
    monkeypatch.setattr(projectctl, "first_production_absence_checks", absence)

    checks = projectctl.release_check_checks(
        argparse.Namespace(
            backup_proof=None,
            first_production_absence_proof="absence-proof.json",
            rollback_proof="rollback-proof.json",
            parity_image_tag="p12-local-amd64",
            env_file=".env.example",
            port=18080,
        )
    )

    assert calls == ["absence-proof.json"]
    assert all(check.ok for check in checks)


def test_release_check_owns_no_hidden_setup_mutation_or_network(monkeypatch) -> None:
    assert hasattr(projectctl, "release_check_checks")

    def forbidden_run(*args: str, **_kwargs):
        raise AssertionError(f"release-check must not directly run setup command: {args}")

    monkeypatch.setattr(projectctl, "run", forbidden_run)
    safe = lambda *_args, **_kwargs: [projectctl.Check("safe", True, "ok")]
    for name in (
        "contract_checks",
        "auth_schema_checks",
        "security_checks",
        "data_checks",
        "security_ops_checks",
        "backup_restore_checks",
        "observability_checks",
        "capacity_checks",
        "rollback_checks",
        "parity_checks",
    ):
        monkeypatch.setattr(projectctl, name, safe)

    checks = projectctl.release_check_checks(
        argparse.Namespace(
            backup_proof="backup-proof.json",
            rollback_proof="rollback-proof.json",
            parity_image_tag="p12-local-amd64",
            env_file=".env.example",
            port=18080,
        )
    )
    assert checks
    assert all(check.ok for check in checks)


def test_release_check_fails_closed_when_any_child_gate_fails(monkeypatch) -> None:
    assert hasattr(projectctl, "cmd_release_check")

    monkeypatch.setattr(
        projectctl,
        "release_check_checks",
        lambda _args: [
            projectctl.Check("green", True, "ok"),
            projectctl.Check("blocked prerequisite", False, "BLOCKED: explicit prerequisite missing"),
        ],
    )
    result = projectctl.cmd_release_check(
        argparse.Namespace(
            backup_proof="backup-proof.json",
            rollback_proof="rollback-proof.json",
            parity_image_tag="p12-local-amd64",
            env_file=".env.example",
            port=18080,
        )
    )
    assert result == 1
