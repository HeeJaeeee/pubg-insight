from __future__ import annotations

from collections.abc import Awaitable, Callable
from time import perf_counter
from typing import cast

from fastapi import FastAPI, Request, Response, status
from fastapi.openapi.utils import get_openapi
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from redis import Redis
from redis.exceptions import RedisError
from sqlalchemy import create_engine, text
from sqlalchemy.exc import SQLAlchemyError

from pubg_insight.acquisition import HumanVerificationRequired
from pubg_insight.api.account_routes import router as account_router
from pubg_insight.api.comparison_routes import router as comparison_router
from pubg_insight.api.contract import AnalysisProvenance, AttachmentAnalytics, WeaponAnalytics
from pubg_insight.api.maintenance_routes import admin_router as maintenance_admin_router
from pubg_insight.api.maintenance_routes import public_router as maintenance_public_router
from pubg_insight.api.map_routes import router as map_router
from pubg_insight.api.notice_routes import admin_router as notice_admin_router
from pubg_insight.api.notice_routes import principal_is_admin
from pubg_insight.api.notice_routes import public_router as notice_public_router
from pubg_insight.api.patch_note_routes import admin_router as patch_note_admin_router
from pubg_insight.api.patch_note_routes import public_router as patch_note_public_router
from pubg_insight.api.pubg_usage_routes import admin_usage_router
from pubg_insight.api.traffic_routes import admin_traffic_router
from pubg_insight.api.routes import router as product_router
from pubg_insight.api.weapon_routes import router as weapon_router
from pubg_insight.observability import emit_event, new_request_id
from pubg_insight.security import (
    AbuseControlUnavailable,
    ApiAdmissionLimiter,
    RedisAdmissionStore,
    classify_api_request,
    resolve_api_client_ip,
)
from pubg_insight.serving import maintenance
from pubg_insight.services.product import PlayerPrivacyProtectedError
from pubg_insight.settings import Settings, load_settings

app = FastAPI(
    title="PUBG Insight API",
    version="0.0.0",
    description="PUBG detailed record, weapon, attachment, and match analytics API.",
)


@app.exception_handler(HumanVerificationRequired)
async def human_verification_required(request: Request, exc: HumanVerificationRequired) -> JSONResponse:
    return JSONResponse(status_code=428, headers={"Cache-Control": "private, no-store"},
                        content={"detail": {"code": "HUMAN_VERIFICATION_REQUIRED",
                                            "message": "Human verification is required to collect new data"}})


def _admission_limiter_for_request(
    request: Request,
    settings: Settings,
) -> ApiAdmissionLimiter | None:
    injected = getattr(request.app.state, "api_admission_limiter", None)
    if injected is not None:
        return cast(ApiAdmissionLimiter, injected)

    if not settings.redis_url:
        if settings.environment in {"parity", "production"}:
            raise AbuseControlUnavailable("Redis is required for public API abuse control")
        return None

    redis_client = Redis.from_url(
        settings.redis_url,
        socket_connect_timeout=2,
        socket_timeout=2,
    )
    limiter = ApiAdmissionLimiter(cast(RedisAdmissionStore, redis_client))
    request.app.state.api_admission_limiter = limiter
    return limiter


@app.middleware("http")
async def enforce_public_api_admission(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    rule = classify_api_request(request.url.path, request.method)
    if rule is None:
        return await call_next(request)

    settings = load_settings()
    try:
        limiter = _admission_limiter_for_request(request, settings)
        if limiter is None:
            return await call_next(request)
        client_ip = resolve_api_client_ip(
            request.headers,
            environment=settings.environment,
            client_host=request.client.host if request.client is not None else None,
        )
        bucket, limit = rule
        decision = limiter.check(client_ip, bucket, limit)
    except AbuseControlUnavailable:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "detail": {
                    "code": "ABUSE_CONTROL_UNAVAILABLE",
                    "message": "API abuse control is temporarily unavailable",
                }
            },
        )

    if not decision.allowed:
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            headers={"Retry-After": str(decision.retry_after_seconds)},
            content={
                "detail": {
                    "code": "API_RATE_LIMITED",
                    "message": "Too many API requests",
                }
            },
        )

    return await call_next(request)


