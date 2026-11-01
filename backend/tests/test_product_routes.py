from __future__ import annotations

from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from pubg_insight.api.app import app
from pubg_insight.api.contract import PlayerSummaryResponse
from pubg_insight.api.dependencies import get_product_service
from pubg_insight.pubg.errors import PubgValidationError
from pubg_insight.services.product import PlayerNotFoundError, PlayerPrivacyProtectedError, ProductService


@pytest.fixture
def mock_service():
    service = MagicMock(spec=ProductService)
    app.dependency_overrides[get_product_service] = lambda: service
    yield service
    app.dependency_overrides.pop(get_product_service, None)


@pytest.fixture
def client():
    return TestClient(app)


class TestPlayerSummaryRoute:
    def test_get_player_summary_success(self, client: TestClient, mock_service: MagicMock) -> None:
        mock_service.resolve_player.return_value = PlayerSummaryResponse(
            platform="steam",
            player_name="WiskyNINJA",
            state="ready",
            discovered_match_count=10,
            ready_match_count=10,
            partial_match_count=0,
            updated_at="2026-09-12T12:00:00Z",
        )

        response = client.get("/api/v1/players/steam/WiskyNINJA")

        assert response.status_code == 200
        data = response.json()
        assert data["player_name"] == "WiskyNINJA"
        assert data["platform"] == "steam"
        assert data["state"] == "ready"
        assert data["ready_match_count"] == 10

    def test_get_player_summary_not_found(self, client: TestClient, mock_service: MagicMock) -> None:
        mock_service.resolve_player.side_effect = PlayerNotFoundError("Player not found")

        response = client.get("/api/v1/players/steam/NoSuchPlayer")

        assert response.status_code == 404
        data = response.json()
        assert data["detail"]["code"] == "PLAYER_NOT_FOUND"

    def test_privacy_protected_player_is_403_not_500(self, client: TestClient, mock_service: MagicMock) -> None:
        mock_service.resolve_player.side_effect = PlayerPrivacyProtectedError("hidden")
        mock_service.recent_matches.side_effect = PlayerPrivacyProtectedError("hidden")

        for path in ("/api/v1/players/steam/Hidden", "/api/v1/players/steam/Hidden/matches"):
            response = client.get(path)
            assert response.status_code == 403, path
            assert response.json()["detail"]["code"] == "PLAYER_PRIVACY_PROTECTED"

    def test_get_player_summary_invalid_platform(self, client: TestClient, mock_service: MagicMock) -> None:
        mock_service.resolve_player.side_effect = PubgValidationError("Invalid platform")

        response = client.get("/api/v1/players/invalid_plat/WiskyNINJA")

        assert response.status_code == 400
        data = response.json()
        assert data["detail"]["code"] == "INVALID_PLATFORM" or "VALIDATION_ERROR" in data["detail"]["code"]

    def test_get_player_summary_rate_limited(self, client: TestClient, mock_service: MagicMock) -> None:
        from pubg_insight.pubg.errors import PubgRateLimited

        mock_service.resolve_player.side_effect = PubgRateLimited("Rate limited", retry_after=60)

        response = client.get("/api/v1/players/steam/WiskyNINJA")

        assert response.status_code == 429
        data = response.json()
        assert data["detail"]["code"] == "RATE_LIMITED"

    def test_get_player_summary_upstream_unavailable(self, client: TestClient, mock_service: MagicMock) -> None:
        from pubg_insight.pubg.errors import PubgTransientError

        mock_service.resolve_player.side_effect = PubgTransientError("Upstream timeout")

        response = client.get("/api/v1/players/steam/WiskyNINJA")

        assert response.status_code == 503
        data = response.json()
        assert data["detail"]["code"] == "UPSTREAM_UNAVAILABLE"


