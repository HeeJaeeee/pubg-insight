"""Service maintenance flag (ADR 0011): one Redis key read by the API guard and the web proxy.

While the flag is on only administrators (role admin, two-factor enabled) may use the site. The flag lives in Redis,
not PostgreSQL, so it stays usable while application tables are locked. Every Redis problem reads as "off" (fail
open): a broken flag must never take the site down. The key always has an expiry (dead-man switch), so a forgotten
maintenance window ends by itself.

Operator recovery without the web UI, on the host:
    docker exec pubg-insight-api-1 /app/.venv/bin/python -m pubg_insight.serving.maintenance status|off
    docker exec pubg-insight-api-1 /app/.venv/bin/python -m pubg_insight.serving.maintenance on [--minutes N] [--message TEXT]
"""

from __future__ import annotations

import json
import sys
import threading
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

KEY = "service:maintenance"
DEFAULT_TTL_SECONDS = 6 * 3600
MAX_TTL_SECONDS = 24 * 3600
MAX_MESSAGE_LENGTH = 300
CACHE_SECONDS = 1.5

_client: Any | None = None
_lock = threading.Lock()
_cache: tuple[float, "MaintenanceState | None"] | None = None


@dataclass(frozen=True)
class MaintenanceState:
    enabled: bool
    message: str
    until: str | None
    set_by: str | None
    set_at: str | None


def parse_state(raw: str | bytes | None) -> MaintenanceState | None:
    """Flag JSON to state; anything missing, malformed or not enabled is None (off)."""
    if raw is None:
        return None
    try:
        data = json.loads(raw)
    except (TypeError, ValueError):
        return None
    if not isinstance(data, dict) or data.get("enabled") is not True:
        return None
    message = data.get("message")
    until = data.get("until")
    return MaintenanceState(
        enabled=True,
        message=message[:MAX_MESSAGE_LENGTH] if isinstance(message, str) else "",
        until=until if isinstance(until, str) else None,
        set_by=data.get("set_by") if isinstance(data.get("set_by"), str) else None,
        set_at=data.get("set_at") if isinstance(data.get("set_at"), str) else None,
    )


def _redis() -> Any | None:
    global _client
    with _lock:
        if _client is None:
            from redis import Redis

            from pubg_insight.settings import load_settings

            url = load_settings().redis_url
            if not url:
                return None
            _client = Redis.from_url(url, socket_timeout=0.3, socket_connect_timeout=0.3)
        return _client


def read_state(client: Any | None = None) -> MaintenanceState | None:
    try:
        r = client or _redis()
        return parse_state(r.get(KEY)) if r is not None else None
    except Exception:  # noqa: BLE001 - fail open on any Redis problem
        return None


def current_state() -> MaintenanceState | None:
    """Cached read for the request path (about one Redis GET per 1.5 s per process)."""
    global _cache
    now = time.monotonic()
    cached = _cache
    if cached is not None and now - cached[0] < CACHE_SECONDS:
        return cached[1]
    state = read_state()
    _cache = (now, state)
    return state


def invalidate_cache() -> None:
    global _cache
    _cache = None


def seconds_until(until: str | None, now: datetime | None = None) -> int | None:
    if not until:
        return None
    try:
        end = datetime.fromisoformat(until.replace("Z", "+00:00"))
    except ValueError:
        return None
    if end.tzinfo is None:
        end = end.replace(tzinfo=UTC)
    return max(0, int((end - (now or datetime.now(UTC))).total_seconds()))


def clamp_ttl(ttl_seconds: int | None, until: str | None, now: datetime | None = None) -> int:
    """Expiry in seconds: the end time when given (plus a margin), else the default; never above 24 h."""
    wanted = ttl_seconds
    remaining = seconds_until(until, now)
    if wanted is None and remaining is not None:
        wanted = remaining + 900
    return max(60, min(wanted if wanted is not None else DEFAULT_TTL_SECONDS, MAX_TTL_SECONDS))


def write_state(
    message: str,
    until: str | None,
    set_by: str | None,
    ttl_seconds: int | None = None,
    client: Any | None = None,
) -> tuple[MaintenanceState, int]:
    state = MaintenanceState(
        enabled=True,
        message=message[:MAX_MESSAGE_LENGTH],
        until=until,
        set_by=set_by,
        set_at=datetime.now(UTC).isoformat().replace("+00:00", "Z"),
    )
    ttl = clamp_ttl(ttl_seconds, until)
    r = client or _redis()
    if r is None:
        raise RuntimeError("Redis is not configured")
    r.set(KEY, json.dumps(state.__dict__, ensure_ascii=False), ex=ttl)
    invalidate_cache()
    return state, ttl


def clear_state(client: Any | None = None) -> None:
    r = client or _redis()
    if r is None:
        raise RuntimeError("Redis is not configured")
    r.delete(KEY)
    invalidate_cache()


def remaining_ttl(client: Any | None = None) -> int | None:
    try:
        r = client or _redis()
        ttl = int(r.ttl(KEY)) if r is not None else -2
        return ttl if ttl >= 0 else None
    except Exception:  # noqa: BLE001
        return None


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    command = args[0] if args else "status"
    if command == "on":
        minutes: int | None = None
        message = ""
        rest = args[1:]
        while rest:
            flag, rest = rest[0], rest[1:]
            if flag == "--minutes" and rest:
                minutes, rest = int(rest[0]), rest[1:]
            elif flag == "--message" and rest:
                message, rest = rest[0], rest[1:]
            else:
                print("usage: ... on [--minutes N] [--message TEXT]", file=sys.stderr)
                return 2
        _state, ttl = write_state(message, None, "operator", ttl_seconds=minutes * 60 if minutes else None)
        print(f"maintenance: on expires_in={ttl}")
        return 0
    if command == "off":
        clear_state()
        print("maintenance: off")
        return 0
    if command == "status":
        state = read_state()
        print("maintenance: on" if state else "maintenance: off", f"expires_in={remaining_ttl()}" if state else "")
        return 0
    print("usage: python -m pubg_insight.serving.maintenance status|on|off", file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
