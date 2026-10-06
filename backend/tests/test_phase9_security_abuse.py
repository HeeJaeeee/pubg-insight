from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from redis.exceptions import RedisError

from pubg_insight.api.app import app
from pubg_insight.api.dependencies import get_product_service
from pubg_insight.pubg.errors import PubgAuthenticationError
from pubg_insight.services.product import ProductService


class InMemoryRedis:
    """Small Redis double for the Phase 9 admission contract."""

    def __init__(self) -> None:
        self.counts: dict[str, int] = {}
        self.ttls: dict[str, int] = {}

    def incr(self, key: str) -> int:
        self.counts[key] = self.counts.get(key, 0) + 1
        return self.counts[key]

    def expire(self, key: str, seconds: int) -> bool:
        self.ttls[key] = seconds
        return True

    def ttl(self, key: str) -> int:
        return self.ttls.get(key, -1)


class BrokenRedis(InMemoryRedis):
    def incr(self, key: str) -> int:
        raise RedisError("redis unavailable")


@dataclass
class RecordingLimiter:
    decision: object | None = None
    error: Exception | None = None

    def __post_init__(self) -> None:
        self.calls: list[tuple[str, str, int, int]] = []

    def check(
        self,
        client_ip: str,
        bucket: str,
        limit: int,
        window_seconds: int = 60,
    ):
        self.calls.append((client_ip, bucket, limit, window_seconds))
        if self.error is not None:
            raise self.error
        assert self.decision is not None
        return self.decision


