from __future__ import annotations

import importlib
import inspect

from pubg_insight.jobs.ingestion import ingest_match_job


def _harness():
    return importlib.import_module("tests.support.phase9_capacity_harness")


def test_production_match_job_does_not_expose_fixture_transport_bypass() -> None:
    parameters = inspect.signature(ingest_match_job).parameters

    assert "transport" not in parameters
    assert "fixture_transport" not in parameters
    assert "client" not in parameters


def test_isolated_fixture_worker_capacity_meets_frozen_rq_budgets() -> None:
    harness = _harness()

    result = harness.run_fixture_worker_capacity()

    assert result.single_seconds <= 5.0
    assert result.batch_seconds <= 30.0
    assert result.failed_count == 0
    assert result.duplicate_occupancy_increase <= 1
    assert result.final_queue_count == 0
    assert result.live_network_attempts == 0
