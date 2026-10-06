from __future__ import annotations

import importlib
import sys
from copy import deepcopy
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


def _rollback_contract():
    root = str(ROOT)
    if root not in sys.path:
        sys.path.insert(0, root)
    rollback = importlib.import_module("tools.ops.rollback")
    return {
        "RollbackProofError": rollback.RollbackProofError,
        "assert_non_destructive_commands": rollback.assert_non_destructive_commands,
        "compare_authoritative_manifests": rollback.compare_authoritative_manifests,
        "create_local_rollback_proof": rollback.create_local_rollback_proof,
        "create_production_rollback_proof": rollback.create_production_rollback_proof,
        "validate_rollback_proof": rollback.validate_rollback_proof,
        "validate_production_rollback_proof": rollback.validate_production_rollback_proof,
    }


def _manifest(*, player_count: int = 3, head: str = "phase7_saved_comparisons") -> dict[str, object]:
    return {
        "schemas": ["app", "auth"],
        "tables": {
            "app.players": player_count,
            "app.matches": 12,
            "auth.user": 4,
            "auth.session": 2,
        },
        "app_alembic_head": head,
    }


def _images(prefix: str) -> dict[str, dict[str, str]]:
    if prefix == "known-good":
        return {
            "web": {
                "tag": "pubg-insight-web:p8-known-good-local",
                "digest": "sha256:" + "3" * 64,
            },
            "backend": {
                "tag": "pubg-insight-backend:p8-known-good-local",
                "digest": "sha256:" + "b" * 64,
            },
        }
    return {
        "web": {
            "tag": "pubg-insight-web:p9-candidate-local",
            "digest": "sha256:" + "5" * 64,
        },
        "backend": {
            "tag": "pubg-insight-backend:p9-candidate-local",
            "digest": "sha256:" + "c" * 64,
        },
    }


def _smoke() -> dict[str, bool]:
    return {
        "health": True,
        "readiness": True,
        "jwks": True,
        "product": True,
        "worker": True,
        "postgres": True,
        "redis": True,
        "parity": True,
    }


def _proof() -> dict[str, object]:
    contract = _rollback_contract()
    manifest = _manifest()
    return contract["create_local_rollback_proof"](
        known_good_images=_images("known-good"),
        candidate_images=_images("candidate"),
        before_manifest=manifest,
        candidate_manifest=deepcopy(manifest),
        restored_manifest=deepcopy(manifest),
        candidate_smoke=_smoke(),
        restored_smoke=_smoke(),
        same_volumes=True,
        repository_state="UNBORN",
    )


def test_local_image_proof_never_claims_production_git_sha_identity() -> None:
    contract = _rollback_contract()
    proof = _proof()

    assert proof["identity_kind"] == "local-image-digest"
    assert proof["production_identity_blocked"] is True
    assert proof["repository_state"] == "UNBORN"
    assert "production_git_sha" not in proof
    contract["validate_rollback_proof"](proof)

    false_production_claim = deepcopy(proof)
    false_production_claim["production_identity_blocked"] = False
    false_production_claim["production_git_sha"] = "a" * 40
    with pytest.raises(contract["RollbackProofError"]):
        contract["validate_rollback_proof"](false_production_claim)


def test_local_image_identities_require_explicit_sha256_digests_and_distinct_candidate() -> None:
    contract = _rollback_contract()
    proof = _proof()

    bad_digest = deepcopy(proof)
    bad_digest["candidate_images"]["web"]["digest"] = "latest"
    with pytest.raises(contract["RollbackProofError"]):
        contract["validate_rollback_proof"](bad_digest)

    same_candidate = deepcopy(proof)
    same_candidate["candidate_images"] = deepcopy(same_candidate["known_good_images"])
    with pytest.raises(contract["RollbackProofError"]):
        contract["validate_rollback_proof"](same_candidate)


def test_rollback_command_guard_rejects_destructive_downgrade_reset_and_volume_delete() -> None:
    contract = _rollback_contract()
    guard = contract["assert_non_destructive_commands"]
    error = contract["RollbackProofError"]

    guard(
        [
            "docker tag pubg-insight-web:dev pubg-insight-web:p9-candidate-local",
            "docker compose --env-file .env.example -f infra/compose.yaml -f infra/compose.parity.yaml up -d --no-build --wait",
        ]
    )

    destructive = (
        "alembic downgrade -1",
        "docker compose down -v",
        "docker compose down --volumes",
        "docker volume rm pubg-insight-postgres-data",
        "pg_restore --clean --dbname pubg_insight backup.dump",
        "psql -c 'DROP DATABASE pubg_insight'",
        "psql -c 'TRUNCATE app.players'",
    )
    for command in destructive:
        with pytest.raises(error, match="destructive"):
            guard([command])


