"""Per-player cooldown for manual "전적 갱신" (refresh) requests.

One Redis key per player (SET NX EX) makes the cooldown global across users and API
processes: while it exists, further refresh requests for that player are refused without
touching PostgreSQL or the PUBG API. Keys never contain raw player names.

Fail-closed: if Redis cannot answer, the refresh is refused (the page still serves the
stored data), so an outage can never turn into an unbounded upstream burst.
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from typing import Any, Protocol

KEY_PREFIX = "refresh:player:v1"


class CooldownStore(Protocol):
    def set(self, key: str, value: str, *, nx: bool, ex: int) -> Any: ...

    def ttl(self, key: str) -> int: ...


class RefreshUnavailable(RuntimeError):
    """The cooldown store cannot make a safe decision."""


@dataclass(frozen=True)
class CooldownDecision:
    acquired: bool
    remaining_seconds: int


def refresh_key(platform: str, player_name: str) -> str:
    digest = hashlib.sha256(player_name.strip().lower().encode("utf-8")).hexdigest()[:24]
    return f"{KEY_PREFIX}:{platform.strip().lower()}:{digest}"


class RefreshCooldown:
    def __init__(self, store: CooldownStore, seconds: int) -> None:
        if seconds <= 0:
            raise ValueError("cooldown seconds must be positive")
        self._store = store
        self.seconds = seconds

    def remaining(self, platform: str, player_name: str) -> int:
        try:
            ttl = int(self._store.ttl(refresh_key(platform, player_name)))
        except Exception as exc:
            raise RefreshUnavailable("refresh cooldown store unavailable") from exc
        return max(0, ttl)

    def acquire(self, platform: str, player_name: str) -> CooldownDecision:
        key = refresh_key(platform, player_name)
        try:
            if self._store.set(key, "1", nx=True, ex=self.seconds):
                return CooldownDecision(acquired=True, remaining_seconds=self.seconds)
            ttl = int(self._store.ttl(key))
        except Exception as exc:
            raise RefreshUnavailable("refresh cooldown store unavailable") from exc
        return CooldownDecision(acquired=False, remaining_seconds=ttl if ttl > 0 else self.seconds)


_shared: RefreshCooldown | None = None


def get_refresh_cooldown() -> RefreshCooldown | None:
    """Process-wide cooldown on the configured Redis, or None when Redis is not configured."""
    global _shared
    from pubg_insight.settings import load_settings

    settings = load_settings()
    if not settings.redis_url:
        return None
    if _shared is None:
        from redis import Redis

        _shared = RefreshCooldown(
            Redis.from_url(settings.redis_url, socket_connect_timeout=0.5, socket_timeout=0.5),
            settings.pubg_player_manual_refresh_seconds,
        )
    return _shared
