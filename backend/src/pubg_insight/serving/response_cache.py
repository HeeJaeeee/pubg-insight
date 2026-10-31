"""Layer-1 serving cache (Redis) in front of PostgreSQL and the PUBG API.

Read order for public product responses:
    1. Redis response cache (this module)        — normalized JSON, TTL by serving state
    2. PostgreSQL app schema (IngestionRepository) — authoritative normalized data
    3. PUBG API — only through bounded RQ jobs, never on the request path for matches

The cache is strictly fail-open: any Redis error degrades to a cache miss and the
request is served from PostgreSQL. Keys never contain raw player names.
"""
from __future__ import annotations

import hashlib
import json
from typing import Any, Protocol

from pubg_insight.observability import emit_event
from pubg_insight.settings import load_settings
from pubg_insight.telemetry.combat import TELEMETRY_VERSION

KEY_PREFIX = "cache:serve:v1"

# TTLs (seconds). Completed matches are immutable; lists/pending states refresh quickly
# so the frontend's 1.5–3 s ingestion polling still observes progress.
TTL_MATCH_DETAIL_FINAL = 24 * 3600
TTL_MATCH_DETAIL_PROGRESS = 5
TTL_RECENT_MATCHES_READY = 60
TTL_RECENT_MATCHES_PROGRESS = 3
# weapon/attachment analytics: the key carries an ingestion-status fingerprint, so a cached
# payload can never outlive the match data it was computed from; the TTL only bounds memory.
TTL_ANALYTICS = 15 * 60


class ResponseCache(Protocol):
    def get(self, key: str) -> dict[str, Any] | None: ...
    def set(self, key: str, payload: dict[str, Any], ttl_seconds: int) -> None: ...
    def delete(self, *keys: str) -> None: ...


def match_detail_key(platform: str, match_id: str) -> str:
    return f"{KEY_PREFIX}:match:{platform.strip().lower()}:{match_id.strip()}"


def recent_matches_key(
    platform: str,
    player_name: str,
    match_type: str | None = None,
    game_mode: str | None = None,
) -> str:
    digest = hashlib.sha256(player_name.strip().lower().encode("utf-8")).hexdigest()[:24]
    base = f"{KEY_PREFIX}:recent:{platform.strip().lower()}:{digest}"
    if match_type and game_mode:
        return f"{base}:{match_type.strip().lower()}:{game_mode.strip().lower()}"
    return base


def match_combat_key(platform: str, match_id: str, account_id: str | None) -> str:
    who = hashlib.sha256((account_id or "-").encode("utf-8")).hexdigest()[:16]
    # the telemetry version in the key keeps a parser change from serving cached old routes for the TTL
    return f"{KEY_PREFIX}:combat:v{TELEMETRY_VERSION}:{platform.strip().lower()}:{match_id.strip()}:{who}"


def player_combat_key(platform: str, player_name: str) -> str:
    digest = hashlib.sha256(player_name.strip().lower().encode("utf-8")).hexdigest()[:24]
    return f"{KEY_PREFIX}:pcombat:v{TELEMETRY_VERSION}:{platform.strip().lower()}:{digest}"


def weapon_analytics_key(platform: str, account_id: str, fingerprint: str) -> str:
    who = hashlib.sha256(account_id.encode("utf-8")).hexdigest()[:24]
    return f"{KEY_PREFIX}:weapons:{platform.strip().lower()}:{who}:{fingerprint}"


def attachment_analytics_key(platform: str, account_id: str, weapon_item_id: str, fingerprint: str) -> str:
    who = hashlib.sha256(account_id.encode("utf-8")).hexdigest()[:24]
    weapon = hashlib.sha256(weapon_item_id.encode("utf-8")).hexdigest()[:16]
    return f"{KEY_PREFIX}:attach:{platform.strip().lower()}:{who}:{weapon}:{fingerprint}"


class RedisResponseCache:
    """Redis-backed JSON cache with short socket timeouts; every failure is a miss."""

    def __init__(self, client: Any) -> None:
        self._client = client

    def _warn(self, op: str, err: Exception) -> None:
        emit_event(
            service="api",
            level="WARN",
            event="response_cache_unavailable",
            environment=load_settings().environment,
            error_code=type(err).__name__,
            cache_op=op,
        )

    def get(self, key: str) -> dict[str, Any] | None:
        try:
            raw = self._client.get(key)
        except Exception as err:  # noqa: BLE001 - fail-open by design
            self._warn("get", err)
            return None
        if raw is None:
            return None
        try:
            value = json.loads(raw)
        except (TypeError, ValueError):
            return None
        return value if isinstance(value, dict) else None

    def set(self, key: str, payload: dict[str, Any], ttl_seconds: int) -> None:
        if ttl_seconds <= 0:
            return
        try:
            self._client.set(key, json.dumps(payload, separators=(",", ":")), ex=ttl_seconds)
        except Exception as err:  # noqa: BLE001
            self._warn("set", err)

    def delete(self, *keys: str) -> None:
        if not keys:
            return
        try:
            self._client.delete(*keys)
        except Exception as err:  # noqa: BLE001
            self._warn("delete", err)


class InMemoryResponseCache:
    """Deterministic cache for tests (TTL ignored)."""

    def __init__(self) -> None:
        self.store: dict[str, dict[str, Any]] = {}
        self.sets: list[tuple[str, int]] = []

    def get(self, key: str) -> dict[str, Any] | None:
        return self.store.get(key)

    def set(self, key: str, payload: dict[str, Any], ttl_seconds: int) -> None:
        self.store[key] = payload
        self.sets.append((key, ttl_seconds))

    def delete(self, *keys: str) -> None:
        for key in keys:
            self.store.pop(key, None)


_shared: RedisResponseCache | None = None


def get_response_cache() -> ResponseCache | None:
    """Process-wide Redis cache, or None when Redis is not configured."""
    global _shared
    settings = load_settings()
    if not settings.redis_url:
        return None
    if _shared is None:
        from redis import Redis

        _shared = RedisResponseCache(
            Redis.from_url(settings.redis_url, socket_connect_timeout=0.3, socket_timeout=0.3)
        )
    return _shared


def invalidate_match_responses(platform: str, match_id: str) -> None:
    """Drop the cached detail for a match after (re)ingestion; list caches expire within seconds."""
    cache = get_response_cache()
    if cache is not None:
        cache.delete(match_detail_key(platform, match_id))
