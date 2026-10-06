from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from pubg_insight.telemetry.combat import CombatTelemetry
from pubg_insight.telemetry.events import NormalizedEvents


@dataclass(frozen=True)
class PlayerSnapshot:
    """Normalized snapshot of a discovered player and ordered match IDs."""

    platform: str
    account_id: str
    player_name: str
    match_ids: tuple[str, ...]
    updated_at: datetime | None = None


@dataclass(frozen=True)
class ParticipantSnapshot:
    """Normalized match participant identity, placement, and official Match API stats.

    Stats come from the PUBG Match API participant object (authoritative end-of-match
    values). They are None for rows ingested before match-stats version 1.
    """

    account_id: str
    player_name: str
    placement: int | None
    team_id: int | None = None
    kills: int | None = None
    damage_dealt: float | None = None
    dbnos: int | None = None
    assists: int | None = None
    headshot_kills: int | None = None
    time_survived: float | None = None


# Bumped whenever normalize_match_document starts reading new Match API fields.
# 2: matchType (ranked vs normal) for the per-mode recent-form graph.
MATCH_STATS_VERSION = 2

# Newest matches that get the full pipeline (match document + telemetry evidence).
# Weapon/attachment/combat analytics and the unfiltered recent list use exactly this window.
RECENT_MATCH_WINDOW = 32
# Recent matches served per mode card (ranked/normal × game mode).
MODE_MATCH_WINDOW = 32
# Upper bound on ids kept from one player discovery (PUBG lists ~14 days of matches).
DISCOVERY_MAX_MATCHES = 1000
# Ingestion status of a match stored from its match document only (header + participant
# stats, no telemetry evidence). Viewing its detail/combat/replay upgrades it to "complete".
HEADER_ONLY_STATUS = "header"
# Match types the per-mode recent list can filter by.
MODE_MATCH_TYPES = ("competitive", "official")


@dataclass(frozen=True)
class MatchSnapshot:
    """Normalized match metadata, participants, and telemetry location."""

    platform: str
    match_id: str
    created_at: str
    participants: tuple[ParticipantSnapshot, ...]
    telemetry_url: str
    ended_at: str | None = None
    map_name: str | None = None
    game_mode: str | None = None
    duration_seconds: int | None = None
    stats_version: int | None = None
    match_type: str | None = None


# Issues recorded for information only: the analysis is still complete (duplicate telemetry
# events are dropped during normalization), so they never make a match look partially analysed.
INFORMATIONAL_ISSUE_CODES: frozenset[str] = frozenset({"DUPLICATE_TELEMETRY_EVENT"})


@dataclass(frozen=True)
class IngestionIssue:
    """Operational or data-quality issue recorded during match normalization."""

    issue_code: str
    issue_fingerprint: str
    detail: str | None = None


@dataclass(frozen=True)
class NormalizedMatchBundle:
    """Normalized bundle combining match metadata, frozen telemetry events, and issues."""

    match: MatchSnapshot
    events: NormalizedEvents
    issues: tuple[IngestionIssue, ...] = ()
    parser_version: str = "1.0.0"
    # Spatial combat telemetry (telemetry_version >= 2); None when telemetry was unavailable.
    combat: CombatTelemetry | None = None
