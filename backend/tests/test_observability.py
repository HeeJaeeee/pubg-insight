from __future__ import annotations

import json
import logging
import re
from pathlib import Path

from fastapi.testclient import TestClient

from pubg_insight.api.app import app
from pubg_insight.jobs import queue as queue_module
from pubg_insight.observability import redact_sensitive, serialize_event
from pubg_insight.services import product as product_module
from pubg_insight.services.product import ProductService
from pubg_insight.settings import Settings


def test_recursive_redaction_removes_nested_secret_values_and_uri_userinfo() -> None:
    payload = {
        "password": "p@ssw0rd",
        "nested": {
            "api_key": "secret-api-key",
            "cookie": "session=secret-cookie",
            "dsn": "postgresql://db-user:db-pass@postgres/pubg_insight",
            "safe": "kept",
        },
        "items": [{"token": "secret-token"}, "redis://cache-user:cache-pass@redis:6379/0"],
    }

    redacted = redact_sensitive(payload)
    serialized = json.dumps(redacted, sort_keys=True)

    assert redacted["password"] == "[REDACTED]"
    assert redacted["nested"]["api_key"] == "[REDACTED]"
    assert redacted["nested"]["cookie"] == "[REDACTED]"
    assert redacted["nested"]["safe"] == "kept"
    for secret in ("p@ssw0rd", "secret-api-key", "secret-cookie", "db-user", "db-pass", "secret-token", "cache-user", "cache-pass"):
        assert secret not in serialized


def test_structured_event_serializer_uses_frozen_fields_and_redacts_detail() -> None:
    line = serialize_event(
        service="worker",
        level="ERROR",
        event="rq_job_failed",
        environment="local",
        job_id="job-123",
        retry_count=2,
        error_code="PubgAuthenticationError",
        detail={"authorization": "Bearer secret-token", "safe": "kept"},
    )
    event = json.loads(line)

    assert event["service"] == "worker"
    assert event["event"] == "rq_job_failed"
    assert event["job_id"] == "job-123"
    assert event["retry_count"] == 2
    assert event["error_code"] == "PubgAuthenticationError"
    assert event["detail"]["authorization"] == "[REDACTED]"
    assert "secret-token" not in line
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}T.*Z", event["timestamp"])


def test_fastapi_returns_generated_request_id_and_emits_completion_event(caplog) -> None:
    caplog.set_level(logging.INFO)
    client = TestClient(app)

    response = client.get("/health/live?token=must-not-appear", headers={"X-Request-ID": "external-untrusted-id"})

    assert response.status_code == 200
    request_id = response.headers["X-Request-ID"]
    assert request_id != "external-untrusted-id"
    assert re.fullmatch(r"[0-9a-f]{32}", request_id)

    events = [json.loads(record.message) for record in caplog.records if record.message.startswith("{")]
    completion = next(event for event in events if event.get("event") == "http_request_completed")
    assert completion["service"] == "api"
    assert completion["request_id"] == request_id
    assert completion["endpoint"] == "/health/live"
    assert completion["status_code"] == 200
    assert isinstance(completion["duration_ms"], (int, float))
    serialized = json.dumps(completion)
    assert "must-not-appear" not in serialized
    assert "external-untrusted-id" not in serialized


def test_rq_ingestion_source_emits_start_success_and_failure_structured_events() -> None:
    source = Path("backend/src/pubg_insight/jobs/ingestion.py").read_text(encoding="utf-8")
    assert 'event="rq_job_started"' in source
    assert 'event="rq_job_succeeded"' in source
    assert 'event="rq_job_failed"' in source
    assert "emit_event(" in source


def test_product_enqueue_failure_emits_structured_event_without_exception_payload(monkeypatch) -> None:
    captured: list[dict[str, object]] = []

    def fail_enqueue(*_args: object, **_kwargs: object) -> None:
        raise RuntimeError("redis://queue-user:queue-pass@redis:6379/0")

    monkeypatch.setattr(queue_module, "enqueue_match_ingestion", fail_enqueue)
    monkeypatch.setattr(product_module, "emit_event", lambda **fields: captured.append(fields))
    monkeypatch.setattr(
        product_module,
        "load_settings",
        lambda: Settings(environment="local", database_url=None, redis_url=None),
    )

    ProductService(repository=object())._enqueue_match("steam", "match-123", "account.secret")

    assert len(captured) == 1
    event = captured[0]
    assert event["service"] == "api"
    assert event["event"] == "rq_enqueue_failed"
    assert event["match_id"] == "match-123"
    assert event["error_code"] == "RuntimeError"
    serialized = json.dumps(event, sort_keys=True)
    assert "queue-user" not in serialized
    assert "queue-pass" not in serialized
    assert "account.secret" not in serialized
