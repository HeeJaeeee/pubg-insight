"""Spatial telemetry: combat_events, player_tracks, match_zone_timelines, matches.telemetry_version

Revision ID: 20260928_0006
Revises: 20260927_0005
Create Date: 2026-09-28 10:00:00.000000

Additive only: two new child tables (cascade on match delete) and one NULLable column.
Existing matches keep telemetry_version NULL and are re-parsed lazily by the ingestion job
(match document + telemetry re-fetch); no existing row is rewritten by this migration.
"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260928_0006"
down_revision: str | None = "20260927_0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("matches", sa.Column("telemetry_version", sa.Integer(), nullable=True), schema="app")
    op.add_column("matches", sa.Column("match_type", sa.String(length=32), nullable=True), schema="app")
    op.create_table(
        "combat_events",
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("event_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("kind", sa.String(length=8), nullable=False),
        sa.Column("occurred_at", sa.String(length=64), nullable=False),
        sa.Column("elapsed_seconds", sa.Float(), nullable=True),
        sa.Column("attacker_account_id", sa.String(length=64), nullable=False),
        sa.Column("attacker_name", sa.String(length=64), nullable=False),
        sa.Column("attacker_x", sa.Float(), nullable=True),
        sa.Column("attacker_y", sa.Float(), nullable=True),
        sa.Column("victim_account_id", sa.String(length=64), nullable=False),
        sa.Column("victim_name", sa.String(length=64), nullable=False),
        sa.Column("victim_x", sa.Float(), nullable=True),
        sa.Column("victim_y", sa.Float(), nullable=True),
        sa.Column("damage_causer", sa.String(length=96), nullable=False),
        sa.Column("damage_reason", sa.String(length=48), nullable=False),
        sa.Column("damage_category", sa.String(length=64), nullable=False),
        sa.Column("distance", sa.Float(), nullable=True),
        sa.Column("is_headshot", sa.Boolean(), nullable=False),
        sa.Column("is_suicide", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["app.matches.match_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("match_id", "event_fingerprint"),
        schema="app",
    )
    op.create_index("ix_combat_events_attacker", "combat_events", ["attacker_account_id"], schema="app")
    op.create_index("ix_combat_events_victim", "combat_events", ["victim_account_id"], schema="app")
    op.create_table(
        "player_tracks",
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("account_id", sa.String(length=64), nullable=False),
        sa.Column("landing_x", sa.Float(), nullable=True),
        sa.Column("landing_y", sa.Float(), nullable=True),
        sa.Column("route", sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["app.matches.match_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("match_id", "account_id"),
        schema="app",
    )
    op.create_index("ix_player_tracks_account", "player_tracks", ["account_id"], schema="app")
    op.create_table(
        "match_zone_timelines",
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("zones", sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["app.matches.match_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("match_id"),
        schema="app",
    )


def downgrade() -> None:
    op.drop_table("match_zone_timelines", schema="app")
    op.drop_index("ix_player_tracks_account", table_name="player_tracks", schema="app")
    op.drop_table("player_tracks", schema="app")
    op.drop_index("ix_combat_events_victim", table_name="combat_events", schema="app")
    op.drop_index("ix_combat_events_attacker", table_name="combat_events", schema="app")
    op.drop_table("combat_events", schema="app")
    op.drop_column("matches", "match_type", schema="app")
    op.drop_column("matches", "telemetry_version", schema="app")
