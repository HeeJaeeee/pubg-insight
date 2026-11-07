from __future__ import annotations

import importlib.util
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


def render(overlay: str) -> dict:
    source = (ROOT / overlay).read_text(encoding="utf-8")
    required = re.findall(r"\$\{([A-Z_]+):\?", source)
    env = {**os.environ, **{key: f"placeholder-{key.lower()}" for key in required}}
    env.update(PUBG_INSIGHT_IMAGE_TAG="candidate", POSTGRES_PASSWORD="test-password", REDIS_PASSWORD="test-password")
    result = subprocess.run(
        ["docker", "compose", "--env-file", ".env.example", "-f", "infra/compose.yaml", "-f", overlay, "config", "--format", "json"],
        cwd=ROOT, env=env, capture_output=True, text=True, encoding="utf-8", check=False,
    )
    assert result.returncode == 0, result.stderr
    return json.loads(result.stdout)


@pytest.mark.parametrize("overlay", ["infra/compose.production.yaml", "infra/compose.parity.yaml"])
def test_rendered_workers_separate_metered_and_match_queues(overlay):
    services = render(overlay)["services"]
    assert "worker-metered" in services
    for name, queues in (("worker", {"pubg-insight", "pubg-insight-backfill"}), ("worker-metered", {"pubg-insight-metered"})):
        worker = services[name]
        assert worker.get("scale", 1) == (2 if name == "worker" and overlay.endswith("production.yaml") else 1)
        assert worker["image"] == services["api"]["image"]
        command = worker["command"]
        assert set(command) & {"pubg-insight", "pubg-insight-backfill", "pubg-insight-metered"} == queues
        assert "--with-scheduler" in command
        assert command[command.index("--serializer") + 1] == "json"
        assert worker["healthcheck"]["test"][0] == "CMD"
        assert worker["environment"]["PUBG_RATE_LIMIT_PER_MINUTE"] == services["api"]["environment"]["PUBG_RATE_LIMIT_PER_MINUTE"]


def test_parity_gate_rejects_missing_metered_worker():
    spec = importlib.util.spec_from_file_location("worker_projectctl", ROOT / "tools/projectctl.py")
    module = importlib.util.module_from_spec(spec)
    import sys
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    checks = module.parity_container_checks({}, 18080)
    check = next((c for c in checks if c.name == "parity worker-metered runtime"), None)
    assert check is not None and not check.ok


@pytest.mark.parametrize("missing", [False, True])
def test_activate_requires_both_workers_and_rollback_keeps_both_queue_consumers(tmp_path, missing):
    source = (ROOT / "infra/release/backend-release.sh").read_text(encoding="utf-8")
    activate = source[source.index("activate() {"):source.index("\necho '===PRECHECK==='")]
    rollback = source[source.index("rollback() {"):source.index("\necho '===ACTIVATE==='")]
    # Execute the real release functions with controlled Docker/health boundaries.
    script = '''
set -euo pipefail
COMPOSE=(docker compose)
PREV=previous
HEAD=20261106_0011
sudo() {
  printf '%s\\n' "$*" >> "$CALLS"
  case "$*" in
    *'compose up '*) printf '%s' "$PUBG_INSIGHT_IMAGE_TAG" > "$TAG"; return 0 ;;
    *'compose ps -q worker-metered'*) test -n "${PUBG_INSIGHT_IMAGE_TAG:-}" || return 17; [ "$MISSING" = 0 ] && echo metered-id; return 0 ;;
    *'compose ps -q worker'*) test -n "${PUBG_INSIGHT_IMAGE_TAG:-}" || return 17; echo match-id; echo match-id-2; return 0 ;;
    *'inspect '*'.Config.Image'*) printf 'pubg-insight-backend:%s\\n' "$(cat "$TAG")"; return 0 ;;
    *) return 0 ;;
  esac
}
wait_healthy() { printf 'health %s\\n' "$1" >> "$CALLS"; return 0; }
'''+activate+'\n'+rollback+'\nactivate candidate || exit 9\nrollback\n'
    path = tmp_path / "probe.sh"
    path.write_text(script, encoding="utf-8", newline="\n")
    calls = tmp_path / "calls.txt"
    env = {**os.environ, "CALLS": str(calls), "TAG": str(tmp_path / "tag"), "MISSING": str(int(missing))}
    git_bash = Path("C:/Program Files/Git/bin/bash.exe")
    bash = str(git_bash) if git_bash.is_file() else shutil.which("bash")
    assert bash is not None, "Bash is required for release-script execution tests"
    result = subprocess.run([bash, str(path)], env=env, capture_output=True, text=True, check=False)
    assert result.returncode == (9 if missing else 1), result.stdout + result.stderr
    log = calls.read_text(encoding="utf-8")
    assert "api worker worker-metered" in log
    if not missing:
        assert log.count("api worker worker-metered") == 2
        assert "health match-id" in log and "health match-id-2" in log and "health metered-id" in log


@pytest.mark.parametrize("unit,service,module", [("archive", "worker-metered", "pubg_insight.archive.sweep"), ("patchnotes", "worker", "pubg_insight.patchnotes.sync")])
def test_timers_resolve_worker_service_instead_of_container_ordinal(unit, service, module):
    text = (ROOT / f"infra/systemd/pubg-insight-{unit}.service").read_text(encoding="utf-8")
    assert "WorkingDirectory=/opt/pubg-insight" in text
    assert "compose --env-file /etc/pubg-insight/production.env" in text
    assert f"exec -T {service} /app/.venv/bin/python -m {module}" in text
    assert "-worker-1" not in text and "-worker-metered-1" not in text
