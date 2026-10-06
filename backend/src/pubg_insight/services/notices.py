"""Site notices (공지사항): public reads, admin-only writes (role checked at the route layer)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from pubg_insight.api.contract import NoticeItem, NoticesResponse, NoticeWriteRequest
from pubg_insight.repositories.models import NoticeModel

PUBLIC_LIMIT = 20


class NoticeNotFoundError(LookupError):
    pass


def _item(m: NoticeModel) -> NoticeItem:
    def iso(v: datetime | None) -> str | None:
        if v is None:
            return None
        return (v if v.tzinfo else v.replace(tzinfo=UTC)).isoformat()

    return NoticeItem(
        notice_id=m.notice_id,
        title=m.title,
        body=m.body,
        pinned=m.pinned,
        published=m.published_at is not None,
        published_at=iso(m.published_at),
        created_at=iso(m.created_at) or "",
        updated_at=iso(m.updated_at) or "",
    )


class NoticeService:
    def __init__(self, session: Session) -> None:
        self._session = session

    def list_public(self) -> NoticesResponse:
        rows = self._session.scalars(
            select(NoticeModel)
            .where(NoticeModel.published_at.is_not(None))
            .order_by(NoticeModel.pinned.desc(), NoticeModel.published_at.desc())
            .limit(PUBLIC_LIMIT)
        ).all()
        return NoticesResponse(items=[_item(m) for m in rows])

    def list_all(self) -> NoticesResponse:
        rows = self._session.scalars(
            select(NoticeModel).order_by(NoticeModel.pinned.desc(), NoticeModel.updated_at.desc())
        ).all()
        return NoticesResponse(items=[_item(m) for m in rows])

    def create(self, author_subject: str, request: NoticeWriteRequest) -> NoticeItem:
        now = datetime.now(UTC)
        m = NoticeModel(
            notice_id=str(uuid.uuid4()),
            title=request.title.strip(),
            body=request.body.strip(),
            pinned=request.pinned,
            published_at=now if request.published else None,
            author_subject=author_subject,
            created_at=now,
            updated_at=now,
        )
        self._session.add(m)
        self._session.flush()
        return _item(m)

    def update(self, notice_id: str, request: NoticeWriteRequest) -> NoticeItem:
        m = self._session.get(NoticeModel, notice_id)
        if m is None:
            raise NoticeNotFoundError(notice_id)
        now = datetime.now(UTC)
        m.title = request.title.strip()
        m.body = request.body.strip()
        m.pinned = request.pinned
        if request.published and m.published_at is None:
            m.published_at = now
        elif not request.published:
            m.published_at = None
        m.updated_at = now
        self._session.flush()
        return _item(m)

    def delete(self, notice_id: str) -> None:
        m = self._session.get(NoticeModel, notice_id)
        if m is None:
            raise NoticeNotFoundError(notice_id)
        self._session.delete(m)
        self._session.flush()
