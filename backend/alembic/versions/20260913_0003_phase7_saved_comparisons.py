"""Phase 7 saved comparison persistence

Revision ID: 20260913_0003
Revises: 20260913_0002
Create Date: 2026-09-13 10:30:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260913_0003"
down_revision: str | None = "20260913_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "saved_comparisons",
        sa.Column("comparison_id", sa.String(length=36), nullable=False),
        sa.Column("auth_subject", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=80), nullable=False),
        sa.Column("comparison_kind", sa.String(length=16), nullable=False),
        sa.Column("platform", sa.String(length=32), nullable=False),
        sa.Column("account_id", sa.String(length=64), nullable=False),
        sa.Column("parent_weapon_item_id", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(
            ["platform", "account_id"],
            ["app.players.platform", "app.players.account_id"],
            ondelete="CASCADE",
        ),
        sa.CheckConstraint(
            "comparison_kind IN ('weapon', 'attachment')",
            name="ck_saved_comparisons_kind",
        ),
        sa.CheckConstraint(
            "(comparison_kind = 'weapon' AND parent_weapon_item_id IS NULL) OR "
            "(comparison_kind = 'attachment' AND parent_weapon_item_id IS NOT NULL)",
            name="ck_saved_comparisons_parent_context",
        ),
        sa.PrimaryKeyConstraint("comparison_id"),
        schema="app",
    )
    op.create_index(
        "ix_saved_comparisons_subject_updated",
        "saved_comparisons",
        ["auth_subject", "updated_at"],
        schema="app",
    )

    op.create_table(
        "saved_comparison_items",
        sa.Column("comparison_id", sa.String(length=36), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("item_id", sa.String(length=64), nullable=False),
        sa.ForeignKeyConstraint(
            ["comparison_id"],
            ["app.saved_comparisons.comparison_id"],
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint(
            "comparison_id",
            "item_id",
            name="uq_saved_comparison_items_item",
        ),
        sa.CheckConstraint(
            "position >= 0 AND position < 4",
            name="ck_saved_comparison_items_position",
        ),
        sa.PrimaryKeyConstraint("comparison_id", "position"),
        schema="app",
    )


def downgrade() -> None:
    op.drop_table("saved_comparison_items", schema="app")
    op.drop_index(
        "ix_saved_comparisons_subject_updated",
        table_name="saved_comparisons",
        schema="app",
    )
    op.drop_table("saved_comparisons", schema="app")
