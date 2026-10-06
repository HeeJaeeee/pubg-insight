"""Server-side estimate of how long a player's first analysis still takes.

ETA = max(this player's remaining matches × seconds per full match job,
          jobs queued ahead × seconds per job of any kind)
      + (wait for the next PUBG request slot, when the shared budget is exhausted).

- Both averages are exponentially weighted and recorded by the worker after each job (full match =
  telemetry download + parse + store; header-only jobs are much shorter), so the estimate follows
  the real host and PUBG CDN speed instead of a constant.
- Work ahead is the ingestion queue length (the single worker processes it in order).
- The budget wait matters when the rate-limited summary calls are queued behind the limit.
Every Redis failure degrades to "no estimate" (the client then estimates from observed progress).
"""

from __future__ import annotations

import math
from typing import Any

EWMA_KEY = "cache:eta:match-job-seconds"
JOB_EWMA_KEY = "cache:eta:any-job-seconds"
EWMA_ALPHA = 0.2
DEFAULT_SECONDS_PER_MATCH = 2.5
MAX_ETA_SECONDS = 30 * 60
# The shown estimate deliberately over-shoots: finishing early feels fine, running out does not.
ETA_SAFETY_FACTOR = 1.5
ETA_MARGIN_SECONDS = 10


def _redis() -> Any | None:
    from pubg_insight.settings import load_settings

    url = load_settings().redis_url
    if not url:
        return None
    from redis import Redis

    return Redis.from_url(url, socket_timeout=0.3, socket_connect_timeout=0.3)


def record_job_seconds(seconds: float, *, full_match: bool, client: Any | None = None) -> None:
    """Fold one finished job into the moving averages (worker side, best effort)."""
    keys = (EWMA_KEY, JOB_EWMA_KEY) if full_match else (JOB_EWMA_KEY,)
    for key in keys:
        _fold(key, seconds, client)


def _fold(key: str, seconds: float, client: Any | None) -> None:
    if seconds <= 0 or seconds > 600:
        return
    try:
        from redis.exceptions import RedisError

        r = client or _redis()
        if r is None:
            return
        try:
            raw = r.get(key)
            current = float(raw) if raw is not None else seconds
            r.set(key, f"{current + EWMA_ALPHA * (seconds - current):.3f}", ex=7 * 24 * 3600)
        except (RedisError, ValueError):
            return
    except ImportError:
        return


def seconds_per_match(client: Any | None = None, key: str = EWMA_KEY) -> float:
    try:
        from redis.exceptions import RedisError

        r = client or _redis()
        if r is None:
            return DEFAULT_SECONDS_PER_MATCH
        raw = r.get(key)
        return float(raw) if raw is not None else DEFAULT_SECONDS_PER_MATCH
    except (ImportError, RedisError, ValueError):
        return DEFAULT_SECONDS_PER_MATCH


def queued_jobs(client: Any | None = None) -> int | None:
    try:
        from redis.exceptions import RedisError

        r = client or _redis()
        if r is None:
            return None
        from rq import Queue

        from pubg_insight.jobs.queue import DEFAULT_QUEUE_NAME

        return len(Queue(DEFAULT_QUEUE_NAME, connection=r))
    except (ImportError, RedisError, ValueError, AttributeError):
        return None


def worker_count(client: Any | None = None) -> int:
    """RQ workers listening on the ingestion queue (at least 1): jobs run in parallel."""
    try:
        from redis.exceptions import RedisError

        r = client or _redis()
        if r is None:
            return 1
        from rq import Queue, Worker

        from pubg_insight.jobs.queue import DEFAULT_QUEUE_NAME

        return max(1, int(Worker.count(connection=r, queue=Queue(DEFAULT_QUEUE_NAME, connection=r))))
    except (ImportError, RedisError, ValueError, AttributeError, TypeError):
        return 1


def estimate_seconds(
    remaining_matches: int,
    *,
    queued: int | None,
    per_match: float,
    per_job: float,
    budget_wait: float,
    workers: int = 1,
) -> int | None:
    """Pure estimate (unit-tested); None when nothing remains."""
    if remaining_matches <= 0:
        return None
    lanes = max(1, workers)
    # a single match cannot be split across workers: own matches run in ceil(n / workers) rounds
    own = math.ceil(remaining_matches / lanes) * per_match
    ahead = (queued or 0) * per_job / lanes
    # Generous on purpose: queue waits, retries and slow telemetry downloads are not in the
    # averages, and an estimate that runs out before the page opens reads as "stuck".
    work = max(own, ahead) * ETA_SAFETY_FACTOR + ETA_MARGIN_SECONDS
    return max(1, min(MAX_ETA_SECONDS, round(work + max(0.0, budget_wait))))


def jobs_ahead(platform: str, match_ids: list[str] | None, client: Any | None = None) -> int | None:
    """Jobs that run before this player's last pending match job (its queue position + 1).

    Jobs queued behind the player's own work do not delay it, so the whole queue length would
    overstate the wait. Falls back to the queue length when the positions cannot be read.
    """
    if not platform or not match_ids:
        return queued_jobs(client)
    try:
        from redis.exceptions import RedisError

        r = client or _redis()
        if r is None:
            return None
        from rq import Queue

        from pubg_insight.jobs.queue import DEFAULT_QUEUE_NAME, get_match_job_id

        q = Queue(DEFAULT_QUEUE_NAME, connection=r)
        positions = [q.get_job_position(get_match_job_id(platform, m)) for m in match_ids]
        found = [p for p in positions if p is not None]
        return (max(found) + 1) if found else 0
    except (ImportError, RedisError, ValueError, AttributeError, TypeError):
        return queued_jobs(client)


def analysis_eta_seconds(
    remaining_matches: int, *, platform: str = "", pending_match_ids: list[str] | None = None
) -> int | None:
    if remaining_matches <= 0:
        return None
    from pubg_insight.pubg.budget import get_request_budget

    budget = get_request_budget()
    peek = getattr(budget, "peek_wait_seconds", None)
    wait = float(peek("interactive")) if callable(peek) else 0.0
    return estimate_seconds(
        remaining_matches,
        queued=jobs_ahead(platform, pending_match_ids),
        per_match=seconds_per_match(),
        per_job=seconds_per_match(key=JOB_EWMA_KEY),
        budget_wait=wait,
        workers=worker_count(),
    )
