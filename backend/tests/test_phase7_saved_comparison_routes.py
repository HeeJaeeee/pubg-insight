from __future__ import annotations

from collections.abc import Generator
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from pubg_insight.api.app import app
from pubg_insight.authz.jwt import AuthPrincipal


@pytest.fixture
def test_client() -> TestClient:
    return TestClient(app)


@pytest.fixture
def mock_comparison_service() -> Generator[MagicMock]:
    from pubg_insight.api.dependencies import get_comparison_service
    from pubg_insight.services.comparison import ComparisonService

    service = MagicMock(spec=ComparisonService)
    app.dependency_overrides[get_comparison_service] = lambda: service
    yield service
    app.dependency_overrides.pop(get_comparison_service, None)


@pytest.fixture(autouse=True)
def principal_override() -> Generator[None]:
    from pubg_insight.api.dependencies import get_current_principal

    app.dependency_overrides[get_current_principal] = lambda: AuthPrincipal(
        sub="owner-a", claims={"sub": "owner-a"}
    )
    yield
    app.dependency_overrides.pop(get_current_principal, None)


def _saved_item():
    from pubg_insight.api.contract import SavedComparisonItem

    return SavedComparisonItem(
        comparison_id="cmp-1",
        title="M416 vs AWM",
        comparison_kind="weapon",
        platform="steam",
        account_id="account.phase7_saved",
        player_name="SavedTarget",
        parent_weapon_item_id=None,
        item_ids=["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
        created_at="2026-09-13T10:00:00+00:00",
        updated_at="2026-09-13T10:00:00+00:00",
    )


def test_comparison_routes_require_auth_when_principal_override_removed(test_client: TestClient) -> None:
    from pubg_insight.api.dependencies import get_current_principal

    app.dependency_overrides.pop(get_current_principal, None)
    response = test_client.get("/api/v1/me/comparisons")
    assert response.status_code == 401


def test_list_and_create_are_owned_by_verified_jwt_sub(
    test_client: TestClient, mock_comparison_service: MagicMock
) -> None:
    from pubg_insight.api.contract import SavedComparisonsResponse

    item = _saved_item()
    mock_comparison_service.list.return_value = SavedComparisonsResponse(items=[item])
    mock_comparison_service.create.return_value = item

    listed = test_client.get(
        "/api/v1/me/comparisons", headers={"Authorization": "Bearer ignored-by-override"}
    )
    assert listed.status_code == 200
    assert listed.json()["items"][0]["comparison_id"] == "cmp-1"
    mock_comparison_service.list.assert_called_once_with("owner-a")

    payload = {
        "title": "M416 vs AWM",
        "comparison_kind": "weapon",
        "platform": "steam",
        "account_id": "account.phase7_saved",
        "item_ids": ["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
    }
    created = test_client.post(
        "/api/v1/me/comparisons",
        headers={"Authorization": "Bearer ignored-by-override"},
        json=payload,
    )
    assert created.status_code == 200
    request_arg = mock_comparison_service.create.call_args.args[1]
    assert mock_comparison_service.create.call_args.args[0] == "owner-a"
    assert request_arg.model_dump() == {**payload, "parent_weapon_item_id": None}


def test_create_rejects_client_supplied_auth_subject(
    test_client: TestClient, mock_comparison_service: MagicMock
) -> None:
    response = test_client.post(
        "/api/v1/me/comparisons",
        headers={"Authorization": "Bearer ignored-by-override"},
        json={
            "auth_subject": "owner-b",
            "title": "Injected",
            "comparison_kind": "weapon",
            "platform": "steam",
            "account_id": "account.phase7_saved",
            "item_ids": ["A", "B"],
        },
    )
    assert response.status_code == 422
    mock_comparison_service.create.assert_not_called()


def test_rename_delete_and_other_owner_missing_share_not_found_semantics(
    test_client: TestClient, mock_comparison_service: MagicMock
) -> None:
    from pubg_insight.services.comparison import SavedComparisonNotFoundError

    item = _saved_item()
    mock_comparison_service.rename.return_value = item.model_copy(update={"title": "Renamed"})

    renamed = test_client.patch(
        "/api/v1/me/comparisons/cmp-1",
        headers={"Authorization": "Bearer ignored-by-override"},
        json={"title": "Renamed"},
    )
    assert renamed.status_code == 200
    assert renamed.json()["title"] == "Renamed"
    mock_comparison_service.rename.assert_called_once()
    assert mock_comparison_service.rename.call_args.args[0] == "owner-a"
    assert mock_comparison_service.rename.call_args.args[1] == "cmp-1"

    mock_comparison_service.delete.return_value = None
    deleted = test_client.delete(
        "/api/v1/me/comparisons/cmp-1",
        headers={"Authorization": "Bearer ignored-by-override"},
    )
    assert deleted.status_code == 200
    assert deleted.json()["status"] == "deleted"
    mock_comparison_service.delete.assert_called_once_with("owner-a", "cmp-1")

    mock_comparison_service.rename.side_effect = SavedComparisonNotFoundError("not found")
    missing = test_client.patch(
        "/api/v1/me/comparisons/other-owner-id",
        headers={"Authorization": "Bearer ignored-by-override"},
        json={"title": "Nope"},
    )
    assert missing.status_code == 404
    assert missing.json()["detail"]["code"] == "SAVED_COMPARISON_NOT_FOUND"


def test_limit_and_invalid_comparison_errors_are_stable(
    test_client: TestClient, mock_comparison_service: MagicMock
) -> None:
    from pubg_insight.services.comparison import (
        ComparisonLimitReachedError,
        InvalidComparisonError,
    )

    payload = {
        "title": "Test",
        "comparison_kind": "weapon",
        "platform": "steam",
        "account_id": "account.phase7_saved",
        "item_ids": ["A", "B"],
    }

    mock_comparison_service.create.side_effect = ComparisonLimitReachedError("limit")
    limited = test_client.post(
        "/api/v1/me/comparisons",
        headers={"Authorization": "Bearer ignored-by-override"},
        json=payload,
    )
    assert limited.status_code == 409
    assert limited.json()["detail"]["code"] == "SAVED_COMPARISON_LIMIT_REACHED"

    mock_comparison_service.create.side_effect = InvalidComparisonError("invalid")
    invalid = test_client.post(
        "/api/v1/me/comparisons",
        headers={"Authorization": "Bearer ignored-by-override"},
        json=payload,
    )
    assert invalid.status_code == 422
    assert invalid.json()["detail"]["code"] == "INVALID_COMPARISON"
