from __future__ import annotations

import json
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

ALLOWED_DISPOSITIONS = {
    "reviewed-unfixed-base-os",
    "security-exception-unfixed-base-os",
    "scanner-metadata-not-runtime",
}


@dataclass(frozen=True)
class FindingGroup:
    image: str
    artifact_id: str
    result_class: str
    target: str
    vulnerability_id: str
    installed_version: str
    fixed_version: str
    severity: str
    status: str
    packages: tuple[str, ...]

    @property
    def fingerprint(self) -> str:
        package_text = ",".join(self.packages)
        return (
            f"{self.image}|{self.artifact_id}|{self.result_class}|{self.target}|"
            f"{self.vulnerability_id}|{self.installed_version}|{self.fixed_version}|"
            f"{self.severity}|{self.status}|{package_text}"
        )


@dataclass(frozen=True)
class ScanDecision:
    ok: bool
    reviewed_exception_count: int
    unreviewed: tuple[str, ...]
    reasons: tuple[str, ...]


def _string(value: object) -> str:
    return value if isinstance(value, str) else ""


def _group_findings(image: str, report: Mapping[str, Any]) -> tuple[FindingGroup, ...]:
    grouped: dict[
        tuple[str, str, str, str, str, str, str],
        set[str],
    ] = {}
    targets: dict[tuple[str, str, str, str, str, str, str], str] = {}

    for result in report.get("Results") or []:
        if not isinstance(result, Mapping):
            continue
        result_class = _string(result.get("Class"))
        target = _string(result.get("Target"))
        for finding in result.get("Vulnerabilities") or []:
            if not isinstance(finding, Mapping):
                continue
            severity = _string(finding.get("Severity")).upper()
            if severity not in {"HIGH", "CRITICAL"}:
                continue
            key = (
                result_class,
                _string(finding.get("VulnerabilityID")),
                _string(finding.get("InstalledVersion")),
                _string(finding.get("FixedVersion")),
                severity,
                _string(finding.get("Status")),
                target if result_class == "lang-pkgs" else "",
            )
            package = _string(finding.get("PkgName"))
            grouped.setdefault(key, set()).add(package)
            targets[key] = target

    artifact_id = _string(report.get("ArtifactID"))
    return tuple(
        FindingGroup(
            image=image,
            artifact_id=artifact_id,
            result_class=key[0],
            target=targets[key],
            vulnerability_id=key[1],
            installed_version=key[2],
            fixed_version=key[3],
            severity=key[4],
            status=key[5],
            packages=tuple(sorted(grouped[key])),
        )
        for key in sorted(grouped)
    )


def _has_secrets(report: Mapping[str, Any]) -> bool:
    for result in report.get("Results") or []:
        if isinstance(result, Mapping) and result.get("Secrets"):
            return True
    return False


def _matches_exception(group: FindingGroup, exception: Mapping[str, Any]) -> bool:
    packages = exception.get("packages")
    if not isinstance(packages, list) or not all(isinstance(item, str) for item in packages):
        return False

    expected = {
        "image": group.image,
        "artifact_id": group.artifact_id,
        "class": group.result_class,
        "target": group.target,
        "vulnerability_id": group.vulnerability_id,
        "installed_version": group.installed_version,
        "fixed_version": group.fixed_version,
        "severity": group.severity,
        "status": group.status,
    }
    if any(_string(exception.get(key)) != value for key, value in expected.items()):
        return False
    if tuple(sorted(packages)) != group.packages:
        return False

    disposition = _string(exception.get("disposition"))
    if disposition not in ALLOWED_DISPOSITIONS:
        return False
    if not _string(exception.get("reason")).strip() or not _string(exception.get("evidence")).strip():
        return False

    if disposition == "scanner-metadata-not-runtime":
        return (
            group.result_class == "lang-pkgs"
            and _string(exception.get("target")) == group.target
            and bool(group.fixed_version)
        )

    return group.result_class == "os-pkgs" and not group.fixed_version


