from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from pubg_insight.api.app import app
from pubg_insight.api.contract import (
    AnalysisProvenance,
    AttachmentAnalytics,
    WeaponAnalytics,
)

FIXTURES = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "pubg"

client = TestClient(app)

EXPECTED_ENDPOINTS = {
    ("/api/v1/players/{platform}/{player_name}", "GET"),
    ("/api/v1/players/{platform}/{player_name}/seasons/{season_id}", "GET"),
    ("/api/v1/players/{platform}/{player_name}/seasons/{season_id}/ranked", "GET"),
    ("/api/v1/players/{platform}/{player_name}/lifetime", "GET"),
    ("/api/v1/players/{platform}/{player_name}/matches", "GET"),
    ("/api/v1/players/{platform}/{player_name}/refresh", "GET"),
    ("/api/v1/matches/{platform}/{match_id}", "GET"),
    ("/api/v1/matches/{platform}/{match_id}/combat", "GET"),
    ("/api/v1/matches/{platform}/{match_id}/replay", "GET"),
    ("/api/v1/players/{platform}/{player_name}/mastery", "GET"),
    ("/api/v1/leaderboards/{shard}/{game_mode}", "GET"),
    ("/api/v1/players/{platform}/{player_name}/combat", "GET"),
    ("/api/v1/players/{platform}/{player_name}/weapons", "GET"),
    ("/api/v1/players/{platform}/{player_name}/weapons/{weapon_item_id}/attachments", "GET"),
    ("/api/v1/me/preferences", "GET"),
    ("/api/v1/me/favorites", "GET"),
    ("/api/v1/me/history", "GET"),
    ("/api/v1/me/archive", "GET"),
    ("/api/v1/me/rank-history", "GET"),
    ("/api/v1/me/comparisons", "GET"),
    ("/api/v1/notices", "GET"),
    ("/api/v1/maps", "GET"),
    ("/api/v1/weapons/ranking", "GET"),
    ("/api/v1/maps/{map_name}", "GET"),
    ("/api/v1/patch-notes", "GET"),
    ("/api/v1/admin/patch-notes", "GET"),
    ("/api/v1/admin/notices", "GET"),
    ("/api/v1/admin/pubg-usage", "GET"),
    ("/api/v1/admin/traffic", "GET"),
    ("/api/v1/maintenance", "GET"),
    ("/api/v1/admin/maintenance", "GET"),
}


