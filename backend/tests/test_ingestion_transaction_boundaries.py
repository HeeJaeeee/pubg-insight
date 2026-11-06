from __future__ import annotations

import json
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import Session

from pubg_insight.domain.ingestion import HEADER_ONLY_STATUS
from pubg_insight.pubg.ingestion import IngestionService
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.repositories.models import Base, MatchModel
from pubg_insight.services.product import ProductService

FIX = Path(__file__).resolve().parents[2] / "tests/fixtures/pubg"
MATCH = "00000000-0000-0000-0000-000000000001"
ACCOUNT = "account.0000000000000001"


@pytest.fixture
def db():
    engine = create_engine("sqlite://")
    with engine.connect() as conn:
        conn.execute(text("ATTACH DATABASE '' AS app"))
        conn.commit()
    Base.metadata.create_all(engine)
    with Session(engine, expire_on_commit=False) as session:
        yield session, IngestionRepository(session)
    engine.dispose()


def documents():
    return (
        json.loads((FIX / "player.json").read_text()),
        json.loads((FIX / "match/match.json").read_text()),
        json.loads((FIX / "telemetry/attack.json").read_text()),
    )


def test_ingestion_fetch_and_parse_have_no_active_transaction(db, monkeypatch):
    session, repo = db
    player, match, telemetry = documents()
    client = MagicMock()
    seen = []

    def upstream(name, value):
        def run(*args):
            assert not session.in_transaction(), name
            seen.append(name)
            return value
        return run

    client.get_player.side_effect = upstream("player", player)
    client.get_match.side_effect = upstream("match", match)
    client.get_telemetry.side_effect = upstream("telemetry", telemetry)
    from pubg_insight.pubg import ingestion

    normalize = ingestion.normalize_match_bundle

    def parse(*args, **kwargs):
        assert not session.in_transaction(), "normalize"
        return normalize(*args, **kwargs)

    monkeypatch.setattr(ingestion, "normalize_match_bundle", parse)
    service = IngestionService(client, repo)
    service.discover_player("steam", "WiskyNINJA")
    service.ingest_match("steam", MATCH, ACCOUNT)
    assert seen == ["player", "match", "telemetry"]
    assert repo.match_status(MATCH) == "complete"
    session.rollback()
    assert repo.load_player("steam", ACCOUNT) is not None
    assert repo.match_status(MATCH) == "complete"


@pytest.mark.parametrize("age,expected", [(599, False), (601, True)])
def test_header_recovers_only_stale_pending_rows(db, age, expected):
    session, repo = db
    repo.mark_match_pending("steam", MATCH, datetime.now(UTC).isoformat())
    session.get(MatchModel, MATCH).updated_at = datetime.now(UTC) - timedelta(seconds=age)
    session.commit()
    client = MagicMock()
    client.get_match.return_value = documents()[1]
    assert IngestionService(client, repo).ingest_match_header("steam", MATCH) is expected
    assert repo.match_status(MATCH) == (HEADER_ONLY_STATUS if expected else "pending")


def test_failed_telemetry_does_not_commit_partial_stats_backfill(db):
    session, repo = db
    client = MagicMock()
    client.get_match.return_value = documents()[1]
    client.get_telemetry.return_value = documents()[2]
    service = IngestionService(client, repo)
    service.ingest_match("steam", MATCH, ACCOUNT)
    row = session.get(MatchModel, MATCH)
    row.stats_version = 0
    row.telemetry_version = 0
    session.commit()
    client.get_telemetry.side_effect = RuntimeError("download interrupted")
    with pytest.raises(RuntimeError, match="interrupted"):
        service.ingest_match("steam", MATCH, ACCOUNT)
    # A later innocent commit must not publish stats without spatial backfill.
    session.commit()
    assert session.get(MatchModel, MATCH).stats_version == 0
    assert repo.match_status(MATCH) == "complete"


def test_fetch_failure_leaves_no_permanent_pending(db):
    session, repo = db
    client = MagicMock()
    client.get_match.side_effect = RuntimeError("network")
    with pytest.raises(RuntimeError, match="network"):
        IngestionService(client, repo).ingest_match("steam", MATCH, ACCOUNT)
    session.rollback()
    assert repo.match_status(MATCH) == "failed"