def load_trivy_runtime_exceptions(path: Path) -> tuple[dict[str, Any], ...]:
    """Load and expand the reviewed Phase 9 runtime-image exception record."""

    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"invalid Trivy exception record: {path}") from exc

    if not isinstance(payload, Mapping) or payload.get("schema_version") != 1:
        raise ValueError("Trivy exception record schema_version must be 1")

    evidence = _string(payload.get("evidence")).strip()
    base_os_reason = _string(payload.get("base_os_reason")).strip()
    image_targets = payload.get("image_targets")
    image_artifact_ids = payload.get("image_artifact_ids")
    image_evidence = payload.get("image_evidence", {})
    os_exceptions = payload.get("os_exceptions")
    metadata_exceptions = payload.get("metadata_exceptions")
    if not evidence or not base_os_reason:
        raise ValueError("Trivy exception record requires evidence and base_os_reason")
    if not isinstance(image_targets, Mapping) or not image_targets:
        raise ValueError("Trivy exception record requires image_targets")
    if not isinstance(image_artifact_ids, Mapping) or set(image_artifact_ids) != set(image_targets):
        raise ValueError("Trivy exception record requires artifact IDs for every image target")
    if not isinstance(image_evidence, Mapping):
        raise TypeError("Trivy exception record image_evidence must be an object")
    if not set(image_evidence).issubset(set(image_targets)):
        raise ValueError("Trivy image_evidence keys must be image targets")
    if not all(
        isinstance(value, str) and value.strip()
        for value in image_evidence.values()
    ):
        raise ValueError("Trivy image_evidence values must be non-empty strings")
    if not isinstance(os_exceptions, list) or not isinstance(metadata_exceptions, list):
        raise TypeError("Trivy exception record requires exception lists")

    def evidence_for_image(image: str) -> str:
        return _string(image_evidence.get(image)).strip() or evidence

    expanded: list[dict[str, Any]] = []
    for image, target in image_targets.items():
        artifact_id = image_artifact_ids.get(image)
        if not isinstance(image, str) or not image or not isinstance(target, str) or not target:
            raise ValueError("Trivy image target entries must be non-empty strings")
        if not isinstance(artifact_id, str) or not artifact_id.startswith("sha256:"):
            raise ValueError("Trivy image artifact IDs must be sha256 identities")
        for raw in os_exceptions:
            if not isinstance(raw, Mapping):
                raise TypeError("OS exception entries must be objects")
            packages = raw.get("packages")
            if not isinstance(packages, list) or not packages or not all(isinstance(item, str) and item for item in packages):
                raise ValueError("OS exception packages must be non-empty strings")
            fixed_version = _string(raw.get("fixed_version"))
            severity = _string(raw.get("severity")).upper()
            if fixed_version or severity not in {"HIGH", "CRITICAL"}:
                raise ValueError("base OS exceptions must be unfixed HIGH/CRITICAL findings")
            expanded.append(
                {
                    "image": image,
                    "artifact_id": artifact_id,
                    "class": "os-pkgs",
                    "target": target,
                    "vulnerability_id": _string(raw.get("vulnerability_id")),
                    "installed_version": _string(raw.get("installed_version")),
                    "fixed_version": fixed_version,
                    "severity": severity,
                    "status": _string(raw.get("status")),
                    "packages": list(packages),
                    "disposition": "security-exception-unfixed-base-os",
                    "reason": base_os_reason,
                    "evidence": evidence_for_image(image),
                }
            )

    for raw in metadata_exceptions:
        if not isinstance(raw, Mapping):
            raise TypeError("metadata exception entries must be objects")
        image = _string(raw.get("image"))
        if image not in image_targets:
            raise ValueError("metadata exception image must be one of image_targets")
        entry = dict(raw)
        entry["artifact_id"] = image_artifact_ids[image]
        entry["evidence"] = evidence_for_image(image)
        expanded.append(entry)

    fingerprints: set[tuple[object, ...]] = set()
    for item in expanded:
        required = (
            "image",
            "artifact_id",
            "class",
            "target",
            "vulnerability_id",
            "installed_version",
            "fixed_version",
            "severity",
            "status",
            "packages",
            "disposition",
            "reason",
            "evidence",
        )
        if any(key not in item for key in required):
            raise ValueError("expanded Trivy exception is missing required fields")
        packages = item["packages"]
        if not isinstance(packages, list) or not all(isinstance(package, str) for package in packages):
            raise ValueError("expanded Trivy exception packages must be strings")
        fingerprint = (
            item["image"],
            item["artifact_id"],
            item["class"],
            item["target"],
            item["vulnerability_id"],
            item["installed_version"],
            item["fixed_version"],
            item["severity"],
            item["status"],
            tuple(sorted(packages)),
        )
        if fingerprint in fingerprints:
            raise ValueError("duplicate Trivy exception fingerprint")
        fingerprints.add(fingerprint)

    return tuple(expanded)


def evaluate_trivy_report(
    image: str,
    report: Mapping[str, Any],
    exceptions: Iterable[Mapping[str, Any]],
) -> ScanDecision:
    """Evaluate HIGH/CRITICAL Trivy findings against exact reviewed exceptions.

    This deliberately does not implement ignore-unfixed behavior. A finding is acceptable
    only when its complete image/class/CVE/version/severity/status/package-set fingerprint
    matches a reviewed exception. Findings with a known fix are rejected unless the exact
    finding is documented as scanner metadata that is proven absent from the runtime.
    Secrets are never exceptable.
    """

    exception_list = tuple(exceptions)
    reasons: list[str] = []
    unreviewed: list[str] = []
    reviewed = 0
    used_exception_indexes: set[int] = set()

    if _has_secrets(report):
        reasons.append("Trivy reported one or more secret findings; secrets cannot be excepted")

    for group in _group_findings(image, report):
        matches = [
            index
            for index, item in enumerate(exception_list)
            if _matches_exception(group, item)
        ]
        if len(matches) != 1:
            unreviewed.append(group.fingerprint)
            if group.fixed_version:
                reasons.append(
                    f"{group.vulnerability_id} ({','.join(group.packages)}) has fixed version "
                    f"{group.fixed_version} and is not an exact scanner-metadata-not-runtime exception"
                )
            else:
                reasons.append(
                    f"{group.vulnerability_id} ({','.join(group.packages)}) is not covered by exactly one reviewed exception"
                )
            continue
        used_exception_indexes.add(matches[0])
        reviewed += 1

    stale = [
        item
        for index, item in enumerate(exception_list)
        if _string(item.get("image")) == image and index not in used_exception_indexes
    ]
    if stale:
        reasons.append(
            f"{len(stale)} stale or invalid reviewed exception(s) do not match the current scan exactly"
        )

    return ScanDecision(
        ok=not reasons and not unreviewed,
        reviewed_exception_count=reviewed,
        unreviewed=tuple(unreviewed),
        reasons=tuple(reasons),
    )
