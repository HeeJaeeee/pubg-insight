"""Round 12: shared PUBG request budget, header handling, client metering, single-flight."""

from __future__ import annotations

import contextlib
import threading
import time
from typing import Any

import httpx
import pytest

from pubg_insight.pubg.budget import MemoryRequestBudget, RedisRequestBudget, reset_wait_seconds
from pubg_insight.pubg.client import PubgClient, PubgClientConfig
from pubg_insight.pubg.errors import PubgRateLimited
from pubg_insight.pubg.rate_limit import parse_rate_limit_headers
from pubg_insight.serving.single_flight import SingleFlight
from pubg_insight.settings import Settings


class FakeClock:
    def __init__(self) -> None:
        self.t = 1000.0

    def now(self) -> float:
        return self.t

    def sleep(self, seconds: float) -> None:
        self.t += seconds


def test_background_leaves_reserved_slots_for_visitors() -> None:
    clock = FakeClock()
    budget = MemoryRequestBudget(10, reserve=3, clock=clock.now, sleep=clock.sleep)
    for _ in range(7):
        budget.acquire("background", 0)
    with pytest.raises(PubgRateLimited) as exc:
        budget.acquire("background", 0)
    assert 1 <= (exc.value.retry_after or 0) <= 61
    # visitors still get the 3 reserved slots in the same minute
    for _ in range(3):
        budget.acquire("interactive", 0)
    with pytest.raises(PubgRateLimited):
        budget.acquire("interactive", 0)


def test_waits_for_the_window_instead_of_sending() -> None:
    clock = FakeClock()
    budget = MemoryRequestBudget(2, clock=clock.now, sleep=clock.sleep)
    budget.acquire("interactive", 0)
    budget.acquire("interactive", 0)
    start = clock.t
    budget.acquire("interactive", 90)  # blocks (fake-sleeps) until the oldest slot leaves the window
    assert 59 <= clock.t - start <= 62


def test_pubg_headers_block_everyone_until_reset() -> None:
    clock = FakeClock()
    budget = MemoryRequestBudget(10, clock=clock.now, sleep=clock.sleep)
    budget.observe(200, {"X-RateLimit-Remaining": "0", "X-RateLimit-Reset": str(int(time.time()) + 20)})
    with pytest.raises(PubgRateLimited) as exc:
        budget.acquire("interactive", 0)
    assert 15 <= (exc.value.retry_after or 0) <= 21


def test_reset_header_is_an_epoch_timestamp_not_seconds() -> None:
    now = 1_790_000_000.0
    assert reset_wait_seconds({"X-RateLimit-Reset": str(int(now) + 12)}, now=now) == 12
    assert reset_wait_seconds({"Retry-After": "7"}, now=now) == 7
    state = parse_rate_limit_headers({"X-RateLimit-Remaining": "0", "X-RateLimit-Reset": "1790000030"}, status_code=200)
    assert state.reset_seconds is not None and state.reset_seconds < 10**6  # a duration, not an epoch


class FakeRedis:
    """Minimal Redis for the Lua budget script: evaluated in Python with the same semantics."""

    def __init__(self) -> None:
        self.zsets: dict[str, list[tuple[int, str]]] = {}
        self.blocked_until_ms: dict[str, int] = {}

    def register_script(self, _lua: str) -> Any:
        def run(keys: list[str], args: list[Any]) -> int:
            key, block_key = keys
            now, window, limit, member = int(args[0]), int(args[1]), int(args[2]), str(args[3])
            if self.blocked_until_ms.get(block_key, 0) > now:
                return self.blocked_until_ms[block_key] - now
            entries = [e for e in self.zsets.get(key, []) if e[0] > now - window]
            self.zsets[key] = entries
            if len(entries) < limit:
                entries.append((now, member))
                return 0
            return max(1, entries[len(entries) - limit][0] + window - now + 1)

        return run

    # --- plain keys / hashes (round 17: limit override, observed headers, hourly usage) ---
    def set(self, key: str, value: str, px: int | None = None) -> None:
        if px is not None:
            self.blocked_until_ms[key] = int(time.time() * 1000) + px
        else:
            self.kv[key] = value

    @property
    def kv(self) -> dict[str, str]:
        return self.__dict__.setdefault("_kv", {})

    @property
    def hashes(self) -> dict[str, dict[str, str]]:
        return self.__dict__.setdefault("_hashes", {})

    def get(self, key: str) -> str | None:
        return self.kv.get(key)

    def delete(self, key: str) -> None:
        self.kv.pop(key, None)
        self.hashes.pop(key, None)

    def hget(self, key: str, field: str) -> str | None:
        return self.hashes.get(key, {}).get(field)

    def hgetall(self, key: str) -> dict[str, str]:
        return dict(self.hashes.get(key, {}))

    def hset(self, key: str, mapping: dict[str, str]) -> None:
        self.hashes.setdefault(key, {}).update(mapping)

    def hincrby(self, key: str, field: str, amount: int) -> None:
        h = self.hashes.setdefault(key, {})
        h[field] = str(int(h.get(field, "0")) + amount)

    def expire(self, _key: str, _seconds: int) -> None:
        return None

    def zcount(self, key: str, low: int, _high: str) -> int:
        return len([e for e in self.zsets.get(key, []) if e[0] >= low])

    def pttl(self, key: str) -> int:
        left = self.blocked_until_ms.get(key, 0) - int(time.time() * 1000)
        return left if left > 0 else -2

    def pipeline(self) -> Any:
        redis = self

        class Pipe:
            def __init__(self) -> None:
                self.calls: list[Any] = []

            def __getattr__(self, name: str) -> Any:
                def queue(*args: Any, **kwargs: Any) -> Pipe:
                    self.calls.append((name, args, kwargs))
                    return self

                return queue

            def execute(self) -> list[Any]:
                return [getattr(redis, name)(*args, **kwargs) for name, args, kwargs in self.calls]

        return Pipe()


