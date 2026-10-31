"""Spatial combat telemetry (round 5): parser, persistence, lazy re-parse, combat read models."""
from __future__ import annotations

import os
from collections.abc import Generator
from typing import Any

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from pubg_insight.pubg.client import PubgClient, PubgClientConfig
from pubg_insight.pubg.ingestion import IngestionService
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.services.combat import cause_category
from pubg_insight.services.product import ProductService
from pubg_insight.telemetry.combat import (
    ROUTE_MAX_POINTS,
    TELEMETRY_VERSION,
    parse_combat_telemetry,
)
from tests.support.pubg_fixture_transport import build_fixture_transport

PLAYER_ID = "account.0000000000000001"
MATCH_ID = "00000000-0000-0000-0000-000000000001"


def _at(seconds: float) -> str:
    """Event-clock timestamp `seconds` after LogMatchStart (2026-01-02T00:00:00Z)."""
    whole, ms = int(seconds), round(seconds % 1 * 1000)
    return f"2026-01-02T{whole // 3600:02d}:{whole % 3600 // 60:02d}:{whole % 60:02d}.{ms:03d}Z"


def _char(account: str, name: str, x: float, y: float) -> dict[str, Any]:
    return {"accountId": account, "name": name, "teamId": 1, "location": {"x": x, "y": y, "z": 0}}


SYNTHETIC: list[dict[str, Any]] = [
    {"_T": "LogMatchStart", "_D": "2026-01-02T00:00:00Z"},
    {"_T": "LogParachuteLanding", "_D": "2026-01-02T00:01:40Z", "character": _char("a1", "Me", 1000, 2000)},
    # plane sample before landing — excluded from the ground route
    {"_T": "LogPlayerPosition", "_D": "2026-01-02T00:01:00Z", "elapsedTime": 60, "character": _char("a1", "Me", 50, 50)},
    *[
        {"_T": "LogPlayerPosition", "_D": f"2026-01-02T00:{2 + i // 6:02d}:{(i % 6) * 10:02d}Z", "elapsedTime": 120 + i * 10,
         "character": _char("a1", "Me", 1000 + i * 100, 2000)}
        for i in range(12)
    ],
    {"_T": "LogPlayerMakeGroggy", "_D": "2026-01-02T00:03:00Z", "attackId": 7, "dBNOId": 3, "damageReason": "HeadShot",
     "damageTypeCategory": "Damage_Gun", "damageCauserName": "WeapHK416_C", "distance": 8250.0,
     "attacker": _char("a1", "Me", 1500, 2000), "victim": _char("b1", "Enemy", 9750, 2000)},
    {"_T": "LogPlayerKillV2", "_D": "2026-01-02T00:03:05Z", "attackId": 8, "isSuicide": False,
     "killer": _char("a1", "Me", 1500, 2000), "victim": _char("b1", "Enemy", 9750, 2000),
     "killerDamageInfo": {"damageReason": "HeadShot", "damageTypeCategory": "Damage_Gun", "damageCauserName": "WeapHK416_C", "distance": 8250.0}},
    # bluezone death: environment attacker at 0,0 must not become a position
    {"_T": "LogPlayerKillV2", "_D": "2026-01-02T00:20:00Z", "attackId": -1, "isSuicide": False,
     "killer": None, "finisher": None, "victim": _char("a1", "Me", 5000, 6000),
     "killerDamageInfo": None, "finishDamageInfo": {"damageReason": "NonSpecific", "damageTypeCategory": "Damage_BlueZone", "damageCauserName": "BlueZoneBomb", "distance": -1}},
]


