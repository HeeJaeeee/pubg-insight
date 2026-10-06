from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_fastapi_authz_boundary_has_no_auth_table_shortcut() -> None:
    authz = ROOT / "backend" / "src" / "pubg_insight" / "authz"
    source = "\n".join(path.read_text(encoding="utf-8") for path in authz.rglob("*.py"))
    assert "auth_subject" not in source
    assert "better_auth" not in source.lower()
    assert "auth.session" not in source.lower()
    assert "auth.user" not in source.lower()


def test_alembic_remains_application_schema_owner_only() -> None:
    alembic = ROOT / "backend" / "alembic"
    for path in alembic.rglob("*.py"):
        content = path.read_text(encoding="utf-8").lower()
        assert "create schema auth" not in content
        assert "auth.account" not in content
        assert "auth.session" not in content
