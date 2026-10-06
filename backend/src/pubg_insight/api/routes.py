from __future__ import annotations

from typing import Annotated, Literal, NoReturn

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import JSONResponse

from pubg_insight.api.contract import (
    AttachmentAnalyticsCollection,
    LeaderboardResponse,
    LifetimeSummaryResponse,
    MatchCombatResponse,
    MatchDetailResponse,
    MatchReplayResponse,
    PlayerCombatResponse,
    PlayerMasteryResponse,
    PlayerRefreshResponse,
    PlayerSummaryResponse,
    RankedSummaryResponse,
    RecentMatchesResponse,
    SeasonSummaryResponse,
    WeaponAnalyticsCollection,
)
from pubg_insight.api.dependencies import get_product_service
from pubg_insight.pubg.errors import (
    PubgAuthenticationError,
    PubgNotFoundError,
    PubgRateLimited,
    PubgTransientError,
    PubgValidationError,
)
from pubg_insight.services.product import MatchNotFoundError, PlayerNotFoundError, ProductService
from pubg_insight.serving.refresh import RefreshCooldown, RefreshUnavailable, get_refresh_cooldown

router = APIRouter(prefix="/api/v1", tags=["product"])

_VERTICAL_SLICE = "phase-5"


def _summary_http_error(exc: Exception) -> NoReturn:
    if isinstance(exc, PlayerNotFoundError):
        raise HTTPException(
            status_code=404,
            detail={"code": "PLAYER_NOT_FOUND", "message": str(exc)},
        ) from exc
    if isinstance(exc, PubgNotFoundError):
        raise HTTPException(
            status_code=404,
            detail={"code": "SUMMARY_NOT_FOUND", "message": str(exc)},
        ) from exc
    if isinstance(exc, PubgValidationError):
        raise HTTPException(
            status_code=400,
            detail={"code": "VALIDATION_ERROR", "message": str(exc)},
        ) from exc
    if isinstance(exc, PubgAuthenticationError):
        raise HTTPException(
            status_code=502,
            detail={
                "code": "UPSTREAM_AUTHENTICATION_FAILED",
                "message": "Upstream PUBG authentication failed",
            },
        ) from exc
    if isinstance(exc, PubgRateLimited):
        raise _rate_limited(exc) from exc
    if isinstance(exc, PubgTransientError):
        raise HTTPException(
            status_code=503,
            detail={"code": "UPSTREAM_UNAVAILABLE", "message": str(exc)},
        ) from exc
    raise exc


def _rate_limited(exc: PubgRateLimited) -> HTTPException:
    """429 with a real Retry-After header, so clients wait instead of re-asking immediately."""
    wait = max(1, int(exc.retry_after or 5))
    return HTTPException(
        status_code=429,
        detail={"code": "RATE_LIMITED", "message": "Too many requests, retry later", "retry_after": wait},
        headers={"Retry-After": str(wait)},
    )


def _phase5_not_wired() -> None:
    raise HTTPException(status_code=503, detail={"code": "VERTICAL_SLICE_NOT_READY"})


@router.get("/players/{platform}/{player_name}", response_model=PlayerSummaryResponse)
def player_summary(
    platform: str,
    player_name: str,
    service: Annotated[ProductService, Depends(get_product_service)],
) -> PlayerSummaryResponse:
    try:
        return service.resolve_player(platform, player_name)
    except PlayerNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail={"code": "PLAYER_NOT_FOUND", "message": str(exc)},
        ) from exc
    except PubgValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": "VALIDATION_ERROR", "message": str(exc)},
        ) from exc
    except PubgAuthenticationError as exc:
        raise HTTPException(
            status_code=502,
            detail={
                "code": "UPSTREAM_AUTHENTICATION_FAILED",
                "message": "Upstream PUBG authentication failed",
            },
        ) from exc
    except PubgRateLimited as exc:
        raise _rate_limited(exc) from exc
    except PubgTransientError as exc:
        raise HTTPException(
            status_code=503,
            detail={"code": "UPSTREAM_UNAVAILABLE", "message": str(exc)},
        ) from exc


@router.get(
    "/players/{platform}/{player_name}/seasons/{season_id}",
    response_model=SeasonSummaryResponse,
)
def season_summary(
    platform: str,
    player_name: str,
    season_id: str,
    service: Annotated[ProductService, Depends(get_product_service)],
) -> SeasonSummaryResponse:
    try:
        return service.season_summary(platform, player_name, season_id)
    except (
        PlayerNotFoundError,
        PubgNotFoundError,
        PubgValidationError,
        PubgAuthenticationError,
        PubgRateLimited,
        PubgTransientError,
    ) as exc:
        _summary_http_error(exc)


