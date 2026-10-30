"""Patch notes: sync from the official source, public reads, administrator review (ADR-0005)."""

from __future__ import annotations

import hashlib
from dataclasses import asdict
from datetime import UTC, datetime, timedelta

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from pubg_insight.api.contract import PatchChangeItem, PatchNoteItem, PatchNotesResponse
from pubg_insight.patchnotes.extract import EXTRACTOR_VERSION, extract
from pubg_insight.patchnotes.source import DiscoveredNote, discover, fetch_note
from pubg_insight.repositories.models import PatchNoteModel

PUBLIC_LIMIT = 20
# only the newest notes are synced; PUBG may still edit a note for about a week after posting
SYNC_LATEST = 6
RECHECK_DAYS = 7


class PatchNoteNotFoundError(LookupError):
    pass


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def _item(m: PatchNoteModel, *, admin: bool) -> PatchNoteItem:
    return PatchNoteItem(
        news_id=m.news_id,
        version=m.version,
        title=m.title,
        source_url=m.source_url,
        published_on=_aware(m.published_on).isoformat(),
        status="published" if m.status == "published" else "review",
        sections=list(m.sections),
        changes=[PatchChangeItem.model_validate(c) for c in m.changes],
        unparsed=list(m.unparsed) if admin else [],
    )


class PatchNoteService:
    def __init__(self, session: Session) -> None:
        self._session = session

    # ------------------------------------------------------------------ reads

    def list_public(self) -> PatchNotesResponse:
        rows = self._session.scalars(
            select(PatchNoteModel)
            .where(PatchNoteModel.status == "published")
            .order_by(PatchNoteModel.published_on.desc())
            .limit(PUBLIC_LIMIT)
        ).all()
        return PatchNotesResponse(items=[_item(m, admin=False) for m in rows])

    def list_all(self) -> PatchNotesResponse:
        rows = self._session.scalars(select(PatchNoteModel).order_by(PatchNoteModel.published_on.desc())).all()
        return PatchNotesResponse(items=[_item(m, admin=True) for m in rows])

    def approve(self, news_id: str, admin_subject: str) -> PatchNoteItem:
        m = self._session.get(PatchNoteModel, news_id)
        if m is None:
            raise PatchNoteNotFoundError(news_id)
        m.status = "published"
        m.reviewed_by = admin_subject
        self._session.flush()
        return _item(m, admin=True)

    # ------------------------------------------------------------------ sync

    def sync(self, client: httpx.Client, now: datetime | None = None) -> dict[str, int]:
        """Fetch new or recently posted notes and (re-)extract when content or extractor changed."""
        current = now or datetime.now(UTC)
        counts = {"seen": 0, "fetched": 0, "stored": 0, "review": 0}
        for note in discover(client)[:SYNC_LATEST]:
            counts["seen"] += 1
            existing = self._session.get(PatchNoteModel, note.news_id)
            fresh = current - note.published_on < timedelta(days=RECHECK_DAYS)
            stale_extractor = existing is not None and existing.extractor_version != EXTRACTOR_VERSION
            if existing is not None and not fresh and not stale_extractor:
                continue
            html = fetch_note(client, note.news_id)
            counts["fetched"] += 1
            if self._store(note, html, existing, current):
                counts["stored"] += 1
            stored = self._session.get(PatchNoteModel, note.news_id)
            if stored is not None and stored.status == "review":
                counts["review"] += 1
        self._session.flush()
        return counts

    def _store(self, note: DiscoveredNote, html: str, existing: PatchNoteModel | None, now: datetime) -> bool:
        digest = hashlib.sha256(html.encode("utf-8")).hexdigest()
        if existing is not None and existing.content_hash == digest and existing.extractor_version == EXTRACTOR_VERSION:
            existing.checked_at = now
            return False
        result = extract(html)
        # an unchanged administrator approval survives only if nothing it approved changed
        changes = [asdict(c) | {"items": list(c.items)} for c in result.changes]
        approved = (
            existing is not None
            and existing.status == "published"
            and existing.reviewed_by is not None
            and existing.changes == changes
            and existing.unparsed == list(result.unparsed)
        )
        status = "published" if (not result.needs_review or approved) else "review"
        m = existing or PatchNoteModel(news_id=note.news_id, fetched_at=now)
        m.version = note.version
        m.title = result.title or f"패치 노트 - 업데이트 {note.version}"
        m.source_url = note.source_url
        m.published_on = note.published_on
        m.status = status
        m.sections = list(result.sections)
        m.changes = changes
        m.unparsed = list(result.unparsed)
        m.content_hash = digest
        m.extractor_version = EXTRACTOR_VERSION
        m.raw_html = html
        m.reviewed_by = existing.reviewed_by if approved and existing is not None else None
        m.fetched_at = now
        m.checked_at = now
        if existing is None:
            self._session.add(m)
        return True
