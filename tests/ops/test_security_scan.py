from __future__ import annotations

from pathlib import Path

from tools.ops.security_scan import evaluate_trivy_report, load_trivy_runtime_exceptions


def _report(*vulnerabilities: dict[str, object], secrets: list[dict[str, object]] | None = None) -> dict[str, object]:
    return {
        "ArtifactID": "sha256:web-runtime-image",
        "Results": [
            {
                "Target": "pubg-insight-web:dev (debian 12.15)",
                "Class": "os-pkgs",
                "Vulnerabilities": list(vulnerabilities),
                "Secrets": secrets or [],
            }
        ]
    }


def _finding(*, fixed: str = "", package: str = "perl-base") -> dict[str, object]:
    return {
        "VulnerabilityID": "CVE-2026-13221",
        "PkgName": package,
        "InstalledVersion": "5.36.0-7+deb12u3",
        "FixedVersion": fixed,
        "Severity": "CRITICAL",
        "Status": "affected" if not fixed else "fixed",
    }


def _exception(*, fixed: str = "", packages: list[str] | None = None) -> dict[str, object]:
    return {
        "image": "pubg-insight-web:dev",
        "artifact_id": "sha256:web-runtime-image",
        "class": "os-pkgs",
        "target": "pubg-insight-web:dev (debian 12.15)",
        "vulnerability_id": "CVE-2026-13221",
        "installed_version": "5.36.0-7+deb12u3",
        "fixed_version": fixed,
        "severity": "CRITICAL",
        "status": "affected" if not fixed else "fixed",
        "packages": packages or ["perl-base"],
        "disposition": "security-exception-unfixed-base-os",
        "reason": "Debian has no fixed package in the pinned runtime line; removal breaks the base runtime contract.",
        "evidence": "P9-02 runtime package review",
    }


def test_exact_reviewed_unfixed_runtime_finding_is_accepted() -> None:
    decision = evaluate_trivy_report(
        "pubg-insight-web:dev",
        _report(_finding()),
        [_exception()],
    )

    assert decision.ok is True
    assert decision.reviewed_exception_count == 1
    assert decision.unreviewed == ()


def test_artifact_identity_drift_does_not_match_reviewed_exception() -> None:
    exception = _exception()
    exception["artifact_id"] = "sha256:different-runtime-image"

    decision = evaluate_trivy_report(
        "pubg-insight-web:dev",
        _report(_finding()),
        [exception],
    )

    assert decision.ok is False
    assert decision.unreviewed


def test_target_drift_does_not_match_reviewed_exception() -> None:
    exception = _exception()
    exception["target"] = "pubg-insight-web:dev (debian 13)"

    decision = evaluate_trivy_report(
        "pubg-insight-web:dev",
        _report(_finding()),
        [exception],
    )

    assert decision.ok is False
    assert decision.unreviewed


def test_new_package_occurrence_does_not_hide_behind_reviewed_cve() -> None:
    decision = evaluate_trivy_report(
        "pubg-insight-web:dev",
        _report(_finding(), _finding(package="unexpected-package")),
        [_exception()],
    )

    assert decision.ok is False
    assert decision.unreviewed


def test_fixable_runtime_finding_fails_even_when_old_unfixed_exception_exists() -> None:
    decision = evaluate_trivy_report(
        "pubg-insight-web:dev",
        _report(_finding(fixed="5.36.0-7+deb12u4")),
        [_exception()],
    )

    assert decision.ok is False
    assert any("fixed version" in reason.lower() for reason in decision.reasons)


def test_unreviewed_high_or_critical_finding_fails() -> None:
    decision = evaluate_trivy_report("pubg-insight-web:dev", _report(_finding()), [])

    assert decision.ok is False
    assert decision.unreviewed


def test_stale_exception_not_present_in_current_scan_fails_exact_record() -> None:
    stale = _exception()
    stale["vulnerability_id"] = "CVE-2099-0001"

    decision = evaluate_trivy_report(
        "pubg-insight-web:dev",
        _report(_finding()),
        [_exception(), stale],
    )

    assert decision.ok is False
    assert any("stale" in reason.lower() for reason in decision.reasons)


def test_secret_finding_always_fails_and_cannot_be_excepted() -> None:
    decision = evaluate_trivy_report(
        "pubg-insight-web:dev",
        _report(
            secrets=[
                {
                    "RuleID": "private-key",
                    "Category": "Private Key",
                    "Severity": "CRITICAL",
                    "Title": "Private key",
                }
            ]
        ),
        [_exception()],
    )

    assert decision.ok is False
    assert any("secret" in reason.lower() for reason in decision.reasons)


