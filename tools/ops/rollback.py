from __future__ import annotations

import json
import re
from collections.abc import Mapping, Sequence
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


class RollbackProofError(RuntimeError):
    """Raised when a Phase 9 local rollback proof violates the frozen contract."""


_REQUIRED_SMOKES = {
    "health",
    "readiness",
    "jwks",
    "product",
    "worker",
    "postgres",
    "redis",
    "parity",
}
_IMAGE_SERVICES = {"web", "backend"}
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_GIT_SHA_RE = re.compile(r"^[0-9a-f]{40}$")
_PRODUCTION_REQUIRED_SMOKES = {
    "health",
    "readiness",
    "jwks",
    "product",
    "worker",
    "postgres",
    "redis",
}
_PRODUCTION_NON_AUTHORITATIVE_MONOTONIC_TABLES = frozenset(
    {"app.serving_cache_snapshots"}
)
_DESTRUCTIVE_PATTERNS = (
    re.compile(r"\balembic\s+downgrade\b", re.IGNORECASE),
    re.compile(r"\bdocker\s+compose\b.*\bdown\b.*(?:\s-v\b|--volumes\b)", re.IGNORECASE),
    re.compile(r"\bdocker\s+volume\s+(?:rm|prune)\b", re.IGNORECASE),
    re.compile(r"\bpg_restore\b.*\s--clean\b", re.IGNORECASE),
    re.compile(r"\bdrop\s+database\b", re.IGNORECASE),
    re.compile(r"\btruncate\s+", re.IGNORECASE),
)


def assert_non_destructive_commands(commands: Sequence[str]) -> None:
    """Reject rollback instructions that mutate authoritative data destructively."""

    for command in commands:
        if any(pattern.search(command) for pattern in _DESTRUCTIVE_PATTERNS):
            raise RollbackProofError(f"destructive rollback command is forbidden: {command}")


def _validate_manifest(label: str, manifest: Mapping[str, Any]) -> None:
    schemas = manifest.get("schemas")
    if not isinstance(schemas, list) or not all(isinstance(item, str) for item in schemas):
        raise RollbackProofError(f"{label} manifest schemas are invalid")
    if not {"app", "auth"}.issubset(set(schemas)):
        raise RollbackProofError(f"{label} manifest must contain app and auth schemas")

    tables = manifest.get("tables")
    if not isinstance(tables, Mapping):
        raise RollbackProofError(f"{label} manifest table counts are invalid")
    for table, count in tables.items():
        if not isinstance(table, str) or not isinstance(count, int) or count < 0:
            raise RollbackProofError(f"{label} manifest table counts are invalid")

    head = manifest.get("app_alembic_head")
    if not isinstance(head, str) or not head:
        raise RollbackProofError(f"{label} manifest app Alembic head is invalid")


def compare_authoritative_manifests(
    before: Mapping[str, Any],
    candidate: Mapping[str, Any],
    restored: Mapping[str, Any],
    *,
    candidate_label: str = "candidate",
    restored_label: str = "restored",
) -> None:
    """Require exact authoritative database state across candidate and rollback."""

    _validate_manifest("before", before)
    _validate_manifest(candidate_label, candidate)
    _validate_manifest(restored_label, restored)

    expected_schemas = list(before["schemas"])
    expected_tables = dict(before["tables"])
    expected_head = before["app_alembic_head"]

    for label, observed in (
        (candidate_label, candidate),
        (restored_label, restored),
    ):
        if list(observed["schemas"]) != expected_schemas:
            raise RollbackProofError(f"{label} authoritative schema set drifted")
        if dict(observed["tables"]) != expected_tables:
            raise RollbackProofError(f"{label} authoritative table row counts drifted")
        if observed["app_alembic_head"] != expected_head:
            raise RollbackProofError(f"{label} app Alembic head drifted")


