from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKeyConstraint,
    Index,
    Integer,
    PrimaryKeyConstraint,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class PlayerModel(Base):
    __tablename__ = "players"

    platform: Mapped[str] = mapped_column(String(32), primary_key=True)
    account_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    player_name: Mapped[str] = mapped_column(String(64), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    __table_args__ = (
        Index("ix_players_platform_lower_name", platform, func.lower(player_name)),
        {"schema": "app"},
    )


class PlayerMatchRefModel(Base):
    __tablename__ = "player_match_refs"
    __table_args__ = (
        ForeignKeyConstraint(
            ["platform", "account_id"],
            ["app.players.platform", "app.players.account_id"],
            ondelete="CASCADE",
        ),
        {"schema": "app"},
    )

    platform: Mapped[str] = mapped_column(String(32), primary_key=True)
    account_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    match_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    source_order: Mapped[int] = mapped_column(Integer, nullable=False)
    discovered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class MatchModel(Base):
    __tablename__ = "matches"
    __table_args__ = ({"schema": "app"},)

    match_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    platform: Mapped[str] = mapped_column(String(32), nullable=False)
    created_at: Mapped[str] = mapped_column(String(64), nullable=False)
    ended_at: Mapped[str | None] = mapped_column(String(64), nullable=True)
    ingestion_status: Mapped[str] = mapped_column(String(32), nullable=False)
    parser_version: Mapped[str] = mapped_column(String(16), nullable=False, default="1.0.0")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    # Match API header (migration 20260927_0005); NULL until (re)ingested with stats_version >= 1
    map_name: Mapped[str | None] = mapped_column(String(64), nullable=True)
    game_mode: Mapped[str | None] = mapped_column(String(32), nullable=True)
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    stats_version: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Spatial telemetry (migration 20260928_0006); NULL = combat_events/player_tracks not parsed yet
    telemetry_version: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Match API matchType (migration 20260928_0006): "official" | "competitive" | "custom" …
    match_type: Mapped[str | None] = mapped_column(String(32), nullable=True)


class MatchParticipantModel(Base):
    __tablename__ = "match_participants"
    __table_args__ = (
        ForeignKeyConstraint(
            ["match_id"],
            ["app.matches.match_id"],
            ondelete="CASCADE",
        ),
        {"schema": "app"},
    )

    match_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    account_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    player_name: Mapped[str] = mapped_column(String(64), nullable=False)
    placement: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # official Match API participant stats (migration 20260927_0005)
    team_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    kills: Mapped[int | None] = mapped_column(Integer, nullable=True)
    damage_dealt: Mapped[float | None] = mapped_column(Float, nullable=True)
    dbnos: Mapped[int | None] = mapped_column(Integer, nullable=True)
    assists: Mapped[int | None] = mapped_column(Integer, nullable=True)
    headshot_kills: Mapped[int | None] = mapped_column(Integer, nullable=True)
    time_survived: Mapped[float | None] = mapped_column(Float, nullable=True)


class WeaponUseEvidenceModel(Base):
    __tablename__ = "weapon_use_evidence"
    __table_args__ = (
        ForeignKeyConstraint(
            ["match_id"],
            ["app.matches.match_id"],
            ondelete="CASCADE",
        ),
        {"schema": "app"},
    )

    match_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    event_fingerprint: Mapped[str] = mapped_column(String(64), primary_key=True)
    attack_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    player_account_id: Mapped[str] = mapped_column(String(64), nullable=False)
    weapon_item_id: Mapped[str] = mapped_column(String(64), nullable=False)
    occurred_at: Mapped[str] = mapped_column(String(64), nullable=False)


class DamageEvidenceModel(Base):
    __tablename__ = "damage_evidence"
    __table_args__ = (
        ForeignKeyConstraint(
            ["match_id"],
            ["app.matches.match_id"],
            ondelete="CASCADE",
        ),
        {"schema": "app"},
    )

    match_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    event_fingerprint: Mapped[str] = mapped_column(String(64), primary_key=True)
    attack_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    attacker_account_id: Mapped[str] = mapped_column(String(64), nullable=False)
    victim_account_id: Mapped[str] = mapped_column(String(64), nullable=False)
    damage: Mapped[float] = mapped_column(Float, nullable=False)
    damage_type_category: Mapped[str] = mapped_column(String(64), nullable=False)
    occurred_at: Mapped[str] = mapped_column(String(64), nullable=False)


class KillEvidenceModel(Base):
    __tablename__ = "kill_evidence"
    __table_args__ = (
        ForeignKeyConstraint(
            ["match_id"],
            ["app.matches.match_id"],
            ondelete="CASCADE",
        ),
        {"schema": "app"},
    )

    match_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    event_fingerprint: Mapped[str] = mapped_column(String(64), primary_key=True)
    attack_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    killer_account_id: Mapped[str] = mapped_column(String(64), nullable=False)
    victim_account_id: Mapped[str] = mapped_column(String(64), nullable=False)
    is_suicide: Mapped[bool] = mapped_column(Boolean, nullable=False)


class AttachmentTransitionModel(Base):
    __tablename__ = "attachment_transitions"
    __table_args__ = (
        ForeignKeyConstraint(
            ["match_id"],
            ["app.matches.match_id"],
            ondelete="CASCADE",
        ),
        {"schema": "app"},
    )

    match_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    event_fingerprint: Mapped[str] = mapped_column(String(64), primary_key=True)
    player_account_id: Mapped[str] = mapped_column(String(64), nullable=False)
    weapon_item_id: Mapped[str] = mapped_column(String(64), nullable=False)
    attachment_item_id: Mapped[str] = mapped_column(String(64), nullable=False)
    attached: Mapped[bool] = mapped_column(Boolean, nullable=False)
    occurred_at: Mapped[str] = mapped_column(String(64), nullable=False)


class CombatEventModel(Base):
    """Kill/knock with both characters' world positions (migration 20260928_0006)."""

    __tablename__ = "combat_events"
    __table_args__ = (
        ForeignKeyConstraint(["match_id"], ["app.matches.match_id"], ondelete="CASCADE"),
        Index("ix_combat_events_attacker", "attacker_account_id"),
        Index("ix_combat_events_victim", "victim_account_id"),
        {"schema": "app"},
    )

    match_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    event_fingerprint: Mapped[str] = mapped_column(String(64), primary_key=True)
    kind: Mapped[str] = mapped_column(String(8), nullable=False)
    occurred_at: Mapped[str] = mapped_column(String(64), nullable=False)
    elapsed_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    attacker_account_id: Mapped[str] = mapped_column(String(64), nullable=False)
    attacker_name: Mapped[str] = mapped_column(String(64), nullable=False)
    attacker_x: Mapped[float | None] = mapped_column(Float, nullable=True)
    attacker_y: Mapped[float | None] = mapped_column(Float, nullable=True)
    victim_account_id: Mapped[str] = mapped_column(String(64), nullable=False)
    victim_name: Mapped[str] = mapped_column(String(64), nullable=False)
    victim_x: Mapped[float | None] = mapped_column(Float, nullable=True)
    victim_y: Mapped[float | None] = mapped_column(Float, nullable=True)
    damage_causer: Mapped[str] = mapped_column(String(96), nullable=False)
    damage_reason: Mapped[str] = mapped_column(String(48), nullable=False)
    damage_category: Mapped[str] = mapped_column(String(64), nullable=False)
    distance: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_headshot: Mapped[bool] = mapped_column(Boolean, nullable=False)
    is_suicide: Mapped[bool] = mapped_column(Boolean, nullable=False)


class PlayerTrackModel(Base):
    """Landing point + downsampled ground route per player per match (migration 20260928_0006)."""

    __tablename__ = "player_tracks"
    __table_args__ = (
        ForeignKeyConstraint(["match_id"], ["app.matches.match_id"], ondelete="CASCADE"),
        Index("ix_player_tracks_account", "account_id"),
        {"schema": "app"},
    )

    match_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    account_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    landing_x: Mapped[float | None] = mapped_column(Float, nullable=True)
    landing_y: Mapped[float | None] = mapped_column(Float, nullable=True)
    # [[elapsed_s, x, y], ...] in world units; ≤ ROUTE_MAX_POINTS entries. telemetry_version >= 3 rows use the
    # event clock (seconds since LogMatchStart) and hold living ground movement only; v2 rows use the game's
    # elapsedTime (up to ~40 s behind) and include corpse and respawn-flight samples.
    route: Mapped[list[list[int]]] = mapped_column(JSON, nullable=False)


class MatchZoneTimelineModel(Base):
    """Blue/white zone circles over time for the 2D replay (migration 20260928_0006)."""

    __tablename__ = "match_zone_timelines"
    __table_args__ = (
        ForeignKeyConstraint(["match_id"], ["app.matches.match_id"], ondelete="CASCADE"),
        {"schema": "app"},
    )

    match_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    # [[t, blue_x, blue_y, blue_r, white_x, white_y, white_r], ...] world units; ≤ ZONE_MAX_POINTS
    zones: Mapped[list[list[float | None]]] = mapped_column(JSON, nullable=False)


class IngestionIssueModel(Base):
    __tablename__ = "ingestion_issues"
    __table_args__ = (
        ForeignKeyConstraint(
            ["match_id"],
            ["app.matches.match_id"],
            ondelete="CASCADE",
        ),
        {"schema": "app"},
    )

    match_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    issue_fingerprint: Mapped[str] = mapped_column(String(64), primary_key=True)
    issue_code: Mapped[str] = mapped_column(String(64), nullable=False)
    detail: Mapped[str | None] = mapped_column(String(256), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class IngestionRunModel(Base):
    __tablename__ = "ingestion_runs"
    __table_args__ = ({"schema": "app"},)

    ingestion_key: Mapped[str] = mapped_column(String(128), primary_key=True)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    platform: Mapped[str] = mapped_column(String(32), nullable=False)
    account_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    match_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    retry_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    parser_version: Mapped[str] = mapped_column(String(16), nullable=False, default="1.0.0")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    error_code: Mapped[str | None] = mapped_column(String(64), nullable=True)


class ServingCacheSnapshotModel(Base):
    __tablename__ = "serving_cache_snapshots"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('current_season', 'season', 'ranked', 'lifetime', 'mastery', 'leaderboard')",
            name="ck_serving_cache_snapshots_kind",
        ),
        Index("ix_serving_cache_kind_expiry", "kind", "expires_at"),
        {"schema": "app"},
    )

    cache_key: Mapped[str] = mapped_column(String(256), primary_key=True)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    platform: Mapped[str] = mapped_column(String(32), nullable=False)
    account_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    season_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    payload: Mapped[dict[str, object]] = mapped_column(JSON, nullable=False)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class AccountPreferenceModel(Base):
    __tablename__ = "account_preferences"
    __table_args__ = (
        ForeignKeyConstraint(
            ["default_platform", "default_account_id"],
            ["app.players.platform", "app.players.account_id"],
            ondelete="SET NULL",
        ),
        CheckConstraint(
            "theme_mode IN ('system', 'light', 'dark')",
            name="ck_account_preferences_theme_mode",
        ),
        {"schema": "app"},
    )

    auth_subject: Mapped[str] = mapped_column(String(64), primary_key=True)
    theme_mode: Mapped[str] = mapped_column(String(16), nullable=False, default="system")
    default_platform: Mapped[str | None] = mapped_column(String(32), nullable=True)
    default_account_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class PlayerFavoriteModel(Base):
    __tablename__ = "player_favorites"
    __table_args__ = (
        PrimaryKeyConstraint("auth_subject", "platform", "account_id"),
        ForeignKeyConstraint(
            ["platform", "account_id"],
            ["app.players.platform", "app.players.account_id"],
            ondelete="CASCADE",
        ),
        {"schema": "app"},
    )

    auth_subject: Mapped[str] = mapped_column(String(64), primary_key=True)
    platform: Mapped[str] = mapped_column(String(32), primary_key=True)
    account_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class RecentPlayerSearchModel(Base):
    __tablename__ = "recent_player_searches"
    __table_args__ = (
        PrimaryKeyConstraint("auth_subject", "platform", "account_id"),
        ForeignKeyConstraint(
            ["platform", "account_id"],
            ["app.players.platform", "app.players.account_id"],
            ondelete="CASCADE",
        ),
        CheckConstraint(
            "search_count >= 1",
            name="ck_recent_player_searches_search_count",
        ),
        {"schema": "app"},
    )

    auth_subject: Mapped[str] = mapped_column(String(64), primary_key=True)
    platform: Mapped[str] = mapped_column(String(32), primary_key=True)
    account_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    last_searched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    search_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class SavedComparisonModel(Base):
    __tablename__ = "saved_comparisons"
    __table_args__ = (
        ForeignKeyConstraint(
            ["platform", "account_id"],
            ["app.players.platform", "app.players.account_id"],
            ondelete="CASCADE",
        ),
        CheckConstraint(
            "comparison_kind IN ('weapon', 'attachment')",
            name="ck_saved_comparisons_kind",
        ),
        CheckConstraint(
            "(comparison_kind = 'weapon' AND parent_weapon_item_id IS NULL) OR "
            "(comparison_kind = 'attachment' AND parent_weapon_item_id IS NOT NULL)",
            name="ck_saved_comparisons_parent_context",
        ),
        Index("ix_saved_comparisons_subject_updated", "auth_subject", "updated_at"),
        {"schema": "app"},
    )

    comparison_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    auth_subject: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(80), nullable=False)
    comparison_kind: Mapped[str] = mapped_column(String(16), nullable=False)
    platform: Mapped[str] = mapped_column(String(32), nullable=False)
    account_id: Mapped[str] = mapped_column(String(64), nullable=False)
    parent_weapon_item_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class SavedComparisonItemModel(Base):
    __tablename__ = "saved_comparison_items"
    __table_args__ = (
        ForeignKeyConstraint(
            ["comparison_id"],
            ["app.saved_comparisons.comparison_id"],
            ondelete="CASCADE",
        ),
        UniqueConstraint(
            "comparison_id",
            "item_id",
            name="uq_saved_comparison_items_item",
        ),
        CheckConstraint(
            "position >= 0 AND position < 4",
            name="ck_saved_comparison_items_position",
        ),
        {"schema": "app"},
    )

    comparison_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    position: Mapped[int] = mapped_column(Integer, primary_key=True)
    item_id: Mapped[str] = mapped_column(String(64), nullable=False)

