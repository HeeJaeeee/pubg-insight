from __future__ import annotations

import json
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from pubg_insight.domain.ingestion import PlayerSnapshot
from pubg_insight.pubg.errors import PubgNotFoundError, PubgTransientError
from pubg_insight.pubg.ingestion import IngestionService
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.repositories.models import Base

FIXTURES = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "pubg"
PLAYER_ID = "account.0000000000000001"


@pytest.fixture
def repo() -> IngestionRepository:
    engine = create_engine("sqlite://")
    with engine.connect() as conn:
        conn.execute(text("ATTACH DATABASE '' AS app"))
        conn.commit()
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(bind=engine)
    session = session_factory()
    return IngestionRepository(session)


def test_discover_player_persists_and_enqueues_match_jobs_up_to_32(repo: IngestionRepository) -> None:
    player_raw = json.loads((FIXTURES / "player.json").read_text(encoding="utf-8"))
    
    client = MagicMock()
    client.get_player.return_value = player_raw

    enqueued: list[tuple[str, str, str]] = []

    def mock_enqueue(platform: str, match_id: str, account_id: str) -> str:
        enqueued.append((platform, match_id, account_id))
        return f"job-{match_id}"

    service = IngestionService(client=client, repository=repo, enqueue_match_job=mock_enqueue)
    snapshot = service.discover_player("steam", "WiskyNINJA")

    assert isinstance(snapshot, PlayerSnapshot)
    assert snapshot.account_id == PLAYER_ID
    assert snapshot.player_name == "WiskyNINJA"

    # Enqueue called for matches up to 32 window
    assert len(enqueued) == len(snapshot.match_ids)
    assert len(enqueued) <= 32
    assert enqueued[0] == ("steam", snapshot.match_ids[0], PLAYER_ID)

    # Repository was updated
    loaded = repo.load_player("steam", PLAYER_ID)
    assert loaded is not None
    assert loaded.player_name == "WiskyNINJA"
    refs = repo.load_player_match_refs("steam", PLAYER_ID)
    assert refs == snapshot.match_ids

    # Synchronous client was NOT asked to fetch matches or telemetry
    client.get_match.assert_not_called()
    client.get_telemetry.assert_not_called()


def test_ingest_match_fetches_one_match_and_one_telemetry_and_persists(repo: IngestionRepository) -> None:
    match_raw = json.loads((FIXTURES / "match/match.json").read_text(encoding="utf-8"))
    attack_raw = json.loads((FIXTURES / "telemetry/attack.json").read_text(encoding="utf-8"))

    client = MagicMock()
    client.get_match.return_value = match_raw
    client.get_telemetry.return_value = attack_raw

    service = IngestionService(client=client, repository=repo)
    bundle = service.ingest_match("steam", "00000000-0000-0000-0000-000000000001", PLAYER_ID)

    client.get_match.assert_called_once_with("steam", "00000000-0000-0000-0000-000000000001")
    client.get_telemetry.assert_called_once()

    assert bundle.match.match_id == "00000000-0000-0000-0000-000000000001"
    persisted = repo.load_persisted_match("00000000-0000-0000-0000-000000000001")
    assert persisted is not None
    assert persisted.status == "complete"
    assert len(persisted.events.weapon_uses) == 2


def test_ingest_match_permanent_error_marks_failed_and_raises(repo: IngestionRepository) -> None:
    client = MagicMock()
    client.get_match.side_effect = PubgNotFoundError("Match not found")

    service = IngestionService(client=client, repository=repo)
    with pytest.raises(PubgNotFoundError):
        service.ingest_match("steam", "m-missing", PLAYER_ID)

    persisted = repo.load_persisted_match("m-missing")
    assert persisted is not None
    assert persisted.status == "failed"


def test_ingest_match_transient_error_marks_failed_and_raises(repo: IngestionRepository) -> None:
    client = MagicMock()
    client.get_match.side_effect = PubgTransientError("Upstream 503")

    service = IngestionService(client=client, repository=repo)
    with pytest.raises(PubgTransientError):
        service.ingest_match("steam", "m-transient", PLAYER_ID)

    persisted = repo.load_persisted_match("m-transient")
    assert persisted is not None
    assert persisted.status == "failed"
