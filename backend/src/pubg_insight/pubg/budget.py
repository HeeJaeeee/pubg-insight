"""Shared PUBG request budget (one budget per API key, across every api and worker process).

PUBG limits rate-limited endpoints (players, seasons, lifetime, mastery, leaderboards) per API
key — 10 requests/minute on the default key — while /matches and telemetry are unlimited. Before
this module the client only *reacted* to 429s, and nothing coordinated the api and worker
processes, so a single first-time player page could spend the whole minute.

Design:
- A sliding 60 s window in Redis (sorted set + Lua, atomic across processes) counts every
  rate-limited request actually sent.
- Two priorities share it. Interactive requests (a visitor waiting on a page) may use the whole
  budget; background refreshes stop ``reserve`` requests short, so a burst of refresh jobs can
  never starve people who are actually on the site.
- PUBG's own headers are authoritative: ``X-RateLimit-Remaining: 0`` or a 429 blocks everyone
  until ``X-RateLimit-Reset`` (a unix timestamp).
- A caller waits up to ``max_wait_seconds`` for a slot, then gets ``PubgRateLimited`` with a
  truthful ``retry_after`` — the upstream request is simply never sent.
- If Redis is unavailable the budget falls back to a per-process window with a fraction of the
  limit, so an outage degrades throughput instead of flooding PUBG.
"""

from __future__ import annotations

import hashlib
import math
import threading
import time
import uuid
from collections import deque
from collections.abc import Callable, Mapping
from typing import Any, Literal, Protocol

from pubg_insight.pubg.errors import PubgRateLimited

Priority = Literal["interactive", "background"]

WINDOW_SECONDS = 60.0
# PUBG's minute is counted on its side; a little slack keeps our window from drifting ahead of it.
WINDOW_SLACK_SECONDS = 1.0
# A background job can sleep through a whole upstream window without rapid failures.
BACKGROUND_WAIT_SECONDS = 65.0

_ACQUIRE_LUA = """
local key = KEYS[1]
local block_key = KEYS[2]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
local blocked = redis.call('PTTL', block_key)
if blocked and blocked > 0 then
  return blocked
end
redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local n = redis.call('ZCARD', key)
if n < limit then
  redis.call('ZADD', key, now, member)
  redis.call('PEXPIRE', key, window)
  return 0
end
local entry = redis.call('ZRANGE', key, n - limit, n - limit, 'WITHSCORES')
local wait = math.floor(tonumber(entry[2]) + window - now) + 1
if wait < 1 then wait = 1 end
return wait
"""


class RequestBudget(Protocol):
    def acquire(self, priority: Priority, max_wait_seconds: float) -> None:
        """Reserve one rate-limited request or raise ``PubgRateLimited``."""
        ...

    def observe(self, status_code: int, headers: Mapping[str, str]) -> None:
        """Feed PUBG's X-RateLimit-* / Retry-After headers back into the budget."""
        ...


def reset_wait_seconds(headers: Mapping[str, str], now: float | None = None) -> float | None:
    """Seconds until PUBG resets the window: Retry-After, else X-RateLimit-Reset (unix timestamp)."""
    h = {k.lower(): v for k, v in headers.items()}
    retry = h.get("retry-after", "").strip()
    if retry.isdigit() and int(retry) > 0:
        return float(retry)
    reset = h.get("x-ratelimit-reset", "").strip()
    if reset.isdigit():
        value = int(reset)
        current = time.time() if now is None else now
        # PUBG sends an epoch timestamp; tolerate a relative value from other gateways
        wait = value - current if value > 1_000_000_000 else float(value)
        if wait > 0:
            return min(wait, WINDOW_SECONDS + WINDOW_SLACK_SECONDS)
    return None


def _block_from_headers(status_code: int, headers: Mapping[str, str], now: float | None = None) -> float | None:
    h = {k.lower(): v for k, v in headers.items()}
    remaining = h.get("x-ratelimit-remaining", "").strip()
    if status_code == 429 or (remaining.isdigit() and int(remaining) == 0):
        return reset_wait_seconds(headers, now) or (WINDOW_SECONDS if status_code == 429 else None)
    return None


class _Waiter:
    """Shared acquire loop: ask ``try_acquire`` for a slot, sleep for the returned wait, give up in time."""

    def __init__(self, sleep: Callable[[float], None] = time.sleep, clock: Callable[[], float] = time.monotonic) -> None:
        self._sleep = sleep
        self._clock = clock

    def run(self, try_acquire: Callable[[], float], max_wait_seconds: float) -> None:
        deadline = self._clock() + max(0.0, max_wait_seconds)
        while True:
            wait = try_acquire()
            if wait <= 0:
                return
            left = deadline - self._clock()
            if wait > left:
                raise PubgRateLimited(
                    "PUBG request budget exhausted",
                    retry_after=max(1, math.ceil(wait)),
                )
            self._sleep(wait)


