from __future__ import annotations

from collections.abc import Callable
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from pubg_insight.pubg.client import PubgClient, PubgClientConfig
from pubg_insight.pubg.errors import (
    PubgAuthenticationError,
    PubgNotFoundError,
    PubgPermanentError,
    PubgRateLimited,
    PubgTransientError,
    PubgValidationError,
)
from pubg_insight.pubg.rate_limit import (
    IngestionFailureKind,
    MemoryRateLimitStore,
    RedisRateLimitStore,
    classify_pubg_error,
    parse_rate_limit_headers,
)


def make_client(
    handler: Callable[[httpx.Request], httpx.Response],
    rate_limit_store: MemoryRateLimitStore | None = None,
) -> PubgClient:
    return PubgClient(
        PubgClientConfig.for_test(api_key="server-secret"),
        transport=httpx.MockTransport(handler),
        rate_limit_store=rate_limit_store,
    )


# --- Header Parsing Tests ---


def test_remaining_zero_blocks_until_reset() -> None:
    now = datetime(2026, 9, 12, 12, 0, 0, tzinfo=UTC)
    state = parse_rate_limit_headers(
        {"X-RateLimit-Limit": "10", "X-RateLimit-Remaining": "0", "X-RateLimit-Reset": "30"},
        now=now,
    )
    assert state.limit == 10
    assert state.remaining == 0
    assert state.reset_seconds == 30
    assert state.blocked_until == now + timedelta(seconds=30)


def test_remaining_greater_than_zero_is_not_blocked() -> None:
    now = datetime(2026, 9, 12, 12, 0, 0, tzinfo=UTC)
    state = parse_rate_limit_headers(
        {"X-RateLimit-Limit": "10", "X-RateLimit-Remaining": "5", "X-RateLimit-Reset": "30"},
        now=now,
    )
    assert state.remaining == 5
    assert state.blocked_until is None


def test_retry_after_header_takes_precedence_on_429() -> None:
    now = datetime(2026, 9, 12, 12, 0, 0, tzinfo=UTC)
    state = parse_rate_limit_headers(
        {"Retry-After": "45", "X-RateLimit-Reset": "10"},
        now=now,
        status_code=429,
    )
    assert state.retry_after == 45
    assert state.blocked_until == now + timedelta(seconds=45)


# --- RateLimitStore Tests ---


def test_memory_store_set_and_get_blocked_until() -> None:
    store = MemoryRateLimitStore()
    now = datetime(2026, 9, 12, 12, 0, 0, tzinfo=UTC)

    assert store.get_blocked_until("steam", now=now) is None

    future = now + timedelta(seconds=20)
    store.set_blocked_until("steam", future)
    assert store.get_blocked_until("steam", now=now) == future

    # Expired block time returns None
    later = now + timedelta(seconds=25)
    assert store.get_blocked_until("steam", now=later) is None


def test_retry_after_429_updates_block_window() -> None:
    store = MemoryRateLimitStore()
    now = datetime(2026, 9, 12, 12, 0, 0, tzinfo=UTC)
    store.apply_response("steam", status_code=429, headers={"Retry-After": "15"}, now=now)
    assert store.get_blocked_until("steam", now=now) == now + timedelta(seconds=15)


def test_rate_limit_redis_key_uses_cache_namespace() -> None:
    assert RedisRateLimitStore.key_for("steam") == "cache:pubg-rate-limit:steam"
    assert RedisRateLimitStore.key_for("kakao") == "cache:pubg-rate-limit:kakao"


class FakeRedis:
    def __init__(self) -> None:
        self.data: dict[str, str] = {}

    def get(self, key: str) -> str | None:
        return self.data.get(key)

    def set(self, key: str, value: str, ex: int | None = None) -> None:
        self.data[key] = value


def test_redis_store_set_and_get_blocked_until() -> None:
    fake = FakeRedis()
    store = RedisRateLimitStore(fake)  # type: ignore[arg-type]
    now = datetime(2026, 9, 12, 12, 0, 0, tzinfo=UTC)
    future = now + timedelta(seconds=30)
    store.set_blocked_until("steam", future)
    assert fake.data["cache:pubg-rate-limit:steam"] == future.isoformat()
    assert store.get_blocked_until("steam", now=now) == future
    assert store.get_blocked_until("steam", now=now + timedelta(seconds=35)) is None


def test_redis_store_apply_response() -> None:
    fake = FakeRedis()
    store = RedisRateLimitStore(fake)  # type: ignore[arg-type]
    now = datetime(2026, 9, 12, 12, 0, 0, tzinfo=UTC)
    state = store.apply_response("steam", status_code=429, headers={"Retry-After": "20"}, now=now)
    assert state.blocked_until == now + timedelta(seconds=20)
    assert store.get_blocked_until("steam", now=now) == now + timedelta(seconds=20)


# --- Client Integration Tests ---


def test_known_block_window_prevents_upstream_call() -> None:
    store = MemoryRateLimitStore()
    now = datetime.now(UTC)
    store.set_blocked_until("steam", now + timedelta(minutes=1))

    client = make_client(
        rate_limit_store=store,
        handler=lambda _request: pytest.fail("upstream called despite known block window"),
    )
    with pytest.raises(PubgRateLimited) as excinfo:
        client.get_player("steam", "WiskyNINJA")

    assert excinfo.value.retry_after is not None
    assert excinfo.value.retry_after > 0


def test_client_updates_rate_limit_store_from_response() -> None:
    store = MemoryRateLimitStore()

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            headers={
                "X-RateLimit-Limit": "10",
                "X-RateLimit-Remaining": "0",
                "X-RateLimit-Reset": "25",
            },
            json={"data": []},
        )

    client = make_client(handler=handler, rate_limit_store=store)
    client.get_player("steam", "WiskyNINJA")

    blocked = store.get_blocked_until("steam")
    assert blocked is not None


# --- Error Classification Tests ---


def test_error_classification_mapping() -> None:
    assert classify_pubg_error(PubgRateLimited("429")) == IngestionFailureKind.RETRYABLE
    assert classify_pubg_error(PubgTransientError("503")) == IngestionFailureKind.RETRYABLE
    assert classify_pubg_error(httpx.ConnectTimeout("timeout")) == IngestionFailureKind.RETRYABLE
    assert classify_pubg_error(httpx.NetworkError("network drop")) == IngestionFailureKind.RETRYABLE

    assert classify_pubg_error(PubgNotFoundError("404")) == IngestionFailureKind.PERMANENT
    assert classify_pubg_error(PubgAuthenticationError("401")) == IngestionFailureKind.PERMANENT
    assert classify_pubg_error(PubgValidationError("bad name")) == IngestionFailureKind.PERMANENT
    assert classify_pubg_error(PubgPermanentError("400")) == IngestionFailureKind.PERMANENT
