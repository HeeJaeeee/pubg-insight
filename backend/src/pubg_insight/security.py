from __future__ import annotations

import ipaddress
import re
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Protocol

from redis.exceptions import RedisError

API_GENERAL_LIMIT = 120
API_PLAYER_SUMMARY_LIMIT = 30
# Manual "전적 갱신": each accepted refresh schedules several upstream PUBG calls, so one
# client may trigger at most this many per window (each player also has its own cooldown).
API_PLAYER_REFRESH_LIMIT = 6
API_WINDOW_SECONDS = 60

_PLAYER_SUMMARY_PATH = re.compile(r"^/api/v1/players/[^/]+/[^/]+/?$")
_PLAYER_REFRESH_PATH = re.compile(r"^/api/v1/players/[^/]+/[^/]+/refresh/?$")


class RedisAdmissionStore(Protocol):
    def incr(self, key: str) -> int: ...

    def expire(self, key: str, seconds: int) -> object: ...

    def ttl(self, key: str) -> int: ...


@dataclass(frozen=True)
class AdmissionDecision:
    allowed: bool
    retry_after_seconds: int


class AbuseControlUnavailable(RuntimeError):
    """Raised when the abuse-control boundary cannot make a safe decision."""


class ApiAdmissionLimiter:
    """Redis-backed fixed-window admission limiter for public API requests."""

    def __init__(self, redis_client: RedisAdmissionStore) -> None:
        self._redis = redis_client

    def check(
        self,
        client_ip: str,
        bucket: str,
        limit: int,
        window_seconds: int = API_WINDOW_SECONDS,
    ) -> AdmissionDecision:
        if limit <= 0 or window_seconds <= 0:
            raise ValueError("limit and window_seconds must be positive")

        key = f"abuse:api:{bucket}:{client_ip}"
        try:
            count = int(self._redis.incr(key))
            if count == 1:
                self._redis.expire(key, window_seconds)
            ttl = int(self._redis.ttl(key))
        except (RedisError, OSError) as exc:
            raise AbuseControlUnavailable("API abuse-control store unavailable") from exc

        if count <= limit:
            return AdmissionDecision(allowed=True, retry_after_seconds=0)

        retry_after = ttl if ttl > 0 else window_seconds
        return AdmissionDecision(allowed=False, retry_after_seconds=max(1, retry_after))


def classify_api_request(path: str, method: str = "GET") -> tuple[str, int] | None:
    """Return the frozen Phase 9 admission bucket for one request path."""

    if not path.startswith("/api/v1/"):
        return None
    if _PLAYER_SUMMARY_PATH.fullmatch(path):
        return ("player-summary", API_PLAYER_SUMMARY_LIMIT)
    # only the refresh *request* is scarce; reading the cooldown is an ordinary read
    if _PLAYER_REFRESH_PATH.fullmatch(path) and method.upper() == "POST":
        return ("player-refresh", API_PLAYER_REFRESH_LIMIT)
    return ("general", API_GENERAL_LIMIT)


def resolve_api_client_ip(
    headers: Mapping[str, str],
    *,
    environment: str,
    client_host: str | None,
) -> str:
    """Resolve the trusted client identity without trusting X-Forwarded-For."""

    if environment in {"parity", "production"}:
        candidate = headers.get("x-real-ip", "").strip()
        if not candidate:
            raise AbuseControlUnavailable("Trusted proxy X-Real-IP is required")
    else:
        candidate = (client_host or "127.0.0.1").strip()

    try:
        return str(ipaddress.ip_address(candidate))
    except ValueError as exc:
        raise AbuseControlUnavailable("Trusted client IP is invalid") from exc
