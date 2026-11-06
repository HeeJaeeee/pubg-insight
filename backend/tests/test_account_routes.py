from __future__ import annotations

import base64
import time
from typing import Any, ClassVar
from unittest.mock import MagicMock

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ed25519
from fastapi.testclient import TestClient

from pubg_insight.api.app import app
from pubg_insight.api.contract import (
    AccountPreferencesResponse,
    DefaultPlayerInfo,
    FavoritePlayerItem,
    FavoritePlayersResponse,
    RecentPlayerSearchesResponse,
    RecentPlayerSearchItem,
)
from pubg_insight.api.dependencies import get_account_service, get_current_principal
from pubg_insight.authz.jwt import AuthPrincipal
from pubg_insight.services.account import AccountService, PlayerNotFoundError


def _generate_key_pair(kid: str) -> tuple[ed25519.Ed25519PrivateKey, dict[str, Any]]:
    private_key = ed25519.Ed25519PrivateKey.generate()
    public_key = private_key.public_key()
    raw_bytes = public_key.public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    x_b64 = base64.urlsafe_b64encode(raw_bytes).rstrip(b"=").decode("ascii")
    jwk = {
        "kty": "OKP",
        "crv": "Ed25519",
        "x": x_b64,
        "kid": kid,
        "alg": "EdDSA",
        "use": "sig",
    }
    return private_key, jwk


def _create_token(
    private_key: ed25519.Ed25519PrivateKey,
    kid: str,
    *,
    sub: str = "user-123",
    iss: str = "http://localhost:3000",
    aud: str = "pubg-insight-api",
    exp_delta: int = 900,
) -> str:
    now = int(time.time())
    payload = {
        "sub": sub,
        "iss": iss,
        "aud": aud,
        "exp": now + exp_delta,
        "iat": now,
    }
    headers = {"kid": kid, "alg": "EdDSA"}
    return jwt.encode(payload, private_key, algorithm="EdDSA", headers=headers)


from collections.abc import Generator


@pytest.fixture
def mock_account_service() -> Generator[MagicMock]:
    service = MagicMock(spec=AccountService)
    app.dependency_overrides[get_account_service] = lambda: service
    yield service
    app.dependency_overrides.pop(get_account_service, None)


@pytest.fixture
def test_client() -> TestClient:
    return TestClient(app)


@pytest.fixture(autouse=True)
def isolate_principal_override():
    previous = app.dependency_overrides.get(get_current_principal)
    yield
    if previous is None:
        app.dependency_overrides.pop(get_current_principal, None)
    else:
        app.dependency_overrides[get_current_principal] = previous


class TestAccountRoutesAuth401:
    """Every /api/v1/me/* route requires a valid Bearer JWT and rejects missing/invalid tokens with 401."""

    ENDPOINTS: ClassVar[list[tuple[str, str, dict[str, Any] | None]]] = [
        ("GET", "/api/v1/me/preferences", None),
        ("PUT", "/api/v1/me/preferences", {"theme_mode": "dark"}),
        ("GET", "/api/v1/me/favorites", None),
        ("POST", "/api/v1/me/favorites", {"platform": "steam", "account_id": "acc-1"}),
        ("DELETE", "/api/v1/me/favorites/steam/acc-1", None),
        ("GET", "/api/v1/me/history", None),
        ("POST", "/api/v1/me/history", {"platform": "steam", "account_id": "acc-1"}),
        ("DELETE", "/api/v1/me/history", None),
        ("DELETE", "/api/v1/me/account-data", None),
    ]

    @pytest.mark.parametrize("method,path,payload", ENDPOINTS)
    def test_missing_auth_header_is_401(
        self, test_client: TestClient, method: str, path: str, payload: dict[str, Any] | None
    ) -> None:
        # Ensure get_current_principal is not overridden
        app.dependency_overrides.pop(get_current_principal, None)

        if method == "GET":
            response = test_client.get(path)
        elif method == "POST":
            response = test_client.post(path, json=payload)
        elif method == "PUT":
            response = test_client.put(path, json=payload)
        elif method == "DELETE":
            response = test_client.delete(path)
        else:
            pytest.fail(f"Unhandled method {method}")

        assert response.status_code == 401
        assert "Bearer" in response.headers.get("www-authenticate", "")

    @pytest.mark.parametrize("method,path,payload", ENDPOINTS)
    def test_invalid_bearer_scheme_is_401(
        self, test_client: TestClient, method: str, path: str, payload: dict[str, Any] | None
    ) -> None:
        app.dependency_overrides.pop(get_current_principal, None)
        headers = {"Authorization": "Basic dXNlcjpwYXNz"}

        if method == "GET":
            response = test_client.get(path, headers=headers)
        elif method == "POST":
            response = test_client.post(path, json=payload, headers=headers)
        elif method == "PUT":
            response = test_client.put(path, json=payload, headers=headers)
        elif method == "DELETE":
            response = test_client.delete(path, headers=headers)
        else:
            pytest.fail(f"Unhandled method {method}")

        assert response.status_code == 401


