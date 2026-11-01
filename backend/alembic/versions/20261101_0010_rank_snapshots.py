"""Rank snapshots for the member rank-history graph

Revision ID: 20261101_0010
Revises: 20261031_0009
Create Date: 2026-11-01 00:00:00.000000

Additive only: one new app table. Older application images ignore it.
"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261101_0010"
down_revision: str | None = "20261031_0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "rank_snapshots",
        sa.Column("platform", sa.String(length=32), nullable=False),
        sa.Column("account_id", sa.String(length=64), nullable=False),
        sa.Column("season_id", sa.String(length=64), nullable=False),
        sa.Column("game_mode", sa.String(length=32), nullable=False),
        sa.Column("snapshot_date", sa.Date(), nullable=False),
        sa.Column("rank_point", sa.Float(), nullable=True),
        sa.Column("tier", sa.String(length=32), nullable=True),
        sa.Column("sub_tier", sa.String(length=8), nullable=True),
        sa.Column("rounds_played", sa.Integer(), nullable=True),
        sa.Column("wins", sa.Integer(), nullable=True),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["platform", "account_id"],
            ["app.players.platform", "app.players.account_id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("platform", "account_id", "season_id", "game_mode", "snapshot_date"),
        schema="app",
    )


def downgrade() -> None:
    op.drop_table("rank_snapshots", schema="app")
