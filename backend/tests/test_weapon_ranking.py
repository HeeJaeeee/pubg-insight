"""Global weapon ranking: attack-chain kills/damage, bot and non-matchmaking exclusions, min uses, cache (PostgreSQL)."""
from __future__ import annotations

import os
from collections.abc import Generator
from contextlib import contextmanager
from datetime import UTC, datetime

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

import pubg_insight.services.weapon_ranking as wr
from pubg_insight.repositories.models import (
    DamageEvidenceModel,
    KillEvidenceModel,
    MatchModel,
    MatchParticipantModel,
    WeaponUseEvidenceModel,
)
from pubg_insight.serving.response_cache import InMemoryResponseCache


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


def _match(s: Session, match_id: str, *, mode: str = "squad", mtype: str = "official") -> None:
    s.add(MatchModel(match_id=match_id, platform="steam", created_at="2026-10-30T10:00:00Z", ingestion_status="complete",
                     updated_at=datetime.now(UTC), map_name="Baltic_Main", game_mode=mode, match_type=mtype, telemetry_version=3))
    s.flush()


def _use(s: Session, mid: str, acc: str, weapon: str, attack: int, *, placement: int | None = 5) -> None:
    s.add(WeaponUseEvidenceModel(match_id=mid, event_fingerprint=f"{mid}-{acc}-{weapon}-{attack}", attack_id=attack,
                                 player_account_id=acc, weapon_item_id=weapon, occurred_at="t"))
    if s.get(MatchParticipantModel, (mid, acc)) is None:
        s.add(MatchParticipantModel(match_id=mid, account_id=acc, player_name=acc, placement=placement))
    s.flush()


def _kill(s: Session, mid: str, acc: str, attack: int, *, suicide: bool = False) -> None:
    s.add(KillEvidenceModel(match_id=mid, event_fingerprint=f"k-{mid}-{acc}-{attack}", attack_id=attack, killer_account_id=acc,
                            victim_account_id="v", is_suicide=suicide))


def _dmg(s: Session, mid: str, acc: str, attack: int, dmg: float, victim: str = "v") -> None:
    s.add(DamageEvidenceModel(match_id=mid, event_fingerprint=f"d-{mid}-{acc}-{attack}-{victim}", attack_id=attack, attacker_account_id=acc,
                              victim_account_id=victim, damage=dmg, damage_type_category="Damage_Gun", occurred_at="t"))


def test_ranking_counts_attack_chain_and_excludes_bots_and_non_matchmaking(session: Session, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(wr, "MIN_USES", 2)
    for mid in ("m1", "m2"):
        _match(session, mid)
    _match(session, "m-custom", mtype="custom")
    for mid, acc, place in (("m1", "a", 1), ("m2", "a", 20), ("m1", "b", 3)):
        _use(session, mid, acc, "Item_Weapon_M416_C", 1, placement=place)
        _use(session, mid, acc, "Item_Weapon_M416_C", 2, placement=place)  # same player-match: one use, 2 attacks
    _use(session, "m1", "ai.bot", "Item_Weapon_M416_C", 1)
    _use(session, "m-custom", "a", "Item_Weapon_M416_C", 1)
    _use(session, "m1", "a", "Item_Weapon_AWM_C", 9)  # one use only: hidden by MIN_USES
    _kill(session, "m1", "a", 1)
    _kill(session, "m1", "a", 2, suicide=True)  # suicide excluded
    _kill(session, "m1", "b", 1)
    _kill(session, "m1", "a", 77)  # no linked attack: not attributed
    _dmg(session, "m1", "a", 1, 40.0)
    _dmg(session, "m1", "a", 1, 15.0, victim="a")  # self damage excluded
    _dmg(session, "m2", "a", 2, 10.0)
    session.flush()

    out = wr.WeaponRankingService(session).ranking()  # no cache: computed inline
    assert [i.weapon_item_id for i in out.items] == ["Item_Weapon_M416_C"]
    m = out.items[0]
    assert (m.uses, m.attacks, m.kills) == (3, 6, 2)
    assert m.damage == 50.0
    assert m.average_placement == pytest.approx((1 + 20 + 3) / 3)
    assert m.top10_rate == pytest.approx(2 / 3)
    assert out.matches >= 2


def _service(session: Session, cache: InMemoryResponseCache, spawned: list) -> wr.WeaponRankingService:
    @contextmanager
    def scope() -> Generator[Session]:
        yield session

    return wr.WeaponRankingService(session, cache, spawn=spawned.append, session_scope_factory=scope)


def test_cold_cache_answers_not_ready_and_computes_off_the_request_path(session: Session, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(wr, "MIN_USES", 1)
    cache, spawned = InMemoryResponseCache(), []
    _match(session, "mc")
    _use(session, "mc", "a", "Item_Weapon_AK47_C", 1)
    svc = _service(session, cache, spawned)

    cold = svc.ranking()
    assert (cold.ready, cold.items) == (False, []) and len(spawned) == 1  # request did not run the aggregate
    spawned.pop()()  # the background job
    warm = svc.ranking()
    assert warm.ready and [i.weapon_item_id for i in warm.items] == ["Item_Weapon_AK47_C"] and not spawned

    _use(session, "mc", "z", "Item_Weapon_AK47_C", 1)
    assert svc.ranking().model_dump() == warm.model_dump()  # served from cache until stale


def test_stale_cache_is_served_and_refreshed(session: Session, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(wr, "MIN_USES", 1)
    cache, spawned = InMemoryResponseCache(), []
    _match(session, "ms")
    _use(session, "ms", "a", "Item_Weapon_M16A4_C", 1)
    svc = _service(session, cache, spawned)
    svc.ranking()
    spawned.pop()()
    monkeypatch.setattr(wr, "FRESH_SECONDS", -1)
    assert svc.ranking().ready and len(spawned) == 1


def test_refresh_skips_when_another_process_is_already_computing(session: Session, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(wr, "MIN_USES", 1)
    cache, spawned = InMemoryResponseCache(), []
    _match(session, "mr")
    _use(session, "mr", "a", "Item_Weapon_AK47_C", 1)
    cache.set(wr._RUNNING_KEY, {"running": True}, 60)  # another API process holds the flight
    svc = _service(session, cache, spawned)
    svc.ranking()
    spawned.pop()()
    assert cache.get(wr._KEY) is None  # nothing computed here
    cache.delete(wr._RUNNING_KEY)
    svc.ranking()
    spawned.pop()()
    assert cache.get(wr._KEY) is not None and cache.get(wr._RUNNING_KEY) is None  # marker released
