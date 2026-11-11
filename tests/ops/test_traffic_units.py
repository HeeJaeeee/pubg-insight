from __future__ import annotations

import os
import re
import shutil
import stat
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OPS = ROOT / "infra" / "ops"
SCRIPT = OPS / "pubg-traffic-publish.sh"
SERVICE = OPS / "pubg-traffic.service"
TIMER = OPS / "pubg-traffic.timer"


def _text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def test_unit_files_exist_and_are_lf() -> None:
    for path in (SCRIPT, SERVICE, TIMER, OPS / "traffic_summary.py"):
        assert path.is_file(), f"{path.name} missing"
        assert b"\r" not in path.read_bytes(), f"{path.name} contains CR"


def test_no_password_on_any_command_line() -> None:
    commands = [ln for ln in _text(SCRIPT).splitlines() if re.search(r"\b(docker|redis-cli)\b", ln) and not ln.lstrip().startswith("#")]
    assert commands, "publisher must call docker/redis-cli"
    for line in commands:
        assert "REDISCLI_AUTH=" not in line
        assert not re.search(r"\s-a\s", line)
        assert "REDIS_PASSWORD" not in line
    assert re.search(r"-e REDISCLI_AUTH(?![=\w])", _text(SCRIPT)), "docker exec must pass the variable by name only"
    assert not re.search(r"\becho\b[^\n]*REDIS", _text(SCRIPT))


def test_publisher_uses_setex_with_stdin() -> None:
    assert "redis-cli -x SETEX traffic:summary 1800" in _text(SCRIPT)
    assert "traffic_summary.py" in _text(SCRIPT)
    assert "set -euo pipefail" in _text(SCRIPT)


def test_service_loads_env_file_and_is_oneshot() -> None:
    text = _text(SERVICE)
    assert "Type=oneshot" in text
    assert "EnvironmentFile=/etc/pubg-insight/production.env" in text
    assert "ExecStart=/bin/bash /opt/pubg-insight/infra/ops/pubg-traffic-publish.sh" in text


def test_timer_runs_every_five_minutes_without_catch_up() -> None:
    text = _text(TIMER)
    assert "OnCalendar=*:0/5" in text
    assert "Persistent=false" in text
    assert "WantedBy=timers.target" in text


def test_git_archive_has_no_cr_in_infra_ops() -> None:
    archive = subprocess.run(["git", "archive", "HEAD", "infra/ops"], cwd=ROOT, check=True, capture_output=True).stdout
    assert archive, "infra/ops must be committed"
    members = subprocess.run(["tar", "-xO"], input=archive, check=True, capture_output=True).stdout
    assert b"\r" not in members


def _stub(path: Path, body: str) -> None:
    path.write_text("#!/bin/sh\n" + body, encoding="utf-8", newline="\n")
    path.chmod(path.stat().st_mode | stat.S_IEXEC)


def _run_publisher(tmp_path: Path, python_body: str) -> tuple[int, str]:
    bash = shutil.which("bash")
    assert bash, "bash is required for the publisher behaviour test"
    log = tmp_path / "docker-called"
    _stub(tmp_path / "python3", python_body)
    _stub(tmp_path / "docker", f'cat > /dev/null; echo called >> "{log.as_posix()}"\n')
    env = {**os.environ, "PATH": f"{tmp_path.as_posix()}{os.pathsep}{os.environ['PATH']}", "REDIS_PASSWORD": "x"}
    result = subprocess.run([bash, SCRIPT.as_posix()], env=env, capture_output=True, text=True)
    return result.returncode, log.read_text() if log.exists() else ""


def test_failed_or_empty_aggregation_never_overwrites_redis(tmp_path) -> None:
    code, called = _run_publisher(tmp_path, "exit 1\n")
    assert code != 0 and called == ""
    code, called = _run_publisher(tmp_path, "exit 0\n")  # prints nothing
    assert code != 0 and called == ""


def test_good_aggregation_is_published(tmp_path) -> None:
    code, called = _run_publisher(tmp_path, "echo '{\"generated_at\": 1}'\n")
    assert code == 0 and called.strip() == "called"
