"""Round 12: site notices — public list, admin-only writes (role + 2FA claims), drafts hidden."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from pubg_insight.api.app import app
from pubg_insight.api.dependencies import get_current_principal, get_notice_service
from pubg_insight.authz.jwt import AuthPrincipal
from pubg_insight.repositories.models import Base
from pubg_insight.services.notices import NoticeService

ADMIN = AuthPrincipal(sub="usr-admin", claims={"sub": "usr-admin", "role": "admin", "twoFactorEnabled": True})
ADMIN_NO_2FA = AuthPrincipal(sub="usr-a2", claims={"sub": "usr-a2", "role": "admin", "twoFactorEnabled": False})
USER = AuthPrincipal(sub="usr-1", claims={"sub": "usr-1", "role": "user", "twoFactorEnabled": True})
AUTH = {"Authorization": "Bearer t"}


@pytest.fixture
def session() -> Iterator[Session]:
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    conn = engine.connect()
    conn.execute(text("ATTACH DATABASE '' AS app"))
    conn.commit()
    Base.metadata.create_all(conn)
    s = sessionmaker(bind=conn, expire_on_commit=False)()
    yield s
    s.close()
    conn.close()
    engine.dispose()


@pytest.fixture
def client(session: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_notice_service] = lambda: NoticeService(session)
    yield TestClient(app)
    app.dependency_overrides.clear()


def as_(principal: AuthPrincipal) -> None:
    app.dependency_overrides[get_current_principal] = lambda: principal


def test_only_admins_with_two_factor_can_write(client: TestClient) -> None:
    body = {"title": "점검 안내", "body": "내용", "pinned": False, "published": True}
    app.dependency_overrides.pop(get_current_principal, None)
    assert client.post("/api/v1/admin/notices", json=body).status_code == 401
    for p in (USER, ADMIN_NO_2FA):
        as_(p)
        r = client.post("/api/v1/admin/notices", json=body, headers=AUTH)
        assert r.status_code == 403 and r.json()["detail"]["code"] == "ADMIN_REQUIRED"
        assert client.get("/api/v1/admin/notices", headers=AUTH).status_code == 403
    as_(ADMIN)
    assert client.post("/api/v1/admin/notices", json=body, headers=AUTH).status_code == 200


def test_drafts_stay_private_and_pinned_come_first(client: TestClient) -> None:
    as_(ADMIN)
    older = client.post("/api/v1/admin/notices", json={"title": "첫 공지", "body": "a", "published": True}, headers=AUTH).json()
    draft = client.post("/api/v1/admin/notices", json={"title": "초안", "body": "b", "published": False}, headers=AUTH).json()
    pinned = client.post("/api/v1/admin/notices", json={"title": "고정", "body": "c", "pinned": True, "published": True}, headers=AUTH).json()

    public = client.get("/api/v1/notices").json()["items"]
    assert [n["title"] for n in public] == ["고정", "첫 공지"]
    assert draft["published"] is False and draft["published_at"] is None
    assert len(client.get("/api/v1/admin/notices", headers=AUTH).json()["items"]) == 3

    # publish the draft, unpublish the pinned one, then delete the first
    r = client.patch(f"/api/v1/admin/notices/{draft['notice_id']}", json={"title": "초안", "body": "b2", "published": True}, headers=AUTH)
    assert r.status_code == 200 and r.json()["published_at"]
    client.patch(f"/api/v1/admin/notices/{pinned['notice_id']}", json={"title": "고정", "body": "c", "pinned": True, "published": False}, headers=AUTH)
    assert client.delete(f"/api/v1/admin/notices/{older['notice_id']}", headers=AUTH).json() == {"status": "deleted", "count": None}
    assert [n["title"] for n in client.get("/api/v1/notices").json()["items"]] == ["초안"]
    assert client.delete(f"/api/v1/admin/notices/{older['notice_id']}", headers=AUTH).status_code == 404


def test_input_is_validated(client: TestClient) -> None:
    as_(ADMIN)
    assert client.post("/api/v1/admin/notices", json={"title": "", "body": "x"}, headers=AUTH).status_code == 422
    assert client.post("/api/v1/admin/notices", json={"title": "t", "body": "x" * 10001}, headers=AUTH).status_code == 422
    assert client.post("/api/v1/admin/notices", json={"title": "t", "body": "x", "author": "me"}, headers=AUTH).status_code == 422


def test_public_list_is_cacheable_admin_list_is_not(client: TestClient) -> None:
    assert client.get("/api/v1/notices").headers["cache-control"].startswith("public")
    as_(ADMIN)
    assert client.get("/api/v1/admin/notices", headers=AUTH).headers["cache-control"] == "no-store"


def test_migration_is_additive_app_schema_only() -> None:
    source = (Path(__file__).resolve().parents[1] / "alembic" / "versions" / "20260929_0008_notices.py").read_text(encoding="utf-8")
    assert 'down_revision: str | None = "20260928_0007"' in source
    assert 'schema="app"' in source and 'schema="auth"' not in source and "auth." not in source