def test_parser_extracts_positions_landing_and_downsampled_ground_route() -> None:
    combat = parse_combat_telemetry(SYNTHETIC)
    assert combat.telemetry_version == TELEMETRY_VERSION
    kinds = [e.kind for e in combat.events]
    assert kinds == ["knock", "kill", "kill"]
    knock, kill, zone = combat.events
    assert knock.elapsed_seconds == 180.0 and knock.is_headshot and knock.distance == 8250.0
    assert (kill.attacker_x, kill.attacker_y, kill.victim_x) == (1500, 2000, 9750)
    assert kill.damage_causer == "WeapHK416_C"
    assert zone.attacker_account_id == "" and zone.attacker_x is None and zone.victim_x == 5000
    track = next(t for t in combat.tracks if t.account_id == "a1")
    assert (track.landing_x, track.landing_y) == (1000, 2000)
    # 12 samples every 10 s after landing -> all kept; plane sample dropped
    assert [p[0] for p in track.route] == list(range(120, 240, 10))
    assert all(p[1] >= 1000 for p in track.route)


def test_parser_is_idempotent_on_duplicates_and_caps_route_length() -> None:
    long_route = [
        {"_T": "LogPlayerPosition", "_D": _at(200 + i * 10), "elapsedTime": 200 + i * 10, "character": _char("a1", "Me", i, i)}
        for i in range(1, 600)
    ]
    combat = parse_combat_telemetry(SYNTHETIC + SYNTHETIC[-3:] + long_route)
    assert len(combat.events) == 3
    track = next(t for t in combat.tracks if t.account_id == "a1")
    assert 100 < len(track.route) <= ROUTE_MAX_POINTS


def test_cause_categories() -> None:
    assert cause_category("Damage_Gun") == "gun"
    assert cause_category("Damage_BlueZone") == "bluezone"
    assert cause_category("Damage_Explosion_Grenade") == "explosion"
    assert cause_category("Damage_Explosion_Vehicle") == "vehicle"
    assert cause_category("Damage_VehicleHit") == "vehicle"
    assert cause_category("Damage_Instant_Fall") == "fall"
    assert cause_category("Damage_Groggy") == "bleed"
    assert cause_category("Damage_Whatever") == "other"


# ------------------------------------------------------------------ persistence + serving (PostgreSQL)


@pytest.fixture
def repo() -> Generator[IngestionRepository]:
    db_url = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL")
    if not db_url or "postgresql" not in db_url:
        pytest.skip("PostgreSQL TEST_DATABASE_URL required")
    engine = create_engine(db_url)
    connection = engine.connect()
    transaction = connection.begin()
    sess: Session = sessionmaker(bind=connection, expire_on_commit=False)()
    try:
        yield IngestionRepository(sess)
    finally:
        sess.close()
        transaction.rollback()
        connection.close()
        engine.dispose()


def _ingest(repo: IngestionRepository) -> IngestionService:
    client = PubgClient(PubgClientConfig(api_key="dummy-test-key"), transport=build_fixture_transport())
    service = IngestionService(client=client, repository=repo)
    service.discover_player("steam", "WiskyNINJA")
    service.ingest_match("steam", MATCH_ID, PLAYER_ID)
    return service


def test_ingest_persists_combat_rows_and_stamps_telemetry_version(repo: IngestionRepository) -> None:
    _ingest(repo)
    assert repo.match_telemetry_version(MATCH_ID) == TELEMETRY_VERSION
    events = repo.load_combat_events([MATCH_ID])
    kills = [e for e in events if e.kind == "kill"]
    assert len(kills) == 3  # fixture: kill, suicide, unlinked kill
    first = next(e for e in kills if e.victim_account_id == "account.0000000000000102")
    assert (first.attacker_x, first.attacker_y, first.victim_x, first.victim_y) == (100, 200, 160, 260)
    assert first.distance == 150.5
    mine = repo.load_combat_events([MATCH_ID], PLAYER_ID)
    assert {e.event_fingerprint for e in mine} == {e.event_fingerprint for e in kills}


