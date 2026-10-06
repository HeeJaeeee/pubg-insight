from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Literal, cast

from sqlalchemy import delete, func, select
from sqlalchemy.engine import CursorResult
from sqlalchemy.orm import Session

from pubg_insight.repositories.models import (
    PlayerModel,
    SavedComparisonItemModel,
    SavedComparisonModel,
)

ComparisonKind = Literal["weapon", "attachment"]


@dataclass(frozen=True)
class SavedComparison:
    comparison_id: str
    auth_subject: str
    title: str
    comparison_kind: ComparisonKind
    platform: str
    account_id: str
    player_name: str | None
    parent_weapon_item_id: str | None
    item_ids: tuple[str, ...]
    created_at: datetime
    updated_at: datetime


class ComparisonRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def count_for_subject(self, auth_subject: str) -> int:
        stmt = select(func.count()).select_from(SavedComparisonModel).where(
            SavedComparisonModel.auth_subject == auth_subject
        )
        return int(self.session.execute(stmt).scalar_one())

    def list_for_subject(
        self, auth_subject: str, limit: int = 20
    ) -> Sequence[SavedComparison]:
        stmt = (
            select(SavedComparisonModel, PlayerModel.player_name)
            .outerjoin(
                PlayerModel,
                (SavedComparisonModel.platform == PlayerModel.platform)
                & (SavedComparisonModel.account_id == PlayerModel.account_id),
            )
            .where(SavedComparisonModel.auth_subject == auth_subject)
            .order_by(SavedComparisonModel.updated_at.desc(), SavedComparisonModel.comparison_id.asc())
            .limit(limit)
        )
        rows = self.session.execute(stmt).all()
        comparison_ids = [row.comparison_id for row, _ in rows]
        item_map = self._item_map(comparison_ids)
        return tuple(
            self._to_value(row, player_name, item_map.get(row.comparison_id, ()))
            for row, player_name in rows
        )

    def create(self, comparison: SavedComparison) -> SavedComparison:
        row = SavedComparisonModel(
            comparison_id=comparison.comparison_id,
            auth_subject=comparison.auth_subject,
            title=comparison.title,
            comparison_kind=comparison.comparison_kind,
            platform=comparison.platform,
            account_id=comparison.account_id,
            parent_weapon_item_id=comparison.parent_weapon_item_id,
            created_at=comparison.created_at,
            updated_at=comparison.updated_at,
        )
        self.session.add(row)
        self.session.flush([row])
        for position, item_id in enumerate(comparison.item_ids):
            self.session.add(
                SavedComparisonItemModel(
                    comparison_id=comparison.comparison_id,
                    position=position,
                    item_id=item_id,
                )
            )
        self.session.flush()
        return comparison

    def rename(
        self, auth_subject: str, comparison_id: str, title: str, *, updated_at: datetime | None = None
    ) -> SavedComparison | None:
        stmt = select(SavedComparisonModel).where(
            SavedComparisonModel.auth_subject == auth_subject,
            SavedComparisonModel.comparison_id == comparison_id,
        )
        row = self.session.execute(stmt).scalar_one_or_none()
        if row is None:
            return None
        if updated_at is None:
            from datetime import UTC

            updated_at = datetime.now(UTC)
        row.title = title
        row.updated_at = updated_at
        self.session.flush()
        return self._load_value(row)

    def delete(self, auth_subject: str, comparison_id: str) -> bool:
        stmt = delete(SavedComparisonModel).where(
            SavedComparisonModel.auth_subject == auth_subject,
            SavedComparisonModel.comparison_id == comparison_id,
        )
        result = self.session.execute(stmt)
        self.session.flush()
        return bool(isinstance(result, CursorResult) and result.rowcount > 0)

    def _load_value(self, row: SavedComparisonModel) -> SavedComparison:
        player_name = self.session.execute(
            select(PlayerModel.player_name).where(
                PlayerModel.platform == row.platform,
                PlayerModel.account_id == row.account_id,
            )
        ).scalar_one_or_none()
        item_ids = self._item_map([row.comparison_id]).get(row.comparison_id, ())
        return self._to_value(row, player_name, item_ids)

    def _item_map(self, comparison_ids: list[str]) -> dict[str, tuple[str, ...]]:
        if not comparison_ids:
            return {}
        stmt = (
            select(SavedComparisonItemModel)
            .where(SavedComparisonItemModel.comparison_id.in_(comparison_ids))
            .order_by(
                SavedComparisonItemModel.comparison_id.asc(),
                SavedComparisonItemModel.position.asc(),
            )
        )
        grouped: dict[str, list[str]] = {}
        for item in self.session.execute(stmt).scalars():
            grouped.setdefault(item.comparison_id, []).append(item.item_id)
        return {comparison_id: tuple(item_ids) for comparison_id, item_ids in grouped.items()}

    @staticmethod
    def _to_value(
        row: SavedComparisonModel,
        player_name: str | None,
        item_ids: tuple[str, ...],
    ) -> SavedComparison:
        return SavedComparison(
            comparison_id=row.comparison_id,
            auth_subject=row.auth_subject,
            title=row.title,
            comparison_kind=cast(ComparisonKind, row.comparison_kind),
            platform=row.platform,
            account_id=row.account_id,
            player_name=player_name,
            parent_weapon_item_id=row.parent_weapon_item_id,
            item_ids=item_ids,
            created_at=row.created_at,
            updated_at=row.updated_at,
        )
