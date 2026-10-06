from __future__ import annotations

import copy
import os
from collections.abc import Generator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select, text
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from pubg_insight.api.app import app
from pubg_insight.api.dependencies import get_product_service
from pubg_insight.pubg.client import PubgClient, PubgClientConfig
from pubg_insight.pubg.ingestion import IngestionService
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.repositories.models import (
    AttachmentTransitionModel,
    Base,
    DamageEvidenceModel,
    KillEvidenceModel,
    MatchModel,
    MatchParticipantModel,
    WeaponUseEvidenceModel,
)
from pubg_insight.services.product import ProductService
from tests.support.pubg_fixture_transport import build_fixture_transport

FIXTURES_DIR = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "pubg"
PLAYER_ID = "account.0000000000000001"
CANONICAL_MATCH_ID = "00000000-0000-0000-0000-000000000001"


def strip_updated_at(payload: dict[str, Any]) -> dict[str, Any]:
    """Helper to remove volatile updated_at timestamp when asserting analytics idempotence."""
    cleaned = copy.deepcopy(payload)
    if "provenance" in cleaned and isinstance(cleaned["provenance"], dict):
        cleaned["provenance"].pop("updated_at", None)
    if "weapons" in cleaned and isinstance(cleaned["weapons"], list):
        for w in cleaned["weapons"]:
            if "provenance" in w and isinstance(w["provenance"], dict):
                w["provenance"].pop("updated_at", None)
    if "attachments" in cleaned and isinstance(cleaned["attachments"], list):
        for a in cleaned["attachments"]:
            if "provenance" in a and isinstance(a["provenance"], dict):
                a["provenance"].pop("updated_at", None)
    return cleaned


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
        engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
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


@pytest.fixture
def pubg_client() -> PubgClient:
    transport = build_fixture_transport()
    config = PubgClientConfig(api_key="dummy-test-key")
    return PubgClient(config, transport=transport)


@pytest.fixture
def product_service(repo: IngestionRepository, pubg_client: PubgClient) -> ProductService:
    return ProductService(
        repository=repo,
        pubg_client=pubg_client,
        ingestion_service=lambda plat, mid, aid: f"job-{mid}",
    )


@pytest.fixture
def client(product_service: ProductService) -> Generator[TestClient]:
    app.dependency_overrides[get_product_service] = lambda: product_service
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.pop(get_product_service, None)