class TestEndpointInventory:
    def test_declared_inventory_matches_openapi(self) -> None:
        openapi = client.get("/openapi.json").json()
        product_routes = {
            (route, "GET")
            for route, methods in openapi["paths"].items()
            if route.startswith("/api/v1/")
            and "get" in methods
        }
        assert product_routes == EXPECTED_ENDPOINTS
        assert not any(route.startswith("/api/auth") for route, _ in product_routes)

    def test_summary_routes_bind_typed_200_contracts(self) -> None:
        openapi = client.get("/openapi.json").json()
        summary_models = {
            "/api/v1/players/{platform}/{player_name}/seasons/{season_id}": "SeasonSummaryResponse",
            "/api/v1/players/{platform}/{player_name}/seasons/{season_id}/ranked": "RankedSummaryResponse",
            "/api/v1/players/{platform}/{player_name}/lifetime": "LifetimeSummaryResponse",
        }

        for route, model_name in summary_models.items():
            schema = (
                openapi["paths"][route]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
            )
            assert schema == {"$ref": f"#/components/schemas/{model_name}"}, route
            assert "NotImplementedEnvelope" not in json.dumps(
                openapi["paths"][route]["get"],
                sort_keys=True,
            )

        summary_endpoints = {(route, "GET") for route in summary_models}
        phase5_endpoints = EXPECTED_ENDPOINTS - summary_endpoints
        for route, _ in sorted(phase5_endpoints):
            response = client.get(
                route.replace("{platform}", "steam")
                .replace("{player_name}", "WiskyNINJA")
                .replace("{match_id}", "00000000-0000-0000-0000-000000000001")
                .replace("{weapon_item_id}", "Item_Weapon_M416_C")
                .replace("{shard}", "pc-as")
                .replace("{game_mode}", "squad-fpp")
                .replace("{map_name}", "Baltic_Main")
            )
            if response.status_code == 428:
                assert route.startswith(("/api/v1/players/", "/api/v1/matches/", "/api/v1/leaderboards/")), route
                assert response.json()["detail"]["code"] == "HUMAN_VERIFICATION_REQUIRED"
                assert "no-store" in response.headers["cache-control"]
            elif response.status_code == 404:
                assert route.startswith(("/api/v1/matches/", "/api/v1/players/")), route
                expected_code = "MATCH_NOT_FOUND" if route.startswith("/api/v1/matches/") else "PLAYER_NOT_FOUND"
                assert response.json()["detail"]["code"] == expected_code
            elif response.status_code == 503:
                expected_codes = {"VERTICAL_SLICE_NOT_READY"}
                if route.endswith("/refresh"):
                    expected_codes.add("REFRESH_UNAVAILABLE")
                assert response.json()["detail"]["code"] in expected_codes
            else:
                assert response.status_code in {200, 401}, route

    def test_health_routes_remain_outside_api_v1(self) -> None:
        assert client.get("/health/live").status_code == 200
        openapi = client.get("/openapi.json").json()
        assert "/health/live" in openapi["paths"]
        assert "/api/v1/health/live" not in openapi["paths"]


