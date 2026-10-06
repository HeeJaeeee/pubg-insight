from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from pubg_insight.api.contract import (
    CreateSavedComparisonRequest,
    SavedComparisonItem,
    SavedComparisonsResponse,
    UpdateSavedComparisonRequest,
)
from pubg_insight.repositories.comparison import (
    ComparisonRepository,
    SavedComparison,
)
from pubg_insight.repositories.models import PlayerModel


class InvalidComparisonError(Exception):
    """Raised when a saved-comparison recipe violates the frozen Phase 7 model."""


class ComparisonLimitReachedError(Exception):
    """Raised when an owner already has the maximum 20 saved comparisons."""


class SavedComparisonNotFoundError(Exception):
    """Raised for both absent and other-owner saved comparison IDs."""


class ComparisonService:
    MAX_SAVED_COMPARISONS = 20

    def __init__(self, session: Session) -> None:
        self.session = session
        self.repository = ComparisonRepository(session)

    def list(self, auth_subject: str) -> SavedComparisonsResponse:
        return SavedComparisonsResponse(
            items=[self._to_item(value) for value in self.repository.list_for_subject(auth_subject)]
        )

    def create(
        self,
        auth_subject: str,
        request: CreateSavedComparisonRequest,
    ) -> SavedComparisonItem:
        if self.repository.count_for_subject(auth_subject) >= self.MAX_SAVED_COMPARISONS:
            raise ComparisonLimitReachedError(
                f"At most {self.MAX_SAVED_COMPARISONS} comparisons may be saved"
            )

        title = request.title.strip()
        if not title:
            raise InvalidComparisonError("title must not be blank")

        item_ids = tuple(request.item_ids)
        if len(set(item_ids)) != len(item_ids):
            raise InvalidComparisonError("comparison operands must be unique")
        if any(not item_id.strip() or len(item_id) > 64 for item_id in item_ids):
            raise InvalidComparisonError("comparison operand IDs must be non-empty and at most 64 chars")

        if request.comparison_kind == "weapon":
            if request.parent_weapon_item_id is not None:
                raise InvalidComparisonError("weapon comparisons may not have a parent weapon")
        elif request.parent_weapon_item_id is None:
            raise InvalidComparisonError("attachment comparisons require a parent weapon")

        player_name = self.session.execute(
            select(PlayerModel.player_name).where(
                PlayerModel.platform == request.platform,
                PlayerModel.account_id == request.account_id,
            )
        ).scalar_one_or_none()
        if player_name is None:
            raise InvalidComparisonError("saved comparison player does not exist")

        now = datetime.now(UTC)
        value = SavedComparison(
            comparison_id=str(uuid4()),
            auth_subject=auth_subject,
            title=title,
            comparison_kind=request.comparison_kind,
            platform=request.platform,
            account_id=request.account_id,
            player_name=player_name,
            parent_weapon_item_id=request.parent_weapon_item_id,
            item_ids=item_ids,
            created_at=now,
            updated_at=now,
        )
        return self._to_item(self.repository.create(value))

    def rename(
        self,
        auth_subject: str,
        comparison_id: str,
        request: UpdateSavedComparisonRequest,
    ) -> SavedComparisonItem:
        title = request.title.strip()
        if not title:
            raise InvalidComparisonError("title must not be blank")
        renamed = self.repository.rename(auth_subject, comparison_id, title)
        if renamed is None:
            raise SavedComparisonNotFoundError("saved comparison not found")
        return self._to_item(renamed)

    def delete(self, auth_subject: str, comparison_id: str) -> None:
        if not self.repository.delete(auth_subject, comparison_id):
            raise SavedComparisonNotFoundError("saved comparison not found")

    @staticmethod
    def _to_item(value: SavedComparison) -> SavedComparisonItem:
        return SavedComparisonItem(
            comparison_id=value.comparison_id,
            title=value.title,
            comparison_kind=value.comparison_kind,
            platform=value.platform,
            account_id=value.account_id,
            player_name=value.player_name,
            parent_weapon_item_id=value.parent_weapon_item_id,
            item_ids=list(value.item_ids),
            created_at=value.created_at.isoformat(),
            updated_at=value.updated_at.isoformat(),
        )