def test_lazy_reparse_rewrites_only_combat_rows(repo: IngestionRepository) -> None:
    service = _ingest(repo)
    before = len(repo.load_persisted_match(MATCH_ID).events.weapon_uses)  # type: ignore[union-attr]
    # simulate a match ingested before migration 0006
    from pubg_insight.repositories.models import MatchModel

    repo._session.get(MatchModel, MATCH_ID).telemetry_version = None  # type: ignore[union-attr]
    repo._session.flush()
    assert service.ingest_match("steam", MATCH_ID, PLAYER_ID) is None
    assert repo.match_telemetry_version(MATCH_ID) == TELEMETRY_VERSION
    assert len(repo.load_combat_events([MATCH_ID])) == 3  # replaced, not duplicated
    assert len(repo.load_persisted_match(MATCH_ID).events.weapon_uses) == before  # type: ignore[union-attr]


def _product(repo: IngestionRepository, enqueued: list[tuple[str, str, str]]) -> ProductService:
    return ProductService(repository=repo, ingestion_service=lambda p, m, a: enqueued.append((p, m, a)))  # type: ignore[arg-type]


def test_match_combat_and_player_combat_read_models(repo: IngestionRepository) -> None:
    _ingest(repo)
    enqueued: list[tuple[str, str, str]] = []
    product = _product(repo, enqueued)

    match = product.match_combat("steam", MATCH_ID, PLAYER_ID)
    assert match.state == "ready" and match.account_id == PLAYER_ID
    assert PLAYER_ID in match.team_account_ids
    kill = next(e for e in match.events if e.victim_account_id == "account.0000000000000102")
    assert kill.distance_m == 1.5 and kill.attacker_position is not None and kill.attacker_position.x == 100
    assert match.damage_taken is not None and match.damage_dealt is not None

    player = product.player_combat("steam", "WiskyNINJA")
    assert player.analyzed_match_count == 1
    assert player.kills == 2  # suicide excluded
    assert player.deaths == 1  # the suicide is still a death
    assert player.longest_kill_m == 1.5
    assert sum(b.kills for b in player.distance_bands) == 1  # one kill has no distance
    assert player.matches[0].match_id == MATCH_ID and len(player.matches[0].kills) == 2
    assert [v.player_name for v in player.victims][:1] in (["Victim-Two"], ["Victim-Three"])
    assert enqueued == []


def test_combat_endpoints_enqueue_reparse_for_old_matches(repo: IngestionRepository) -> None:
    _ingest(repo)
    from pubg_insight.repositories.models import MatchModel

    repo._session.get(MatchModel, MATCH_ID).telemetry_version = None  # type: ignore[union-attr]
    repo._session.flush()
    enqueued: list[tuple[str, str, str]] = []
    product = _product(repo, enqueued)
    match = product.match_combat("steam", MATCH_ID, PLAYER_ID)
    assert match.state == "pending" and match.events == []
    player = product.player_combat("steam", "WiskyNINJA")
    assert player.state == "pending" and player.analyzed_match_count == 0
    assert enqueued == [("steam", MATCH_ID, PLAYER_ID), ("steam", MATCH_ID, PLAYER_ID)]


# ------------------------------------------------------------------ zones + 2D replay


def _zone(t: int, blue_r: float, white_r: float) -> dict[str, Any]:
    return {
        "_T": "LogGameStatePeriodic",
        "_D": _at(t),
        "gameState": {
            "elapsedTime": t,
            "safetyZonePosition": {"x": 400_000, "y": 400_000, "z": 0},
            "safetyZoneRadius": blue_r,
            "poisonGasWarningPosition": {"x": 380_000, "y": 410_000, "z": 0},
            "poisonGasWarningRadius": white_r,
        },
    }


def test_zone_timeline_keeps_only_changes() -> None:
    combat = parse_combat_telemetry([{"_T": "LogMatchStart", "_D": _at(0)}, _zone(10, 500_000, 0), _zone(20, 500_000, 0), _zone(30, 480_000, 250_000), _zone(40, 480_000, 250_000)])
    assert [z.t for z in combat.zones] == [10, 30]
    assert combat.zones[1].blue_r == 480_000 and combat.zones[1].white_x == 380_000


