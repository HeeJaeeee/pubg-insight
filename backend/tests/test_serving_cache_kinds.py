"""Every serving-cache snapshot kind the service writes must be allowed by the DB constraint.

Regression: v2 'mastery' / 'leaderboard' snapshots violated ck_serving_cache_snapshots_kind
(0004 allowed only season kinds) and the endpoints returned HTTP 500 in production.
"""

from __future__ import annotations

import importlib.util
import re
from pathlib import Path

from pubg_insight.repositories.models import ServingCacheSnapshotModel

BACKEND = Path(__file__).resolve().parents[1]


def _written_kinds() -> set[str]:
    source = (BACKEND / "src" / "pubg_insight" / "services" / "product.py").read_text(encoding="utf-8")
    return set(re.findall(r'kind="([a-z_]+)",\s*\n\s*platform=', source))


def _allowed(sql: str) -> set[str]:
    return set(re.findall(r"'([a-z_]+)'", sql))


def test_model_constraint_allows_every_written_kind() -> None:
    written = _written_kinds()
    assert {"mastery", "leaderboard", "season", "ranked", "lifetime", "current_season"} <= written
    constraint = next(c for c in ServingCacheSnapshotModel.__table__.constraints if c.name == "ck_serving_cache_snapshots_kind")
    assert written <= _allowed(str(constraint.sqltext))


def test_latest_migration_matches_the_model() -> None:
    path = BACKEND / "alembic" / "versions" / "20260928_0007_serving_cache_kinds.py"
    spec = importlib.util.spec_from_file_location("m0007", path)
    module = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(module)
    assert _written_kinds() <= _allowed(module.NEW_KINDS)
    constraint = next(c for c in ServingCacheSnapshotModel.__table__.constraints if c.name == "ck_serving_cache_snapshots_kind")
    assert _allowed(module.NEW_KINDS) == _allowed(str(constraint.sqltext))
