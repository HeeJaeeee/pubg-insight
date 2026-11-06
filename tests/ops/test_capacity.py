from __future__ import annotations

import importlib
import json
import sys
from dataclasses import replace
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


def _capacity():
    root = str(ROOT)
    if root not in sys.path:
        sys.path.insert(0, root)
    return importlib.import_module("tools.ops.capacity")


def _at_budget(module):
    return module.CapacityMeasurements(
        web_p95_ms=100.0,
        web_http_errors=0,
        api_p95_ms=100.0,
        api_http_errors=0,
        auth_p95_ms=100.0,
        auth_unexpected_http_errors=0,
        postgres_p95_ms=5.0,
        redis_p95_ms=5.0,
        production_rss_mib=768.0,
        web_rss_mib=255.99,
        api_rss_mib=255.99,
        worker_rss_mib=255.99,
        rq_single_seconds=5.0,
        rq_batch_seconds=30.0,
        rq_failed_count=0,
        rq_duplicate_occupancy_increase=1,
    )


def test_frozen_capacity_budgets_are_exact_and_not_runtime_tunable() -> None:
    capacity = _capacity()

    assert capacity.FROZEN_CAPACITY_BUDGETS == {
        "http_p95_ms": 100.0,
        "dependency_p95_ms": 5.0,
        "production_rss_mib": 768.0,
        "single_service_rss_exclusive_mib": 256.0,
        "rq_single_seconds": 5.0,
        "rq_batch_seconds": 30.0,
        "rq_failed_count": 0,
        "rq_duplicate_occupancy_increase": 1,
    }


def test_capacity_evaluator_accepts_exact_frozen_boundaries() -> None:
    capacity = _capacity()
    decision = capacity.evaluate_capacity(_at_budget(capacity))

    assert decision.ok is True
    assert decision.reasons == ()


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("web_p95_ms", 100.01),
        ("api_p95_ms", 100.01),
        ("auth_p95_ms", 100.01),
        ("postgres_p95_ms", 5.01),
        ("redis_p95_ms", 5.01),
        ("production_rss_mib", 768.01),
        ("web_rss_mib", 256.0),
        ("api_rss_mib", 256.0),
        ("worker_rss_mib", 256.0),
        ("rq_single_seconds", 5.01),
        ("rq_batch_seconds", 30.01),
        ("rq_failed_count", 1),
        ("rq_duplicate_occupancy_increase", 2),
        ("web_http_errors", 1),
        ("api_http_errors", 1),
        ("auth_unexpected_http_errors", 1),
    ],
)
def test_capacity_evaluator_fails_immediately_beyond_frozen_budget(field: str, value: float) -> None:
    capacity = _capacity()
    measurement = replace(_at_budget(capacity), **{field: value})

    decision = capacity.evaluate_capacity(measurement)

    assert decision.ok is False
    assert any(field in reason for reason in decision.reasons)


def test_running_parity_prerequisite_is_explicitly_blocking_and_never_starts_services() -> None:
    capacity = _capacity()
    commands: list[tuple[str, ...]] = []

    def runner(command: list[str]) -> str:
        commands.append(tuple(command))
        return ""

    with pytest.raises(capacity.CapacityBlocked, match="BLOCKED"):
        capacity.require_running_parity(run_command=runner)

    flattened = "\n".join(" ".join(command) for command in commands).lower()
    assert "compose up" not in flattened
    assert "compose build" not in flattened
    assert "docker build" not in flattened
    assert "docker pull" not in flattened


def test_api_capacity_probe_uses_two_real_parity_client_identities_without_header_spoofing() -> None:
    capacity = _capacity()
    commands: list[tuple[str, ...]] = []

    def runner(command: list[str]) -> str:
        commands.append(tuple(command))
        service = command[command.index("-T") + 1]
        assert service in {"api", "worker"}
        assert command[-4:] == ["/api/v1/__capacity_probe", "404", "100", "4"]
        probe = command[command.index("-c") + 1]
        assert "abuse:api:general:" in probe
        assert "redis.delete(admission_key)" in probe
        return json.dumps(
            {"latencies_ms": [10.0, 20.0] * 50, "errors": 0, "admission_count": 100}
        )

    p95_ms, errors = capacity._measure_api_http(run_command=runner)

    assert p95_ms == 20.0
    assert errors == 0
    assert sorted(command[command.index("-T") + 1] for command in commands) == ["api", "worker"]
    assert all("x-real-ip" not in " ".join(command).lower() for command in commands)


def test_auth_capacity_probe_uses_two_real_parity_client_identities_below_bucket() -> None:
    capacity = _capacity()
    commands: list[tuple[str, ...]] = []

    def runner(command: list[str]) -> str:
        commands.append(tuple(command))
        service = command[command.index("-T") + 1]
        assert service in {"api", "worker"}
        assert command[-4:] == ["/api/auth/jwks", "200", "20", "2"]
        probe = command[command.index("-c") + 1]
        assert "x-real-ip" not in probe.lower()
        assert "redis.delete" not in probe
        return json.dumps({"latencies_ms": [10.0, 20.0] * 10, "errors": 0})

    p95_ms, errors = capacity._measure_auth_http(run_command=runner)

    assert p95_ms == 20.0
    assert errors == 0
    assert sorted(command[command.index("-T") + 1] for command in commands) == ["api", "worker"]


def test_capacity_measurement_record_is_json_serializable_without_mutating_thresholds() -> None:
    capacity = _capacity()
    measurement = _at_budget(capacity)

    payload = capacity.measurement_to_dict(measurement)

    assert payload["web_p95_ms"] == 100.0
    assert payload["rq_batch_seconds"] == 30.0
    assert "budget" not in " ".join(payload).lower()


def test_capacity_accounts_for_both_worker_lanes(monkeypatch) -> None:
    capacity = _capacity()
    assert "worker-metered" in capacity.PARITY_SERVICES
    seen = []
    def rss(service):
        seen.append(service)
        return 10.0
    monkeypatch.setattr(capacity, "_service_rss_mib", rss)
    total, web, api, workers = capacity._measure_rss()
    assert "worker-metered" in seen
    assert total == 70.0
    assert (web, api, workers) == (10.0, 10.0, 20.0)
