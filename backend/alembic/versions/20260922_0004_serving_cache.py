"""Persistent normalized public-serving cache

Revision ID: 20260922_0004
Revises: 20260913_0003
Create Date: 2026-09-22 02:00:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260922_0004"
down_revision: str | None = "20260913_0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "serving_cache_snapshots",
        sa.Column("cache_key", sa.String(length=256), nullable=False),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("platform", sa.String(length=32), nullable=False),
        sa.Column("account_id", sa.String(length=64), nullable=True),
        sa.Column("season_id", sa.String(length=128), nullable=True),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("fetched_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "kind IN ('current_season', 'season', 'ranked', 'lifetime')",
            name="ck_serving_cache_snapshots_kind",
        ),
        sa.PrimaryKeyConstraint("cache_key"),
        schema="app",
    )
    op.create_index(
        "ix_serving_cache_kind_expiry",
        "serving_cache_snapshots",
        ["kind", "expires_at"],
        unique=False,
        schema="app",
    )


def downgrade() -> None:
    op.drop_index(
        "ix_serving_cache_kind_expiry",
        table_name="serving_cache_snapshots",
        schema="app",
    )
    op.drop_table("serving_cache_snapshots", schema="app")
