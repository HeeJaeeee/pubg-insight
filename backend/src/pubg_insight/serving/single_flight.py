"""Cross-process single-flight for rate-limited PUBG reads.

A first visit fires the player, season, ranked and lifetime requests in parallel; each used to
look the unknown player up on PUBG by itself (up to 4 `get_player` calls for one person), and
cold season-catalog reads raced the same way. With single-flight the first request (the leader)
fetches and stores; the others wait for the leader to finish and then read what it stored.

Redis `SET NX PX` lock; if Redis is unavailable every caller is its own leader (the old
behaviour) — the shared request budget still bounds the upstream calls.
"""

from __future__ import annotations

import hashlib
import threading
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from typing import Any, TypeVar

T = TypeVar("T")

LOCK_TTL_MS = 15_000
FOLLOWER_WAIT_SECONDS = 8.0
POLL_SECONDS = 0.15


class SingleFlight:
    def __init__(self, redis_client: Any | None, *, sleep: Callable[[float], None] = time.sleep) -> None:
        self._redis = redis_client
        self._sleep = sleep
        self._local: dict[str, threading.Lock] = {}
        self._local_guard = threading.Lock()

    @staticmethod
    def _key(name: str) -> str:
        return f"cache:flight:{hashlib.sha256(name.encode('utf-8')).hexdigest()[:32]}"

    @contextmanager
    def _leader(self, name: str) -> Iterator[bool]:
        """Yields True when this caller should fetch; False when another caller is fetching."""
        if self._redis is None:
            yield True
            return
        from redis.exceptions import RedisError

        key = self._key(name)
        token = f"{time.time_ns()}"
        try:
            acquired = bool(self._redis.set(key, token, nx=True, px=LOCK_TTL_MS))
        except RedisError:
            yield True
            return
        try:
            yield acquired
        finally:
            if acquired:
                try:
                    # release only our own lock
                    if self._redis.get(key) in (token, token.encode()):
                        self._redis.delete(key)
                except RedisError:
                    pass

    def _wait_released(self, name: str, timeout: float) -> None:
        from redis.exceptions import RedisError

        key = self._key(name)
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            try:
                if not self._redis.exists(key):
                    return
            except RedisError:
                return
            self._sleep(POLL_SECONDS)

    def run(self, name: str, fetch: Callable[[], T], reread: Callable[[], T | None]) -> T:
        """Fetch once across processes. Followers wait for the leader, then ``reread``; if the
        leader stored nothing (failure) or took too long, the follower fetches itself."""
        with self._leader(name) as leader:
            if leader:
                return fetch()
        self._wait_released(name, FOLLOWER_WAIT_SECONDS)
        stored = reread()
        return stored if stored is not None else fetch()


_instance: SingleFlight | None = None


def get_single_flight() -> SingleFlight:
    global _instance
    if _instance is None:
        from pubg_insight.settings import load_settings

        settings = load_settings()
        client = None
        if settings.redis_url:
            from redis import Redis

            client = Redis.from_url(settings.redis_url, socket_timeout=0.5, socket_connect_timeout=0.5)
        _instance = SingleFlight(client)
    return _instance
