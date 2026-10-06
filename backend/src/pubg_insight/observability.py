from __future__ import annotations

import json
import logging
import re
import uuid
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime
from typing import Any

logger = logging.getLogger("pubg_insight.observability")

_REDACTED = "[REDACTED]"
_SENSITIVE_KEY = re.compile(
    r"(?:password|passwd|secret|token|cookie|authorization|api[_-]?key|apikey|dsn|database[_-]?url|redis[_-]?url|connection[_-]?string)",
    re.IGNORECASE,
)
_URI_USERINFO = re.compile(r"\b([a-z][a-z0-9+.-]*://)([^/@\s]+)@", re.IGNORECASE)
_ALLOWED_LEVELS = {"INFO", "WARN", "ERROR"}
_ALLOWED_SERVICES = {"web", "api", "worker", "backup", "release"}


def _redact_string(value: str) -> str:
    return _URI_USERINFO.sub(r"\1[REDACTED]@", value)


def redact_sensitive(value: Any, *, _key: str | None = None) -> Any:
    """Recursively redact secret-bearing keys and URI userinfo before serialization."""

    if _key is not None and _SENSITIVE_KEY.search(_key):
        return _REDACTED
    if isinstance(value, Mapping):
        return {str(key): redact_sensitive(item, _key=str(key)) for key, item in value.items()}
    if isinstance(value, Sequence) and not isinstance(value, (str, bytes, bytearray)):
        return [redact_sensitive(item) for item in value]
    if isinstance(value, str):
        return _redact_string(value)
    return value


def new_request_id() -> str:
    return uuid.uuid4().hex


def serialize_event(
    *,
    service: str,
    level: str,
    event: str,
    environment: str,
    **fields: Any,
) -> str:
    """Serialize one bounded, redacted, single-line operational event."""

    normalized_level = level.upper()
    if service not in _ALLOWED_SERVICES:
        raise ValueError(f"unsupported observability service: {service}")
    if normalized_level not in _ALLOWED_LEVELS:
        raise ValueError(f"unsupported observability level: {level}")
    if not event or not event.replace("_", "").isalnum():
        raise ValueError("event must be a stable machine-readable identifier")

    payload: dict[str, Any] = {
        "timestamp": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
        "environment": environment,
        "service": service,
        "level": normalized_level,
        "event": event,
    }
    for key, value in fields.items():
        if value is not None:
            payload[key] = redact_sensitive(value, _key=key)
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":"), sort_keys=True)


def emit_event(
    *,
    service: str,
    level: str,
    event: str,
    environment: str,
    **fields: Any,
) -> None:
    line = serialize_event(
        service=service,
        level=level,
        event=event,
        environment=environment,
        **fields,
    )
    logging_level = logging.ERROR if level.upper() == "ERROR" else logging.WARNING if level.upper() == "WARN" else logging.INFO
    logger.log(logging_level, line)
