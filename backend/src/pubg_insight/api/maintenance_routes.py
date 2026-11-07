"""Maintenance mode endpoints (ADR 0011). The public read is always reachable; changes need an administrator."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from pubg_insight.api.contract import MaintenanceAdminResponse, MaintenanceRequest, MaintenanceStatusResponse
from pubg_insight.api.notice_routes import require_admin
from pubg_insight.authz.jwt import AuthPrincipal
from pubg_insight.serving import maintenance

public_router = APIRouter(prefix="/api/v1/maintenance", tags=["maintenance"])
admin_router = APIRouter(prefix="/api/v1/admin/maintenance", tags=["admin"])


def _public(state: maintenance.MaintenanceState | None) -> MaintenanceStatusResponse:
    if state is None:
        return MaintenanceStatusResponse(enabled=False)
    return MaintenanceStatusResponse(enabled=True, message=state.message or None, until=state.until)


def _admin(state: maintenance.MaintenanceState | None) -> MaintenanceAdminResponse:
    base = _public(state)
    if state is None:
        return MaintenanceAdminResponse(**base.model_dump())
    return MaintenanceAdminResponse(
        **base.model_dump(), set_by=state.set_by, set_at=state.set_at, expires_in_seconds=maintenance.remaining_ttl()
    )


@public_router.get("", response_model=MaintenanceStatusResponse)
def get_maintenance() -> MaintenanceStatusResponse:
    return _public(maintenance.current_state())


@admin_router.get("", response_model=MaintenanceAdminResponse)
def admin_get_maintenance(_admin_principal: Annotated[AuthPrincipal, Depends(require_admin)]) -> MaintenanceAdminResponse:
    return _admin(maintenance.read_state())


@admin_router.put("", response_model=MaintenanceAdminResponse)
def admin_set_maintenance(
    body: MaintenanceRequest, principal: Annotated[AuthPrincipal, Depends(require_admin)]
) -> MaintenanceAdminResponse:
    remaining = maintenance.seconds_until(body.until)
    if body.until is not None and (remaining is None or remaining <= 0):
        raise HTTPException(status_code=422, detail={"code": "INVALID_UNTIL", "message": "until must be a future ISO-8601 time"})
    try:
        maintenance.write_state(
            body.message.strip(), body.until, principal.sub, ttl_seconds=body.ttl_minutes * 60 if body.ttl_minutes else None
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail={"code": "MAINTENANCE_STORE_UNAVAILABLE", "message": str(exc)}) from exc
    return _admin(maintenance.read_state())


@admin_router.delete("", response_model=MaintenanceAdminResponse)
def admin_clear_maintenance(_admin_principal: Annotated[AuthPrincipal, Depends(require_admin)]) -> MaintenanceAdminResponse:
    try:
        maintenance.clear_state()
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail={"code": "MAINTENANCE_STORE_UNAVAILABLE", "message": str(exc)}) from exc
    return _admin(None)