def test_authoritative_manifest_comparison_requires_exact_schema_head_and_row_counts() -> None:
    contract = _rollback_contract()
    compare = contract["compare_authoritative_manifests"]
    error = contract["RollbackProofError"]
    before = _manifest()

    compare(before, deepcopy(before), deepcopy(before))

    bad_candidate_count = _manifest(player_count=4)
    with pytest.raises(error, match="candidate"):
        compare(before, bad_candidate_count, deepcopy(before))

    bad_restored_head = _manifest(head="older_head")
    with pytest.raises(error, match="restored"):
        compare(before, deepcopy(before), bad_restored_head)

    missing_auth = deepcopy(before)
    missing_auth["schemas"] = ["app"]
    with pytest.raises(error, match="auth"):
        compare(before, missing_auth, deepcopy(before))


def test_rollback_proof_requires_same_volumes_all_smokes_and_no_authoritative_drift() -> None:
    contract = _rollback_contract()
    validate = contract["validate_rollback_proof"]
    error = contract["RollbackProofError"]
    proof = _proof()

    validate(proof)

    wrong_volume = deepcopy(proof)
    wrong_volume["same_volumes"] = False
    with pytest.raises(error, match="volume"):
        validate(wrong_volume)

    failed_candidate_smoke = deepcopy(proof)
    failed_candidate_smoke["candidate_smoke"]["jwks"] = False
    with pytest.raises(error, match="candidate smoke"):
        validate(failed_candidate_smoke)

    failed_restored_smoke = deepcopy(proof)
    failed_restored_smoke["restored_smoke"]["product"] = False
    with pytest.raises(error, match="restored smoke"):
        validate(failed_restored_smoke)

    data_drift = deepcopy(proof)
    data_drift["restored_manifest"]["tables"]["app.matches"] = 11
    with pytest.raises(error, match="restored"):
        validate(data_drift)


def _production_manifest(*, cache_count: int = 4, match_count: int = 12) -> dict[str, object]:
    manifest = _manifest(head="20260922_0004")
    manifest["tables"]["app.matches"] = match_count
    manifest["tables"]["app.serving_cache_snapshots"] = cache_count
    return manifest


def _production_smoke() -> dict[str, bool]:
    return {
        "health": True,
        "readiness": True,
        "jwks": True,
        "product": True,
        "worker": True,
        "postgres": True,
        "redis": True,
    }


def _production_images(sha: str, web_digest: str, backend_digest: str) -> dict[str, dict[str, str]]:
    return {
        "web": {
            "tag": f"pubg-insight-web:{sha}",
            "digest": web_digest,
        },
        "backend": {
            "tag": f"pubg-insight-backend:{sha}",
            "digest": backend_digest,
        },
    }


def test_production_rollback_proof_requires_distinct_git_sha_bound_images_and_same_data() -> None:
    contract = _rollback_contract()
    create = contract["create_production_rollback_proof"]
    validate = contract["validate_production_rollback_proof"]
    error = contract["RollbackProofError"]

    candidate_sha = "a" * 40
    known_good_sha = "b" * 40
    before = _manifest(head="20260913_0003")
    proof = create(
        candidate_git_sha=candidate_sha,
        known_good_git_sha=known_good_sha,
        candidate_images=_production_images(
            candidate_sha,
            "sha256:" + "1" * 64,
            "sha256:" + "2" * 64,
        ),
        known_good_images=_production_images(
            known_good_sha,
            "sha256:" + "3" * 64,
            "sha256:" + "4" * 64,
        ),
        before_manifest=before,
        known_good_manifest=deepcopy(before),
        restored_manifest=deepcopy(before),
        known_good_smoke=_production_smoke(),
        restored_smoke=_production_smoke(),
        same_volumes=True,
        actions=[
            "docker compose up -d --no-deps web api worker",
            "docker compose up -d --no-deps web api worker",
        ],
    )

    assert proof["schema_version"] == 2
    assert proof["identity_kind"] == "production-git-sha"
    assert proof["candidate_git_sha"] == candidate_sha
    assert proof["known_good_git_sha"] == known_good_sha
    validate(proof)

    same_sha = deepcopy(proof)
    same_sha["known_good_git_sha"] = candidate_sha
    with pytest.raises(error, match="distinct"):
        validate(same_sha)

    invalid_sha = deepcopy(proof)
    invalid_sha["candidate_git_sha"] = "not-a-git-sha"
    with pytest.raises(error, match="Git SHA"):
        validate(invalid_sha)

    wrong_tag = deepcopy(proof)
    wrong_tag["known_good_images"]["web"]["tag"] = f"pubg-insight-web:{candidate_sha}"
    with pytest.raises(error, match="Git SHA"):
        validate(wrong_tag)

    wrong_volume = deepcopy(proof)
    wrong_volume["same_volumes"] = False
    with pytest.raises(error, match="volume"):
        validate(wrong_volume)

    drift = deepcopy(proof)
    drift["known_good_manifest"]["tables"]["app.matches"] = 11
    with pytest.raises(error, match="known-good"):
        validate(drift)


