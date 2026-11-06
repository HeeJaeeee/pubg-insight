from __future__ import annotations

import hashlib
import json
import math
from dataclasses import replace
from typing import Any

from pubg_insight.domain.ingestion import (
    MATCH_STATS_VERSION,
    IngestionIssue,
    MatchSnapshot,
    NormalizedMatchBundle,
    ParticipantSnapshot,
    PlayerSnapshot,
)
from pubg_insight.pubg.errors import (
    PubgNormalizationError,
    PubgNotFoundError,
    PubgPrivacyProtectedError,
)
from pubg_insight.telemetry.combat import parse_combat_telemetry
from pubg_insight.telemetry.events import parse_telemetry_events


def normalize_player_document(
    doc: dict[str, Any],
    platform: str | None = None,
    max_matches: int = 32,
) -> PlayerSnapshot:
    """Normalize upstream PUBG player JSON:API response into immutable PlayerSnapshot."""
    data = doc.get("data")
    if isinstance(data, list):
        if not data:
            raise PubgNotFoundError("Player document contains empty data array")
        entry = data[0]
    elif isinstance(data, dict):
        entry = data
    else:
        raise PubgNormalizationError("Player document missing valid 'data'")

    if not isinstance(entry, dict):
        raise PubgNormalizationError("Player entry must be a dictionary")

    account_id = entry.get("id")
    if not isinstance(account_id, str) or not account_id.strip():
        attrs = entry.get("attributes")
        if isinstance(attrs, dict) and attrs.get("isPrivacyProtected") is True:
            # the upstream returns a stub without id and matches for privacy-protected accounts
            raise PubgPrivacyProtectedError("Player account is privacy protected upstream")
        raise PubgNormalizationError("Player document missing valid 'id'")

    attributes = entry.get("attributes")
    if not isinstance(attributes, dict):
        raise PubgNormalizationError("Player document missing 'attributes'")

    name = attributes.get("name")
    if not isinstance(name, str) or not name.strip():
        raise PubgNormalizationError("Player document missing valid 'name' attribute")

    shard_id = attributes.get("shardId")
    doc_platform = shard_id if isinstance(shard_id, str) and shard_id.strip() else platform
    if not doc_platform:
        raise PubgNormalizationError("Player document missing platform/shardId")

    relationships = entry.get("relationships")
    match_ids: list[str] = []
    if isinstance(relationships, dict):
        matches_rel = relationships.get("matches")
        if isinstance(matches_rel, dict):
            matches_data = matches_rel.get("data")
            if isinstance(matches_data, list):
                for item in matches_data:
                    if isinstance(item, dict) and isinstance(item.get("id"), str):
                        mid = item["id"].strip()
                        if mid and mid not in match_ids:
                            match_ids.append(mid)

    bounded_matches = tuple(match_ids[:max_matches])
    return PlayerSnapshot(
        platform=doc_platform.strip(),
        account_id=account_id.strip(),
        player_name=name.strip(),
        match_ids=bounded_matches,
    )


