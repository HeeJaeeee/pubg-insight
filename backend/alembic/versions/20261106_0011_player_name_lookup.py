"""Nonunique case-insensitive player lookup index; additive and concurrent on PostgreSQL."""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261106_0011"
down_revision: str | None = "20261101_0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.get_context().autocommit_block():
        op.create_index(
            "ix_players_platform_lower_name", "players",
            ["platform", sa.text("lower(player_name)")],
            schema="app", unique=False, postgresql_concurrently=True,
        )


def downgrade() -> None:
    with op.get_context().autocommit_block():
        op.drop_index(
            "ix_players_platform_lower_name", table_name="players",
            schema="app", postgresql_concurrently=True,
        )
