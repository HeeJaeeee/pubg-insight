from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

ServingState = Literal["pending", "partial", "ready", "stale"]


class ProductErrorEnvelope(BaseModel):
    code: str
    message: str
    state: ServingState | None = None
    details: dict[str, Any] | None = None


class AnalysisProvenance(BaseModel):
    sample_size: int = Field(ge=0)
    valid_match_count: int = Field(ge=0)
    partial_match_count: int = Field(ge=0)
    window_start: str | None
    window_end: str | None
    updated_at: str
    parser_version: str
    metric_definition_version: str


class WeaponAnalytics(BaseModel):
    provenance: AnalysisProvenance
    weapon_item_id: str
    valid_match_count: int = Field(default=0, ge=0)
    usage_match_count: int = Field(ge=0)
    usage_rate: float | None = Field(ge=0.0, le=1.0)
    # distinct attacks fired with the weapon / damage events on other players linked to them
    attack_count: int = Field(default=0, ge=0)
    hit_count: int = Field(default=0, ge=0)
    kills: int = Field(ge=0)
    damage: float = Field(ge=0.0)
    average_placement_when_used: float | None = Field(gt=0.0)
    top10_rate_when_used: float | None = Field(ge=0.0, le=1.0)


class AttachmentAnalytics(BaseModel):
    provenance: AnalysisProvenance
    weapon_item_id: str
    attachment_item_id: str
    attachment_usage_match_count: int = Field(ge=0)
    weapon_usage_match_count: int = Field(ge=0)
    attachment_usage_rate: float | None = Field(ge=0.0, le=1.0)
    average_placement_when_used: float | None = Field(gt=0.0)
    top10_rate_when_used: float | None = Field(ge=0.0, le=1.0)


class NotImplementedEnvelope(BaseModel):
    status: str = "not_implemented"
    feature: str
    planned_phase: str


class SeasonGameModeSummary(BaseModel):
    game_mode: str
    rounds_played: int | None = Field(default=None, ge=0)
    wins: int | None = Field(default=None, ge=0)
    losses: int | None = Field(default=None, ge=0)
    top10s: int | None = Field(default=None, ge=0)
    kills: int | None = Field(default=None, ge=0)
    assists: int | None = Field(default=None, ge=0)
    damage_dealt: float | None = Field(default=None, ge=0.0)
    headshot_kills: int | None = Field(default=None, ge=0)
    longest_kill: float | None = Field(default=None, ge=0.0)
    revives: int | None = Field(default=None, ge=0)
    time_survived: float | None = Field(default=None, ge=0.0)
    walk_distance: float | None = Field(default=None, ge=0.0)
    ride_distance: float | None = Field(default=None, ge=0.0)
    swim_distance: float | None = Field(default=None, ge=0.0)


class RankedGameModeSummary(BaseModel):
    game_mode: str
    matches_played: int | None = Field(default=None, ge=0)
    rounds_played: int | None = Field(default=None, ge=0)
    wins: int | None = Field(default=None, ge=0)
    top10s: int | None = Field(default=None, ge=0)
    kills: int | None = Field(default=None, ge=0)
    deaths: int | None = Field(default=None, ge=0)
    assists: int | None = Field(default=None, ge=0)
    current_rank_point: float | None = Field(default=None, ge=0.0)
    best_rank_point: float | None = Field(default=None, ge=0.0)
    rank: str | None = None
    rank_tier: str | None = None
    tier: str | None = None
    sub_tier: str | None = None
    best_rank_tier: str | None = None
    damage_dealt: float | None = Field(default=None, ge=0.0)
    top10_ratio: float | None = Field(default=None, ge=0.0)


class SeasonSummaryResponse(BaseModel):
    platform: str
    account_id: str
    player_name: str
    season_id: str
    game_modes: list[SeasonGameModeSummary] = Field(default_factory=list)


class RankedSummaryResponse(BaseModel):
    platform: str
    account_id: str
    player_name: str
    season_id: str
    game_modes: list[RankedGameModeSummary] = Field(default_factory=list)


class LifetimeSummaryResponse(BaseModel):
    platform: str
    account_id: str
    player_name: str
    season_id: str = "lifetime"
    game_modes: list[SeasonGameModeSummary] = Field(default_factory=list)