def test_repository_runtime_exception_record_expands_to_exact_image_fingerprints() -> None:
    exceptions = load_trivy_runtime_exceptions(
        Path("tools/ops/trivy_runtime_exceptions.json")
    )

    web = [item for item in exceptions if item["image"] == "pubg-insight-web:dev"]
    backend = [item for item in exceptions if item["image"] == "pubg-insight-backend:dev"]
    candidate_web = [
        item for item in exceptions if item["image"] == "pubg-insight-web:p9-candidate-local"
    ]
    candidate_backend = [
        item
        for item in exceptions
        if item["image"] == "pubg-insight-backend:p9-candidate-local"
    ]
    p10_sha = "f8e7ab1f75715c19e6ba86908499ab91dc63be80"
    p10_web = [
        item for item in exceptions if item["image"] == f"pubg-insight-web:{p10_sha}"
    ]
    p10_backend = [
        item for item in exceptions if item["image"] == f"pubg-insight-backend:{p10_sha}"
    ]

    assert len(web) == 23
    assert len(backend) == 25
    assert len(candidate_web) == 23
    assert len(candidate_backend) == 25
    assert len(p10_web) == 23
    assert len(p10_backend) == 25
    assert all(item["reason"] and item["evidence"] for item in exceptions)
    assert all(
        item["target"] == "pubg-insight-web:dev (debian 12.15)"
        for item in web
    )
    assert all(
        item["target"] in {"pubg-insight-backend:dev (debian 12.15)", "Python"}
        for item in backend
    )


def test_repository_runtime_exception_record_covers_phase10_arm64_candidate() -> None:
    sha = "f8e7ab1f75715c19e6ba86908499ab91dc63be80"
    exceptions = load_trivy_runtime_exceptions(
        Path("tools/ops/trivy_runtime_exceptions.json")
    )

    web_image = f"pubg-insight-web:{sha}"
    backend_image = f"pubg-insight-backend:{sha}"
    web = [item for item in exceptions if item["image"] == web_image]
    backend = [item for item in exceptions if item["image"] == backend_image]

    assert len(web) == 23
    assert len(backend) == 25
    assert {item["artifact_id"] for item in web} == {
        "sha256:77ebcaf60042b029a0f9f860fd39a07af700ef2660a4c554f1a6fa1fcb0a3d9f"
    }
    assert {item["artifact_id"] for item in backend} == {
        "sha256:2124c2e24ed6c1c3c4457e6339205d746c26682bb20b796090479bb1c4bd4cf1"
    }
    assert all(
        item["evidence"] == ".agent/evidence/2026-09-20-phase12-p12-06-theme-hotfix-security-review.md"
        for item in [*web, *backend]
    )


def test_repository_runtime_exception_record_covers_final_phase10_arm64_candidate() -> None:
    sha = "c0f31302cf675d8ea7d72d3cf72282dba95bad01"
    evidence = ".agent/evidence/2026-09-20-phase12-p12-06-theme-hotfix-security-review.md"
    exceptions = load_trivy_runtime_exceptions(
        Path("tools/ops/trivy_runtime_exceptions.json")
    )

    web_image = f"pubg-insight-web:{sha}"
    backend_image = f"pubg-insight-backend:{sha}"
    web = [item for item in exceptions if item["image"] == web_image]
    backend = [item for item in exceptions if item["image"] == backend_image]

    assert len(web) == 23
    assert len(backend) == 25
    assert {item["artifact_id"] for item in web} == {
        "sha256:e8549fa8e21cf4618f32c8bf9ede24ed278e16aecbc4b58d5c590d572d471362"
    }
    assert {item["artifact_id"] for item in backend} == {
        "sha256:647f7dd66e4742318b2e3b2585cc26923744836db570bfb6479dff3084bedc6f"
    }
    assert all(item["evidence"] == evidence for item in [*web, *backend])


def test_repository_runtime_exception_record_covers_phase12_arm64_candidate() -> None:
    sha = "2064b66111582827a099a572fb150cc64ecaf870"
    evidence = ".agent/evidence/2026-09-20-phase12-p12-06-theme-hotfix-security-review.md"
    exceptions = load_trivy_runtime_exceptions(
        Path("tools/ops/trivy_runtime_exceptions.json")
    )

    web_image = f"pubg-insight-web:{sha}"
    backend_image = f"pubg-insight-backend:{sha}"
    web = [item for item in exceptions if item["image"] == web_image]
    backend = [item for item in exceptions if item["image"] == backend_image]

    assert len(web) == 23
    assert len(backend) == 25
    assert {item["artifact_id"] for item in web} == {
        "sha256:a0eb99bf527d27e08d6bf939919e4e4d0f7d8c8ea8bb27407535a321e57bdb7e"
    }
    assert {item["artifact_id"] for item in backend} == {
        "sha256:ece4e5167ad189b14993afda83a91a03b382ba41f1aa9495f291c37711ca8535"
    }
    assert all(item["evidence"] == evidence for item in [*web, *backend])


