from __future__ import annotations

import json
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote

import httpx

FIXTURES_DIR = Path(__file__).resolve().parents[3] / "tests" / "fixtures" / "pubg"
TELEMETRY_DIR = FIXTURES_DIR / "telemetry"

CANONICAL_MATCH_ID = "00000000-0000-0000-0000-000000000001"
CANONICAL_PLAYER_ID = "account.0000000000000001"
CANONICAL_SEASON_ID = "division.bro.official.pc-2018-01"
CANONICAL_TELEMETRY_PATH = (
    f"/steam/2026/01/02/0/0/{CANONICAL_MATCH_ID}-telemetry.json"
)


def _load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def build_fixture_transport(edge_mode: str | None = None) -> httpx.MockTransport:
    """Build a deterministic, test-only HTTPX MockTransport mapping canonical URLs to pinned fixtures."""
    player_data = _load_json(FIXTURES_DIR / "player.json")
    match_data = _load_json(FIXTURES_DIR / "match" / "match.json")
    season_data = _load_json(FIXTURES_DIR / "season.json")
    ranked_data = _load_json(FIXTURES_DIR / "ranked.json")

    attack_events = _load_json(TELEMETRY_DIR / "attack.json")
    attach_events = _load_json(TELEMETRY_DIR / "attach.json")
    detach_events = _load_json(TELEMETRY_DIR / "detach.json")
    damage_events = _load_json(TELEMETRY_DIR / "damage.json")
    kill_events = _load_json(TELEMETRY_DIR / "kill.json")
    match_end_events = _load_json(TELEMETRY_DIR / "match_end.json")

    if edge_mode == "unknown_id":
        unknown_events = _load_json(TELEMETRY_DIR / "edge_unknown_id.json")
        telemetry_payload = (
            attack_events
            + attach_events
            + detach_events
            + damage_events
            + kill_events
            + match_end_events
            + unknown_events
        )
    elif edge_mode == "duplicate":
        duplicate_events = _load_json(TELEMETRY_DIR / "edge_duplicate.json")
        telemetry_payload = duplicate_events + match_end_events
    elif edge_mode == "partial":
        telemetry_payload = []
    else:
        telemetry_payload = (
            attack_events
            + attach_events
            + detach_events
            + damage_events
            + kill_events
            + match_end_events
        )

    def handler(request: httpx.Request) -> httpx.Response:
        url = request.url
        host = url.host
        path = url.path

        # 1. Player endpoint: /shards/{platform}/players?filter[playerNames]={player_name}
        if host == "api.pubg.com" and path == "/shards/steam/players":
            qs = parse_qs(unquote(url.query.decode("utf-8") if isinstance(url.query, bytes) else str(url.query)))
            player_names = qs.get("filter[playerNames]", [])
            if "WiskyNINJA" in player_names:
                return httpx.Response(
                    200,
                    json=player_data,
                    headers={"Content-Type": "application/vnd.api+json"},
                )

        # 2. Season catalog and player season/ranked/lifetime endpoints.
        if host == "api.pubg.com" and path == "/shards/steam/seasons":
            return httpx.Response(
                200,
                json={"data": [season_data["data"]]},
                headers={"Content-Type": "application/vnd.api+json"},
            )

        season_base = (
            f"/shards/steam/players/{CANONICAL_PLAYER_ID}/seasons/{CANONICAL_SEASON_ID}"
        )
        if host == "api.pubg.com" and path == season_base:
            return httpx.Response(
                200,
                json=ranked_data,
                headers={"Content-Type": "application/vnd.api+json"},
            )
        if host == "api.pubg.com" and path == f"{season_base}/ranked":
            return httpx.Response(
                200,
                json=ranked_data,
                headers={"Content-Type": "application/vnd.api+json"},
            )
        if (
            host == "api.pubg.com"
            and path
            == f"/shards/steam/players/{CANONICAL_PLAYER_ID}/seasons/lifetime"
        ):
            return httpx.Response(
                200,
                json=ranked_data,
                headers={"Content-Type": "application/vnd.api+json"},
            )

        # 3. Match endpoint: /shards/{platform}/matches/{match_id}
        if host == "api.pubg.com" and path == f"/shards/steam/matches/{CANONICAL_MATCH_ID}":
            return httpx.Response(
                200,
                json=match_data,
                headers={"Content-Type": "application/vnd.api+json"},
            )

        # 4. Telemetry CDN endpoint
        if host == "telemetry-cdn.pubg.com" and path == CANONICAL_TELEMETRY_PATH:
            return httpx.Response(
                200,
                json=telemetry_payload,
                headers={"Content-Type": "application/json"},
            )

        raise AssertionError(f"Unexpected upstream URL: {request.url}")

    return httpx.MockTransport(handler)