class TestPhase5BackendVerticalSlice:
    def test_fixture_to_persistence_to_api_vertical_slice(
        self,
        repo: IngestionRepository,
        pubg_client: PubgClient,
        client: TestClient,
    ) -> None:
        """Proves complete Player -> Match -> Weapon -> Attachment -> Provenance flow from fixture persistence."""
        ingestion_service = IngestionService(
            client=pubg_client,
            repository=repo,
            enqueue_match_job=lambda plat, mid, aid: f"job-{mid}",
        )

        # 1. Discover player (persists player and 2 match refs)
        snapshot = ingestion_service.discover_player("steam", "WiskyNINJA")
        assert snapshot.account_id == PLAYER_ID

        # 2. Ingest canonical match + telemetry into app schema
        bundle = ingestion_service.ingest_match("steam", CANONICAL_MATCH_ID, PLAYER_ID)
        assert bundle.match.match_id == CANONICAL_MATCH_ID
        persisted_match = repo.load_persisted_match(CANONICAL_MATCH_ID)
        assert persisted_match is not None
        assert persisted_match.status == "complete"

        # --- 3. Endpoint 1: Player Summary ---
        res_player = client.get("/api/v1/players/steam/WiskyNINJA")
        assert res_player.status_code == 200
        data_player = res_player.json()
        assert data_player["platform"] == "steam"
        assert data_player["player_name"] == "WiskyNINJA"
        assert data_player["state"] == "partial"
        assert data_player["discovered_match_count"] == 2
        assert data_player["ready_match_count"] == 1
        assert data_player["partial_match_count"] == 0

        # --- 4. Endpoint 2: Recent Matches ---
        res_matches = client.get("/api/v1/players/steam/WiskyNINJA/matches")
        assert res_matches.status_code == 200
        data_matches = res_matches.json()
        assert data_matches["platform"] == "steam"
        assert data_matches["player_name"] == "WiskyNINJA"
        assert len(data_matches["matches"]) == 2
        canonical_entry = next(
            m for m in data_matches["matches"] if m["match_id"] == CANONICAL_MATCH_ID
        )
        assert canonical_entry["state"] == "ready"
        assert canonical_entry["placement"] == 3

        # --- 5. Endpoint 3: Match Detail ---
        res_match_detail = client.get(f"/api/v1/matches/steam/{CANONICAL_MATCH_ID}")
        assert res_match_detail.status_code == 200
        data_match_detail = res_match_detail.json()
        assert data_match_detail["match_id"] == CANONICAL_MATCH_ID
        assert data_match_detail["platform"] == "steam"
        assert data_match_detail["state"] == "ready"
        assert data_match_detail["ended_at"] == "2026-01-02T00:20:00Z"
        target_p = next(
            p for p in data_match_detail["participants"] if p["account_id"] == PLAYER_ID
        )
        assert target_p["placement"] == 3
        assert target_p["player_name"] == "WiskyNINJA"
        assert len(target_p["weapons"]) == 2
        w_m416 = next(w for w in target_p["weapons"] if w["weapon_item_id"] == "Item_Weapon_M416_C")
        assert w_m416["kills"] == 1
        assert w_m416["damage"] == 37.5

        # --- 6. Endpoint 4: Weapon Analytics ---
        res_weapons = client.get("/api/v1/players/steam/WiskyNINJA/weapons")
        assert res_weapons.status_code == 200
        data_weapons = res_weapons.json()
        assert data_weapons["platform"] == "steam"
        assert data_weapons["player_name"] == "WiskyNINJA"
        assert data_weapons["state"] == "partial"
        assert data_weapons["provenance"]["parser_version"] == "1.0.0"
        assert data_weapons["provenance"]["metric_definition_version"] == "1.0.0"
        assert data_weapons["provenance"]["sample_size"] == 1
        assert data_weapons["provenance"]["valid_match_count"] == 1
        assert data_weapons["provenance"]["partial_match_count"] == 0

        weapons_list = data_weapons["weapons"]
        assert len(weapons_list) == 2
        m416 = next(w for w in weapons_list if w["weapon_item_id"] == "Item_Weapon_M416_C")
        assert m416["usage_rate"] == 1.0
        assert m416["kills"] == 1
        assert m416["damage"] == 37.5
        assert m416["average_placement_when_used"] == 3.0

        # --- 7. Endpoint 5: Attachment Analytics ---
        res_attachments = client.get(
            "/api/v1/players/steam/WiskyNINJA/weapons/Item_Weapon_M416_C/attachments"
        )
        assert res_attachments.status_code == 200
        data_attachments = res_attachments.json()
        assert data_attachments["platform"] == "steam"
        assert data_attachments["player_name"] == "WiskyNINJA"
        assert data_attachments["weapon_item_id"] == "Item_Weapon_M416_C"
        assert data_attachments["state"] == "partial"
        assert data_attachments["provenance"]["parser_version"] == "1.0.0"
        assert data_attachments["provenance"]["metric_definition_version"] == "1.0.0"
        assert data_attachments["provenance"]["sample_size"] == 1
        assert data_attachments["provenance"]["valid_match_count"] == 1
        assert data_attachments["provenance"]["partial_match_count"] == 0

        attachments_list = data_attachments["attachments"]
        assert len(attachments_list) == 2
        acog = next(
            a for a in attachments_list if a["attachment_item_id"] == "Item_Attach_Weapon_Upper_ACOG_01_C"
        )
        assert acog["attachment_usage_rate"] == 1.0
        assert acog["average_placement_when_used"] == 3.0

    def test_repeated_replay_idempotence(
        self,
        db_session: Session,
        repo: IngestionRepository,
        pubg_client: PubgClient,
        client: TestClient,
    ) -> None:
        """Proves replaying ingestion pipeline leaves database row counts and API analytics identical."""
        ingestion_service = IngestionService(
            client=pubg_client,
            repository=repo,
            enqueue_match_job=lambda plat, mid, aid: f"job-{mid}",
        )

        # First run
        ingestion_service.discover_player("steam", "WiskyNINJA")
        ingestion_service.ingest_match("steam", CANONICAL_MATCH_ID, PLAYER_ID)

        # Snapshot row counts
        counts_1 = {
            "matches": db_session.scalar(select(func.count()).select_from(MatchModel)),
            "participants": db_session.scalar(select(func.count()).select_from(MatchParticipantModel)),
            "weapon_uses": db_session.scalar(select(func.count()).select_from(WeaponUseEvidenceModel)),
            "damage": db_session.scalar(select(func.count()).select_from(DamageEvidenceModel)),
            "kills": db_session.scalar(select(func.count()).select_from(KillEvidenceModel)),
            "attachments": db_session.scalar(select(func.count()).select_from(AttachmentTransitionModel)),
        }

        res_weapons_1 = client.get("/api/v1/players/steam/WiskyNINJA/weapons").json()
        res_attachments_1 = client.get(
            "/api/v1/players/steam/WiskyNINJA/weapons/Item_Weapon_M416_C/attachments"
        ).json()

        # Second run (exact replay)
        ingestion_service.discover_player("steam", "WiskyNINJA")
        ingestion_service.ingest_match("steam", CANONICAL_MATCH_ID, PLAYER_ID)

        counts_2 = {
            "matches": db_session.scalar(select(func.count()).select_from(MatchModel)),
            "participants": db_session.scalar(select(func.count()).select_from(MatchParticipantModel)),
            "weapon_uses": db_session.scalar(select(func.count()).select_from(WeaponUseEvidenceModel)),
            "damage": db_session.scalar(select(func.count()).select_from(DamageEvidenceModel)),
            "kills": db_session.scalar(select(func.count()).select_from(KillEvidenceModel)),
            "attachments": db_session.scalar(select(func.count()).select_from(AttachmentTransitionModel)),
        }

        assert counts_1 == counts_2

        res_weapons_2 = client.get("/api/v1/players/steam/WiskyNINJA/weapons").json()
        res_attachments_2 = client.get(
            "/api/v1/players/steam/WiskyNINJA/weapons/Item_Weapon_M416_C/attachments"
        ).json()

        assert strip_updated_at(res_weapons_1) == strip_updated_at(res_weapons_2)
        assert strip_updated_at(res_attachments_1) == strip_updated_at(res_attachments_2)

    def test_season_ranked_lifetime_summaries_are_real_and_normalized(
        self,
        client: TestClient,
    ) -> None:
        """Proves the three frozen core summary routes use normalized deterministic upstream data."""
        res_season = client.get("/api/v1/players/steam/WiskyNINJA/seasons/current")
        assert res_season.status_code == 200, res_season.text
        season = res_season.json()
        assert season["account_id"] == PLAYER_ID
        assert season["season_id"] == "division.bro.official.pc-2018-01"
        squad_fpp = next(item for item in season["game_modes"] if item["game_mode"] == "squad-fpp")
        assert squad_fpp["rounds_played"] == 100
        assert squad_fpp["wins"] == 8
        assert squad_fpp["kills"] == 90
        assert squad_fpp["damage_dealt"] == 12500.4

        res_ranked = client.get(
            "/api/v1/players/steam/WiskyNINJA/seasons/current/ranked"
        )
        assert res_ranked.status_code == 200, res_ranked.text
        ranked = res_ranked.json()
        assert ranked["season_id"] == "division.bro.official.pc-2018-01"
        squad = next(item for item in ranked["game_modes"] if item["game_mode"] == "squad")
        assert squad["matches_played"] == 50
        assert squad["wins"] == 10
        assert squad["kills"] == 120
        assert squad["current_rank_point"] == 2900.1
        assert squad["rank_tier"] == "Platinum-3"

        res_lifetime = client.get("/api/v1/players/steam/WiskyNINJA/lifetime")
        assert res_lifetime.status_code == 200, res_lifetime.text
        lifetime = res_lifetime.json()
        assert lifetime["season_id"] == "lifetime"
        lifetime_squad_fpp = next(
            item for item in lifetime["game_modes"] if item["game_mode"] == "squad-fpp"
        )
        assert lifetime_squad_fpp["rounds_played"] == 100
        assert lifetime_squad_fpp["top10s"] == 25

    def test_weapon_with_no_attachments_returns_clean_empty_collection(
        self,
        repo: IngestionRepository,
        pubg_client: PubgClient,
        client: TestClient,
    ) -> None:
        """Guarantees querying attachments for a weapon without attachment transitions returns clean empty list with valid provenance."""
        ingestion_service = IngestionService(
            client=pubg_client,
            repository=repo,
            enqueue_match_job=lambda plat, mid, aid: f"job-{mid}",
        )
        ingestion_service.discover_player("steam", "WiskyNINJA")
        ingestion_service.ingest_match("steam", CANONICAL_MATCH_ID, PLAYER_ID)

        res = client.get(
            "/api/v1/players/steam/WiskyNINJA/weapons/Item_Weapon_NonExistent_C/attachments"
        )
        assert res.status_code == 200
        data = res.json()
        assert data["weapon_item_id"] == "Item_Weapon_NonExistent_C"
        assert data["attachments"] == []
        assert data["provenance"]["parser_version"] == "1.0.0"
        assert data["provenance"]["metric_definition_version"] == "1.0.0"