class PlayerSummaryResponse(BaseModel):
    platform: str
    account_id: str | None = None
    player_name: str
    state: ServingState
    discovered_match_count: int = Field(ge=0)
    ready_match_count: int = Field(ge=0)
    partial_match_count: int = Field(ge=0)
    # estimated seconds until the recent matches are analysed (queue x measured job time + PUBG
    # request-slot wait); null when nothing is in flight or no estimate is available
    analysis_eta_seconds: int | None = Field(default=None, ge=0)
    updated_at: str


class RecentMatchSummary(BaseModel):
    match_id: str
    state: ServingState
    ended_at: str | None = None
    placement: int | None = Field(default=None, gt=0)
    # Official Match API values (null until the match header is ingested/backfilled)
    map_name: str | None = None
    game_mode: str | None = None
    duration_seconds: int | None = Field(default=None, ge=0)
    # Match API matchType: "official" (normal) | "competitive" (ranked) | "custom" | …
    match_type: str | None = None
    kills: int | None = Field(default=None, ge=0)
    damage_dealt: float | None = Field(default=None, ge=0.0)
    assists: int | None = Field(default=None, ge=0)
    dbnos: int | None = Field(default=None, ge=0)
    headshot_kills: int | None = Field(default=None, ge=0)
    time_survived: float | None = Field(default=None, ge=0.0)


class PlayerRefreshResponse(BaseModel):
    """Manual "전적 갱신": queued now, or refused while the per-player cooldown runs."""

    platform: str
    player_name: str
    status: Literal["queued", "cooldown"]
    cooldown_seconds: int = Field(ge=0)
    retry_after_seconds: int = Field(ge=0)
    last_updated_at: str | None = None


class RecentMatchesResponse(BaseModel):
    platform: str
    player_name: str
    state: ServingState
    matches: list[RecentMatchSummary] = Field(default_factory=list)
    # Per-mode filter echo (both null = the unfiltered newest-matches window).
    match_type: Literal["competitive", "official"] | None = None
    game_mode: str | None = None
    # Stored match history scanned for this list, and how many of those are still being
    # collected (mode unknown until their match document is stored).
    stored_match_count: int = Field(default=0, ge=0)
    unresolved_match_count: int = Field(default=0, ge=0)


class ParticipantWeaponSummary(BaseModel):
    weapon_item_id: str
    kills: int = Field(ge=0)
    damage: float = Field(ge=0.0)


class MatchParticipantSummary(BaseModel):
    account_id: str
    player_name: str
    placement: int | None = Field(default=None, gt=0)
    weapons: list[ParticipantWeaponSummary] = Field(default_factory=list)
    team_id: int | None = Field(default=None, ge=0)
    kills: int | None = Field(default=None, ge=0)
    damage_dealt: float | None = Field(default=None, ge=0.0)
    assists: int | None = Field(default=None, ge=0)
    dbnos: int | None = Field(default=None, ge=0)
    headshot_kills: int | None = Field(default=None, ge=0)
    time_survived: float | None = Field(default=None, ge=0.0)


class MatchDetailResponse(BaseModel):
    platform: str
    match_id: str
    state: ServingState
    ended_at: str | None = None
    map_name: str | None = None
    game_mode: str | None = None
    duration_seconds: int | None = Field(default=None, ge=0)
    participants: list[MatchParticipantSummary] = Field(default_factory=list)
    provenance: AnalysisProvenance | None = None


class WeaponAnalyticsCollection(BaseModel):
    platform: str
    player_name: str
    state: ServingState
    # recent matches still being ingested; 0 means the analytics are final (a "partial" state
    # then reflects matches whose telemetry had issues, not work in progress)
    pending_match_count: int = Field(default=0, ge=0)
    provenance: AnalysisProvenance
    weapons: list[WeaponAnalytics] = Field(default_factory=list)


class AttachmentAnalyticsCollection(BaseModel):
    platform: str
    player_name: str
    weapon_item_id: str
    state: ServingState
    pending_match_count: int = Field(default=0, ge=0)
    provenance: AnalysisProvenance
    attachments: list[AttachmentAnalytics] = Field(default_factory=list)


# --- Spatial combat telemetry (telemetry_version >= 2). World units are centimetres. ---

CombatKind = Literal["kill", "knock"]


class MapPoint(BaseModel):
    x: float
    y: float


