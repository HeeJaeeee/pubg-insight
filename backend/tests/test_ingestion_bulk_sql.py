from __future__ import annotations

import importlib.util
import io
import json
from dataclasses import replace
from pathlib import Path

from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, event, func, select, text
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateIndex

from pubg_insight.pubg.normalizer import normalize_match_bundle
from pubg_insight.repositories.ingestion import IngestionRepository, compact_environment_damage
from pubg_insight.repositories.models import Base, PlayerModel, WeaponUseEvidenceModel

ROOT = Path(__file__).resolve().parents[2]


def test_many_evidence_rows_are_bulk_inserted_and_idempotent():
    fix = ROOT / "tests/fixtures/pubg"
    match = json.loads((fix / "match/match.json").read_text(encoding="utf-8"))
    events = [row for name in ("attack", "damage", "kill", "attach", "detach", "match_end")
              for row in json.loads((fix / f"telemetry/{name}.json").read_text(encoding="utf-8"))]
    bundle = normalize_match_bundle(match, events, platform="steam")
    uses = tuple(replace(bundle.events.weapon_uses[0], attack_id=n) for n in range(1001))
    bundle = replace(bundle, events=replace(bundle.events, weapon_uses=(*uses, uses[0])))
    engine = create_engine("sqlite://")
    with engine.connect() as conn:
        conn.execute(text("ATTACH DATABASE '' AS app"))
        conn.commit()
    Base.metadata.create_all(engine)
    sql: list[str] = []

    @event.listens_for(engine, "before_cursor_execute")
    def observe(conn, cursor, statement, parameters, context, executemany):
        sql.append(statement)

    with Session(engine) as session:
        repo = IngestionRepository(session)
        repo.persist_normalized_match(bundle)
        session.commit()
        repo.persist_normalized_match(bundle)
        session.commit()
        writes = [s for s in sql if s.startswith("INSERT INTO app.weapon_use_evidence")]
        checks = [s for s in sql if s.startswith("SELECT") and any(
            f"FROM app.{table}" in s for table in (
                "weapon_use_evidence", "damage_evidence", "kill_evidence", "attachment_transitions", "ingestion_issues"
            )
        )]
        assert checks == [], "Per-event existence SELECT must not grow with evidence volume"
        assert len(writes) <= 6, "Each replay must need only bounded multi-row chunks"
        assert session.scalar(select(func.count()).select_from(WeaponUseEvidenceModel)) == 1001
        # attacker-less damage is stored compacted per victim and category (same per-victim sums)
        assert set(repo.load_persisted_match(match["data"]["id"]).events.damage) == set(compact_environment_damage(bundle.events.damage))
    engine.dispose()


def test_name_lookup_metadata_compiles_nonunique_expression_index():
    index = next((i for i in PlayerModel.__table__.indexes if i.name == "ix_players_platform_lower_name"), None)
    assert index is not None
    assert not index.unique
    assert str(CreateIndex(index).compile(dialect=postgresql.dialect())) == (
        "CREATE INDEX ix_players_platform_lower_name ON app.players (platform, lower(player_name))"
    )


def test_name_lookup_migration_emits_concurrent_app_index(monkeypatch):
    path = ROOT / "backend/alembic/versions/20261106_0011_player_name_lookup.py"
    assert path.exists(), "Missing additive player-name migration"
    spec = importlib.util.spec_from_file_location("player_name_lookup", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    output = io.StringIO()
    context = MigrationContext.configure(dialect_name="postgresql", opts={"as_sql": True, "output_buffer": output})
    monkeypatch.setattr(module, "op", Operations(context))
    module.upgrade()
    sql = output.getvalue()
    assert "CREATE INDEX CONCURRENTLY ix_players_platform_lower_name ON app.players (platform, lower(player_name))" in sql
    assert "CREATE UNIQUE" not in sql
    assert module.down_revision == "20261101_0010"
