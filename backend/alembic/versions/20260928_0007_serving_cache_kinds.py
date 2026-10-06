"""Serving cache: allow mastery and leaderboard snapshot kinds

Revision ID: 20260928_0007
Revises: 20260928_0006
Create Date: 2026-09-28 15:10:00.000000

The v2 mastery (/players/{p}/{n}/mastery) and leaderboard (/leaderboards/{shard}/{mode})
endpoints persist normalized snapshots with kind 'mastery' / 'leaderboard', which the 0004
CHECK constraint rejected (HTTP 500). This only widens the allowed set: no row is rewritten,
and every existing row already satisfies the new constraint (forward-compatible with P21).
"""
from collections.abc import Sequence

from alembic import op

revision: str = "20260928_0007"
down_revision: str | None = "20260928_0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OLD_KINDS = "kind IN ('current_season', 'season', 'ranked', 'lifetime')"
NEW_KINDS = "kind IN ('current_season', 'season', 'ranked', 'lifetime', 'mastery', 'leaderboard')"


def upgrade() -> None:
    op.drop_constraint("ck_serving_cache_snapshots_kind", "serving_cache_snapshots", schema="app", type_="check")
    op.create_check_constraint("ck_serving_cache_snapshots_kind", "serving_cache_snapshots", NEW_KINDS, schema="app")


def downgrade() -> None:
    op.execute("DELETE FROM app.serving_cache_snapshots WHERE kind IN ('mastery', 'leaderboard')")
    op.drop_constraint("ck_serving_cache_snapshots_kind", "serving_cache_snapshots", schema="app", type_="check")
    op.create_check_constraint("ck_serving_cache_snapshots_kind", "serving_cache_snapshots", OLD_KINDS, schema="app")
