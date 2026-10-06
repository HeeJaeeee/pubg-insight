"""Round 16: a match whose analysis gave up is resolved (never waited on forever), and
informational issues do not make a fully analysed match look partial."""
from __future__ import annotations

from types import SimpleNamespace

import httpx

from pubg_insight.domain.ingestion import INFORMATIONAL_ISSUE_CODES, IngestionIssue
from pubg_insight.jobs.ingestion import _is_final_attempt
from pubg_insight.pubg.errors import PubgNotFoundError
from pubg_insight.services.product import _has_real_issues
from pubg_insight.serving.eta import estimate_seconds


def test_final_attempt_detection() -> None:
    retryable = httpx.ConnectTimeout("slow")
    assert _is_final_attempt(retryable, SimpleNamespace(retries_left=0)) is True
    assert _is_final_attempt(retryable, SimpleNamespace(retries_left=2)) is False
    assert _is_final_attempt(retryable, None) is True
    assert _is_final_attempt(PubgNotFoundError("gone"), SimpleNamespace(retries_left=3)) is True
    assert _is_final_attempt(ValueError("parser"), SimpleNamespace(retries_left=3)) is True


def test_duplicate_telemetry_is_informational_only() -> None:
    dup = IngestionIssue(issue_code="DUPLICATE_TELEMETRY_EVENT", issue_fingerprint="a")
    other = IngestionIssue(issue_code="TELEMETRY_TRUNCATED", issue_fingerprint="b")
    assert "DUPLICATE_TELEMETRY_EVENT" in INFORMATIONAL_ISSUE_CODES
    assert _has_real_issues([dup]) is False
    assert _has_real_issues([]) is False
    assert _has_real_issues([dup, other]) is True


def test_eta_is_generous() -> None:
    # 10 matches x 3 s = 30 s of measured work -> shown as 55 s
    assert estimate_seconds(10, queued=0, per_match=3.0, per_job=1.0, budget_wait=0) == 55


def test_header_backfill_goes_to_its_own_queue(monkeypatch) -> None:
    from unittest.mock import MagicMock

    import pubg_insight.jobs.queue as queue_mod

    seen: list[str] = []
    fake = MagicMock()
    fake.fetch_job.return_value = None

    def get_queue(redis_client=None, name=queue_mod.DEFAULT_QUEUE_NAME):
        seen.append(name)
        return fake

    monkeypatch.setattr(queue_mod, "get_queue", get_queue)
    queue_mod.enqueue_match_header_ingestion("steam", "m-1")
    assert seen == [queue_mod.BACKFILL_QUEUE_NAME]
    assert queue_mod.BACKFILL_QUEUE_NAME != queue_mod.DEFAULT_QUEUE_NAME


def test_jobs_ahead_counts_only_up_to_the_players_last_job() -> None:
    from unittest.mock import patch

    from pubg_insight.serving import eta

    class FakeQueue:
        def __init__(self, *_a, **_k) -> None:
            pass

        def get_job_position(self, job_id: str):
            return {"ingest-match-v1-steam-a": 3, "ingest-match-v1-steam-b": 7}.get(job_id)

    with patch("rq.Queue", FakeQueue):
        assert eta.jobs_ahead("steam", ["a", "b", "c"], client=object()) == 8
        assert eta.jobs_ahead("steam", ["c"], client=object()) == 0


def test_orphan_requeue_gives_up_after_the_attempt_cap(monkeypatch) -> None:
    from unittest.mock import MagicMock

    import pubg_insight.jobs.queue as queue_mod

    class FakeRedis:
        def __init__(self) -> None:
            self.kv: dict[str, int] = {}

        def set(self, key, value, nx=False, ex=None):
            return True  # throttle window always open in this test

        def incr(self, key):
            self.kv[key] = self.kv.get(key, 0) + 1
            return self.kv[key]

        def expire(self, key, ttl):
            return True

    r = FakeRedis()
    fake_queue = MagicMock()
    fake_queue.fetch_job.return_value = None
    enqueued: list[str] = []
    monkeypatch.setattr(queue_mod, "get_redis_client", lambda: r)
    monkeypatch.setattr(queue_mod, "get_queue", lambda client=None, name=None: fake_queue)
    monkeypatch.setattr(queue_mod, "enqueue_match_ingestion", lambda p, m, a, queue=None: enqueued.append(m))
    results = [queue_mod.requeue_orphan_matches("steam", ["x"], "acc") for _ in range(queue_mod.HEAL_MAX_ATTEMPTS + 1)]
    assert enqueued == ["x"] * queue_mod.HEAL_MAX_ATTEMPTS
    assert results[-1] == ["x"] and all(r == [] for r in results[:-1])
