from __future__ import annotations

import os
from collections.abc import Generator
from typing import Annotated, cast

from fastapi import Depends, Header, HTTPException, Request
from sqlalchemy.orm import Session

from pubg_insight.authz.dependencies import require_principal
from pubg_insight.authz.jwks import JwksClient
from pubg_insight.authz.jwt import AuthPrincipal, JwtVerifier
from pubg_insight.pubg.client import PubgClient, PubgClientConfig
from pubg_insight.repositories.database import get_session_factory
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.services.account import AccountService
from pubg_insight.services.comparison import ComparisonService
from pubg_insight.services.map_overview import MapOverviewService
from pubg_insight.services.notices import NoticeService
from pubg_insight.services.patch_notes import PatchNoteService
from pubg_insight.services.product import ProductService
from pubg_insight.services.weapon_ranking import WeaponRankingService
from pubg_insight.serving.response_cache import get_response_cache
from pubg_insight.settings import load_settings


def get_db_session() -> Generator[Session]:
    settings = load_settings()
    if not settings.database_url:
        raise HTTPException(
            status_code=503,
            detail={"code": "VERTICAL_SLICE_NOT_READY", "message": "Database not configured"},
        )
    factory = get_session_factory()
    session = factory()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def get_pubg_client() -> PubgClient:
    settings = load_settings()
    config = PubgClientConfig.from_settings(settings)
    if os.getenv("PUBG_FIXTURE_TRANSPORT") == "true":
        import sys
        from pathlib import Path
        from urllib.parse import parse_qs, unquote

        import httpx

        tests_dir = Path(__file__).resolve().parents[3] / "tests"
        if str(tests_dir) not in sys.path:
            sys.path.insert(0, str(tests_dir))
        from support.pubg_fixture_transport import (  # type: ignore[import-not-found]
            build_fixture_transport,
        )

        base_transport = build_fixture_transport()

        def handler(request: httpx.Request) -> httpx.Response:
            url = request.url
            if url.host == "api.pubg.com" and url.path.endswith("/players"):
                qs = parse_qs(
                    unquote(
                        url.query.decode("utf-8")
                        if isinstance(url.query, bytes)
                        else str(url.query)
                    )
                )
                player_names = qs.get("filter[playerNames]", [])
                if "WiskyNINJA" not in player_names:
                    return httpx.Response(
                        404,
                        json={
                            "errors": [
                                {"title": "Not Found", "detail": "No players found"}
                            ]
                        },
                        headers={"Content-Type": "application/vnd.api+json"},
                    )
            return cast(httpx.Response, base_transport.handle_request(request))

        return PubgClient(config, transport=httpx.MockTransport(handler))
    from pubg_insight.pubg.budget import get_request_budget

    # a visitor is waiting: may use the whole shared budget, waits briefly for a free slot
    return PubgClient(config, budget=get_request_budget(), priority="interactive", budget_wait_seconds=3.0)


def get_product_service(
    request: Request,
    session: Annotated[Session, Depends(get_db_session)],
    pubg_client: Annotated[PubgClient, Depends(get_pubg_client)],
) -> ProductService:
    repository = IngestionRepository(session)
    from redis import Redis

    from pubg_insight.acquisition import has_acquisition_grant
    from pubg_insight.security import AbuseControlUnavailable, resolve_api_client_ip
    from pubg_insight.serving.response_cache import get_response_cache

    allowed = False
    token = request.headers.get("x-pubg-grant", "")
    settings = load_settings()
    if token and settings.redis_url:
        try:
            client_ip = resolve_api_client_ip(request.headers, environment=settings.environment,
                                             client_host=request.client.host if request.client else None)
            with Redis.from_url(settings.redis_url, socket_timeout=2, socket_connect_timeout=2) as store:
                allowed = has_acquisition_grant(store, token, client_ip, request.url.path)
        except AbuseControlUnavailable as exc:
            raise HTTPException(status_code=503, detail={"code": "ABUSE_CONTROL_UNAVAILABLE"}) from exc

    return ProductService(
        repository=repository,
        pubg_client=pubg_client,
        response_cache=get_response_cache(),
        allow_acquisition=allowed,
    )


_jwt_verifier: JwtVerifier | None = None


def get_jwt_verifier() -> JwtVerifier:
    global _jwt_verifier
    if _jwt_verifier is None:
        jwks_url = os.getenv("BETTER_AUTH_JWKS_URL", "http://localhost:3000/api/auth/jwks")
        issuer = os.getenv("BETTER_AUTH_JWT_ISSUER", "http://localhost:3000")
        audience = os.getenv("BETTER_AUTH_JWT_AUDIENCE", "pubg-insight-api")
        jwks_client = JwksClient(jwks_url=jwks_url)
        _jwt_verifier = JwtVerifier(
            jwks_client=jwks_client,
            issuer=issuer,
            audience=audience,
        )
    return _jwt_verifier


def get_current_principal(
    authorization: Annotated[str | None, Header(alias="Authorization")] = None,
) -> AuthPrincipal:
    verifier = get_jwt_verifier()
    principal_dep = require_principal(verifier)
    return principal_dep(authorization)


def get_account_service(
    session: Annotated[Session, Depends(get_db_session)],
) -> AccountService:
    return AccountService(session=session)


def get_comparison_service(
    session: Annotated[Session, Depends(get_db_session)],
) -> ComparisonService:
    return ComparisonService(session=session)


def get_notice_service(
    session: Annotated[Session, Depends(get_db_session)],
) -> NoticeService:
    return NoticeService(session=session)


def get_map_overview_service(
    session: Annotated[Session, Depends(get_db_session)],
) -> MapOverviewService:
    return MapOverviewService(session=session, cache=get_response_cache())


def get_weapon_ranking_service(
    session: Annotated[Session, Depends(get_db_session)],
) -> WeaponRankingService:
    return WeaponRankingService(session=session, cache=get_response_cache())


def get_patch_note_service(
    session: Annotated[Session, Depends(get_db_session)],
) -> PatchNoteService:
    return PatchNoteService(session=session)