class TestRecentMatchesRoute:
    def test_get_recent_matches_success(self, client: TestClient, mock_service: MagicMock) -> None:
        from pubg_insight.api.contract import RecentMatchesResponse, RecentMatchSummary

        mock_service.recent_matches.return_value = RecentMatchesResponse(
            platform="steam",
            player_name="WiskyNINJA",
            state="ready",
            matches=[
                RecentMatchSummary(
                    match_id="match-1",
                    state="ready",
                    ended_at="2026-01-02T00:20:00Z",
                    placement=1,
                )
            ],
        )

        response = client.get("/api/v1/players/steam/WiskyNINJA/matches")

        assert response.status_code == 200
        data = response.json()
        assert data["player_name"] == "WiskyNINJA"
        assert len(data["matches"]) == 1
        assert data["matches"][0]["match_id"] == "match-1"

    def test_get_recent_matches_not_found(self, client: TestClient, mock_service: MagicMock) -> None:
        mock_service.recent_matches.side_effect = PlayerNotFoundError("Player not found")

        response = client.get("/api/v1/players/steam/NoSuchPlayer/matches")

        assert response.status_code == 404
        data = response.json()
        assert data["detail"]["code"] == "PLAYER_NOT_FOUND"

    def test_get_recent_matches_invalid_platform(self, client: TestClient, mock_service: MagicMock) -> None:
        mock_service.recent_matches.side_effect = PubgValidationError("Invalid platform")

        response = client.get("/api/v1/players/invalid/WiskyNINJA/matches")

        assert response.status_code == 400
        data = response.json()
        assert "VALIDATION_ERROR" in data["detail"]["code"] or "INVALID_PLATFORM" in data["detail"]["code"]


class TestMatchDetailRoute:
    def test_get_match_detail_success(self, client: TestClient, mock_service: MagicMock) -> None:
        from pubg_insight.api.contract import MatchDetailResponse, MatchParticipantSummary

        mock_service.match_detail.return_value = MatchDetailResponse(
            platform="steam",
            match_id="00000000-0000-0000-0000-000000000001",
            state="ready",
            ended_at="2026-01-02T00:20:00Z",
            participants=[
                MatchParticipantSummary(
                    account_id="account.1",
                    player_name="WiskyNINJA",
                    placement=1,
                    weapons=[],
                )
            ],
        )

        response = client.get("/api/v1/matches/steam/00000000-0000-0000-0000-000000000001")

        assert response.status_code == 200
        data = response.json()
        assert data["match_id"] == "00000000-0000-0000-0000-000000000001"
        assert data["state"] == "ready"
        assert len(data["participants"]) == 1

    def test_get_match_detail_not_found(self, client: TestClient, mock_service: MagicMock) -> None:
        from pubg_insight.services.product import MatchNotFoundError

        mock_service.match_detail.side_effect = MatchNotFoundError("Match not found")

        response = client.get("/api/v1/matches/steam/nonexistent")

        assert response.status_code == 404
        data = response.json()
        assert data["detail"]["code"] == "MATCH_NOT_FOUND"

    def test_get_match_detail_invalid_platform(self, client: TestClient, mock_service: MagicMock) -> None:
        mock_service.match_detail.side_effect = PubgValidationError("Invalid platform")

        response = client.get("/api/v1/matches/invalid_plat/match-1")

        assert response.status_code == 400
        data = response.json()
        assert "VALIDATION_ERROR" in data["detail"]["code"] or "INVALID_PLATFORM" in data["detail"]["code"]


