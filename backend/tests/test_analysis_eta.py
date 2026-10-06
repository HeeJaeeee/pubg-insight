"""Round 13: server-side analysis ETA (measured job time x queue + PUBG request-slot wait)."""

from __future__ import annotations

from pubg_insight.pubg.budget import MemoryRequestBudget
from pubg_insight.serving.eta import (
    EWMA_KEY,
    JOB_EWMA_KEY,
    estimate_seconds,
    record_job_seconds,
    seconds_per_match,
)


class FakeRedis:
    def __init__(self) -> None:
        self.data: dict[str, str] = {}

    def get(self, key: str) -> str | None:
        return self.data.get(key)

    def set(self, key: str, value: str, ex: int | None = None) -> None:
        self.data[key] = value


def test_estimate_uses_the_larger_of_own_matches_and_queue_ahead_plus_budget_wait() -> None:
    # 8 own full matches at 3 s = 24 s (x1.5 + 10 s margin); 20 queued jobs at 0.5 s = 10 s -> own work dominates
    assert estimate_seconds(8, queued=20, per_match=3.0, per_job=0.5, budget_wait=0) == 46
    # a long queue of other players' jobs dominates
    assert estimate_seconds(2, queued=100, per_match=3.0, per_job=1.0, budget_wait=0) == 160
    # the next PUBG request slot is 12 s away -> added
    assert estimate_seconds(8, queued=None, per_match=3.0, per_job=1.0, budget_wait=12.4) == 58
    assert estimate_seconds(0, queued=5, per_match=3.0, per_job=1.0, budget_wait=0) is None


def test_worker_measurements_move_the_averages() -> None:
    r = FakeRedis()
    record_job_seconds(4.0, full_match=True, client=r)
    record_job_seconds(0.5, full_match=False, client=r)
    assert seconds_per_match(r) == 4.0
    assert 3.2 < seconds_per_match(r, key=JOB_EWMA_KEY) < 3.4  # 4.0 then folded towards 0.5
    record_job_seconds(9999, full_match=True, client=r)  # outliers are ignored
    assert float(r.data[EWMA_KEY]) == 4.0


def test_budget_peek_reports_the_wait_without_taking_a_slot() -> None:
    t = [1000.0]
    budget = MemoryRequestBudget(2, clock=lambda: t[0], sleep=lambda s: None)
    assert budget.peek_wait_seconds("interactive") == 0
    budget.acquire("interactive", 0)
    budget.acquire("interactive", 0)
    wait = budget.peek_wait_seconds("interactive")
    assert 59 < wait <= 61
    assert budget.peek_wait_seconds("interactive") == wait  # peeking is free


def test_parallel_workers_divide_the_work() -> None:
    from pubg_insight.serving.eta import estimate_seconds

    one = estimate_seconds(12, queued=12, per_match=2.0, per_job=2.0, budget_wait=0.0)
    three = estimate_seconds(12, queued=12, per_match=2.0, per_job=2.0, budget_wait=0.0, workers=3)
    assert one == 46 and three == 22
    # fewer matches than workers still take one full match round
    assert estimate_seconds(1, queued=0, per_match=2.0, per_job=2.0, budget_wait=0.0, workers=3) == 13

