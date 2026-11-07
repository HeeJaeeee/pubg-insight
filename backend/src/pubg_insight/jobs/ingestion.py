from __future__ import annotations

import logging
from contextlib import closing
from time import perf_counter

from rq.job import Job, get_current_job

from pubg_insight.jobs.queue import (
    apply_rate_limit_backoff,
    enqueue_match_header_ingestion,
    enqueue_match_ingestion,
    is_retryable_error,
)
from pubg_insight.observability import emit_event
from pubg_insight.pubg.client import PubgClient, PubgClientConfig
from pubg_insight.pubg.ingestion import IngestionService
from pubg_insight.repositories.database import session_scope
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.serving.eta import record_job_seconds
from pubg_insight.serving.response_cache import invalidate_match_responses
from pubg_insight.settings import load_settings


def _background_client(config: PubgClientConfig) -> PubgClient:
    """Worker PUBG client: background priority on the shared budget (never takes the reserved
    visitor slots); sleeps through one upstream window before bounded scheduled retry."""
    from pubg_insight.pubg.budget import BACKGROUND_WAIT_SECONDS, get_request_budget

    return PubgClient(config, budget=get_request_budget(), priority="background", budget_wait_seconds=BACKGROUND_WAIT_SECONDS)


def _log_setup(kind: str, match_id: str, entered: float, opened: float, finished: float) -> None:
    """Where a short job's wall time goes: setup (settings, client, DB session) vs the work itself.

    Sampled (1 in 16 by match id) so thousands of header jobs stay cheap to log.
    """
    if sum(match_id.encode()) % 16 == 0:
        logging.getLogger("rq.worker").info(
            "job setup %s %s setup=%.2fs work=%.2fs", kind, match_id, opened - entered, finished - opened
        )


def _job_context() -> tuple[Job | None, str | None, int | None]:
    cur_job = get_current_job()
    if cur_job is None:
        return None, None, None
    job_id = str(getattr(cur_job, "id", "")) or None
    retries_left = getattr(cur_job, "retries_left", None)
    retry_count = max(0, 3 - retries_left) if isinstance(retries_left, int) else None
    return cur_job, job_id, retry_count


def ingest_player_job(platform: str, player_name: str) -> dict[str, object]:
    """Top-level RQ job discovering player and scheduling per-match ingestion jobs."""
    settings = load_settings()
    client_config = PubgClientConfig.from_settings(settings)
    client = _background_client(client_config)
    cur_job, job_id, retry_count = _job_context()
    started = perf_counter()
    emit_event(
        service="worker",
        level="INFO",
        event="rq_job_started",
        environment=settings.environment,
        job_id=job_id,
        retry_count=retry_count,
    )

    with closing(client), session_scope() as session:
        repo = IngestionRepository(session)

        def enqueue_match(plat: str, match_id: str, account_id: str) -> str | None:
            job = enqueue_match_ingestion(plat, match_id, account_id)
            return job.id if job else None

        def enqueue_header(plat: str, match_id: str) -> str | None:
            job = enqueue_match_header_ingestion(plat, match_id)
            return job.id if job else None

        service = IngestionService(
            client=client,
            repository=repo,
            enqueue_match_job=enqueue_match,
            enqueue_header_job=enqueue_header,
        )

        try:
            snapshot = service.discover_player(platform, player_name)
            result = {
                "platform": platform,
                "account_id": snapshot.account_id,
                "player_name": snapshot.player_name,
                "enqueued_matches": len(snapshot.match_ids),
            }
            emit_event(
                service="worker",
                level="INFO",
                event="rq_job_succeeded",
                environment=settings.environment,
                job_id=job_id,
                retry_count=retry_count,
                duration_ms=round((perf_counter() - started) * 1000, 3),
            )
            return result
        except Exception as exc:
            apply_rate_limit_backoff(cur_job, exc)
            if not is_retryable_error(exc) and cur_job is not None:
                cur_job.retries_left = 0
            emit_event(
                service="worker",
                level="ERROR",
                event="rq_job_failed",
                environment=settings.environment,
                job_id=job_id,
                retry_count=retry_count,
                duration_ms=round((perf_counter() - started) * 1000, 3),
                error_code=type(exc).__name__,
            )
            raise