class TestContractModels:
    def test_analysis_provenance_carries_frozen_fields(self) -> None:
        provenance = AnalysisProvenance(
            sample_size=2,
            valid_match_count=1,
            partial_match_count=1,
            window_start="2026-01-01T00:00:00Z",
            window_end="2026-01-02T00:00:00Z",
            updated_at="2026-01-02T12:00:00Z",
            parser_version="1.0.0",
            metric_definition_version="1.0.0",
        )

        serialized = provenance.model_dump()

        assert serialized["sample_size"] == 2
        assert serialized["valid_match_count"] + serialized["partial_match_count"] == serialized["sample_size"]
        assert serialized["parser_version"] == "1.0.0"
        assert serialized["metric_definition_version"] == "1.0.0"

    def test_weapon_analytics_allows_zero_denominator_nulls_and_raw_unknown_id(self) -> None:
        analytics = WeaponAnalytics(
            provenance=AnalysisProvenance(
                sample_size=0,
                valid_match_count=0,
                partial_match_count=0,
                window_start=None,
                window_end=None,
                updated_at="2026-01-02T12:00:00Z",
                parser_version="1.0.0",
                metric_definition_version="1.0.0",
            ),
            weapon_item_id="Item_Weapon_FutureNotInDictionary_C",
            usage_match_count=0,
            usage_rate=None,
            kills=0,
            damage=0.0,
            average_placement_when_used=None,
            top10_rate_when_used=None,
        )

        assert analytics.usage_rate is None
        assert analytics.weapon_item_id == "Item_Weapon_FutureNotInDictionary_C"
        assert analytics.provenance.parser_version == "1.0.0"

    def test_attachment_analytics_model_shape(self) -> None:
        analytics = AttachmentAnalytics(
            provenance=AnalysisProvenance(
                sample_size=2,
                valid_match_count=2,
                partial_match_count=0,
                window_start="2026-01-01T00:00:00Z",
                window_end="2026-01-02T00:00:00Z",
                updated_at="2026-01-02T12:00:00Z",
                parser_version="1.0.0",
                metric_definition_version="1.0.0",
            ),
            weapon_item_id="Item_Weapon_M416_C",
            attachment_item_id="Item_Attach_Weapon_Upper_ACOG_01_C",
            attachment_usage_match_count=1,
            weapon_usage_match_count=2,
            attachment_usage_rate=0.5,
            average_placement_when_used=3.0,
            top10_rate_when_used=1.0,
        )

        serialized = analytics.model_dump()

        assert serialized["attachment_usage_rate"] == 0.5
        assert serialized["provenance"]["valid_match_count"] == 2

    def test_models_can_represent_fixture_replay_outputs(self) -> None:
        from pubg_insight.analytics.metrics import weapon_metrics
        from pubg_insight.domain.match import MatchSample, SelectedMatch
        from pubg_insight.telemetry.events import parse_telemetry_events

        attack = json.loads((FIXTURES / "telemetry/attack.json").read_text(encoding="utf-8"))
        damage = json.loads((FIXTURES / "telemetry/damage.json").read_text(encoding="utf-8"))
        kill = json.loads((FIXTURES / "telemetry/kill.json").read_text(encoding="utf-8"))
        events = parse_telemetry_events([json.dumps(event) for event in attack + damage + kill])

        sample = MatchSample(
            matches=[
                SelectedMatch(
                    match_id="00000000-0000-0000-0000-000000000001",
                    ended_at="2026-01-02T00:20:00Z",
                    placement=3,
                    events=events,
                )
            ]
        )
        metrics = weapon_metrics(sample, "account.0000000000000001", "Item_Weapon_M416_C")

        contract = WeaponAnalytics(
            provenance=AnalysisProvenance(
                sample_size=metrics.sample_size,
                valid_match_count=metrics.valid_match_count,
                partial_match_count=metrics.partial_match_count,
                window_start="2026-01-02T00:20:00Z",
                window_end="2026-01-02T00:20:00Z",
                updated_at="2026-01-02T12:00:00Z",
                parser_version=metrics.parser_version,
                metric_definition_version=metrics.metric_definition_version,
            ),
            weapon_item_id=metrics.weapon_item_id,
            usage_match_count=metrics.usage_match_count,
            usage_rate=metrics.usage_rate,
            kills=metrics.kills,
            damage=metrics.damage,
            average_placement_when_used=metrics.average_placement_when_used,
            top10_rate_when_used=metrics.top10_rate_when_used,
        )

        serialized = contract.model_dump()
        assert serialized["provenance"]["sample_size"] == 1
        assert serialized["usage_rate"] == 1.0
        assert serialized["kills"] == 1
        assert serialized["damage"] == 37.5


class TestContractArtifacts:
    def test_tracked_openapi_matches_fastapi_export_and_covers_product_models(self) -> None:
        import json

        from pubg_insight.api.app import app

        openapi_path = Path(__file__).resolve().parents[2] / "contracts" / "openapi.json"
        tracked = openapi_path.read_text(encoding="utf-8")
        assert tracked == json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n"
        schemas = json.loads(tracked)["components"]["schemas"]
        for model in (
            "AnalysisProvenance",
            "WeaponAnalytics",
            "AttachmentAnalytics",
            "SeasonSummaryResponse",
            "RankedSummaryResponse",
            "LifetimeSummaryResponse",
        ):
            assert model in schemas, model

    def test_generated_typescript_covers_all_product_endpoints(self) -> None:
        generated = (
            Path(__file__).resolve().parents[2] / "contracts" / "generated" / "api.d.ts"
        ).read_text(encoding="utf-8")

        for endpoint in EXPECTED_ENDPOINTS:
            assert endpoint[0] in generated
        assert "WeaponAnalytics" in generated
        assert "AnalysisProvenance" in generated

    def test_web_api_boundary_uses_only_generated_types(self) -> None:
        boundary = (
            Path(__file__).resolve().parents[2] / "apps" / "web" / "src" / "api" / "client.ts"
        ).read_text(encoding="utf-8")

        assert "contracts/generated/api.d.ts" in boundary
        assert "openapi-fetch" in boundary
        assert "interface" not in boundary.split("/**")[0]  # no hand-written response interfaces above the docblock
