"""Guest acquisition grants are resource permissions, never account identities."""
from __future__ import annotations

import hashlib
import json
import re
import time
from typing import Any

from redis.exceptions import RedisError

from pubg_insight.security import AbuseControlUnavailable


class HumanVerificationRequired(RuntimeError):
    """Stored data is unavailable; acquisition requires a verified human grant."""


def has_acquisition_grant(store: Any, token: str, client_ip: str, path: str) -> bool:
    if not re.fullmatch(r"[0-9a-f]{64}", token):
        return False
    try:
        raw = store.get("abuse:pubg:grant:" + hashlib.sha256(token.encode()).hexdigest())
    except (RedisError, OSError) as exc:
        raise AbuseControlUnavailable("Acquisition grant store unavailable") from exc
    try:
        grant = json.loads(raw) if raw else {}
        scope = grant.get("scope")
        return (
            isinstance(scope, str) and bool(scope)
            and grant.get("ip") == client_ip
            and time.time() < float(grant.get("expires", 0)) <= time.time() + 601
            and (path.rstrip("/") == scope or path.startswith(scope + "/"))
        )
    except (ValueError, TypeError, AttributeError):
        return False
