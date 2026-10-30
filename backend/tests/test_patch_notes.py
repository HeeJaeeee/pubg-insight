"""Patch-note sync, publishing gate, admin review and source safety (ADR-0005)."""

from __future__ import annotations

import json
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from pubg_insight.api.app import app
from pubg_insight.api.dependencies import get_current_principal, get_patch_note_service
from pubg_insight.authz.jwt import AuthPrincipal
from pubg_insight.patchnotes.source import PatchNoteSourceError, discover, fetch_note, make_client
from pubg_insight.repositories.models import Base, PatchNoteModel
from pubg_insight.services.patch_notes import PatchNoteService

FIXTURES = Path(__file__).parent / "support" / "patchnotes"
NOW = datetime(2026, 10, 31, tzinfo=UTC)
ADMIN = AuthPrincipal(sub="usr-admin", claims={"sub": "usr-admin", "role": "admin", "twoFactorEnabled": True})
USER = AuthPrincipal(sub="usr-1", claims={"sub": "usr-1", "role": "user", "twoFactorEnabled": True})
AUTH = {"Authorization": "Bearer t"}

# Steam feed: two patch notes, one store post that must be ignored
STEAM = {
    "appnews": {
        "newsitems": [
            {"title": "Patch Notes - Update 43.2", "date": 1793000000, "contents": '[url="https://pubg.com/news/11136"]x[/url]'},
            {"title": "October Store Update 2026", "date": 1792800000, "contents": '[url="https://pubg.com/news/11182"]x[/url]'},
            {"title": "Patch Notes - Update 43.1", "date": 1789000000, "contents": '[url="https://pubg.com/news/11057"]x[/url]'},
            {"title": "Patch Notes - Update 42.3", "date": 1786400000, "contents": '[url="https://pubg.com/news/10885"]x[/url]'},
        ]
    }
}


def transport(pages: dict[str, str], log: list[str] | None = None) -> httpx.MockTransport:
    def handle(request: httpx.Request) -> httpx.Response:
        if log is not None:
            log.append(str(request.url))
        if request.url.host == "api.steampowered.com":
            return httpx.Response(200, json=STEAM)
        news_id = request.url.path.rsplit("/", 1)[-1]
        if request.url.host == "pubg.com" and news_id in pages:
            return httpx.Response(200, text=pages[news_id])
        return httpx.Response(404)

    return httpx.MockTransport(handle)


def fixture_pages() -> dict[str, str]:
    return {n: (FIXTURES / f"{n}.html").read_text(encoding="utf-8") for n in ("11136", "11057", "10885")}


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
    app.dependency_overrides[get_patch_note_service] = lambda: PatchNoteService(session)
    yield TestClient(app)
    app.dependency_overrides.clear()


def synced(session: Session) -> PatchNoteService:
    service = PatchNoteService(session)
    with make_client(transport(fixture_pages())) as http:
        # 43.1/42.3 are older than the recheck window but new to the DB, so all three are fetched
        counts = service.sync(http, now=NOW)
    assert counts == {"seen": 3, "fetched": 3, "stored": 3, "review": 1}
    return service


def test_discovery_keeps_only_patch_note_titles() -> None:
    with make_client(transport({})) as http:
        notes = discover(http)
    assert [(n.news_id, n.version) for n in notes] == [("11136", "43.2"), ("11057", "43.1"), ("10885", "42.3")]
    assert notes[0].source_url == "https://pubg.com/ko/news/11136"


def test_sync_publishes_clean_notes_and_holds_the_rest_for_review(session: Session, client: TestClient) -> None:
    synced(session)
    public = client.get("/api/v1/patch-notes").json()["items"]
    # 42.3 has unstructured weapon lines: hidden until an administrator approves it
    assert [i["version"] for i in public] == ["43.2", "43.1"]
    note_431 = public[1]
    assert note_431["status"] == "published" and len(note_431["changes"]) == 11
    assert note_431["changes"][1] == {
        "group": "LMG 밸런스 조정",
        "items": ["M249", "RPD"],
        "stat": "차량 대상 피해량",
        "before": "1.1배",
        "after": "1.0배",
        "direction": "nerf",
        "source_line": "M249, RPD : 1.1배 → 1.0배",
    }
    assert all(i["unparsed"] == [] for i in public)  # review details are admin-only
    assert "raw_html" not in json.dumps(public)


def test_admin_review_and_approval(session: Session, client: TestClient) -> None:
    synced(session)
    app.dependency_overrides[get_current_principal] = lambda: USER
    assert client.get("/api/v1/admin/patch-notes", headers=AUTH).status_code == 403
    assert client.post("/api/v1/admin/patch-notes/10885/approve", headers=AUTH).status_code == 403

    app.dependency_overrides[get_current_principal] = lambda: ADMIN
    review = [i for i in client.get("/api/v1/admin/patch-notes", headers=AUTH).json()["items"] if i["status"] == "review"]
    assert [i["version"] for i in review] == ["42.3"] and review[0]["unparsed"]
    approved = client.post("/api/v1/admin/patch-notes/10885/approve", headers=AUTH).json()
    assert approved["status"] == "published"
    assert [i["version"] for i in client.get("/api/v1/patch-notes").json()["items"]] == ["43.2", "43.1", "42.3"]
    assert client.post("/api/v1/admin/patch-notes/999/approve", headers=AUTH).status_code == 404


def test_resync_keeps_approval_until_the_note_changes(session: Session) -> None:
    service = synced(session)
    service.approve("10885", "usr-admin")
    pages = fixture_pages()
    log: list[str] = []
    with make_client(transport(pages, log)) as http:
        service.sync(http, now=NOW)
    # only the note inside the recheck window is fetched again; unchanged content keeps approval
    assert [u for u in log if "pubg.com" in u] == ["https://pubg.com/ko/news/11136"]
    assert session.get(PatchNoteModel, "10885").status == "published"  # type: ignore[union-attr]

    # PUBG edits an approved note: it is re-extracted and goes back to review
    pages["10885"] = pages["10885"].replace("수평 반동 최대값 30% 감소", "수평 반동 최대값 35% 감소")
    with make_client(transport(pages)) as http:
        service.sync(http, now=datetime(2026, 8, 12, tzinfo=UTC))
    note = session.get(PatchNoteModel, "10885")
    assert note is not None and note.status == "review" and note.reviewed_by is None


def test_source_refuses_other_hosts_redirects_and_bad_ids() -> None:
    def redirect(request: httpx.Request) -> httpx.Response:
        return httpx.Response(302, headers={"Location": "https://evil.example/x"})

    with make_client(httpx.MockTransport(redirect)) as http:
        with pytest.raises(PatchNoteSourceError):
            fetch_note(http, "11136")
        with pytest.raises(PatchNoteSourceError):
            fetch_note(http, "../admin")