@pytest.fixture(autouse=True)
def _clean_app_state(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("APP_ENV", raising=False)
    if hasattr(app.state, "api_admission_limiter"):
        delattr(app.state, "api_admission_limiter")
    yield
    if hasattr(app.state, "api_admission_limiter"):
        delattr(app.state, "api_admission_limiter")


def _security_contract():
    from pubg_insight.security import (
        API_GENERAL_LIMIT,
        API_PLAYER_SUMMARY_LIMIT,
        AbuseControlUnavailable,
        AdmissionDecision,
        ApiAdmissionLimiter,
        classify_api_request,
        resolve_api_client_ip,
    )

    return {
        "API_GENERAL_LIMIT": API_GENERAL_LIMIT,
        "API_PLAYER_SUMMARY_LIMIT": API_PLAYER_SUMMARY_LIMIT,
        "AbuseControlUnavailable": AbuseControlUnavailable,
        "AdmissionDecision": AdmissionDecision,
        "ApiAdmissionLimiter": ApiAdmissionLimiter,
        "classify_api_request": classify_api_request,
        "resolve_api_client_ip": resolve_api_client_ip,
    }


def test_general_public_api_bucket_allows_120_then_rejects_121() -> None:
    security = _security_contract()
    assert security["API_GENERAL_LIMIT"] == 120
    limiter = security["ApiAdmissionLimiter"](InMemoryRedis())

    for _ in range(120):
        decision = limiter.check("198.51.100.10", "general", 120, 60)
        assert decision.allowed is True
        assert decision.retry_after_seconds == 0

    blocked = limiter.check("198.51.100.10", "general", 120, 60)
    assert blocked.allowed is False
    assert 1 <= blocked.retry_after_seconds <= 60


def test_player_summary_bucket_allows_30_then_rejects_31() -> None:
    security = _security_contract()
    assert security["API_PLAYER_SUMMARY_LIMIT"] == 30
    limiter = security["ApiAdmissionLimiter"](InMemoryRedis())

    for _ in range(30):
        assert limiter.check("198.51.100.11", "player-summary", 30, 60).allowed is True

    blocked = limiter.check("198.51.100.11", "player-summary", 30, 60)
    assert blocked.allowed is False
    assert 1 <= blocked.retry_after_seconds <= 60


def test_redis_failure_is_explicit_and_never_fail_open() -> None:
    security = _security_contract()
    limiter = security["ApiAdmissionLimiter"](BrokenRedis())

    with pytest.raises(security["AbuseControlUnavailable"]):
        limiter.check("198.51.100.12", "general", 120, 60)


def test_api_request_classification_freezes_health_general_and_player_summary() -> None:
    security = _security_contract()
    classify = security["classify_api_request"]

    assert classify("/health/live") is None
    assert classify("/health/ready") is None
    assert classify("/api/v1/players/steam/WiskyNINJA") == ("player-summary", 30)
    assert classify("/api/v1/players/steam/WiskyNINJA/matches") == ("general", 120)
    assert classify("/api/v1/matches/steam/example") == ("general", 120)
    assert classify("/") is None


def test_parity_client_ip_uses_only_sanitized_x_real_ip() -> None:
    security = _security_contract()
    resolve = security["resolve_api_client_ip"]
    headers: Mapping[str, str] = {
        "x-real-ip": "198.51.100.20",
        "x-forwarded-for": "203.0.113.250",
    }

    assert resolve(headers, environment="parity", client_host="172.18.0.8") == "198.51.100.20"
    assert resolve({}, environment="local", client_host="127.0.0.1") == "127.0.0.1"


def test_general_api_admission_returns_429_and_retry_after(monkeypatch: pytest.MonkeyPatch) -> None:
    security = _security_contract()
    limiter = RecordingLimiter(security["AdmissionDecision"](allowed=False, retry_after_seconds=17))
    app.state.api_admission_limiter = limiter
    monkeypatch.setenv("APP_ENV", "parity")

    client = TestClient(app, raise_server_exceptions=False)
    response = client.get(
        "/api/v1/players/steam/WiskyNINJA/lifetime",
        headers={"x-real-ip": "198.51.100.21", "x-forwarded-for": "203.0.113.9"},
    )

    assert response.status_code == 429
    assert response.headers["retry-after"] == "17"
    assert response.json()["detail"]["code"] == "API_RATE_LIMITED"
    assert limiter.calls == [("198.51.100.21", "general", 120, 60)]


def test_api_admission_redis_failure_returns_503(monkeypatch: pytest.MonkeyPatch) -> None:
    security = _security_contract()
    limiter = RecordingLimiter(error=security["AbuseControlUnavailable"]("redis unavailable"))
    app.state.api_admission_limiter = limiter
    monkeypatch.setenv("APP_ENV", "parity")

    client = TestClient(app, raise_server_exceptions=False)
    response = client.get(
        "/api/v1/players/steam/WiskyNINJA/lifetime",
        headers={"x-real-ip": "198.51.100.22"},
    )

    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "ABUSE_CONTROL_UNAVAILABLE"


def test_health_endpoints_bypass_api_admission(monkeypatch: pytest.MonkeyPatch) -> None:
    security = _security_contract()
    limiter = RecordingLimiter(security["AdmissionDecision"](allowed=False, retry_after_seconds=60))
    app.state.api_admission_limiter = limiter
    monkeypatch.setenv("APP_ENV", "parity")

    client = TestClient(app, raise_server_exceptions=False)
    response = client.get("/health/live", headers={"x-real-ip": "198.51.100.23"})

    assert response.status_code == 200
    assert limiter.calls == []


def test_pubg_authentication_failure_maps_to_bounded_502_without_upstream_body() -> None:
    service = MagicMock(spec=ProductService)
    leaked = "Unauthorized Authorization: Bearer dummy-sensitive-token database://user:pass@db"
    service.resolve_player.side_effect = PubgAuthenticationError(leaked)
    app.dependency_overrides[get_product_service] = lambda: service
    try:
        client = TestClient(app, raise_server_exceptions=False)
        response = client.get("/api/v1/players/steam/WiskyNINJA")
    finally:
        app.dependency_overrides.pop(get_product_service, None)

    assert response.status_code == 502
    assert response.json() == {
        "detail": {
            "code": "UPSTREAM_AUTHENTICATION_FAILED",
            "message": "Upstream PUBG authentication failed",
        }
    }
    body = response.text
    assert "Unauthorized" not in body
    assert "dummy-sensitive-token" not in body
    assert "user:pass" not in body
