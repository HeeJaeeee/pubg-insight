from __future__ import annotations

from typing import cast

from sqlalchemy import CheckConstraint, ForeignKeyConstraint, PrimaryKeyConstraint, Table


def test_account_persistence_models_registered_in_app_schema() -> None:
    from pubg_insight.repositories.models import (
        Base,
    )

    table_names = {table.fullname for table in Base.metadata.sorted_tables}
    assert "app.account_preferences" in table_names
    assert "app.player_favorites" in table_names
    assert "app.recent_player_searches" in table_names

    # Check that none of the models leak into auth schema
    for table in Base.metadata.sorted_tables:
        assert table.schema == "app", f"Table {table.fullname} has unexpected schema {table.schema}"


def test_account_preference_model_contract() -> None:
    from pubg_insight.repositories.models import AccountPreferenceModel

    table = cast(Table, AccountPreferenceModel.__table__)
    assert table.schema == "app"
    assert table.name == "account_preferences"

    col_names = {col.name for col in table.columns}
    assert col_names == {
        "auth_subject",
        "theme_mode",
        "default_platform",
        "default_account_id",
        "created_at",
        "updated_at",
    }

    # Primary key
    pk = next(c for c in table.constraints if isinstance(c, PrimaryKeyConstraint))
    assert [col.name for col in pk.columns] == ["auth_subject"]

    # Foreign key to app.players
    fk = next(c for c in table.constraints if isinstance(c, ForeignKeyConstraint))
    assert [col.name for col in fk.columns] == ["default_platform", "default_account_id"]
    target_cols = [el.target_fullname for el in fk.elements]
    assert target_cols == ["app.players.platform", "app.players.account_id"]

    # Theme mode check constraint
    check = next(c for c in table.constraints if isinstance(c, CheckConstraint) and "theme_mode" in str(c.name or "").lower())
    assert check is not None


def test_player_favorite_model_contract() -> None:
    from pubg_insight.repositories.models import PlayerFavoriteModel

    table = cast(Table, PlayerFavoriteModel.__table__)
    assert table.schema == "app"
    assert table.name == "player_favorites"

    col_names = {col.name for col in table.columns}
    assert col_names == {
        "auth_subject",
        "platform",
        "account_id",
        "created_at",
    }

    # Composite primary key
    pk = next(c for c in table.constraints if isinstance(c, PrimaryKeyConstraint))
    assert [col.name for col in pk.columns] == ["auth_subject", "platform", "account_id"]

    # Foreign key to app.players
    fk = next(c for c in table.constraints if isinstance(c, ForeignKeyConstraint))
    assert [col.name for col in fk.columns] == ["platform", "account_id"]
    target_cols = [el.target_fullname for el in fk.elements]
    assert target_cols == ["app.players.platform", "app.players.account_id"]


def test_recent_player_search_model_contract() -> None:
    from pubg_insight.repositories.models import RecentPlayerSearchModel

    table = cast(Table, RecentPlayerSearchModel.__table__)
    assert table.schema == "app"
    assert table.name == "recent_player_searches"

    col_names = {col.name for col in table.columns}
    assert col_names == {
        "auth_subject",
        "platform",
        "account_id",
        "last_searched_at",
        "search_count",
    }

    # Composite primary key
    pk = next(c for c in table.constraints if isinstance(c, PrimaryKeyConstraint))
    assert [col.name for col in pk.columns] == ["auth_subject", "platform", "account_id"]

    # Foreign key to app.players
    fk = next(c for c in table.constraints if isinstance(c, ForeignKeyConstraint))
    assert [col.name for col in fk.columns] == ["platform", "account_id"]
    target_cols = [el.target_fullname for el in fk.elements]
    assert target_cols == ["app.players.platform", "app.players.account_id"]

    # Search count check constraint >= 1
    check = next(c for c in table.constraints if isinstance(c, CheckConstraint) and "search_count" in str(c.name or "").lower())
    assert check is not None
