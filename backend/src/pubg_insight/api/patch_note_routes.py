"""Official patch notes: public list + administrator review (ADR-0005). Same admin gate as notices."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from pubg_insight.api.contract import PatchNoteItem, PatchNotesResponse
from pubg_insight.api.dependencies import get_patch_note_service
from pubg_insight.api.notice_routes import require_admin
from pubg_insight.authz.jwt import AuthPrincipal
from pubg_insight.services.patch_notes import PatchNoteNotFoundError, PatchNoteService

public_router = APIRouter(prefix="/api/v1/patch-notes", tags=["patch-notes"])
admin_router = APIRouter(prefix="/api/v1/admin/patch-notes", tags=["admin"])


@public_router.get("", response_model=PatchNotesResponse)
def list_patch_notes(service: Annotated[PatchNoteService, Depends(get_patch_note_service)]) -> PatchNotesResponse:
    return service.list_public()


@admin_router.get("", response_model=PatchNotesResponse)
def admin_list_patch_notes(
    _admin: Annotated[AuthPrincipal, Depends(require_admin)],
    service: Annotated[PatchNoteService, Depends(get_patch_note_service)],
) -> PatchNotesResponse:
    return service.list_all()


@admin_router.post("/{news_id}/approve", response_model=PatchNoteItem)
def admin_approve_patch_note(
    news_id: str,
    admin: Annotated[AuthPrincipal, Depends(require_admin)],
    service: Annotated[PatchNoteService, Depends(get_patch_note_service)],
) -> PatchNoteItem:
    try:
        return service.approve(news_id, admin.sub)
    except PatchNoteNotFoundError as exc:
        raise HTTPException(status_code=404, detail={"code": "PATCH_NOTE_NOT_FOUND", "message": "Patch note not found"}) from exc
