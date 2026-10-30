"""Official patch notes (ADR-0005)

Revision ID: 20261031_0009
Revises: 20260929_0008
Create Date: 2026-10-31 00:00:00.000000

Additive only: one new app table. Older application images ignore it.
"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261031_0009"
down_revision: str | None = "20260929_0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "patch_notes",
        sa.Column("news_id", sa.String(length=20), nullable=False),
        sa.Column("version", sa.String(length=20), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("source_url", sa.String(length=200), nullable=False),
        sa.Column("published_on", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("sections", sa.JSON(), nullable=False),
        sa.Column("changes", sa.JSON(), nullable=False),
        sa.Column("unparsed", sa.JSON(), nullable=False),
        sa.Column("content_hash", sa.String(length=64), nullable=False),
        sa.Column("extractor_version", sa.String(length=16), nullable=False),
        sa.Column("raw_html", sa.Text(), nullable=False),
        sa.Column("reviewed_by", sa.String(length=64), nullable=True),
        sa.Column("fetched_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("checked_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("status IN ('published', 'review')", name="ck_patch_notes_status"),
        sa.PrimaryKeyConstraint("news_id"),
        schema="app",
    )
    op.create_index("ix_patch_notes_published_on", "patch_notes", ["published_on"], schema="app")


def downgrade() -> None:
    op.drop_index("ix_patch_notes_published_on", table_name="patch_notes", schema="app")
    op.drop_table("patch_notes", schema="app")
