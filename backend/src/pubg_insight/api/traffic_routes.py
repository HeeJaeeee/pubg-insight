"""Administrator view of site traffic (the Cloudflare Traffic tab replacement, ADR 0012).

A host timer (infra/ops/pubg-traffic.timer) stores the summary JSON under ``traffic:summary`` in
Redis; this router only reads, validates and flags it as stale. Same gate as the usage panel:
Better Auth JWT with role=admin and two-factor enabled.
"""

from __future__ import annotations

import json
import logging
import time
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import ValidationError

from pubg_insight.api.contract import TrafficSummaryResponse
from pubg_insight.api.notice_routes import require_admin
from pubg_insight.authz.jwt import AuthPrincipal
from pubg_insight.jobs.queue import get_redis_client

logger = logging.getLogger(__name__)

TRAFFIC_KEY = "traffic:summary"
STALE_AFTER_SECONDS = 900
MAX_PAYLOAD_BYTES = 256 * 1024

admin_traffic_router = APIRouter(prefix="/api/v1/admin/traffic", tags=["admin"])


def read_traffic_summary(client: Any, now: float) -> TrafficSummaryResponse:
    """The stored summary, or ``available=False`` for anything missing, oversized, broken or unreachable."""
    try:
        raw = client.get(TRAFFIC_KEY)
        if raw is None or len(raw) > MAX_PAYLOAD_BYTES:
            return TrafficSummaryResponse(available=False)
        data = json.loads(raw)
        summary = TrafficSummaryResponse(available=True, **data)
    except (ValueError, TypeError, ValidationError):
        logger.warning("stored traffic summary is invalid", exc_info=True)
        return TrafficSummaryResponse(available=False)
    except Exception:  # Redis outage: the admin page shows "no data" instead of a 500
        logger.warning("traffic summary read failed", exc_info=True)
        return TrafficSummaryResponse(available=False)
    summary.stale = summary.generated_at is None or now - summary.generated_at > STALE_AFTER_SECONDS
    return summary


@admin_traffic_router.get("", response_model=TrafficSummaryResponse)
def admin_traffic(_admin: Annotated[AuthPrincipal, Depends(require_admin)]) -> TrafficSummaryResponse:
    return read_traffic_summary(get_redis_client(), time.time())
