from __future__ import annotations

import os
from collections.abc import Generator

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from pubg_insight.api.contract import (
    AccountPreferencesResponse,
    DefaultPlayerInfo,
    FavoritePlayerItem,
    FavoritePlayersResponse,
    RecentPlayerSearchesResponse,
    RecentPlayerSearchItem,
    UpdatePreferencesRequest,
)
from pubg_insight.domain.ingestion import PlayerSnapshot
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.services.account import AccountService, PlayerNotFoundError

DEFAULT_DB_URL = "postgresql+psycopg://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight"


@pytest.fixture
def db_session() -> Generator[Session]:
    db_url = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL") or DEFAULT_DB_URL
    engine = create_engine(db_url)
    connection = engine.connect()
    transaction = connection.begin()
    session_factory = sessionmaker(bind=connection, expire_on_commit=False)
    sess = session_factory()

    ingest_repo = IngestionRepository(sess)
    ingest_repo.upsert_player(
        PlayerSnapshot(
            platform="steam",
            account_id="account.player1",
            player_name="PlayerOne",
            match_ids=(),
        )
    )
    ingest_repo.upsert_player(
        PlayerSnapshot(
            platform="steam",
            account_id="account.player2",
            player_name="PlayerTwo",
            match_ids=(),
        )
    )
    sess.flush()

    try:
        yield sess
    finally:
        sess.close()
        transaction.rollback()
        connection.close()
        engine.dispose()


class TestAccountServicePreferences:
    def test_get_preferences_default(self, db_session: Session) -> None:
        service = AccountService(session=db_session)
        prefs = service.get_preferences(auth_subject="user-1")

        assert isinstance(prefs, AccountPreferencesResponse)
        assert prefs.theme_mode == "system"
        assert prefs.default_player is None

    def test_update_preferences_theme_only(self, db_session: Session) -> None:
        service = AccountService(session=db_session)
        updated = service.update_preferences(
            auth_subject="user-1",
            request=UpdatePreferencesRequest(theme_mode="dark", default_player=None),
        )

        assert updated.theme_mode == "dark"
        assert updated.default_player is None

        # Verify persistence
        fetched = service.get_preferences(auth_subject="user-1")
        assert fetched.theme_mode == "dark"
        assert fetched.default_player is None

    def test_update_preferences_with_valid_default_player(self, db_session: Session) -> None:
        service = AccountService(session=db_session)
        updated = service.update_preferences(
            auth_subject="user-1",
            request=UpdatePreferencesRequest(
                theme_mode="light",
                default_player=DefaultPlayerInfo(platform="steam", account_id="account.player1"),
            ),
        )

        assert updated.theme_mode == "light"
        assert updated.default_player is not None
        assert updated.default_player.platform == "steam"
        assert updated.default_player.account_id == "account.player1"
        assert updated.default_player.player_name == "PlayerOne"

    def test_update_preferences_with_nonexistent_default_player_raises_not_found(
        self, db_session: Session
    ) -> None:
        service = AccountService(session=db_session)
        with pytest.raises(PlayerNotFoundError):
            service.update_preferences(
                auth_subject="user-1",
                request=UpdatePreferencesRequest(
                    theme_mode="system",
                    default_player=DefaultPlayerInfo(platform="steam", account_id="account.nonexistent"),
                ),
            )

    def test_clear_default_player(self, db_session: Session) -> None:
        service = AccountService(session=db_session)
        service.update_preferences(
            auth_subject="user-1",
            request=UpdatePreferencesRequest(
                theme_mode="dark",
                default_player=DefaultPlayerInfo(platform="steam", account_id="account.player1"),
            ),
        )
        cleared = service.update_preferences(
            auth_subject="user-1",
            request=UpdatePreferencesRequest(theme_mode="dark", default_player=None),
        )
        assert cleared.default_player is None