def test_match_replay_read_model(repo: IngestionRepository) -> None:
    _ingest(repo)
    # add a zone timeline the way a real telemetry parse would
    parsed = parse_combat_telemetry(SYNTHETIC + [_zone(10, 500_000, 0), _zone(30, 480_000, 250_000)])
    from dataclasses import replace as dc_replace

    existing = parse_combat_telemetry([])
    repo.apply_combat_telemetry(MATCH_ID, dc_replace(existing, events=(), tracks=parsed.tracks, zones=parsed.zones))
    replay = _product(repo, []).match_replay("steam", MATCH_ID, PLAYER_ID)
    assert replay.state == "ready" and replay.account_id == PLAYER_ID
    assert [z.t for z in replay.zones] == [10, 30]
    assert replay.zones[1].white is not None and replay.zones[1].white_radius == 250_000
    assert {p.account_id for p in replay.players} >= {PLAYER_ID}
    assert all(p.death_times is not None for p in replay.players)  # current parser: every death is listed


# ------------------------------------------------------------------ mastery + leaderboard normalizers


def test_mastery_and_leaderboard_normalizers() -> None:
    from pubg_insight.pubg.mastery_normalizer import (
        normalize_leaderboard,
        normalize_survival_mastery,
        normalize_weapon_mastery,
    )

    weapons = normalize_weapon_mastery(
        {
            "data": {
                "type": "weaponMasterySummary",
                "attributes": {
                    "weaponSummaries": {
                        "Item_Weapon_AK47_C": {"XPTotal": 1000, "LevelCurrent": 12, "TierCurrent": 2, "StatsTotal": {"Kills": 30, "HeadShots": 9, "LongestDefeat": 210.5}},
                        "Item_Weapon_HK416_C": {"XPTotal": 90000, "LevelCurrent": 70, "TierCurrent": 7, "StatsTotal": {"Kills": 800, "DamagePlayer": -1}},
                        "NotAWeapon": {"LevelCurrent": 99},
                    }
                },
            }
        }
    )
    assert [w.weapon_item_id for w in weapons] == ["Item_Weapon_HK416_C", "Item_Weapon_AK47_C"]
    assert weapons[0].damage is None  # negative → unknown, never clamped to 0
    assert weapons[1].longest_defeat_m == 210.5

    survival = normalize_survival_mastery(
        {"data": {"attributes": {"level": 214, "tier": 3, "xp": 5000, "totalMatchesPlayed": 900, "stats": {"damageDealt": {"total": 1e5, "average": 180.2, "careerBest": 2100, "lastMatchValue": 95}, "top10": {"total": 400}}}}}
    )
    assert survival.level == 214 and survival.stats["damageDealt"].career_best == 2100
    assert survival.stats["top10"].average is None

    board = normalize_leaderboard(
        {
            "data": {"type": "leaderboard"},
            "included": [
                {"type": "player", "id": "account.b", "attributes": {"name": "B", "rank": 2, "stats": {"rankPoints": 4800, "tier": "Master", "subTier": "1", "games": 120}}},
                {"type": "player", "id": "account.a", "attributes": {"name": "A", "rank": 1, "stats": {"rankPoints": 5100, "kda": 4.2}}},
                {"type": "player", "id": "account.x", "attributes": {"name": "X"}},
            ],
        }
    )
    assert [e.player_name for e in board] == ["A", "B"]
    assert board[1].tier == "Master" and board[0].kda == 4.2


def test_leaderboard_zero_kda_placeholder_is_not_a_value() -> None:
    from pubg_insight.pubg.mastery_normalizer import normalize_leaderboard

    # live PUBG boards send kda/killDeathRatio 0 for every player alongside real kills
    board = normalize_leaderboard(
        {
            "data": {"type": "leaderboard"},
            "included": [
                {"type": "player", "id": "account.a", "attributes": {"name": "A", "rank": 1, "stats": {"kills": 204, "kda": 0, "averageKill": 2.79}}},
                {"type": "player", "id": "account.b", "attributes": {"name": "B", "rank": 2, "stats": {"kills": 0, "kda": 0}}},
            ],
        }
    )
    assert board[0].kda is None and board[0].average_kills == 2.79
    assert board[1].kda == 0.0  # no kills: a real zero


