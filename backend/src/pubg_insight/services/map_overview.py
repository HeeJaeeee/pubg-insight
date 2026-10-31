"""Per-map overview for the Home map strip: where players land and die, which weapons kill, from how far.

Built only from rows this site already stores (player_tracks landings, combat_events kills, matches).
The sample is the matches this site collected, not all of PUBG: the response says so and flags thin maps.
"""

from __future__ import annotations

from typing import Any

from sqlalchemy import bindparam, text
from sqlalchemy.orm import Session

from pubg_insight.api.contract import (
    MapCell,
    MapListResponse,
    MapOverviewResponse,
    MapSample,
    MapSummaryItem,
    MapWeaponStat,
)
from pubg_insight.serving.response_cache import KEY_PREFIX, ResponseCache

# lobby maps (Home strip); anything else is not a map page
MAP_KEYS = (
    "Baltic_Main",
    "Desert_Main",
    "Tiger_Main",
    "DihorOtok_Main",
    "Kiki_Main",
    "Savage_Main",
    "Neon_Main",
    "Summerland_Main",
    "Chimera_Main",
)
CELL_CM = 10_000  # 100 m
THIN_MATCHES = 30
TTL_OVERVIEW = 6 * 3600
TTL_LIST = 3600
TOP_WEAPONS = 10
# real matchmaking only: no custom, arcade, event, training or AI-royale rooms
MATCH_TYPES = ("official", "competitive")
GAME_MODES = ("solo", "duo", "squad", "solo-fpp", "duo-fpp", "squad-fpp")

_MATCHES = """
  m.ingestion_status = 'complete'
  AND m.telemetry_version >= 2
  AND m.match_type IN :types
  AND m.game_mode IN :modes
"""


class MapNotFoundError(LookupError):
    pass


def _params(**extra: Any) -> dict[str, Any]:
    return {"types": MATCH_TYPES, "modes": GAME_MODES, "cell": CELL_CM, **extra}


def _stmt(sql: str, *expanding: str) -> Any:
    return text(sql).bindparams(*(bindparam(name, expanding=True) for name in ("types", "modes", *expanding)))


class MapOverviewService:
    def __init__(self, session: Session, cache: ResponseCache | None = None) -> None:
        self._session = session
        self._cache = cache

    def list_maps(self) -> MapListResponse:
        key = f"{KEY_PREFIX}:maps:v1:list"
        if self._cache is not None and (hit := self._cache.get(key)) is not None:
            return MapListResponse.model_validate(hit)
        rows = self._session.execute(
            _stmt(
                f"""SELECT m.map_name, count(*) n, min(m.created_at) first_at, max(m.created_at) last_at
                    FROM app.matches m WHERE {_MATCHES} AND m.map_name IN :maps GROUP BY m.map_name""",
                "maps",
            ),
            _params(maps=MAP_KEYS),
        ).all()
        by_map = {r.map_name: r for r in rows}
        items = [
            MapSummaryItem(
                map_name=k,
                matches=int(by_map[k].n) if k in by_map else 0,
                first_at=by_map[k].first_at if k in by_map else None,
                last_at=by_map[k].last_at if k in by_map else None,
            )
            for k in MAP_KEYS
        ]
        out = MapListResponse(items=items)
        if self._cache is not None:
            self._cache.set(key, out.model_dump(mode="json"), TTL_LIST)
        return out

    def overview(self, map_name: str) -> MapOverviewResponse:
        if map_name not in MAP_KEYS:
            raise MapNotFoundError(map_name)
        key = f"{KEY_PREFIX}:maps:v1:{map_name}"
        if self._cache is not None and (hit := self._cache.get(key)) is not None:
            return MapOverviewResponse.model_validate(hit)
        p = _params(map=map_name)
        sample = self._session.execute(
            _stmt(f"SELECT count(*) n, min(m.created_at) first_at, max(m.created_at) last_at FROM app.matches m WHERE {_MATCHES} AND m.map_name = :map"),
            p,
        ).one()
        landings = [
            MapCell(x=r.gx, y=r.gy, n=r.n)
            for r in self._session.execute(
                _stmt(
                    f"""SELECT floor(t.landing_x / :cell)::int gx, floor(t.landing_y / :cell)::int gy, count(*) n
                        FROM app.player_tracks t JOIN app.matches m USING (match_id)
                        WHERE {_MATCHES} AND m.map_name = :map
                          AND t.landing_x IS NOT NULL AND t.landing_y IS NOT NULL AND t.account_id NOT LIKE 'ai.%'
                        GROUP BY 1, 2"""
                ),
                p,
            )
        ]
        kills = f"""FROM app.combat_events c JOIN app.matches m USING (match_id)
                    WHERE {_MATCHES} AND m.map_name = :map AND c.kind = 'kill' AND NOT c.is_suicide
                      AND c.attacker_account_id <> '' AND c.attacker_account_id <> c.victim_account_id
                      AND c.attacker_account_id NOT LIKE 'ai.%' AND c.victim_account_id NOT LIKE 'ai.%'"""
        deaths = [
            MapCell(x=r.gx, y=r.gy, n=r.n)
            for r in self._session.execute(
                _stmt(
                    f"""SELECT floor(c.victim_x / :cell)::int gx, floor(c.victim_y / :cell)::int gy, count(*) n
                        {kills} AND c.victim_x IS NOT NULL AND c.victim_y IS NOT NULL GROUP BY 1, 2"""
                ),
                p,
            )
        ]
        gun = f"{kills} AND c.damage_category = 'Damage_Gun' AND c.distance > 0 AND c.damage_causer <> ''"
        weapons = [
            MapWeaponStat(damage_causer=r.damage_causer, kills=r.n, headshot_kills=r.hs, median_distance_m=round(float(r.med) / 100, 1))
            for r in self._session.execute(
                _stmt(
                    f"""SELECT c.damage_causer, count(*) n, count(*) FILTER (WHERE c.is_headshot) hs,
                               percentile_cont(0.5) WITHIN GROUP (ORDER BY c.distance) med
                        {gun} GROUP BY c.damage_causer ORDER BY n DESC, c.damage_causer LIMIT {TOP_WEAPONS}"""
                ),
                p,
            )
        ]
        dist = self._session.execute(
            _stmt(f"SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY c.distance) med, percentile_cont(0.9) WITHIN GROUP (ORDER BY c.distance) p90 {gun}"),
            p,
        ).one()
        out = MapOverviewResponse(
            map_name=map_name,
            cell_cm=CELL_CM,
            thin=int(sample.n) < THIN_MATCHES,
            sample=MapSample(
                matches=int(sample.n),
                landings=sum(c.n for c in landings),
                deaths=sum(c.n for c in deaths),
                first_at=sample.first_at,
                last_at=sample.last_at,
            ),
            landings=landings,
            deaths=deaths,
            weapons=weapons,
            kill_distance_median_m=None if dist.med is None else round(float(dist.med) / 100, 1),
            kill_distance_p90_m=None if dist.p90 is None else round(float(dist.p90) / 100, 1),
        )
        if self._cache is not None:
            self._cache.set(key, out.model_dump(mode="json"), TTL_OVERVIEW)
        return out
