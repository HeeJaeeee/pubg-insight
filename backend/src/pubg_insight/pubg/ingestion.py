from __future__ import annotations

from collections.abc import Callable, Sequence
from datetime import UTC, datetime
from time import perf_counter
from typing import Any

from pubg_insight.domain.ingestion import (
    DISCOVERY_MAX_MATCHES,
    HEADER_ONLY_STATUS,
    MATCH_STATS_VERSION,
    RECENT_MATCH_WINDOW,
    NormalizedMatchBundle,
    PlayerSnapshot,
)
from pubg_insight.pubg.client import PubgClient
from pubg_insight.pubg.errors import PubgError
from pubg_insight.pubg.normalizer import (
    normalize_match_bundle,
    normalize_match_document,
    normalize_player_document,
)
from pubg_insight.repositories.ingestion import IngestionRepository
from pubg_insight.telemetry.combat import TELEMETRY_VERSION, parse_combat_telemetry


def _error_code_for(exc: Exception) -> str:
    from pubg_insight.pubg.errors import (
        PubgAuthenticationError,
        PubgNormalizationError,
        PubgNotFoundError,
        PubgRateLimited,
        PubgTransientError,
        PubgValidationError,
    )

    if isinstance(exc, PubgNotFoundError):
        return "UPSTREAM_404"
    if isinstance(exc, PubgAuthenticationError):
        return "UPSTREAM_AUTH"
    if isinstance(exc, PubgRateLimited):
        return "UPSTREAM_429"
    if isinstance(exc, PubgTransientError):
        return "UPSTREAM_5XX"
    if isinstance(exc, PubgValidationError):
        return "VALIDATION_ERROR"
    if isinstance(exc, PubgNormalizationError):
        return "NORMALIZATION_ERROR"
    if isinstance(exc, PubgError):
        return type(exc).__name__.upper()
    return "UNEXPECTED_ERROR"


def schedule_match_ingestion(
    match_ids: Sequence[str],
    *,
    enqueue_full: Callable[[str], object],
    enqueue_header: Callable[[str], object] | None,
    unknown_ids: Callable[[Sequence[str]], list[str]],
) -> tuple[int, int]:
    """Full jobs for the newest window, header-only jobs for older never-stored ids.

    Full jobs are idempotent (a complete match returns without an upstream call), so the
    window is always re-enqueued. Older ids are filtered to those with no stored row, so a
    refresh never re-downloads history. Returns (full_count, header_count).
    """
    window = list(match_ids[:RECENT_MATCH_WINDOW])
    for match_id in window:
        enqueue_full(match_id)
    if enqueue_header is None:
        return len(window), 0
    older = unknown_ids(match_ids[RECENT_MATCH_WINDOW:])
    for match_id in older:
        enqueue_header(match_id)
    return len(window), len(older)