def seed_vertical_slice(db_url: str | None = None) -> None:
    """Helper to seed deterministic fixture data into PostgreSQL for vertical slice testing."""
    target_url = (
        db_url
        or os.getenv("TEST_DATABASE_URL")
        or os.getenv("DATABASE_URL")
        or "postgresql+psycopg://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight"
    )
    engine = create_engine(target_url)
    session_factory = sessionmaker(bind=engine)
    with session_factory() as session:
        repo = IngestionRepository(session)
        transport = build_fixture_transport()
        config = PubgClientConfig(api_key="dummy-test-key")
        pubg_client = PubgClient(config, transport=transport)
        ingestion_service = IngestionService(
            client=pubg_client,
            repository=repo,
            enqueue_match_job=lambda plat, mid, aid: f"job-{mid}",
        )
        ingestion_service.discover_player("steam", "WiskyNINJA")
        ingestion_service.ingest_match("steam", CANONICAL_MATCH_ID, PLAYER_ID)
        session.commit()
    engine.dispose()


def clean_vertical_slice(db_url: str | None = None) -> None:
    """Helper to clean deterministic fixture data from PostgreSQL after vertical slice testing."""
    target_url = (
        db_url
        or os.getenv("TEST_DATABASE_URL")
        or os.getenv("DATABASE_URL")
        or "postgresql+psycopg://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight"
    )
    engine = create_engine(target_url)
    with engine.connect() as conn:
        trans = conn.begin()
        conn.execute(
            text(
                "TRUNCATE app.attachment_transitions, app.kill_evidence, app.damage_evidence, "
                "app.weapon_use_evidence, app.match_participants, app.ingestion_issues, "
                "app.ingestion_runs, app.player_match_refs, app.matches, app.players CASCADE"
            )
        )
        trans.commit()
    engine.dispose()


if __name__ == "__main__":
    import sys

    if "--clean" in sys.argv:
        clean_vertical_slice()
        print("Vertical slice fixture data cleaned successfully.")
    else:
        seed_vertical_slice()
        print("Vertical slice fixture data seeded successfully.")


