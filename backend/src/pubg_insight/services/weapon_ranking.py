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

_OK_SQL = text(
    """
SELECT m.match_id FROM app.matches m
WHERE m.ingestion_status = 'complete' AND m.telemetry_version >= 2
  AND m.match_type IN :types AND m.game_mode IN :modes
ORDER BY m.match_id
"""
).bindparams(bindparam("types", expanding=True), bindparam("modes", expanding=True))

# The aggregate for a chunk of matches. The match filter is repeated on the kill and damage joins on purpose: without it the
# planner scans and sorts the whole 15 M-row damage table per chunk (measured 62 s and 2 GB of temp files against 11 s). Every group is keyed by match, so chunk results simply add up; the averages are
# carried as sums and counts (placement sum, matches with a placement, top-10 count) and divided once after the merge.
_CHUNK_SQL = text(
    """
WITH atk AS (
  SELECT DISTINCT w.match_id, w.player_account_id acc, w.weapon_item_id wid, w.attack_id
  FROM app.weapon_use_evidence w
  WHERE w.match_id IN :ids AND w.player_account_id NOT LIKE 'ai.%' AND w.weapon_item_id <> ''
),
use AS (SELECT wid, match_id, acc, count(*) attacks FROM atk GROUP BY 1, 2, 3),
k AS (
  SELECT a.wid, count(*) kills FROM atk a
  JOIN app.kill_evidence e ON e.match_id = a.match_id AND e.attack_id = a.attack_id AND e.killer_account_id = a.acc
  WHERE e.match_id IN :ids AND NOT e.is_suicide GROUP BY 1
),
d AS (
  SELECT a.wid, sum(e.damage) damage FROM atk a
  JOIN app.damage_evidence e ON e.match_id = a.match_id AND e.attack_id = a.attack_id
   AND e.attacker_account_id = a.acc AND e.victim_account_id <> a.acc
  WHERE e.match_id IN :ids
  GROUP BY 1
),
u AS (
  SELECT s.wid, count(*) uses, sum(s.attacks) attacks,
         coalesce(sum(p.placement), 0) psum, count(p.placement) pn,
         coalesce(sum(CASE WHEN p.placement IS NOT NULL THEN (p.placement <= 10)::int END), 0) top10n
  FROM use s LEFT JOIN app.match_participants p ON p.match_id = s.match_id AND p.account_id = s.acc
  GROUP BY 1
)
SELECT u.wid, u.uses, u.attacks, coalesce(k.kills, 0) kills, coalesce(d.damage, 0) damage, u.psum, u.pn, u.top10n
FROM u LEFT JOIN k USING (wid) LEFT JOIN d USING (wid)
"""
).bindparams(bindparam("ids", expanding=True))

CHUNK_MATCHES = 100  # about 0.4 M weapon rows per chunk: sorts and hashes stay in memory instead of spilling GBs to disk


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
        # Bounded memory on the 1 GB database container: no parallel workers, a moderate work_mem for these statements.
        session.execute(text("SET LOCAL work_mem = '48MB'"))
        session.execute(text("SET LOCAL max_parallel_workers_per_gather = 0"))
        match_ids = [r.match_id for r in session.execute(_OK_SQL, {"types": MATCH_TYPES, "modes": GAME_MODES}).all()]
        totals: dict[str, list[float]] = {}  # wid -> uses, attacks, kills, damage, placement sum, placement count, top-10 count
        for start in range(0, len(match_ids), CHUNK_MATCHES):
            for r in session.execute(_CHUNK_SQL, {"ids": match_ids[start : start + CHUNK_MATCHES]}).all():
                row = totals.setdefault(r.wid, [0.0] * 7)
                for index, value in enumerate((r.uses, r.attacks, r.kills, r.damage, r.psum, r.pn, r.top10n)):
                    row[index] += float(value)
        ranked = sorted(((wid, v) for wid, v in totals.items() if v[0] >= MIN_USES), key=lambda item: (-item[1][0], item[0]))
        return WeaponRankingResponse(
            ready=True,
            computed_at=datetime.now(UTC).isoformat(),
            matches=len(match_ids),
            min_uses=MIN_USES,
            items=[
                WeaponRankingItem(
                    weapon_item_id=wid,
                    uses=int(v[0]),
                    attacks=int(v[1]),
                    kills=int(v[2]),
                    damage=v[3],
                    average_placement=None if v[5] == 0 else v[4] / v[5],
                    top10_rate=None if v[5] == 0 else v[6] / v[5],
                )
                for wid, v in ranked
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
                session.execute(text("SET LOCAL statement_timeout = '20min'"))  # whole refresh; each chunk is a short statement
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