class _MasteryClient:
    def __init__(self) -> None:
        self.calls: list[str] = []

    def get_weapon_mastery(self, platform: str, account_id: str) -> dict[str, Any]:
        self.calls.append("weapon")
        return {"data": {"attributes": {"weaponSummaries": {"Item_Weapon_AK47_C": {"LevelCurrent": 5, "XPTotal": 10}}}}}

    def get_survival_mastery(self, platform: str, account_id: str) -> dict[str, Any]:
        self.calls.append("survival")
        return {"data": {"attributes": {"level": 30}}}

    def get_seasons(self, platform: str) -> dict[str, Any]:
        return {"data": [{"type": "season", "id": "division.bro.official.pc-2018-40", "attributes": {"isCurrentSeason": True}}]}

    def get_leaderboard(self, shard: str, season: str, mode: str) -> dict[str, Any]:
        self.calls.append(f"lb:{shard}:{season}:{mode}")
        return {"data": {"type": "leaderboard"}, "included": [{"type": "player", "id": "account.a", "attributes": {"name": "A", "rank": 1, "stats": {}}}]}


class _SnapshotRepo:
    """Player lookup + serving snapshots in memory (layer 2 stand-in)."""

    def __init__(self) -> None:
        self.snapshots: dict[str, Any] = {}

    def load_player_by_name(self, platform: str, name: str) -> Any:
        from pubg_insight.domain.ingestion import PlayerSnapshot

        return PlayerSnapshot(platform="steam", account_id=PLAYER_ID, player_name="WiskyNINJA", match_ids=())

    def load_serving_cache_snapshot(self, key: str) -> Any:
        return self.snapshots.get(key)

    def upsert_serving_cache_snapshot(self, **kw: Any) -> None:
        from pubg_insight.repositories.ingestion import ServingCacheSnapshot

        self.snapshots[kw["cache_key"]] = ServingCacheSnapshot(**kw)


def test_mastery_and_leaderboard_serve_from_snapshot_before_upstream() -> None:
    client, repo = _MasteryClient(), _SnapshotRepo()
    service = ProductService(repository=repo, pubg_client=client)  # type: ignore[arg-type]
    first = service.player_mastery("steam", "WiskyNINJA")
    again = service.player_mastery("steam", "WiskyNINJA")
    assert first == again and first.survival is not None and first.survival.level == 30
    assert client.calls == ["weapon", "survival"]  # second read served from the snapshot

    board = service.leaderboard("pc-as", "squad-fpp")
    service.leaderboard("pc-as", "squad-fpp")
    assert board.entries[0].player_name == "A" and board.season_id == "division.bro.official.pc-2018-40"
    assert [c for c in client.calls if c.startswith("lb:")] == ["lb:pc-as:division.bro.official.pc-2018-40:squad-fpp"]
    with pytest.raises(Exception):  # noqa: B017 - PubgValidationError
        service.leaderboard("pc-mars", "squad")


def _pos(t: float, x: float, drift: float = 0.0) -> dict[str, Any]:
    # `elapsedTime` is the game clock; real telemetry lags the event clock (`_D`) by up to ~40 s
    return {"_T": "LogPlayerPosition", "_D": _at(t), "elapsedTime": t - drift, "character": _char("a1", "Me", x, 0)}


