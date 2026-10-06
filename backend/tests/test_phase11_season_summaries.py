from __future__ import annotations

import json
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from pubg_insight.api.app import app
from pubg_insight.api.dependencies import get_product_service
from pubg_insight.domain.ingestion import PlayerSnapshot
from pubg_insight.pubg.client import PubgClient, PubgClientConfig
from pubg_insight.services.product import ProductService
from tests.support.pubg_fixture_transport import build_fixture_transport

FIXTURES = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "pubg"
PLAYER_ID = "account.0000000000000001"
PLAYER_NAME = "WiskyNINJA"
SEASON_ID = "division.bro.official.pc-2018-01"


class _PlayerRepo:
    def __init__(self) -> None:
        self.player = PlayerSnapshot(
            platform="steam",
            account_id=PLAYER_ID,
            player_name=PLAYER_NAME,
            match_ids=(),
        )

    def load_player_by_name(self, platform: str, player_name: str) -> PlayerSnapshot | None:
        if platform == "steam" and player_name == PLAYER_NAME:
            return self.player
        return None


def _ranked_fixture() -> dict:
    return json.loads((FIXTURES / "ranked.json").read_text(encoding="utf-8"))


def _seasons_fixture() -> dict:
    season = json.loads((FIXTURES / "season.json").read_text(encoding="utf-8"))
    return {"data": [season["data"]]}


def test_normalizers_project_official_stats_without_fabricating_missing_values() -> None:
    from pubg_insight.pubg.stats_normalizer import (
        normalize_lifetime_summary_document,
        normalize_ranked_summary_document,
        normalize_season_summary_document,
        resolve_current_season_id,
    )

    payload = _ranked_fixture()
    season = normalize_season_summary_document(
        payload,
        platform="steam",
        player_name=PLAYER_NAME,
        account_id=PLAYER_ID,
        season_id=SEASON_ID,
    )
    assert season.season_id == SEASON_ID
    assert len(season.game_modes) == 1
    squad_fpp = season.game_modes[0]
    assert squad_fpp.game_mode == "squad-fpp"
    assert squad_fpp.rounds_played == 100
    assert squad_fpp.wins == 8
    assert squad_fpp.losses == 42
    assert squad_fpp.top10s == 25
    assert squad_fpp.kills == 90
    assert squad_fpp.assists == 3
    assert squad_fpp.damage_dealt == 12500.4

    ranked = normalize_ranked_summary_document(
        payload,
        platform="steam",
        player_name=PLAYER_NAME,
        account_id=PLAYER_ID,
        season_id=SEASON_ID,
    )
    assert ranked.game_modes[0].game_mode == "squad"
    assert ranked.game_modes[0].matches_played == 50
    assert ranked.game_modes[0].current_rank_point == 2900.1
    assert ranked.game_modes[0].best_rank_point == 3025.5
    assert ranked.game_modes[0].rank_tier == "Platinum-3"

    lifetime_payload = _ranked_fixture()
    del lifetime_payload["data"]["attributes"]["gameModeStats"]["squad-fpp"]["damageDealt"]
    lifetime = normalize_lifetime_summary_document(
        lifetime_payload,
        platform="steam",
        player_name=PLAYER_NAME,
        account_id=PLAYER_ID,
    )
    assert lifetime.season_id == "lifetime"
    assert lifetime.game_modes[0].damage_dealt is None

    assert resolve_current_season_id(_seasons_fixture()) == SEASON_ID


def test_service_resolves_current_season_and_uses_player_account_id() -> None:
    client = MagicMock()
    client.get_seasons.return_value = _seasons_fixture()
    client.get_player_season.return_value = _ranked_fixture()
    client.get_player_ranked.return_value = _ranked_fixture()
    client.get_player_lifetime.return_value = _ranked_fixture()

    service = ProductService(repository=_PlayerRepo(), pubg_client=client)

    season = service.season_summary("steam", PLAYER_NAME, "current")
    ranked = service.ranked_summary("steam", PLAYER_NAME, "current")
    lifetime = service.lifetime_summary("steam", PLAYER_NAME)

    assert season.season_id == SEASON_ID
    assert ranked.season_id == SEASON_ID
    assert lifetime.season_id == "lifetime"

    client.get_seasons.assert_called()
    client.get_player_season.assert_called_once_with("steam", PLAYER_ID, SEASON_ID)
    client.get_player_ranked.assert_called_once_with("steam", PLAYER_ID, SEASON_ID)
    client.get_player_lifetime.assert_called_once_with("steam", PLAYER_ID)


def test_service_explicit_season_id_does_not_fetch_season_catalog() -> None:
    client = MagicMock()
    client.get_player_season.return_value = _ranked_fixture()
    service = ProductService(repository=_PlayerRepo(), pubg_client=client)

    result = service.season_summary("steam", PLAYER_NAME, SEASON_ID)

    assert result.season_id == SEASON_ID
    client.get_seasons.assert_not_called()
    client.get_player_season.assert_called_once_with("steam", PLAYER_ID, SEASON_ID)


def test_current_alias_requires_current_season_evidence() -> None:
    client = MagicMock()
    client.get_seasons.return_value = {
        "data": [
            {
                "type": "season",
                "id": "old-season",
                "attributes": {"isCurrentSeason": False, "isOffseason": False},
            }
        ]
    }
    service = ProductService(repository=_PlayerRepo(), pubg_client=client)

    with pytest.raises(Exception, match="current season"):
        service.season_summary("steam", PLAYER_NAME, "current")


def test_fastapi_routes_serve_real_normalized_summaries_without_database() -> None:
    pubg_client = PubgClient(
        PubgClientConfig.for_test(api_key="dummy-test-key"),
        transport=build_fixture_transport(),
    )
    service = ProductService(repository=_PlayerRepo(), pubg_client=pubg_client)
    app.dependency_overrides[get_product_service] = lambda: service

    try:
        client = TestClient(app)

        season_response = client.get(
            "/api/v1/players/steam/WiskyNINJA/seasons/current"
        )
        assert season_response.status_code == 200
        season = season_response.json()
        assert season["season_id"] == SEASON_ID
        assert season["game_modes"][0]["game_mode"] == "squad-fpp"
        assert season["game_modes"][0]["rounds_played"] == 100

        ranked_response = client.get(
            "/api/v1/players/steam/WiskyNINJA/seasons/current/ranked"
        )
        assert ranked_response.status_code == 200
        ranked = ranked_response.json()
        assert ranked["season_id"] == SEASON_ID
        assert ranked["game_modes"][0]["game_mode"] == "squad"
        assert ranked["game_modes"][0]["rank_tier"] == "Platinum-3"

        lifetime_response = client.get(
            "/api/v1/players/steam/WiskyNINJA/lifetime"
        )
        assert lifetime_response.status_code == 200
        lifetime = lifetime_response.json()
        assert lifetime["season_id"] == "lifetime"
        assert lifetime["game_modes"][0]["top10s"] == 25
    finally:
        app.dependency_overrides.pop(get_product_service, None)
        pubg_client.close()
