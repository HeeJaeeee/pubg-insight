"""Global weapon ranking: per-weapon usage, kills, damage and placement over every stored real match.

Same attack-chain definitions as analytics/metrics.py (docs/DATA_DEFINITIONS.md "Global weapon ranking"),
aggregated across players. Class grouping and class shares are a web concern (registry).
"""

from __future__ import annotations

import threading
from collections.abc import Callable
from datetime import UTC, datetime

from sqlalchemy import bindparam, text
from sqlalchemy.orm import Session

from pubg_insight.api.contract import WeaponRankingItem, WeaponRankingResponse
from pubg_insight.repositories.database import session_scope
from pubg_insight.serving.response_cache import KEY_PREFIX, ResponseCache
from pubg_insight.services.map_overview import GAME_MODES, MATCH_TYPES

MIN_USES = 30
FRESH_SECONDS = 6 * 3600  # recompute in the background after this
KEEP_SECONDS = 48 * 3600  # stale data is served (while refreshing) up to this age

_KEY = f"{KEY_PREFIX}:weapons:v1:ranking"
_FAIL_KEY = f"{KEY_PREFIX}:weapons:v1:ranking:failed"
_RUNNING_KEY = f"{KEY_PREFIX}:weapons:v1:ranking:running"  # cross-process single flight (the thread lock below is per process)

_SQL = text(
    """
WITH ok AS (
  SELECT m.match_id FROM app.matches m
  WHERE m.ingestion_status = 'complete' AND m.telemetry_version >= 2
    AND m.match_type IN :types AND m.game_mode IN :modes
),
atk AS (
  SELECT DISTINCT w.match_id, w.player_account_id acc, w.weapon_item_id wid, w.attack_id
  FROM app.weapon_use_evidence w JOIN ok USING (match_id)
  WHERE w.player_account_id NOT LIKE 'ai.%' AND w.weapon_item_id <> ''
),
use AS (SELECT wid, match_id, acc, count(*) attacks FROM atk GROUP BY 1, 2, 3),
k AS (
  SELECT a.wid, count(*) kills FROM atk a
  JOIN app.kill_evidence e ON e.match_id = a.match_id AND e.attack_id = a.attack_id AND e.killer_account_id = a.acc
  WHERE NOT e.is_suicide GROUP BY 1
),
d AS (
  SELECT a.wid, sum(e.damage) damage FROM atk a
  JOIN app.damage_evidence e ON e.match_id = a.match_id AND e.attack_id = a.attack_id
   AND e.attacker_account_id = a.acc AND e.victim_account_id <> a.acc
  GROUP BY 1
),
u AS (
  SELECT s.wid, count(*) uses, sum(s.attacks) attacks, avg(p.placement) avgp,
         avg(CASE WHEN p.placement IS NOT NULL THEN (p.placement <= 10)::int END) top10
  FROM use s LEFT JOIN app.match_participants p ON p.match_id = s.match_id AND p.account_id = s.acc
  GROUP BY 1
)
SELECT u.wid, u.uses, u.attacks, coalesce(k.kills, 0) kills, coalesce(d.damage, 0) damage, u.avgp, u.top10,
       (SELECT count(*) FROM ok) matches
FROM u LEFT JOIN k USING (wid) LEFT JOIN d USING (wid)
WHERE u.uses >= :min_uses ORDER BY u.uses DESC, u.wid
"""
).bindparams(bindparam("types", expanding=True), bindparam("modes", expanding=True))


_running = threading.Lock()  # one refresh per API process; the aggregate takes minutes on the production table sizes


def _spawn(fn: Callable[[], None]) -> None:
    threading.Thread(target=fn, name="weapon-ranking-refresh", daemon=True).start()


class WeaponRankingService:
    """Serves the cached ranking; the heavy aggregate (minutes on prod) always runs off the request path."""

    def __init__(
        self,
        session: Session,
        cache: ResponseCache | None = None,
        *,
        spawn: Callable[[Callable[[], None]], None] = _spawn,
        session_scope_factory: Callable[[], object] = session_scope,
    ) -> None:
        self._session = session
        self._cache = cache
        self._spawn = spawn
        self._scope = session_scope_factory

    def compute(self, session: Session) -> WeaponRankingResponse:
        rows = session.execute(_SQL, {"types": MATCH_TYPES, "modes": GAME_MODES, "min_uses": MIN_USES}).all()
        return WeaponRankingResponse(
            ready=True,
            computed_at=datetime.now(UTC).isoformat(),
            matches=int(rows[0].matches) if rows else 0,
            min_uses=MIN_USES,
            items=[
                WeaponRankingItem(
                    weapon_item_id=r.wid,
                    uses=int(r.uses),
                    attacks=int(r.attacks),
                    kills=int(r.kills),
                    damage=float(r.damage),
                    average_placement=None if r.avgp is None else float(r.avgp),
                    top10_rate=None if r.top10 is None else float(r.top10),
                )
                for r in rows
            ],
        )

    def _refresh(self) -> None:
        if not _running.acquire(blocking=False):
            return
        if self._cache is not None:
            if self._cache.get(_RUNNING_KEY) is not None:
                _running.release()
                return
            self._cache.set(_RUNNING_KEY, {"running": True}, 25 * 60)  # expires on its own if the process dies mid-run
        try:
            with self._scope() as session:  # type: ignore[attr-defined]
                session.execute(text("SET LOCAL statement_timeout = '20min'"))
                out = self.compute(session)
            if self._cache is not None:
                self._cache.set(_KEY, out.model_dump(mode="json"), KEEP_SECONDS)
        except Exception:
            if self._cache is not None:  # back off five minutes instead of re-running a failing minutes-long query per request
                self._cache.set(_FAIL_KEY, {"failed": True}, 300)
            raise
        finally:
            if self._cache is not None:
                self._cache.delete(_RUNNING_KEY)
            _running.release()

    def _kick(self) -> None:
        if self._cache is None or self._cache.get(_FAIL_KEY) is None:
            self._spawn(self._refresh)

    def ranking(self) -> WeaponRankingResponse:
        if self._cache is None:
            return self.compute(self._session)
        hit = self._cache.get(_KEY)
        if hit is not None:
            out = WeaponRankingResponse.model_validate(hit)
            age = (datetime.now(UTC) - datetime.fromisoformat(out.computed_at)).total_seconds() if out.computed_at else FRESH_SECONDS
            if age >= FRESH_SECONDS:
                self._kick()
            return out
        self._kick()
        return WeaponRankingResponse(ready=False, matches=0, min_uses=MIN_USES, items=[])
