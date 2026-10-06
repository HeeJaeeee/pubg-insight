from __future__ import annotations

import hashlib
from contextlib import suppress

import httpx
from redis import Redis
from redis.exceptions import RedisError
from rq import Queue
from rq.exceptions import NoSuchJobError
from rq.job import Job, Retry
from rq.serializers import JSONSerializer

from pubg_insight.pubg.errors import (
    PubgAuthenticationError,
    PubgNotFoundError,
    PubgPermanentError,
    PubgRateLimited,
    PubgTransientError,
    PubgValidationError,
)
from pubg_insight.settings import load_settings

DEFAULT_QUEUE_NAME = "pubg-insight"
# Older-history backfill (header-only match documents, up to ~1000 per player) waits in its own
# queue. Workers drain DEFAULT_QUEUE_NAME first, so a visitor's recent matches are never stuck
# behind someone else's backfill.
BACKFILL_QUEUE_NAME = "pubg-insight-backfill"
PLAYER_JOB_TIMEOUT = 120
MATCH_JOB_TIMEOUT = 180
MATCH_HEADER_JOB_TIMEOUT = 60
SUMMARY_REFRESH_JOB_TIMEOUT = 120
SUMMARY_REFRESH_KINDS = frozenset({"season", "ranked", "lifetime", "mastery", "leaderboard"})
RETRY_ATTEMPTS = 3
RETRY_INTERVALS = [10, 30, 60]


def get_player_job_id(platform: str, player_name: str) -> str:
    """Generate deterministic, privacy-preserving job ID without raw player-name in Redis key."""
    normalized = player_name.strip().lower()
    h = hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:16]
    return f"ingest-player-v1-{platform.strip()}-{h}"


def get_match_job_id(platform: str, match_id: str) -> str:
    """Generate deterministic match job ID."""
    return f"ingest-match-v1-{platform.strip()}-{match_id.strip()}"


def get_match_header_job_id(platform: str, match_id: str) -> str:
    """Deterministic header-only (match document, no telemetry) job ID."""
    return f"ingest-match-header-v1-{platform.strip()}-{match_id.strip()}"


def get_summary_refresh_job_id(
    kind: str,
    platform: str,
    player_name: str,
    season_id: str | None,
) -> str:
    """Generate deterministic refresh ID without exposing player/season values."""

    normalized_kind = kind.strip().lower()
    if normalized_kind not in SUMMARY_REFRESH_KINDS:
        raise ValueError(f"unsupported summary refresh kind: {kind}")
    normalized_platform = platform.strip().lower()
    material = "|".join(
        (
            normalized_kind,
            normalized_platform,
            player_name.strip().lower(),
            (season_id or "").strip().lower(),
        )
    )
    digest = hashlib.sha256(material.encode("utf-8")).hexdigest()[:20]
    return f"refresh-summary-v1-{normalized_kind}-{normalized_platform}-{digest}"


def is_retryable_error(exc: Exception) -> bool:
    """Determine whether an error qualifies for bounded RQ retries."""
    if isinstance(
        exc,
        (
            PubgNotFoundError,
            PubgAuthenticationError,
            PubgValidationError,
            PubgPermanentError,
        ),
    ):
        return False

    return isinstance(
        exc,
        (
            PubgTransientError,
            PubgRateLimited,
            httpx.TimeoutException,
            httpx.NetworkError,
        ),
    )


def get_redis_client() -> Redis:
    """Initialize Redis client using application settings."""
    settings = load_settings()
    url = settings.redis_url or "redis://:change-me-local-only@127.0.0.1:56379/0"
    return Redis.from_url(url)


def get_queue(redis_client: Redis | None = None, name: str = DEFAULT_QUEUE_NAME) -> Queue:
    """Get configured RQ Queue using JSONSerializer."""
    client = redis_client or get_redis_client()
    return Queue(name=name, connection=client, serializer=JSONSerializer)


def enqueue_player_ingestion(
    platform: str,
    player_name: str,
    queue: Queue | None = None,
) -> Job:
    """Enqueue player discovery job with deterministic ID, timeout, and retry policy."""
    q = queue or get_queue()
    job_id = get_player_job_id(platform, player_name)

    with suppress(NoSuchJobError, RedisError):
        existing = q.fetch_job(job_id)
        if existing is not None and existing.get_status() in ("queued", "started", "deferred", "scheduled"):
            return existing

    from pubg_insight.jobs.ingestion import ingest_player_job

    return q.enqueue(
        ingest_player_job,
        platform,
        player_name,
        job_id=job_id,
        job_timeout=PLAYER_JOB_TIMEOUT,
        retry=Retry(max=RETRY_ATTEMPTS, interval=RETRY_INTERVALS),
    )


