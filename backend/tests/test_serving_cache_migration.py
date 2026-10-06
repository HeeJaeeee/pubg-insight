from __future__ import annotations

import importlib.util
from pathlib import Path


def _load_serving_cache_migration():
    versions_dir = Path(__file__).resolve().parents[1] / "alembic" / "versions"
    candidates = list(versions_dir.glob("*serving_cache.py"))
    assert len(candidates) == 1, (
        f"Expected exactly one serving-cache migration in {versions_dir}, found {candidates}"
    )
    migration_file = candidates[0]
    spec = importlib.util.spec_from_file_location("serving_cache", migration_file)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return migration_file, module


def test_serving_cache_migration_is_additive_after_phase7() -> None:
    _, migration = _load_serving_cache_migration()

    assert migration.revision == "20260922_0004"
    assert migration.down_revision == "20260913_0003"
    assert callable(migration.upgrade)
    assert callable(migration.downgrade)


def test_serving_cache_migration_creates_one_app_owned_normalized_snapshot_table() -> None:
    migration_file, _ = _load_serving_cache_migration()
    source = migration_file.read_text(encoding="utf-8")

    assert source.count("op.create_table(") == 1
    assert '"serving_cache_snapshots"' in source
    assert 'schema="app"' in source
    assert 'schema="auth"' not in source
    assert "auth." not in source

    for column in (
        "cache_key",
        "kind",
        "platform",
        "account_id",
        "season_id",
        "payload",
        "fetched_at",
        "expires_at",
    ):
        assert f'"{column}"' in source

    assert "sa.JSON()" in source
    assert "ix_serving_cache_kind_expiry" in source
    assert "current_season" in source
    assert "season" in source
    assert "ranked" in source
    assert "lifetime" in source


def test_serving_cache_migration_does_not_persist_raw_provider_documents() -> None:
    migration_file, _ = _load_serving_cache_migration()
    source = migration_file.read_text(encoding="utf-8").lower()

    for forbidden in (
        "raw_payload",
        "provider_payload",
        "telemetry_url",
        "authorization",
        "access_token",
        "refresh_token",
    ):
        assert forbidden not in source
