from __future__ import annotations

import hashlib
from collections.abc import Callable, Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from pubg_insight.acquisition import HumanVerificationRequired
from pubg_insight.analytics.metrics import (
    METRIC_DEFINITION_VERSION,
    PARSER_VERSION,
    attachment_metrics,
    weapon_metrics,
)
from pubg_insight.api.contract import (
    AnalysisProvenance,
    AttachmentAnalytics,
    AttachmentAnalyticsCollection,
    LeaderboardResponse,
    LifetimeSummaryResponse,
    MatchCombatResponse,
    MatchDetailResponse,
    MatchParticipantSummary,
    MatchReplayResponse,
    ParticipantWeaponSummary,
    PlayerCombatResponse,
    PlayerMasteryResponse,
    PlayerRefreshResponse,
    PlayerSummaryResponse,
    RankedSummaryResponse,
    RecentMatchesResponse,
    RecentMatchSummary,
    SeasonSummaryResponse,
    ServingState,
    WeaponAnalytics,
    WeaponAnalyticsCollection,
)
from pubg_insight.domain.ingestion import (
    DISCOVERY_MAX_MATCHES,
    HEADER_ONLY_STATUS,
    INFORMATIONAL_ISSUE_CODES,
    MATCH_STATS_VERSION,
    MODE_MATCH_TYPES,
    MODE_MATCH_WINDOW,
    RECENT_MATCH_WINDOW,
    PlayerSnapshot,
)
from pubg_insight.observability import emit_event
from pubg_insight.pubg.client import LEADERBOARD_SHARDS, PubgClient
from pubg_insight.pubg.errors import (
    PubgNotFoundError,
    PubgPrivacyProtectedError,
    PubgTransientError,
    PubgValidationError,
)
from pubg_insight.pubg.ingestion import schedule_match_ingestion
from pubg_insight.pubg.mastery_normalizer import (
    normalize_leaderboard,
    normalize_survival_mastery,
    normalize_weapon_mastery,
)
from pubg_insight.pubg.normalizer import normalize_player_document
from pubg_insight.pubg.stats_normalizer import (
    normalize_lifetime_summary_document,
    normalize_ranked_summary_document,
    normalize_season_summary_document,
    resolve_current_season_id,
)
from pubg_insight.pubg.validation import validate_platform, validate_player_name
from pubg_insight.repositories.ingestion import (
    IngestionRepository,
    MatchHeader,
    ServingCacheSnapshot,
)
from pubg_insight.services import combat

LEADERBOARD_GAME_MODES = frozenset({"solo", "solo-fpp", "duo", "duo-fpp", "squad", "squad-fpp"})
# PUBG updates leaderboards every 2 hours; serve a snapshot for up to 30 minutes before refreshing.
LEADERBOARD_TTL_SECONDS = 30 * 60
LEADERBOARD_MISSING_TTL_SECONDS = 5 * 60
# weapon/attachment analytics L1 payload shape (attack_count/hit_count/pending_match_count added)
ANALYTICS_CACHE_SHAPE = "a2"
from pubg_insight.serving.refresh import RefreshCooldown
from pubg_insight.serving.response_cache import (
    TTL_ANALYTICS,
    TTL_MATCH_DETAIL_FINAL,
    TTL_MATCH_DETAIL_PROGRESS,
    TTL_RECENT_MATCHES_PROGRESS,
    TTL_RECENT_MATCHES_READY,
    ResponseCache,
    attachment_analytics_key,
    match_combat_key,
    match_detail_key,
    player_combat_key,
    recent_matches_key,
    weapon_analytics_key,
)
from pubg_insight.serving.single_flight import SingleFlight, get_single_flight
from pubg_insight.settings import load_settings
from pubg_insight.telemetry.combat import (
    MIN_SERVED_TELEMETRY_VERSION,
    REPARSE_RETENTION_DAYS,
    TELEMETRY_VERSION,
)


def validate_mode_filter(match_type: str | None, game_mode: str | None) -> tuple[str | None, str | None]:
    """Per-mode recent-list filter: both or neither; ranked/normal × a known game mode."""
    if match_type is None and game_mode is None:
        return None, None
    if match_type is None or game_mode is None:
        raise PubgValidationError("match_type and game_mode must be given together")
    mt = match_type.strip().lower()
    gm = game_mode.strip().lower()
    if mt not in MODE_MATCH_TYPES:
        raise PubgValidationError("match_type must be 'competitive' or 'official'")
    if gm not in LEADERBOARD_GAME_MODES:
        raise PubgValidationError("game_mode must be one of solo, solo-fpp, duo, duo-fpp, squad, squad-fpp")
    return mt, gm


def _has_real_issues(issues: Any) -> bool:
    """Whether any recorded issue means the analysis is actually incomplete."""
    return any(getattr(i, "issue_code", None) not in INFORMATIONAL_ISSUE_CODES for i in (issues or []))


def _ranked_payload_predates_tier_fix(payload: dict[str, Any]) -> bool:
    modes = payload.get("game_modes")
    return isinstance(modes, list) and any(isinstance(m, dict) and "sub_tier" not in m for m in modes)


class PlayerPrivacyProtectedError(Exception):
    """The player exists but PUBG hides the account (privacy protection): nothing can be shown."""


class PlayerNotFoundError(Exception):
    """Raised when a requested player cannot be found upstream or in persistence."""


class MatchNotFoundError(Exception):
    """Raised when a requested match cannot be found in persistence."""


def telemetry_serving(version: int | None, created_at: str | None) -> tuple[bool, bool, bool]:
    """(servable, fresh, reparse) for a match's spatial telemetry.

    Rows older than the current parser stay servable; they are re-parsed only while PUBG still has the match.
    """
    servable = version is not None and version >= MIN_SERVED_TELEMETRY_VERSION
    fresh = version is not None and version >= TELEMETRY_VERSION
    try:
        born = datetime.fromisoformat(created_at) if created_at else None
        if born is not None and born.tzinfo is None:
            born = born.replace(tzinfo=UTC)
    except ValueError:
        born = None
    in_retention = born is not None and datetime.now(UTC) - born < timedelta(days=REPARSE_RETENTION_DAYS)
    return servable, fresh, (not servable) or (not fresh and in_retention)


