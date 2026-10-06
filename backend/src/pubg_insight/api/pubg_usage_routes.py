"""Administrator view of PUBG usage + the per-minute limit override (round 17).

PUBG exposes no quota endpoint; the only authoritative signal is the ``X-RateLimit-*`` headers on
rate-limited responses. The shared request budget (``pubg.budget``) therefore counts every call it
sends per UTC hour and remembers the last headers; this router reads that. When PUBG approves a
higher limit but the header does not reflect it yet, an administrator can set the per-minute limit
by hand (``PUT``); every api/worker process picks it up within ``LIMIT_REFRESH_SECONDS``.

Same gate as the notice editor: Better Auth JWT with role=admin and two-factor enabled.
"""

from __future__ import annotations

import logging
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException

from pubg_insight.api.contract import PubgLimitOverrideRequest, PubgUsageResponse
from pubg_insight.api.notice_routes import require_admin
from pubg_insight.authz.jwt import AuthPrincipal
from pubg_insight.pubg.budget import get_request_budget

logger = logging.getLogger(__name__)

admin_usage_router = APIRouter(prefix="/api/v1/admin/pubg-usage", tags=["admin"])


def _snapshot(budget: Any) -> PubgUsageResponse:
    snapshot = getattr(budget, "usage_snapshot", None)
    if not callable(snapshot):
        return _unavailable(budget)
    try:
        return PubgUsageResponse(available=True, **snapshot())
    except Exception:  # Redis outage: report "unavailable" instead of a 500 on the admin page
        logger.warning("pubg usage snapshot failed", exc_info=True)
        return _unavailable(budget)


def _unavailable(budget: Any) -> PubgUsageResponse:
    limit = int(getattr(budget, "_limit", 1) or 1)
    reserve = int(getattr(budget, "_reserve", 0) or 0)
    return PubgUsageResponse(
        available=False,
        limit_per_minute=limit,
        interactive_reserve=reserve,
        limit_source="configured",
        configured_limit_per_minute=limit,
        window_used=0,
        blocked_seconds=0.0,
    )


@admin_usage_router.get("", response_model=PubgUsageResponse)
def admin_pubg_usage(_admin: Annotated[AuthPrincipal, Depends(require_admin)]) -> PubgUsageResponse:
    return _snapshot(get_request_budget())


@admin_usage_router.put("/limit", response_model=PubgUsageResponse)
def admin_set_pubg_limit(
    request: PubgLimitOverrideRequest,
    admin: Annotated[AuthPrincipal, Depends(require_admin)],
) -> PubgUsageResponse:
    budget = get_request_budget()
    setter = getattr(budget, "set_limit_override", None)
    if not callable(setter):
        raise HTTPException(status_code=409, detail={"code": "USAGE_UNAVAILABLE", "message": "Shared budget unavailable"})
    try:
        setter(request.limit_per_minute)
    except Exception as exc:
        logger.warning("pubg limit override failed", exc_info=True)
        raise HTTPException(status_code=503, detail={"code": "USAGE_UNAVAILABLE", "message": "Shared budget unavailable"}) from exc
    logger.info("pubg limit override set to %s by %s", request.limit_per_minute, admin.sub)
    return _snapshot(budget)
