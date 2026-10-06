"""Phase 4 PUBG data foundation initial schema

Revision ID: 20260912_0001
Revises:
Create Date: 2026-09-12 12:00:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "20260912_0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. Ensure schema app exists
    op.execute("CREATE SCHEMA IF NOT EXISTS app")

    # 2. app.players
    op.create_table(
        "players",
        sa.Column("platform", sa.String(length=32), nullable=False),
        sa.Column("account_id", sa.String(length=64), nullable=False),
        sa.Column("player_name", sa.String(length=64), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("platform", "account_id"),
        schema="app",
    )

    # 3. app.player_match_refs
    op.create_table(
        "player_match_refs",
        sa.Column("platform", sa.String(length=32), nullable=False),
        sa.Column("account_id", sa.String(length=64), nullable=False),
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("source_order", sa.Integer(), nullable=False),
        sa.Column("discovered_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["platform", "account_id"],
            ["app.players.platform", "app.players.account_id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("platform", "account_id", "match_id"),
        schema="app",
    )

    # 4. app.matches
    op.create_table(
        "matches",
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("platform", sa.String(length=32), nullable=False),
        sa.Column("created_at", sa.String(length=64), nullable=False),
        sa.Column("ended_at", sa.String(length=64), nullable=True),
        sa.Column("ingestion_status", sa.String(length=32), nullable=False),
        sa.Column("parser_version", sa.String(length=16), server_default="1.0.0", nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("match_id"),
        schema="app",
    )

    # 5. app.match_participants
    op.create_table(
        "match_participants",
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("account_id", sa.String(length=64), nullable=False),
        sa.Column("player_name", sa.String(length=64), nullable=False),
        sa.Column("placement", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["match_id"], ["app.matches.match_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("match_id", "account_id"),
        schema="app",
    )

    # 6. app.weapon_use_evidence
    op.create_table(
        "weapon_use_evidence",
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("event_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("attack_id", sa.BigInteger(), nullable=False),
        sa.Column("player_account_id", sa.String(length=64), nullable=False),
        sa.Column("weapon_item_id", sa.String(length=64), nullable=False),
        sa.Column("occurred_at", sa.String(length=64), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["app.matches.match_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("match_id", "event_fingerprint"),
        schema="app",
    )

    # 7. app.damage_evidence
    op.create_table(
        "damage_evidence",
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("event_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("attack_id", sa.BigInteger(), nullable=False),
        sa.Column("attacker_account_id", sa.String(length=64), nullable=False),
        sa.Column("victim_account_id", sa.String(length=64), nullable=False),
        sa.Column("damage", sa.Float(), nullable=False),
        sa.Column("damage_type_category", sa.String(length=64), nullable=False),
        sa.Column("occurred_at", sa.String(length=64), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["app.matches.match_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("match_id", "event_fingerprint"),
        schema="app",
    )

    # 8. app.kill_evidence
    op.create_table(
        "kill_evidence",
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("event_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("attack_id", sa.BigInteger(), nullable=False),
        sa.Column("killer_account_id", sa.String(length=64), nullable=False),
        sa.Column("victim_account_id", sa.String(length=64), nullable=False),
        sa.Column("is_suicide", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["app.matches.match_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("match_id", "event_fingerprint"),
        schema="app",
    )

    # 9. app.attachment_transitions
    op.create_table(
        "attachment_transitions",
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("event_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("player_account_id", sa.String(length=64), nullable=False),
        sa.Column("weapon_item_id", sa.String(length=64), nullable=False),
        sa.Column("attachment_item_id", sa.String(length=64), nullable=False),
        sa.Column("attached", sa.Boolean(), nullable=False),
        sa.Column("occurred_at", sa.String(length=64), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["app.matches.match_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("match_id", "event_fingerprint"),
        schema="app",
    )

    # 10. app.ingestion_issues
    op.create_table(
        "ingestion_issues",
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("issue_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("issue_code", sa.String(length=64), nullable=False),
        sa.Column("detail", sa.String(length=256), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["app.matches.match_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("match_id", "issue_fingerprint"),
        schema="app",
    )

    # 11. app.ingestion_runs
    op.create_table(
        "ingestion_runs",
        sa.Column("ingestion_key", sa.String(length=128), nullable=False),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("platform", sa.String(length=32), nullable=False),
        sa.Column("account_id", sa.String(length=64), nullable=True),
        sa.Column("match_id", sa.String(length=64), nullable=True),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("retry_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("parser_version", sa.String(length=16), server_default="1.0.0", nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("error_code", sa.String(length=64), nullable=True),
        sa.PrimaryKeyConstraint("ingestion_key"),
        schema="app",
    )


def downgrade() -> None:
    op.drop_table("ingestion_runs", schema="app")
    op.drop_table("ingestion_issues", schema="app")
    op.drop_table("attachment_transitions", schema="app")
    op.drop_table("kill_evidence", schema="app")
    op.drop_table("damage_evidence", schema="app")
    op.drop_table("weapon_use_evidence", schema="app")
    op.drop_table("match_participants", schema="app")
    op.drop_table("matches", schema="app")
    op.drop_table("player_match_refs", schema="app")
    op.drop_table("players", schema="app")