class CombatEventSummary(BaseModel):
    kind: CombatKind
    elapsed_seconds: float | None = None
    attacker_account_id: str
    attacker_name: str
    attacker_position: MapPoint | None = None
    victim_account_id: str
    victim_name: str
    victim_position: MapPoint | None = None
    damage_causer: str
    damage_reason: str
    damage_category: str
    distance_m: float | None = Field(default=None, ge=0)
    is_headshot: bool
    is_suicide: bool


class RoutePoint(BaseModel):
    t: int = Field(ge=0)
    x: float
    y: float


class PlayerTrackSummary(BaseModel):
    account_id: str
    landing: MapPoint | None = None
    route: list[RoutePoint] = Field(default_factory=list)


class MatchCombatResponse(BaseModel):
    """Combat map data for one match, from the perspective of `account_id` (optional)."""

    platform: str
    match_id: str
    state: ServingState
    map_name: str | None = None
    account_id: str | None = None
    team_account_ids: list[str] = Field(default_factory=list)
    events: list[CombatEventSummary] = Field(default_factory=list)
    # routes: the requested player's team; landing-only entries for everyone else
    tracks: list[PlayerTrackSummary] = Field(default_factory=list)
    damage_dealt: float | None = Field(default=None, ge=0)
    damage_taken: float | None = Field(default=None, ge=0)


class DistanceBand(BaseModel):
    label: str
    min_m: float = Field(ge=0)
    max_m: float | None = None
    kills: int = Field(ge=0)


class CauseCount(BaseModel):
    category: str
    damage_causer: str
    count: int = Field(ge=0)


class OpponentCount(BaseModel):
    account_id: str
    player_name: str
    count: int = Field(ge=0)


class WeaponCombatSummary(BaseModel):
    damage_causer: str
    kills: int = Field(ge=0)
    knocks: int = Field(ge=0)
    headshot_kills: int = Field(ge=0)
    average_kill_distance_m: float | None = Field(default=None, ge=0)
    longest_kill_m: float | None = Field(default=None, ge=0)


class MatchCombatPoints(BaseModel):
    match_id: str
    map_name: str | None = None
    placement: int | None = None
    landing: MapPoint | None = None
    kills: list[MapPoint] = Field(default_factory=list)
    deaths: list[MapPoint] = Field(default_factory=list)


class PlayerCombatResponse(BaseModel):
    """Recent-match combat analytics derived from spatial telemetry."""

    platform: str
    player_name: str
    account_id: str
    state: ServingState
    sample_size: int = Field(ge=0)
    analyzed_match_count: int = Field(ge=0)
    kills: int = Field(ge=0)
    knocks: int = Field(ge=0)
    deaths: int = Field(ge=0)
    headshot_kills: int = Field(ge=0)
    headshot_kill_rate: float | None = Field(default=None, ge=0, le=1)
    average_kill_distance_m: float | None = Field(default=None, ge=0)
    longest_kill_m: float | None = Field(default=None, ge=0)
    average_first_kill_seconds: float | None = Field(default=None, ge=0)
    average_death_seconds: float | None = Field(default=None, ge=0)
    distance_bands: list[DistanceBand] = Field(default_factory=list)
    death_causes: list[CauseCount] = Field(default_factory=list)
    victims: list[OpponentCount] = Field(default_factory=list)
    killers: list[OpponentCount] = Field(default_factory=list)
    weapons: list[WeaponCombatSummary] = Field(default_factory=list)
    matches: list[MatchCombatPoints] = Field(default_factory=list)


# --- 2D replay (telemetry_version >= 2) ---


class ZoneSample(BaseModel):
    t: int = Field(ge=0)
    blue: MapPoint | None = None
    blue_radius: float | None = Field(default=None, ge=0)
    white: MapPoint | None = None
    white_radius: float | None = Field(default=None, ge=0)


class ReplayPlayer(BaseModel):
    account_id: str
    player_name: str
    team_id: int | None = None
    placement: int | None = None
    landing: MapPoint | None = None
    route: list[RoutePoint] = Field(default_factory=list)
    # last death, kept for older clients; `death_times` lists every death (respawn modes revive players)
    death_seconds: float | None = Field(default=None, ge=0)
    death_times: list[float] | None = None


class MatchReplayResponse(BaseModel):
    platform: str
    match_id: str
    state: ServingState
    map_name: str | None = None
    duration_seconds: int | None = Field(default=None, ge=0)
    account_id: str | None = None
    players: list[ReplayPlayer] = Field(default_factory=list)
    events: list[CombatEventSummary] = Field(default_factory=list)
    zones: list[ZoneSample] = Field(default_factory=list)


