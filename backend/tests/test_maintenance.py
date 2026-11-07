"""Maintenance mode (ADR 0011): flag parsing shared with the web proxy, TTL rules, fail-open, the API guard."""
from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pubg_insight.api import app as app_module
from pubg_insight.api.dependencies import get_current_principal
from pubg_insight.authz.jwt import AuthPrincipal
from pubg_insight.serving import maintenance

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = json.loads((ROOT / "tests/fixtures/maintenance_flag.json").read_text(encoding="utf-8"))


class FakeRedis:
    def __init__(self) -> None:
        self.data: dict[str, tuple[str, int | None]] = {}

    def get(self, key):
        item = self.data.get(key)
        return item[0] if item else None

    def set(self, key, value, ex=None):
        self.data[key] = (value, ex)

    def delete(self, key):
        self.data.pop(key, None)

    def ttl(self, key):
        item = self.data.get(key)
        return item[1] if item and item[1] is not None else -2


@pytest.fixture(autouse=True)
def isolated(monkeypatch):
    monkeypatch.setattr(maintenance, "_client", None)
    maintenance.invalidate_cache()
    yield
    maintenance.invalidate_cache()
    app_module.app.dependency_overrides.clear()


@pytest.mark.parametrize("case", FIXTURE, ids=[c["name"] for c in FIXTURE])
def test_flag_parser_matches_shared_fixture(case):
    state = maintenance.parse_state(case["raw"])
    assert (state is not None) == case["enabled"]
    if state is not None:
        assert state.message == case["message"] and state.until == case["until"]


def test_redis_errors_read_as_off():
    class Broken:
        def get(self, key):
            raise ConnectionError("down")

    assert maintenance.read_state(Broken()) is None


def test_ttl_is_clamped_and_follows_end_time():
    now = datetime(2026, 11, 7, 10, 0, tzinfo=UTC)
    assert maintenance.clamp_ttl(None, None, now) == maintenance.DEFAULT_TTL_SECONDS
    assert maintenance.clamp_ttl(10, None, now) == 60
    assert maintenance.clamp_ttl(99 * 3600, None, now) == maintenance.MAX_TTL_SECONDS
    assert maintenance.clamp_ttl(None, (now + timedelta(hours=1)).isoformat(), now) == 3600 + 900
    assert maintenance.seconds_until("garbage") is None


def test_write_then_clear_round_trip():
    fake = FakeRedis()
    state, ttl = maintenance.write_state("work", None, "admin-1", client=fake)
    assert ttl == maintenance.DEFAULT_TTL_SECONDS and fake.data[maintenance.KEY][1] == ttl
    assert maintenance.read_state(fake) == state
    maintenance.clear_state(fake)
    assert maintenance.read_state(fake) is None


def _client(monkeypatch, *, on: bool, admin: bool = False, verdict: str | None = None):
    state = maintenance.MaintenanceState(True, "Back soon", "2026-11-08T03:00:00Z", None, None) if on else None
    monkeypatch.setattr(maintenance, "current_state", lambda: state)
    if verdict is not None or admin:
        monkeypatch.setattr(app_module, "_bearer_verdict", lambda authorization: verdict or "admin")
    return TestClient(app_module.app, raise_server_exceptions=False)


def test_guard_is_inert_when_off(monkeypatch):
    assert _client(monkeypatch, on=False).get("/api/v1/no-such-route").status_code == 404


def test_guard_blocks_api_for_everyone_but_admins(monkeypatch):
    response = _client(monkeypatch, on=True).get("/api/v1/no-such-route")
    assert response.status_code == 503
    assert response.headers["Cache-Control"] == "no-store" and int(response.headers["Retry-After"]) >= 30
    body = response.json()["detail"]
    assert body["code"] == "MAINTENANCE_MODE" and body["message"] == "Back soon" and body["until"] == "2026-11-08T03:00:00Z"
    assert _client(monkeypatch, on=True, admin=True).get("/api/v1/no-such-route").status_code == 404


def test_guard_keeps_health_and_public_status_open(monkeypatch):
    client = _client(monkeypatch, on=True)
    assert client.get("/health/live").status_code == 200
    status = client.get("/api/v1/maintenance")
    assert status.status_code == 200 and status.json() == {"enabled": True, "message": "Back soon", "until": "2026-11-08T03:00:00Z"}
    assert client.put("/api/v1/maintenance", json={}).status_code == 503  # only GET/HEAD are exempt


def test_admin_endpoints_need_admin_claims_and_write_redis(monkeypatch):
    fake = FakeRedis()
    monkeypatch.setattr(maintenance, "_client", fake)
    client = _client(monkeypatch, on=False)
    app_module.app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(sub="u", claims={"role": "user"})
    assert client.put("/api/v1/admin/maintenance", json={"message": "x"}).status_code == 403
    app_module.app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(sub="u", claims={"role": "admin", "twoFactorEnabled": False})
    assert client.put("/api/v1/admin/maintenance", json={"message": "x"}).status_code == 403
    app_module.app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(sub="admin-1", claims={"role": "admin", "twoFactorEnabled": True})
    done = client.put("/api/v1/admin/maintenance", json={"message": "  window  ", "ttl_minutes": 30})
    assert done.status_code == 200 and done.json()["enabled"] is True and done.json()["set_by"] == "admin-1"
    assert fake.data[maintenance.KEY][1] == 1800
    past = (datetime.now(UTC) - timedelta(minutes=5)).isoformat()
    assert client.put("/api/v1/admin/maintenance", json={"until": past}).status_code == 422
    assert client.put("/api/v1/admin/maintenance", json={"message": "x" * 301}).status_code == 422
    assert client.delete("/api/v1/admin/maintenance").json()["enabled"] is False
    assert maintenance.read_state(fake) is None


def test_guard_separates_a_bad_token_from_a_non_administrator(monkeypatch):
    # an expired or garbage bearer is a 401 (the browser refreshes its token on 401, never on 503); a valid non-admin stays 503
    assert _client(monkeypatch, on=True).get("/api/v1/no-such-route", headers={"Authorization": "Bearer not.a.jwt"}).status_code == 401
    assert _client(monkeypatch, on=True).get("/api/v1/no-such-route", headers={"Authorization": "Basic abc"}).status_code == 401
    body = _client(monkeypatch, on=True).get("/api/v1/no-such-route", headers={"Authorization": "Bearer x.y.z"})
    assert body.json()["detail"]["code"] == "INVALID_TOKEN" and body.headers["WWW-Authenticate"] == "Bearer"
    assert _client(monkeypatch, on=True, verdict="user").get("/api/v1/no-such-route").status_code == 503
    assert _client(monkeypatch, on=True, verdict="none").get("/api/v1/no-such-route").status_code == 503


def test_operator_cli_turns_the_flag_on_and_off(monkeypatch, capsys):
    fake = FakeRedis()
    monkeypatch.setattr(maintenance, "_client", fake)
    assert maintenance.main(["on", "--minutes", "10", "--message", "DB work"]) == 0
    assert fake.data[maintenance.KEY][1] == 600 and maintenance.read_state(fake).message == "DB work"
    assert maintenance.main(["status"]) == 0 and "maintenance: on" in capsys.readouterr().out
    assert maintenance.main(["off"]) == 0 and maintenance.read_state(fake) is None
    assert maintenance.main(["on", "--bogus"]) == 2
