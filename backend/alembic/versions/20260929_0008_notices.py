"""Site notices (공지사항) written by administrators

Revision ID: 20260929_0008
Revises: 20260928_0007
Create Date: 2026-09-29 00:00:00.000000

Additive only: one new app table. Older application images ignore it.
"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260929_0008"
down_revision: str | None = "20260928_0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "notices",
        sa.Column("notice_id", sa.String(length=36), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("pinned", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("author_subject", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("length(title) BETWEEN 1 AND 120", name="ck_notices_title_length"),
        sa.CheckConstraint("length(body) BETWEEN 1 AND 10000", name="ck_notices_body_length"),
        sa.PrimaryKeyConstraint("notice_id"),
        schema="app",
    )
    op.create_index("ix_notices_published", "notices", ["published_at"], schema="app")


def downgrade() -> None:
    op.drop_index("ix_notices_published", table_name="notices", schema="app")
    op.drop_table("notices", schema="app")
