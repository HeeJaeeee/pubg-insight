"""Case-insensitive player lookup never fails on names that differ only by case."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.repositories.models import Base, PlayerModel


def test_case_insensitive_lookup_prefers_exact_spelling() -> None:
    engine = create_engine("sqlite://", poolclass=StaticPool)
    conn = engine.connect()
    conn.execute(text("ATTACH DATABASE '' AS app"))
    Base.metadata.create_all(conn)
    session = sessionmaker(bind=conn)()
    now = datetime(2026, 10, 31, tzinfo=UTC)
    session.add_all(
        [
            PlayerModel(platform="steam", account_id="account.a", player_name="Abc", updated_at=now),
            PlayerModel(platform="steam", account_id="account.b", player_name="abc", updated_at=now),
        ]
    )
    session.flush()
    repo = IngestionRepository(session)
    assert repo.load_player_by_name("steam", "abc").account_id == "account.b"  # type: ignore[union-attr]
    assert repo.load_player_by_name("steam", "Abc").account_id == "account.a"  # type: ignore[union-attr]
    assert repo.load_player_by_name("steam", "ABC") is not None
    assert repo.load_player_by_name("steam", "nobody") is None