@pytest.mark.parametrize("kind,method", [
    ("lifetime", "get_player_lifetime"), ("season", "get_player_season"),
    ("ranked", "get_player_ranked"), ("mastery", "get_weapon_mastery"),
    ("leaderboard", "get_leaderboard"),
])
def test_summary_releases_reads_before_external_calls(db, kind, method):
    session, repo = db
    client = MagicMock()
    client.get_player.return_value = documents()[0]
    IngestionService(client, repo).discover_player("steam", "WiskyNINJA")
    session.commit()

    class StopProbe(Exception):
        pass

    def fetch(*args):
        assert not session.in_transaction(), kind
        raise StopProbe()

    getattr(client, method).side_effect = fetch
    service = ProductService(repo, pubg_client=client)
    with pytest.raises(StopProbe):
        if kind == "leaderboard":
            service.leaderboard("pc-as", "squad-fpp", "season.explicit", refresh=True)
        elif kind in ("season", "ranked"):
            getattr(service, f"{kind}_summary")("steam", "WiskyNINJA", "season.explicit", refresh=True)
        elif kind == "mastery":
            service.player_mastery("steam", "WiskyNINJA", refresh=True)
        else:
            service.lifetime_summary("steam", "WiskyNINJA", refresh=True)


@pytest.mark.parametrize("job_name,method,args", [
    ("ingest_player_job", "discover_player", ("steam", "WiskyNINJA")),
    ("ingest_match_job", "ingest_match", ("steam", MATCH, ACCOUNT)),
])
@pytest.mark.parametrize("fail", [False, True])
def test_player_and_full_jobs_close_client_on_every_exit(monkeypatch, job_name, method, args, fail):
    from pubg_insight.jobs import ingestion

    @contextmanager
    def scope():
        yield MagicMock()

    client = MagicMock()
    service = MagicMock()
    getattr(service, method).return_value = None if method == "ingest_match" else MagicMock(match_ids=[])
    if fail:
        getattr(service, method).side_effect = RuntimeError("job failure")
    monkeypatch.setattr(ingestion, "session_scope", scope)
    monkeypatch.setattr(ingestion, "_background_client", lambda config: client)
    monkeypatch.setattr(ingestion, "IngestionService", lambda **kwargs: service)
    monkeypatch.setattr(ingestion, "get_current_job", lambda: None)
    if fail:
        with pytest.raises(RuntimeError, match="job failure"):
            getattr(ingestion, job_name)(*args)
    else:
        getattr(ingestion, job_name)(*args)
    client.close.assert_called_once()


@pytest.mark.parametrize("new_status", ["complete", "pending"])
def test_failure_does_not_overwrite_another_attempt_after_status_check(db, monkeypatch, new_status):
    session, repo = db
    original = repo.match_status
    raced = False

    def status_then_other_worker_finishes(match_id):
        nonlocal raced
        status = original(match_id)
        if status == "pending" and not raced:
            raced = True
            session.commit()
            with Session(session.get_bind()) as other:
                row = other.get(MatchModel, MATCH)
                row.ingestion_status = new_status
                row.updated_at = datetime.now(UTC) + timedelta(seconds=1)
                other.commit()
        return status

    monkeypatch.setattr(repo, "match_status", status_then_other_worker_finishes)
    client = MagicMock()
    client.get_match.side_effect = RuntimeError("old attempt failed")
    with pytest.raises(RuntimeError):
        IngestionService(client, repo).ingest_match("steam", MATCH, ACCOUNT)
    assert original(MATCH) == new_status


def test_header_atomic_write_cannot_replace_a_renewed_pending_attempt(db):
    session, repo = db
    repo.mark_match_pending("steam", MATCH, datetime.now(UTC).isoformat())
    session.get(MatchModel, MATCH).updated_at = datetime.now(UTC) - timedelta(minutes=11)
    session.commit()
    from pubg_insight.pubg.normalizer import normalize_match_document
    snapshot = normalize_match_document(documents()[1], platform="steam")
    engine = session.get_bind()
    raced = False

    def renew_before_header_write(conn, cursor, statement, parameters, context, executemany):
        nonlocal raced
        if not raced and statement.startswith(("UPDATE app.matches", "INSERT INTO app.matches")):
            raced = True
            with Session(engine) as other:
                row = other.get(MatchModel, MATCH)
                row.updated_at = datetime.now(UTC)
                other.commit()

    event.listen(engine, "before_cursor_execute", renew_before_header_write)
    try:
        assert repo.persist_match_header(snapshot) is False
        session.commit()
        assert repo.match_status(MATCH) == "pending"
    finally:
        event.remove(engine, "before_cursor_execute", renew_before_header_write)