def test_repository_runtime_exception_record_covers_phase12_rerelease_arm64_candidate() -> None:
    sha = "cea06c1a57ac1bd1d8510d7c0e8ebc384e485b92"
    evidence = ".agent/evidence/2026-09-20-phase12-p12-06-theme-hotfix-security-review.md"
    exceptions = load_trivy_runtime_exceptions(
        Path("tools/ops/trivy_runtime_exceptions.json")
    )

    web_image = f"pubg-insight-web:{sha}"
    backend_image = f"pubg-insight-backend:{sha}"
    web = [item for item in exceptions if item["image"] == web_image]
    backend = [item for item in exceptions if item["image"] == backend_image]

    assert len(web) == 23
    assert len(backend) == 25
    assert {item["artifact_id"] for item in web} == {
        "sha256:483efe0a18920912d0d4b8f5487d11bf3017cd1b783cae8d1334e3d65257e484"
    }
    assert {item["artifact_id"] for item in backend} == {
        "sha256:f2f8103418be011a36558c14337ba4d65f45a2a7686969ff47b76b0f9cbbbc71"
    }
    assert all(item["evidence"] == evidence for item in [*web, *backend])


def test_repository_runtime_exception_record_covers_phase12_theme_hotfix_arm64_candidate() -> None:
    sha = "3a803822ea6a33615d88df134a72f4ea55bd8b97"
    evidence = ".agent/evidence/2026-09-20-phase12-p12-06-theme-hotfix-security-review.md"
    exceptions = load_trivy_runtime_exceptions(
        Path("tools/ops/trivy_runtime_exceptions.json")
    )

    web_image = f"pubg-insight-web:{sha}"
    backend_image = f"pubg-insight-backend:{sha}"
    web = [item for item in exceptions if item["image"] == web_image]
    backend = [item for item in exceptions if item["image"] == backend_image]

    assert len(web) == 23
    assert len(backend) == 25
    assert {item["artifact_id"] for item in web} == {
        "sha256:8b37fb9d2b4384efe7b7a676cc12de03d6078354f167a0735d29b7dfb0417d1c"
    }
    assert {item["artifact_id"] for item in backend} == {
        "sha256:0de74fe95bf8c44ac1c49ef8ac2f33075807ee69e5d575214ca0e8a406bc554a"
    }
    assert all(item["evidence"] == evidence for item in [*web, *backend])


def test_repository_runtime_exception_record_covers_phase13_hotfix_with_image_evidence() -> None:
    sha = "d262fc977238abba45974bbacfafe2f6275611d4"
    evidence = ".agent/evidence/2026-09-21-phase13-p13-04H-hotfix-security-review.md"
    exceptions = load_trivy_runtime_exceptions(
        Path("tools/ops/trivy_runtime_exceptions.json")
    )

    web_image = f"pubg-insight-web:{sha}"
    backend_image = f"pubg-insight-backend:{sha}"
    web = [item for item in exceptions if item["image"] == web_image]
    backend = [item for item in exceptions if item["image"] == backend_image]

    assert len(web) == 23
    assert len(backend) == 25
    assert {item["artifact_id"] for item in web} == {
        "sha256:ba1e8d4b84233134e73eae1d092ae9bcc047966274c57ab82a22e6938e261377"
    }
    assert {item["artifact_id"] for item in backend} == {
        "sha256:93212fae0ca028c9a71cab8038f4f3ee1cea027be445420eecfe50f5c5e26e19"
    }
    assert all(item["evidence"] == evidence for item in [*web, *backend])


def test_repository_runtime_exception_record_covers_phase14_maintenance_release_with_image_evidence() -> None:
    sha = "dd0f7ed372c37cd808f0ead878df0fe145092c65"
    evidence = ".agent/evidence/2026-09-21-phase14-p14-06-security-review.md"
    exceptions = load_trivy_runtime_exceptions(
        Path("tools/ops/trivy_runtime_exceptions.json")
    )

    web_image = f"pubg-insight-web:{sha}"
    backend_image = f"pubg-insight-backend:{sha}"
    web = [item for item in exceptions if item["image"] == web_image]
    backend = [item for item in exceptions if item["image"] == backend_image]

    assert len(web) == 23
    assert len(backend) == 25
    assert {item["artifact_id"] for item in web} == {
        "sha256:7566b8d7c21ae594a5b913fa78b9a3a980081fd5402901f93d6084b368543578"
    }
    assert {item["artifact_id"] for item in backend} == {
        "sha256:875d0a9ca81db8658d9d9e63a69708ca7050c2b04f4331f26c1f8b26de70e5b3"
    }
    assert all(item["evidence"] == evidence for item in [*web, *backend])


