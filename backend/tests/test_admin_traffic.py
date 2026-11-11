"""Admin traffic summary: Redis document -> validated, staleness-flagged API response."""

from __future__ import annotations

import json
from typing import Any

from fastapi.testclient import TestClient

from pubg_insight.api.app import app
from pubg_insight.api.traffic_routes import read_traffic_summary

NOW = 1_790_000_000


def _window() -> dict[str, Any]:
    return {
        "covered_since": NOW - 86_000,
        "visitors_since": NOW - 86_000,
        "requests": 10,
        "visitors": 4,
        "bytes": 2048,
        "status": {"2xx": 8, "3xx": 1, "4xx": 1, "5xx": 0},
        "bots": 2,
        "humans": 8,
        "top_paths": [{"path": "/", "count": 5}],
        "top_referrers": [{"host": "www.google.com", "count": 3}],
    }


def _payload(generated_at: int = NOW - 60) -> str:
    return json.dumps({"generated_at": generated_at, "windows": {"24h": _window(), "7d": _window()}})


class FakeRedis:
    def __init__(self, value: Any = None, error: Exception | None = None) -> None:
        self.value, self.error = value, error

    def get(self, key: str) -> Any:
        assert key == "traffic:summary"
        if self.error:
            raise self.error
        return self.value


def test_fresh_summary_is_available_not_stale() -> None:
    result = read_traffic_summary(FakeRedis(_payload().encode()), NOW)
    assert result.available is True
    assert result.stale is False
    assert result.generated_at == NOW - 60
    assert result.windows is not None and set(result.windows) == {"24h", "7d"}
    assert result.windows["24h"].top_paths[0].path == "/"


def test_old_summary_is_stale() -> None:
    assert read_traffic_summary(FakeRedis(_payload(NOW - 901)), NOW).stale is True
    assert read_traffic_summary(FakeRedis(_payload(NOW - 900)), NOW).stale is False


def test_absent_key_unavailable() -> None:
    assert read_traffic_summary(FakeRedis(None), NOW).available is False


def test_invalid_json_unavailable() -> None:
    assert read_traffic_summary(FakeRedis(b"{not json"), NOW).available is False


def test_schema_invalid_unavailable() -> None:
    broken = json.dumps({"generated_at": NOW, "windows": {"24h": {"requests": "many"}}})
    assert read_traffic_summary(FakeRedis(broken), NOW).available is False


def test_oversized_payload_unavailable() -> None:
    assert read_traffic_summary(FakeRedis("x" * (256 * 1024 + 1)), NOW).available is False


def test_redis_error_unavailable() -> None:
    assert read_traffic_summary(FakeRedis(error=ConnectionError("down")), NOW).available is False


def test_route_requires_admin() -> None:
    response = TestClient(app).get("/api/v1/admin/traffic")
    assert response.status_code == 401
