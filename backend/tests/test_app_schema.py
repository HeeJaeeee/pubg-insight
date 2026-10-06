from __future__ import annotations

from pathlib import Path

from sqlalchemy import JSON, Table
from sqlalchemy.dialects.postgresql import JSONB

from pubg_insight.repositories.models import (
    AttachmentTransitionModel,
    DamageEvidenceModel,
    IngestionIssueModel,
    IngestionRunModel,
    KillEvidenceModel,
    MatchModel,
    MatchParticipantModel,
    PlayerMatchRefModel,
    PlayerModel,
    WeaponUseEvidenceModel,
)

EXPECTED_MODELS = [
    PlayerModel,
    PlayerMatchRefModel,
    MatchModel,
    MatchParticipantModel,
    WeaponUseEvidenceModel,
    DamageEvidenceModel,
    KillEvidenceModel,
    AttachmentTransitionModel,
    IngestionIssueModel,
    IngestionRunModel,
]


def test_all_models_belong_to_app_schema() -> None:
    for model in EXPECTED_MODELS:
        table = model.__table__
        assert isinstance(table, Table)
        assert table.schema == "app", f"Table {table.name} must belong to schema 'app', got {table.schema!r}"


def test_no_model_references_auth_schema() -> None:
    for model in EXPECTED_MODELS:
        table = model.__table__
        assert isinstance(table, Table)
        for fk in table.foreign_keys:
            target_schema = fk.column.table.schema
            assert target_schema != "auth", f"Table {table.name} must not reference 'auth' schema, got {target_schema!r}"
            assert target_schema == "app", f"Table {table.name} FK must reference 'app' schema, got {target_schema!r}"


def test_no_raw_telemetry_or_json_payload_columns() -> None:
    forbidden_names = {"raw_telemetry", "payload", "raw_data", "raw_json", "api_key", "token", "authorization"}
    for model in EXPECTED_MODELS:
        table = model.__table__
        assert isinstance(table, Table)
        for column in table.columns:
            assert column.name.lower() not in forbidden_names, (
                f"Column {column.name} in table {table.name} violates raw storage/secret policy"
            )
            assert not isinstance(column.type, (JSON, JSONB)), (
                f"Column {column.name} in table {table.name} must not be JSON/JSONB; store normalized fields only"
            )


def test_evidence_tables_have_match_and_fingerprint_primary_key() -> None:
    evidence_models = [
        WeaponUseEvidenceModel,
        DamageEvidenceModel,
        KillEvidenceModel,
        AttachmentTransitionModel,
    ]
    for model in evidence_models:
        table = model.__table__
        assert isinstance(table, Table)
        pk_cols = [c.name for c in table.primary_key]
        assert pk_cols == ["match_id", "event_fingerprint"], (
            f"Table {table.name} must have composite PK (match_id, event_fingerprint), got {pk_cols}"
        )


def test_alembic_configuration_files_exist() -> None:
    backend_root = Path(__file__).resolve().parents[1]
    alembic_ini = backend_root / "alembic.ini"
    alembic_env = backend_root / "alembic" / "env.py"
    alembic_mako = backend_root / "alembic" / "script.py.mako"

    assert alembic_ini.exists(), "alembic.ini must exist in backend root"
    assert alembic_env.exists(), "alembic/env.py must exist"
    assert alembic_mako.exists(), "alembic/script.py.mako must exist"