class TestAccountPreferencesRoutes:
    def test_get_preferences_success(
        self, test_client: TestClient, mock_account_service: MagicMock
    ) -> None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
            sub="usr-123", claims={"sub": "usr-123"}
        )
        mock_account_service.get_preferences.return_value = AccountPreferencesResponse(
            theme_mode="dark",
            default_player=DefaultPlayerInfo(
                platform="steam", account_id="account.player1", player_name="PlayerOne"
            ),
        )

        response = test_client.get(
            "/api/v1/me/preferences", headers={"Authorization": "Bearer mock-token"}
        )

        assert response.status_code == 200
        data = response.json()
        assert data["theme_mode"] == "dark"
        assert data["default_player"]["account_id"] == "account.player1"
        assert data["default_player"]["player_name"] == "PlayerOne"
        mock_account_service.get_preferences.assert_called_once_with(auth_subject="usr-123")

    def test_put_preferences_success(
        self, test_client: TestClient, mock_account_service: MagicMock
    ) -> None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
            sub="usr-123", claims={"sub": "usr-123"}
        )
        mock_account_service.update_preferences.return_value = AccountPreferencesResponse(
            theme_mode="light",
            default_player=None,
        )

        response = test_client.put(
            "/api/v1/me/preferences",
            headers={"Authorization": "Bearer mock-token"},
            json={"theme_mode": "light", "default_player": None},
        )

        assert response.status_code == 200
        data = response.json()
        assert data["theme_mode"] == "light"
        assert data["default_player"] is None

    def test_put_preferences_player_not_found(
        self, test_client: TestClient, mock_account_service: MagicMock
    ) -> None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
            sub="usr-123", claims={"sub": "usr-123"}
        )
        mock_account_service.update_preferences.side_effect = PlayerNotFoundError("Player not found")

        response = test_client.put(
            "/api/v1/me/preferences",
            headers={"Authorization": "Bearer mock-token"},
            json={
                "theme_mode": "system",
                "default_player": {"platform": "steam", "account_id": "account.ghost"},
            },
        )

        assert response.status_code == 404
        assert response.json()["detail"]["code"] == "PLAYER_NOT_FOUND"

    def test_put_preferences_invalid_theme_mode(
        self, test_client: TestClient, mock_account_service: MagicMock
    ) -> None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
            sub="usr-123", claims={"sub": "usr-123"}
        )
        response = test_client.put(
            "/api/v1/me/preferences",
            headers={"Authorization": "Bearer mock-token"},
            json={"theme_mode": "rainbow"},
        )
        assert response.status_code == 422


class TestAccountFavoritesRoutes:
    def test_get_favorites_success(
        self, test_client: TestClient, mock_account_service: MagicMock
    ) -> None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
            sub="usr-123", claims={"sub": "usr-123"}
        )
        mock_account_service.list_favorites.return_value = FavoritePlayersResponse(
            items=[
                FavoritePlayerItem(
                    platform="steam",
                    account_id="account.p1",
                    player_name="PlayerOne",
                    created_at="2026-09-13T06:00:00Z",
                )
            ]
        )

        response = test_client.get(
            "/api/v1/me/favorites", headers={"Authorization": "Bearer mock-token"}
        )

        assert response.status_code == 200
        data = response.json()
        assert len(data["items"]) == 1
        assert data["items"][0]["account_id"] == "account.p1"
        mock_account_service.list_favorites.assert_called_once_with(auth_subject="usr-123")

    def test_post_favorite_success(
        self, test_client: TestClient, mock_account_service: MagicMock
    ) -> None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
            sub="usr-123", claims={"sub": "usr-123"}
        )
        mock_account_service.add_favorite.return_value = FavoritePlayerItem(
            platform="steam",
            account_id="account.p1",
            player_name="PlayerOne",
            created_at="2026-09-13T06:00:00Z",
        )

        response = test_client.post(
            "/api/v1/me/favorites",
            headers={"Authorization": "Bearer mock-token"},
            json={"platform": "steam", "account_id": "account.p1"},
        )

        assert response.status_code == 200
        data = response.json()
        assert data["account_id"] == "account.p1"
        mock_account_service.add_favorite.assert_called_once_with(
            auth_subject="usr-123", platform="steam", account_id="account.p1"
        )

    def test_post_favorite_player_not_found(
        self, test_client: TestClient, mock_account_service: MagicMock
    ) -> None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
            sub="usr-123", claims={"sub": "usr-123"}
        )
        mock_account_service.add_favorite.side_effect = PlayerNotFoundError("Player not found")

        response = test_client.post(
            "/api/v1/me/favorites",
            headers={"Authorization": "Bearer mock-token"},
            json={"platform": "steam", "account_id": "account.ghost"},
        )

        assert response.status_code == 404
        assert response.json()["detail"]["code"] == "PLAYER_NOT_FOUND"

    def test_delete_favorite_success(
        self, test_client: TestClient, mock_account_service: MagicMock
    ) -> None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
            sub="usr-123", claims={"sub": "usr-123"}
        )
        mock_account_service.remove_favorite.return_value = True

        response = test_client.delete(
            "/api/v1/me/favorites/steam/account.p1",
            headers={"Authorization": "Bearer mock-token"},
        )

        assert response.status_code == 200
        mock_account_service.remove_favorite.assert_called_once_with(
            auth_subject="usr-123", platform="steam", account_id="account.p1"
        )