@router.get(
    "/players/{platform}/{player_name}/seasons/{season_id}/ranked",
    response_model=RankedSummaryResponse,
)
def ranked_summary(
    platform: str,
    player_name: str,
    season_id: str,
    service: Annotated[ProductService, Depends(get_product_service)],
) -> RankedSummaryResponse:
    try:
        return service.ranked_summary(platform, player_name, season_id)
    except (
        PlayerNotFoundError,
        PubgNotFoundError,
        PubgValidationError,
        PubgAuthenticationError,
        PubgRateLimited,
        PubgTransientError,
    ) as exc:
        _summary_http_error(exc)


@router.get(
    "/players/{platform}/{player_name}/lifetime",
    response_model=LifetimeSummaryResponse,
)
def lifetime_summary(
    platform: str,
    player_name: str,
    service: Annotated[ProductService, Depends(get_product_service)],
) -> LifetimeSummaryResponse:
    try:
        return service.lifetime_summary(platform, player_name)
    except (
        PlayerNotFoundError,
        PubgNotFoundError,
        PubgValidationError,
        PubgAuthenticationError,
        PubgRateLimited,
        PubgTransientError,
    ) as exc:
        _summary_http_error(exc)


@router.get("/players/{platform}/{player_name}/matches", response_model=RecentMatchesResponse)
def recent_matches(
    platform: str,
    player_name: str,
    service: Annotated[ProductService, Depends(get_product_service)],
    match_type: Annotated[Literal["competitive", "official"] | None, Query()] = None,
    game_mode: Annotated[
        Literal["solo", "solo-fpp", "duo", "duo-fpp", "squad", "squad-fpp"] | None,
        Query(),
    ] = None,
) -> RecentMatchesResponse:
    """Newest matches; with match_type + game_mode, the newest of that mode from stored history."""
    try:
        return service.recent_matches(platform, player_name, match_type, game_mode)
    except PlayerNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail={"code": "PLAYER_NOT_FOUND", "message": str(exc)},
        ) from exc
    except PubgValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": "VALIDATION_ERROR", "message": str(exc)},
        ) from exc


def _require_refresh_cooldown() -> RefreshCooldown:
    cooldown = get_refresh_cooldown()
    if cooldown is None:
        raise HTTPException(status_code=503, detail={"code": "REFRESH_UNAVAILABLE", "message": "Refresh is not available"})
    return cooldown


def _refresh_errors(exc: Exception) -> NoReturn:
    if isinstance(exc, PlayerNotFoundError):
        raise HTTPException(status_code=404, detail={"code": "PLAYER_NOT_FOUND", "message": str(exc)}) from exc
    if isinstance(exc, PubgValidationError):
        raise HTTPException(status_code=400, detail={"code": "VALIDATION_ERROR", "message": str(exc)}) from exc
    raise HTTPException(status_code=503, detail={"code": "REFRESH_UNAVAILABLE", "message": "Refresh is temporarily unavailable"}) from exc


@router.get("/players/{platform}/{player_name}/refresh", response_model=PlayerRefreshResponse)
def player_refresh_status(
    platform: str,
    player_name: str,
    service: Annotated[ProductService, Depends(get_product_service)],
) -> PlayerRefreshResponse:
    """Remaining cooldown before the next manual refresh of this player."""
    try:
        return service.player_refresh_status(platform, player_name, _require_refresh_cooldown())
    except (PlayerNotFoundError, PubgValidationError, RefreshUnavailable) as exc:
        _refresh_errors(exc)


@router.post(
    "/players/{platform}/{player_name}/refresh",
    response_model=PlayerRefreshResponse,
    responses={429: {"model": PlayerRefreshResponse, "description": "Cooldown still running"}},
)
def request_player_refresh(
    platform: str,
    player_name: str,
    service: Annotated[ProductService, Depends(get_product_service)],
) -> PlayerRefreshResponse | JSONResponse:
    """Queue a manual refresh (one per player per cooldown, shared by every user)."""
    try:
        result = service.request_player_refresh(platform, player_name, _require_refresh_cooldown())
    except (PlayerNotFoundError, PubgValidationError, RefreshUnavailable) as exc:
        _refresh_errors(exc)
    if result.status == "cooldown":
        return JSONResponse(status_code=429, content=result.model_dump(mode="json"), headers={"Retry-After": str(max(1, result.retry_after_seconds))})
    return result