def test_repository_runtime_exception_record_covers_phase15a_kakao_release_with_image_evidence() -> None:
    sha = "ac14733c7b9174012f7885fd0687560f298b888c"
    evidence = ".agent/evidence/2026-09-22-phase15a-p15a-06-security-review.md"
    exceptions = load_trivy_runtime_exceptions(
        Path("tools/ops/trivy_runtime_exceptions.json")
    )

    web_image = f"pubg-insight-web:{sha}"
    backend_image = f"pubg-insight-backend:{sha}"
    web = [item for item in exceptions if item["image"] == web_image]
    backend = [item for item in exceptions if item["image"] == backend_image]

    assert len(web) == 23
    assert len(backend) == 25
    assert {item["artifact_id"] for item in web} == {
        "sha256:e13d7cce747811c7f5377f033bd54502ddd0b6c8802eb7863add552a7e1c643a"
    }
    assert {item["artifact_id"] for item in backend} == {
        "sha256:05d8c6492aaec1f5e2c2c98b5a83d586bed7bc5c64b86118968d67f00ce457a4"
    }
    assert all(item["evidence"] == evidence for item in [*web, *backend])


def test_repository_runtime_exception_record_covers_phase10_known_good_rollback() -> None:
    sha = "792bf2909fd4cb6cc13187198be10131dede7a75"
    exceptions = load_trivy_runtime_exceptions(
        Path("tools/ops/trivy_runtime_exceptions.json")
    )

    web_image = f"pubg-insight-web:{sha}"
    backend_image = f"pubg-insight-backend:{sha}"
    web = [item for item in exceptions if item["image"] == web_image]
    backend = [item for item in exceptions if item["image"] == backend_image]

    assert len(web) == 23
    assert len(backend) == 25
    assert {item["artifact_id"] for item in web} == {
        "sha256:ba80c2efd0eaf2377f37dc6e8f08d693a662963a8f278fbf0669884362091dc0"
    }
    assert {item["artifact_id"] for item in backend} == {
        "sha256:6c5279ae8d28d2aa2b590c1c55eeeb537e7a1a48b5503f885271fead01c0ac0d"
    }


def test_metadata_not_runtime_exception_is_only_valid_for_exact_language_metadata() -> None:
    report = {
        "Results": [
            {
                "Target": "Python",
                "Class": "lang-pkgs",
                "Vulnerabilities": [
                    {
                        "VulnerabilityID": "GHSA-6v7p-g79w-8964",
                        "PkgName": "msgpack",
                        "InstalledVersion": "1.1.2",
                        "FixedVersion": "1.2.1",
                        "Severity": "HIGH",
                        "Status": "fixed",
                    }
                ],
            }
        ]
    }
    exception = {
        "image": "pubg-insight-backend:dev",
        "class": "lang-pkgs",
        "target": "Python",
        "vulnerability_id": "GHSA-6v7p-g79w-8964",
        "installed_version": "1.1.2",
        "fixed_version": "1.2.1",
        "severity": "HIGH",
        "status": "fixed",
        "packages": ["msgpack"],
        "disposition": "scanner-metadata-not-runtime",
        "reason": "Trivy base-image third-party SBOM reports msgpack while runtime importlib.metadata proves it absent.",
        "evidence": "P9-02 runtime importlib.metadata probe",
    }

    accepted = evaluate_trivy_report("pubg-insight-backend:dev", report, [exception])
    assert accepted.ok is True

    exception["class"] = "os-pkgs"
    rejected = evaluate_trivy_report("pubg-insight-backend:dev", report, [exception])
    assert rejected.ok is False


def test_repository_runtime_exception_record_covers_phase30_release_with_image_evidence() -> None:
    sha = "2e92dc7bb90013cd5385c04843e91ec732d31bbb"
    evidence = ".agent/evidence/2026-09-27-phase30-p30-02-immutable-candidate-artifacts.md"
    exceptions = load_trivy_runtime_exceptions(
        Path("tools/ops/trivy_runtime_exceptions.json")
    )

    web_image = f"pubg-insight-web:{sha}"
    backend_image = f"pubg-insight-backend:{sha}"
    web = [item for item in exceptions if item["image"] == web_image]
    backend = [item for item in exceptions if item["image"] == backend_image]

    assert len(web) == 23
    assert len(backend) == 25
    assert {item["artifact_id"] for item in web} == {
        "sha256:cd40dbe2182ca33bb4912610cab6ee428c9f549e3138291e90fd760ecb864e7d"
    }
    assert {item["artifact_id"] for item in backend} == {
        "sha256:b31a2bca958568695e9c4f1f0dc65fd5bc7aa60b9e7cc809615553a34d3aaeef"
    }
    assert all(item["evidence"] == evidence for item in [*web, *backend])