def test_redis_budget_is_one_window_for_every_process() -> None:
    redis = FakeRedis()
    api = RedisRequestBudget(redis, "key", 10, reserve=3, sleep=lambda s: None)
    worker = RedisRequestBudget(redis, "key", 10, reserve=3, sleep=lambda s: None)
    for _ in range(4):
        api.acquire("interactive", 0)
    for _ in range(3):
        worker.acquire("background", 0)
    with pytest.raises(PubgRateLimited):
        worker.acquire("background", 0)  # 7 used: background ceiling reached
    api.acquire("interactive", 0)
    worker.observe(429, {"Retry-After": "30"})
    with pytest.raises(PubgRateLimited):
        api.acquire("interactive", 0)  # a PUBG 429 seen by one process blocks all


def _client(budget: MemoryRequestBudget, calls: list[str]) -> PubgClient:
    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.path)
        return httpx.Response(200, json={"data": []}, headers={"X-RateLimit-Remaining": "9"})

    config = PubgClientConfig.from_settings(Settings(environment="test", database_url=None, redis_url=None, pubg_api_key="k"))
    return PubgClient(config, transport=httpx.MockTransport(handler), budget=budget, priority="background")


def test_client_meters_rate_limited_endpoints_only() -> None:
    clock = FakeClock()
    budget = MemoryRequestBudget(10, reserve=9, clock=clock.now, sleep=clock.sleep)  # background: 1/min
    calls: list[str] = []
    client = _client(budget, calls)
    client.get_seasons("steam")
    with pytest.raises(PubgRateLimited):
        client.get_seasons("steam")  # never sent
    assert calls == ["/shards/steam/seasons"]
    # /matches is not rate limited by PUBG and must not consume or wait for budget
    with contextlib.suppress(Exception):  # payload shape irrelevant here
        client.get_match("steam", "0f0f0f0f-0000-0000-0000-000000000000")
    assert calls[-1].startswith("/shards/steam/matches/")


def test_single_flight_followers_reuse_the_leaders_result() -> None:
    class LockRedis:
        def __init__(self) -> None:
            self.data: dict[str, str] = {}
            self.lock = threading.Lock()

        def set(self, key: str, value: str, nx: bool, px: int) -> bool:
            with self.lock:
                if nx and key in self.data:
                    return False
                self.data[key] = value
                return True

        def get(self, key: str) -> str | None:
            return self.data.get(key)

        def delete(self, key: str) -> None:
            self.data.pop(key, None)

        def exists(self, key: str) -> int:
            return int(key in self.data)

    flight = SingleFlight(LockRedis(), sleep=lambda s: time.sleep(0.01))
    fetches: list[int] = []
    stored: dict[str, str] = {}

    def fetch() -> str:
        fetches.append(1)
        time.sleep(0.1)
        stored["v"] = "player"
        return "player"

    results: list[str] = []
    threads = [
        threading.Thread(target=lambda: results.append(flight.run("player:steam:x", fetch, lambda: stored.get("v"))))
        for _ in range(4)
    ]
    for th in threads:
        th.start()
    for th in threads:
        th.join()
    assert results == ["player"] * 4
    assert len(fetches) == 1  # 4 parallel first-visit requests -> one PUBG lookup