@router.get("/matches/{platform}/{match_id}", response_model=MatchDetailResponse)
def match_detail(
    platform: str,
    match_id: str,
    service: Annotated[ProductService, Depends(get_product_service)],
) -> MatchDetailResponse:
    try:
        return service.match_detail(platform, match_id)
    except MatchNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail={"code": "MATCH_NOT_FOUND", "message": str(exc)},
        ) from exc
    except PubgValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": "VALIDATION_ERROR", "message": str(exc)},
        ) from exc


@router.get("/matches/{platform}/{match_id}/combat", response_model=MatchCombatResponse)
def match_combat(
    platform: str,
    match_id: str,
    service: Annotated[ProductService, Depends(get_product_service)],
    account_id: Annotated[str | None, Query(max_length=64, pattern=r"^[A-Za-z0-9._-]+$")] = None,
) -> MatchCombatResponse:
    try:
        return service.match_combat(platform, match_id, account_id)
    except MatchNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail={"code": "MATCH_NOT_FOUND", "message": str(exc)},
        ) from exc
    except PubgValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": "VALIDATION_ERROR", "message": str(exc)},
        ) from exc


@router.get("/matches/{platform}/{match_id}/replay", response_model=MatchReplayResponse)
def match_replay(
    platform: str,
    match_id: str,
    service: Annotated[ProductService, Depends(get_product_service)],
    account_id: Annotated[str | None, Query(max_length=64, pattern=r"^[A-Za-z0-9._-]+$")] = None,
) -> MatchReplayResponse:
    try:
        return service.match_replay(platform, match_id, account_id)
    except MatchNotFoundError as exc:
        raise HTTPException(status_code=404, detail={"code": "MATCH_NOT_FOUND", "message": str(exc)}) from exc
    except PubgValidationError as exc:
        raise HTTPException(status_code=400, detail={"code": "VALIDATION_ERROR", "message": str(exc)}) from exc


@router.get("/players/{platform}/{player_name}/combat", response_model=PlayerCombatResponse)
def player_combat(
    platform: str,
    player_name: str,
    service: Annotated[ProductService, Depends(get_product_service)],
) -> PlayerCombatResponse:
    try:
        return service.player_combat(platform, player_name)
    except PlayerNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail={"code": "PLAYER_NOT_FOUND", "message": str(exc)},
        ) from exc
    except PubgValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": "VALIDATION_ERROR", "message": str(exc)},
        ) from exc


@router.get("/players/{platform}/{player_name}/mastery", response_model=PlayerMasteryResponse)
def player_mastery(
    platform: str,
    player_name: str,
    service: Annotated[ProductService, Depends(get_product_service)],
) -> PlayerMasteryResponse:
    try:
        return service.player_mastery(platform, player_name)
    except Exception as exc:  # noqa: BLE001 - mapped by the shared summary error mapper
        _summary_http_error(exc)


@router.get("/leaderboards/{shard}/{game_mode}", response_model=LeaderboardResponse)
def leaderboard(
    shard: str,
    game_mode: str,
    service: Annotated[ProductService, Depends(get_product_service)],
    season_id: Annotated[str, Query(max_length=64, pattern=r"^[A-Za-z0-9._-]+$")] = "current",
) -> LeaderboardResponse:
    try:
        return service.leaderboard(shard, game_mode, season_id)
    except Exception as exc:  # noqa: BLE001 - mapped by the shared summary error mapper
        _summary_http_error(exc)


@router.get("/players/{platform}/{player_name}/weapons", response_model=WeaponAnalyticsCollection)
def weapon_analytics(
    platform: str,
    player_name: str,
    service: Annotated[ProductService, Depends(get_product_service)],
) -> WeaponAnalyticsCollection:
    try:
        return service.weapon_analytics(platform, player_name)
    except PlayerNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail={"code": "PLAYER_NOT_FOUND", "message": str(exc)},
        ) from exc
    except PubgValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": "VALIDATION_ERROR", "message": str(exc)},
        ) from exc


@router.get("/players/{platform}/{player_name}/weapons/{weapon_item_id}/attachments", response_model=AttachmentAnalyticsCollection)
def attachment_analytics(
    platform: str,
    player_name: str,
    weapon_item_id: str,
    service: Annotated[ProductService, Depends(get_product_service)],
) -> AttachmentAnalyticsCollection:
    try:
        return service.attachment_analytics(platform, player_name, weapon_item_id)
    except PlayerNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail={"code": "PLAYER_NOT_FOUND", "message": str(exc)},
        ) from exc
    except PubgValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail={"code": "VALIDATION_ERROR", "message": str(exc)},
        ) from exc

