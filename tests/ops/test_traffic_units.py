from __future__ import annotations

import re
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
    assert "ExecStart=/opt/pubg-insight/infra/ops/pubg-traffic-publish.sh" in text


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
