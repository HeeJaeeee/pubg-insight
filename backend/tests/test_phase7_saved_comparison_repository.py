from __future__ import annotations

import os
from collections.abc import Generator
from datetime import UTC, datetime

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from pubg_insight.domain.ingestion import PlayerSnapshot
from pubg_insight.repositories.account import AccountRepository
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
def seed_player(session: Session) -> str:
    repo = IngestionRepository(session)
    account_id = "account.phase7_saved"
    repo.upsert_player(
        PlayerSnapshot(
            platform="steam",
            account_id=account_id,
            player_name="SavedTarget",
            match_ids=(),
        )
    )
    session.flush()
    return account_id


def _saved(comparison_id: str, auth_subject: str, account_id: str):
    from pubg_insight.repositories.comparison import SavedComparison

    now = datetime.now(UTC)
    return SavedComparison(
        comparison_id=comparison_id,
        auth_subject=auth_subject,
        title=f"Comparison {comparison_id}",
        comparison_kind="weapon",
        platform="steam",
        account_id=account_id,
        player_name="SavedTarget",
        parent_weapon_item_id=None,
        item_ids=("Item_Weapon_HK416_C", "Item_Weapon_AWM_C"),
        created_at=now,
        updated_at=now,
    )


def test_repository_crud_is_owner_scoped(session: Session, seed_player: str) -> None:
    from pubg_insight.repositories.comparison import ComparisonRepository

    repo = ComparisonRepository(session)
    created = repo.create(_saved("cmp-a", "owner-a", seed_player))
    assert created.auth_subject == "owner-a"
    assert created.item_ids == ("Item_Weapon_HK416_C", "Item_Weapon_AWM_C")

    assert [item.comparison_id for item in repo.list_for_subject("owner-a")] == ["cmp-a"]
    assert repo.list_for_subject("owner-b") == ()
    assert repo.count_for_subject("owner-a") == 1
    assert repo.count_for_subject("owner-b") == 0

    assert repo.rename("owner-b", "cmp-a", "stolen") is None
    renamed = repo.rename("owner-a", "cmp-a", "Renamed")
    assert renamed is not None
    assert renamed.title == "Renamed"

    assert repo.delete("owner-b", "cmp-a") is False
    assert repo.delete("owner-a", "cmp-a") is True
    assert repo.list_for_subject("owner-a") == ()


def test_account_cleanup_deletes_saved_comparison_recipe_and_items(
    session: Session, seed_player: str
) -> None:
    from pubg_insight.repositories.comparison import ComparisonRepository

    comparison_repo = ComparisonRepository(session)
    comparison_repo.create(_saved("cmp-cleanup", "owner-cleanup", seed_player))
    assert comparison_repo.count_for_subject("owner-cleanup") == 1

    AccountRepository(session).delete_subject_data("owner-cleanup")

    assert comparison_repo.list_for_subject("owner-cleanup") == ()


def test_service_enforces_limit_operand_and_parent_rules(session: Session, seed_player: str) -> None:
    from pubg_insight.api.contract import CreateSavedComparisonRequest
    from pubg_insight.services.comparison import (
        ComparisonLimitReachedError,
        ComparisonService,
        InvalidComparisonError,
    )

    service = ComparisonService(session)

    with pytest.raises(InvalidComparisonError):
        service.create(
            "owner-rules",
            CreateSavedComparisonRequest(
                title="Duplicate",
                comparison_kind="weapon",
                platform="steam",
                account_id=seed_player,
                item_ids=["Item_Weapon_HK416_C", "Item_Weapon_HK416_C"],
            ),
        )

    with pytest.raises(InvalidComparisonError):
        service.create(
            "owner-rules",
            CreateSavedComparisonRequest(
                title="Bad parent",
                comparison_kind="weapon",
                platform="steam",
                account_id=seed_player,
                parent_weapon_item_id="Item_Weapon_HK416_C",
                item_ids=["Item_Weapon_HK416_C", "Item_Weapon_AWM_C"],
            ),
        )

    with pytest.raises(InvalidComparisonError):
        service.create(
            "owner-rules",
            CreateSavedComparisonRequest(
                title="Missing parent",
                comparison_kind="attachment",
                platform="steam",
                account_id=seed_player,
                item_ids=["Item_Attach_A", "Item_Attach_B"],
            ),
        )

    for index in range(20):
        service.create(
            "owner-limit",
            CreateSavedComparisonRequest(
                title=f"Saved {index}",
                comparison_kind="weapon",
                platform="steam",
                account_id=seed_player,
                item_ids=["Item_Weapon_HK416_C", f"Item_Weapon_Test_{index}_C"],
            ),
        )

    assert len(service.list("owner-limit").items) == 20
    with pytest.raises(ComparisonLimitReachedError):
        service.create(
            "owner-limit",
            CreateSavedComparisonRequest(
                title="Twenty one",
                comparison_kind="weapon",
                platform="steam",
                account_id=seed_player,
                item_ids=["Item_Weapon_HK416_C", "Item_Weapon_Overflow_C"],
            ),
        )
    assert len(service.list("owner-limit").items) == 20
