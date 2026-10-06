from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock

import pytest
from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import Session, sessionmaker

from pubg_insight.domain.ingestion import PlayerSnapshot
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.repositories.models import Base, PlayerModel, ServingCacheSnapshotModel
from pubg_insight.services.product import ProductService

FIXTURES = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "pubg"
PLAYER_NAME = "WiskyNINJA"
PLAYER_ID = "account.test"
SEASON_ID = "division.bro.official.pc-2018-01"


def _ranked_fixture() -> dict[str, Any]:
    return json.loads((FIXTURES / "ranked.json").read_text(encoding="utf-8"))


def _seasons_fixture() -> dict[str, Any]:
    season = json.loads((FIXTURES / "season.json").read_text(encoding="utf-8"))
    return {"data": [season["data"]]}


@pytest.fixture
def session() -> Session:
    engine = create_engine("sqlite://")
    connection = engine.connect()
    connection.execute(text("ATTACH DATABASE '' AS app"))
    connection.commit()
    Base.metadata.create_all(connection)
    factory = sessionmaker(bind=connection, expire_on_commit=False)
    sess = factory()
    try:
        yield sess
    finally:
        sess.close()
        connection.close()
        engine.dispose()


def _persist_player(repo: IngestionRepository, session: Session) -> None:
    repo.upsert_player(
        PlayerSnapshot(
            platform="steam",
            account_id=PLAYER_ID,
            player_name=PLAYER_NAME,
            match_ids=(),
        )
    )
    session.commit()


def _season_payload(kills: int = 7) -> dict[str, Any]:
    return {
        "platform": "steam",
        "account_id": PLAYER_ID,
        "player_name": PLAYER_NAME,
        "season_id": SEASON_ID,
        "game_modes": [
            {
                "game_mode": "solo",
                "rounds_played": 2,
                "wins": 0,
                "losses": 2,
                "top10s": 1,
                "kills": kills,
                "assists": 0,
                "damage_dealt": 123.4,
                "headshot_kills": 1,
                "longest_kill": 20.0,
                "revives": 0,
                "time_survived": 100.0,
                "walk_distance": 50.0,
                "ride_distance": 0.0,
                "swim_distance": 0.0,
            }
        ],
    }


def _persist_current_season(
    repo: IngestionRepository,
    *,
    now: datetime,
    fresh: bool = True,
) -> None:
    repo.upsert_serving_cache_snapshot(
        cache_key="current-season:steam",
        kind="current_season",
        platform="steam",
        account_id=None,
        season_id=SEASON_ID,
        payload={"season_id": SEASON_ID},
        fetched_at=now - timedelta(minutes=1),
        expires_at=now + timedelta(hours=1) if fresh else now - timedelta(seconds=1),
    )


def _persist_season(
    repo: IngestionRepository,
    *,
    now: datetime,
    fresh: bool,
    kills: int = 7,
) -> None:
    repo.upsert_serving_cache_snapshot(
        cache_key=f"season:steam:{PLAYER_ID}:{SEASON_ID}",
        kind="season",
        platform="steam",
        account_id=PLAYER_ID,
        season_id=SEASON_ID,
        payload=_season_payload(kills),
        fetched_at=now - timedelta(minutes=11),
        expires_at=now + timedelta(minutes=1) if fresh else now - timedelta(seconds=1),
    )


def test_fresh_season_cache_returns_without_any_pubg_upstream_call(session: Session) -> None:
    repo = IngestionRepository(session)
    _persist_player(repo, session)
    now = datetime.now(UTC)
    _persist_current_season(repo, now=now)
    _persist_season(repo, now=now, fresh=True)
    session.commit()

    client = MagicMock()
    refresh = MagicMock()
    service = ProductService(
        repository=repo,
        pubg_client=client,
        summary_refresh_enqueuer=refresh,
    )

    result = service.season_summary("steam", PLAYER_NAME, "current")

    assert result.season_id == SEASON_ID
    assert result.game_modes[0].kills == 7
    client.get_seasons.assert_not_called()
    client.get_player_season.assert_not_called()
    refresh.assert_not_called()


