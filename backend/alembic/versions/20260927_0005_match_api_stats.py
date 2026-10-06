"""Official Match API header and participant stats (additive, nullable)

Revision ID: 20260927_0005
Revises: 20260922_0004
Create Date: 2026-09-27 17:00:00.000000

Additive only: every new column is NULLable, so existing rows stay valid and
are backfilled lazily (stats_version IS NULL -> match-document-only refresh job).
No data is rewritten or dropped by this migration.
"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260927_0005"
down_revision: str | None = "20260922_0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_MATCH_COLUMNS = (
    sa.Column("map_name", sa.String(length=64), nullable=True),
    sa.Column("game_mode", sa.String(length=32), nullable=True),
    sa.Column("duration_seconds", sa.Integer(), nullable=True),
    sa.Column("stats_version", sa.Integer(), nullable=True),
)
_PARTICIPANT_COLUMNS = (
    sa.Column("team_id", sa.Integer(), nullable=True),
    sa.Column("kills", sa.Integer(), nullable=True),
    sa.Column("damage_dealt", sa.Float(), nullable=True),
    sa.Column("dbnos", sa.Integer(), nullable=True),
    sa.Column("assists", sa.Integer(), nullable=True),
    sa.Column("headshot_kills", sa.Integer(), nullable=True),
    sa.Column("time_survived", sa.Float(), nullable=True),
)


def upgrade() -> None:
    for column in _MATCH_COLUMNS:
        op.add_column("matches", column.copy(), schema="app")
    for column in _PARTICIPANT_COLUMNS:
        op.add_column("match_participants", column.copy(), schema="app")
    # serving lookups: "which of this player's matches lack stats"
    op.create_index("ix_matches_stats_version", "matches", ["stats_version"], unique=False, schema="app")
    op.create_index(
        "ix_match_participants_account",
        "match_participants",
        ["account_id", "match_id"],
        unique=False,
        schema="app",
    )


def downgrade() -> None:
    op.drop_index("ix_match_participants_account", table_name="match_participants", schema="app")
    op.drop_index("ix_matches_stats_version", table_name="matches", schema="app")
    for column in reversed(_PARTICIPANT_COLUMNS):
        op.drop_column("match_participants", column.name, schema="app")
    for column in reversed(_MATCH_COLUMNS):
        op.drop_column("matches", column.name, schema="app")
