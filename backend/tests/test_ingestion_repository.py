import json
import os
from collections.abc import Generator
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from pubg_insight.domain.ingestion import PlayerSnapshot
from pubg_insight.domain.match import MatchSample
from pubg_insight.pubg.normalizer import normalize_match_bundle
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.repositories.models import Base

FIXTURES = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "pubg"
PLAYER_ID = "account.0000000000000001"


@pytest.fixture
def session() -> Generator[Session]:
    db_url = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL")
    if db_url and "postgresql" in db_url:
        engine = create_engine(db_url)
        connection = engine.connect()
        transaction = connection.begin()
        session_factory = sessionmaker(bind=connection, expire_on_commit=False)
        sess = session_factory()
        try:
            yield sess
        finally:
            sess.close()
            transaction.rollback()
            connection.close()
            engine.dispose()
    else:
        engine = create_engine("sqlite://")
        with engine.connect() as conn:
            conn.execute(text("ATTACH DATABASE '' AS app"))
            conn.commit()
        Base.metadata.create_all(engine)
        session_factory = sessionmaker(bind=engine)
        sess = session_factory()
        try:
            yield sess
        finally:
            sess.close()
            engine.dispose()


@pytest.fixture
def repo(session: Session) -> IngestionRepository:
    return IngestionRepository(session)


def test_upsert_player_inserts_and_updates(repo: IngestionRepository) -> None:
    player = PlayerSnapshot(
        platform="steam",
        account_id=PLAYER_ID,
        player_name="WiskyNINJA",
        match_ids=("m-1", "m-2"),
    )
    repo.upsert_player(player)

    loaded = repo.load_player("steam", PLAYER_ID)
    assert loaded is not None
    assert loaded.player_name == "WiskyNINJA"

    # Update player name
    updated_player = PlayerSnapshot(
        platform="steam",
        account_id=PLAYER_ID,
        player_name="WiskyRenamed",
        match_ids=("m-1", "m-2"),
    )
    repo.upsert_player(updated_player)

    loaded_after = repo.load_player("steam", PLAYER_ID)
    assert loaded_after is not None
    assert loaded_after.player_name == "WiskyRenamed"


def test_replace_player_match_refs(repo: IngestionRepository) -> None:
    player = PlayerSnapshot(
        platform="steam",
        account_id=PLAYER_ID,
        player_name="WiskyNINJA",
        match_ids=("m-1", "m-2"),
    )
    repo.upsert_player(player)

    repo.replace_player_match_refs("steam", PLAYER_ID, ("m-1", "m-2"))
    refs = repo.load_player_match_refs("steam", PLAYER_ID)
    assert refs == ("m-1", "m-2")

    # Replaces completely with new ordered list
    repo.replace_player_match_refs("steam", PLAYER_ID, ("m-3", "m-4", "m-5"))
    new_refs = repo.load_player_match_refs("steam", PLAYER_ID)
    assert new_refs == ("m-3", "m-4", "m-5")


def test_mark_match_pending(repo: IngestionRepository) -> None:
    repo.mark_match_pending("steam", "m-pending-1", "2026-01-02T00:00:00Z")
    match = repo.load_persisted_match("m-pending-1")
    assert match is not None
    assert match.match.match_id == "m-pending-1"
    assert match.status == "pending"


def test_persist_normalized_match_and_idempotence(repo: IngestionRepository) -> None:
    match_doc = json.loads((FIXTURES / "match/match.json").read_text(encoding="utf-8"))
    attack = json.loads((FIXTURES / "telemetry/attack.json").read_text(encoding="utf-8"))
    attach = json.loads((FIXTURES / "telemetry/attach.json").read_text(encoding="utf-8"))
    damage = json.loads((FIXTURES / "telemetry/damage.json").read_text(encoding="utf-8"))
    kill = json.loads((FIXTURES / "telemetry/kill.json").read_text(encoding="utf-8"))
    match_end = json.loads((FIXTURES / "telemetry/match_end.json").read_text(encoding="utf-8"))

    bundle = normalize_match_bundle(
        match_doc,
        attack + attach + damage + kill + match_end,
    )

    # First persistence
    repo.persist_normalized_match(bundle)
    match = repo.load_persisted_match(bundle.match.match_id)
    assert match is not None
    assert match.status == "complete"
    assert len(match.events.weapon_uses) == 2
    assert len(match.events.damage) == 4
    assert len(match.events.kills) == 3

    # Second persistence with same bundle (IDEMPOTENCE TEST)
    repo.persist_normalized_match(bundle)
    match_second = repo.load_persisted_match(bundle.match.match_id)
    assert match_second is not None
    assert len(match_second.events.weapon_uses) == 2
    assert len(match_second.events.damage) == 4
    assert len(match_second.events.kills) == 3


def test_load_match_sample_for_analytics(repo: IngestionRepository) -> None:
    # First persist player and match refs
    player = PlayerSnapshot(
        platform="steam",
        account_id=PLAYER_ID,
        player_name="WiskyNINJA",
        match_ids=("00000000-0000-0000-0000-000000000001",),
    )
    repo.upsert_player(player)
    repo.replace_player_match_refs("steam", PLAYER_ID, ("00000000-0000-0000-0000-000000000001",))

    # Persist match
    match_doc = json.loads((FIXTURES / "match/match.json").read_text(encoding="utf-8"))
    attack = json.loads((FIXTURES / "telemetry/attack.json").read_text(encoding="utf-8"))
    bundle = normalize_match_bundle(match_doc, attack)
    repo.persist_normalized_match(bundle)

    sample = repo.load_match_sample("steam", PLAYER_ID, limit=32)
    assert isinstance(sample, MatchSample)
    assert len(sample.matches) == 1
    selected = sample.matches[0]
    assert selected.match_id == "00000000-0000-0000-0000-000000000001"
    assert selected.placement == 3
    assert len(selected.events.weapon_uses) == 2


def test_mark_match_failed(repo: IngestionRepository) -> None:
    repo.mark_match_failed("steam", "m-fail-1", error_code="UPSTREAM_404")
    match = repo.load_persisted_match("m-fail-1")
    assert match is not None
    assert match.status == "failed"
