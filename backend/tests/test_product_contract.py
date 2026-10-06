from typing import ClassVar, get_args

from pubg_insight.api.app import app


class TestServingStateContract:
    def test_serving_state_is_closed_literal(self) -> None:
        from pubg_insight.api.contract import ServingState

        assert set(get_args(ServingState)) == {"pending", "partial", "ready", "stale"}


class TestWeaponAnalyticsContract:
    def test_weapon_analytics_exposes_valid_match_count(self) -> None:
        from pubg_insight.api.contract import WeaponAnalytics

        assert "valid_match_count" in WeaponAnalytics.model_fields


class TestProductContractModels:
    def test_product_error_envelope_fields(self) -> None:
        from pubg_insight.api.contract import ProductErrorEnvelope

        fields = ProductErrorEnvelope.model_fields
        assert "code" in fields
        assert "message" in fields
        assert "state" in fields
        assert "details" in fields

    def test_player_summary_response_fields(self) -> None:
        from pubg_insight.api.contract import PlayerSummaryResponse

        fields = PlayerSummaryResponse.model_fields
        assert "platform" in fields
        assert "player_name" in fields
        assert "state" in fields
        assert "discovered_match_count" in fields
        assert "ready_match_count" in fields
        assert "partial_match_count" in fields
        assert "updated_at" in fields

    def test_recent_matches_response_fields(self) -> None:
        from pubg_insight.api.contract import RecentMatchesResponse, RecentMatchSummary

        summary_fields = RecentMatchSummary.model_fields
        assert "match_id" in summary_fields
        assert "state" in summary_fields
        assert "ended_at" in summary_fields
        assert "placement" in summary_fields

        fields = RecentMatchesResponse.model_fields
        assert "platform" in fields
        assert "player_name" in fields
        assert "state" in fields
        assert "matches" in fields

    def test_match_detail_response_fields(self) -> None:
        from pubg_insight.api.contract import (
            MatchDetailResponse,
            MatchParticipantSummary,
            ParticipantWeaponSummary,
        )

        pw_fields = ParticipantWeaponSummary.model_fields
        assert "weapon_item_id" in pw_fields
        assert "kills" in pw_fields
        assert "damage" in pw_fields

        p_fields = MatchParticipantSummary.model_fields
        assert "account_id" in p_fields
        assert "player_name" in p_fields
        assert "placement" in p_fields
        assert "weapons" in p_fields

        fields = MatchDetailResponse.model_fields
        assert "platform" in fields
        assert "match_id" in fields
        assert "state" in fields
        assert "ended_at" in fields
        assert "participants" in fields
        assert "provenance" in fields

    def test_weapon_analytics_collection_fields(self) -> None:
        from pubg_insight.api.contract import WeaponAnalyticsCollection

        fields = WeaponAnalyticsCollection.model_fields
        assert "platform" in fields
        assert "player_name" in fields
        assert "state" in fields
        assert "provenance" in fields
        assert "weapons" in fields

    def test_attachment_analytics_collection_fields(self) -> None:
        from pubg_insight.api.contract import AttachmentAnalyticsCollection

        fields = AttachmentAnalyticsCollection.model_fields
        assert "platform" in fields
        assert "player_name" in fields
        assert "weapon_item_id" in fields
        assert "state" in fields
        assert "provenance" in fields
        assert "attachments" in fields

    def test_season_ranked_lifetime_summary_contract_fields(self) -> None:
        from pubg_insight.api.contract import (
            LifetimeSummaryResponse,
            RankedGameModeSummary,
            RankedSummaryResponse,
            SeasonGameModeSummary,
            SeasonSummaryResponse,
        )

        season_game_fields = SeasonGameModeSummary.model_fields
        for field in (
            "game_mode",
            "rounds_played",
            "wins",
            "losses",
            "top10s",
            "kills",
            "assists",
            "damage_dealt",
            "headshot_kills",
            "longest_kill",
            "revives",
            "time_survived",
            "walk_distance",
            "ride_distance",
            "swim_distance",
        ):
            assert field in season_game_fields

        ranked_game_fields = RankedGameModeSummary.model_fields
        for field in (
            "game_mode",
            "matches_played",
            "rounds_played",
            "wins",
            "top10s",
            "kills",
            "deaths",
            "assists",
            "current_rank_point",
            "best_rank_point",
            "rank",
            "rank_tier",
            "tier",
        ):
            assert field in ranked_game_fields

        for response_model in (SeasonSummaryResponse, LifetimeSummaryResponse):
            fields = response_model.model_fields
            assert {"platform", "account_id", "player_name", "season_id", "game_modes"} <= set(fields)

        ranked_fields = RankedSummaryResponse.model_fields
        assert {"platform", "account_id", "player_name", "season_id", "game_modes"} <= set(ranked_fields)


class TestRouteResponseModelScope:
    PHASE5_ROUTES: ClassVar[set[str]] = {
        "/api/v1/players/{platform}/{player_name}",
        "/api/v1/players/{platform}/{player_name}/matches",
        "/api/v1/matches/{platform}/{match_id}",
        "/api/v1/players/{platform}/{player_name}/weapons",
        "/api/v1/players/{platform}/{player_name}/weapons/{weapon_item_id}/attachments",
    }

    SUMMARY_ROUTES: ClassVar[dict[str, str]] = {
        "/api/v1/players/{platform}/{player_name}/seasons/{season_id}": "SeasonSummaryResponse",
        "/api/v1/players/{platform}/{player_name}/seasons/{season_id}/ranked": "RankedSummaryResponse",
        "/api/v1/players/{platform}/{player_name}/lifetime": "LifetimeSummaryResponse",
    }

    def test_phase5_routes_advertise_real_response_models(self) -> None:
        from pubg_insight.api.contract import (
            AttachmentAnalyticsCollection,
            MatchDetailResponse,
            PlayerSummaryResponse,
            RecentMatchesResponse,
            WeaponAnalyticsCollection,
        )

        expected_response_models = {
            "/api/v1/players/{platform}/{player_name}": PlayerSummaryResponse,
            "/api/v1/players/{platform}/{player_name}/matches": RecentMatchesResponse,
            "/api/v1/matches/{platform}/{match_id}": MatchDetailResponse,
            "/api/v1/players/{platform}/{player_name}/weapons": WeaponAnalyticsCollection,
            "/api/v1/players/{platform}/{player_name}/weapons/{weapon_item_id}/attachments": AttachmentAnalyticsCollection,
        }

        openapi = app.openapi()
        paths = openapi["paths"]

        for route_path, expected_model in expected_response_models.items():
            assert route_path in paths, f"Route {route_path} missing in openapi"
            operation = paths[route_path]["get"]
            schema_ref = operation["responses"]["200"]["content"]["application/json"]["schema"]["$ref"]
            schema_name = schema_ref.split("/")[-1]
            assert schema_name == expected_model.__name__, (
                f"Route {route_path} exposes schema {schema_name}, expected {expected_model.__name__}"
            )

    def test_summary_routes_advertise_real_response_models(self) -> None:
        openapi = app.openapi()
        paths = openapi["paths"]

        for route_path, expected_schema_name in self.SUMMARY_ROUTES.items():
            assert route_path in paths, f"Route {route_path} missing in openapi"
            operation = paths[route_path]["get"]
            schema_ref = operation["responses"]["200"]["content"]["application/json"]["schema"]["$ref"]
            schema_name = schema_ref.split("/")[-1]
            assert schema_name == expected_schema_name, (
                f"Route {route_path} exposes schema {schema_name}, expected {expected_schema_name}"
            )