class TestWeaponAnalyticsRoute:
    def test_get_weapon_analytics_success(self, client: TestClient, mock_service: MagicMock) -> None:
        from pubg_insight.api.contract import (
            AnalysisProvenance,
            WeaponAnalytics,
            WeaponAnalyticsCollection,
        )

        provenance = AnalysisProvenance(
            sample_size=1,
            valid_match_count=1,
            partial_match_count=0,
            window_start="2026-01-02T00:00:00Z",
            window_end="2026-01-02T00:20:00Z",
            updated_at="2026-09-12T12:00:00Z",
            parser_version="1.0.0",
            metric_definition_version="1.0.0",
        )

        mock_service.weapon_analytics.return_value = WeaponAnalyticsCollection(
            platform="steam",
            player_name="WiskyNINJA",
            state="ready",
            provenance=provenance,
            weapons=[
                WeaponAnalytics(
                    provenance=provenance,
                    weapon_item_id="Item_Weapon_M416_C",
                    valid_match_count=1,
                    usage_match_count=1,
                    usage_rate=1.0,
                    kills=1,
                    damage=37.5,
                    average_placement_when_used=3.0,
                    top10_rate_when_used=1.0,
                )
            ],
        )

        response = client.get("/api/v1/players/steam/WiskyNINJA/weapons")

        assert response.status_code == 200
        data = response.json()
        assert data["player_name"] == "WiskyNINJA"
        assert len(data["weapons"]) == 1
        assert data["weapons"][0]["weapon_item_id"] == "Item_Weapon_M416_C"

    def test_get_weapon_analytics_not_found(self, client: TestClient, mock_service: MagicMock) -> None:
        mock_service.weapon_analytics.side_effect = PlayerNotFoundError("Player not found")

        response = client.get("/api/v1/players/steam/NoSuchPlayer/weapons")

        assert response.status_code == 404
        data = response.json()
        assert data["detail"]["code"] == "PLAYER_NOT_FOUND"

    def test_get_weapon_analytics_invalid_platform(self, client: TestClient, mock_service: MagicMock) -> None:
        mock_service.weapon_analytics.side_effect = PubgValidationError("Invalid platform")

        response = client.get("/api/v1/players/invalid_plat/WiskyNINJA/weapons")

        assert response.status_code == 400
        data = response.json()
        assert "VALIDATION_ERROR" in data["detail"]["code"] or "INVALID_PLATFORM" in data["detail"]["code"]


class TestAttachmentAnalyticsRoute:
    def test_get_attachment_analytics_success(self, client: TestClient, mock_service: MagicMock) -> None:
        from pubg_insight.api.contract import (
            AnalysisProvenance,
            AttachmentAnalytics,
            AttachmentAnalyticsCollection,
        )

        provenance = AnalysisProvenance(
            sample_size=1,
            valid_match_count=1,
            partial_match_count=0,
            window_start="2026-01-02T00:00:00Z",
            window_end="2026-01-02T00:20:00Z",
            updated_at="2026-09-12T12:00:00Z",
            parser_version="1.0.0",
            metric_definition_version="1.0.0",
        )

        mock_service.attachment_analytics.return_value = AttachmentAnalyticsCollection(
            platform="steam",
            player_name="WiskyNINJA",
            weapon_item_id="Item_Weapon_M416_C",
            state="ready",
            provenance=provenance,
            attachments=[
                AttachmentAnalytics(
                    provenance=provenance,
                    weapon_item_id="Item_Weapon_M416_C",
                    attachment_item_id="Item_Attach_Weapon_Upper_ACOG_01_C",
                    attachment_usage_match_count=1,
                    weapon_usage_match_count=1,
                    attachment_usage_rate=1.0,
                    average_placement_when_used=3.0,
                    top10_rate_when_used=1.0,
                )
            ],
        )

        response = client.get("/api/v1/players/steam/WiskyNINJA/weapons/Item_Weapon_M416_C/attachments")

        assert response.status_code == 200
        data = response.json()
        assert data["player_name"] == "WiskyNINJA"
        assert data["weapon_item_id"] == "Item_Weapon_M416_C"
        assert len(data["attachments"]) == 1
        assert data["attachments"][0]["attachment_item_id"] == "Item_Attach_Weapon_Upper_ACOG_01_C"

    def test_get_attachment_analytics_not_found(self, client: TestClient, mock_service: MagicMock) -> None:
        mock_service.attachment_analytics.side_effect = PlayerNotFoundError("Player not found")

        response = client.get("/api/v1/players/steam/NoSuchPlayer/weapons/Item_Weapon_M416_C/attachments")

        assert response.status_code == 404
        data = response.json()
        assert data["detail"]["code"] == "PLAYER_NOT_FOUND"

    def test_get_attachment_analytics_invalid_platform(self, client: TestClient, mock_service: MagicMock) -> None:
        mock_service.attachment_analytics.side_effect = PubgValidationError("Invalid platform")

        response = client.get("/api/v1/players/invalid_plat/WiskyNINJA/weapons/Item_Weapon_M416_C/attachments")

        assert response.status_code == 400
        data = response.json()
        assert "VALIDATION_ERROR" in data["detail"]["code"] or "INVALID_PLATFORM" in data["detail"]["code"]




