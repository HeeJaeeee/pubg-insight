from __future__ import annotations

import importlib.util
from pathlib import Path


def _load_phase7_migration():
    versions_dir = Path(__file__).resolve().parents[1] / "alembic" / "versions"
    candidates = list(versions_dir.glob("*phase7_saved_comparisons.py"))
    assert len(candidates) == 1, (
        f"Expected exactly one Phase 7 saved-comparison migration in {versions_dir}, found {candidates}"
    )
    migration_file = candidates[0]
    spec = importlib.util.spec_from_file_location("phase7_saved_comparisons", migration_file)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return migration_file, module


def test_phase7_saved_comparison_migration_is_additive_after_phase6() -> None:
    _, migration = _load_phase7_migration()
    assert migration.revision == "20260913_0003"
    assert migration.down_revision == "20260913_0002"
    assert callable(migration.upgrade)
    assert callable(migration.downgrade)


def test_phase7_migration_creates_exactly_two_app_tables_and_no_auth_schema() -> None:
    migration_file, _ = _load_phase7_migration()
    source = migration_file.read_text(encoding="utf-8")

    assert source.count("op.create_table(") == 2
    assert '"saved_comparisons"' in source
    assert '"saved_comparison_items"' in source
    assert 'schema="app"' in source
    assert 'schema="auth"' not in source
    assert "auth." not in source
    assert "app.players.platform" in source
    assert "app.players.account_id" in source
    assert "ondelete=\"CASCADE\"" in source
    assert "ix_saved_comparisons_subject_updated" in source


def test_phase7_migration_stores_recipe_identity_not_metric_snapshots() -> None:
    migration_file, _ = _load_phase7_migration()
    source = migration_file.read_text(encoding="utf-8")

    for forbidden in (
        "usage_rate",
        "kills",
        "damage",
        "average_placement_when_used",
        "top10_rate_when_used",
        "metric_definition_version",
        "parser_version",
    ):
        assert forbidden not in source