def _validate_production_non_authoritative_tables(value: object) -> tuple[str, ...]:
    if value is None:
        return ()
    if not isinstance(value, list) or not all(isinstance(item, str) and item for item in value):
        raise RollbackProofError("production non-authoritative tables are invalid")
    if len(set(value)) != len(value):
        raise RollbackProofError("production non-authoritative tables must be unique")
    unsupported = set(value) - _PRODUCTION_NON_AUTHORITATIVE_MONOTONIC_TABLES
    if unsupported:
        names = ", ".join(sorted(unsupported))
        raise RollbackProofError(
            f"production non-authoritative table is not allowlisted: {names}"
        )
    return tuple(value)


def compare_production_manifests(
    before: Mapping[str, Any],
    known_good: Mapping[str, Any],
    restored: Mapping[str, Any],
    *,
    non_authoritative_tables: Sequence[str] = (),
) -> None:
    """Preserve authoritative rows exactly while allowing bounded live cache growth."""

    if not non_authoritative_tables:
        compare_authoritative_manifests(
            before,
            known_good,
            restored,
            candidate_label="known-good",
            restored_label="restored",
        )
        return

    allowed = set(
        _validate_production_non_authoritative_tables(list(non_authoritative_tables))
    )
    _validate_manifest("before", before)
    _validate_manifest("known-good", known_good)
    _validate_manifest("restored", restored)

    expected_schemas = list(before["schemas"])
    expected_tables = dict(before["tables"])
    expected_head = before["app_alembic_head"]

    missing_policy_tables = allowed - set(expected_tables)
    if missing_policy_tables:
        names = ", ".join(sorted(missing_policy_tables))
        raise RollbackProofError(
            f"production non-authoritative table missing from manifest: {names}"
        )

    for label, observed in (("known-good", known_good), ("restored", restored)):
        if list(observed["schemas"]) != expected_schemas:
            raise RollbackProofError(f"{label} authoritative schema set drifted")
        observed_tables = dict(observed["tables"])
        if set(observed_tables) != set(expected_tables):
            raise RollbackProofError(f"{label} authoritative table set drifted")
        if observed["app_alembic_head"] != expected_head:
            raise RollbackProofError(f"{label} app Alembic head drifted")

        for table, expected_count in expected_tables.items():
            observed_count = observed_tables[table]
            if table in allowed:
                if observed_count < expected_count:
                    raise RollbackProofError(
                        f"{label} non-authoritative table {table} row count decreased"
                    )
                continue
            if observed_count != expected_count:
                raise RollbackProofError(
                    f"{label} authoritative table row counts drifted"
                )


def _validate_images(label: str, images: object) -> dict[str, Mapping[str, Any]]:
    if not isinstance(images, Mapping) or set(images) != _IMAGE_SERVICES:
        raise RollbackProofError(f"{label} image identities must contain exactly web and backend")

    validated: dict[str, Mapping[str, Any]] = {}
    for service in sorted(_IMAGE_SERVICES):
        item = images.get(service)
        if not isinstance(item, Mapping):
            raise RollbackProofError(f"{label} {service} image identity is invalid")
        tag = item.get("tag")
        digest = item.get("digest")
        if not isinstance(tag, str) or not tag or not isinstance(digest, str) or _DIGEST_RE.fullmatch(digest) is None:
            raise RollbackProofError(f"{label} {service} requires an explicit sha256 image digest")
        validated[service] = item
    return validated


def _validate_smoke(label: str, smoke: object) -> None:
    if not isinstance(smoke, Mapping) or set(smoke) != _REQUIRED_SMOKES:
        raise RollbackProofError(f"{label} smoke proof has an invalid check set")
    if not all(smoke[name] is True for name in _REQUIRED_SMOKES):
        raise RollbackProofError(f"{label} smoke proof contains a failed check")


