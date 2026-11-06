"""Frontend v2 backend support (ADR 0003 / Task 8):
Match API header + participant stats, lazy backfill, layered serving cache,
and the ranked currentTier fix."""
from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path
from typing import Any

from pubg_insight.domain.ingestion import (
    MATCH_STATS_VERSION,
    MatchSnapshot,
    ParticipantSnapshot,
    PlayerSnapshot,
)
from pubg_insight.pubg.ingestion import IngestionService
from pubg_insight.pubg.normalizer import normalize_match_document
from pubg_insight.pubg.stats_normalizer import normalize_ranked_summary_document
from pubg_insight.repositories.ingestion import MatchHeader
from pubg_insight.services.product import ProductService
from pubg_insight.serving.response_cache import (
    InMemoryResponseCache,
    match_detail_key,
    recent_matches_key,
)
from pubg_insight.telemetry.combat import TELEMETRY_VERSION

FIXTURES = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "pubg"
PLAYER_ID = "account.0000000000000001"


def _match_doc() -> dict[str, Any]:
    return json.loads((FIXTURES / "match" / "match.json").read_text(encoding="utf-8"))


# ------------------------------------------------------------------ normalizer


def test_match_document_exposes_header_participant_stats_and_team() -> None:
    match = normalize_match_document(_match_doc())
    assert match.map_name == "Erangel_Main"
    assert match.game_mode == "squad-fpp"
    assert match.duration_seconds == 1200
    assert match.stats_version == MATCH_STATS_VERSION
    me = next(p for p in match.participants if p.account_id == PLAYER_ID)
    assert (me.kills, me.damage_dealt, me.dbnos, me.headshot_kills) == (2, 240.5, 1, 1)
    assert me.assists == 0
    assert me.time_survived == 1150.4
    assert me.team_id == 7


def test_missing_or_invalid_stats_stay_null_never_zero() -> None:
    doc = _match_doc()
    doc["data"]["attributes"].pop("mapName")
    doc["data"]["attributes"]["duration"] = "abc"
    for obj in doc["included"]:
        if obj.get("type") == "participant":
            obj["attributes"]["stats"].pop("kills")
            obj["attributes"]["stats"]["damageDealt"] = -5
        if obj.get("type") == "roster":
            obj["relationships"]["participants"]["data"] = []
    match = normalize_match_document(doc)
    me = match.participants[0]
    assert match.map_name is None and match.duration_seconds is None
    assert me.kills is None and me.damage_dealt is None and me.team_id is None


# ------------------------------------------------------------------ ranked tier


def _ranked(name: str) -> dict[str, Any]:
    doc = json.loads((FIXTURES / name).read_text(encoding="utf-8"))
    result = normalize_ranked_summary_document(doc, platform="steam", player_name="p", account_id=PLAYER_ID, season_id="s")
    return {m.game_mode: m for m in result.game_modes}


def test_ranked_current_tier_object_is_parsed() -> None:
    modes = _ranked("ranked_current_tier.json")
    fpp = modes["squad-fpp"]
    assert fpp.rank_tier == "Diamond-2"
    assert fpp.tier == "Diamond" and fpp.sub_tier == "2"
    assert fpp.best_rank_tier == "Master"
    assert fpp.top10s == 81  # derived from top10Ratio * roundsPlayed when no count is published
    assert fpp.damage_dealt == 40210.5
    unranked = modes["squad"]
    assert unranked.rank_tier is None and unranked.tier is None


def test_ranked_legacy_flat_keys_still_supported() -> None:
    squad = _ranked("ranked.json")["squad"]
    assert squad.rank_tier == "Platinum-3"
    assert squad.tier == "Platinum"


# ------------------------------------------------------------------ ingestion: server before upstream


class _StateRepo:
    def __init__(self, state: tuple[str, int | None] | None, telemetry_version: int | None = TELEMETRY_VERSION) -> None:
        self.state = state
        self.telemetry_version = telemetry_version
        self.applied: list[MatchSnapshot] = []
        self.combat: list[Any] = []
        self.pending = 0

    def match_ingestion_state(self, match_id: str):
        return self.state

    def match_telemetry_version(self, match_id: str) -> int | None:
        return self.telemetry_version

    def apply_combat_telemetry(self, match_id: str, combat: Any) -> bool:
        self.combat.append(combat)
        return True

    def apply_match_stats(self, snapshot: MatchSnapshot) -> bool:
        self.applied.append(snapshot)
        return True

    def mark_match_pending(self, *a: Any, **k: Any) -> None:
        self.pending += 1

    def release_for_upstream(self) -> None:
        pass  # In-memory repository double owns no transaction or connection.

    def commit(self) -> None:
        pass

    def rollback(self) -> None:
        pass