class ProductService:
    """Service managing public product API read-through, serving states, and analytics."""

    def __init__(
        self,
        repository: IngestionRepository,
        pubg_client: PubgClient | None = None,
        ingestion_service: Any = None,
        summary_refresh_enqueuer: Callable[[str, str, str, str | None], Any] | None = None,
        player_refresh_enqueuer: Callable[[str, str], Any] | None = None,
        response_cache: ResponseCache | None = None,
        single_flight: SingleFlight | None = None,
        allow_acquisition: bool = True,
    ) -> None:
        self._response_cache = response_cache
        self._single_flight: SingleFlight | None = single_flight
        self._repository = repository
        self._pubg_client = pubg_client
        self._ingestion_service = ingestion_service
        self._summary_refresh_enqueuer = summary_refresh_enqueuer
        self._player_refresh_enqueuer = player_refresh_enqueuer
        self._settings = load_settings()
        self._allow_acquisition = allow_acquisition

    def resolve_player(
        self,
        platform: str,
        player_name: str,
        refresh: bool = False,
    ) -> PlayerSummaryResponse:
        """Resolve player identity through persisted cache or bounded upstream read-through."""
        platform = validate_platform(platform)
        player_name = validate_player_name(player_name)

        existing = self._repository.load_player_by_name(platform, player_name)
        if not refresh and existing is not None:
            if self._player_snapshot_is_stale(existing):
                self._enqueue_player_refresh(platform, player_name)
                return self._build_player_summary(existing, force_state="stale")
            return self._build_player_summary(existing)

        if self._pubg_client is None:
            if existing is not None:
                return self._build_player_summary(existing, force_state="stale")
            raise PlayerNotFoundError(f"Player '{player_name}' not found on platform '{platform}'")

        try:
            if refresh or existing is not None:
                snapshot = self._lookup_player(platform, player_name)
            else:
                snapshot = self._flight().run(
                    f"player:{platform}:{player_name.lower()}",
                    lambda: self._lookup_player(platform, player_name),
                    lambda: self._repository.load_player_by_name(platform, player_name),
                )
            merged = self._store_match_refs(platform, snapshot.account_id, snapshot.match_ids)
            self._schedule_matches(platform, snapshot.account_id, merged)

            return PlayerSummaryResponse(
                platform=platform,
                player_name=snapshot.player_name,
                state="pending",
                discovered_match_count=len(snapshot.match_ids[:RECENT_MATCH_WINDOW]),
                ready_match_count=0,
                partial_match_count=0,
                updated_at=datetime.now(UTC).isoformat(),
            )
        except PubgPrivacyProtectedError as exc:
            raise PlayerPrivacyProtectedError(
                f"Player '{player_name}' is privacy protected on platform '{platform}'"
            ) from exc
        except PubgNotFoundError as exc:
            raise PlayerNotFoundError(
                f"Player '{player_name}' not found on platform '{platform}'"
            ) from exc
        except Exception:
            if existing is not None:
                return self._build_player_summary(existing, force_state="stale")
            raise

    def _resolve_player_identity(
        self,
        platform: str,
        player_name: str,
    ) -> PlayerSnapshot:
        platform = validate_platform(platform)
        player_name = validate_player_name(player_name)

        existing = self._repository.load_player_by_name(platform, player_name)
        if existing is not None:
            if self._player_snapshot_is_stale(existing):
                self._enqueue_player_refresh(platform, existing.player_name)
            return existing

        if self._pubg_client is None:
            raise PlayerNotFoundError(
                f"Player '{player_name}' not found on platform '{platform}'"
            )

        try:
            return self._flight().run(
                f"player:{platform}:{player_name.lower()}",
                lambda: self._lookup_player(platform, player_name),
                lambda: self._repository.load_player_by_name(platform, player_name),
            )
        except PubgPrivacyProtectedError as exc:
            raise PlayerPrivacyProtectedError(
                f"Player '{player_name}' is privacy protected on platform '{platform}'"
            ) from exc
        except PubgNotFoundError as exc:
            raise PlayerNotFoundError(
                f"Player '{player_name}' not found on platform '{platform}'"
            ) from exc

    def _flight(self) -> SingleFlight:
        # Followers may sleep too; release reads before acquiring/waiting on the flight.
        self._release_for_upstream()
        if self._single_flight is None:
            self._single_flight = get_single_flight()
        return self._single_flight

    def _commit_now(self) -> None:
        commit = getattr(self._repository, "commit", None)
        if callable(commit):
            commit()

    def _release_for_upstream(self) -> None:
        release = getattr(self._repository, "release_for_upstream", None)
        if callable(release):
            release()

    def _lookup_player(self, platform: str, player_name: str) -> PlayerSnapshot:
        """One rate-limited PUBG player lookup, stored and committed before other waiters read it."""
        client = self._require_pubg_client()
        player_doc = client.get_player(platform, player_name)
        snapshot = normalize_player_document(player_doc, platform=platform, max_matches=DISCOVERY_MAX_MATCHES)
        self._repository.upsert_player(snapshot)
        self._store_match_refs(platform, snapshot.account_id, snapshot.match_ids)
        self._commit_now()
        return snapshot

    def _store_match_refs(self, platform: str, account_id: str, match_ids: Sequence[str]) -> tuple[str, ...]:
        """Merge discovery into stored history (older matches are kept, never re-fetched)."""
        merge = getattr(self._repository, "merge_player_match_refs", None)
        if callable(merge):
            return tuple(merge(platform, account_id, match_ids))
        self._repository.replace_player_match_refs(platform, account_id, match_ids)
        return tuple(match_ids)

    def _schedule_matches(self, platform: str, account_id: str, match_ids: Sequence[str]) -> None:
        unknown = getattr(self._repository, "unknown_match_ids", None)
        schedule_match_ingestion(
            match_ids,
            enqueue_full=lambda match_id: self._enqueue_match(platform, match_id, account_id),
            enqueue_header=lambda match_id: self._enqueue_match_header(platform, match_id),
            unknown_ids=unknown if callable(unknown) else (lambda ids: list(ids)),
        )

    def _require_pubg_client(self) -> PubgClient:
        if not self._allow_acquisition:
            raise HumanVerificationRequired()
        if self._pubg_client is None:
            raise PubgTransientError("PUBG upstream client is unavailable")
        self._release_for_upstream()
        return self._pubg_client

    @staticmethod
    def _as_utc(value: datetime) -> datetime:
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)

    def _cache_is_fresh(self, snapshot: ServingCacheSnapshot) -> bool:
        return self._as_utc(snapshot.expires_at) > datetime.now(UTC)

    def _load_cache(self, cache_key: str) -> ServingCacheSnapshot | None:
        loader = getattr(self._repository, "load_serving_cache_snapshot", None)
        if not callable(loader):
            return None
        return loader(cache_key)

    def _store_cache(
        self,
        *,
        cache_key: str,
        kind: str,
        platform: str,
        account_id: str | None,
        season_id: str | None,
        payload: dict[str, Any],
        ttl_seconds: int,
    ) -> None:
        storer = getattr(self._repository, "upsert_serving_cache_snapshot", None)
        if not callable(storer):
            return
        fetched_at = datetime.now(UTC)
        storer(
            cache_key=cache_key,
            kind=kind,
            platform=platform,
            account_id=account_id,
            season_id=season_id,
            payload=payload,
            fetched_at=fetched_at,
            expires_at=fetched_at + timedelta(seconds=ttl_seconds),
        )

    @staticmethod
    def _current_season_cache_key(platform: str) -> str:
        return f"current-season:{platform}"

    @staticmethod
    def _summary_cache_key(
        kind: str,
        platform: str,
        account_id: str,
        season_id: str | None = None,
    ) -> str:
        if season_id is None:
            return f"{kind}:{platform}:{account_id}"
        return f"{kind}:{platform}:{account_id}:{season_id}"

    def _player_snapshot_is_stale(self, player: PlayerSnapshot) -> bool:
        if player.updated_at is None:
            return False
        age = datetime.now(UTC) - self._as_utc(player.updated_at)
        return age >= timedelta(seconds=self._settings.pubg_player_refresh_seconds)

    def _enqueue_player_refresh(self, platform: str, player_name: str) -> None:
        if not self._allow_acquisition:
            return
        if self._player_refresh_enqueuer is not None:
            self._player_refresh_enqueuer(platform, player_name)
            return
        try:
            from redis.exceptions import RedisError

            from pubg_insight.jobs.queue import enqueue_player_ingestion

            enqueue_player_ingestion(platform, player_name)
        except (RedisError, OSError, RuntimeError) as err:
            emit_event(
                service="api",
                level="WARN",
                event="rq_player_refresh_enqueue_failed",
                environment=self._settings.environment,
                error_code=type(err).__name__,
            )

    # ------------------------------------------------------------------ manual refresh

    REFRESHED_SUMMARIES = ("season", "ranked", "lifetime", "mastery")

    def player_refresh_status(self, platform: str, player_name: str, cooldown: RefreshCooldown) -> PlayerRefreshResponse:
        """How long until this player can be refreshed again (never touches the PUBG API)."""
        platform = validate_platform(platform)
        player_name = validate_player_name(player_name)
        player = self._repository.load_player_by_name(platform, player_name)
        if player is None:
            raise PlayerNotFoundError(f"Player '{player_name}' not found on platform '{platform}'")
        remaining = cooldown.remaining(platform, player.player_name)
        return PlayerRefreshResponse(
            platform=platform,
            player_name=player.player_name,
            status="cooldown" if remaining else "queued",
            cooldown_seconds=cooldown.seconds,
            retry_after_seconds=remaining,
            last_updated_at=self._as_utc(player.updated_at).isoformat() if player.updated_at else None,
        )

    def request_player_refresh(self, platform: str, player_name: str, cooldown: RefreshCooldown) -> PlayerRefreshResponse:
        """Manual refresh: re-discover matches and refresh the season/ranked/lifetime/mastery
        snapshots through bounded RQ jobs. One accepted refresh per player per cooldown, shared
        by every user; the request itself never calls the PUBG API (layer 3 stays async).
        """
        if not self._allow_acquisition:
            raise HumanVerificationRequired()
        platform = validate_platform(platform)
        player_name = validate_player_name(player_name)
        player = self._repository.load_player_by_name(platform, player_name)
        if player is None:
            raise PlayerNotFoundError(f"Player '{player_name}' not found on platform '{platform}'")
        # keyed by the stored (canonical) name so different spellings share one cooldown
        decision = cooldown.acquire(platform, player.player_name)
        updated = self._as_utc(player.updated_at).isoformat() if player.updated_at else None
        if not decision.acquired:
            return PlayerRefreshResponse(
                platform=platform,
                player_name=player.player_name,
                status="cooldown",
                cooldown_seconds=cooldown.seconds,
                retry_after_seconds=decision.remaining_seconds,
                last_updated_at=updated,
            )
        self._enqueue_player_refresh(platform, player.player_name)
        for kind in self.REFRESHED_SUMMARIES:
            self._enqueue_summary_refresh(kind, platform, player.player_name, None if kind in ("lifetime", "mastery") else "current")
        if self._response_cache is not None:
            # every recent-list variant (unfiltered + each mode card) and the combat aggregate
            mode_keys = [
                recent_matches_key(platform, player.player_name, mt, gm)
                for mt in MODE_MATCH_TYPES
                for gm in sorted(LEADERBOARD_GAME_MODES)
            ]
            self._response_cache.delete(
                recent_matches_key(platform, player.player_name),
                player_combat_key(platform, player.player_name),
                *mode_keys,
            )
        emit_event(
            service="api",
            level="INFO",
            event="player_manual_refresh_queued",
            environment=self._settings.environment,
        )
        return PlayerRefreshResponse(
            platform=platform,
            player_name=player.player_name,
            status="queued",
            cooldown_seconds=cooldown.seconds,
            retry_after_seconds=decision.remaining_seconds,
            last_updated_at=updated,
        )

    def _enqueue_summary_refresh(
        self,
        kind: str,
        platform: str,
        player_name: str,
        season_id: str | None,
    ) -> None:
        if not self._allow_acquisition:
            return
        if self._summary_refresh_enqueuer is not None:
            self._summary_refresh_enqueuer(kind, platform, player_name, season_id)
            return
        try:
            from redis.exceptions import RedisError

            from pubg_insight.jobs.queue import enqueue_summary_refresh

            enqueue_summary_refresh(kind, platform, player_name, season_id)
        except (ImportError, RedisError, OSError, RuntimeError) as err:
            emit_event(
                service="api",
                level="WARN",
                event="rq_summary_refresh_enqueue_failed",
                environment=self._settings.environment,
                error_code=type(err).__name__,
                cache_kind=kind,
            )

    def _resolve_requested_season_id(
        self,
        platform: str,
        season_id: str,
        *,
        refresh: bool = False,
    ) -> tuple[str, bool]:
        if season_id != "current":
            return season_id, False

        cache_key = self._current_season_cache_key(platform)
        cached = self._load_cache(cache_key)
        if cached is not None:
            cached_season_id = cached.payload.get("season_id")
            fresh = self._cache_is_fresh(cached)
            # a refresh only re-reads the catalog once it expired (seasons change every ~2 months;
            # before, every manual refresh spent two extra budget slots on an unchanged catalog)
            if isinstance(cached_season_id, str) and cached_season_id and (fresh or not refresh):
                return cached_season_id, not fresh

        def fetch() -> str:
            client = self._require_pubg_client()
            resolved = resolve_current_season_id(client.get_seasons(platform))
            self._store_cache(
                cache_key=cache_key,
                kind="current_season",
                platform=platform,
                account_id=None,
                season_id=resolved,
                payload={"season_id": resolved},
                ttl_seconds=self._settings.pubg_current_season_cache_ttl_seconds,
            )
            self._commit_now()
            return resolved

        def reread() -> str | None:
            again = self._load_cache(cache_key)
            value = again.payload.get("season_id") if again is not None and self._cache_is_fresh(again) else None
            return value if isinstance(value, str) and value else None

        return self._flight().run(f"seasons:{platform}", fetch, reread), False

    def season_summary(
        self,
        platform: str,
        player_name: str,
        season_id: str,
        *,
        refresh: bool = False,
    ) -> SeasonSummaryResponse:
        player = self._resolve_player_identity(platform, player_name)
        resolved_season_id, catalog_stale = self._resolve_requested_season_id(
            player.platform,
            season_id,
            refresh=refresh,
        )
        cache_key = self._summary_cache_key(
            "season",
            player.platform,
            player.account_id,
            resolved_season_id,
        )
        cached = self._load_cache(cache_key)

        if not refresh and cached is not None:
            if catalog_stale:
                self._enqueue_summary_refresh(
                    "season", player.platform, player.player_name, "current"
                )
            elif not self._cache_is_fresh(cached):
                self._enqueue_summary_refresh(
                    "season",
                    player.platform,
                    player.player_name,
                    resolved_season_id,
                )
            return SeasonSummaryResponse.model_validate(cached.payload)

        if not refresh and catalog_stale:
            resolved_season_id, _ = self._resolve_requested_season_id(
                player.platform,
                "current",
                refresh=True,
            )
            cache_key = self._summary_cache_key(
                "season",
                player.platform,
                player.account_id,
                resolved_season_id,
            )
            cached = self._load_cache(cache_key)
            if cached is not None and self._cache_is_fresh(cached):
                return SeasonSummaryResponse.model_validate(cached.payload)

        client = self._require_pubg_client()
        document = client.get_player_season(
            player.platform,
            player.account_id,
            resolved_season_id,
        )
        result = normalize_season_summary_document(
            document,
            platform=player.platform,
            player_name=player.player_name,
            account_id=player.account_id,
            season_id=resolved_season_id,
        )
        self._store_cache(
            cache_key=cache_key,
            kind="season",
            platform=player.platform,
            account_id=player.account_id,
            season_id=resolved_season_id,
            payload=result.model_dump(mode="json"),
            ttl_seconds=self._settings.pubg_summary_cache_ttl_seconds,
        )
        return result

    def ranked_summary(
        self,
        platform: str,
        player_name: str,
        season_id: str,
        *,
        refresh: bool = False,
    ) -> RankedSummaryResponse:
        player = self._resolve_player_identity(platform, player_name)
        resolved_season_id, catalog_stale = self._resolve_requested_season_id(
            player.platform,
            season_id,
            refresh=refresh,
        )
        cache_key = self._summary_cache_key(
            "ranked",
            player.platform,
            player.account_id,
            resolved_season_id,
        )
        cached = self._load_cache(cache_key)
        if cached is not None and _ranked_payload_predates_tier_fix(cached.payload):
            # Snapshots normalized before the currentTier fix carry null tiers; re-read once.
            cached = None

        if not refresh and cached is not None:
            if catalog_stale:
                self._enqueue_summary_refresh(
                    "ranked", player.platform, player.player_name, "current"
                )
            elif not self._cache_is_fresh(cached):
                self._enqueue_summary_refresh(
                    "ranked",
                    player.platform,
                    player.player_name,
                    resolved_season_id,
                )
            return RankedSummaryResponse.model_validate(cached.payload)

        if not refresh and catalog_stale:
            resolved_season_id, _ = self._resolve_requested_season_id(
                player.platform,
                "current",
                refresh=True,
            )
            cache_key = self._summary_cache_key(
                "ranked",
                player.platform,
                player.account_id,
                resolved_season_id,
            )
            cached = self._load_cache(cache_key)
            if cached is not None and self._cache_is_fresh(cached):
                return RankedSummaryResponse.model_validate(cached.payload)

        client = self._require_pubg_client()
        document = client.get_player_ranked(
            player.platform,
            player.account_id,
            resolved_season_id,
        )
        result = normalize_ranked_summary_document(
            document,
            platform=player.platform,
            player_name=player.player_name,
            account_id=player.account_id,
            season_id=resolved_season_id,
        )
        self._store_cache(
            cache_key=cache_key,
            kind="ranked",
            platform=player.platform,
            account_id=player.account_id,
            season_id=resolved_season_id,
            payload=result.model_dump(mode="json"),
            ttl_seconds=self._settings.pubg_summary_cache_ttl_seconds,
        )
        return result

    def lifetime_summary(
        self,
        platform: str,
        player_name: str,
        *,
        refresh: bool = False,
    ) -> LifetimeSummaryResponse:
        player = self._resolve_player_identity(platform, player_name)
        cache_key = self._summary_cache_key(
            "lifetime",
            player.platform,
            player.account_id,
        )
        cached = self._load_cache(cache_key)

        if not refresh and cached is not None:
            if not self._cache_is_fresh(cached):
                self._enqueue_summary_refresh(
                    "lifetime",
                    player.platform,
                    player.player_name,
                    None,
                )
            return LifetimeSummaryResponse.model_validate(cached.payload)

        client = self._require_pubg_client()
        document = client.get_player_lifetime(
            player.platform,
            player.account_id,
        )
        result = normalize_lifetime_summary_document(
            document,
            platform=player.platform,
            player_name=player.player_name,
            account_id=player.account_id,
        )
        self._store_cache(
            cache_key=cache_key,
            kind="lifetime",
            platform=player.platform,
            account_id=player.account_id,
            season_id=None,
            payload=result.model_dump(mode="json"),
            ttl_seconds=self._settings.pubg_summary_cache_ttl_seconds,
        )
        return result

    def _requeue_orphans(self, player: PlayerSnapshot, missing: list[str]) -> None:
        if not self._allow_acquisition:
            return
        """Recent matches with no stored row and no active job would keep the page waiting
        forever (a killed worker leaves no trace): queue them again, throttled per match."""
        if self._ingestion_service is not None or not player.account_id:
            return
        if not load_settings().redis_url:
            return
        stale = self._repository.stale_pending_match_ids(player.match_ids[:RECENT_MATCH_WINDOW])
        missing = list(dict.fromkeys([*missing, *stale]))
        if not missing:
            return
        try:
            from redis.exceptions import RedisError

            from pubg_insight.jobs.queue import requeue_orphan_matches

            give_up = requeue_orphan_matches(player.platform, missing, player.account_id)
            for match_id in give_up:
                # resolved as partially analysed; a later manual refresh tries it again
                self._repository.mark_match_failed(player.platform, match_id, error_code="ANALYSIS_ABANDONED")
            if give_up:
                self._commit_now()
        except (ImportError, RedisError, OSError, RuntimeError) as err:
            emit_event(
                service="api",
                level="WARN",
                event="rq_enqueue_failed",
                environment=load_settings().environment,
                error_code=type(err).__name__,
            )

    def _enqueue_match(self, platform: str, match_id: str, account_id: str) -> None:
        if not self._allow_acquisition:
            return
        if self._ingestion_service is not None:
            if hasattr(self._ingestion_service, "enqueue_match_job"):
                try:
                    self._ingestion_service.enqueue_match_job(platform, match_id, account_id)
                except TypeError:
                    self._ingestion_service.enqueue_match_job(platform, match_id)
            elif callable(self._ingestion_service):
                try:
                    self._ingestion_service(platform, match_id, account_id)
                except TypeError:
                    self._ingestion_service(platform, match_id)
        else:
            try:
                from redis.exceptions import RedisError

                from pubg_insight.jobs.queue import enqueue_match_ingestion

                enqueue_match_ingestion(platform, match_id, account_id)
            except (RedisError, OSError, RuntimeError) as err:
                emit_event(
                    service="api",
                    level="WARN",
                    event="rq_enqueue_failed",
                    environment=load_settings().environment,
                    match_id=match_id,
                    error_code=type(err).__name__,
                )

    def _enqueue_match_header(self, platform: str, match_id: str) -> None:
        if not self._allow_acquisition:
            return
        """Header-only job (match document, no telemetry) for older history."""
        if self._ingestion_service is not None:
            enqueue = getattr(self._ingestion_service, "enqueue_match_header_job", None)
            if callable(enqueue):
                enqueue(platform, match_id)
            return
        try:
            from redis.exceptions import RedisError

            from pubg_insight.jobs.queue import enqueue_match_header_ingestion

            enqueue_match_header_ingestion(platform, match_id)
        except (RedisError, OSError, RuntimeError) as err:
            emit_event(
                service="api",
                level="WARN",
                event="rq_enqueue_failed",
                environment=load_settings().environment,
                match_id=match_id,
                error_code=type(err).__name__,
            )

    def _load_headers(self, match_ids: tuple[str, ...], account_id: str) -> dict[str, MatchHeader]:
        """Set-based header read (layer 2); falls back to full loads for minimal test doubles."""
        loader = getattr(self._repository, "load_match_headers", None)
        if callable(loader):
            return loader(match_ids, account_id)
        headers: dict[str, MatchHeader] = {}
        for match_id in match_ids:
            persisted = self._repository.load_persisted_match(match_id)
            if persisted is None:
                continue
            m = persisted.match
            headers[match_id] = MatchHeader(
                match_id=match_id,
                status=persisted.status,
                has_issues=_has_real_issues(persisted.issues),
                created_at=m.created_at,
                ended_at=m.ended_at,
                map_name=m.map_name,
                game_mode=m.game_mode,
                duration_seconds=m.duration_seconds,
                stats_version=m.stats_version,
                participant=next((p for p in m.participants if p.account_id == account_id), None),
                match_type=m.match_type,
            )
        return headers

    def _analytics_progress(self, refs: tuple[str, ...], account_id: str) -> tuple[ServingState, int, str]:
        """Serving state, in-flight match count and a content fingerprint for weapon/attachment analytics.

        One set-based header read replaces the former per-match full loads (N+1). State semantics are
        unchanged: complete without issues = ready; complete with issues / failed / partial = partial.
        ``pending`` counts only matches still being ingested (no row yet, or status ``pending``) — a
        ``partial`` match is final, so clients stop polling once nothing is in flight. The
        fingerprint changes whenever any ref's ingestion status changes, so it keys the L1 cache
        without explicit invalidation.
        """
        headers = self._load_headers(refs, account_id)
        ready_count = 0
        partial_count = 0
        pending_count = 0
        # response-shape version: bump when WeaponAnalytics/AttachmentAnalytics payloads change
        parts: list[str] = [ANALYTICS_CACHE_SHAPE, PARSER_VERSION, METRIC_DEFINITION_VERSION]
        for match_id in refs:
            header = headers.get(match_id)
            if header is None:
                pending_count += 1
                parts.append(f"{match_id}:-")
                continue
            parts.append(f"{match_id}:{header.status}:{int(header.has_issues)}")
            if header.status == "complete":
                if header.has_issues:
                    partial_count += 1
                else:
                    ready_count += 1
            elif header.status in ("failed", "partial"):
                partial_count += 1
            elif header.status == "pending":
                pending_count += 1

        if len(refs) == 0 or ready_count == len(refs):
            state: ServingState = "ready"
        elif ready_count > 0 or partial_count > 0:
            state = "partial"
        else:
            state = "pending"
        fingerprint = hashlib.sha256("|".join(parts).encode("utf-8")).hexdigest()[:20]
        return state, pending_count, fingerprint

    @staticmethod
    def _header_state(header: MatchHeader | None) -> ServingState:
        if header is None:
            return "pending"
        if header.status == "complete":
            return "partial" if header.has_issues else "ready"
        if header.status == HEADER_ONLY_STATUS:
            # match-document stats are final; telemetry evidence is fetched on demand
            return "ready"
        if header.status in ("failed", "partial"):
            return "partial"
        return "pending"

    def _backfill_missing_stats(self, platform: str, account_id: str, headers: dict[str, MatchHeader]) -> None:
        """Matches stored before MATCH_STATS_VERSION get a match-document-only refresh.

        Spatial telemetry (TELEMETRY_VERSION) is requested separately by the combat endpoints,
        so a plain match list never triggers telemetry downloads.
        """
        for header in headers.values():
            if (header.stats_version or 0) >= MATCH_STATS_VERSION:
                continue
            if header.status == "complete":
                self._enqueue_match(platform, header.match_id, account_id)
            elif header.status == HEADER_ONLY_STATUS:
                self._enqueue_match_header(platform, header.match_id)

    def _analysis_eta(self, remaining: int, platform: str = "", pending_ids: list[str] | None = None) -> int | None:
        try:
            from pubg_insight.serving.eta import analysis_eta_seconds

            return analysis_eta_seconds(remaining, platform=platform, pending_match_ids=pending_ids)
        except Exception:  # noqa: BLE001 - an estimate must never break the summary
            return None

    def _build_player_summary(
        self,
        player: PlayerSnapshot,
        force_state: ServingState | None = None,
    ) -> PlayerSummaryResponse:
        refs = player.match_ids[:32]
        discovered_count = len(refs)
        ready_count = 0
        partial_count = 0

        headers = self._load_headers(refs, player.account_id)
        for match_id in refs:
            item_state = self._header_state(headers.get(match_id))
            if item_state == "ready":
                ready_count += 1
            elif item_state == "partial":
                partial_count += 1

        self._requeue_orphans(player, [m for m in refs if headers.get(m) is None])
        if force_state is not None:
            state: ServingState = force_state
        elif discovered_count == 0 or ready_count == discovered_count:
            state = "ready"
        elif ready_count > 0 or partial_count > 0:
            state = "partial"
        else:
            state = "pending"

        remaining = discovered_count - ready_count - partial_count
        pending_ids = [m for m in refs if self._header_state(headers.get(m)) == "pending"]
        eta = self._analysis_eta(remaining, player.platform, pending_ids) if remaining > 0 else None

        return PlayerSummaryResponse(
            platform=player.platform,
            account_id=player.account_id,
            analysis_eta_seconds=eta,
            player_name=player.player_name,
            state=state,
            discovered_match_count=discovered_count,
            ready_match_count=ready_count,
            partial_match_count=partial_count,
            updated_at=(
                self._as_utc(player.updated_at).isoformat()
                if player.updated_at is not None
                else datetime.now(UTC).isoformat()
            ),
        )

    def recent_matches(
        self,
        platform: str,
        player_name: str,
        match_type: str | None = None,
        game_mode: str | None = None,
    ) -> RecentMatchesResponse:
        """Serve recent matches ordered by discovery position (newest first).

        Without a filter: the newest RECENT_MATCH_WINDOW matches. With match_type + game_mode:
        up to MODE_MATCH_WINDOW newest matches of that mode from the player's whole stored
        history (header-only matches included; nothing is fetched on the request path).
        """
        platform = validate_platform(platform)
        player_name = validate_player_name(player_name)
        match_type, game_mode = validate_mode_filter(match_type, game_mode)

        # Layer 1: Redis response cache
        cache_key = recent_matches_key(platform, player_name, match_type, game_mode)
        if self._response_cache is not None:
            cached = self._response_cache.get(cache_key)
            if cached is not None:
                return RecentMatchesResponse.model_validate(cached)

        # Layer 2: PostgreSQL (set-based header read, no telemetry hydration)
        player = self._repository.load_player_by_name(platform, player_name)
        if player is None:
            raise PlayerNotFoundError(f"Player '{player_name}' not found on platform '{platform}'")

        unresolved = 0
        if match_type is None:
            refs = player.match_ids[:RECENT_MATCH_WINDOW]
            headers = self._load_headers(refs, player.account_id)
        else:
            all_headers = self._load_headers(player.match_ids, player.account_id)
            picked: list[str] = []
            for match_id in player.match_ids:
                h = all_headers.get(match_id)
                if h is not None and h.status == "failed":
                    continue  # upstream refused it; never counted as "still collecting"
                if h is None or h.match_type is None or h.game_mode is None:
                    # not stored yet (or stored before match_type): its mode is still unknown
                    unresolved += 1
                    continue
                if h.match_type == match_type and h.game_mode == game_mode and len(picked) < MODE_MATCH_WINDOW:
                    picked.append(match_id)
            refs = tuple(picked)
            headers = {m: all_headers[m] for m in refs}
            self._backfill_missing_stats(platform, player.account_id, all_headers)
        match_summaries: list[RecentMatchSummary] = []
        ready_count = 0
        partial_count = 0

        for match_id in refs:
            header = headers.get(match_id)
            item_state = self._header_state(header)
            if item_state == "ready":
                ready_count += 1
            elif item_state == "partial":
                partial_count += 1
            if header is None:
                match_summaries.append(RecentMatchSummary(match_id=match_id, state="pending"))
                continue
            me = header.participant
            match_summaries.append(
                RecentMatchSummary(
                    match_id=match_id,
                    state=item_state,
                    ended_at=header.ended_at or header.created_at,
                    placement=me.placement if me else None,
                    map_name=header.map_name,
                    game_mode=header.game_mode,
                    duration_seconds=header.duration_seconds,
                    match_type=header.match_type,
                    kills=me.kills if me else None,
                    damage_dealt=round(me.damage_dealt, 2) if me and me.damage_dealt is not None else None,
                    assists=me.assists if me else None,
                    dbnos=me.dbnos if me else None,
                    headshot_kills=me.headshot_kills if me else None,
                    time_survived=me.time_survived if me else None,
                )
            )

        # Layer 3 is asynchronous: only matches missing header stats are re-read upstream.
        if match_type is None:
            self._backfill_missing_stats(platform, player.account_id, headers)

        if len(refs) == 0 or ready_count == len(refs):
            state: ServingState = "ready"
        elif ready_count > 0 or partial_count > 0:
            state = "partial"
        else:
            state = "pending"
        if unresolved and len(refs) < MODE_MATCH_WINDOW:
            # older history is still being collected: the per-mode list may still grow
            state = "partial" if refs else "pending"

        response = RecentMatchesResponse(
            platform=platform,
            player_name=player.player_name,
            state=state,
            matches=match_summaries,
            match_type=match_type,  # type: ignore[arg-type]
            game_mode=game_mode,
            stored_match_count=len(player.match_ids),
            unresolved_match_count=unresolved,
        )
        if self._response_cache is not None:
            complete = state == "ready" and all(
                (h.stats_version or 0) >= MATCH_STATS_VERSION for h in headers.values()
            )
            self._response_cache.set(
                cache_key,
                response.model_dump(mode="json"),
                TTL_RECENT_MATCHES_READY if complete else TTL_RECENT_MATCHES_PROGRESS,
            )
        return response

    def match_detail(
        self,
        platform: str,
        match_id: str,
    ) -> MatchDetailResponse:
        """Serve normalized participant-aware match detail."""
        platform = validate_platform(platform)
        if not isinstance(match_id, str) or not match_id.strip():
            raise PubgValidationError("Match ID must be a non-empty string")

        cache_key = match_detail_key(platform, match_id)
        if self._response_cache is not None:
            cached = self._response_cache.get(cache_key)
            if cached is not None:
                return MatchDetailResponse.model_validate(cached)

        persisted = self._repository.load_persisted_match(match_id)
        if persisted is None:
            raise MatchNotFoundError(f"Match '{match_id}' not found on platform '{platform}'")
        stale_stats = persisted.status == "complete" and (persisted.match.stats_version or 0) < MATCH_STATS_VERSION
        if stale_stats or persisted.status == HEADER_ONLY_STATUS:
            # header-only history is upgraded to the full pipeline when someone opens it
            owner = next(iter(persisted.match.participants), None)
            if owner is not None:
                self._enqueue_match(platform, match_id, owner.account_id)

        if persisted.status == HEADER_ONLY_STATUS:
            # match stats are final; the full analysis was just queued above
            state: ServingState = "pending"
        elif persisted.status == "complete":
            state = "partial" if _has_real_issues(persisted.issues) else "ready"
        elif persisted.status in ("failed", "partial"):
            state = "partial"
        else:
            state = "pending"

        participant_summaries: list[MatchParticipantSummary] = []
        for p in persisted.match.participants:
            participant_weapon_ids = sorted(
                {
                    w.weapon_item_id
                    for w in persisted.events.weapon_uses
                    if w.player_account_id == p.account_id and w.weapon_item_id
                }
            )
            weapon_summaries: list[ParticipantWeaponSummary] = []
            for w_id in participant_weapon_ids:
                attack_ids = {
                    w.attack_id
                    for w in persisted.events.weapon_uses
                    if w.player_account_id == p.account_id and w.weapon_item_id == w_id
                }
                kills = sum(
                    1
                    for k in persisted.events.kills
                    if k.killer_account_id == p.account_id
                    and not k.is_suicide
                    and k.attack_id in attack_ids
                )
                damage = sum(
                    d.damage
                    for d in persisted.events.damage
                    if d.attacker_account_id == p.account_id
                    and d.victim_account_id != p.account_id
                    and d.attack_id in attack_ids
                )
                weapon_summaries.append(
                    ParticipantWeaponSummary(
                        weapon_item_id=w_id,
                        kills=kills,
                        damage=round(damage, 2),
                    )
                )

            participant_summaries.append(
                MatchParticipantSummary(
                    account_id=p.account_id,
                    player_name=p.player_name,
                    placement=p.placement,
                    weapons=weapon_summaries,
                    team_id=p.team_id,
                    kills=p.kills,
                    damage_dealt=round(p.damage_dealt, 2) if p.damage_dealt is not None else None,
                    assists=p.assists,
                    dbnos=p.dbnos,
                    headshot_kills=p.headshot_kills,
                    time_survived=p.time_survived,
                )
            )

        participant_summaries.sort(
            key=lambda item: (
                item.placement if item.placement is not None else 9999,
                item.player_name,
            )
        )

        ended_at = persisted.match.ended_at or persisted.match.created_at

        response = MatchDetailResponse(
            platform=platform,
            match_id=match_id,
            state=state,
            ended_at=ended_at,
            map_name=persisted.match.map_name,
            game_mode=persisted.match.game_mode,
            duration_seconds=persisted.match.duration_seconds,
            participants=participant_summaries,
        )
        if self._response_cache is not None:
            final = state == "ready" and (persisted.match.stats_version or 0) >= MATCH_STATS_VERSION
            self._response_cache.set(
                cache_key,
                response.model_dump(mode="json"),
                TTL_MATCH_DETAIL_FINAL if final else TTL_MATCH_DETAIL_PROGRESS,
            )
        return response

    # ------------------------------------------------------------------ combat telemetry

    def _telemetry_versions(self, match_ids: Sequence[str]) -> dict[str, int | None]:
        loader = getattr(self._repository, "telemetry_versions", None)
        return loader(match_ids) if callable(loader) else {}

    def match_combat(self, platform: str, match_id: str, account_id: str | None = None) -> MatchCombatResponse:
        """Combat map for one match: every kill/knock with positions, landings, the team's routes."""
        platform = validate_platform(platform)
        if not isinstance(match_id, str) or not match_id.strip():
            raise PubgValidationError("Match ID must be a non-empty string")

        cache_key = match_combat_key(platform, match_id, account_id)
        if self._response_cache is not None:
            cached = self._response_cache.get(cache_key)
            if cached is not None:
                return MatchCombatResponse.model_validate(cached)

        persisted = self._repository.load_persisted_match(match_id)
        if persisted is None:
            raise MatchNotFoundError(f"Match '{match_id}' not found on platform '{platform}'")
        telemetry_version = self._telemetry_versions([match_id]).get(match_id)
        current, fresh, reparse = telemetry_serving(telemetry_version, persisted.match.created_at)
        participants = persisted.match.participants
        me = next((p for p in participants if p.account_id == account_id), None) if account_id else None
        if persisted.status in ("complete", HEADER_ONLY_STATUS) and reparse:
            owner = me or next(iter(participants), None)
            if owner is not None:
                self._enqueue_match(platform, match_id, owner.account_id)

        team = (
            sorted(p.account_id for p in participants if me.team_id is not None and p.team_id == me.team_id)
            if me is not None and me.team_id is not None
            else ([me.account_id] if me is not None else [])
        )
        events = self._repository.load_combat_events([match_id]) if current else []
        tracks = self._repository.load_player_tracks([match_id]) if current else []

        damage_dealt = damage_taken = None
        if me is not None:
            damage_dealt = round(
                sum(d.damage for d in persisted.events.damage if d.attacker_account_id == me.account_id and d.victim_account_id != me.account_id), 1
            )
            damage_taken = round(sum(d.damage for d in persisted.events.damage if d.victim_account_id == me.account_id), 1)

        if persisted.status in ("pending", HEADER_ONLY_STATUS) or (persisted.status == "complete" and not current):
            state: ServingState = "pending"
        elif persisted.status == "complete":
            state = "ready"
        else:
            state = "partial"

        response = MatchCombatResponse(
            platform=platform,
            match_id=match_id,
            state=state,
            map_name=persisted.match.map_name,
            account_id=me.account_id if me else None,
            team_account_ids=team,
            events=[combat.event_summary(e) for e in events],
            tracks=combat.track_summaries(tracks, set(team)),
            damage_dealt=damage_dealt,
            damage_taken=damage_taken,
        )
        if self._response_cache is not None:
            self._response_cache.set(
                cache_key,
                response.model_dump(mode="json"),
                TTL_ANALYTICS if state == "ready" and not fresh and reparse else TTL_MATCH_DETAIL_FINAL if state == "ready" else TTL_MATCH_DETAIL_PROGRESS,
            )
        return response

    def match_replay(self, platform: str, match_id: str, account_id: str | None = None) -> MatchReplayResponse:
        """2D replay data: every player's ground route, all fights, and the zone timeline."""
        platform = validate_platform(platform)
        if not isinstance(match_id, str) or not match_id.strip():
            raise PubgValidationError("Match ID must be a non-empty string")
        cache_key = match_combat_key(platform, match_id, account_id).replace(":combat:", ":replay:")
        if self._response_cache is not None:
            cached = self._response_cache.get(cache_key)
            if cached is not None:
                return MatchReplayResponse.model_validate(cached)

        persisted = self._repository.load_persisted_match(match_id)
        if persisted is None:
            raise MatchNotFoundError(f"Match '{match_id}' not found on platform '{platform}'")
        telemetry_version = self._telemetry_versions([match_id]).get(match_id)
        current, fresh, reparse = telemetry_serving(telemetry_version, persisted.match.created_at)
        participants = persisted.match.participants
        if persisted.status in ("complete", HEADER_ONLY_STATUS) and reparse:
            owner = next((p for p in participants if p.account_id == account_id), None) or next(iter(participants), None)
            if owner is not None:
                self._enqueue_match(platform, match_id, owner.account_id)

        events = self._repository.load_combat_events([match_id]) if current else []
        tracks = {t.account_id: t for t in self._repository.load_player_tracks([match_id])} if current else {}
        zones = self._repository.load_match_zones(match_id) if current else []
        deaths: dict[str, list[float]] = {}
        for e in events:
            if e.kind == "kill" and e.elapsed_seconds is not None:
                deaths.setdefault(e.victim_account_id, []).append(e.elapsed_seconds)
        players = [combat.replay_player(p, tracks.get(p.account_id), deaths.get(p.account_id, []), legacy=not fresh) for p in participants]

        state: ServingState = "ready" if persisted.status == "complete" and current else "pending" if persisted.status != "failed" else "partial"
        response = MatchReplayResponse(
            platform=platform,
            match_id=match_id,
            state=state,
            map_name=persisted.match.map_name,
            duration_seconds=persisted.match.duration_seconds,
            account_id=account_id if any(p.account_id == account_id for p in participants) else None,
            players=sorted(players, key=lambda p: (p.team_id is None, p.team_id or 0, p.player_name)),
            events=[combat.event_summary(e) for e in events],
            zones=[combat.zone_sample(z) for z in zones],
        )
        if self._response_cache is not None:
            self._response_cache.set(
                cache_key,
                response.model_dump(mode="json"),
                TTL_ANALYTICS if state == "ready" and not fresh and reparse else TTL_MATCH_DETAIL_FINAL if state == "ready" else TTL_MATCH_DETAIL_PROGRESS,
            )
        return response

    def player_combat(self, platform: str, player_name: str) -> PlayerCombatResponse:
        """Recent-match combat analytics: kill distance, headshots, death causes, opponents, map points."""
        platform = validate_platform(platform)
        player_name = validate_player_name(player_name)

        cache_key = player_combat_key(platform, player_name)
        if self._response_cache is not None:
            cached = self._response_cache.get(cache_key)
            if cached is not None:
                return PlayerCombatResponse.model_validate(cached)

        player = self._repository.load_player_by_name(platform, player_name)
        if player is None:
            raise PlayerNotFoundError(f"Player '{player_name}' not found on platform '{platform}'")

        refs = player.match_ids[:32]
        headers = self._load_headers(refs, player.account_id)
        versions = self._telemetry_versions(refs)
        analyzed = [m for m in refs if (versions.get(m) or 0) >= MIN_SERVED_TELEMETRY_VERSION]
        # layer 3 (async): complete matches without spatial telemetry get a re-parse job
        for m in refs:
            h = headers.get(m)
            if h is not None and h.status == "complete" and (versions.get(m) or 0) < MIN_SERVED_TELEMETRY_VERSION:
                self._enqueue_match(platform, m, player.account_id)

        events = self._repository.load_combat_events(analyzed, player.account_id)
        tracks = self._repository.load_player_tracks(analyzed, [player.account_id])
        aggregate = combat.player_combat_aggregate(player.account_id, events, tracks, headers, analyzed)

        if not refs or len(analyzed) == len(refs):
            state: ServingState = "ready"
        elif analyzed:
            state = "partial"
        else:
            state = "pending"
        response = PlayerCombatResponse(
            platform=platform,
            player_name=player.player_name,
            account_id=player.account_id,
            state=state,
            sample_size=len(refs),
            analyzed_match_count=len(analyzed),
            **aggregate,
        )
        if self._response_cache is not None:
            self._response_cache.set(
                cache_key,
                response.model_dump(mode="json"),
                TTL_RECENT_MATCHES_READY if state == "ready" else TTL_RECENT_MATCHES_PROGRESS,
            )
        return response

    # ------------------------------------------------------------------ mastery / leaderboard

    def player_mastery(self, platform: str, player_name: str, *, refresh: bool = False) -> PlayerMasteryResponse:
        """Weapon + survival mastery. Snapshot cache (PostgreSQL) > PUBG API; stale → background refresh."""
        player = self._resolve_player_identity(platform, player_name)
        cache_key = self._summary_cache_key("mastery", player.platform, player.account_id)
        cached = self._load_cache(cache_key)
        if not refresh and cached is not None:
            if not self._cache_is_fresh(cached):
                self._enqueue_summary_refresh("mastery", player.platform, player.player_name, None)
            return PlayerMasteryResponse.model_validate(cached.payload)

        client = self._require_pubg_client()
        weapons = normalize_weapon_mastery(client.get_weapon_mastery(player.platform, player.account_id))
        try:
            survival = normalize_survival_mastery(client.get_survival_mastery(player.platform, player.account_id))
        except PubgNotFoundError:
            survival = None  # consoles without survival mastery data
        result = PlayerMasteryResponse(
            platform=player.platform,
            account_id=player.account_id,
            player_name=player.player_name,
            survival=survival,
            weapons=weapons,
        )
        self._store_cache(
            cache_key=cache_key,
            kind="mastery",
            platform=player.platform,
            account_id=player.account_id,
            season_id=None,
            payload=result.model_dump(mode="json"),
            ttl_seconds=self._settings.pubg_summary_cache_ttl_seconds,
        )
        return result

    def leaderboard(self, shard: str, game_mode: str, season_id: str = "current", *, refresh: bool = False) -> LeaderboardResponse:
        """Top-500 ranked leaderboard for a platform-region shard (PUBG refreshes it every 2 hours)."""
        if shard not in LEADERBOARD_SHARDS:
            raise PubgValidationError(f"Unsupported leaderboard shard {shard!r}")
        if game_mode not in LEADERBOARD_GAME_MODES:
            raise PubgValidationError(f"Unsupported leaderboard game mode {game_mode!r}")
        platform = LEADERBOARD_SHARDS[shard]
        resolved_season_id, catalog_stale = self._resolve_requested_season_id(platform, season_id, refresh=refresh)
        # v2: entries gained average_kills and a null KDA placeholder (older snapshots are refetched once)
        cache_key = f"leaderboard:v2:{shard}:{resolved_season_id}:{game_mode}"
        cached = self._load_cache(cache_key)
        if not refresh and cached is not None:
            if catalog_stale and season_id == "current":
                # the current-season catalog expired: a "current" refresh re-reads it (async), so a
                # season rollover is picked up instead of serving the old season's board forever
                self._enqueue_summary_refresh("leaderboard", shard, game_mode, "current")
            elif not self._cache_is_fresh(cached):
                # job arguments: (kind, shard, game_mode, season) — see jobs.ingestion.refresh_summary_job
                self._enqueue_summary_refresh("leaderboard", shard, game_mode, resolved_season_id)
            return LeaderboardResponse.model_validate(cached.payload)

        client = self._require_pubg_client()
        try:
            entries = normalize_leaderboard(client.get_leaderboard(shard, resolved_season_id, game_mode))
        except PubgNotFoundError:
            entries = []  # mode/region without a leaderboard this season
        result = LeaderboardResponse(
            shard=shard,
            season_id=resolved_season_id,
            game_mode=game_mode,
            updated_at=datetime.now(UTC).isoformat(),
            entries=entries,
        )
        self._store_cache(
            cache_key=cache_key,
            kind="leaderboard",
            platform=platform,
            account_id=None,
            season_id=resolved_season_id,
            payload=result.model_dump(mode="json"),
            # an empty board (404 or a 200 with no entries) is usually a season rollover: recheck soon instead of serving it for the full TTL
            ttl_seconds=LEADERBOARD_MISSING_TTL_SECONDS if not entries else LEADERBOARD_TTL_SECONDS,
        )
        return result

    def weapon_analytics(
        self,
        platform: str,
        player_name: str,
    ) -> WeaponAnalyticsCollection:
        """Serve player weapon analytics derived strictly from frozen analytics metrics."""
        platform = validate_platform(platform)
        player_name = validate_player_name(player_name)

        player = self._repository.load_player_by_name(platform, player_name)
        if player is None:
            raise PlayerNotFoundError(f"Player '{player_name}' not found on platform '{platform}'")

        refs = player.match_ids[:32]
        state, pending_count, fingerprint = self._analytics_progress(refs, player.account_id)
        cache_key = weapon_analytics_key(platform, player.account_id, fingerprint)
        if self._response_cache is not None:
            cached = self._response_cache.get(cache_key)
            if cached is not None:
                return WeaponAnalyticsCollection.model_validate(cached)

        sample = self._repository.load_match_sample(platform, player.account_id, limit=32)
        matches = sample.unique_matches()
        sample_size = len(matches)
        now_str = datetime.now(UTC).isoformat()

        match_times = [m.ended_at for m in matches if m.ended_at]
        window_start = min(match_times) if match_times else None
        window_end = max(match_times) if match_times else None

        collection_valid_matches = sum(
            1
            for m in matches
            if any(u.player_account_id == player.account_id for u in m.events.weapon_uses)
            and m.placement is not None
        )
        collection_partial_matches = sample_size - collection_valid_matches

        collection_provenance = AnalysisProvenance(
            sample_size=sample_size,
            valid_match_count=collection_valid_matches,
            partial_match_count=collection_partial_matches,
            window_start=window_start,
            window_end=window_end,
            updated_at=now_str,
            parser_version="1.0.0",
            metric_definition_version="1.0.0",
        )

        discovered_weapon_ids: set[str] = set()
        for m in matches:
            for u in m.events.weapon_uses:
                if u.player_account_id == player.account_id and u.weapon_item_id:
                    discovered_weapon_ids.add(u.weapon_item_id)

        sorted_weapon_ids = sorted(discovered_weapon_ids)
        weapon_items: list[WeaponAnalytics] = []
        for weapon_id in sorted_weapon_ids:
            wm = weapon_metrics(sample, player.account_id, weapon_id)
            weapon_provenance = AnalysisProvenance(
                sample_size=wm.sample_size,
                valid_match_count=wm.valid_match_count,
                partial_match_count=wm.partial_match_count,
                window_start=window_start,
                window_end=window_end,
                updated_at=now_str,
                parser_version=wm.parser_version,
                metric_definition_version=wm.metric_definition_version,
            )
            weapon_items.append(
                WeaponAnalytics(
                    provenance=weapon_provenance,
                    weapon_item_id=wm.weapon_item_id,
                    valid_match_count=wm.valid_match_count,
                    usage_match_count=wm.usage_match_count,
                    usage_rate=wm.usage_rate,
                    attack_count=wm.attack_count,
                    hit_count=wm.hit_count,
                    kills=wm.kills,
                    damage=wm.damage,
                    average_placement_when_used=wm.average_placement_when_used,
                    top10_rate_when_used=wm.top10_rate_when_used,
                )
            )

        response = WeaponAnalyticsCollection(
            platform=platform,
            player_name=player.player_name,
            state=state,
            pending_match_count=pending_count,
            provenance=collection_provenance,
            weapons=weapon_items,
        )
        if self._response_cache is not None:
            self._response_cache.set(cache_key, response.model_dump(mode="json"), TTL_ANALYTICS)
        return response

    def attachment_analytics(
        self,
        platform: str,
        player_name: str,
        weapon_item_id: str,
    ) -> AttachmentAnalyticsCollection:
        """Serve attachment analytics for a target weapon derived strictly from frozen metrics."""
        platform = validate_platform(platform)
        player_name = validate_player_name(player_name)

        player = self._repository.load_player_by_name(platform, player_name)
        if player is None:
            raise PlayerNotFoundError(f"Player '{player_name}' not found on platform '{platform}'")

        refs = player.match_ids[:32]
        state, pending_count, fingerprint = self._analytics_progress(refs, player.account_id)
        cache_key = attachment_analytics_key(platform, player.account_id, weapon_item_id, fingerprint)
        if self._response_cache is not None:
            cached = self._response_cache.get(cache_key)
            if cached is not None:
                return AttachmentAnalyticsCollection.model_validate(cached)

        sample = self._repository.load_match_sample(platform, player.account_id, limit=32)
        matches = sample.unique_matches()
        sample_size = len(matches)
        now_str = datetime.now(UTC).isoformat()

        match_times = [m.ended_at for m in matches if m.ended_at]
        window_start = min(match_times) if match_times else None
        window_end = max(match_times) if match_times else None

        weapon_valid_matches = sum(
            1
            for m in matches
            if any(
                u.player_account_id == player.account_id and u.weapon_item_id == weapon_item_id
                for u in m.events.weapon_uses
            )
            and m.placement is not None
        )
        weapon_partial_matches = sample_size - weapon_valid_matches

        collection_provenance = AnalysisProvenance(
            sample_size=sample_size,
            valid_match_count=weapon_valid_matches,
            partial_match_count=weapon_partial_matches,
            window_start=window_start,
            window_end=window_end,
            updated_at=now_str,
            parser_version="1.0.0",
            metric_definition_version="1.0.0",
        )

        discovered_attachment_ids: set[str] = set()
        for m in matches:
            for t in m.events.attachment_transitions:
                if t.player_account_id == player.account_id and t.weapon_item_id == weapon_item_id:
                    discovered_attachment_ids.add(t.attachment_item_id)

        sorted_attachment_ids = sorted(discovered_attachment_ids)
        attachment_items: list[AttachmentAnalytics] = []
        for attachment_id in sorted_attachment_ids:
            am = attachment_metrics(sample, player.account_id, weapon_item_id, attachment_id)
            attach_provenance = AnalysisProvenance(
                sample_size=sample_size,
                valid_match_count=am.weapon_usage_match_count,
                partial_match_count=sample_size - am.weapon_usage_match_count,
                window_start=window_start,
                window_end=window_end,
                updated_at=now_str,
                parser_version=am.parser_version,
                metric_definition_version=am.metric_definition_version,
            )
            attachment_items.append(
                AttachmentAnalytics(
                    provenance=attach_provenance,
                    weapon_item_id=weapon_item_id,
                    attachment_item_id=attachment_id,
                    attachment_usage_match_count=am.attachment_usage_match_count,
                    weapon_usage_match_count=am.weapon_usage_match_count,
                    attachment_usage_rate=am.attachment_usage_rate,
                    average_placement_when_used=am.average_placement_when_used,
                    top10_rate_when_used=am.top10_rate_when_used,
                )
            )

        response = AttachmentAnalyticsCollection(
            platform=platform,
            player_name=player.player_name,
            weapon_item_id=weapon_item_id,
            state=state,
            pending_match_count=pending_count,
            provenance=collection_provenance,
            attachments=attachment_items,
        )
        if self._response_cache is not None:
            self._response_cache.set(cache_key, response.model_dump(mode="json"), TTL_ANALYTICS)
        return response



