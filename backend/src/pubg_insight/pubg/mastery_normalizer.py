"""Normalizers for weapon/survival mastery and ranked leaderboards (PUBG API swagger schemas:
weaponSummary.yml, survivalMastery.yml, leaderboards.yml). Missing or invalid values stay None."""
from __future__ import annotations

from typing import Any

from pubg_insight.api.contract import (
    LeaderboardEntry,
    MasteryStat,
    SurvivalMasterySummary,
    WeaponMasterySummary,
)
from pubg_insight.pubg.errors import PubgNormalizationError


def _num(value: Any) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return float(value) if value >= 0 else None


def _int(value: Any) -> int | None:
    n = _num(value)
    return int(n) if n is not None else None


def _str(value: Any) -> str | None:
    return value.strip() if isinstance(value, str) and value.strip() else None


def _attributes(document: dict[str, Any], expected_type: str) -> dict[str, Any]:
    data = document.get("data")
    if not isinstance(data, dict):
        raise PubgNormalizationError(f"{expected_type} response is missing a data object")
    attributes = data.get("attributes")
    if not isinstance(attributes, dict):
        raise PubgNormalizationError(f"{expected_type} response is missing attributes")
    return attributes


def normalize_survival_mastery(document: dict[str, Any]) -> SurvivalMasterySummary:
    attributes = _attributes(document, "survivalMasterySummary")
    stats: dict[str, MasteryStat] = {}
    raw_stats = attributes.get("stats")
    if isinstance(raw_stats, dict):
        for key, value in raw_stats.items():
            if not isinstance(key, str) or not isinstance(value, dict):
                continue
            stat = MasteryStat(
                total=_num(value.get("total")),
                average=_num(value.get("average")),
                career_best=_num(value.get("careerBest")),
                last_match=_num(value.get("lastMatchValue")),
            )
            if any(v is not None for v in stat.model_dump().values()):
                stats[key] = stat
    return SurvivalMasterySummary(
        level=_int(attributes.get("level")),
        tier=_int(attributes.get("tier")),
        xp=_int(attributes.get("xp")),
        total_matches_played=_int(attributes.get("totalMatchesPlayed")),
        stats=stats,
    )


def normalize_weapon_mastery(document: dict[str, Any]) -> list[WeaponMasterySummary]:
    attributes = _attributes(document, "weaponMasterySummary")
    summaries = attributes.get("weaponSummaries")
    if not isinstance(summaries, dict):
        return []
    out: list[WeaponMasterySummary] = []
    for item_id, raw in summaries.items():
        if not isinstance(item_id, str) or not item_id.startswith("Item_Weapon_") or not isinstance(raw, dict):
            continue
        stats = raw.get("StatsTotal") if isinstance(raw.get("StatsTotal"), dict) else {}
        out.append(
            WeaponMasterySummary(
                weapon_item_id=item_id,
                level=_int(raw.get("LevelCurrent")),
                tier=_int(raw.get("TierCurrent")),
                xp=_int(raw.get("XPTotal")),
                kills=_int(stats.get("Kills")),
                defeats=_int(stats.get("Defeats")),
                groggies=_int(stats.get("Groggies")),
                damage=_num(stats.get("DamagePlayer")),
                headshots=_int(stats.get("HeadShots")),
                longest_defeat_m=_num(stats.get("LongestDefeat")),
                most_kills_in_game=_int(stats.get("MostKillsInAGame")),
                most_damage_in_game=_num(stats.get("MostDamagePlayerInAGame")),
            )
        )
    # highest mastery first; ties by XP then id for determinism
    return sorted(out, key=lambda w: (-(w.level or 0), -(w.xp or 0), w.weapon_item_id))


def normalize_leaderboard(document: dict[str, Any]) -> list[LeaderboardEntry]:
    included = document.get("included")
    if not isinstance(included, list):
        data = document.get("data")
        if isinstance(data, dict):
            return []
        raise PubgNormalizationError("Leaderboard response is missing data")
    entries: list[LeaderboardEntry] = []
    for obj in included:
        if not isinstance(obj, dict) or obj.get("type") != "player":
            continue
        account_id = _str(obj.get("id"))
        attributes = obj.get("attributes") if isinstance(obj.get("attributes"), dict) else {}
        rank = _int(attributes.get("rank"))
        if account_id is None or rank is None or rank < 1:
            continue
        stats = attributes.get("stats") if isinstance(attributes.get("stats"), dict) else {}
        kills = _int(stats.get("kills"))
        kda = _num(stats.get("kda"))
        if kda is not None and kda <= 0 and (kills or 0) > 0:
            # the endpoint reports kda/killDeathRatio as 0 for every ranked player (no deaths field):
            # a player with kills cannot have a KDA of 0, so this is "not provided", not a value
            kda = None
        entries.append(
            LeaderboardEntry(
                rank=rank,
                account_id=account_id,
                player_name=_str(attributes.get("name")) or account_id,
                rank_points=_num(stats.get("rankPoints")),
                tier=_str(stats.get("tier")),
                sub_tier=_str(stats.get("subTier")),
                games=_int(stats.get("games")),
                wins=_int(stats.get("wins")),
                kills=kills,
                kda=kda,
                average_kills=_num(stats.get("averageKill")),
                average_damage=_num(stats.get("averageDamage")),
                average_rank=_num(stats.get("averageRank")),
            )
        )
    return sorted(entries, key=lambda e: e.rank)