class MemoryRequestBudget:
    """Process-local sliding window (tests, local dev, and the Redis-outage fallback)."""

    def __init__(
        self,
        limit_per_minute: int,
        reserve: int = 0,
        *,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._limit = max(1, limit_per_minute)
        self._reserve = max(0, min(reserve, self._limit - 1))
        self._clock = clock
        self._sent: deque[float] = deque()
        self._blocked_until = 0.0
        self._lock = threading.Lock()
        self._waiter = _Waiter(sleep=sleep, clock=clock)

    def _limit_for(self, priority: Priority) -> int:
        return self._limit if priority == "interactive" else self._limit - self._reserve

    def _try(self, priority: Priority) -> float:
        with self._lock:
            now = self._clock()
            if self._blocked_until > now:
                return self._blocked_until - now
            window = WINDOW_SECONDS + WINDOW_SLACK_SECONDS
            while self._sent and self._sent[0] <= now - window:
                self._sent.popleft()
            limit = self._limit_for(priority)
            if len(self._sent) < limit:
                self._sent.append(now)
                return 0.0
            return max(0.001, self._sent[len(self._sent) - limit] + window - now)

    def acquire(self, priority: Priority, max_wait_seconds: float) -> None:
        self._waiter.run(lambda: self._try(priority), max_wait_seconds)

    def peek_wait_seconds(self, priority: Priority) -> float:
        """Seconds until a slot would be free, without taking one (for ETAs)."""
        with self._lock:
            now = self._clock()
            if self._blocked_until > now:
                return self._blocked_until - now
            window = WINDOW_SECONDS + WINDOW_SLACK_SECONDS
            live = [t for t in self._sent if t > now - window]
            limit = self._limit_for(priority)
            return 0.0 if len(live) < limit else max(0.0, live[len(live) - limit] + window - now)

    def observe(self, status_code: int, headers: Mapping[str, str]) -> None:
        block = _block_from_headers(status_code, headers)
        if block:
            with self._lock:
                self._blocked_until = max(self._blocked_until, self._clock() + block)


LimitSource = Literal["override", "observed", "configured"]
# hourly usage counters are kept a little over two days (the admin panel shows the last 24 h)
USAGE_TTL_SECONDS = 49 * 3600
# every process re-reads the effective limit (override / PUBG's header) this often
LIMIT_REFRESH_SECONDS = 10.0
MAX_LIMIT_PER_MINUTE = 100_000
USAGE_FIELDS = ("metered", "matches", "telemetry", "throttled")


def _hour_bucket(ts: float) -> str:
    return time.strftime("%Y%m%d%H", time.gmtime(ts))


def _header_limit(headers: Mapping[str, str]) -> int | None:
    h = {k.lower(): v for k, v in headers.items()}
    raw = h.get("x-ratelimit-limit", "").strip()
    if raw.isdigit() and 0 < int(raw) <= MAX_LIMIT_PER_MINUTE:
        return int(raw)
    return None


class RedisRequestBudget:
    """Cross-process budget in Redis.

    Keys (``{key-id}`` = sha256(api key)[:16]):
    - ``cache:pubg-budget:{key-id}``           sliding window (ZSET) + ``:blocked`` (PUBG said wait)
    - ``cache:pubg-budget:{key-id}:observed``  last X-RateLimit-Limit / -Remaining / -Reset seen
    - ``cache:pubg-usage:{key-id}:{YYYYMMDDHH}`` hourly call counters (UTC), 49 h TTL
    - ``config:pubg-rate-limit:{key-id}``       administrator's per-minute limit override

    Effective per-minute limit: administrator override, else the limit PUBG reports in
    ``X-RateLimit-Limit`` (so an approved raise is picked up automatically), else the configured
    ``PUBG_RATE_LIMIT_PER_MINUTE``. The visitor reserve scales with it.
    """

    def __init__(
        self,
        redis_client: Any,
        api_key: str | None,
        limit_per_minute: int,
        reserve: int = 0,
        *,
        fallback: MemoryRequestBudget | None = None,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.time,
    ) -> None:
        key_id = hashlib.sha256((api_key or "anonymous").encode("utf-8")).hexdigest()[:16]
        self._key = f"cache:pubg-budget:{key_id}"
        self._block_key = f"{self._key}:blocked"
        self._observed_key = f"{self._key}:observed"
        self._usage_prefix = f"cache:pubg-usage:{key_id}"
        self._override_key = f"config:pubg-rate-limit:{key_id}"
        self._redis = redis_client
        self._configured_limit = max(1, limit_per_minute)
        self._configured_reserve = max(0, min(reserve, self._configured_limit - 1))
        self._limit = self._configured_limit
        self._reserve = self._configured_reserve
        self._limit_source: LimitSource = "configured"
        self._limit_checked_at = float("-inf")
        self._clock = clock
        self._script = redis_client.register_script(_ACQUIRE_LUA)
        # outage fallback: this process alone may use a third of the budget
        self._fallback = fallback or MemoryRequestBudget(max(1, self._configured_limit // 3), 0, sleep=sleep)
        self._waiter = _Waiter(sleep=sleep)

    # ---------------------------------------------------------------- effective limit

    def _reserve_for(self, limit: int) -> int:
        scaled = round(self._configured_reserve * limit / self._configured_limit)
        return max(0, min(scaled, limit - 1))

    def _refresh_limit(self, force: bool = False) -> None:
        from redis.exceptions import RedisError

        now = self._clock()
        if not force and now - self._limit_checked_at < LIMIT_REFRESH_SECONDS:
            return
        self._limit_checked_at = now
        try:
            override_raw, observed_raw = self._redis.get(self._override_key), self._redis.hget(self._observed_key, "limit")
        except RedisError:
            return
        override = _limit_value(override_raw)
        observed = _limit_value(observed_raw)
        if override is not None:
            self._limit, self._limit_source = override, "override"
        elif observed is not None:
            self._limit, self._limit_source = observed, "observed"
        else:
            self._limit, self._limit_source = self._configured_limit, "configured"
        self._reserve = self._reserve_for(self._limit)

    def effective_limit(self) -> tuple[int, int, LimitSource]:
        """(per-minute limit, visitor reserve, where the limit comes from)."""
        self._refresh_limit()
        return self._limit, self._reserve, self._limit_source

    def set_limit_override(self, limit: int | None) -> None:
        """Administrator's per-minute limit (None clears it). Applies to every process within 10 s."""
        if limit is None:
            self._redis.delete(self._override_key)
        else:
            if not 1 <= limit <= MAX_LIMIT_PER_MINUTE:
                raise ValueError("limit out of range")
            self._redis.set(self._override_key, str(int(limit)))
        self._refresh_limit(force=True)

    # ---------------------------------------------------------------- usage counters

    def _record(self, field: str) -> None:
        from redis.exceptions import RedisError

        key = f"{self._usage_prefix}:{_hour_bucket(self._clock())}"
        try:
            pipe = self._redis.pipeline()
            pipe.hincrby(key, field, 1)
            pipe.expire(key, USAGE_TTL_SECONDS)
            pipe.execute()
        except RedisError:
            return

    def record_unmetered(self, kind: Literal["matches", "telemetry"]) -> None:
        """Count a /matches or telemetry download (PUBG does not rate-limit these)."""
        self._record(kind)

    def usage_snapshot(self, hours: int = 24) -> dict[str, Any]:
        """Admin view: effective limit, requests in the current window, hourly counts (newest last)."""
        self._refresh_limit(force=True)
        now = self._clock()
        window_ms = int((WINDOW_SECONDS + WINDOW_SLACK_SECONDS) * 1000)
        now_ms = int(now * 1000)
        buckets = [_hour_bucket(now - 3600 * i) for i in range(hours - 1, -1, -1)]
        pipe = self._redis.pipeline()
        pipe.zcount(self._key, now_ms - window_ms, "+inf")
        pipe.pttl(self._block_key)
        pipe.hgetall(self._observed_key)
        pipe.get(self._override_key)
        for bucket in buckets:
            pipe.hgetall(f"{self._usage_prefix}:{bucket}")
        results = pipe.execute()
        window_used, blocked_ms, observed, override = results[:4]
        observed = {_text(k): _text(v) for k, v in (observed or {}).items()}
        hourly = []
        for bucket, counts in zip(buckets, results[4:], strict=True):
            decoded = {_text(k): _positive_int(v) or 0 for k, v in (counts or {}).items()}
            hourly.append({"hour": bucket, **{f: decoded.get(f, 0) for f in USAGE_FIELDS}})
        return {
            "limit_per_minute": self._limit,
            "interactive_reserve": self._reserve,
            "limit_source": self._limit_source,
            "configured_limit_per_minute": self._configured_limit,
            "override_limit_per_minute": _limit_value(override),
            "observed_limit_per_minute": _limit_value(observed.get("limit")),
            "observed_remaining": _nonnegative_int(observed.get("remaining")),
            "observed_reset_at": _nonnegative_int(observed.get("reset")),
            "observed_at": _nonnegative_int(observed.get("at")),
            "window_used": int(window_used or 0),
            "blocked_seconds": max(0, int(blocked_ms or 0)) / 1000.0,
            "hourly": hourly,
        }

    def _try(self, priority: Priority) -> float:
        self._refresh_limit()
        limit = self._limit if priority == "interactive" else self._limit - self._reserve
        window_ms = int((WINDOW_SECONDS + WINDOW_SLACK_SECONDS) * 1000)
        now_ms = int(time.time() * 1000)
        wait_ms = self._script(
            keys=[self._key, self._block_key],
            args=[now_ms, window_ms, limit, f"{now_ms}:{uuid.uuid4().hex}"],
        )
        return int(wait_ms) / 1000.0

    def acquire(self, priority: Priority, max_wait_seconds: float) -> None:
        from redis.exceptions import RedisError

        try:
            self._waiter.run(lambda: self._try(priority), max_wait_seconds)
        except RedisError:
            self._fallback.acquire(priority, max_wait_seconds)

    def peek_wait_seconds(self, priority: Priority) -> float:
        """Seconds until a slot would be free, without taking one (for ETAs); 0 on errors."""
        from redis.exceptions import RedisError

        self._refresh_limit()
        limit = self._limit if priority == "interactive" else self._limit - self._reserve
        window_ms = int((WINDOW_SECONDS + WINDOW_SLACK_SECONDS) * 1000)
        now_ms = int(time.time() * 1000)
        try:
            blocked = int(self._redis.pttl(self._block_key) or 0)
            if blocked > 0:
                return blocked / 1000.0
            entries = self._redis.zrangebyscore(self._key, now_ms - window_ms, "+inf", withscores=True)
        except RedisError:
            return 0.0
        if len(entries) < limit:
            return 0.0
        return max(0.0, (float(entries[len(entries) - limit][1]) + window_ms - now_ms) / 1000.0)

    def observe(self, status_code: int, headers: Mapping[str, str]) -> None:
        from redis.exceptions import RedisError

        self._record("metered")
        if status_code == 429:
            self._record("throttled")
        self._store_observed(headers)
        block = _block_from_headers(status_code, headers)
        if not block:
            return
        try:
            self._redis.set(self._block_key, "1", px=max(1, int(block * 1000)))
        except RedisError:
            self._fallback.observe(status_code, headers)

    def _store_observed(self, headers: Mapping[str, str]) -> None:
        """Remember PUBG's own view of the key (limit / remaining / reset) for the admin panel."""
        from redis.exceptions import RedisError

        h = {k.lower(): v.strip() for k, v in headers.items()}
        limit = _header_limit(headers)
        if limit is None:
            return
        mapping = {"limit": str(limit), "at": str(int(self._clock()))}
        if h.get("x-ratelimit-remaining", "").isdigit():
            mapping["remaining"] = h["x-ratelimit-remaining"]
        if h.get("x-ratelimit-reset", "").isdigit():
            mapping["reset"] = h["x-ratelimit-reset"]
        try:
            pipe = self._redis.pipeline()
            pipe.delete(self._observed_key)
            pipe.hset(self._observed_key, mapping=mapping)
            pipe.expire(self._observed_key, USAGE_TTL_SECONDS)
            pipe.execute()
        except RedisError:
            return


def _text(value: Any) -> str:
    return value.decode("utf-8", "replace") if isinstance(value, bytes) else str(value)


def _positive_int(value: Any) -> int | None:
    if value is None:
        return None
    text = _text(value).strip()
    if text.isdigit() and 0 < int(text) <= MAX_LIMIT_PER_MINUTE * 1000:
        return int(text)
    return None


def _limit_value(value: Any) -> int | None:
    parsed = _positive_int(value)
    return parsed if parsed is not None and parsed <= MAX_LIMIT_PER_MINUTE else None


def _nonnegative_int(value: Any) -> int | None:
    if value is None:
        return None
    text = _text(value).strip()
    return int(text) if text.isdigit() else None


_budget: RequestBudget | None = None
_budget_lock = threading.Lock()


def get_request_budget() -> RequestBudget:
    """Process-wide budget: Redis-backed when REDIS_URL is set, otherwise per-process."""
    global _budget
    if _budget is not None:
        return _budget
    with _budget_lock:
        if _budget is None:
            from pubg_insight.settings import load_settings

            settings = load_settings()
            limit = settings.pubg_rate_limit_per_minute
            reserve = settings.pubg_rate_limit_interactive_reserve
            if settings.redis_url:
                from redis import Redis

                client = Redis.from_url(settings.redis_url, socket_timeout=0.5, socket_connect_timeout=0.5)
                _budget = RedisRequestBudget(client, settings.pubg_api_key, limit, reserve)
            else:
                _budget = MemoryRequestBudget(limit, reserve)
    return _budget
