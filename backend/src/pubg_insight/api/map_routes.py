"""Public per-map overview (Home map strip): landing and death density, top weapons, kill distance."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from pubg_insight.api.contract import MapListResponse, MapOverviewResponse
from pubg_insight.api.dependencies import get_map_overview_service
from pubg_insight.services.map_overview import MapNotFoundError, MapOverviewService

router = APIRouter(prefix="/api/v1/maps", tags=["maps"])


@router.get("", response_model=MapListResponse)
def list_maps(service: Annotated[MapOverviewService, Depends(get_map_overview_service)]) -> MapListResponse:
    return service.list_maps()


@router.get("/{map_name}", response_model=MapOverviewResponse)
def map_overview(map_name: str, service: Annotated[MapOverviewService, Depends(get_map_overview_service)]) -> MapOverviewResponse:
    try:
        return service.overview(map_name)
    except MapNotFoundError as exc:
        raise HTTPException(status_code=404, detail={"code": "MAP_NOT_FOUND", "message": "Unknown map"}) from exc
