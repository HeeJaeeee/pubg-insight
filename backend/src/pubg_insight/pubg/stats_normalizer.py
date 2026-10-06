from __future__ import annotations

from typing import Any

from pubg_insight.api.contract import (
    LifetimeSummaryResponse,
    RankedGameModeSummary,
    RankedSummaryResponse,
    SeasonGameModeSummary,
    SeasonSummaryResponse,
)
from pubg_insight.pubg.errors import PubgNormalizationError, PubgNotFoundError


def _attributes(document: dict[str, Any]) -> dict[str, Any]:
    data = document.get("data")
    if not isinstance(data, dict):
        raise PubgNormalizationError("Player stats response is missing a data object")
    attributes = data.get("attributes")
    if not isinstance(attributes, dict):
        raise PubgNormalizationError("Player stats response is missing attributes")
    return attributes


def _optional(mapping: dict[str, Any], key: str) -> Any:
    value = mapping.get(key)
    return None if value is None else value


def _season_modes(document: dict[str, Any]) -> list[SeasonGameModeSummary]:
    attributes = _attributes(document)
    raw_modes = attributes.get("gameModeStats")
    if raw_modes is None:
        return []
    if not isinstance(raw_modes, dict):
        raise PubgNormalizationError("gameModeStats must be an object")

    result: list[SeasonGameModeSummary] = []
    for game_mode in sorted(raw_modes):
        raw = raw_modes[game_mode]
        if not isinstance(raw, dict):
            raise PubgNormalizationError(
                f"gameModeStats[{game_mode!r}] must be an object"
            )
        result.append(
            SeasonGameModeSummary(
                game_mode=game_mode,
                rounds_played=_optional(raw, "roundsPlayed"),
                wins=_optional(raw, "wins"),
                losses=_optional(raw, "losses"),
                top10s=_optional(raw, "top10s"),
                kills=_optional(raw, "kills"),
                assists=_optional(raw, "assists"),
                damage_dealt=_optional(raw, "damageDealt"),
                headshot_kills=_optional(raw, "headshotKills"),
                longest_kill=_optional(raw, "longestKill"),
                revives=_optional(raw, "revives"),
                time_survived=_optional(raw, "timeSurvived"),
                walk_distance=_optional(raw, "walkDistance"),
                ride_distance=_optional(raw, "rideDistance"),
                swim_distance=_optional(raw, "swimDistance"),
            )
        )
    return result


def _ranked_modes(document: dict[str, Any]) -> list[RankedGameModeSummary]:
    attributes = _attributes(document)
    raw_modes = attributes.get("rankedGameModeStats")
    if raw_modes is None:
        return []
    if not isinstance(raw_modes, dict):
        raise PubgNormalizationError("rankedGameModeStats must be an object")

    result: list[RankedGameModeSummary] = []
    for game_mode in sorted(raw_modes):
        raw = raw_modes[game_mode]
        if not isinstance(raw, dict):
            raise PubgNormalizationError(
                f"rankedGameModeStats[{game_mode!r}] must be an object"
            )
        current_tier, current_sub = _tier_parts(raw.get("currentTier"))
        best_tier, best_sub = _tier_parts(raw.get("bestTier"))
        rounds = _optional(raw, "roundsPlayed")
        top10s = _optional(raw, "top10s")
        top10_ratio = _optional(raw, "top10Ratio")
        if top10s is None and isinstance(top10_ratio, (int, float)) and isinstance(rounds, int):
            # The live ranked payload publishes a ratio, not a count.
            top10s = round(top10_ratio * rounds)
        legacy_tier = _optional(raw, "tier")
        result.append(
            RankedGameModeSummary(
                game_mode=game_mode,
                matches_played=_optional(raw, "matchesPlayed"),
                rounds_played=rounds,
                wins=_optional(raw, "wins"),
                top10s=top10s,
                kills=_optional(raw, "kills"),
                deaths=_optional(raw, "deaths"),
                assists=_optional(raw, "assists"),
                current_rank_point=_optional(raw, "currentRankPoint"),
                best_rank_point=_optional(raw, "bestRankPoint"),
                rank=_optional(raw, "rank"),
                # Live API: currentTier {tier, subTier}; legacy flat keys remain a fallback.
                rank_tier=_tier_label(current_tier, current_sub) or _optional(raw, "rankTier"),
                tier=current_tier or (legacy_tier if isinstance(legacy_tier, str) else None),
                sub_tier=current_sub,
                best_rank_tier=_tier_label(best_tier, best_sub),
                damage_dealt=_optional(raw, "damageDealt"),
                top10_ratio=top10_ratio,
            )
        )
    return result


# Tiers that have no sub-divisions in the ranked ladder.
_SINGLE_DIVISION_TIERS = frozenset({"Master", "Survivor"})


def _tier_parts(value: Any) -> tuple[str | None, str | None]:
    """Parse the ranked `{tier, subTier}` object; anything else yields (None, None)."""
    if not isinstance(value, dict):
        return None, None
    tier = value.get("tier")
    sub = value.get("subTier")
    tier_str = tier.strip() if isinstance(tier, str) and tier.strip() else None
    if tier_str is None or tier_str.lower() == "unranked":
        return None, None
    sub_str = str(sub).strip() if isinstance(sub, (str, int)) and str(sub).strip() else None
    return tier_str, sub_str


def _tier_label(tier: str | None, sub: str | None) -> str | None:
    """Canonical label used by the frontend insignia registry: "Gold-2", "Master"."""
    if tier is None:
        return None
    if tier in _SINGLE_DIVISION_TIERS or not sub:
        return tier
    return f"{tier}-{sub}"


def resolve_current_season_id(document: dict[str, Any]) -> str:
    data = document.get("data")
    if not isinstance(data, list):
        raise PubgNormalizationError("Seasons response is missing a data list")

    for item in data:
        if not isinstance(item, dict):
            continue
        attributes = item.get("attributes")
        season_id = item.get("id")
        if (
            isinstance(attributes, dict)
            and attributes.get("isCurrentSeason") is True
            and isinstance(season_id, str)
            and season_id
        ):
            return season_id

    raise PubgNotFoundError("No current season was present in the upstream season catalog")


def normalize_season_summary_document(
    document: dict[str, Any],
    *,
    platform: str,
    player_name: str,
    account_id: str,
    season_id: str,
) -> SeasonSummaryResponse:
    return SeasonSummaryResponse(
        platform=platform,
        account_id=account_id,
        player_name=player_name,
        season_id=season_id,
        game_modes=_season_modes(document),
    )


def normalize_ranked_summary_document(
    document: dict[str, Any],
    *,
    platform: str,
    player_name: str,
    account_id: str,
    season_id: str,
) -> RankedSummaryResponse:
    return RankedSummaryResponse(
        platform=platform,
        account_id=account_id,
        player_name=player_name,
        season_id=season_id,
        game_modes=_ranked_modes(document),
    )


def normalize_lifetime_summary_document(
    document: dict[str, Any],
    *,
    platform: str,
    player_name: str,
    account_id: str,
) -> LifetimeSummaryResponse:
    return LifetimeSummaryResponse(
        platform=platform,
        account_id=account_id,
        player_name=player_name,
        season_id="lifetime",
        game_modes=_season_modes(document),
    )