class _Client:
    def __init__(self) -> None:
        self.match_calls = 0
        self.telemetry_calls = 0

    def get_match(self, platform: str, match_id: str) -> dict[str, Any]:
        self.match_calls += 1
        return _match_doc()

    def get_telemetry(self, url: str) -> list[Any]:
        self.telemetry_calls += 1
        return []


def test_complete_match_with_current_stats_is_never_refetched() -> None:
    client, repo = _Client(), _StateRepo(("complete", MATCH_STATS_VERSION))
    assert IngestionService(client=client, repository=repo).ingest_match("steam", "m", PLAYER_ID) is None  # type: ignore[arg-type]
    assert (client.match_calls, client.telemetry_calls, repo.pending) == (0, 0, 0)


def test_complete_match_without_stats_is_backfilled_from_match_document_only() -> None:
    client, repo = _Client(), _StateRepo(("complete", None))
    assert IngestionService(client=client, repository=repo).ingest_match("steam", "m", PLAYER_ID) is None  # type: ignore[arg-type]
    assert client.match_calls == 1 and client.telemetry_calls == 0 and repo.pending == 0
    assert repo.applied[0].map_name == "Erangel_Main"


def test_complete_match_without_spatial_telemetry_reparses_telemetry_only() -> None:
    client, repo = _Client(), _StateRepo(("complete", MATCH_STATS_VERSION), telemetry_version=None)
    assert IngestionService(client=client, repository=repo).ingest_match("steam", "m", PLAYER_ID) is None  # type: ignore[arg-type]
    # stats are current -> not re-applied; telemetry re-fetched once and parsed into combat rows
    assert (client.match_calls, client.telemetry_calls, repo.pending) == (1, 1, 0)
    assert repo.applied == [] and len(repo.combat) == 1


# ------------------------------------------------------------------ serving: cache > postgres > upstream


class _ServeRepo:
    def __init__(self, stats_version: int | None) -> None:
        self.header_loads = 0
        self.full_loads = 0
        self.stats_version = stats_version

    def load_player_by_name(self, platform: str, name: str) -> PlayerSnapshot:
        return PlayerSnapshot(platform="steam", account_id=PLAYER_ID, player_name="WiskyNINJA", match_ids=("m1", "m2"))

    def load_match_headers(self, ids, account_id):
        self.header_loads += 1
        me = ParticipantSnapshot(account_id=PLAYER_ID, player_name="WiskyNINJA", placement=1, kills=6, damage_dealt=1019.456)
        return {
            "m1": MatchHeader("m1", "complete", False, "2026-01-02T00:00:00Z", None, "Baltic_Main", "squad-fpp", 1800, self.stats_version, me),
        }

    def load_persisted_match(self, match_id: str):
        self.full_loads += 1


def test_recent_matches_serve_from_headers_then_cache_and_backfill_missing_stats() -> None:
    cache = InMemoryResponseCache()
    enqueued: list[str] = []
    repo = _ServeRepo(stats_version=None)
    service = ProductService(repository=repo, response_cache=cache, ingestion_service=lambda p, m, a: enqueued.append(m))  # type: ignore[arg-type]

    first = service.recent_matches("steam", "WiskyNINJA")
    m1 = first.matches[0]
    assert (m1.map_name, m1.kills, m1.damage_dealt, m1.duration_seconds) == ("Baltic_Main", 6, 1019.46, 1800)
    assert first.matches[1].state == "pending"
    assert repo.full_loads == 0, "list endpoint must not hydrate telemetry evidence"
    assert enqueued == ["m1"], "complete match lacking header stats is queued for a match-document backfill"

    second = service.recent_matches("steam", "WiskyNINJA")
    assert second == first
    assert repo.header_loads == 1, "second read is served by the response cache"
    assert cache.sets[0][0] == recent_matches_key("steam", "WiskyNINJA")


def test_current_matches_are_not_requeued() -> None:
    enqueued: list[str] = []
    service = ProductService(repository=_ServeRepo(MATCH_STATS_VERSION), ingestion_service=lambda p, m, a: enqueued.append(m))  # type: ignore[arg-type]
    service.recent_matches("steam", "WiskyNINJA")
    assert enqueued == []


def test_match_detail_cache_key_is_stable() -> None:
    assert match_detail_key("Steam", " m1 ") == "cache:serve:v1:match:steam:m1"
    assert "WiskyNINJA" not in recent_matches_key("steam", "WiskyNINJA")
    assert replace  # keep import used
