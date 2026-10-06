from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    environment: str
    database_url: str | None
    redis_url: str | None
    pubg_api_key: str | None = None
    pubg_api_base_url: str = "https://api.pubg.com"
    pubg_telemetry_allowed_hosts: tuple[str, ...] = ("telemetry-cdn.pubg.com",)
    pubg_http_connect_timeout_seconds: float = 5.0
    pubg_http_read_timeout_seconds: float = 20.0
    pubg_http_max_redirects: int = 3
    pubg_api_max_bytes: int = 8 * 1024 * 1024
    pubg_telemetry_max_bytes: int = 128 * 1024 * 1024
    # Automatic re-discovery of a viewed player. Longer than before (300 s) because the manual
    # "전적 갱신" button now covers "I want it now"; every automatic refresh spends PUBG budget.
    pubg_player_refresh_seconds: int = 900
    # Manual "전적 갱신" cooldown per player (shared by every user).
    pubg_player_manual_refresh_seconds: int = 120
    pubg_summary_cache_ttl_seconds: int = 1800
    pubg_current_season_cache_ttl_seconds: int = 21600
    # PUBG rate-limited request budget per API key (default key: 10/min), shared by api + worker.
    pubg_rate_limit_per_minute: int = 10
    # Slots background refresh jobs may not use, kept free for visitors waiting on a page.
    pubg_rate_limit_interactive_reserve: int = 3

    def __repr__(self) -> str:
        key_repr = "***" if self.pubg_api_key else None
        return (
            f"Settings(environment={self.environment!r}, "
            f"database_url={self.database_url!r}, "
            f"redis_url={self.redis_url!r}, "
            f"pubg_api_key={key_repr!r}, "
            f"pubg_api_base_url={self.pubg_api_base_url!r}, "
            f"pubg_telemetry_allowed_hosts={self.pubg_telemetry_allowed_hosts!r})"
        )


def _parse_allowed_hosts(raw: str | None) -> tuple[str, ...]:
    if not raw:
        return ("telemetry-cdn.pubg.com",)
    hosts = tuple(h.strip() for h in raw.split(",") if h.strip())
    return hosts if hosts else ("telemetry-cdn.pubg.com",)


def load_settings() -> Settings:
    return Settings(
        environment=os.getenv("APP_ENV", "local"),
        database_url=os.getenv("DATABASE_URL"),
        redis_url=os.getenv("REDIS_URL"),
        pubg_api_key=os.getenv("PUBG_API_KEY") or None,
        pubg_api_base_url=os.getenv("PUBG_API_BASE_URL", "https://api.pubg.com").rstrip("/"),
        pubg_telemetry_allowed_hosts=_parse_allowed_hosts(os.getenv("PUBG_TELEMETRY_ALLOWED_HOSTS")),
        pubg_http_connect_timeout_seconds=float(os.getenv("PUBG_HTTP_CONNECT_TIMEOUT_SECONDS", "5")),
        pubg_http_read_timeout_seconds=float(os.getenv("PUBG_HTTP_READ_TIMEOUT_SECONDS", "20")),
        pubg_http_max_redirects=int(os.getenv("PUBG_HTTP_MAX_REDIRECTS", "3")),
        pubg_api_max_bytes=int(os.getenv("PUBG_API_MAX_BYTES", str(8 * 1024 * 1024))),
        pubg_telemetry_max_bytes=int(os.getenv("PUBG_TELEMETRY_MAX_BYTES", str(128 * 1024 * 1024))),
        pubg_player_refresh_seconds=int(os.getenv("PUBG_PLAYER_REFRESH_SECONDS", "900")),
        pubg_player_manual_refresh_seconds=max(30, int(os.getenv("PUBG_PLAYER_MANUAL_REFRESH_SECONDS", "120"))),
        pubg_summary_cache_ttl_seconds=int(os.getenv("PUBG_SUMMARY_CACHE_TTL_SECONDS", "1800")),
        pubg_current_season_cache_ttl_seconds=int(
            os.getenv("PUBG_CURRENT_SEASON_CACHE_TTL_SECONDS", "21600")
        ),
        pubg_rate_limit_per_minute=max(1, int(os.getenv("PUBG_RATE_LIMIT_PER_MINUTE", "10"))),
        pubg_rate_limit_interactive_reserve=max(0, int(os.getenv("PUBG_RATE_LIMIT_INTERACTIVE_RESERVE", "3"))),
    )
