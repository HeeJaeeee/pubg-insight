from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from pubg_insight.api.contract import (
    AccountOperationStatus,
    AccountPreferencesResponse,
    AddFavoriteRequest,
    ArchivedPlayerItem,
    ArchiveStatusResponse,
    FavoritePlayerItem,
    FavoritePlayersResponse,
    RankHistoryPoint,
    RankHistoryResponse,
    RecentPlayerSearchesResponse,
    RecentPlayerSearchItem,
    RecordSearchRequest,
    UpdatePreferencesRequest,
)
from pubg_insight.api.dependencies import get_account_service, get_current_principal, get_db_session
from pubg_insight.archive import store as archive_store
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


@router.get("/archive", response_model=ArchiveStatusResponse)
def archive_status(
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    session: Annotated[Session, Depends(get_db_session)],
) -> ArchiveStatusResponse:
    """Players the member archive keeps up to date (default player + newest favourites)."""
    items = [
        ArchivedPlayerItem(
            platform=p.platform,
            account_id=p.account_id,
            player_name=p.player_name,
            kind=p.kind,
            archived_matches=archive_store.archived_matches(session, p.platform, p.account_id),
            last_checked_at=(lc.isoformat() if (lc := archive_store.last_checked(session, p.platform, p.account_id)) else None),
        )
        for p in archive_store.tracked_for_subject(session, principal.sub)
    ]
    return ArchiveStatusResponse(items=items, favorites_cap=archive_store.FAVORITES_PER_USER)


@router.get("/rank-history", response_model=RankHistoryResponse)
def rank_history(
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    session: Annotated[Session, Depends(get_db_session)],
    platform: Annotated[str, Query(max_length=32)],
    account_id: Annotated[str, Query(max_length=64)],
    days: Annotated[int, Query(ge=7, le=365)] = 120,
) -> RankHistoryResponse:
    """Daily ranked snapshots of a player the member tracks (only tracked players have history)."""
    tracked = {(p.platform, p.account_id): p for p in archive_store.tracked_for_subject(session, principal.sub)}
    player = tracked.get((platform, account_id))
    if player is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "NOT_TRACKED", "message": "Only your default player and favourites have rank history"},
        )
    season_id, rows = archive_store.rank_history(session, platform, account_id, days)
    return RankHistoryResponse(
        platform=platform,
        account_id=account_id,
        player_name=player.player_name,
        season_id=season_id,
        points=[
            RankHistoryPoint(
                date=r.snapshot_date.isoformat(),
                game_mode=r.game_mode,
                rank_point=r.rank_point,
                tier=r.tier,
                sub_tier=r.sub_tier,
                rounds_played=r.rounds_played,
            )
            for r in rows
        ],
    )
