"""Manual "전적 갱신": one accepted refresh per player per cooldown, fail-closed, no upstream call."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient

from pubg_insight.security import API_PLAYER_REFRESH_LIMIT, classify_api_request
from pubg_insight.services.product import PlayerNotFoundError, ProductService
from pubg_insight.serving.refresh import RefreshCooldown, RefreshUnavailable, refresh_key
from tests.test_product_service import ProductTestHarness


class FakeStore:
    def __init__(self) -> None:
        self.keys: dict[str, int] = {}

    def set(self, key: str, value: str, *, nx: bool, ex: int) -> Any:
        if nx and key in self.keys:
            return None
        self.keys[key] = ex
        return True

    def ttl(self, key: str) -> int:
        return self.keys.get(key, -2)


class BrokenStore:
    def set(self, *a: Any, **k: Any) -> Any:
        raise ConnectionError("down")

    def ttl(self, key: str) -> int:
        raise ConnectionError("down")


@pytest.fixture
def harness():
    h = ProductTestHarness()
    yield h
    h.close()


def _service(h: ProductTestHarness, calls: dict[str, list[Any]]) -> ProductService:
    return ProductService(
        repository=h.repository,
        summary_refresh_enqueuer=lambda kind, platform, name, season: calls["summary"].append((kind, season)),
        player_refresh_enqueuer=lambda platform, name: calls["player"].append(name),
    )


def test_first_refresh_queues_discovery_and_summaries_then_cooldown(harness: ProductTestHarness) -> None:
    harness.persist_player("steam", "WiskyNINJA")
    calls: dict[str, list[Any]] = {"summary": [], "player": []}
    service = _service(harness, calls)
    cooldown = RefreshCooldown(FakeStore(), 120)

    first = service.request_player_refresh("steam", "WiskyNINJA", cooldown)
    assert first.status == "queued"
    assert calls["player"] == ["WiskyNINJA"]
    assert sorted(calls["summary"]) == sorted([("season", "current"), ("ranked", "current"), ("lifetime", None), ("mastery", None)])

    again = service.request_player_refresh("steam", "WiskyNINJA", cooldown)
    assert again.status == "cooldown"
    assert again.retry_after_seconds == 120
    assert calls["player"] == ["WiskyNINJA"]  # nothing new was enqueued
    assert service.player_refresh_status("steam", "WiskyNINJA", cooldown).retry_after_seconds == 120


def test_cooldown_key_is_case_insensitive_and_hides_the_name() -> None:
    assert refresh_key("steam", "WiskyNINJA") == refresh_key("STEAM", " wiskyninja ")
    assert "wisky" not in refresh_key("steam", "WiskyNINJA").lower()


def test_unknown_player_is_not_refreshed(harness: ProductTestHarness) -> None:
    calls: dict[str, list[Any]] = {"summary": [], "player": []}
    with pytest.raises(PlayerNotFoundError):
        _service(harness, calls).request_player_refresh("steam", "Nobody", RefreshCooldown(FakeStore(), 120))
    assert calls == {"summary": [], "player": []}


def test_store_outage_fails_closed(harness: ProductTestHarness) -> None:
    harness.persist_player("steam", "WiskyNINJA")
    calls: dict[str, list[Any]] = {"summary": [], "player": []}
    with pytest.raises(RefreshUnavailable):
        _service(harness, calls).request_player_refresh("steam", "WiskyNINJA", RefreshCooldown(BrokenStore(), 120))
    assert calls["player"] == []


def test_refresh_path_has_its_own_admission_bucket() -> None:
    assert classify_api_request("/api/v1/players/steam/WiskyNINJA/refresh", "POST") == ("player-refresh", API_PLAYER_REFRESH_LIMIT)
    assert classify_api_request("/api/v1/players/steam/WiskyNINJA/refresh", "GET")[0] == "general"
    assert classify_api_request("/api/v1/players/steam/WiskyNINJA")[0] == "player-summary"


def test_route_returns_429_with_retry_after(harness: ProductTestHarness, monkeypatch: pytest.MonkeyPatch) -> None:
    from datetime import UTC, datetime

    from pubg_insight.api import routes
    from pubg_insight.api.app import app
    from pubg_insight.api.dependencies import get_product_service
    from pubg_insight.domain.ingestion import PlayerSnapshot

    class _Repo:  # thread-safe stand-in (TestClient runs handlers in another thread)
        def load_player_by_name(self, platform: str, name: str) -> PlayerSnapshot | None:
            if name != "WiskyNINJA":
                return None
            return PlayerSnapshot(platform, "account.1", "WiskyNINJA", (), datetime.now(UTC))

    calls: dict[str, list[Any]] = {"summary": [], "player": []}
    service = ProductService(
        repository=_Repo(),  # type: ignore[arg-type]
        summary_refresh_enqueuer=lambda *a: calls["summary"].append(a),
        player_refresh_enqueuer=lambda *a: calls["player"].append(a),
    )
    cooldown = RefreshCooldown(FakeStore(), 90)
    monkeypatch.setattr(routes, "get_refresh_cooldown", lambda: cooldown)
    app.dependency_overrides[get_product_service] = lambda: service
    try:
        client = TestClient(app)
        ok = client.post("/api/v1/players/steam/WiskyNINJA/refresh")
        assert ok.status_code == 200 and ok.json()["status"] == "queued"
        busy = client.post("/api/v1/players/steam/WiskyNINJA/refresh")
        assert busy.status_code == 429
        assert busy.headers["Retry-After"] == "90"
        assert busy.json()["status"] == "cooldown"
        status = client.get("/api/v1/players/steam/WiskyNINJA/refresh")
        assert status.status_code == 200 and status.json()["retry_after_seconds"] == 90
        assert client.post("/api/v1/players/steam/Nobody/refresh").status_code == 404
    finally:
        app.dependency_overrides.clear()
