"""Phase 6 account persistence additive schema

Revision ID: 20260913_0002
Revises: 20260912_0001
Create Date: 2026-09-13 02:00:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "20260913_0002"
down_revision: str | None = "20260912_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. app.account_preferences
    op.create_table(
        "account_preferences",
        sa.Column("auth_subject", sa.String(length=64), nullable=False),
        sa.Column("theme_mode", sa.String(length=16), nullable=False, server_default="system"),
        sa.Column("default_platform", sa.String(length=32), nullable=True),
        sa.Column("default_account_id", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(
            ["default_platform", "default_account_id"],
            ["app.players.platform", "app.players.account_id"],
            ondelete="SET NULL",
        ),
        sa.CheckConstraint(
            "theme_mode IN ('system', 'light', 'dark')",
            name="ck_account_preferences_theme_mode",
        ),
        sa.PrimaryKeyConstraint("auth_subject"),
        schema="app",
    )

    # 2. app.player_favorites
    op.create_table(
        "player_favorites",
        sa.Column("auth_subject", sa.String(length=64), nullable=False),
        sa.Column("platform", sa.String(length=32), nullable=False),
        sa.Column("account_id", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(
            ["platform", "account_id"],
            ["app.players.platform", "app.players.account_id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("auth_subject", "platform", "account_id"),
        schema="app",
    )
    op.create_index(
        "ix_player_favorites_subject",
        "player_favorites",
        ["auth_subject"],
        schema="app",
    )

    # 3. app.recent_player_searches
    op.create_table(
        "recent_player_searches",
        sa.Column("auth_subject", sa.String(length=64), nullable=False),
        sa.Column("platform", sa.String(length=32), nullable=False),
        sa.Column("account_id", sa.String(length=64), nullable=False),
        sa.Column("last_searched_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("search_count", sa.Integer(), nullable=False, server_default="1"),
        sa.ForeignKeyConstraint(
            ["platform", "account_id"],
            ["app.players.platform", "app.players.account_id"],
            ondelete="CASCADE",
        ),
        sa.CheckConstraint(
            "search_count >= 1",
            name="ck_recent_player_searches_search_count",
        ),
        sa.PrimaryKeyConstraint("auth_subject", "platform", "account_id"),
        schema="app",
    )
    op.create_index(
        "ix_recent_player_searches_subject_time",
        "recent_player_searches",
        ["auth_subject", "last_searched_at"],
        schema="app",
    )


def downgrade() -> None:
    op.drop_index("ix_recent_player_searches_subject_time", table_name="recent_player_searches", schema="app")
    op.drop_table("recent_player_searches", schema="app")
    op.drop_index("ix_player_favorites_subject", table_name="player_favorites", schema="app")
    op.drop_table("player_favorites", schema="app")
    op.drop_table("account_preferences", schema="app")
