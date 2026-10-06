from __future__ import annotations

from typing import cast

from sqlalchemy import (
    CheckConstraint,
    ForeignKeyConstraint,
    PrimaryKeyConstraint,
    Table,
    UniqueConstraint,
)


def test_phase7_saved_comparison_models_are_app_owned_and_normalized() -> None:
    from pubg_insight.repositories.models import (
        Base,
        SavedComparisonItemModel,
        SavedComparisonModel,
    )

    table_names = {table.fullname for table in Base.metadata.sorted_tables}
    assert "app.saved_comparisons" in table_names
    assert "app.saved_comparison_items" in table_names

    comparison = cast(Table, SavedComparisonModel.__table__)
    assert comparison.schema == "app"
    assert {column.name for column in comparison.columns} == {
        "comparison_id",
        "auth_subject",
        "title",
        "comparison_kind",
        "platform",
        "account_id",
        "parent_weapon_item_id",
        "created_at",
        "updated_at",
    }
    assert not {
        "kills",
        "damage",
        "usage_rate",
        "average_placement_when_used",
        "top10_rate_when_used",
        "parser_version",
        "metric_definition_version",
    } & {column.name for column in comparison.columns}

    pk = next(c for c in comparison.constraints if isinstance(c, PrimaryKeyConstraint))
    assert [column.name for column in pk.columns] == ["comparison_id"]

    player_fk = next(c for c in comparison.constraints if isinstance(c, ForeignKeyConstraint))
    assert [column.name for column in player_fk.columns] == ["platform", "account_id"]
    assert [element.target_fullname for element in player_fk.elements] == [
        "app.players.platform",
        "app.players.account_id",
    ]
    assert all(element.column.table.schema != "auth" for element in player_fk.elements)

    check_sql = " ".join(
        str(constraint.sqltext)
        for constraint in comparison.constraints
        if isinstance(constraint, CheckConstraint)
    )
    assert "comparison_kind" in check_sql
    assert "parent_weapon_item_id" in check_sql

    items = cast(Table, SavedComparisonItemModel.__table__)
    assert items.schema == "app"
    assert {column.name for column in items.columns} == {
        "comparison_id",
        "position",
        "item_id",
    }
    item_pk = next(c for c in items.constraints if isinstance(c, PrimaryKeyConstraint))
    assert [column.name for column in item_pk.columns] == ["comparison_id", "position"]

    item_fk = next(c for c in items.constraints if isinstance(c, ForeignKeyConstraint))
    assert [element.target_fullname for element in item_fk.elements] == [
        "app.saved_comparisons.comparison_id"
    ]
    assert item_fk.ondelete == "CASCADE"

    unique = next(c for c in items.constraints if isinstance(c, UniqueConstraint))
    assert [column.name for column in unique.columns] == ["comparison_id", "item_id"]

    item_checks = " ".join(
        str(constraint.sqltext)
        for constraint in items.constraints
        if isinstance(constraint, CheckConstraint)
    )
    assert "position" in item_checks
    assert "4" in item_checks
