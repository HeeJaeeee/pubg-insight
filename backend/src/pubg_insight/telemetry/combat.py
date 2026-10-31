"""Spatial combat telemetry: kill/knock events with positions, landings, and movement routes.

Kept separate from `events.py` (frozen weapon/attachment evidence parser, version 1.0.0) so the
established metric definitions are untouched. Coordinates are PUBG world units (centimetres,
origin top-left of the map); the frontend scales them by the per-map world size.
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import datetime
from typing import Any

# Bumped whenever this parser starts producing new spatial data; matches below it are re-parsed.
TELEMETRY_VERSION = 3
# Older rows stay servable (their replay routes carry the v2 flaws): PUBG keeps match data ~14 days, so
# matches past REPARSE_RETENTION_DAYS can never be re-parsed and must not be hidden or retried forever.
MIN_SERVED_TELEMETRY_VERSION = 2
REPARSE_RETENTION_DAYS = 13

# Movement route cadence per player. LogPlayerPosition arrives about every 10 s with jitter, so the
# gate sits at half that: a 9.9 s sample must survive. A 35-minute match stays under ROUTE_MAX_POINTS.
ROUTE_INTERVAL_SECONDS = 5.0
ROUTE_MAX_POINTS = 240
ZONE_MAX_POINTS = 240


@dataclass(frozen=True)
class CombatEvent:
    """A kill or knock (DBNO) with both characters' positions at that moment."""

    kind: str  # "kill" | "knock"
    fingerprint: str
    occurred_at: str
    elapsed_seconds: float | None
    attacker_account_id: str
    attacker_name: str
    attacker_x: float | None
    attacker_y: float | None
    victim_account_id: str
    victim_name: str
    victim_x: float | None
    victim_y: float | None
    damage_causer: str
    damage_reason: str
    damage_category: str
    distance: float | None  # centimetres
    is_headshot: bool
    is_suicide: bool


@dataclass(frozen=True)
class PlayerTrack:
    """Landing point and a downsampled route [(elapsed_s, x, y), ...] for one player."""

    account_id: str
    landing_x: float | None
    landing_y: float | None
    route: tuple[tuple[int, int, int], ...]


@dataclass(frozen=True)
class ZoneState:
    """LogGameStatePeriodic sample: `safetyZone` = current (blue) circle, `poisonGasWarning` = next (white)."""

    t: int
    blue_x: float | None
    blue_y: float | None
    blue_r: float | None
    white_x: float | None
    white_y: float | None
    white_r: float | None


@dataclass(frozen=True)
class CombatTelemetry:
    events: tuple[CombatEvent, ...]
    tracks: tuple[PlayerTrack, ...]
    zones: tuple[ZoneState, ...] = ()
    telemetry_version: int = TELEMETRY_VERSION


def _as_dict(value: Any) -> dict[str, Any] | None:
    return value if isinstance(value, dict) else None


def _str(value: Any) -> str:
    return value if isinstance(value, str) else ""


def _num(value: Any) -> float | None:
    return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else None


def _character(payload: dict[str, Any], key: str) -> tuple[str, str, float | None, float | None]:
    char = _as_dict(payload.get(key))
    if char is None:
        return "", "", None, None
    loc = _as_dict(char.get("location")) or {}
    x, y = _num(loc.get("x")), _num(loc.get("y"))
    # Bluezone/environment "attackers" report 0,0 — not a real position.
    if x == 0 and y == 0:
        x = y = None
    return _str(char.get("accountId")), _str(char.get("name")), x, y


