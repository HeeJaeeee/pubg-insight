from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from pubg_insight.api.contract import (
    AccountOperationStatus,
    AccountPreferencesResponse,
    AddFavoriteRequest,
    FavoritePlayerItem,
    FavoritePlayersResponse,
    RecentPlayerSearchesResponse,
    RecentPlayerSearchItem,
    RecordSearchRequest,
    UpdatePreferencesRequest,
)
from pubg_insight.api.dependencies import get_account_service, get_current_principal
from pubg_insight.authz.jwt import AuthPrincipal
from pubg_insight.services.account import AccountService, PlayerNotFoundError

router = APIRouter(prefix="/api/v1/me", tags=["me"])


@router.get("/preferences", response_model=AccountPreferencesResponse)
def get_preferences(
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    service: Annotated[AccountService, Depends(get_account_service)],
) -> AccountPreferencesResponse:
    return service.get_preferences(auth_subject=principal.sub)


@router.put("/preferences", response_model=AccountPreferencesResponse)
def update_preferences(
    request: UpdatePreferencesRequest,
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    service: Annotated[AccountService, Depends(get_account_service)],
) -> AccountPreferencesResponse:
    try:
        return service.update_preferences(auth_subject=principal.sub, request=request)
    except PlayerNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail={"code": "PLAYER_NOT_FOUND", "message": str(exc)},
        ) from exc


@router.get("/favorites", response_model=FavoritePlayersResponse)
def list_favorites(
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    service: Annotated[AccountService, Depends(get_account_service)],
) -> FavoritePlayersResponse:
    return service.list_favorites(auth_subject=principal.sub)


@router.post("/favorites", response_model=FavoritePlayerItem)
def add_favorite(
    request: AddFavoriteRequest,
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    service: Annotated[AccountService, Depends(get_account_service)],
) -> FavoritePlayerItem:
    try:
        return service.add_favorite(
            auth_subject=principal.sub,
            platform=request.platform,
            account_id=request.account_id,
        )
    except PlayerNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail={"code": "PLAYER_NOT_FOUND", "message": str(exc)},
        ) from exc


@router.delete("/favorites/{platform}/{account_id}", response_model=AccountOperationStatus)
def remove_favorite(
    platform: str,
    account_id: str,
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    service: Annotated[AccountService, Depends(get_account_service)],
) -> AccountOperationStatus:
    service.remove_favorite(
        auth_subject=principal.sub,
        platform=platform,
        account_id=account_id,
    )
    return AccountOperationStatus(status="deleted")


@router.get("/history", response_model=RecentPlayerSearchesResponse)
def list_history(
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    service: Annotated[AccountService, Depends(get_account_service)],
) -> RecentPlayerSearchesResponse:
    return service.list_history(auth_subject=principal.sub)


@router.post("/history", response_model=RecentPlayerSearchItem)
def record_history(
    request: RecordSearchRequest,
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    service: Annotated[AccountService, Depends(get_account_service)],
) -> RecentPlayerSearchItem:
    try:
        return service.record_history(
            auth_subject=principal.sub,
            platform=request.platform,
            account_id=request.account_id,
        )
    except PlayerNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail={"code": "PLAYER_NOT_FOUND", "message": str(exc)},
        ) from exc


@router.delete("/history", response_model=AccountOperationStatus)
def clear_history(
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    service: Annotated[AccountService, Depends(get_account_service)],
) -> AccountOperationStatus:
    count = service.clear_history(auth_subject=principal.sub)
    return AccountOperationStatus(status="cleared", count=count)


@router.delete("/account-data", response_model=AccountOperationStatus)
def delete_account_data(
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    service: Annotated[AccountService, Depends(get_account_service)],
) -> AccountOperationStatus:
    service.delete_account_data(auth_subject=principal.sub)
    return AccountOperationStatus(status="deleted")
