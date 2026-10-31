"""Per-map overview (Home map strip): exclusions, bins, top weapons, thin flag, unknown map (PostgreSQL)."""
from __future__ import annotations

import os
from collections.abc import Generator
from datetime import UTC, datetime

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from pubg_insight.repositories.models import CombatEventModel, MatchModel, PlayerTrackModel
from pubg_insight.services.map_overview import CELL_CM, MapNotFoundError, MapOverviewService
from pubg_insight.serving.response_cache import InMemoryResponseCache

MAP = "Tiger_Main"


@pytest.fixture
def session() -> Generator[Session]:
    db_url = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL")
    if not db_url or "postgresql" not in db_url:
        pytest.skip("PostgreSQL TEST_DATABASE_URL required")
    engine = create_engine(db_url)
    connection = engine.connect()
    transaction = connection.begin()
    sess = sessionmaker(bind=connection, expire_on_commit=False)()
    try:
        yield sess
    finally:
        sess.close()
        transaction.rollback()
        connection.close()
        engine.dispose()


def _match(s: Session, match_id: str, *, map_name: str = MAP, mode: str = "squad", mtype: str = "official", status: str = "complete", tv: int = 3) -> None:
    s.add(
        MatchModel(
            match_id=match_id, platform="steam", created_at="2026-10-30T10:00:00Z", ingestion_status=status,
            updated_at=datetime.now(UTC), map_name=map_name, game_mode=mode, match_type=mtype, telemetry_version=tv,
        )
    )
    s.flush()


def _land(s: Session, match_id: str, account: str, x: float, y: float) -> None:
    s.add(PlayerTrackModel(match_id=match_id, account_id=account, landing_x=x, landing_y=y, route=[]))


def _kill(s: Session, match_id: str, n: int, attacker: str, victim: str, *, x: float, y: float, weapon: str = "WeapHK416_C", distance: float = 5000.0, head: bool = False, suicide: bool = False, category: str = "Damage_Gun") -> None:
    s.add(
        CombatEventModel(
            match_id=match_id, event_fingerprint=f"{match_id}-{n}", kind="kill", occurred_at="2026-10-30T10:05:00Z", elapsed_seconds=300.0,
            attacker_account_id=attacker, attacker_name="a", victim_account_id=victim, victim_name="v", victim_x=x, victim_y=y,
            damage_causer=weapon, damage_reason="Torso", damage_category=category, distance=distance, is_headshot=head, is_suicide=suicide,
        )
    )


def test_overview_counts_only_real_matchmaking_humans_and_bins_in_100_m_cells(session: Session) -> None:
    _match(session, "m1")
    _match(session, "m-tdm", mode="tdm")  # not battle royale
    _match(session, "m-custom", mtype="custom")  # not matchmaking
    _match(session, "m-header", status="header", tv=0)  # not parsed
    _match(session, "m-other-map", map_name="Baltic_Main")
    for mid in ("m1", "m-tdm", "m-custom", "m-header", "m-other-map"):
        _land(session, mid, f"account.{mid}", 25_000, 35_000)
    _land(session, "m1", "ai.bot1", 25_000, 35_000)  # bot landing is dropped
    _land(session, "m1", "account.second", 29_999, 35_000)  # same 100 m cell as 25_000
    _land(session, "m1", "account.third", 125_000, 35_000)

    _kill(session, "m1", 1, "account.a", "account.b", x=55_000, y=65_000, weapon="WeapHK416_C", distance=10_000, head=True)
    _kill(session, "m1", 2, "account.a", "account.c", x=55_500, y=65_500, weapon="WeapHK416_C", distance=30_000)
    _kill(session, "m1", 3, "account.d", "account.e", x=95_000, y=65_000, weapon="WeapAWM_C", distance=50_000)
    _kill(session, "m1", 4, "ai.bot", "account.f", x=1, y=1)  # bot killer
    _kill(session, "m1", 5, "account.a", "ai.bot", x=1, y=1)  # bot victim
    _kill(session, "m1", 6, "account.a", "account.a", x=1, y=1)  # self
    _kill(session, "m1", 7, "account.a", "account.g", x=1, y=1, suicide=True)
    _kill(session, "m1", 8, "account.a", "account.h", x=55_000, y=65_000, weapon="ProjGrenade_C", distance=0, category="Damage_Explosion")  # counted as a death, not a gun kill
    _kill(session, "m-tdm", 1, "account.a", "account.b", x=55_000, y=65_000)
    session.flush()

    out = MapOverviewService(session).overview(MAP)
    assert out.cell_cm == CELL_CM
    assert out.sample.matches == 1
    cells = {(c.x, c.y): c.n for c in out.landings}
    assert cells == {(2, 3): 2, (12, 3): 1}  # 25_000 and 29_999 share a cell; the bot, other modes and the other map are out
    assert out.sample.landings == 3
    deaths = {(c.x, c.y): c.n for c in out.deaths}
    assert deaths == {(5, 6): 3, (9, 6): 1}  # kills 1, 2 and the grenade death in one cell
    assert out.sample.deaths == 4
    assert [(w.damage_causer, w.kills, w.headshot_kills) for w in out.weapons] == [("WeapHK416_C", 2, 1), ("WeapAWM_C", 1, 0)]
    assert out.weapons[0].median_distance_m == 200.0  # median of 100 m and 300 m
    assert out.kill_distance_median_m == 300.0
    assert out.kill_distance_p90_m is not None and out.kill_distance_p90_m > 300.0
    assert out.thin is True


def test_thin_flag_unknown_map_and_listing(session: Session) -> None:
    for i in range(30):
        _match(session, f"many-{i}")
    session.flush()
    service = MapOverviewService(session)
    assert service.overview(MAP).thin is False
    listing = {i.map_name: i for i in service.list_maps().items}
    assert listing[MAP].matches == 30 and listing["Baltic_Main"].matches == 0
    assert next(iter(listing)) == "Baltic_Main"  # lobby order
    with pytest.raises(MapNotFoundError):
        service.overview("Range_Main")


def test_responses_are_cached(session: Session) -> None:
    cache = InMemoryResponseCache()
    service = MapOverviewService(session, cache)
    service.overview(MAP)
    service.list_maps()
    assert len(cache.sets) == 2 and all(ttl >= 3600 for _, ttl in cache.sets)
    _match(session, "late")
    session.flush()
    assert service.overview(MAP).sample.matches == 0  # served from the cache


def test_routes_return_the_overview_and_404_for_unknown_maps(session: Session) -> None:
    from fastapi.testclient import TestClient

    from pubg_insight.api.app import app
    from pubg_insight.api.dependencies import get_map_overview_service

    app.dependency_overrides[get_map_overview_service] = lambda: MapOverviewService(session)
    try:
        client = TestClient(app)
        ok = client.get(f"/api/v1/maps/{MAP}")
        assert ok.status_code == 200 and ok.json()["map_name"] == MAP and ok.json()["thin"] is True
        assert client.get("/api/v1/maps").json()["items"][0]["map_name"] == "Baltic_Main"
        missing = client.get("/api/v1/maps/Range_Main")
        assert missing.status_code == 404 and missing.json()["detail"]["code"] == "MAP_NOT_FOUND"
    finally:
        app.dependency_overrides.pop(get_map_overview_service, None)
