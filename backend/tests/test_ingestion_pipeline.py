from __future__ import annotations

import os
from collections.abc import Generator
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from pubg_insight.analytics.metrics import weapon_metrics
from pubg_insight.domain.match import MatchSample
from pubg_insight.pubg.client import PubgClient, PubgClientConfig
from pubg_insight.pubg.ingestion import IngestionService
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.repositories.models import Base
from tests.support.pubg_fixture_transport import build_fixture_transport

FIXTURES = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "pubg"
PLAYER_ID = "account.0000000000000001"
CANONICAL_MATCH_ID = "00000000-0000-0000-0000-000000000001"


@pytest.fixture
def db_session() -> Generator[Session]:
    db_url = (
        os.getenv("TEST_DATABASE_URL")
        or os.getenv("DATABASE_URL")
        or "postgresql+psycopg://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight"
    )
    is_pg = "postgresql" in db_url
    if is_pg:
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
def repo(db_session: Session) -> IngestionRepository:
    return IngestionRepository(db_session)


def test_deterministic_fixture_pipeline_end_to_end(repo: IngestionRepository) -> None:
    transport = build_fixture_transport()
    config = PubgClientConfig(api_key="dummy-test-key")
    client = PubgClient(config, transport=transport)

    enqueued: list[tuple[str, str, str]] = []

    def mock_enqueue(platform: str, match_id: str, account_id: str) -> str:
        enqueued.append((platform, match_id, account_id))
        return f"job-{match_id}"

    service = IngestionService(client=client, repository=repo, enqueue_match_job=mock_enqueue)

    # 1. Discover player
    snapshot = service.discover_player("steam", "WiskyNINJA")
    assert snapshot.account_id == PLAYER_ID
    assert snapshot.player_name == "WiskyNINJA"
    assert len(snapshot.match_ids) == 2
    assert snapshot.match_ids[0] == CANONICAL_MATCH_ID
    assert len(enqueued) == 2

    # 2. Ingest first match
    bundle = service.ingest_match("steam", CANONICAL_MATCH_ID, PLAYER_ID)
    assert bundle.match.match_id == CANONICAL_MATCH_ID
    assert bundle.parser_version == "1.0.0"

    # 3. Read back from database
    persisted = repo.load_persisted_match(CANONICAL_MATCH_ID)
    assert persisted is not None
    assert persisted.status == "complete"
    assert persisted.events.ended_at == "2026-01-02T00:20:00Z"
    assert len(persisted.events.weapon_uses) == 2
    assert len(persisted.events.damage) == 4
    assert len(persisted.events.kills) == 3
    assert len(persisted.events.attachment_transitions) == 3

    # 4. Read back MatchSample into frozen analytics
    sample = repo.load_match_sample("steam", PLAYER_ID)
    assert isinstance(sample, MatchSample)
    assert len(sample.matches) == 1
    assert sample.matches[0].placement == 3

    metrics = weapon_metrics(sample, PLAYER_ID, "Item_Weapon_M416_C")
    assert metrics.parser_version == "1.0.0"
    assert metrics.metric_definition_version == "1.0.0"
    assert metrics.valid_match_count == 1
    assert metrics.usage_rate == 1.0
    assert metrics.kills == 1
    assert metrics.damage == 37.5
    assert metrics.average_placement_when_used == 3.0


def test_deterministic_pipeline_idempotence(repo: IngestionRepository) -> None:
    transport = build_fixture_transport()
    config = PubgClientConfig(api_key="dummy-test-key")
    client = PubgClient(config, transport=transport)
    service = IngestionService(client=client, repository=repo)

    # Ingest twice
    service.discover_player("steam", "WiskyNINJA")
    bundle1 = service.ingest_match("steam", CANONICAL_MATCH_ID, PLAYER_ID)
    bundle2 = service.ingest_match("steam", CANONICAL_MATCH_ID, PLAYER_ID)

    persisted = repo.load_persisted_match(CANONICAL_MATCH_ID)
    assert persisted is not None
    assert len(persisted.events.weapon_uses) == 2
    assert len(persisted.events.damage) == 4
    assert len(persisted.events.kills) == 3
    assert len(persisted.events.attachment_transitions) == 3
    assert bundle1 is not None
    # Task 8: a complete match at the current stats_version is skipped (no
    # PUBG refetch); persisted state is unchanged by the second call.
    assert bundle2 is None
    assert len(persisted.issues) == len(bundle1.issues)


def test_deterministic_pipeline_edge_unknown_weapon_id(repo: IngestionRepository) -> None:
    transport = build_fixture_transport(edge_mode="unknown_id")
    config = PubgClientConfig(api_key="dummy-test-key")
    client = PubgClient(config, transport=transport)
    service = IngestionService(client=client, repository=repo)

    service.ingest_match("steam", CANONICAL_MATCH_ID, PLAYER_ID)
    persisted = repo.load_persisted_match(CANONICAL_MATCH_ID)
    assert persisted is not None

    weapon_ids = {wu.weapon_item_id for wu in persisted.events.weapon_uses}
    assert "Item_Weapon_FutureNotInDictionary_C" in weapon_ids


def test_deterministic_pipeline_edge_duplicate_events(repo: IngestionRepository) -> None:
    transport = build_fixture_transport(edge_mode="duplicate")
    config = PubgClientConfig(api_key="dummy-test-key")
    client = PubgClient(config, transport=transport)
    service = IngestionService(client=client, repository=repo)

    service.ingest_match("steam", CANONICAL_MATCH_ID, PLAYER_ID)
    persisted = repo.load_persisted_match(CANONICAL_MATCH_ID)
    assert persisted is not None
    # Duplicate attack and damage events must not multiply in DB persistence
    assert len(persisted.events.weapon_uses) == 1
    assert len(persisted.events.damage) == 1


def test_deterministic_pipeline_edge_partial_match(repo: IngestionRepository) -> None:
    transport = build_fixture_transport(edge_mode="partial")
    config = PubgClientConfig(api_key="dummy-test-key")
    client = PubgClient(config, transport=transport)
    service = IngestionService(client=client, repository=repo)

    service.discover_player("steam", "WiskyNINJA")
    service.ingest_match("steam", CANONICAL_MATCH_ID, PLAYER_ID)
    persisted = repo.load_persisted_match(CANONICAL_MATCH_ID)
    assert persisted is not None
    assert len(persisted.events.weapon_uses) == 0

    sample = repo.load_match_sample("steam", PLAYER_ID)
    metrics = weapon_metrics(sample, PLAYER_ID, "Item_Weapon_M416_C")
    assert metrics.partial_match_count == 1
    assert metrics.valid_match_count == 0


def test_transport_rejects_unknown_urls() -> None:
    transport = build_fixture_transport()
    config = PubgClientConfig(api_key="dummy-test-key")
    client = PubgClient(config, transport=transport)

    with pytest.raises(AssertionError, match="Unexpected upstream URL"):
        client.get_match("steam", "unexpected-match-id-9999")
