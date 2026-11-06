from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Event, Lock
from unittest.mock import MagicMock

import httpx
import pytest
from redis.exceptions import ConnectionError as RedisConnectionError
from rq.job import Job

from pubg_insight.jobs import ingestion, queue
from pubg_insight.pubg.budget import MemoryRequestBudget
from pubg_insight.pubg.client import PubgClientConfig
from pubg_insight.pubg.errors import PubgRateLimited, PubgTransientError


def test_worker_sleeps_through_a_full_budget_window(monkeypatch: pytest.MonkeyPatch) -> None:
    now = [1000.0]
    sleeps: list[float] = []

    def sleep(seconds: float) -> None:
        sleeps.append(seconds)
        now[0] += seconds

    budget = MemoryRequestBudget(10, 3, clock=lambda: now[0], sleep=sleep)
    for _ in range(7):
        budget.acquire("background", 0)
    monkeypatch.setattr("pubg_insight.pubg.budget.get_request_budget", lambda: budget)
    client = ingestion._background_client(PubgClientConfig.for_test())
    client._http_client.close()
    client._http_client = httpx.Client(transport=httpx.MockTransport(
        lambda request: httpx.Response(200, json={"data": []})
    ))
    try:
        assert client.get_seasons("steam") == {"data": []}
        assert sleeps == [61.0]
    finally:
        client.close()


@pytest.mark.parametrize("kind", ["player", "summary"])
def test_metered_producers_use_a_separate_queue(kind: str, monkeypatch: pytest.MonkeyPatch) -> None:
    seen: list[str] = []
    q = MagicMock()
    q.fetch_job.return_value = None
    q.connection.ttl.return_value = -2

    def get_queue(redis_client=None, name="pubg-insight"):
        seen.append(name)
        return q

    monkeypatch.setattr(queue, "get_queue", get_queue)
    if kind == "player":
        queue.enqueue_player_ingestion("steam", "WiskyNINJA")
    else:
        queue.enqueue_summary_refresh("mastery", "steam", "WiskyNINJA", None)
    assert seen == ["pubg-insight-metered"]


@pytest.mark.parametrize("left,reset,want", [(3, 61, 64), (2, 5, 123), (1, None, 243), (0, 61, 483)])
def test_rate_limit_retry_and_cooldown_respect_reset_and_attempt(
    left: int, reset: int | None, want: int, monkeypatch: pytest.MonkeyPatch,
) -> None:
    job = Job("ingest-player-v1-steam-safe", connection=MagicMock())
    job.retries_left = left
    job.retry_intervals = [10, 30, 60]
    monkeypatch.setattr(queue, "randint", lambda low, high: 3, raising=False)
    queue.apply_rate_limit_backoff(job, PubgRateLimited("budget", retry_after=reset))
    if left:
        assert job.get_retry_interval() == want
        assert job.retries_left == left
    job.connection.set.assert_called_once_with(
        "cache:rq-rate-cooldown:ingest-player-v1-steam-safe", "1", ex=want
    )


def test_non_rate_limit_error_does_not_change_retry_policy() -> None:
    job = Job("safe", connection=MagicMock())
    job.retries_left = 3
    job.retry_intervals = [10, 30, 60]
    queue.apply_rate_limit_backoff(job, PubgTransientError("503"))
    assert job.get_retry_interval() == 10
    job.connection.set.assert_not_called()


def test_final_failed_job_is_scheduled_after_cooldown() -> None:
    q = MagicMock()
    existing = MagicMock()
    existing.get_status.return_value = "failed"
    q.fetch_job.return_value = existing
    q.connection.ttl.return_value = 61
    queue.enqueue_player_ingestion("steam", "WiskyNINJA", queue=q)
    q.enqueue.assert_not_called()
    args, kwargs = q.enqueue_in.call_args
    assert args[0] == timedelta(seconds=61)
    assert kwargs["job_id"] == "ingest-player-v1-steam-4573a95b540d3083"
    assert kwargs["retry"].max == 3


def test_scheduled_retry_is_not_replaced_or_given_new_attempts() -> None:
    q = MagicMock()
    existing = Job("existing", connection=MagicMock())
    existing.get_status = lambda: "scheduled"
    existing.retries_left = 1
    q.fetch_job.return_value = existing
    assert queue.enqueue_player_ingestion("steam", "WiskyNINJA", queue=q) is existing
    assert existing.retries_left == 1
    q.enqueue.assert_not_called()
    q.enqueue_in.assert_not_called()


def test_cooldown_store_failure_does_not_enqueue_more_work() -> None:
    q = MagicMock()
    q.fetch_job.return_value = None
    q.connection.ttl.side_effect = RedisConnectionError("offline")
    with pytest.raises(RedisConnectionError):
        queue.enqueue_player_ingestion("steam", "WiskyNINJA", queue=q)
    q.enqueue.assert_not_called()
    q.enqueue_in.assert_not_called()


@pytest.mark.parametrize("cooldown", [0, 61])
def test_concurrent_metered_producers_admit_one_job_without_resetting_retries(cooldown):
    class AdmissionQueue:
        def __init__(self):
            self.job = None
            self.writes = 0
            self.readers = 0
            self.read_gate = Event()
            self.mutex = Lock()
            self.connection = MagicMock()
            self.connection.ttl.return_value = cooldown
            self.connection.lock.side_effect = lambda *args, **kwargs: self.mutex

        def fetch_job(self, job_id):
            observed = self.job
            if observed is None:
                self.readers += 1
                if self.readers == 2:
                    self.read_gate.set()
                self.read_gate.wait(0.1)
            return observed

        def enqueue(self, *args, **kwargs):
            self.writes += 1
            job = MagicMock()
            job.get_status.return_value = "scheduled" if cooldown else "queued"
            job.retries_left = 1
            self.job = job
            return job

        def enqueue_in(self, delay, *args, **kwargs):
            assert delay == timedelta(seconds=61)
            return self.enqueue(*args, **kwargs)

    q = AdmissionQueue()
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: queue.enqueue_player_ingestion("steam", "WiskyNINJA", queue=q), range(2)))
    assert q.writes == 1
    assert results[0] is results[1]
    assert results[0].retries_left == 1