def create_local_rollback_proof(
    *,
    known_good_images: Mapping[str, Mapping[str, str]],
    candidate_images: Mapping[str, Mapping[str, str]],
    before_manifest: Mapping[str, Any],
    candidate_manifest: Mapping[str, Any],
    restored_manifest: Mapping[str, Any],
    candidate_smoke: Mapping[str, bool],
    restored_smoke: Mapping[str, bool],
    same_volumes: bool,
    repository_state: str,
) -> dict[str, Any]:
    """Create local-only rollback proof metadata; validation remains authoritative."""

    proof: dict[str, Any] = {
        "schema_version": 1,
        "created_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "status": "success",
        "identity_kind": "local-image-digest",
        "production_identity_blocked": True,
        "repository_state": repository_state,
        "known_good_images": dict(known_good_images),
        "candidate_images": dict(candidate_images),
        "before_manifest": dict(before_manifest),
        "candidate_manifest": dict(candidate_manifest),
        "restored_manifest": dict(restored_manifest),
        "candidate_smoke": dict(candidate_smoke),
        "restored_smoke": dict(restored_smoke),
        "same_volumes": same_volumes,
    }
    validate_rollback_proof(proof)
    return proof


def validate_rollback_proof(proof: Mapping[str, Any]) -> None:
    """Validate a prepared Phase 9 local rollback proof without changing runtime state."""

    if proof.get("schema_version") != 1 or proof.get("status") != "success":
        raise RollbackProofError("rollback proof schema/status is invalid")
    if proof.get("identity_kind") != "local-image-digest":
        raise RollbackProofError("rollback proof identity kind must be local-image-digest")
    if proof.get("production_identity_blocked") is not True:
        raise RollbackProofError("production Git-SHA identity must remain blocked in Phase 9")
    if "production_git_sha" in proof:
        raise RollbackProofError("production Git-SHA identity must not appear in a Phase 9 local proof")
    if proof.get("repository_state") != "UNBORN":
        raise RollbackProofError("Phase 9 rollback proof requires the frozen UNBORN repository state")
    if proof.get("same_volumes") is not True:
        raise RollbackProofError("rollback proof must preserve the same authoritative volumes")

    known_good = _validate_images("known-good", proof.get("known_good_images"))
    candidate = _validate_images("candidate", proof.get("candidate_images"))
    for service in sorted(_IMAGE_SERVICES):
        if candidate[service]["digest"] == known_good[service]["digest"]:
            raise RollbackProofError(f"candidate {service} digest must differ from known-good")

    before = proof.get("before_manifest")
    candidate_manifest = proof.get("candidate_manifest")
    restored = proof.get("restored_manifest")
    if not isinstance(before, Mapping) or not isinstance(candidate_manifest, Mapping) or not isinstance(restored, Mapping):
        raise RollbackProofError("rollback authoritative manifests are missing")
    compare_authoritative_manifests(before, candidate_manifest, restored)

    _validate_smoke("candidate", proof.get("candidate_smoke"))
    _validate_smoke("restored", proof.get("restored_smoke"))


def _validate_production_smoke(label: str, smoke: object) -> None:
    if not isinstance(smoke, Mapping) or set(smoke) != _PRODUCTION_REQUIRED_SMOKES:
        raise RollbackProofError(f"{label} smoke proof has an invalid check set")
    if not all(smoke[name] is True for name in _PRODUCTION_REQUIRED_SMOKES):
        raise RollbackProofError(f"{label} smoke proof contains a failed check")


def _validate_git_sha(label: str, value: object) -> str:
    if not isinstance(value, str) or _GIT_SHA_RE.fullmatch(value) is None:
        raise RollbackProofError(f"{label} Git SHA is invalid")
    return value


def _validate_sha_bound_images(
    label: str,
    git_sha: str,
    images: object,
) -> dict[str, Mapping[str, Any]]:
    validated = _validate_images(label, images)
    for service in sorted(_IMAGE_SERVICES):
        expected_tag = f"pubg-insight-{service}:{git_sha}"
        if validated[service]["tag"] != expected_tag:
            raise RollbackProofError(
                f"{label} {service} image tag must bind to its Git SHA"
            )
    return validated


