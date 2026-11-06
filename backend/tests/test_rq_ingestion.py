from __future__ import annotations

from unittest.mock import MagicMock

import pytest
from rq.serializers import JSONSerializer

from pubg_insight.jobs.queue import (
    DEFAULT_QUEUE_NAME,
    get_match_job_id,
    get_player_job_id,
    get_queue,
    get_summary_refresh_job_id,
    is_retryable_error,
)
from pubg_insight.pubg.errors import (
    PubgAuthenticationError,
    PubgNotFoundError,
    PubgPermanentError,
    PubgRateLimitError,
    PubgTransientError,
    PubgValidationError,
)


def test_job_id_deterministic_and_masks_player_name() -> None:
    id1 = get_player_job_id("steam", "WiskyNINJA")
    id2 = get_player_job_id("steam", "wiskyninja")
    assert id1 == id2
    assert "wiskyninja" not in id1.lower()
    assert id1.startswith("ingest-player-v1-steam-")

    match_job_id = get_match_job_id("steam", "00000000-0000-0000-0000-000000000001")
    assert match_job_id == "ingest-match-v1-steam-00000000-0000-0000-0000-000000000001"

    summary_job_id = get_summary_refresh_job_id(
        "season", "steam", "WiskyNINJA", "division.example"
    )
    assert summary_job_id.startswith("refresh-summary-v1-season-steam-")
    assert "wiskyninja" not in summary_job_id.lower()
    assert "division.example" not in summary_job_id


def test_get_queue_uses_json_serializer() -> None:
    mock_redis = MagicMock()
    q = get_queue(redis_client=mock_redis, name=DEFAULT_QUEUE_NAME)
    assert q.name == DEFAULT_QUEUE_NAME
    assert q.serializer == JSONSerializer


def test_retry_policy_for_pubg_errors() -> None:
    assert is_retryable_error(PubgTransientError("503")) is True
    assert is_retryable_error(PubgRateLimitError("429")) is True

    assert is_retryable_error(PubgNotFoundError("404")) is False
    assert is_retryable_error(PubgAuthenticationError("401")) is False
    assert is_retryable_error(PubgValidationError("invalid")) is False
    assert is_retryable_error(PubgPermanentError("400")) is False
    assert is_retryable_error(ValueError("generic")) is False


def test_enqueue_player_ingestion_attributes() -> None:
    from pubg_insight.jobs.queue import enqueue_player_ingestion

    mock_queue = MagicMock()
    mock_queue.fetch_job.return_value = None
    mock_queue.connection.ttl.return_value = -2
    mock_job = MagicMock()
    mock_queue.enqueue.return_value = mock_job

    job = enqueue_player_ingestion("steam", "WiskyNINJA", queue=mock_queue)
    assert job is mock_job
    mock_queue.enqueue.assert_called_once()
    _, kwargs = mock_queue.enqueue.call_args
    assert kwargs["job_id"] == get_player_job_id("steam", "WiskyNINJA")
    assert kwargs["job_timeout"] == 180
    assert kwargs["retry"].max == 3


def test_enqueue_match_ingestion_attributes() -> None:
    from pubg_insight.jobs.queue import enqueue_match_ingestion

    mock_queue = MagicMock()
    mock_queue.fetch_job.return_value = None
    mock_job = MagicMock()
    mock_queue.enqueue.return_value = mock_job

    job = enqueue_match_ingestion("steam", "m-1", "p-1", queue=mock_queue)
    assert job is mock_job
    mock_queue.enqueue.assert_called_once()
    _, kwargs = mock_queue.enqueue.call_args
    assert kwargs["job_id"] == get_match_job_id("steam", "m-1")
    assert kwargs["job_timeout"] == 180
    assert kwargs["retry"].max == 3


def test_enqueue_summary_refresh_attributes() -> None:
    from pubg_insight.jobs.queue import enqueue_summary_refresh

    mock_queue = MagicMock()
    mock_queue.fetch_job.return_value = None
    mock_queue.connection.ttl.return_value = -2
    mock_job = MagicMock()
    mock_queue.enqueue.return_value = mock_job

    job = enqueue_summary_refresh(
        "season",
        "steam",
        "WiskyNINJA",
        "division.example",
        queue=mock_queue,
    )

    assert job is mock_job
    mock_queue.enqueue.assert_called_once()
    args, kwargs = mock_queue.enqueue.call_args
    assert args[1:] == ("season", "steam", "WiskyNINJA", "division.example")
    assert kwargs["job_id"] == get_summary_refresh_job_id(
        "season", "steam", "WiskyNINJA", "division.example"
    )
    assert kwargs["job_timeout"] == 600
    assert kwargs["retry"].max == 3


def test_duplicate_summary_refresh_returns_existing_job() -> None:
    from pubg_insight.jobs.queue import enqueue_summary_refresh

    mock_queue = MagicMock()
    existing_job = MagicMock()
    existing_job.get_status.return_value = "started"
    mock_queue.fetch_job.return_value = existing_job

    job = enqueue_summary_refresh(
        "lifetime",
        "steam",
        "WiskyNINJA",
        None,
        queue=mock_queue,
    )

    assert job is existing_job
    mock_queue.enqueue.assert_not_called()


def test_duplicate_enqueue_returns_existing_job() -> None:
    from pubg_insight.jobs.queue import enqueue_player_ingestion

    mock_queue = MagicMock()
    existing_job = MagicMock()
    existing_job.get_status.return_value = "queued"
    mock_queue.fetch_job.return_value = existing_job

    job = enqueue_player_ingestion("steam", "WiskyNINJA", queue=mock_queue)
    assert job is existing_job
    mock_queue.enqueue.assert_not_called()


def test_ingest_match_job_non_retryable_clears_retries_left(monkeypatch: pytest.MonkeyPatch) -> None:
    from contextlib import contextmanager

    from pubg_insight.jobs.ingestion import ingest_match_job

    @contextmanager
    def mock_session_scope():
        yield MagicMock()

    mock_job = MagicMock()
    mock_job.retries_left = 3
    monkeypatch.setattr("pubg_insight.jobs.ingestion.get_current_job", lambda: mock_job)
    monkeypatch.setattr("pubg_insight.jobs.ingestion.session_scope", mock_session_scope)
    monkeypatch.setattr(
        "pubg_insight.jobs.ingestion.IngestionService.ingest_match",
        MagicMock(side_effect=PubgNotFoundError("404")),
    )

    with pytest.raises(PubgNotFoundError):
        ingest_match_job("steam", "m-missing", "p-1")

    assert mock_job.retries_left == 0


def test_ingest_match_job_retryable_leaves_retries_left(monkeypatch: pytest.MonkeyPatch) -> None:
    from contextlib import contextmanager

    from pubg_insight.jobs.ingestion import ingest_match_job

    @contextmanager
    def mock_session_scope():
        yield MagicMock()

    mock_job = MagicMock()
    mock_job.retries_left = 3
    monkeypatch.setattr("pubg_insight.jobs.ingestion.get_current_job", lambda: mock_job)
    monkeypatch.setattr("pubg_insight.jobs.ingestion.session_scope", mock_session_scope)
    monkeypatch.setattr(
        "pubg_insight.jobs.ingestion.IngestionService.ingest_match",
        MagicMock(side_effect=PubgTransientError("503")),
    )

    with pytest.raises(PubgTransientError):
        ingest_match_job("steam", "m-transient", "p-1")

    assert mock_job.retries_left == 3