@app.middleware("http")
async def observe_http_request(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    settings = load_settings()
    request_id = new_request_id()
    started = perf_counter()
    try:
        response = await call_next(request)
    except Exception as exc:
        route = request.scope.get("route")
        endpoint = getattr(route, "path", request.url.path)
        emit_event(
            service="api",
            level="ERROR",
            event="http_request_completed",
            environment=settings.environment,
            request_id=request_id,
            endpoint=endpoint,
            method=request.method,
            status_code=500,
            duration_ms=round((perf_counter() - started) * 1000, 3),
            error_code=type(exc).__name__,
        )
        raise

    route = request.scope.get("route")
    endpoint = getattr(route, "path", request.url.path)
    response.headers["X-Request-ID"] = request_id
    emit_event(
        service="api",
        level="INFO" if response.status_code < 500 else "ERROR",
        event="http_request_completed",
        environment=settings.environment,
        request_id=request_id,
        endpoint=endpoint,
        method=request.method,
        status_code=response.status_code,
        duration_ms=round((perf_counter() - started) * 1000, 3),
    )
    return response


_PUBLIC_PRODUCT_CACHE_CONTROL = "public, max-age=60, stale-while-revalidate=240"
_PUBLIC_PRODUCT_PREFIXES = ("/api/v1/players/", "/api/v1/matches/", "/api/v1/notices")


@app.middleware("http")
async def apply_api_cache_policy(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    """Cache only successful anonymous public-product GETs; keep all other API data private."""

    response = await call_next(request)
    path = request.url.path
    if not path.startswith("/api/v1/"):
        return response

    # refresh status/requests are per-moment answers (cooldown countdown): never cacheable
    is_public_product = path.startswith(_PUBLIC_PRODUCT_PREFIXES) and not path.rstrip("/").endswith("/refresh")
    is_cacheable = (
        request.method == "GET"
        and is_public_product
        and "authorization" not in request.headers
        and 200 <= response.status_code < 300
    )
    response.headers["Cache-Control"] = (
        _PUBLIC_PRODUCT_CACHE_CONTROL if is_cacheable else "no-store"
    )
    return response


_MAINTENANCE_DEFAULT_MESSAGE = "Service maintenance is in progress"


def _bearer_verdict(authorization: str | None) -> str:
    """"none" (no token), "admin", "user" (valid, not an administrator) or "invalid" (present but unverifiable or expired).

    Same verifier and administrator rule as `require_admin`. Telling "invalid" from "user" matters: the browser
    refreshes its short-lived service token only on a 401, never on a 503.
    """
    from pubg_insight.api.dependencies import get_current_principal

    if not authorization:
        return "none"
    try:
        principal = get_current_principal(authorization)
    except Exception:  # noqa: BLE001 - malformed, expired, unknown key or unreachable key set
        return "invalid"
    return "admin" if principal_is_admin(principal) else "user"


@app.middleware("http")
async def maintenance_guard(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    """Outermost gate (ADR 0011): while maintenance is on only administrators may use /api/v1/*.

    Registered last so it runs first; it opens no database session. Health checks and the public status read stay open.
    """
    path = request.url.path
    if not path.startswith("/api/v1/") or (path == "/api/v1/maintenance" and request.method in {"GET", "HEAD"}):
        return await call_next(request)
    state = await run_in_threadpool(maintenance.current_state)
    if state is None or not state.enabled:
        return await call_next(request)
    verdict = await run_in_threadpool(_bearer_verdict, request.headers.get("authorization"))
    if verdict == "admin":
        return await call_next(request)
    if verdict == "invalid":
        return JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            headers={"WWW-Authenticate": "Bearer", "Cache-Control": "no-store"},
            content={"detail": {"code": "INVALID_TOKEN", "message": "The access token is invalid or expired"}},
        )
    remaining = maintenance.seconds_until(state.until)
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        headers={"Retry-After": str(max(30, min(remaining if remaining is not None else 300, 1800))), "Cache-Control": "no-store"},
        content={"detail": {"code": "MAINTENANCE_MODE", "message": state.message or _MAINTENANCE_DEFAULT_MESSAGE, "until": state.until}},
    )


@app.exception_handler(PlayerPrivacyProtectedError)
async def _player_privacy_protected(_request: Request, exc: PlayerPrivacyProtectedError) -> JSONResponse:
    """Every player route shares this answer: the account exists but PUBG hides it (not a 500, not a 404)."""
    return JSONResponse(
        status_code=status.HTTP_403_FORBIDDEN,
        content={"detail": {"code": "PLAYER_PRIVACY_PROTECTED", "message": str(exc)}},
        headers={"Cache-Control": "no-store"},
    )


app.include_router(product_router)
app.include_router(account_router)
app.include_router(comparison_router)
app.include_router(notice_public_router)
app.include_router(notice_admin_router)
app.include_router(admin_usage_router)
app.include_router(admin_traffic_router)
app.include_router(map_router)
app.include_router(weapon_router)
app.include_router(patch_note_public_router)
app.include_router(patch_note_admin_router)
app.include_router(maintenance_public_router)
app.include_router(maintenance_admin_router)


def custom_openapi() -> dict[str, object]:
    """Serve the OpenAPI contract with canonical analytics models registered.

    Phase 1 routes return the explicit not-implemented envelope; the canonical
    analytics schemas are still registered as components so the generated
    frontend type baseline and drift gate exist before real data retrieval.
    This registers schemas only; it never fabricates analytics payloads.
    """

    if app.openapi_schema is None:
        schema = get_openapi(
            title=app.title,
            version=app.version,
            description=app.description,
            routes=app.routes,
        )
        components = schema.setdefault("components", {}).setdefault("schemas", {})
        for model in (AnalysisProvenance, WeaponAnalytics, AttachmentAnalytics):
            definition = model.model_json_schema(ref_template="#/components/schemas/{model}")
            definition.pop("$defs", None)
            components[model.__name__] = definition
        for name in ("WeaponAnalytics", "AttachmentAnalytics"):
            components[name]["properties"]["provenance"] = {
                "$ref": "#/components/schemas/AnalysisProvenance"
            }
        app.openapi_schema = schema
    assert app.openapi_schema is not None
    return app.openapi_schema


app.openapi = custom_openapi  # type: ignore[method-assign]


@app.get("/health/live", tags=["health"])
def health_live() -> dict[str, str]:
    return {"status": "ok", "service": "api"}


def _postgres_ready(database_url: str) -> bool:
    engine = create_engine(database_url, pool_pre_ping=True)
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return True
    except SQLAlchemyError:
        return False
    finally:
        engine.dispose()


def _redis_ready(redis_url: str) -> bool:
    client = Redis.from_url(redis_url, socket_connect_timeout=2, socket_timeout=2)
    try:
        return bool(client.ping())
    except RedisError:
        return False
    finally:
        client.close()


@app.get("/health/ready", tags=["health"])
def health_ready(response: Response) -> dict[str, object]:
    settings = load_settings()
    checks = {
        "postgres": settings.database_url is not None and _postgres_ready(settings.database_url),
        "redis": settings.redis_url is not None and _redis_ready(settings.redis_url),
    }
    ready = all(checks.values())
    if not ready:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return {"status": "ok" if ready else "not_ready", "checks": checks}
