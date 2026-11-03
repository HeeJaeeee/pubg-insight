"""Public all-map weapon ranking (usage, kills, damage, placement per weapon)."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from pubg_insight.api.contract import WeaponRankingResponse
from pubg_insight.api.dependencies import get_weapon_ranking_service
from pubg_insight.services.weapon_ranking import WeaponRankingService

router = APIRouter(prefix="/api/v1/weapons", tags=["weapons"])


@router.get("/ranking", response_model=WeaponRankingResponse)
def weapon_ranking(service: Annotated[WeaponRankingService, Depends(get_weapon_ranking_service)]) -> WeaponRankingResponse:
    return service.ranking()