class NoticeModel(Base):
    """Site notices written by administrators (공지사항). Draft while published_at is NULL."""

    __tablename__ = "notices"
    __table_args__ = (
        CheckConstraint("length(title) BETWEEN 1 AND 120", name="ck_notices_title_length"),
        CheckConstraint("length(body) BETWEEN 1 AND 10000", name="ck_notices_body_length"),
        Index("ix_notices_published", "published_at"),
        {"schema": "app"},
    )

    notice_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    author_subject: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

class PatchNoteModel(Base):
    """Official patch note (ADR-0005): rules-only extraction, auto-published or waiting for review.

    ``raw_html`` is private (re-extraction when PUBG edits a note or the extractor changes) and is
    never served.
    """

    __tablename__ = "patch_notes"
    __table_args__ = (
        CheckConstraint("status IN ('published', 'review')", name="ck_patch_notes_status"),
        Index("ix_patch_notes_published_on", "published_on"),
        {"schema": "app"},
    )

    news_id: Mapped[str] = mapped_column(String(20), primary_key=True)
    version: Mapped[str] = mapped_column(String(20), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    source_url: Mapped[str] = mapped_column(String(200), nullable=False)
    published_on: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False)
    sections: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    changes: Mapped[list[dict[str, object]]] = mapped_column(JSON, nullable=False)
    unparsed: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    extractor_version: Mapped[str] = mapped_column(String(16), nullable=False)
    raw_html: Mapped[str] = mapped_column(Text, nullable=False)
    reviewed_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class RankSnapshotModel(Base):
    """One ranked reading per player, season, mode and day, written by the member archive sweep."""

    __tablename__ = "rank_snapshots"
    __table_args__ = (
        PrimaryKeyConstraint("platform", "account_id", "season_id", "game_mode", "snapshot_date"),
        ForeignKeyConstraint(
            ["platform", "account_id"],
            ["app.players.platform", "app.players.account_id"],
            ondelete="CASCADE",
        ),
        {"schema": "app"},
    )

    platform: Mapped[str] = mapped_column(String(32), primary_key=True)
    account_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    season_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    game_mode: Mapped[str] = mapped_column(String(32), primary_key=True)
    snapshot_date: Mapped[date] = mapped_column(Date, primary_key=True)
    rank_point: Mapped[float | None] = mapped_column(Float, nullable=True)
    tier: Mapped[str | None] = mapped_column(String(32), nullable=True)
    sub_tier: Mapped[str | None] = mapped_column(String(8), nullable=True)
    rounds_played: Mapped[int | None] = mapped_column(Integer, nullable=True)
    wins: Mapped[int | None] = mapped_column(Integer, nullable=True)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
