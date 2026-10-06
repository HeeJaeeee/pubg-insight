"""Round 17: PUBG usage counters, observed X-RateLimit-* headers, admin limit override + routes."""

from __future__ import annotations

import contextlib
import time
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from pubg_insight.pubg.budget import RedisRequestBudget
from pubg_insight.pubg.client import PubgClient, PubgClientConfig
from pubg_insight.pubg.errors import PubgRateLimited
from pubg_insight.settings import Settings
from tests.test_pubg_request_budget import FakeRedis


def _budget(redis: FakeRedis, clock: list[float] | None = None) -> RedisRequestBudget:
    t = clock if clock is not None else [time.time()]
    return RedisRequestBudget(redis, "key", 10, reserve=3, sleep=lambda s: None, clock=lambda: t[0])


def test_counts_calls_per_hour_and_remembers_pubgs_headers() -> None:
    redis = FakeRedis()
    budget = _budget(redis)
    budget.acquire("interactive", 0)
    budget.observe(200, {"X-RateLimit-Limit": "10", "X-RateLimit-Remaining": "9", "X-RateLimit-Reset": "1790000000"})
    budget.acquire("interactive", 0)
    budget.observe(429, {"X-RateLimit-Limit": "10", "X-RateLimit-Remaining": "0", "Retry-After": "5"})
    budget.record_unmetered("matches")
    budget.record_unmetered("telemetry")
    budget.record_unmetered("telemetry")

    snap = budget.usage_snapshot()
    assert len(snap["hourly"]) == 24
    assert snap["hourly"][-1] | {"hour": ""} == {"hour": "", "metered": 2, "matches": 1, "telemetry": 2, "throttled": 1}
    assert all(h["metered"] == 0 for h in snap["hourly"][:-1])
    assert snap["observed_limit_per_minute"] == 10
    assert snap["observed_remaining"] == 0
    assert snap["window_used"] == 2
    assert snap["blocked_seconds"] > 0
    assert snap["limit_source"] == "observed"


def test_pubgs_reported_limit_is_picked_up_automatically() -> None:
    redis = FakeRedis()
    budget = _budget(redis)
    budget.observe(200, {"X-RateLimit-Limit": "800", "X-RateLimit-Remaining": "799"})
    other = _budget(redis)  # another process
    assert other.effective_limit() == (800, 240, "observed")  # reserve scales 3/10
    for _ in range(50):
        other.acquire("background", 0)  # far beyond the configured 10/min


def test_admin_override_wins_and_clears() -> None:
    redis = FakeRedis()
    budget = _budget(redis)
    budget.observe(200, {"X-RateLimit-Limit": "10"})
    budget.set_limit_override(100)
    assert budget.effective_limit() == (100, 30, "override")
    snap = budget.usage_snapshot()
    assert snap["override_limit_per_minute"] == 100 and snap["limit_per_minute"] == 100
    budget.set_limit_override(None)
    assert budget.effective_limit() == (10, 3, "observed")
    with pytest.raises(ValueError):
        budget.set_limit_override(0)


def test_override_reaches_other_processes_within_the_refresh_interval() -> None:
    redis = FakeRedis()
    t = [1_000_000.0]
    worker = _budget(redis, t)
    assert worker.effective_limit()[0] == 10
    _budget(redis).set_limit_override(2)
    assert worker.effective_limit()[0] == 10  # cached
    t[0] += 11
    assert worker.effective_limit() == (2, 1, "override")
    worker.acquire("background", 0)
    with pytest.raises(PubgRateLimited):
        worker.acquire("background", 0)  # 2/min, 1 reserved for visitors


def test_client_counts_unmetered_downloads() -> None:
    redis = FakeRedis()
    budget = _budget(redis)

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"data": []}, headers={"X-RateLimit-Limit": "10", "X-RateLimit-Remaining": "9"})

    config = PubgClientConfig.from_settings(Settings(environment="test", database_url=None, redis_url=None, pubg_api_key="k"))
    client = PubgClient(config, transport=httpx.MockTransport(handler), budget=budget, priority="interactive")
    client.get_seasons("steam")
    with contextlib.suppress(Exception):  # payload shape irrelevant here
        client.get_match("steam", "0f0f0f0f-0000-0000-0000-000000000000")
    hour = budget.usage_snapshot()["hourly"][-1]
    assert hour["metered"] == 1 and hour["matches"] == 1


# ---------------------------------------------------------------- routes


def _app_client(monkeypatch: pytest.MonkeyPatch, budget: Any, claims: dict[str, Any] | None) -> TestClient:
    from pubg_insight.api import pubg_usage_routes
    from pubg_insight.api.app import app
    from pubg_insight.api.dependencies import get_current_principal
    from pubg_insight.authz.jwt import AuthPrincipal

    monkeypatch.setattr(pubg_usage_routes, "get_request_budget", lambda: budget)
    if claims is not None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(sub="admin-1", claims=claims)
    return TestClient(app)


@pytest.fixture(autouse=True)
def _clear_overrides() -> Any:
    yield
    from pubg_insight.api.app import app

    app.dependency_overrides.clear()


ADMIN = {"role": "admin", "twoFactorEnabled": True}


def test_usage_route_requires_admin_with_two_factor(monkeypatch: pytest.MonkeyPatch) -> None:
    budget = _budget(FakeRedis())
    assert _app_client(monkeypatch, budget, None).get("/api/v1/admin/pubg-usage").status_code == 401
    assert _app_client(monkeypatch, budget, {"role": "user", "twoFactorEnabled": True}).get("/api/v1/admin/pubg-usage").status_code == 403
    assert _app_client(monkeypatch, budget, {"role": "admin", "twoFactorEnabled": False}).get("/api/v1/admin/pubg-usage").status_code == 403
    denied = _app_client(monkeypatch, budget, {"role": "user"}).put("/api/v1/admin/pubg-usage/limit", json={"limit_per_minute": 800})
    assert denied.status_code == 403
    assert budget.effective_limit()[0] == 10


def test_usage_route_reports_and_sets_the_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    budget = _budget(FakeRedis())
    client = _app_client(monkeypatch, budget, ADMIN)
    body = client.get("/api/v1/admin/pubg-usage").json()
    assert body["available"] is True and body["limit_per_minute"] == 10 and body["limit_source"] == "configured"
    set_res = client.put("/api/v1/admin/pubg-usage/limit", json={"limit_per_minute": 800})
    assert set_res.status_code == 200
    assert set_res.json()["limit_per_minute"] == 800 and set_res.json()["limit_source"] == "override"
    assert client.put("/api/v1/admin/pubg-usage/limit", json={"limit_per_minute": 0}).status_code == 422
    assert client.put("/api/v1/admin/pubg-usage/limit", json={"limit_per_minute": 5, "x": 1}).status_code == 422
    cleared = client.put("/api/v1/admin/pubg-usage/limit", json={"limit_per_minute": None}).json()
    assert cleared["limit_source"] == "configured" and cleared["override_limit_per_minute"] is None


def test_usage_route_degrades_without_the_shared_store(monkeypatch: pytest.MonkeyPatch) -> None:
    from pubg_insight.pubg.budget import MemoryRequestBudget

    client = _app_client(monkeypatch, MemoryRequestBudget(10, 3), ADMIN)
    body = client.get("/api/v1/admin/pubg-usage").json()
    assert body["available"] is False and body["limit_per_minute"] == 10
    assert client.put("/api/v1/admin/pubg-usage/limit", json={"limit_per_minute": 20}).status_code == 409
