"""Member archive: tracked players, daily rank snapshots, history, and the two member routes."""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from pubg_insight.api.app import app
from pubg_insight.api.contract import RankedGameModeSummary, RankedSummaryResponse
from pubg_insight.api.dependencies import get_current_principal, get_db_session
from pubg_insight.archive import store
from pubg_insight.authz.jwt import AuthPrincipal
from pubg_insight.repositories.models import (
    AccountPreferenceModel,
    Base,
    MatchModel,
    PlayerFavoriteModel,
    PlayerMatchRefModel,
    PlayerModel,
)

NOW = datetime(2026, 11, 1, 3, 0, tzinfo=UTC)
USER = AuthPrincipal(sub="usr-1", claims={"sub": "usr-1", "role": "user"})
AUTH = {"Authorization": "Bearer t"}


@pytest.fixture
def session() -> Iterator[Session]:
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    conn = engine.connect()
    conn.execute(text("ATTACH DATABASE '' AS app"))
    conn.commit()
    Base.metadata.create_all(conn)
    s = sessionmaker(bind=conn, expire_on_commit=False)()
    yield s
    s.close()
    conn.close()
    engine.dispose()


def add_player(s: Session, n: int) -> tuple[str, str]:
    s.add(PlayerModel(platform="steam", account_id=f"account.{n}", player_name=f"P{n}", updated_at=NOW))
    s.flush()
    return "steam", f"account.{n}"


def summary(account: str, rp: float, tier: str = "Diamond", season: str = "s1") -> RankedSummaryResponse:
    return RankedSummaryResponse(
        platform="steam",
        account_id=account,
        player_name="x",
        season_id=season,
        game_modes=[
            RankedGameModeSummary(game_mode="squad-fpp", current_rank_point=rp, tier=tier, sub_tier="3", rounds_played=10, wins=1),
            RankedGameModeSummary(game_mode="solo"),  # no ranked data: no row
        ],
    )


def test_tracked_default_first_then_newest_favourites_capped(session: Session) -> None:
    default = add_player(session, 0)
    session.add(AccountPreferenceModel(auth_subject="usr-1", default_platform=default[0], default_account_id=default[1], created_at=NOW, updated_at=NOW))
    for n in range(1, 15):  # 14 favourites, the default is also one of them
        p = add_player(session, n)
        session.add(PlayerFavoriteModel(auth_subject="usr-1", platform=p[0], account_id=p[1], created_at=NOW + timedelta(minutes=n)))
    session.add(PlayerFavoriteModel(auth_subject="usr-1", platform=default[0], account_id=default[1], created_at=NOW + timedelta(hours=1)))
    session.flush()

    tracked = store.tracked_for_subject(session, "usr-1")

    assert tracked[0].kind == "default" and tracked[0].account_id == "account.0"
    assert len(tracked) == 1 + store.FAVORITES_PER_USER  # default + 10 newest favourites, no duplicate
    assert [t.account_id for t in tracked[1:3]] == ["account.14", "account.13"]
    assert {(t.platform, t.account_id) for t in store.all_tracked(session)} == {(t.platform, t.account_id) for t in tracked}


def test_snapshot_upserts_per_day_and_history_follows_the_latest_season(session: Session) -> None:
    platform, account = add_player(session, 1)
    d1, d2 = date(2026, 10, 31), date(2026, 11, 1)
    assert not store.has_snapshot(session, platform, account, d1)
    assert store.save_snapshot(session, summary(account, 2500.0), d1, NOW) == 1  # the empty mode is skipped
    assert store.has_snapshot(session, platform, account, d1)
    store.save_snapshot(session, summary(account, 2600.0), d1, NOW)  # same day: overwritten, not duplicated
    store.save_snapshot(session, summary(account, 2650.0), d2, NOW)
    store.save_snapshot(session, summary(account, 100.0, season="old"), date(2026, 10, 1), NOW)
    session.flush()

    # history reads relative to "today" in KST: pin it by asking for a wide window
    season, rows = store.rank_history(session, platform, account, days=365)
    assert season == "s1"
    assert [(r.snapshot_date, r.rank_point) for r in rows] == [(d1, 2600.0), (d2, 2650.0)]


def test_archived_matches_counts_only_completed_ingestion(session: Session) -> None:
    platform, account = add_player(session, 1)
    for i, status in enumerate(["complete", "complete", "pending"]):
        session.add(MatchModel(match_id=f"m{i}", platform=platform, created_at="2026-10-30T00:00:00Z", ingestion_status=status, updated_at=NOW))
        session.add(PlayerMatchRefModel(platform=platform, account_id=account, match_id=f"m{i}", source_order=i, discovered_at=NOW))
    session.flush()
    assert store.archived_matches(session, platform, account) == 2


@pytest.fixture
def client(session: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db_session] = lambda: session
    app.dependency_overrides[get_current_principal] = lambda: USER
    yield TestClient(app)
    app.dependency_overrides.pop(get_db_session, None)
    app.dependency_overrides.pop(get_current_principal, None)


def test_routes_status_and_history_only_for_tracked_players(client: TestClient, session: Session) -> None:
    mine = add_player(session, 1)
    other = add_player(session, 2)
    session.add(AccountPreferenceModel(auth_subject="usr-1", default_platform=mine[0], default_account_id=mine[1], created_at=NOW, updated_at=NOW))
    session.flush()
    store.save_snapshot(session, summary(mine[1], 2700.0), store.kst_today(), NOW)
    session.flush()

    status = client.get("/api/v1/me/archive", headers=AUTH)
    assert status.status_code == 200
    body = status.json()
    assert body["favorites_cap"] == store.FAVORITES_PER_USER
    assert [(i["player_name"], i["kind"]) for i in body["items"]] == [("P1", "default")]

    hist = client.get("/api/v1/me/rank-history", params={"platform": mine[0], "account_id": mine[1]}, headers=AUTH)
    assert hist.status_code == 200
    assert hist.json()["points"][0]["rank_point"] == 2700.0

    denied = client.get("/api/v1/me/rank-history", params={"platform": other[0], "account_id": other[1]}, headers=AUTH)
    assert denied.status_code == 404 and denied.json()["detail"]["code"] == "NOT_TRACKED"