def test_production_rollback_proof_allows_only_monotonic_serving_cache_growth() -> None:
    contract = _rollback_contract()
    create = contract["create_production_rollback_proof"]
    validate = contract["validate_production_rollback_proof"]
    error = contract["RollbackProofError"]

    candidate_sha = "e" * 40
    known_good_sha = "f" * 40
    before = _production_manifest(cache_count=4)
    known_good = _production_manifest(cache_count=7)
    restored = _production_manifest(cache_count=8)
    proof = create(
        candidate_git_sha=candidate_sha,
        known_good_git_sha=known_good_sha,
        candidate_images=_production_images(
            candidate_sha,
            "sha256:" + "9" * 64,
            "sha256:" + "a" * 64,
        ),
        known_good_images=_production_images(
            known_good_sha,
            "sha256:" + "b" * 64,
            "sha256:" + "c" * 64,
        ),
        before_manifest=before,
        known_good_manifest=known_good,
        restored_manifest=restored,
        known_good_smoke=_production_smoke(),
        restored_smoke=_production_smoke(),
        same_volumes=True,
        actions=["docker compose up -d --no-deps web api worker"],
        non_authoritative_tables=["app.serving_cache_snapshots"],
    )

    assert proof["non_authoritative_tables"] == ["app.serving_cache_snapshots"]
    validate(proof)

    cache_regression = deepcopy(proof)
    cache_regression["restored_manifest"]["tables"]["app.serving_cache_snapshots"] = 3
    with pytest.raises(error, match="serving_cache_snapshots"):
        validate(cache_regression)

    authoritative_drift = deepcopy(proof)
    authoritative_drift["restored_manifest"]["tables"]["app.matches"] = 13
    with pytest.raises(error, match="restored"):
        validate(authoritative_drift)

    unsupported_exception = deepcopy(proof)
    unsupported_exception["non_authoritative_tables"] = ["app.matches"]
    with pytest.raises(error, match="non-authoritative"):
        validate(unsupported_exception)


def test_production_rollback_proof_rejects_local_identity_failed_smoke_and_destructive_actions() -> None:
    contract = _rollback_contract()
    create = contract["create_production_rollback_proof"]
    validate = contract["validate_production_rollback_proof"]
    error = contract["RollbackProofError"]

    candidate_sha = "c" * 40
    known_good_sha = "d" * 40
    manifest = _manifest(head="20260913_0003")
    proof = create(
        candidate_git_sha=candidate_sha,
        known_good_git_sha=known_good_sha,
        candidate_images=_production_images(
            candidate_sha,
            "sha256:" + "5" * 64,
            "sha256:" + "6" * 64,
        ),
        known_good_images=_production_images(
            known_good_sha,
            "sha256:" + "7" * 64,
            "sha256:" + "8" * 64,
        ),
        before_manifest=manifest,
        known_good_manifest=deepcopy(manifest),
        restored_manifest=deepcopy(manifest),
        known_good_smoke=_production_smoke(),
        restored_smoke=_production_smoke(),
        same_volumes=True,
        actions=["docker compose up -d --no-deps web api worker"],
    )
    validate(proof)

    local_identity = deepcopy(proof)
    local_identity["identity_kind"] = "local-image-digest"
    with pytest.raises(error, match="production-git-sha"):
        validate(local_identity)

    failed_smoke = deepcopy(proof)
    failed_smoke["known_good_smoke"]["jwks"] = False
    with pytest.raises(error, match="known-good smoke"):
        validate(failed_smoke)

    destructive = deepcopy(proof)
    destructive["actions"] = ["alembic downgrade -1"]
    with pytest.raises(error, match="destructive"):
        validate(destructive)
