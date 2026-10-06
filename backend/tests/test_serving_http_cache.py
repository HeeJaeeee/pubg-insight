from __future__ import annotations

from collections.abc import Generator
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from pubg_insight.api.app import app
from pubg_insight.api.contract import AccountPreferencesResponse, PlayerSummaryResponse
from pubg_insight.api.dependencies import (
    get_account_service,
    get_current_principal,
    get_product_service,
)
from pubg_insight.authz.jwt import AuthPrincipal
from pubg_insight.services.account import AccountService
from pubg_insight.services.product import PlayerNotFoundError, ProductService

PUBLIC_CACHE_CONTROL = "public, max-age=60, stale-while-revalidate=240"


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture
def mock_product_service() -> Generator[MagicMock]:
    service = MagicMock(spec=ProductService)
    app.dependency_overrides[get_product_service] = lambda: service
    yield service
    app.dependency_overrides.pop(get_product_service, None)


@pytest.fixture
def mock_account_service() -> Generator[MagicMock]:
    service = MagicMock(spec=AccountService)
    app.dependency_overrides[get_account_service] = lambda: service
    app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
        sub="usr-cache-test",
        claims={"sub": "usr-cache-test"},
    )
    yield service
    app.dependency_overrides.pop(get_account_service, None)
    app.dependency_overrides.pop(get_current_principal, None)


def test_public_product_get_success_has_bounded_shared_cache_policy(
    client: TestClient,
    mock_product_service: MagicMock,
) -> None:
    mock_product_service.resolve_player.return_value = PlayerSummaryResponse(
        platform="steam",
        account_id="account.public",
        player_name="WiskyNINJA",
        state="ready",
        discovered_match_count=1,
        ready_match_count=1,
        partial_match_count=0,
        updated_at="2026-09-22T01:00:00Z",
    )

    response = client.get("/api/v1/players/steam/WiskyNINJA")

    assert response.status_code == 200
    assert response.headers["cache-control"] == PUBLIC_CACHE_CONTROL


def test_public_product_error_is_no_store(
    client: TestClient,
    mock_product_service: MagicMock,
) -> None:
    mock_product_service.resolve_player.side_effect = PlayerNotFoundError("missing")

    response = client.get("/api/v1/players/steam/MissingPlayer")

    assert response.status_code == 404
    assert response.headers["cache-control"] == "no-store"


def test_public_product_request_with_authorization_header_is_no_store(
    client: TestClient,
    mock_product_service: MagicMock,
) -> None:
    mock_product_service.resolve_player.return_value = PlayerSummaryResponse(
        platform="steam",
        account_id="account.public",
        player_name="WiskyNINJA",
        state="ready",
        discovered_match_count=1,
        ready_match_count=1,
        partial_match_count=0,
        updated_at="2026-09-22T01:00:00Z",
    )

    response = client.get(
        "/api/v1/players/steam/WiskyNINJA",
        headers={"Authorization": "Bearer intentionally-present"},
    )

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"


def test_authenticated_account_get_is_explicit_no_store(
    client: TestClient,
    mock_account_service: MagicMock,
) -> None:
    mock_account_service.get_preferences.return_value = AccountPreferencesResponse(
        theme_mode="dark",
        default_player=None,
    )

    response = client.get(
        "/api/v1/me/preferences",
        headers={"Authorization": "Bearer test-token"},
    )

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"


def test_authenticated_account_mutation_is_explicit_no_store(
    client: TestClient,
    mock_account_service: MagicMock,
) -> None:
    mock_account_service.update_preferences.return_value = AccountPreferencesResponse(
        theme_mode="light",
        default_player=None,
    )

    response = client.put(
        "/api/v1/me/preferences",
        headers={"Authorization": "Bearer test-token"},
        json={"theme_mode": "light", "default_player": None},
    )

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"


def test_refresh_status_is_never_cacheable(
    client: TestClient,
    mock_product_service: MagicMock,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from pubg_insight.api import routes
    from pubg_insight.api.contract import PlayerRefreshResponse

    monkeypatch.setattr(routes, "get_refresh_cooldown", lambda: object())
    mock_product_service.player_refresh_status.return_value = PlayerRefreshResponse(
        platform="steam", player_name="WiskyNINJA", status="cooldown", cooldown_seconds=120, retry_after_seconds=42
    )

    response = client.get("/api/v1/players/steam/WiskyNINJA/refresh")

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