def enqueue_summary_refresh(
    kind: str,
    platform: str,
    player_name: str,
    season_id: str | None,
    queue: Queue | None = None,
) -> Job:
    """Enqueue one deduplicated normalized summary refresh."""

    q = queue or get_queue()
    job_id = get_summary_refresh_job_id(kind, platform, player_name, season_id)

    with suppress(NoSuchJobError, RedisError):
        existing = q.fetch_job(job_id)
        if existing is not None and existing.get_status() in (
            "queued",
            "started",
            "deferred",
            "scheduled",
        ):
            return existing

    from pubg_insight.jobs.ingestion import refresh_summary_job

    return q.enqueue(
        refresh_summary_job,
        kind,
        platform,
        player_name,
        season_id,
        job_id=job_id,
        job_timeout=SUMMARY_REFRESH_JOB_TIMEOUT,
        retry=Retry(max=RETRY_ATTEMPTS, interval=RETRY_INTERVALS),
    )


def enqueue_match_ingestion(
    platform: str,
    match_id: str,
    player_account_id: str,
    queue: Queue | None = None,
) -> Job:
    """Enqueue per-match ingestion job with deterministic ID, timeout, and retry policy."""
    q = queue or get_queue()
    job_id = get_match_job_id(platform, match_id)

    with suppress(NoSuchJobError, RedisError):
        existing = q.fetch_job(job_id)
        if existing is not None and existing.get_status() in ("queued", "started", "deferred", "scheduled"):
            return existing

    from pubg_insight.jobs.ingestion import ingest_match_job

    return q.enqueue(
        ingest_match_job,
        platform,
        match_id,
        player_account_id,
        job_id=job_id,
        job_timeout=MATCH_JOB_TIMEOUT,
        retry=Retry(max=RETRY_ATTEMPTS, interval=RETRY_INTERVALS),
    )


def enqueue_match_header_ingestion(
    platform: str,
    match_id: str,
    queue: Queue | None = None,
) -> Job:
    """Enqueue a header-only match job (match document only; fills per-mode history)."""
    q = queue or get_queue(name=BACKFILL_QUEUE_NAME)
    job_id = get_match_header_job_id(platform, match_id)

    with suppress(NoSuchJobError, RedisError):
        existing = q.fetch_job(job_id)
        if existing is not None and existing.get_status() in ("queued", "started", "deferred", "scheduled"):
            return existing

    from pubg_insight.jobs.ingestion import ingest_match_header_job

    return q.enqueue(
        ingest_match_header_job,
        platform,
        match_id,
        job_id=job_id,
        job_timeout=MATCH_HEADER_JOB_TIMEOUT,
        retry=Retry(max=RETRY_ATTEMPTS, interval=RETRY_INTERVALS),
    )

# A recent match without any stored row and without an active job is orphaned (e.g. its worker
# was killed mid-job). It is re-queued at most once per HEAL_INTERVAL_SECONDS per match.
HEAL_INTERVAL_SECONDS = 90
# After this many re-queues a match is given up (marked failed): a job the kernel kills (out of
# memory) never reaches its own failure handler, and re-queuing it forever would loop.
HEAL_MAX_ATTEMPTS = 3
HEAL_ATTEMPT_TTL_SECONDS = 24 * 3600


def requeue_orphan_matches(platform: str, match_ids: list[str], account_id: str) -> list[str]:
    """Queue full analysis again for matches that have neither a stored row nor an active job.

    Returns the matches that already used HEAL_MAX_ATTEMPTS re-queues: the caller marks them failed.
    """
    if not match_ids:
        return []
    client = get_redis_client()
    q = get_queue(client)
    give_up: list[str] = []
    for match_id in match_ids:
        try:
            if not client.set(f"cache:heal:match:{platform}:{match_id}", "1", nx=True, ex=HEAL_INTERVAL_SECONDS):
                continue
            with suppress(NoSuchJobError):
                job = q.fetch_job(get_match_job_id(platform, match_id))
                if job is not None and job.get_status() in ("queued", "started", "deferred", "scheduled"):
                    continue
            attempts_key = f"cache:heal:attempts:{platform}:{match_id}"
            attempts = int(client.incr(attempts_key))
            client.expire(attempts_key, HEAL_ATTEMPT_TTL_SECONDS)
            if attempts > HEAL_MAX_ATTEMPTS:
                give_up.append(match_id)
                continue
            enqueue_match_ingestion(platform, match_id, account_id, queue=q)
        except RedisError:
            break
    return give_up
