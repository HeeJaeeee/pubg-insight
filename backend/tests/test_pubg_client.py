from __future__ import annotations

import httpx
import pytest

from pubg_insight.pubg.client import PubgClient, PubgClientConfig
from pubg_insight.pubg.errors import (
    PubgAuthenticationError,
    PubgError,
    PubgNotFoundError,
    PubgPermanentError,
    PubgRateLimited,
    PubgRedirectLimitExceeded,
    PubgResponseTooLarge,
    PubgTransientError,
    PubgUnsafeRedirect,
    PubgValidationError,
)
from pubg_insight.pubg.validation import validate_platform, validate_player_name

# --- Error Hierarchy Tests ---


def test_all_pubg_errors_inherit_from_base() -> None:
    for err_cls in (
        PubgAuthenticationError,
        PubgNotFoundError,
        PubgPermanentError,
        PubgRateLimited,
        PubgRedirectLimitExceeded,
        PubgResponseTooLarge,
        PubgTransientError,
        PubgUnsafeRedirect,
        PubgValidationError,
    ):
        assert issubclass(err_cls, PubgError)


# --- Validation Tests ---


def test_supported_platforms_are_explicit() -> None:
    for value in ("steam", "kakao", "psn", "xbox"):
        assert validate_platform(value) == value

    for invalid in ("pc-na", "tournament", "../../steam", "", "STEAM", "steam/"):
        with pytest.raises(PubgValidationError):
            validate_platform(invalid)


def test_player_name_validation() -> None:
    assert validate_player_name("WiskyNINJA") == "WiskyNINJA"
    assert validate_player_name("Player_1-Name") == "Player_1-Name"

    # Reject empty or whitespace-only
    for invalid in ("", "   ", "\t", "\n"):
        with pytest.raises(PubgValidationError):
            validate_player_name(invalid)

    # Reject control and NUL characters
    for invalid in ("name\x00bad", "bad\rname", "bad\nname"):
        with pytest.raises(PubgValidationError):
            validate_player_name(invalid)

    # Reject excessively long names
    with pytest.raises(PubgValidationError):
        validate_player_name("a" * 100)


# --- Client Configuration & Secrets Tests ---


def test_client_config_masks_secret_in_repr() -> None:
    config = PubgClientConfig(api_key="super-secret-key-12345")
    repr_str = repr(config)
    assert "super-secret-key-12345" not in repr_str
    assert "api_key='***'" in repr_str or "api_key=***" in repr_str


def test_api_key_is_authorization_header_not_url() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={"data": [{"id": "account.123", "attributes": {"name": "WiskyNINJA"}}]})

    client = PubgClient(
        PubgClientConfig.for_test(api_key="server-secret-token"),
        transport=httpx.MockTransport(handler),
    )
    result = client.get_player("steam", "WiskyNINJA")

    assert "data" in result
    assert len(seen) == 1
    assert seen[0].headers["Authorization"] == "Bearer server-secret-token"
    assert seen[0].headers["Accept"] == "application/vnd.api+json"
    assert "server-secret-token" not in str(seen[0].url)
    assert (
        "filter%5BplayerNames%5D=WiskyNINJA" in str(seen[0].url)
        or "filter[playerNames]=WiskyNINJA" in str(seen[0].url)
    )
    assert httpx.QueryParams(seen[0].url.query)["filter[playerNames]"] == "WiskyNINJA"


def test_get_match_constructs_canonical_url() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={"data": {"id": "match-uuid-1", "type": "match"}})

    client = PubgClient(
        PubgClientConfig.for_test(api_key="server-secret-token"),
        transport=httpx.MockTransport(handler),
    )
    result = client.get_match("steam", "match-uuid-1")

    assert result["data"]["id"] == "match-uuid-1"
    assert len(seen) == 1
    assert seen[0].url.path == "/shards/steam/matches/match-uuid-1"
    assert seen[0].headers["Authorization"] == "Bearer server-secret-token"


