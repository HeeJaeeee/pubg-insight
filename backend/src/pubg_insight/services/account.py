from __future__ import annotations

from typing import cast

from sqlalchemy import select
from sqlalchemy.orm import Session

from pubg_insight.api.contract import (
    AccountPreferencesResponse,
    DefaultPlayerInfo,
    FavoritePlayerItem,
    FavoritePlayersResponse,
    RecentPlayerSearchesResponse,
    RecentPlayerSearchItem,
    ThemeModeLiteral,
    UpdatePreferencesRequest,
)
from pubg_insight.repositories.account import (
    AccountPreferencesUpdate,
    AccountRepository,
)
from pubg_insight.repositories.models import PlayerModel


class PlayerNotFoundError(Exception):
    """Raised when an operation references a PUBG player that is not found in the local repository."""


class AccountService:
    def __init__(self, session: Session) -> None:
        self.session = session
        self.repository = AccountRepository(session)

    def _verify_player_exists(self, platform: str, account_id: str) -> str | None:
        stmt = select(PlayerModel.player_name).where(
            PlayerModel.platform == platform, PlayerModel.account_id == account_id
        )
        result = self.session.execute(stmt).scalar_one_or_none()
        if result is None:
            raise PlayerNotFoundError(f"Player {platform}/{account_id} not found")
        return result

    def get_preferences(self, auth_subject: str) -> AccountPreferencesResponse:
        repo_prefs = self.repository.get_preferences(auth_subject)
        default_player: DefaultPlayerInfo | None = None
        if repo_prefs.default_platform and repo_prefs.default_account_id:
            stmt = select(PlayerModel.player_name).where(
                PlayerModel.platform == repo_prefs.default_platform,
                PlayerModel.account_id == repo_prefs.default_account_id,
            )
            player_name = self.session.execute(stmt).scalar_one_or_none()
            default_player = DefaultPlayerInfo(
                platform=repo_prefs.default_platform,
                account_id=repo_prefs.default_account_id,
                player_name=player_name,
            )
        return AccountPreferencesResponse(
            theme_mode=cast(ThemeModeLiteral, repo_prefs.theme_mode),
            default_player=default_player,
        )

    def update_preferences(
        self, auth_subject: str, request: UpdatePreferencesRequest
    ) -> AccountPreferencesResponse:
        default_platform: str | None = None
        default_account_id: str | None = None
        player_name: str | None = None

        if request.default_player is not None:
            player_name = self._verify_player_exists(
                request.default_player.platform, request.default_player.account_id
            )
            default_platform = request.default_player.platform
            default_account_id = request.default_player.account_id

        update = AccountPreferencesUpdate(
            theme_mode=request.theme_mode,
            default_platform=default_platform,
            default_account_id=default_account_id,
        )
        repo_prefs = self.repository.update_preferences(auth_subject, update)

        default_player_info: DefaultPlayerInfo | None = None
        if repo_prefs.default_platform and repo_prefs.default_account_id:
            default_player_info = DefaultPlayerInfo(
                platform=repo_prefs.default_platform,
                account_id=repo_prefs.default_account_id,
                player_name=player_name,
            )

        return AccountPreferencesResponse(
            theme_mode=cast(ThemeModeLiteral, repo_prefs.theme_mode),
            default_player=default_player_info,
        )

    def list_favorites(self, auth_subject: str) -> FavoritePlayersResponse:
        favorites = self.repository.list_favorites(auth_subject)
        items = [
            FavoritePlayerItem(
                platform=fav.platform,
                account_id=fav.account_id,
                player_name=fav.player_name,
                created_at=fav.created_at.isoformat() if fav.created_at else None,
            )
            for fav in favorites
        ]
        return FavoritePlayersResponse(items=items)

    def add_favorite(
        self, auth_subject: str, platform: str, account_id: str
    ) -> FavoritePlayerItem:
        self._verify_player_exists(platform, account_id)
        fav = self.repository.add_favorite(auth_subject, platform, account_id)
        return FavoritePlayerItem(
            platform=fav.platform,
            account_id=fav.account_id,
            player_name=fav.player_name,
            created_at=fav.created_at.isoformat() if fav.created_at else None,
        )

    def remove_favorite(self, auth_subject: str, platform: str, account_id: str) -> bool:
        return self.repository.remove_favorite(auth_subject, platform, account_id)

    def list_history(
        self, auth_subject: str, limit: int = 20
    ) -> RecentPlayerSearchesResponse:
        history = self.repository.list_history(auth_subject, limit=limit)
        items = [
            RecentPlayerSearchItem(
                platform=rec.platform,
                account_id=rec.account_id,
                player_name=rec.player_name,
                last_searched_at=rec.last_searched_at.isoformat() if rec.last_searched_at else None,
                search_count=rec.search_count,
            )
            for rec in history
        ]
        return RecentPlayerSearchesResponse(items=items)

    def record_history(
        self, auth_subject: str, platform: str, account_id: str
    ) -> RecentPlayerSearchItem:
        self._verify_player_exists(platform, account_id)
        rec = self.repository.record_history(auth_subject, platform, account_id)
        return RecentPlayerSearchItem(
            platform=rec.platform,
            account_id=rec.account_id,
            player_name=rec.player_name,
            last_searched_at=rec.last_searched_at.isoformat() if rec.last_searched_at else None,
            search_count=rec.search_count,
        )

    def clear_history(self, auth_subject: str) -> int:
        return self.repository.clear_history(auth_subject)

    def delete_account_data(self, auth_subject: str) -> None:
        self.repository.delete_subject_data(auth_subject)
