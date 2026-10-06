from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal

from sqlalchemy import delete, select
from sqlalchemy.engine import CursorResult
from sqlalchemy.orm import Session

from pubg_insight.repositories.models import (
    AccountPreferenceModel,
    PlayerFavoriteModel,
    PlayerModel,
    RecentPlayerSearchModel,
    SavedComparisonModel,
)

ThemeMode = Literal["system", "light", "dark"]


@dataclass(frozen=True)
class AccountPreferences:
    auth_subject: str
    theme_mode: str = "system"
    default_platform: str | None = None
    default_account_id: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


@dataclass(frozen=True)
class AccountPreferencesUpdate:
    theme_mode: str = "system"
    default_platform: str | None = None
    default_account_id: str | None = None


@dataclass(frozen=True)
class FavoritePlayer:
    auth_subject: str
    platform: str
    account_id: str
    player_name: str | None = None
    created_at: datetime | None = None


@dataclass(frozen=True)
class RecentPlayerSearch:
    auth_subject: str
    platform: str
    account_id: str
    player_name: str | None = None
    last_searched_at: datetime | None = None
    search_count: int = 1


class AccountRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def get_preferences(self, auth_subject: str) -> AccountPreferences:
        stmt = select(AccountPreferenceModel).where(AccountPreferenceModel.auth_subject == auth_subject)
        row = self.session.execute(stmt).scalar_one_or_none()
        if row is None:
            return AccountPreferences(auth_subject=auth_subject)
        return AccountPreferences(
            auth_subject=row.auth_subject,
            theme_mode=row.theme_mode,
            default_platform=row.default_platform,
            default_account_id=row.default_account_id,
            created_at=row.created_at,
            updated_at=row.updated_at,
        )

    def update_preferences(
        self, auth_subject: str, update: AccountPreferencesUpdate
    ) -> AccountPreferences:
        if update.theme_mode not in ("system", "light", "dark"):
            raise ValueError(f"Invalid theme_mode: {update.theme_mode}")

        stmt = select(AccountPreferenceModel).where(AccountPreferenceModel.auth_subject == auth_subject)
        row = self.session.execute(stmt).scalar_one_or_none()
        now = datetime.now(UTC)

        if row is None:
            row = AccountPreferenceModel(
                auth_subject=auth_subject,
                theme_mode=update.theme_mode,
                default_platform=update.default_platform,
                default_account_id=update.default_account_id,
                created_at=now,
                updated_at=now,
            )
            self.session.add(row)
        else:
            row.theme_mode = update.theme_mode
            row.default_platform = update.default_platform
            row.default_account_id = update.default_account_id
            row.updated_at = now

        self.session.flush()
        return AccountPreferences(
            auth_subject=row.auth_subject,
            theme_mode=row.theme_mode,
            default_platform=row.default_platform,
            default_account_id=row.default_account_id,
            created_at=row.created_at,
            updated_at=row.updated_at,
        )

    def list_favorites(self, auth_subject: str) -> Sequence[FavoritePlayer]:
        stmt = (
            select(PlayerFavoriteModel, PlayerModel.player_name)
            .outerjoin(
                PlayerModel,
                (PlayerFavoriteModel.platform == PlayerModel.platform)
                & (PlayerFavoriteModel.account_id == PlayerModel.account_id),
            )
            .where(PlayerFavoriteModel.auth_subject == auth_subject)
            .order_by(PlayerFavoriteModel.created_at.asc())
        )
        rows = self.session.execute(stmt).all()
        return tuple(
            FavoritePlayer(
                auth_subject=fav.auth_subject,
                platform=fav.platform,
                account_id=fav.account_id,
                player_name=player_name,
                created_at=fav.created_at,
            )
            for fav, player_name in rows
        )

    def add_favorite(
        self, auth_subject: str, platform: str, account_id: str
    ) -> FavoritePlayer:
        stmt = select(PlayerFavoriteModel).where(
            PlayerFavoriteModel.auth_subject == auth_subject,
            PlayerFavoriteModel.platform == platform,
            PlayerFavoriteModel.account_id == account_id,
        )
        row = self.session.execute(stmt).scalar_one_or_none()
        if row is not None:
            # Already exists
            player_stmt = select(PlayerModel.player_name).where(
                PlayerModel.platform == platform, PlayerModel.account_id == account_id
            )
            player_name = self.session.execute(player_stmt).scalar_one_or_none()
            return FavoritePlayer(
                auth_subject=row.auth_subject,
                platform=row.platform,
                account_id=row.account_id,
                player_name=player_name,
                created_at=row.created_at,
            )

        now = datetime.now(UTC)
        row = PlayerFavoriteModel(
            auth_subject=auth_subject,
            platform=platform,
            account_id=account_id,
            created_at=now,
        )
        self.session.add(row)
        self.session.flush()

        player_stmt = select(PlayerModel.player_name).where(
            PlayerModel.platform == platform, PlayerModel.account_id == account_id
        )
        player_name = self.session.execute(player_stmt).scalar_one_or_none()

        return FavoritePlayer(
            auth_subject=row.auth_subject,
            platform=row.platform,
            account_id=row.account_id,
            player_name=player_name,
            created_at=row.created_at,
        )

    def remove_favorite(
        self, auth_subject: str, platform: str, account_id: str
    ) -> bool:
        stmt = delete(PlayerFavoriteModel).where(
            PlayerFavoriteModel.auth_subject == auth_subject,
            PlayerFavoriteModel.platform == platform,
            PlayerFavoriteModel.account_id == account_id,
        )
        result = self.session.execute(stmt)
        self.session.flush()
        return bool(isinstance(result, CursorResult) and result.rowcount > 0)

    def list_history(
        self, auth_subject: str, limit: int = 20
    ) -> Sequence[RecentPlayerSearch]:
        stmt = (
            select(RecentPlayerSearchModel, PlayerModel.player_name)
            .outerjoin(
                PlayerModel,
                (RecentPlayerSearchModel.platform == PlayerModel.platform)
                & (RecentPlayerSearchModel.account_id == PlayerModel.account_id),
            )
            .where(RecentPlayerSearchModel.auth_subject == auth_subject)
            .order_by(RecentPlayerSearchModel.last_searched_at.desc())
            .limit(limit)
        )
        rows = self.session.execute(stmt).all()
        return tuple(
            RecentPlayerSearch(
                auth_subject=rec.auth_subject,
                platform=rec.platform,
                account_id=rec.account_id,
                player_name=player_name,
                last_searched_at=rec.last_searched_at,
                search_count=rec.search_count,
            )
            for rec, player_name in rows
        )

    def record_history(
        self, auth_subject: str, platform: str, account_id: str
    ) -> RecentPlayerSearch:
        now = datetime.now(UTC)
        stmt = select(RecentPlayerSearchModel).where(
            RecentPlayerSearchModel.auth_subject == auth_subject,
            RecentPlayerSearchModel.platform == platform,
            RecentPlayerSearchModel.account_id == account_id,
        )
        row = self.session.execute(stmt).scalar_one_or_none()

        if row is not None:
            row.search_count += 1
            row.last_searched_at = now
        else:
            row = RecentPlayerSearchModel(
                auth_subject=auth_subject,
                platform=platform,
                account_id=account_id,
                last_searched_at=now,
                search_count=1,
            )
            self.session.add(row)

        self.session.flush()

        # Prune older records beyond the 20 most recent
        subq = (
            select(RecentPlayerSearchModel.platform, RecentPlayerSearchModel.account_id)
            .where(RecentPlayerSearchModel.auth_subject == auth_subject)
            .order_by(RecentPlayerSearchModel.last_searched_at.desc())
            .offset(20)
        )
        stale_entries = self.session.execute(subq).all()
        for p, a in stale_entries:
            self.session.execute(
                delete(RecentPlayerSearchModel).where(
                    RecentPlayerSearchModel.auth_subject == auth_subject,
                    RecentPlayerSearchModel.platform == p,
                    RecentPlayerSearchModel.account_id == a,
                )
            )
        if stale_entries:
            self.session.flush()

        player_stmt = select(PlayerModel.player_name).where(
            PlayerModel.platform == platform, PlayerModel.account_id == account_id
        )
        player_name = self.session.execute(player_stmt).scalar_one_or_none()

        return RecentPlayerSearch(
            auth_subject=row.auth_subject,
            platform=row.platform,
            account_id=row.account_id,
            player_name=player_name,
            last_searched_at=row.last_searched_at,
            search_count=row.search_count,
        )

    def clear_history(self, auth_subject: str) -> int:
        stmt = delete(RecentPlayerSearchModel).where(
            RecentPlayerSearchModel.auth_subject == auth_subject
        )
        result = self.session.execute(stmt)
        self.session.flush()
        return int(result.rowcount) if isinstance(result, CursorResult) else 0

    def delete_subject_data(self, auth_subject: str) -> None:
        self.session.execute(
            delete(SavedComparisonModel).where(
                SavedComparisonModel.auth_subject == auth_subject
            )
        )
        self.session.execute(
            delete(RecentPlayerSearchModel).where(
                RecentPlayerSearchModel.auth_subject == auth_subject
            )
        )
        self.session.execute(
            delete(PlayerFavoriteModel).where(
                PlayerFavoriteModel.auth_subject == auth_subject
            )
        )
        self.session.execute(
            delete(AccountPreferenceModel).where(
                AccountPreferenceModel.auth_subject == auth_subject
            )
        )
        self.session.flush()