def test_season_ranked_lifetime_client_urls_are_canonical() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        path = request.url.path
        if path == "/shards/steam/seasons":
            return httpx.Response(200, json={"data": []})
        return httpx.Response(
            200,
            json={
                "data": {
                    "type": "playerSeason",
                    "id": "account.123",
                    "attributes": {"gameModeStats": {}, "rankedGameModeStats": {}},
                }
            },
        )

    client = PubgClient(
        PubgClientConfig.for_test(api_key="server-secret-token"),
        transport=httpx.MockTransport(handler),
    )

    client.get_seasons("steam")
    client.get_player_season("steam", "account.123", "season.01")
    client.get_player_ranked("steam", "account.123", "season.01")
    client.get_player_lifetime("steam", "account.123")

    assert [request.url.path for request in seen] == [
        "/shards/steam/seasons",
        "/shards/steam/players/account.123/seasons/season.01",
        "/shards/steam/players/account.123/seasons/season.01/ranked",
        "/shards/steam/players/account.123/seasons/lifetime",
    ]
    assert all(
        request.headers["Authorization"] == "Bearer server-secret-token"
        for request in seen
    )


# --- Redirect Revalidation Tests ---


def test_telemetry_redirect_revalidates_allowed_host() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if "evil.example" in str(request.url):
            return httpx.Response(200, json=[{"_T": "MatchStart"}])
        return httpx.Response(
            302,
            headers={"Location": "https://evil.example/telemetry.json"},
        )

    client = PubgClient(
        PubgClientConfig.for_test(api_key="server-secret"),
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(PubgUnsafeRedirect) as excinfo:
        client.get_telemetry("https://telemetry-cdn.pubg.com/steam/fixture-telemetry.json")

    assert "evil.example" in str(excinfo.value)


def test_telemetry_redirect_rejects_insecure_http() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            302,
            headers={"Location": "http://telemetry-cdn.pubg.com/telemetry.json"},
        )

    client = PubgClient(
        PubgClientConfig.for_test(api_key="server-secret"),
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(PubgUnsafeRedirect):
        client.get_telemetry("https://telemetry-cdn.pubg.com/steam/fixture-telemetry.json")


def test_telemetry_follows_safe_redirect_within_allowed_hosts() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if str(request.url) == "https://telemetry-cdn.pubg.com/steam/initial.json":
            return httpx.Response(302, headers={"Location": "https://telemetry-cdn.pubg.com/steam/final.json"})
        return httpx.Response(200, json=[{"_T": "LogMatchStart"}])

    client = PubgClient(
        PubgClientConfig.for_test(api_key="server-secret"),
        transport=httpx.MockTransport(handler),
    )
    events = client.get_telemetry("https://telemetry-cdn.pubg.com/steam/initial.json")

    assert len(events) == 1
    assert events[0]["_T"] == "LogMatchStart"
    assert len(seen) == 2


def test_redirect_limit_is_bounded() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        # Loop redirect
        return httpx.Response(302, headers={"Location": str(request.url) + "_next"})

    client = PubgClient(
        PubgClientConfig.for_test(api_key="server-secret", max_redirects=2),
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(PubgRedirectLimitExceeded):
        client.get_telemetry("https://telemetry-cdn.pubg.com/steam/start.json")


# --- Response Size Bounding Tests ---


def test_response_size_is_bounded() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        # 100 bytes limit for test
        return httpx.Response(200, content=b"x" * 200)

    client = PubgClient(
        PubgClientConfig.for_test(api_key="server-secret", api_max_bytes=100),
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(PubgResponseTooLarge):
        client.get_player("steam", "WiskyNINJA")


# --- Typed Error Classification Tests ---


def test_error_classification_404_not_found() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"errors": [{"title": "Not Found", "detail": "No player found"}]})

    client = PubgClient(
        PubgClientConfig.for_test(api_key="server-secret"),
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(PubgNotFoundError):
        client.get_player("steam", "UnknownPlayer")


def test_error_classification_401_auth() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, json={"errors": [{"title": "Unauthorized"}]})

    client = PubgClient(
        PubgClientConfig.for_test(api_key="bad-key"),
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(PubgAuthenticationError):
        client.get_player("steam", "WiskyNINJA")


def test_error_classification_429_rate_limited() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            429,
            headers={"Retry-After": "10"},
            json={"errors": [{"title": "Too Many Requests"}]},
        )

    client = PubgClient(
        PubgClientConfig.for_test(api_key="server-secret"),
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(PubgRateLimited) as excinfo:
        client.get_player("steam", "WiskyNINJA")

    assert excinfo.value.retry_after == 10


def test_error_classification_503_transient() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, content=b"Service Unavailable")

    client = PubgClient(
        PubgClientConfig.for_test(api_key="server-secret"),
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(PubgTransientError):
        client.get_player("steam", "WiskyNINJA")