def test_stale_season_cache_returns_immediately_and_enqueues_one_refresh(session: Session) -> None:
    repo = IngestionRepository(session)
    _persist_player(repo, session)
    now = datetime.now(UTC)
    _persist_current_season(repo, now=now)
    _persist_season(repo, now=now, fresh=False, kills=4)
    session.commit()

    client = MagicMock()
    refresh = MagicMock()
    service = ProductService(
        repository=repo,
        pubg_client=client,
        summary_refresh_enqueuer=refresh,
    )

    result = service.season_summary("steam", PLAYER_NAME, "current")

    assert result.game_modes[0].kills == 4
    client.get_seasons.assert_not_called()
    client.get_player_season.assert_not_called()
    refresh.assert_called_once_with("season", "steam", PLAYER_NAME, SEASON_ID)


def test_season_cache_miss_fills_once_then_second_call_is_zero_upstream(session: Session) -> None:
    repo = IngestionRepository(session)
    _persist_player(repo, session)

    client = MagicMock()
    client.get_seasons.return_value = _seasons_fixture()
    client.get_player_season.return_value = _ranked_fixture()
    refresh = MagicMock()
    service = ProductService(
        repository=repo,
        pubg_client=client,
        summary_refresh_enqueuer=refresh,
    )

    first = service.season_summary("steam", PLAYER_NAME, "current")
    second = service.season_summary("steam", PLAYER_NAME, "current")

    assert first == second
    client.get_seasons.assert_called_once_with("steam")
    client.get_player_season.assert_called_once_with("steam", PLAYER_ID, SEASON_ID)
    refresh.assert_not_called()

    assert repo.load_serving_cache_snapshot("current-season:steam") is not None
    assert (
        repo.load_serving_cache_snapshot(f"season:steam:{PLAYER_ID}:{SEASON_ID}")
        is not None
    )


def test_stale_current_season_catalog_returns_cached_summary_and_refreshes_current(
    session: Session,
) -> None:
    repo = IngestionRepository(session)
    _persist_player(repo, session)
    now = datetime.now(UTC)
    _persist_current_season(repo, now=now, fresh=False)
    _persist_season(repo, now=now, fresh=True)
    session.commit()

    client = MagicMock()
    refresh = MagicMock()
    service = ProductService(
        repository=repo,
        pubg_client=client,
        summary_refresh_enqueuer=refresh,
    )

    result = service.season_summary("steam", PLAYER_NAME, "current")

    assert result.season_id == SEASON_ID
    client.get_seasons.assert_not_called()
    client.get_player_season.assert_not_called()
    refresh.assert_called_once_with("season", "steam", PLAYER_NAME, "current")


def test_ranked_and_lifetime_fill_once_then_repeat_reads_are_zero_upstream(
    session: Session,
) -> None:
    repo = IngestionRepository(session)
    _persist_player(repo, session)

    client = MagicMock()
    client.get_player_ranked.return_value = _ranked_fixture()
    client.get_player_lifetime.return_value = _ranked_fixture()
    refresh = MagicMock()
    service = ProductService(
        repository=repo,
        pubg_client=client,
        summary_refresh_enqueuer=refresh,
    )

    ranked_first = service.ranked_summary("steam", PLAYER_NAME, SEASON_ID)
    lifetime_first = service.lifetime_summary("steam", PLAYER_NAME)
    ranked_second = service.ranked_summary("steam", PLAYER_NAME, SEASON_ID)
    lifetime_second = service.lifetime_summary("steam", PLAYER_NAME)

    assert ranked_first == ranked_second
    assert lifetime_first == lifetime_second
    client.get_player_ranked.assert_called_once_with("steam", PLAYER_ID, SEASON_ID)
    client.get_player_lifetime.assert_called_once_with("steam", PLAYER_ID)
    refresh.assert_not_called()