def refresh_summary_job(
    kind: str,
    platform: str,
    player_name: str,
    season_id: str | None,
) -> dict[str, object]:
    """Refresh one normalized product-summary cache entry in PostgreSQL."""

    settings = load_settings()
    client_config = PubgClientConfig.from_settings(settings)
    client = _background_client(client_config)
    cur_job, job_id, retry_count = _job_context()
    started = perf_counter()
    emit_event(
        service="worker",
        level="INFO",
        event="summary_refresh_started",
        environment=settings.environment,
        job_id=job_id,
        retry_count=retry_count,
        cache_kind=kind,
    )

    from pubg_insight.services.product import ProductService

    with closing(client), session_scope() as session:
        repo = IngestionRepository(session)
        service = ProductService(repository=repo, pubg_client=client)

        try:
            if kind == "season":
                result = service.season_summary(
                    platform,
                    player_name,
                    season_id or "current",
                    refresh=True,
                )
            elif kind == "ranked":
                result = service.ranked_summary(
                    platform,
                    player_name,
                    season_id or "current",
                    refresh=True,
                )
            elif kind == "lifetime":
                result = service.lifetime_summary(
                    platform,
                    player_name,
                    refresh=True,
                )
            elif kind == "mastery":
                result = service.player_mastery(platform, player_name, refresh=True)
            elif kind == "leaderboard":
                # positional reuse: platform = region shard, player_name = game mode
                result = service.leaderboard(platform, player_name, season_id or "current", refresh=True)
            else:
                raise ValueError(f"unsupported summary refresh kind: {kind}")

            emit_event(
                service="worker",
                level="INFO",
                event="summary_refresh_succeeded",
                environment=settings.environment,
                job_id=job_id,
                retry_count=retry_count,
                duration_ms=round((perf_counter() - started) * 1000, 3),
                cache_kind=kind,
            )
            return {
                "kind": kind,
                "platform": platform,
                "season_id": getattr(result, "season_id", None),
                "status": "refreshed",
            }
        except Exception as exc:
            apply_rate_limit_backoff(cur_job, exc)
            if not is_retryable_error(exc) and cur_job is not None:
                cur_job.retries_left = 0
            emit_event(
                service="worker",
                level="ERROR",
                event="summary_refresh_failed",
                environment=settings.environment,
                job_id=job_id,
                retry_count=retry_count,
                duration_ms=round((perf_counter() - started) * 1000, 3),
                cache_kind=kind,
                error_code=type(exc).__name__,
            )
            raise


def _is_final_attempt(exc: BaseException, cur_job: Job | None) -> bool:
    """No RQ retry will follow this failure (non-retryable error or retries used up)."""
    if cur_job is None or not is_retryable_error(exc):
        return True
    return int(getattr(cur_job, "retries_left", 0) or 0) <= 0


def _persist_final_failure(platform: str, match_id: str, exc: BaseException, environment: str) -> None:
    """Commit a 'failed' row for a match whose job gave up, in its own transaction.

    The job's own session is rolled back when the exception propagates, which used to discard the
    failure mark: the match then stayed "not analysed yet" forever and every player page waited
    for it. A failed match counts as resolved (partially analysed); a later refresh retries it.
    Matches that already have usable data (complete / header-only) keep it.
    """
    try:
        with session_scope() as session:
            repo = IngestionRepository(session)
            if repo.match_status(match_id) in (None, "pending"):
                repo.mark_match_failed(platform, match_id, error_code=type(exc).__name__)
        invalidate_match_responses(platform, match_id)
    except Exception as err:  # noqa: BLE001 - never mask the job's own error
        emit_event(
            service="worker",
            level="WARN",
            event="match_failure_mark_failed",
            environment=environment,
            match_id=match_id,
            error_code=type(err).__name__,
        )