# --- Mastery (PUBG API /players/{id}/weapon_mastery, /survival_mastery) ---


class MasteryStat(BaseModel):
    total: float | None = None
    average: float | None = None
    career_best: float | None = None
    last_match: float | None = None


class SurvivalMasterySummary(BaseModel):
    level: int | None = Field(default=None, ge=0)
    tier: int | None = Field(default=None, ge=0)
    xp: int | None = Field(default=None, ge=0)
    total_matches_played: int | None = Field(default=None, ge=0)
    # keys: damageDealt, damageTaken, timeSurvived, distanceTotal, healed, revived, teammatesRevived,
    # position, top10, hotDropLandings, airDropsCalled, enemyCratesLooted, throwablesThrown …
    stats: dict[str, MasteryStat] = Field(default_factory=dict)


class WeaponMasterySummary(BaseModel):
    weapon_item_id: str
    level: int | None = Field(default=None, ge=0)
    tier: int | None = Field(default=None, ge=0)
    xp: int | None = Field(default=None, ge=0)
    kills: int | None = Field(default=None, ge=0)
    defeats: int | None = Field(default=None, ge=0)
    groggies: int | None = Field(default=None, ge=0)
    damage: float | None = Field(default=None, ge=0)
    headshots: int | None = Field(default=None, ge=0)
    longest_defeat_m: float | None = Field(default=None, ge=0)
    most_kills_in_game: int | None = Field(default=None, ge=0)
    most_damage_in_game: float | None = Field(default=None, ge=0)


class PlayerMasteryResponse(BaseModel):
    platform: str
    account_id: str
    player_name: str
    season_id: str | None = None
    survival: SurvivalMasterySummary | None = None
    weapons: list[WeaponMasterySummary] = Field(default_factory=list)


# --- Leaderboards (PUBG API /shards/{platform-region}/leaderboards/{season}/{mode}) ---


class LeaderboardEntry(BaseModel):
    rank: int = Field(ge=1)
    account_id: str
    player_name: str
    rank_points: float | None = None
    tier: str | None = None
    sub_tier: str | None = None
    games: int | None = Field(default=None, ge=0)
    wins: int | None = Field(default=None, ge=0)
    kills: int | None = Field(default=None, ge=0)
    # PUBG's leaderboard sends kda/killDeathRatio as 0 placeholders and no deaths; null = not provided
    kda: float | None = Field(default=None, ge=0)
    average_kills: float | None = Field(default=None, ge=0)
    average_damage: float | None = Field(default=None, ge=0)
    average_rank: float | None = Field(default=None, ge=0)


class LeaderboardResponse(BaseModel):
    shard: str
    season_id: str
    game_mode: str
    updated_at: str
    entries: list[LeaderboardEntry] = Field(default_factory=list)


ThemeModeLiteral = Literal["system", "light", "dark"]


class DefaultPlayerInfo(BaseModel):
    platform: str
    account_id: str
    player_name: str | None = None


class AccountPreferencesResponse(BaseModel):
    theme_mode: ThemeModeLiteral = "system"
    default_player: DefaultPlayerInfo | None = None


class UpdatePreferencesRequest(BaseModel):
    theme_mode: ThemeModeLiteral = "system"
    default_player: DefaultPlayerInfo | None = None


class FavoritePlayerItem(BaseModel):
    platform: str
    account_id: str
    player_name: str | None = None
    created_at: str | None = None


class FavoritePlayersResponse(BaseModel):
    items: list[FavoritePlayerItem] = Field(default_factory=list)


class AddFavoriteRequest(BaseModel):
    platform: str
    account_id: str


class RecentPlayerSearchItem(BaseModel):
    platform: str
    account_id: str
    player_name: str | None = None
    last_searched_at: str | None = None
    search_count: int = 1


class RecentPlayerSearchesResponse(BaseModel):
    items: list[RecentPlayerSearchItem] = Field(default_factory=list)


class RecordSearchRequest(BaseModel):
    platform: str
    account_id: str


class AccountOperationStatus(BaseModel):
    status: str
    count: int | None = None


ComparisonKindLiteral = Literal["weapon", "attachment"]


class CreateSavedComparisonRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=80)
    comparison_kind: ComparisonKindLiteral
    platform: str
    account_id: str
    parent_weapon_item_id: str | None = None
    item_ids: list[str] = Field(min_length=2, max_length=4)


class UpdateSavedComparisonRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=80)


class SavedComparisonItem(BaseModel):
    comparison_id: str
    title: str
    comparison_kind: ComparisonKindLiteral
    platform: str
    account_id: str
    player_name: str | None = None
    parent_weapon_item_id: str | None = None
    item_ids: list[str]
    created_at: str
    updated_at: str


class SavedComparisonsResponse(BaseModel):
    items: list[SavedComparisonItem] = Field(default_factory=list)

# --- Site notices (공지사항) ---


class NoticeItem(BaseModel):
    notice_id: str
    title: str
    body: str
    pinned: bool = False
    published: bool = False
    published_at: str | None = None
    created_at: str
    updated_at: str


class NoticesResponse(BaseModel):
    items: list[NoticeItem] = Field(default_factory=list)


class NoticeWriteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=120)
    body: str = Field(min_length=1, max_length=10000)
    pinned: bool = False
    published: bool = False


PatchDirection = Literal["buff", "nerf", "adjusted", "new"]


class PatchChangeItem(BaseModel):
    """One weapon/attachment change copied from the official Korean patch note (ADR-0005)."""

    group: str
    items: list[str]
    stat: str
    before: str | None = None
    after: str
    direction: PatchDirection
    source_line: str


class PatchNoteItem(BaseModel):
    news_id: str
    version: str
    title: str
    source_url: str
    published_on: str
    status: Literal["published", "review"]
    sections: list[str]
    changes: list[PatchChangeItem]
    # administrator view only (empty on public reads): official lines the rules could not structure
    unparsed: list[str]


class PatchNotesResponse(BaseModel):
    items: list[PatchNoteItem] = Field(default_factory=list)


class MapCell(BaseModel):
    """Count in one grid cell; (x, y) are cell indexes, cell size is `cell_cm` world units (cm)."""

    x: int
    y: int
    n: int = Field(ge=0)


class MapWeaponStat(BaseModel):
    damage_causer: str
    kills: int = Field(ge=0)
    headshot_kills: int = Field(ge=0)
    median_distance_m: float | None = None


class MapSample(BaseModel):
    """What the numbers are based on: matches this site collected (not all of PUBG)."""

    matches: int = Field(ge=0)
    landings: int = Field(ge=0)
    deaths: int = Field(ge=0)
    first_at: str | None = None
    last_at: str | None = None


class MapOverviewResponse(BaseModel):
    map_name: str
    cell_cm: int
    thin: bool
    sample: MapSample
    landings: list[MapCell] = Field(default_factory=list)
    deaths: list[MapCell] = Field(default_factory=list)
    weapons: list[MapWeaponStat] = Field(default_factory=list)
    kill_distance_median_m: float | None = None
    kill_distance_p90_m: float | None = None


class WeaponRankingItem(BaseModel):
    weapon_item_id: str
    uses: int = Field(ge=0)
    attacks: int = Field(ge=0)
    kills: int = Field(ge=0)
    damage: float = Field(ge=0)
    average_placement: float | None = None
    top10_rate: float | None = None


class WeaponRankingResponse(BaseModel):
    """Sample = matches this site collected (not all of PUBG); weapons under min_uses are hidden."""

    ready: bool = True  # false while the first aggregate is still being computed in the background
    computed_at: str | None = None
    matches: int = Field(ge=0)
    min_uses: int = Field(ge=1)
    items: list[WeaponRankingItem] = Field(default_factory=list)


class MapSummaryItem(BaseModel):
    map_name: str
    matches: int = Field(ge=0)
    first_at: str | None = None
    last_at: str | None = None


class MapListResponse(BaseModel):
    items: list[MapSummaryItem] = Field(default_factory=list)


PubgLimitSource = Literal["override", "observed", "configured"]


class PubgUsageHour(BaseModel):
    """PUBG calls in one UTC hour (``hour`` = YYYYMMDDHH)."""

    hour: str
    metered: int = Field(ge=0, description="Rate-limited calls (players, seasons, lifetime, mastery, leaderboards)")
    matches: int = Field(ge=0, description="/matches calls (not rate limited)")
    telemetry: int = Field(ge=0, description="Telemetry downloads (not rate limited)")
    throttled: int = Field(ge=0, description="Rate-limited calls PUBG answered with 429")