class IngestionService:
    """Orchestrates player discovery and per-match ingestion with injected boundaries."""

    def __init__(
        self,
        client: PubgClient,
        repository: IngestionRepository,
        enqueue_match_job: Callable[[str, str, str], str | None] | None = None,
        enqueue_header_job: Callable[[str, str], str | None] | None = None,
    ) -> None:
        self._client = client
        self._repository = repository
        self._enqueue_match_job = enqueue_match_job
        self._enqueue_header_job = enqueue_header_job
        # wall seconds per stage of the last full ingest_match (match / telemetry / normalize / persist)
        self.stage_seconds: dict[str, Any] = {}

    def discover_player(self, platform: str, player_name: str) -> PlayerSnapshot:
        """Fetch the player document, merge its match ids into stored history, schedule ingestion.

        The newest RECENT_MATCH_WINDOW get the full pipeline; every older id that has never
        been stored gets a header-only job (match document, no telemetry) so per-mode lists
        can be filled. Anything already stored is never requested upstream again.
        """
        self._repository.release_for_upstream()
        player_doc = self._client.get_player(platform, player_name)
        snapshot = normalize_player_document(player_doc, platform=platform, max_matches=DISCOVERY_MAX_MATCHES)

        self._repository.upsert_player(snapshot)
        merged = self._repository.merge_player_match_refs(platform, snapshot.account_id, snapshot.match_ids)
        self._repository.commit()

        enqueue_full = self._enqueue_match_job
        if enqueue_full is not None:
            enqueue_header = self._enqueue_header_job
            schedule_match_ingestion(
                merged,
                enqueue_full=lambda match_id: enqueue_full(platform, match_id, snapshot.account_id),
                enqueue_header=(lambda match_id: enqueue_header(platform, match_id)) if enqueue_header is not None else None,
                unknown_ids=self._repository.unknown_match_ids,
            )

        return snapshot

    def ingest_match_header(self, platform: str, match_id: str) -> bool:
        """Store one match from its match document only (no telemetry download).

        Skips (no upstream call) when the match is already stored with current stats or is
        complete / mid full ingest. Returns True when a header was written.
        """
        state = self._repository.match_ingestion_state(match_id)
        if state is not None:
            status, stats_version = state
            if status == "complete" or (status == "pending" and self._repository.match_pending_is_fresh(match_id)):
                return False
            if status == HEADER_ONLY_STATUS and stats_version is not None and stats_version >= MATCH_STATS_VERSION:
                return False
        self._repository.release_for_upstream()
        match_doc = self._client.get_match(platform, match_id)
        snapshot = normalize_match_document(match_doc, platform=platform)
        written = self._repository.persist_match_header(snapshot)
        self._repository.commit()
        return written

    def ingest_match(
        self,
        platform: str,
        match_id: str,
        player_account_id: str,
    ) -> NormalizedMatchBundle | None:
        """Fetch match and telemetry, normalize, and persist atomically.

        Server-before-upstream: a match already complete with current Match API stats is
        never re-fetched (returns None). A complete match that only lacks the newer header
        stats is backfilled from the match document alone — telemetry (the expensive
        download) is not requested again and its evidence is left untouched. A header-only
        match is upgraded to the full pipeline.
        """
        state = self._repository.match_ingestion_state(match_id)
        if state is not None and state[0] == "complete":
            stats_current = state[1] is not None and state[1] >= MATCH_STATS_VERSION
            telemetry_version = self._repository.match_telemetry_version(match_id)
            telemetry_current = telemetry_version is not None and telemetry_version >= TELEMETRY_VERSION
            if stats_current and telemetry_current:
                return None
            self._repository.release_for_upstream()
            match_doc = self._client.get_match(platform, match_id)
            snapshot = normalize_match_document(match_doc, platform=platform)
            combat = None
            if not telemetry_current and snapshot.telemetry_url:
                # Spatial backfill: the frozen weapon/attachment evidence is left untouched;
                # only combat_events / player_tracks are (re)written from this telemetry.
                backfill_events = self._client.get_telemetry(snapshot.telemetry_url)
                combat = parse_combat_telemetry(backfill_events)
            try:
                if not stats_current:
                    self._repository.apply_match_stats(snapshot)
                if combat is not None:
                    self._repository.apply_combat_telemetry(match_id, combat)
                self._repository.commit()
            except Exception:
                self._repository.rollback()
                raise
            return None

        now = datetime.now(UTC).isoformat()
        pending_since = self._repository.mark_match_pending(platform, match_id, created_at=now)
        if pending_since is None:
            return None  # another worker completed after the initial read
        self._repository.release_for_upstream()

        try:
            t0 = perf_counter()
            match_doc = self._client.get_match(platform, match_id)
            match_snapshot = normalize_match_document(match_doc, platform=platform)
            t1 = perf_counter()

            telemetry_events: list[dict[str, Any]] | list[str] = []
            if match_snapshot.telemetry_url:
                telemetry_events = self._client.get_telemetry(match_snapshot.telemetry_url)
            t2 = perf_counter()

            bundle = normalize_match_bundle(match_doc, telemetry_events, platform=platform)
            t3 = perf_counter()
            self._repository.persist_normalized_match(bundle)
            self._repository.commit()
            t4 = perf_counter()
            self.stage_seconds = {
                "match": round(t1 - t0, 2), "telemetry": round(t2 - t1, 2),
                "normalize": round(t3 - t2, 2), "persist": round(t4 - t3, 2),
                "events": float(len(telemetry_events)),
            }
            self.stage_seconds["persist_steps"] = dict(getattr(self._repository, "persist_seconds", {}))
            return bundle
        except Exception as exc:
            self._repository.rollback()
            err_code = _error_code_for(exc)
            if self._repository.match_status(match_id) in (None, "pending"):
                self._repository.mark_match_failed(platform, match_id, error_code=err_code, pending_since=pending_since)
                self._repository.commit()
            raise
