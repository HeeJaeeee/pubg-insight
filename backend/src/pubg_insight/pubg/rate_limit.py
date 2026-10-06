from __future__ import annotations

import math
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from enum import Enum
from typing import Protocol, runtime_checkable

import httpx
from redis import Redis

from pubg_insight.pubg.errors import (
    PubgRateLimited,
    PubgTransientError,
)


class IngestionFailureKind(str, Enum):
    """Classification of ingestion job failures for bounded retry policy."""

    RETRYABLE = "retryable"
    PERMANENT = "permanent"


@dataclass(frozen=True)
class RateLimitState:
    """Parsed rate-limit metadata from PUBG API response headers."""

    limit: int | None = None
    remaining: int | None = None
    reset_seconds: int | None = None
    retry_after: int | None = None
    blocked_until: datetime | None = None


def _parse_int(val: str | None) -> int | None:
    if val is None:
        return None
    cleaned = val.strip()
    return int(cleaned) if cleaned.isdigit() else None


def parse_rate_limit_headers(
    headers: Mapping[str, str],
    now: datetime | None = None,
    status_code: int | None = None,
) -> RateLimitState:
    """Parse standard PUBG rate-limit headers (X-RateLimit-* and Retry-After)."""
    current_now = now or datetime.now(UTC)
    if current_now.tzinfo is None:
        current_now = current_now.replace(tzinfo=UTC)

    h = {k.lower(): v for k, v in headers.items()}
    limit = _parse_int(h.get("x-ratelimit-limit"))
    remaining = _parse_int(h.get("x-ratelimit-remaining"))
    reset_seconds = _parse_int(h.get("x-ratelimit-reset"))
    if reset_seconds is not None and reset_seconds > 1_000_000_000:
        # PUBG sends X-RateLimit-Reset as a unix timestamp, not a duration
        reset_seconds = max(0, reset_seconds - int(current_now.timestamp()))
    retry_after = _parse_int(h.get("retry-after"))

    blocked_until: datetime | None = None
    if retry_after is not None and retry_after > 0:
        blocked_until = current_now + timedelta(seconds=retry_after)
    elif status_code == 429:
        if reset_seconds is not None and reset_seconds > 0:
            blocked_until = current_now + timedelta(seconds=reset_seconds)
        else:
            blocked_until = current_now + timedelta(seconds=1)
    elif remaining == 0 and reset_seconds is not None and reset_seconds > 0:
        blocked_until = current_now + timedelta(seconds=reset_seconds)

    return RateLimitState(
        limit=limit,
        remaining=remaining,
        reset_seconds=reset_seconds,
        retry_after=retry_after,
        blocked_until=blocked_until,
    )


@runtime_checkable
class RateLimitStore(Protocol):
    """Protocol for tracking temporary upstream block-until windows by platform/shard bucket."""

    def get_blocked_until(self, bucket: str, now: datetime | None = None) -> datetime | None:
        """Return the future datetime until which requests to bucket are blocked, or None."""
        ...

    def set_blocked_until(self, bucket: str, until: datetime) -> None:
        """Record a future datetime until which requests to bucket are blocked."""
        ...

    def apply_response(
        self,
        bucket: str,
        status_code: int,
        headers: Mapping[str, str],
        now: datetime | None = None,
    ) -> RateLimitState:
        """Update rate-limit tracking from an HTTP response and return parsed state."""
        ...


class MemoryRateLimitStore:
    """In-memory rate limit store for unit tests and local isolation."""

    def __init__(self) -> None:
        self._blocked: dict[str, datetime] = {}

    def get_blocked_until(self, bucket: str, now: datetime | None = None) -> datetime | None:
        current_now = now or datetime.now(UTC)
        if current_now.tzinfo is None:
            current_now = current_now.replace(tzinfo=UTC)
        blocked_until = self._blocked.get(bucket)
        if blocked_until is None:
            return None
        if blocked_until.tzinfo is None:
            blocked_until = blocked_until.replace(tzinfo=UTC)
        if blocked_until <= current_now:
            self._blocked.pop(bucket, None)
            return None
        return blocked_until

    def set_blocked_until(self, bucket: str, until: datetime) -> None:
        if until.tzinfo is None:
            until = until.replace(tzinfo=UTC)
        self._blocked[bucket] = until

    def apply_response(
        self,
        bucket: str,
        status_code: int,
        headers: Mapping[str, str],
        now: datetime | None = None,
    ) -> RateLimitState:
        state = parse_rate_limit_headers(headers, now=now, status_code=status_code)
        if state.blocked_until is not None:
            self.set_blocked_until(bucket, state.blocked_until)
        return state


class RedisRateLimitStore:
    """Redis-backed rate limit store using the cache:pubg-rate-limit:* namespace."""

    def __init__(self, redis_client: Redis) -> None:
        self._redis = redis_client

    @staticmethod
    def key_for(bucket: str) -> str:
        return f"cache:pubg-rate-limit:{bucket}"

    def get_blocked_until(self, bucket: str, now: datetime | None = None) -> datetime | None:
        current_now = now or datetime.now(UTC)
        if current_now.tzinfo is None:
            current_now = current_now.replace(tzinfo=UTC)
        raw = self._redis.get(self.key_for(bucket))
        if raw is None:
            return None
        val_str = raw.decode("utf-8") if isinstance(raw, (bytes, bytearray)) else str(raw)
        try:
            until = datetime.fromisoformat(val_str)
        except ValueError:
            return None
        if until.tzinfo is None:
            until = until.replace(tzinfo=UTC)
        if until <= current_now:
            return None
        return until

    def set_blocked_until(self, bucket: str, until: datetime) -> None:
        if until.tzinfo is None:
            until = until.replace(tzinfo=UTC)
        current_now = datetime.now(UTC)
        ttl = max(1, math.ceil((until - current_now).total_seconds()))
        self._redis.set(self.key_for(bucket), until.isoformat(), ex=int(ttl))

    def apply_response(
        self,
        bucket: str,
        status_code: int,
        headers: Mapping[str, str],
        now: datetime | None = None,
    ) -> RateLimitState:
        state = parse_rate_limit_headers(headers, now=now, status_code=status_code)
        if state.blocked_until is not None:
            self.set_blocked_until(bucket, state.blocked_until)
        return state


def classify_pubg_error(exc: Exception) -> IngestionFailureKind:
    """Classify upstream errors as retryable (transient/rate limit) or permanent."""
    if isinstance(
        exc,
        (
            PubgRateLimited,
            PubgTransientError,
            httpx.TimeoutException,
            httpx.NetworkError,
        ),
    ):
        return IngestionFailureKind.RETRYABLE
    return IngestionFailureKind.PERMANENT
