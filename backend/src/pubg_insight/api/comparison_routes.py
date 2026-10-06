from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from pubg_insight.api.contract import (
    AccountOperationStatus,
    CreateSavedComparisonRequest,
    SavedComparisonItem,
    SavedComparisonsResponse,
    UpdateSavedComparisonRequest,
)
from pubg_insight.api.dependencies import get_comparison_service, get_current_principal
from pubg_insight.authz.jwt import AuthPrincipal
from pubg_insight.services.comparison import (
    ComparisonLimitReachedError,
    ComparisonService,
    InvalidComparisonError,
    SavedComparisonNotFoundError,
)

router = APIRouter(prefix="/api/v1/me/comparisons", tags=["me"])


def _translate_error(exc: Exception) -> HTTPException:
    if isinstance(exc, SavedComparisonNotFoundError):
        return HTTPException(
            status_code=404,
            detail={"code": "SAVED_COMPARISON_NOT_FOUND", "message": str(exc)},
        )
    if isinstance(exc, ComparisonLimitReachedError):
        return HTTPException(
            status_code=409,
            detail={"code": "SAVED_COMPARISON_LIMIT_REACHED", "message": str(exc)},
        )
    if isinstance(exc, InvalidComparisonError):
        return HTTPException(
            status_code=422,
            detail={"code": "INVALID_COMPARISON", "message": str(exc)},
        )
    raise exc


@router.get("", response_model=SavedComparisonsResponse)
def list_saved_comparisons(
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    service: Annotated[ComparisonService, Depends(get_comparison_service)],
) -> SavedComparisonsResponse:
    return service.list(principal.sub)


@router.post("", response_model=SavedComparisonItem)
def create_saved_comparison(
    request: CreateSavedComparisonRequest,
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    service: Annotated[ComparisonService, Depends(get_comparison_service)],
) -> SavedComparisonItem:
    try:
        return service.create(principal.sub, request)
    except (InvalidComparisonError, ComparisonLimitReachedError) as exc:
        raise _translate_error(exc) from exc


@router.patch("/{comparison_id}", response_model=SavedComparisonItem)
def rename_saved_comparison(
    comparison_id: str,
    request: UpdateSavedComparisonRequest,
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    service: Annotated[ComparisonService, Depends(get_comparison_service)],
) -> SavedComparisonItem:
    try:
        return service.rename(principal.sub, comparison_id, request)
    except (InvalidComparisonError, SavedComparisonNotFoundError) as exc:
        raise _translate_error(exc) from exc


@router.delete("/{comparison_id}", response_model=AccountOperationStatus)
def delete_saved_comparison(
    comparison_id: str,
    principal: Annotated[AuthPrincipal, Depends(get_current_principal)],
    service: Annotated[ComparisonService, Depends(get_comparison_service)],
) -> AccountOperationStatus:
    try:
        service.delete(principal.sub, comparison_id)
    except SavedComparisonNotFoundError as exc:
        raise _translate_error(exc) from exc
    return AccountOperationStatus(status="deleted")