def ingest_match_job(
    platform: str,
    match_id: str,
    player_account_id: str,
) -> dict[str, object]:
    """Top-level RQ job fetching, normalizing, and persisting one match."""
    entered = perf_counter()
    settings = load_settings()
    client_config = PubgClientConfig.from_settings(settings)
    client = _background_client(client_config)
    cur_job, job_id, retry_count = _job_context()
    started = perf_counter()
    emit_event(
        service="worker",
        level="INFO",
        event="rq_job_started",
        environment=settings.environment,
        job_id=job_id,
        retry_count=retry_count,
        match_id=match_id,
    )

    with closing(client), session_scope() as session:
        opened = perf_counter()
        repo = IngestionRepository(session)
        service = IngestionService(client=client, repository=repo)

        try:
            bundle = service.ingest_match(platform, match_id, player_account_id)
            if bundle is None:
                _log_setup("match-noop", match_id, entered, opened, perf_counter())
            if bundle is None:
                # already complete (skipped) or header-only stats backfill
                result: dict[str, object] = {"platform": platform, "match_id": match_id, "status": "cached"}
            else:
                result = {
                    "platform": platform,
                    "match_id": match_id,
                    "status": "complete",
                    "weapon_uses": len(bundle.events.weapon_uses),
                    "damage_count": len(bundle.events.damage),
                    "kill_count": len(bundle.events.kills),
                    "issues": len(bundle.issues),
                }
            invalidate_match_responses(platform, match_id)
            record_job_seconds(perf_counter() - started, full_match=bundle is not None)
            if bundle is not None:
                # where a full match job spends its wall time (also visible in `docker logs`)
                logging.getLogger("rq.worker").info("match stages %s %s", match_id, service.stage_seconds)
            emit_event(
                service="worker",
                level="INFO",
                event="rq_job_succeeded",
                environment=settings.environment,
                job_id=job_id,
                retry_count=retry_count,
                match_id=match_id,
                duration_ms=round((perf_counter() - started) * 1000, 3),
            )
            return result
        except Exception as exc:
            apply_rate_limit_backoff(cur_job, exc)
            if not is_retryable_error(exc) and cur_job is not None:
                cur_job.retries_left = 0
            emit_event(
                service="worker",
                level="ERROR",
                event="rq_job_failed",
                environment=settings.environment,
                job_id=job_id,
                retry_count=retry_count,
                match_id=match_id,
                duration_ms=round((perf_counter() - started) * 1000, 3),
                error_code=type(exc).__name__,
            )
            if _is_final_attempt(exc, cur_job):
                # release this job's uncommitted row first (the new transaction would wait on it)
                session.rollback()
                _persist_final_failure(platform, match_id, exc, settings.environment)
            raise


def ingest_match_header_job(platform: str, match_id: str) -> dict[str, object]:
    """Top-level RQ job storing one match from its match document only (no telemetry)."""
    entered = perf_counter()
    settings = load_settings()
    client = _background_client(PubgClientConfig.from_settings(settings))
    cur_job, job_id, retry_count = _job_context()
    started = perf_counter()
    with closing(client), session_scope() as session:
        opened = perf_counter()
        service = IngestionService(client=client, repository=IngestionRepository(session))
        try:
            written = service.ingest_match_header(platform, match_id)
            if written:
                invalidate_match_responses(platform, match_id)
            _log_setup("header", match_id, entered, opened, perf_counter())
            record_job_seconds(perf_counter() - started, full_match=False)
            emit_event(
                service="worker",
                level="INFO",
                event="rq_job_succeeded",
                environment=settings.environment,
                job_id=job_id,
                retry_count=retry_count,
                match_id=match_id,
                duration_ms=round((perf_counter() - started) * 1000, 3),
            )
            return {"platform": platform, "match_id": match_id, "status": "header" if written else "cached"}
        except Exception as exc:
            apply_rate_limit_backoff(cur_job, exc)
            if not is_retryable_error(exc) and cur_job is not None:
                cur_job.retries_left = 0
            emit_event(
                service="worker",
                level="ERROR",
                event="rq_job_failed",
                environment=settings.environment,
                job_id=job_id,
                retry_count=retry_count,
                match_id=match_id,
                duration_ms=round((perf_counter() - started) * 1000, 3),
                error_code=type(exc).__name__,
            )
            if _is_final_attempt(exc, cur_job):
                # release this job's uncommitted row first (the new transaction would wait on it)
                session.rollback()
                _persist_final_failure(platform, match_id, exc, settings.environment)
            raise