def _timestamp(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        return None


def _fingerprint(*parts: object) -> str:
    return hashlib.sha256("|".join(str(p) for p in parts).encode("utf-8")).hexdigest()


def _loads(item: dict[str, Any] | str) -> dict[str, Any] | None:
    if isinstance(item, dict):
        return item
    try:
        parsed = json.loads(item)
    except (TypeError, ValueError):
        return None
    return parsed if isinstance(parsed, dict) else None


def _is_on_ground(at: datetime | None, landings: list[datetime], deaths: list[datetime]) -> bool:
    """True when a position sample belongs to a living player on the ground.

    Alive runs from a landing until the next death; the flight and the dead time between a death and the
    next landing (respawn re-deploy) are not ground movement, and everything after the final death is
    a corpse. A player with no landing at all counts as alive from their first sample.
    """
    if at is None:
        return True
    last_land = max((l for l in landings if l <= at), default=None)
    last_death = max((d for d in deaths if d <= at), default=None)
    if last_death is not None and (last_land is None or last_land < last_death):
        return False
    return last_land is not None or not landings


def parse_combat_telemetry(raw_events: list[dict[str, Any]] | list[str]) -> CombatTelemetry:
    payloads = [p for p in (_loads(e) for e in raw_events) if p is not None]

    start: datetime | None = None
    for p in payloads:
        if p.get("_T") == "LogMatchStart":
            start = _timestamp(p.get("_D"))
            break
    if start is None:
        stamps = [t for t in (_timestamp(p.get("_D")) for p in payloads) if t is not None]
        start = min(stamps) if stamps else None

    def elapsed(p: dict[str, Any]) -> float | None:
        at = _timestamp(p.get("_D"))
        return round((at - start).total_seconds(), 1) if at and start else None

    events: dict[str, CombatEvent] = {}
    landings: dict[str, tuple[float | None, float | None, datetime | None]] = {}
    # Every landing (first drop and each respawn re-deploy) and every death, per account.
    all_landings: dict[str, list[datetime]] = {}
    deaths: dict[str, set[datetime]] = {}
    positions: dict[str, list[tuple[float, float, float, datetime | None]]] = {}
    zones: list[ZoneState] = []

    for p in payloads:
        kind = p.get("_T")
        if kind == "LogPlayerMakeGroggy":
            a_id, a_name, ax, ay = _character(p, "attacker")
            v_id, v_name, vx, vy = _character(p, "victim")
            reason = _str(p.get("damageReason"))
            fp = _fingerprint("knock", p.get("attackId"), p.get("dBNOId"), v_id, p.get("_D"))
            events.setdefault(
                fp,
                CombatEvent(
                    kind="knock", fingerprint=fp, occurred_at=_str(p.get("_D")), elapsed_seconds=elapsed(p),
                    attacker_account_id=a_id, attacker_name=a_name, attacker_x=ax, attacker_y=ay,
                    victim_account_id=v_id, victim_name=v_name, victim_x=vx, victim_y=vy,
                    damage_causer=_str(p.get("damageCauserName")), damage_reason=reason,
                    damage_category=_str(p.get("damageTypeCategory")), distance=_num(p.get("distance")),
                    is_headshot=reason == "HeadShot", is_suicide=False,
                ),
            )
        elif kind in {"LogPlayerKillV2", "LogPlayerKill"}:
            info = _as_dict(p.get("killerDamageInfo")) or _as_dict(p.get("finishDamageInfo"))
            if kind == "LogPlayerKill":
                info = p  # legacy: damage fields at the top level
            attacker_key = "killer" if _as_dict(p.get("killer")) else "finisher"
            a_id, a_name, ax, ay = _character(p, attacker_key)
            v_id, v_name, vx, vy = _character(p, "victim")
            reason = _str((info or {}).get("damageReason"))
            fp = _fingerprint("kill", p.get("attackId"), v_id, p.get("_D"))
            if v_id and (died_at := _timestamp(p.get("_D"))) is not None:
                deaths.setdefault(v_id, set()).add(died_at)
            events.setdefault(
                fp,
                CombatEvent(
                    kind="kill", fingerprint=fp, occurred_at=_str(p.get("_D")), elapsed_seconds=elapsed(p),
                    attacker_account_id=a_id, attacker_name=a_name, attacker_x=ax, attacker_y=ay,
                    victim_account_id=v_id, victim_name=v_name, victim_x=vx, victim_y=vy,
                    damage_causer=_str((info or {}).get("damageCauserName")), damage_reason=reason,
                    damage_category=_str((info or {}).get("damageTypeCategory")),
                    distance=_num((info or {}).get("distance")),
                    is_headshot=reason == "HeadShot", is_suicide=bool(p.get("isSuicide", False)),
                ),
            )
        elif kind == "LogParachuteLanding":
            c_id, _, x, y = _character(p, "character")
            landed = _timestamp(p.get("_D"))
            if c_id and landed is not None:
                all_landings.setdefault(c_id, []).append(landed)
            if c_id and c_id not in landings:
                landings[c_id] = (x, y, landed)
        elif kind == "LogGameStatePeriodic":
            state = _as_dict(p.get("gameState")) or {}
            # event clock (wall time since LogMatchStart): the game's elapsedTime drifts up to ~40 s behind it
            t = elapsed(p)
            if t is None:
                continue
            blue = _as_dict(state.get("safetyZonePosition")) or {}
            white = _as_dict(state.get("poisonGasWarningPosition")) or {}
            zone = ZoneState(
                t=int(t),
                blue_x=_num(blue.get("x")),
                blue_y=_num(blue.get("y")),
                blue_r=_num(state.get("safetyZoneRadius")),
                white_x=_num(white.get("x")),
                white_y=_num(white.get("y")),
                white_r=_num(state.get("poisonGasWarningRadius")),
            )
            # keep only samples where a circle changed (the zone is static most of the time)
            if not zones or (zones[-1].blue_r, zones[-1].white_r, zones[-1].white_x) != (zone.blue_r, zone.white_r, zone.white_x):
                zones.append(zone)
        elif kind == "LogPlayerPosition":
            c_id, _, x, y = _character(p, "character")
            t = elapsed(p)
            if c_id and x is not None and y is not None and t is not None:
                positions.setdefault(c_id, []).append((t, x, y, _timestamp(p.get("_D"))))

    tracks: list[PlayerTrack] = []
    for account_id in sorted(set(landings) | set(positions)):
        lx, ly, _ = landings.get(account_id, (None, None, None))
        route: list[tuple[int, int, int]] = []
        last_t: float | None = None
        samples = sorted(positions.get(account_id, []), key=lambda s: s[0])
        lands = sorted(all_landings.get(account_id, []))
        died = sorted(deaths.get(account_id, ()))
        kept = [s for s in samples if _is_on_ground(s[3], lands, died)]
        for i, (t, x, y, _) in enumerate(kept):
            is_last = i == len(kept) - 1
            if last_t is None or t - last_t >= ROUTE_INTERVAL_SECONDS or is_last:
                route.append((int(t), int(x), int(y)))
                last_t = t
        if len(route) > ROUTE_MAX_POINTS:
            step = len(route) / ROUTE_MAX_POINTS
            route = [route[int(i * step)] for i in range(ROUTE_MAX_POINTS - 1)] + [route[-1]]
        tracks.append(PlayerTrack(account_id=account_id, landing_x=lx, landing_y=ly, route=tuple(route)))

    ordered = sorted(events.values(), key=lambda e: (e.elapsed_seconds is None, e.elapsed_seconds or 0.0, e.fingerprint))
    if len(zones) > ZONE_MAX_POINTS:
        step = len(zones) / ZONE_MAX_POINTS
        zones = [zones[int(i * step)] for i in range(ZONE_MAX_POINTS - 1)] + [zones[-1]]
    return CombatTelemetry(events=tuple(ordered), tracks=tuple(tracks), zones=tuple(zones))
