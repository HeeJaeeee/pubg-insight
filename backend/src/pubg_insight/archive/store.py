"""Member archive: which players the sweep keeps up to date, rank snapshots, and their history."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Literal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from pubg_insight.api.contract import RankedSummaryResponse
from pubg_insight.repositories.models import (
    AccountPreferenceModel,
    MatchModel,
    PlayerFavoriteModel,
    PlayerMatchRefModel,
    PlayerModel,
    RankSnapshotModel,
)

# Cap per member so one account cannot turn the sweep into a crawler (default player + newest favourites).
FAVORITES_PER_USER = 10


@dataclass(frozen=True)
class TrackedPlayer:
    platform: str
    account_id: str
    player_name: str
    kind: Literal["default", "favorite"]


def tracked_for_subject(session: Session, subject: str) -> list[TrackedPlayer]:
    """The default player first, then the newest favourites, without duplicates."""
    out: list[TrackedPlayer] = []
    seen: set[tuple[str, str]] = set()

    def add(platform: str, account_id: str, name: str, kind: Literal["default", "favorite"]) -> None:
        if (platform, account_id) not in seen:
            seen.add((platform, account_id))
            out.append(TrackedPlayer(platform, account_id, name, kind))

    pref = session.execute(
        select(PlayerModel.platform, PlayerModel.account_id, PlayerModel.player_name)
        .join(
            AccountPreferenceModel,
            (AccountPreferenceModel.default_platform == PlayerModel.platform)
            & (AccountPreferenceModel.default_account_id == PlayerModel.account_id),
        )
        .where(AccountPreferenceModel.auth_subject == subject)
    ).first()
    if pref is not None:
        add(pref[0], pref[1], pref[2], "default")
    favs = session.execute(
        select(PlayerModel.platform, PlayerModel.account_id, PlayerModel.player_name)
        .join(
            PlayerFavoriteModel,
            (PlayerFavoriteModel.platform == PlayerModel.platform)
            & (PlayerFavoriteModel.account_id == PlayerModel.account_id),
        )
        .where(PlayerFavoriteModel.auth_subject == subject)
        .order_by(PlayerFavoriteModel.created_at.desc())
        .limit(FAVORITES_PER_USER + 1)  # one spare: the default player may also be a favourite
    ).all()
    for platform, account_id, name in favs:
        if len(out) >= (1 if pref is not None else 0) + FAVORITES_PER_USER:
            break
        add(platform, account_id, name, "favorite")
    return out


def all_tracked(session: Session) -> list[TrackedPlayer]:
    """Distinct players tracked by any member (each member's cap applied)."""
    subjects = set(session.execute(select(AccountPreferenceModel.auth_subject)).scalars())
    subjects |= set(session.execute(select(PlayerFavoriteModel.auth_subject).distinct()).scalars())
    seen: dict[tuple[str, str], TrackedPlayer] = {}
    for subject in sorted(subjects):
        for p in tracked_for_subject(session, subject):
            seen.setdefault((p.platform, p.account_id), p)
    return list(seen.values())


def archived_matches(session: Session, platform: str, account_id: str) -> int:
    """Stored matches (ingestion complete) that belong to the player."""
    return int(
        session.execute(
            select(func.count())
            .select_from(PlayerMatchRefModel)
            .join(MatchModel, MatchModel.match_id == PlayerMatchRefModel.match_id)
            .where(
                PlayerMatchRefModel.platform == platform,
                PlayerMatchRefModel.account_id == account_id,
                MatchModel.ingestion_status == "complete",
            )
        ).scalar_one()
    )


def last_checked(session: Session, platform: str, account_id: str) -> datetime | None:
    return session.execute(
        select(PlayerModel.updated_at).where(PlayerModel.platform == platform, PlayerModel.account_id == account_id)
    ).scalar_one_or_none()


def kst_today(now: datetime | None = None) -> date:
    return ((now or datetime.now(UTC)) + timedelta(hours=9)).date()


def has_snapshot(session: Session, platform: str, account_id: str, day: date) -> bool:
    return (
        session.execute(
            select(func.count())
            .select_from(RankSnapshotModel)
            .where(
                RankSnapshotModel.platform == platform,
                RankSnapshotModel.account_id == account_id,
                RankSnapshotModel.snapshot_date == day,
            )
        ).scalar_one()
        > 0
    )


def save_snapshot(session: Session, summary: RankedSummaryResponse, day: date, now: datetime | None = None) -> int:
    """Upsert one row per ranked mode for the day; returns rows written."""
    recorded = now or datetime.now(UTC)
    written = 0
    for mode in summary.game_modes:
        if mode.current_rank_point is None and mode.tier is None:
            continue
        key = (summary.platform, summary.account_id, summary.season_id, mode.game_mode, day)
        row = session.get(RankSnapshotModel, key)
        if row is None:
            row = RankSnapshotModel(
                platform=key[0], account_id=key[1], season_id=key[2], game_mode=key[3], snapshot_date=key[4]
            )
            session.add(row)
        row.rank_point = mode.current_rank_point
        row.tier = mode.tier
        row.sub_tier = mode.sub_tier
        row.rounds_played = mode.rounds_played
        row.wins = mode.wins
        row.recorded_at = recorded
        written += 1
    return written


def rank_history(
    session: Session, platform: str, account_id: str, days: int = 120
) -> tuple[str | None, list[RankSnapshotModel]]:
    """Snapshots of the most recent season within `days`, oldest first."""
    since = kst_today() - timedelta(days=days)
    rows = list(
        session.execute(
            select(RankSnapshotModel)
            .where(
                RankSnapshotModel.platform == platform,
                RankSnapshotModel.account_id == account_id,
                RankSnapshotModel.snapshot_date >= since,
            )
            .order_by(RankSnapshotModel.snapshot_date, RankSnapshotModel.game_mode)
        ).scalars()
    )
    if not rows:
        return None, []
    season = max(rows, key=lambda r: (r.snapshot_date, r.recorded_at)).season_id
    return season, [r for r in rows if r.season_id == season]