def normalize_match_document(
    doc: dict[str, Any],
    platform: str | None = None,
) -> MatchSnapshot:
    """Normalize upstream PUBG match JSON:API response into immutable MatchSnapshot."""
    data = doc.get("data")
    if not isinstance(data, dict):
        raise PubgNormalizationError("Match document missing valid 'data' object")

    match_id = data.get("id")
    if not isinstance(match_id, str) or not match_id.strip():
        raise PubgNormalizationError("Match document missing valid 'id'")

    attributes = data.get("attributes")
    if not isinstance(attributes, dict):
        raise PubgNormalizationError("Match document missing valid 'attributes'")

    created_at = attributes.get("createdAt")
    if not isinstance(created_at, str) or not created_at.strip():
        raise PubgNormalizationError("Match document missing valid 'createdAt'")

    shard_id = attributes.get("shardId")
    doc_platform = shard_id if isinstance(shard_id, str) and shard_id.strip() else platform
    if not doc_platform:
        raise PubgNormalizationError("Match document missing platform/shardId")

    included = doc.get("included")
    if not isinstance(included, list):
        included = []

    telemetry_url: str | None = None
    participants: list[ParticipantSnapshot] = []

    # roster participant-object id -> teamId
    team_by_participant: dict[str, int] = {}
    for obj in included:
        if not isinstance(obj, dict) or obj.get("type") != "roster":
            continue
        roster_attrs = obj.get("attributes")
        roster_stats = roster_attrs.get("stats") if isinstance(roster_attrs, dict) else None
        team_id = _int_or_none(roster_stats.get("teamId")) if isinstance(roster_stats, dict) else None
        rel = obj.get("relationships")
        members = rel.get("participants", {}).get("data") if isinstance(rel, dict) else None
        if team_id is None or not isinstance(members, list):
            continue
        for member in members:
            if isinstance(member, dict) and isinstance(member.get("id"), str):
                team_by_participant[member["id"]] = team_id

    for obj in included:
        if not isinstance(obj, dict):
            continue
        obj_type = obj.get("type")
        obj_attrs = obj.get("attributes")
        if not isinstance(obj_attrs, dict):
            continue

        if obj_type == "asset":
            url = obj_attrs.get("URL")
            if isinstance(url, str) and url.strip():
                telemetry_url = url.strip()

        elif obj_type == "participant":
            stats = obj_attrs.get("stats")
            if isinstance(stats, dict):
                player_id = stats.get("playerId")
                player_name = stats.get("name")
                raw_win_place = stats.get("winPlace")
                win_place: int | None = None
                if isinstance(raw_win_place, int):
                    win_place = raw_win_place
                elif isinstance(raw_win_place, float):
                    win_place = int(raw_win_place)

                if isinstance(player_id, str) and player_id.strip():
                    name_str = player_name.strip() if isinstance(player_name, str) else ""
                    participant_obj_id = obj.get("id")
                    participants.append(
                        ParticipantSnapshot(
                            account_id=player_id.strip(),
                            player_name=name_str,
                            placement=win_place,
                            team_id=team_by_participant.get(participant_obj_id)
                            if isinstance(participant_obj_id, str)
                            else None,
                            kills=_int_or_none(stats.get("kills")),
                            damage_dealt=_float_or_none(stats.get("damageDealt")),
                            dbnos=_int_or_none(stats.get("DBNOs")),
                            assists=_int_or_none(stats.get("assists")),
                            headshot_kills=_int_or_none(stats.get("headshotKills")),
                            time_survived=_float_or_none(stats.get("timeSurvived")),
                        )
                    )

    if not telemetry_url:
        raise PubgNormalizationError("Match document missing telemetry asset URL")

    map_name = attributes.get("mapName")
    game_mode = attributes.get("gameMode")
    match_type = attributes.get("matchType")  # "official" (normal) | "competitive" (ranked) | "custom" | …
    return MatchSnapshot(
        platform=doc_platform.strip(),
        match_id=match_id.strip(),
        created_at=created_at.strip(),
        participants=tuple(participants),
        telemetry_url=telemetry_url,
        map_name=map_name.strip() if isinstance(map_name, str) and map_name.strip() else None,
        game_mode=game_mode.strip() if isinstance(game_mode, str) and game_mode.strip() else None,
        duration_seconds=_int_or_none(attributes.get("duration")),
        stats_version=MATCH_STATS_VERSION,
        match_type=match_type.strip()[:32] if isinstance(match_type, str) and match_type.strip() else None,
    )


def _int_or_none(value: Any) -> int | None:
    """Non-negative integer from an upstream number; bools and garbage become None (never 0)."""
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if value >= 0 else None
    if isinstance(value, float) and math.isfinite(value) and value >= 0:
        return int(value)
    return None


def _float_or_none(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)) and math.isfinite(value) and value >= 0:
        return float(value)
    return None


def normalize_match_bundle(
    match_doc: dict[str, Any],
    telemetry_events: list[dict[str, Any]] | list[str],
    platform: str | None = None,
) -> NormalizedMatchBundle:
    """Normalize match document and telemetry events into NormalizedMatchBundle preserving frozen parser semantics."""
    match_snapshot = normalize_match_document(match_doc, platform=platform)

    raw_event_strings: list[str] = []
    parsed_events: list[dict[str, Any] | None] = []  # already-parsed twin of each string (None for raw string input)
    combat_input: list[dict[str, Any] | str] = []
    seen_events: set[str] = set()
    duplicate_count = 0

    for item in telemetry_events:
        if isinstance(item, dict):
            event_str = json.dumps(item, sort_keys=True)
            parsed_events.append(item)
        elif isinstance(item, str):
            event_str = item
            parsed_events.append(None)
        else:
            continue
        combat_input.append(item)

        if event_str in seen_events:
            duplicate_count += 1
        else:
            seen_events.add(event_str)
        raw_event_strings.append(event_str)

    events = parse_telemetry_events(raw_event_strings, parsed_events)

    if events.ended_at and match_snapshot.ended_at is None:
        match_snapshot = replace(match_snapshot, ended_at=events.ended_at)

    issues: list[IngestionIssue] = []
    if duplicate_count > 0:
        fingerprint = hashlib.sha256(
            f"DUPLICATE_TELEMETRY_EVENT:{match_snapshot.match_id}:{duplicate_count}".encode()
        ).hexdigest()
        issues.append(
            IngestionIssue(
                issue_code="DUPLICATE_TELEMETRY_EVENT",
                issue_fingerprint=fingerprint,
                detail=f"Detected {duplicate_count} duplicate telemetry event(s)",
            )
        )

    return NormalizedMatchBundle(
        match=match_snapshot,
        events=events,
        issues=tuple(issues),
        parser_version="1.0.0",
        combat=parse_combat_telemetry(combat_input) if combat_input else None,
    )
