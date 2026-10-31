"""Combat-map and combat-analytics read models built from spatial telemetry rows.

Pure functions over repository rows (no I/O): the ProductService loads rows through the
repository (layer 2) and wraps these results in the response cache (layer 1).
"""
from __future__ import annotations

from collections import Counter, defaultdict
from collections.abc import Iterable, Sequence
from statistics import fmean
from typing import Any

from pubg_insight.api.contract import (
    CauseCount,
    CombatEventSummary,
    DistanceBand,
    MapPoint,
    MatchCombatPoints,
    OpponentCount,
    PlayerTrackSummary,
    ReplayPlayer,
    RoutePoint,
    WeaponCombatSummary,
    ZoneSample,
)

# (label, min_m, max_m) — same bands other trackers use for kill-distance breakdowns
DISTANCE_BANDS: tuple[tuple[str, float, float | None], ...] = (
    ("0–10m", 0.0, 10.0),
    ("10–50m", 10.0, 50.0),
    ("50–100m", 50.0, 100.0),
    ("100–200m", 100.0, 200.0),
    ("200m+", 200.0, None),
)


def cause_category(damage_category: str, damage_reason: str = "") -> str:
    """Coarse cause code for a kill (frontend localises the label)."""
    c = damage_category or ""
    if c.startswith("Damage_Gun"):
        return "gun"
    if c == "Damage_Groggy":
        return "bleed"
    if c in {"Damage_Explosion_Vehicle", "Damage_VehicleHit", "Damage_VehicleCrashHit"} or c.endswith("TruckHit") or c in {
        "Damage_TrainHit",
        "Damage_ShipHit",
        "Damage_HelicopterHit",
        "Damage_MotorGlider",
    }:
        return "vehicle"
    if c == "Damage_BlueZone" or damage_reason == "Bluezone":
        return "bluezone"
    if c.startswith("Damage_Explosion") or c in {"Damage_Molotov", "Damage_BlueZoneGrenade", "Damage_KillTruckTurret"}:
        return "explosion"
    if c == "Damage_Instant_Fall":
        return "fall"
    if c in {"Damage_Melee", "Damage_MeleeThrow", "Damage_Punch"}:
        return "melee"
    if c == "Damage_Drown":
        return "drown"
    return "other"


def _point(x: float | None, y: float | None) -> MapPoint | None:
    return MapPoint(x=x, y=y) if x is not None and y is not None else None


def _meters(distance_cm: float | None) -> float | None:
    return round(distance_cm / 100.0, 1) if distance_cm is not None and distance_cm >= 0 else None


def event_summary(row: Any) -> CombatEventSummary:
    return CombatEventSummary(
        kind=row.kind,
        elapsed_seconds=row.elapsed_seconds,
        attacker_account_id=row.attacker_account_id,
        attacker_name=row.attacker_name,
        attacker_position=_point(row.attacker_x, row.attacker_y),
        victim_account_id=row.victim_account_id,
        victim_name=row.victim_name,
        victim_position=_point(row.victim_x, row.victim_y),
        damage_causer=row.damage_causer,
        damage_reason=row.damage_reason,
        damage_category=row.damage_category,
        distance_m=_meters(row.distance),
        is_headshot=row.is_headshot,
        is_suicide=row.is_suicide,
    )


def track_summaries(rows: Iterable[Any], route_accounts: set[str]) -> list[PlayerTrackSummary]:
    out: list[PlayerTrackSummary] = []
    for r in rows:
        route = [RoutePoint(t=max(0, int(p[0])), x=float(p[1]), y=float(p[2])) for p in (r.route or [])] if r.account_id in route_accounts else []
        landing = _point(r.landing_x, r.landing_y)
        if landing is None and not route:
            continue
        out.append(PlayerTrackSummary(account_id=r.account_id, landing=landing, route=route))
    # requested team first, then everyone else (landing-only), stable by account id
    return sorted(out, key=lambda t: (t.account_id not in route_accounts, t.account_id))


def replay_player(participant: Any, track: Any | None, death_times: Sequence[float] = (), *, legacy: bool = False) -> ReplayPlayer:
    """`legacy` rows (parsed before v3) carry corpse samples in their routes, so only the last death is sent."""
    route = [RoutePoint(t=max(0, int(p[0])), x=float(p[1]), y=float(p[2])) for p in (track.route if track else [])]
    times = sorted(t for t in death_times if t >= 0)
    return ReplayPlayer(
        account_id=participant.account_id,
        player_name=participant.player_name,
        team_id=participant.team_id,
        placement=participant.placement,
        landing=_point(track.landing_x, track.landing_y) if track else None,
        route=route,
        death_seconds=times[-1] if times else None,
        death_times=None if legacy else times,
    )


def zone_sample(row: Sequence[Any]) -> ZoneSample:
    t, bx, by, br, wx, wy, wr = (list(row) + [None] * 7)[:7]
    return ZoneSample(
        t=max(0, int(t or 0)),
        blue=_point(bx, by),
        blue_radius=br if isinstance(br, (int, float)) and br >= 0 else None,
        white=_point(wx, wy),
        white_radius=wr if isinstance(wr, (int, float)) and wr >= 0 else None,
    )