class TestAccountServiceFavorites:
    def test_add_and_list_favorite(self, db_session: Session) -> None:
        service = AccountService(session=db_session)
        fav = service.add_favorite(
            auth_subject="user-1",
            platform="steam",
            account_id="account.player1",
        )

        assert isinstance(fav, FavoritePlayerItem)
        assert fav.platform == "steam"
        assert fav.account_id == "account.player1"
        assert fav.player_name == "PlayerOne"

        favorites = service.list_favorites(auth_subject="user-1")
        assert isinstance(favorites, FavoritePlayersResponse)
        assert len(favorites.items) == 1
        assert favorites.items[0].account_id == "account.player1"

    def test_add_favorite_nonexistent_player_raises_not_found(self, db_session: Session) -> None:
        service = AccountService(session=db_session)
        with pytest.raises(PlayerNotFoundError):
            service.add_favorite(
                auth_subject="user-1",
                platform="steam",
                account_id="account.does_not_exist",
            )

    def test_add_favorite_is_idempotent(self, db_session: Session) -> None:
        service = AccountService(session=db_session)
        fav1 = service.add_favorite("user-1", "steam", "account.player1")
        fav2 = service.add_favorite("user-1", "steam", "account.player1")
        assert fav1.account_id == fav2.account_id

        favorites = service.list_favorites("user-1")
        assert len(favorites.items) == 1

    def test_remove_favorite(self, db_session: Session) -> None:
        service = AccountService(session=db_session)
        service.add_favorite("user-1", "steam", "account.player1")
        assert len(service.list_favorites("user-1").items) == 1

        removed = service.remove_favorite("user-1", "steam", "account.player1")
        assert removed is True
        assert len(service.list_favorites("user-1").items) == 0

        # Removing again returns False
        assert service.remove_favorite("user-1", "steam", "account.player1") is False


class TestAccountServiceHistory:
    def test_record_and_list_history(self, db_session: Session) -> None:
        service = AccountService(session=db_session)
        rec = service.record_history(
            auth_subject="user-1",
            platform="steam",
            account_id="account.player1",
        )

        assert isinstance(rec, RecentPlayerSearchItem)
        assert rec.platform == "steam"
        assert rec.account_id == "account.player1"
        assert rec.player_name == "PlayerOne"
        assert rec.search_count == 1

        history = service.list_history(auth_subject="user-1")
        assert isinstance(history, RecentPlayerSearchesResponse)
        assert len(history.items) == 1
        assert history.items[0].account_id == "account.player1"

    def test_record_history_nonexistent_player_raises_not_found(self, db_session: Session) -> None:
        service = AccountService(session=db_session)
        with pytest.raises(PlayerNotFoundError):
            service.record_history(
                auth_subject="user-1",
                platform="steam",
                account_id="account.ghost",
            )

    def test_clear_history(self, db_session: Session) -> None:
        service = AccountService(session=db_session)
        service.record_history("user-1", "steam", "account.player1")
        service.record_history("user-1", "steam", "account.player2")

        count = service.clear_history("user-1")
        assert count == 2
        assert len(service.list_history("user-1").items) == 0


class TestAccountServiceSubjectIsolation:
    def test_user_data_is_isolated(self, db_session: Session) -> None:
        service = AccountService(session=db_session)

        # User A setup
        service.update_preferences(
            "user-a",
            UpdatePreferencesRequest(
                theme_mode="dark",
                default_player=DefaultPlayerInfo(platform="steam", account_id="account.player1"),
            ),
        )
        service.add_favorite("user-a", "steam", "account.player1")
        service.record_history("user-a", "steam", "account.player1")

        # User B queries
        user_b_prefs = service.get_preferences("user-b")
        assert user_b_prefs.theme_mode == "system"
        assert user_b_prefs.default_player is None
        assert len(service.list_favorites("user-b").items) == 0
        assert len(service.list_history("user-b").items) == 0

        # User B cannot delete User A's favorite
        assert service.remove_favorite("user-b", "steam", "account.player1") is False
        assert len(service.list_favorites("user-a").items) == 1

    def test_delete_account_data(self, db_session: Session) -> None:
        service = AccountService(session=db_session)
        service.update_preferences("user-a", UpdatePreferencesRequest(theme_mode="light"))
        service.add_favorite("user-a", "steam", "account.player1")
        service.record_history("user-a", "steam", "account.player1")

        service.delete_account_data("user-a")

        assert service.get_preferences("user-a").theme_mode == "system"
        assert len(service.list_favorites("user-a").items) == 0
        assert len(service.list_history("user-a").items) == 0