def create_production_rollback_proof(
    *,
    candidate_git_sha: str,
    known_good_git_sha: str,
    candidate_images: Mapping[str, Mapping[str, str]],
    known_good_images: Mapping[str, Mapping[str, str]],
    before_manifest: Mapping[str, Any],
    known_good_manifest: Mapping[str, Any],
    restored_manifest: Mapping[str, Any],
    known_good_smoke: Mapping[str, bool],
    restored_smoke: Mapping[str, bool],
    same_volumes: bool,
    actions: Sequence[str],
    non_authoritative_tables: Sequence[str] = (),
) -> dict[str, Any]:
    """Create production rollback proof metadata without performing deployment actions."""

    proof: dict[str, Any] = {
        "schema_version": 2,
        "created_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "status": "success",
        "identity_kind": "production-git-sha",
        "candidate_git_sha": candidate_git_sha,
        "known_good_git_sha": known_good_git_sha,
        "candidate_images": dict(candidate_images),
        "known_good_images": dict(known_good_images),
        "before_manifest": dict(before_manifest),
        "known_good_manifest": dict(known_good_manifest),
        "restored_manifest": dict(restored_manifest),
        "known_good_smoke": dict(known_good_smoke),
        "restored_smoke": dict(restored_smoke),
        "same_volumes": same_volumes,
        "actions": list(actions),
        "non_authoritative_tables": list(non_authoritative_tables),
    }
    validate_production_rollback_proof(proof)
    return proof


def validate_production_rollback_proof(proof: Mapping[str, Any]) -> None:
    """Validate a real production Git-SHA rollback proof without runtime side effects."""

    if proof.get("schema_version") != 2 or proof.get("status") != "success":
        raise RollbackProofError("production rollback proof schema/status is invalid")
    if proof.get("identity_kind") != "production-git-sha":
        raise RollbackProofError(
            "production rollback proof identity kind must be production-git-sha"
        )

    candidate_sha = _validate_git_sha("candidate", proof.get("candidate_git_sha"))
    known_good_sha = _validate_git_sha("known-good", proof.get("known_good_git_sha"))
    if candidate_sha == known_good_sha:
        raise RollbackProofError(
            "candidate and known-good Git SHAs must be distinct"
        )

    candidate = _validate_sha_bound_images(
        "candidate", candidate_sha, proof.get("candidate_images")
    )
    known_good = _validate_sha_bound_images(
        "known-good", known_good_sha, proof.get("known_good_images")
    )
    for service in sorted(_IMAGE_SERVICES):
        if candidate[service]["digest"] == known_good[service]["digest"]:
            raise RollbackProofError(
                f"candidate {service} digest must differ from known-good"
            )

    if proof.get("same_volumes") is not True:
        raise RollbackProofError(
            "production rollback proof must preserve the same authoritative volumes"
        )

    before = proof.get("before_manifest")
    known_good_manifest = proof.get("known_good_manifest")
    restored = proof.get("restored_manifest")
    if (
        not isinstance(before, Mapping)
        or not isinstance(known_good_manifest, Mapping)
        or not isinstance(restored, Mapping)
    ):
        raise RollbackProofError(
            "production rollback authoritative manifests are missing"
        )
    non_authoritative_tables = _validate_production_non_authoritative_tables(
        proof.get("non_authoritative_tables", [])
    )
    compare_production_manifests(
        before,
        known_good_manifest,
        restored,
        non_authoritative_tables=non_authoritative_tables,
    )

    _validate_production_smoke("known-good", proof.get("known_good_smoke"))
    _validate_production_smoke("restored", proof.get("restored_smoke"))

    actions = proof.get("actions")
    if (
        not isinstance(actions, list)
        or not actions
        or not all(isinstance(action, str) and action for action in actions)
    ):
        raise RollbackProofError("production rollback actions are invalid")
    assert_non_destructive_commands(actions)


def write_rollback_proof(path: Path, proof: Mapping[str, Any]) -> None:
    validate_rollback_proof(proof)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(dict(proof), sort_keys=True, indent=2) + "\n", encoding="utf-8")