class PubgUsageResponse(BaseModel):
    """Administrator view of the shared PUBG request budget."""

    available: bool = Field(description="False when the shared budget store is unavailable")
    limit_per_minute: int = Field(ge=1)
    interactive_reserve: int = Field(ge=0)
    limit_source: PubgLimitSource
    configured_limit_per_minute: int = Field(ge=1)
    override_limit_per_minute: int | None = None
    observed_limit_per_minute: int | None = Field(default=None, description="Last X-RateLimit-Limit PUBG sent")
    observed_remaining: int | None = Field(default=None, description="Last X-RateLimit-Remaining PUBG sent")
    observed_reset_at: int | None = Field(default=None, description="Last X-RateLimit-Reset (unix seconds)")
    observed_at: int | None = Field(default=None, description="When those headers were seen (unix seconds)")
    window_used: int = Field(ge=0, description="Rate-limited calls in the current 60 s window")
    blocked_seconds: float = Field(ge=0, description="Seconds until PUBG accepts calls again (0 = not blocked)")
    hourly: list[PubgUsageHour] = Field(default_factory=list, description="Last 24 UTC hours, oldest first")


class PubgLimitOverrideRequest(BaseModel):
    """Per-minute limit set by an administrator (e.g. after PUBG approves a raise); null clears it."""

    model_config = ConfigDict(extra="forbid")

    limit_per_minute: int | None = Field(default=None, ge=1, le=100000)


class TrafficPathCount(BaseModel):
    path: str
    count: int = Field(ge=0)


class TrafficReferrerCount(BaseModel):
    host: str
    count: int = Field(ge=0)


class TrafficWindow(BaseModel):
    """One window (24h / 7d) of the Apache-log traffic summary."""

    covered_since: int = Field(description="Earliest log line the window used (unix seconds)")
    visitors_since: int = Field(description="Visitors are counted from here (real client addresses, unix seconds)")
    requests: int = Field(ge=0)
    visitors: int = Field(ge=0, description="Approximate: distinct client addresses")
    bytes: int = Field(ge=0)
    status: dict[str, int]
    bots: int = Field(ge=0)
    humans: int = Field(ge=0)
    top_paths: list[TrafficPathCount]
    top_referrers: list[TrafficReferrerCount]


class TrafficSummaryResponse(BaseModel):
    """Administrator view of site traffic, published by the host timer into Redis."""

    available: bool = Field(description="False when no valid summary is stored")
    stale: bool = Field(default=False, description="generated_at is older than 15 minutes")
    generated_at: int | None = None
    windows: dict[str, TrafficWindow] | None = None


class ArchivedPlayerItem(BaseModel):
    platform: str
    account_id: str
    player_name: str
    kind: Literal["default", "favorite"]
    archived_matches: int = Field(ge=0, description="Stored matches (ingestion complete)")
    last_checked_at: str | None = None


class ArchiveStatusResponse(BaseModel):
    items: list[ArchivedPlayerItem] = Field(default_factory=list)
    favorites_cap: int = Field(ge=0, description="Most favourites the sweep keeps up to date per member")


class RankHistoryPoint(BaseModel):
    date: str
    game_mode: str
    rank_point: float | None = None
    tier: str | None = None
    sub_tier: str | None = None
    rounds_played: int | None = None


class RankHistoryResponse(BaseModel):
    platform: str
    account_id: str
    player_name: str
    season_id: str | None = None
    points: list[RankHistoryPoint] = Field(default_factory=list)


class MaintenanceStatusResponse(BaseModel):
    """Public state of the service maintenance mode (administrators may still use the site)."""

    enabled: bool
    message: str | None = Field(default=None, max_length=300)
    until: str | None = Field(default=None, description="Planned end, ISO-8601")


class MaintenanceAdminResponse(MaintenanceStatusResponse):
    set_by: str | None = None
    set_at: str | None = None
    expires_in_seconds: int | None = Field(default=None, description="Dead-man expiry: the mode ends by itself")


class MaintenanceRequest(BaseModel):
    """Turn maintenance on (or update it)."""

    model_config = ConfigDict(extra="forbid")

    message: str = Field(default="", max_length=300)
    until: str | None = Field(default=None, description="Planned end, ISO-8601, in the future")
    ttl_minutes: int | None = Field(default=None, ge=1, le=1440, description="Expiry; defaults to the end time or 6 h")