def test_cache_fill_uses_frozen_summary_and_current_season_ttls(session: Session) -> None:
    repo = IngestionRepository(session)
    _persist_player(repo, session)

    client = MagicMock()
    client.get_seasons.return_value = _seasons_fixture()
    client.get_player_season.return_value = _ranked_fixture()
    service = ProductService(repository=repo, pubg_client=client)

    service.season_summary("steam", PLAYER_NAME, "current")

    current = repo.load_serving_cache_snapshot("current-season:steam")
    summary = repo.load_serving_cache_snapshot(
        f"season:steam:{PLAYER_ID}:{SEASON_ID}"
    )
    assert current is not None
    assert summary is not None

    current_ttl = (
        ProductService._as_utc(current.expires_at)
        - ProductService._as_utc(current.fetched_at)
    ).total_seconds()
    summary_ttl = (
        ProductService._as_utc(summary.expires_at)
        - ProductService._as_utc(summary.fetched_at)
    ).total_seconds()

    assert current_ttl == 21600
    assert summary_ttl == 1800  # round 12: 30 min (manual refresh covers "now"; saves PUBG budget)


def test_stale_lifetime_cache_returns_cached_data_and_enqueues_refresh(
    session: Session,
) -> None:
    repo = IngestionRepository(session)
    _persist_player(repo, session)

    client = MagicMock()
    client.get_player_lifetime.return_value = _ranked_fixture()
    refresh = MagicMock()
    service = ProductService(
        repository=repo,
        pubg_client=client,
        summary_refresh_enqueuer=refresh,
    )

    initial = service.lifetime_summary("steam", PLAYER_NAME)
    model = session.execute(
        select(ServingCacheSnapshotModel).where(
            ServingCacheSnapshotModel.cache_key == f"lifetime:steam:{PLAYER_ID}"
        )
    ).scalar_one()
    model.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    session.commit()
    client.get_player_lifetime.reset_mock()

    cached = service.lifetime_summary("steam", PLAYER_NAME)

    assert cached == initial
    client.get_player_lifetime.assert_not_called()
    refresh.assert_called_once_with("lifetime", "steam", PLAYER_NAME, None)


def test_summary_read_of_stale_player_enqueues_identity_refresh_without_sync_lookup(
    session: Session,
) -> None:
    repo = IngestionRepository(session)
    _persist_player(repo, session)
    now = datetime.now(UTC)
    _persist_current_season(repo, now=now)
    _persist_season(repo, now=now, fresh=True)

    model = session.execute(
        select(PlayerModel).where(PlayerModel.account_id == PLAYER_ID)
    ).scalar_one()
    model.updated_at = now - timedelta(minutes=16)  # past the 15 min player refresh
    session.commit()

    client = MagicMock()
    player_refresh = MagicMock()
    service = ProductService(
        repository=repo,
        pubg_client=client,
        player_refresh_enqueuer=player_refresh,
    )

    result = service.season_summary("steam", PLAYER_NAME, "current")

    assert result.season_id == SEASON_ID
    client.get_player.assert_not_called()
    client.get_seasons.assert_not_called()
    client.get_player_season.assert_not_called()
    player_refresh.assert_called_once_with("steam", PLAYER_NAME)


def test_stale_persisted_player_returns_immediately_and_enqueues_player_refresh(
    session: Session,
) -> None:
    repo = IngestionRepository(session)
    _persist_player(repo, session)

    model = session.execute(
        select(PlayerModel).where(PlayerModel.account_id == PLAYER_ID)
    ).scalar_one()
    model.updated_at = datetime.now(UTC) - timedelta(minutes=16)  # past the 15 min player refresh
    session.commit()

    client = MagicMock()
    player_refresh = MagicMock()
    service = ProductService(
        repository=repo,
        pubg_client=client,
        player_refresh_enqueuer=player_refresh,
    )

    result = service.resolve_player("steam", PLAYER_NAME)

    assert result.player_name == PLAYER_NAME
    assert result.state == "stale"
    client.get_player.assert_not_called()
    player_refresh.assert_called_once_with("steam", PLAYER_NAME)
