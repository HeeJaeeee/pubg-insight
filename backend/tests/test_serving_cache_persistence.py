from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import cast

import pytest
from sqlalchemy import CheckConstraint, Index, Table, create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.repositories.models import Base, ServingCacheSnapshotModel


@pytest.fixture
def session() -> Session:
    engine = create_engine("sqlite://")
    connection = engine.connect()
    connection.execute(text("ATTACH DATABASE '' AS app"))
    connection.commit()
    Base.metadata.create_all(connection)
    session_factory = sessionmaker(bind=connection, expire_on_commit=False)
    sess = session_factory()
    try:
        yield sess
    finally:
        sess.close()
        connection.close()
        engine.dispose()


def test_serving_cache_model_is_app_owned_normalized_json_snapshot() -> None:
    table = cast(Table, ServingCacheSnapshotModel.__table__)

    assert table.schema == "app"
    assert table.fullname == "app.serving_cache_snapshots"
    assert {column.name for column in table.columns} == {
        "cache_key",
        "kind",
        "platform",
        "account_id",
        "season_id",
        "payload",
        "fetched_at",
        "expires_at",
    }
    assert [column.name for column in table.primary_key.columns] == ["cache_key"]

    check_sql = " ".join(
        str(constraint.sqltext)
        for constraint in table.constraints
        if isinstance(constraint, CheckConstraint)
    )
    for kind in ("current_season", "season", "ranked", "lifetime"):
        assert kind in check_sql

    indexes = {cast(Index, index).name for index in table.indexes}
    assert "ix_serving_cache_kind_expiry" in indexes


def test_serving_cache_repository_roundtrips_normalized_payload(session: Session) -> None:
    repo = IngestionRepository(session)
    fetched_at = datetime(2026, 9, 22, 1, 0, tzinfo=UTC)
    expires_at = fetched_at + timedelta(minutes=10)
    payload = {
        "platform": "steam",
        "player_name": "WiskyNINJA",
        "season_id": "division.bro.official.pc-2018-01",
        "game_modes": [{"game_mode": "solo", "rounds_played": 2, "kills": 3}],
    }

    repo.upsert_serving_cache_snapshot(
        cache_key="season:steam:account:test-season",
        kind="season",
        platform="steam",
        account_id="account.test",
        season_id="test-season",
        payload=payload,
        fetched_at=fetched_at,
        expires_at=expires_at,
    )
    session.commit()

    loaded = repo.load_serving_cache_snapshot("season:steam:account:test-season")

    assert loaded is not None
    assert loaded.kind == "season"
    assert loaded.platform == "steam"
    assert loaded.account_id == "account.test"
    assert loaded.season_id == "test-season"
    assert loaded.payload == payload
    assert loaded.fetched_at.replace(tzinfo=UTC) == fetched_at
    assert loaded.expires_at.replace(tzinfo=UTC) == expires_at


def test_serving_cache_repository_upsert_replaces_same_key_in_place(session: Session) -> None:
    repo = IngestionRepository(session)
    first = datetime(2026, 9, 22, 1, 0, tzinfo=UTC)
    second = first + timedelta(minutes=5)

    repo.upsert_serving_cache_snapshot(
        cache_key="lifetime:steam:account.test",
        kind="lifetime",
        platform="steam",
        account_id="account.test",
        season_id=None,
        payload={"game_modes": [{"game_mode": "solo", "kills": 1}]},
        fetched_at=first,
        expires_at=first + timedelta(minutes=10),
    )
    repo.upsert_serving_cache_snapshot(
        cache_key="lifetime:steam:account.test",
        kind="lifetime",
        platform="steam",
        account_id="account.test",
        season_id=None,
        payload={"game_modes": [{"game_mode": "solo", "kills": 9}]},
        fetched_at=second,
        expires_at=second + timedelta(minutes=10),
    )
    session.commit()

    loaded = repo.load_serving_cache_snapshot("lifetime:steam:account.test")
    assert loaded is not None
    assert loaded.payload["game_modes"][0]["kills"] == 9
    assert loaded.fetched_at.replace(tzinfo=UTC) == second

    count = session.execute(
        text("SELECT count(*) FROM app.serving_cache_snapshots")
    ).scalar_one()
    assert count == 1
