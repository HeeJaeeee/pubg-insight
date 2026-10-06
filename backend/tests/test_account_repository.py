from __future__ import annotations

import os
from collections.abc import Generator

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from pubg_insight.domain.ingestion import PlayerSnapshot
from pubg_insight.repositories.account import (
    AccountPreferences,
    AccountPreferencesUpdate,
    AccountRepository,
    FavoritePlayer,
)
from pubg_insight.repositories.ingestion import IngestionRepository

DEFAULT_DB_URL = "postgresql+psycopg://pubg_insight:change-me-local-only@127.0.0.1:55432/pubg_insight"


@pytest.fixture
def session() -> Generator[Session]:
    db_url = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL") or DEFAULT_DB_URL
    engine = create_engine(db_url)
    connection = engine.connect()
    transaction = connection.begin()
    session_factory = sessionmaker(bind=connection, expire_on_commit=False)
    sess = session_factory()
    try:
        yield sess
    finally:
        sess.close()
        transaction.rollback()
        connection.close()
        engine.dispose()


@pytest.fixture
def repo(session: Session) -> AccountRepository:
    return AccountRepository(session)


@pytest.fixture
def seed_player(session: Session) -> str:
    """Helper to seed a valid player row in app.players to satisfy FK constraints."""
    ingest_repo = IngestionRepository(session)
    account_id = "account.repo_test_0001"
    ingest_repo.upsert_player(
        PlayerSnapshot(
            platform="steam",
            account_id=account_id,
            player_name="TargetPlayer",
            match_ids=(),
        )
    )
    session.flush()
    return account_id


def test_get_preferences_returns_defaults_when_empty(repo: AccountRepository) -> None:
    prefs = repo.get_preferences("subject-empty")
    assert isinstance(prefs, AccountPreferences)
    assert prefs.auth_subject == "subject-empty"
    assert prefs.theme_mode == "system"
    assert prefs.default_platform is None
    assert prefs.default_account_id is None


def test_update_preferences_persists_and_isolates(
    repo: AccountRepository, seed_player: str
) -> None:
    update = AccountPreferencesUpdate(
        theme_mode="dark",
        default_platform="steam",
        default_account_id=seed_player,
    )
    saved = repo.update_preferences("subject-a", update)
    assert saved.auth_subject == "subject-a"
    assert saved.theme_mode == "dark"
    assert saved.default_platform == "steam"
    assert saved.default_account_id == seed_player

    loaded_a = repo.get_preferences("subject-a")
    assert loaded_a.theme_mode == "dark"
    assert loaded_a.default_account_id == seed_player

    # Subject B remains default
    loaded_b = repo.get_preferences("subject-b")
    assert loaded_b.theme_mode == "system"
    assert loaded_b.default_account_id is None


def test_favorites_crud_and_subject_isolation(
    repo: AccountRepository, seed_player: str
) -> None:
    # Initially empty
    assert repo.list_favorites("user-a") == ()
    assert repo.list_favorites("user-b") == ()

    # Add favorite
    fav = repo.add_favorite("user-a", "steam", seed_player)
    assert isinstance(fav, FavoritePlayer)
    assert fav.auth_subject == "user-a"
    assert fav.platform == "steam"
    assert fav.account_id == seed_player

    # User A has 1 favorite, User B has 0
    favs_a = repo.list_favorites("user-a")
    assert len(favs_a) == 1
    assert favs_a[0].account_id == seed_player
    assert repo.list_favorites("user-b") == ()

    # Idempotent add
    fav_again = repo.add_favorite("user-a", "steam", seed_player)
    assert fav_again.account_id == seed_player
    assert len(repo.list_favorites("user-a")) == 1

    # Remove favorite
    assert repo.remove_favorite("user-a", "steam", seed_player) is True
    assert repo.list_favorites("user-a") == ()

    # Remove non-existent favorite
    assert repo.remove_favorite("user-a", "steam", seed_player) is False


def test_history_upsert_ordering_and_prune_to_20(
    repo: AccountRepository, session: Session
) -> None:
    ingest_repo = IngestionRepository(session)
    seeded_account_ids: list[str] = []
    for i in range(25):
        acc_id = f"account.history_test_{i:04d}"
        ingest_repo.upsert_player(
            PlayerSnapshot(
                platform="steam",
                account_id=acc_id,
                player_name=f"Player_{i:04d}",
                match_ids=(),
            )
        )
        seeded_account_ids.append(acc_id)
    session.flush()

    # Record 25 searches for user-1
    for acc_id in seeded_account_ids:
        repo.record_history("user-1", "steam", acc_id)

    # Must be pruned to exactly 20
    history = repo.list_history("user-1")
    assert len(history) == 20

    # Ordered by last_searched_at DESC: the most recently searched (seeded_account_ids[-1]) is first
    assert history[0].account_id == seeded_account_ids[-1]
    assert history[-1].account_id == seeded_account_ids[5]

    # User 2 has no history
    assert repo.list_history("user-2") == ()

    # Re-searching an existing player increments count and updates last_searched_at
    re_searched = repo.record_history("user-1", "steam", seeded_account_ids[5])
    assert re_searched.search_count == 2
    history_after = repo.list_history("user-1")
    assert len(history_after) == 20
    assert history_after[0].account_id == seeded_account_ids[5]
    assert history_after[0].search_count == 2

    # Clear history
    deleted_count = repo.clear_history("user-1")
    assert deleted_count == 20
    assert repo.list_history("user-1") == ()


def test_delete_subject_data_cleans_all_user_records(
    repo: AccountRepository, seed_player: str
) -> None:
    # Seed user-x and user-y
    repo.update_preferences(
        "user-x",
        AccountPreferencesUpdate(theme_mode="light", default_platform="steam", default_account_id=seed_player),
    )
    repo.add_favorite("user-x", "steam", seed_player)
    repo.record_history("user-x", "steam", seed_player)

    repo.update_preferences(
        "user-y",
        AccountPreferencesUpdate(theme_mode="dark", default_platform="steam", default_account_id=seed_player),
    )
    repo.add_favorite("user-y", "steam", seed_player)
    repo.record_history("user-y", "steam", seed_player)

    # Delete user-x data
    repo.delete_subject_data("user-x")

    # user-x data cleared
    prefs_x = repo.get_preferences("user-x")
    assert prefs_x.theme_mode == "system"
    assert prefs_x.default_account_id is None
    assert repo.list_favorites("user-x") == ()
    assert repo.list_history("user-x") == ()

    # user-y data untouched
    prefs_y = repo.get_preferences("user-y")
    assert prefs_y.theme_mode == "dark"
    assert prefs_y.default_account_id == seed_player
    assert len(repo.list_favorites("user-y")) == 1
    assert len(repo.list_history("user-y")) == 1