def _is_my_kill(row: Any, account_id: str) -> bool:
    return row.kind == "kill" and row.attacker_account_id == account_id and not row.is_suicide and row.victim_account_id != account_id


def player_combat_aggregate(
    account_id: str,
    events: Sequence[Any],
    tracks: Sequence[Any],
    headers: dict[str, Any],
    analyzed_match_ids: Sequence[str],
) -> dict[str, Any]:
    """Aggregate combat analytics over the analyzed matches (dict of PlayerCombatResponse fields)."""
    analyzed = set(analyzed_match_ids)
    mine = [e for e in events if e.match_id in analyzed]
    kills = [e for e in mine if _is_my_kill(e, account_id)]
    knocks = [e for e in mine if e.kind == "knock" and e.attacker_account_id == account_id and e.victim_account_id != account_id]
    deaths = [e for e in mine if e.kind == "kill" and e.victim_account_id == account_id]

    distances = [d for d in (_meters(k.distance) for k in kills) if d is not None]
    headshots = sum(1 for k in kills if k.is_headshot)

    first_kill: dict[str, float] = {}
    for k in kills:
        if k.elapsed_seconds is not None:
            first_kill[k.match_id] = min(first_kill.get(k.match_id, k.elapsed_seconds), k.elapsed_seconds)
    death_at = [d.elapsed_seconds for d in deaths if d.elapsed_seconds is not None]

    bands = [
        DistanceBand(
            label=label,
            min_m=lo,
            max_m=hi,
            kills=sum(1 for d in distances if d >= lo and (hi is None or d < hi)),
        )
        for label, lo, hi in DISTANCE_BANDS
    ]

    causes = Counter((cause_category(d.damage_category, d.damage_reason), d.damage_causer) for d in deaths)
    death_causes = [CauseCount(category=c, damage_causer=causer, count=n) for (c, causer), n in causes.most_common()]

    def top(pairs: Iterable[tuple[str, str]]) -> list[OpponentCount]:
        counts: Counter[str] = Counter()
        names: dict[str, str] = {}
        for acc, name in pairs:
            if not acc or acc == account_id:
                continue
            counts[acc] += 1
            names[acc] = name
        return [OpponentCount(account_id=a, player_name=names[a], count=n) for a, n in counts.most_common(5)]

    by_weapon: dict[str, dict[str, Any]] = defaultdict(lambda: {"kills": 0, "knocks": 0, "hs": 0, "dist": []})
    for k in kills:
        w = by_weapon[k.damage_causer]
        w["kills"] += 1
        w["hs"] += int(k.is_headshot)
        if (m := _meters(k.distance)) is not None:
            w["dist"].append(m)
    for k in knocks:
        by_weapon[k.damage_causer]["knocks"] += 1
    weapons = sorted(
        (
            WeaponCombatSummary(
                damage_causer=causer,
                kills=v["kills"],
                knocks=v["knocks"],
                headshot_kills=v["hs"],
                average_kill_distance_m=round(fmean(v["dist"]), 1) if v["dist"] else None,
                longest_kill_m=max(v["dist"]) if v["dist"] else None,
            )
            for causer, v in by_weapon.items()
            if causer
        ),
        key=lambda w: (-w.kills, -w.knocks, w.damage_causer),
    )

    landing_by_match = {t.match_id: _point(t.landing_x, t.landing_y) for t in tracks if t.account_id == account_id}
    points: list[MatchCombatPoints] = []
    for match_id in analyzed_match_ids:
        header = headers.get(match_id)
        me = getattr(header, "participant", None) if header is not None else None
        points.append(
            MatchCombatPoints(
                match_id=match_id,
                map_name=getattr(header, "map_name", None),
                placement=getattr(me, "placement", None),
                landing=landing_by_match.get(match_id),
                kills=[p for p in (_point(k.victim_x, k.victim_y) for k in kills if k.match_id == match_id) if p],
                deaths=[p for p in (_point(d.victim_x, d.victim_y) for d in deaths if d.match_id == match_id) if p],
            )
        )

    return {
        "kills": len(kills),
        "knocks": len(knocks),
        "deaths": len(deaths),
        "headshot_kills": headshots,
        "headshot_kill_rate": round(headshots / len(kills), 4) if kills else None,
        "average_kill_distance_m": round(fmean(distances), 1) if distances else None,
        "longest_kill_m": max(distances) if distances else None,
        "average_first_kill_seconds": round(fmean(first_kill.values()), 1) if first_kill else None,
        "average_death_seconds": round(fmean(death_at), 1) if death_at else None,
        "distance_bands": bands,
        "death_causes": death_causes,
        "victims": top((k.victim_account_id, k.victim_name) for k in kills),
        "killers": top((d.attacker_account_id, d.attacker_name) for d in deaths),
        "weapons": weapons,
        "matches": points,
    }