class TestAccountHistoryRoutes:
    def test_get_history_success(
        self, test_client: TestClient, mock_account_service: MagicMock
    ) -> None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
            sub="usr-123", claims={"sub": "usr-123"}
        )
        mock_account_service.list_history.return_value = RecentPlayerSearchesResponse(
            items=[
                RecentPlayerSearchItem(
                    platform="steam",
                    account_id="account.p1",
                    player_name="PlayerOne",
                    last_searched_at="2026-09-13T06:00:00Z",
                    search_count=3,
                )
            ]
        )

        response = test_client.get(
            "/api/v1/me/history", headers={"Authorization": "Bearer mock-token"}
        )

        assert response.status_code == 200
        data = response.json()
        assert len(data["items"]) == 1
        assert data["items"][0]["search_count"] == 3
        mock_account_service.list_history.assert_called_once_with(auth_subject="usr-123")

    def test_post_history_success(
        self, test_client: TestClient, mock_account_service: MagicMock
    ) -> None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
            sub="usr-123", claims={"sub": "usr-123"}
        )
        mock_account_service.record_history.return_value = RecentPlayerSearchItem(
            platform="steam",
            account_id="account.p1",
            player_name="PlayerOne",
            last_searched_at="2026-09-13T06:00:00Z",
            search_count=1,
        )

        response = test_client.post(
            "/api/v1/me/history",
            headers={"Authorization": "Bearer mock-token"},
            json={"platform": "steam", "account_id": "account.p1"},
        )

        assert response.status_code == 200
        data = response.json()
        assert data["account_id"] == "account.p1"
        mock_account_service.record_history.assert_called_once_with(
            auth_subject="usr-123", platform="steam", account_id="account.p1"
        )

    def test_post_history_player_not_found(
        self, test_client: TestClient, mock_account_service: MagicMock
    ) -> None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
            sub="usr-123", claims={"sub": "usr-123"}
        )
        mock_account_service.record_history.side_effect = PlayerNotFoundError("Player not found")

        response = test_client.post(
            "/api/v1/me/history",
            headers={"Authorization": "Bearer mock-token"},
            json={"platform": "steam", "account_id": "account.ghost"},
        )

        assert response.status_code == 404
        assert response.json()["detail"]["code"] == "PLAYER_NOT_FOUND"

    def test_delete_history_success(
        self, test_client: TestClient, mock_account_service: MagicMock
    ) -> None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
            sub="usr-123", claims={"sub": "usr-123"}
        )
        mock_account_service.clear_history.return_value = 5

        response = test_client.delete(
            "/api/v1/me/history", headers={"Authorization": "Bearer mock-token"}
        )

        assert response.status_code == 200
        assert response.json()["status"] == "cleared"
        mock_account_service.clear_history.assert_called_once_with(auth_subject="usr-123")


class TestAccountDataRoutes:
    def test_delete_account_data_success(
        self, test_client: TestClient, mock_account_service: MagicMock
    ) -> None:
        app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
            sub="usr-123", claims={"sub": "usr-123"}
        )

        response = test_client.delete(
            "/api/v1/me/account-data", headers={"Authorization": "Bearer mock-token"}
        )

        assert response.status_code == 200
        assert response.json()["status"] == "deleted"
        mock_account_service.delete_account_data.assert_called_once_with(auth_subject="usr-123")
