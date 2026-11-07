"""Site notices: public list + admin CRUD.

Admin writes require a Better Auth JWT whose `role` claim is "admin" and whose
`twoFactorEnabled` claim is true (the same gate the admin UI applies). The check runs here on
the server; hiding the editor in the UI is only convenience.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from pubg_insight.api.contract import (
    AccountOperationStatus,
    NoticeItem,
    NoticesResponse,
    NoticeWriteRequest,
)
from pubg_insight.api.dependencies import get_current_principal, get_notice_service
from pubg_insight.authz.jwt import AuthPrincipal
from pubg_insight.services.notices import NoticeNotFoundError, NoticeService

public_router = APIRouter(prefix="/api/v1/notices", tags=["notices"])
admin_router = APIRouter(prefix="/api/v1/admin/notices", tags=["admin"])


def principal_is_admin(principal: AuthPrincipal) -> bool:
    """Administrator rule shared by every admin gate: role admin and two-factor enabled."""
    claims = principal.claims
    return claims.get("role") == "admin" and claims.get("twoFactorEnabled") is True


def require_admin(principal: Annotated[AuthPrincipal, Depends(get_current_principal)]) -> AuthPrincipal:
    if not principal_is_admin(principal):
        raise HTTPException(status_code=403, detail={"code": "ADMIN_REQUIRED", "message": "Administrator access required"})
    return principal


def _not_found(exc: NoticeNotFoundError) -> HTTPException:
    return HTTPException(status_code=404, detail={"code": "NOTICE_NOT_FOUND", "message": "Notice not found"})


@public_router.get("", response_model=NoticesResponse)
def list_notices(service: Annotated[NoticeService, Depends(get_notice_service)]) -> NoticesResponse:
    return service.list_public()


@admin_router.get("", response_model=NoticesResponse)
def admin_list_notices(
    _admin: Annotated[AuthPrincipal, Depends(require_admin)],
    service: Annotated[NoticeService, Depends(get_notice_service)],
) -> NoticesResponse:
    return service.list_all()


@admin_router.post("", response_model=NoticeItem)
def admin_create_notice(
    request: NoticeWriteRequest,
    admin: Annotated[AuthPrincipal, Depends(require_admin)],
    service: Annotated[NoticeService, Depends(get_notice_service)],
) -> NoticeItem:
    return service.create(admin.sub, request)


@admin_router.patch("/{notice_id}", response_model=NoticeItem)
def admin_update_notice(
    notice_id: str,
    request: NoticeWriteRequest,
    _admin: Annotated[AuthPrincipal, Depends(require_admin)],
    service: Annotated[NoticeService, Depends(get_notice_service)],
) -> NoticeItem:
    try:
        return service.update(notice_id, request)
    except NoticeNotFoundError as exc:
        raise _not_found(exc) from exc


@admin_router.delete("/{notice_id}", response_model=AccountOperationStatus)
def admin_delete_notice(
    notice_id: str,
    _admin: Annotated[AuthPrincipal, Depends(require_admin)],
    service: Annotated[NoticeService, Depends(get_notice_service)],
) -> AccountOperationStatus:
    try:
        service.delete(notice_id)
    except NoticeNotFoundError as exc:
        raise _not_found(exc) from exc
    return AccountOperationStatus(status="deleted")