def test_route_drops_death_to_respawn_flight_and_corpse_samples() -> None:
    kill = {"_T": "LogPlayerKillV2", "_D": _at(100), "attackId": 1, "isSuicide": False, "killer": _char("b1", "E", 0, 0),
            "victim": _char("a1", "Me", 1100, 0), "killerDamageInfo": {"damageReason": "Torso", "damageTypeCategory": "Damage_Gun", "damageCauserName": "W", "distance": 100.0}}
    final_kill = {**kill, "_D": _at(300), "attackId": 2}

    def land(t: float) -> dict[str, Any]:
        return {"_T": "LogParachuteLanding", "_D": _at(t), "character": _char("a1", "Me", 1000, 0)}

    raw = [
        {"_T": "LogMatchStart", "_D": _at(0)},
        _pos(10, 50), land(30),
        *[_pos(t, 1000 + t) for t in (40, 50, 60, 70, 80, 90)],  # life 1 on the ground
        kill,
        *[_pos(t, 1100) for t in (110, 120)],  # corpse
        *[_pos(t, 9000 + t * 100) for t in (180, 190)],  # respawn flight at plane speed
        land(200),
        *[_pos(t, 2000 + t) for t in (210, 220, 230)],  # life 2
        final_kill,
        _pos(310, 2300), _pos(320, 2300),  # after the final death
    ]
    route = next(t for t in parse_combat_telemetry(raw).tracks if t.account_id == "a1").route
    assert [p[0] for p in route] == [40, 50, 60, 70, 80, 90, 210, 220, 230]


def test_route_keeps_jittery_samples_and_uses_the_event_clock() -> None:
    raw = [{"_T": "LogMatchStart", "_D": _at(0)}, {"_T": "LogParachuteLanding", "_D": _at(5), "character": _char("a1", "Me", 0, 0)}]
    # ~9.9 s native cadence, game clock 30 s behind the event clock
    raw += [_pos(10 + i * 9.9 + 0.5, i + 1, drift=30) for i in range(20)]
    route = next(t for t in parse_combat_telemetry(raw).tracks if t.account_id == "a1").route
    assert len(route) == 20
    assert route[0][0] == 10 and route[-1][0] == 198


def test_replay_player_lists_every_death_and_keeps_the_last_for_old_clients() -> None:
    from types import SimpleNamespace

    from pubg_insight.services.combat import replay_player

    who = SimpleNamespace(account_id="a1", player_name="Me", team_id=1, placement=3)
    revived = replay_player(who, None, [1413.0, 92.0])
    assert revived.death_times == [92.0, 1413.0] and revived.death_seconds == 1413.0
    alive = replay_player(who, None, [])
    assert alive.death_times == [] and alive.death_seconds is None
    old = replay_player(who, None, [92.0, 1413.0], legacy=True)
    assert old.death_times is None and old.death_seconds == 1413.0


def test_old_telemetry_stays_servable_and_is_reparsed_only_while_pubg_has_the_match() -> None:
    from datetime import UTC, datetime, timedelta

    from pubg_insight.services.product import telemetry_serving

    day = lambda n: (datetime.now(UTC) - timedelta(days=n)).isoformat()
    assert telemetry_serving(TELEMETRY_VERSION, day(1)) == (True, True, False)
    assert telemetry_serving(2, day(3)) == (True, False, True)  # recent: upgrade to the current parser
    assert telemetry_serving(2, day(40)) == (True, False, False)  # past retention: keep serving v2, never retry
    assert telemetry_serving(None, day(40)) == (False, False, True)  # never parsed: as before


@pytest.mark.parametrize(("age_days", "expected_enqueues"), [(3, 1), (40, 0)])
def test_v2_matches_stay_servable_and_reparse_only_within_retention(repo: IngestionRepository, age_days: int, expected_enqueues: int) -> None:
    from datetime import UTC, datetime, timedelta

    from pubg_insight.repositories.models import MatchModel

    _ingest(repo)
    row = repo._session.get(MatchModel, MATCH_ID)
    assert row is not None
    row.telemetry_version = 2
    row.created_at = (datetime.now(UTC) - timedelta(days=age_days)).isoformat()
    repo._session.flush()
    enqueued: list[tuple[str, str, str]] = []
    replay = _product(repo, enqueued).match_replay("steam", MATCH_ID, PLAYER_ID)
    assert replay.state == "ready"
    assert all(p.death_times is None for p in replay.players)  # legacy payload: the web keeps its old semantics
    assert len(enqueued) == expected_enqueues
