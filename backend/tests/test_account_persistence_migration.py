from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest


def test_phase6_account_persistence_migration_file_exists() -> None:
    versions_dir = Path(__file__).resolve().parents[1] / "alembic" / "versions"
    candidates = list(versions_dir.glob("*phase6_account_persistence.py"))
    assert len(candidates) == 1, (
        f"Expected exactly one Phase 6 account persistence migration in {versions_dir}, found {candidates}"
    )

    migration_file = candidates[0]
    spec = importlib.util.spec_from_file_location("phase6_migration", migration_file)
    assert spec is not None and spec.loader is not None
    migration_mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration_mod)

    assert getattr(migration_mod, "revision", None) == "20260913_0002"
    assert getattr(migration_mod, "down_revision", None) == "20260912_0001"
    assert hasattr(migration_mod, "upgrade"), "Migration must define upgrade()"
    assert hasattr(migration_mod, "downgrade"), "Migration must define downgrade()"


def test_phase6_migration_touches_only_app_schema() -> None:
    versions_dir = Path(__file__).resolve().parents[1] / "alembic" / "versions"
    candidates = list(versions_dir.glob("*phase6_account_persistence.py"))
    if not candidates:
        pytest.fail("Phase 6 migration file does not exist")

    content = candidates[0].read_text(encoding="utf-8")
    assert "schema='auth'" not in content and 'schema="auth"' not in content, (
        "Phase 6 migration must never touch 'auth' schema"
    )
    assert "account_preferences" in content
    assert "player_favorites" in content
    assert "recent_player_searches" in content
