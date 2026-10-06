from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import UTC, datetime
from types import TracebackType
from typing import TYPE_CHECKING, Any, Self
from urllib.parse import quote, urljoin, urlparse

import httpx

from pubg_insight.pubg.budget import Priority, RequestBudget, reset_wait_seconds
from pubg_insight.pubg.errors import (
    PubgAuthenticationError,
    PubgNotFoundError,
    PubgPermanentError,
    PubgRateLimited,
    PubgRedirectLimitExceeded,
    PubgResponseTooLarge,
    PubgTransientError,
    PubgUnsafeRedirect,
    PubgValidationError,
)
from pubg_insight.pubg.validation import validate_platform, validate_player_name
from pubg_insight.settings import Settings

if TYPE_CHECKING:
    from pubg_insight.pubg.rate_limit import RateLimitStore


# Platform-region shards that actually serve a ranked leaderboard -> platform rate-limit bucket.
# Probed live 2026-09-28 (season 43): pc-krjp, pc-jp, pc-oc, psn-as, psn-oc, xbox-as and xbox-oc
# answer 404, so they are not offered (each request would only spend rate-limited budget).
LEADERBOARD_SHARDS: dict[str, str] = {
    **{f"pc-{r}": "steam" for r in ("as", "eu", "na", "ru", "sa", "sea")},
    "pc-kakao": "kakao",
    **{f"psn-{r}": "psn" for r in ("eu", "na")},
    **{f"xbox-{r}": "xbox" for r in ("eu", "na", "sa")},
}


@dataclass(frozen=True)
class PubgClientConfig:
    api_key: str | None = None
    api_base_url: str = "https://api.pubg.com"
    telemetry_allowed_hosts: tuple[str, ...] = ("telemetry-cdn.pubg.com",)
    connect_timeout_seconds: float = 5.0
    read_timeout_seconds: float = 20.0
    max_redirects: int = 3
    api_max_bytes: int = 8 * 1024 * 1024
    telemetry_max_bytes: int = 128 * 1024 * 1024

    def __repr__(self) -> str:
        key_repr = "***" if self.api_key else None
        return (
            f"PubgClientConfig(api_key={key_repr!r}, "
            f"api_base_url={self.api_base_url!r}, "
            f"telemetry_allowed_hosts={self.telemetry_allowed_hosts!r}, "
            f"connect_timeout_seconds={self.connect_timeout_seconds}, "
            f"read_timeout_seconds={self.read_timeout_seconds}, "
            f"max_redirects={self.max_redirects}, "
            f"api_max_bytes={self.api_max_bytes}, "
            f"telemetry_max_bytes={self.telemetry_max_bytes})"
        )

    @classmethod
    def from_settings(cls, settings: Settings) -> PubgClientConfig:
        return cls(
            api_key=settings.pubg_api_key,
            api_base_url=settings.pubg_api_base_url,
            telemetry_allowed_hosts=settings.pubg_telemetry_allowed_hosts,
            connect_timeout_seconds=settings.pubg_http_connect_timeout_seconds,
            read_timeout_seconds=settings.pubg_http_read_timeout_seconds,
            max_redirects=settings.pubg_http_max_redirects,
            api_max_bytes=settings.pubg_api_max_bytes,
            telemetry_max_bytes=settings.pubg_telemetry_max_bytes,
        )

    @classmethod
    def for_test(
        cls,
        api_key: str | None = None,
        api_base_url: str = "https://api.pubg.com",
        telemetry_allowed_hosts: tuple[str, ...] = ("telemetry-cdn.pubg.com",),
        max_redirects: int = 3,
        api_max_bytes: int = 8 * 1024 * 1024,
        telemetry_max_bytes: int = 128 * 1024 * 1024,
    ) -> PubgClientConfig:
        return cls(
            api_key=api_key,
            api_base_url=api_base_url,
            telemetry_allowed_hosts=telemetry_allowed_hosts,
            connect_timeout_seconds=1.0,
            read_timeout_seconds=2.0,
            max_redirects=max_redirects,
            api_max_bytes=api_max_bytes,
            telemetry_max_bytes=telemetry_max_bytes,
        )


class PubgClient:
    """Production client for PUBG Game Data Service API and telemetry assets."""

    def __init__(
        self,
        config: PubgClientConfig,
        transport: httpx.BaseTransport | None = None,
        rate_limit_store: RateLimitStore | None = None,
        budget: RequestBudget | None = None,
        priority: Priority = "interactive",
        budget_wait_seconds: float = 0.0,
    ) -> None:
        self._config = config
        self._rate_limit_store = rate_limit_store
        # shared PUBG request budget (pubg.budget); None = unmetered (tests with fake transports)
        self._budget = budget
        self._priority: Priority = priority
        self._budget_wait_seconds = budget_wait_seconds
        timeout = httpx.Timeout(
            connect=config.connect_timeout_seconds,
            read=config.read_timeout_seconds,
            write=config.connect_timeout_seconds,
            pool=config.connect_timeout_seconds,
        )
        self._http_client = httpx.Client(
            follow_redirects=False,
            timeout=timeout,
            transport=transport,
        )

    def close(self) -> None:
        self._http_client.close()

    def __enter__(self) -> Self:
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc_val: BaseException | None,
        exc_tb: TracebackType | None,
    ) -> None:
        self.close()

    def get_player(self, platform: str, player_name: str) -> dict[str, Any]:
        """Fetch player summary by nickname on specified shard/platform."""
        platform = validate_platform(platform)
        player_name = validate_player_name(player_name)
        url = f"{self._config.api_base_url.rstrip('/')}/shards/{platform}/players"
        payload = self._request(
            url,
            params={"filter[playerNames]": player_name},
            response_kind="api",
            platform=platform,
        )
        if not isinstance(payload, dict):
            raise PubgTransientError("Expected JSON object response from player API")
        return payload

    def get_match(self, platform: str, match_id: str) -> dict[str, Any]:
        """Fetch match details by match ID on specified shard/platform."""
        platform = validate_platform(platform)
        encoded_match_id = self._encode_path_segment(match_id, "Match ID")
        url = f"{self._config.api_base_url.rstrip('/')}/shards/{platform}/matches/{encoded_match_id}"
        payload = self._request(
            url,
            params=None,
            response_kind="api",
            platform=platform,
        )
        if not isinstance(payload, dict):
            raise PubgTransientError("Expected JSON object response from match API")
        return payload

    def get_seasons(self, platform: str) -> dict[str, Any]:
        """Fetch the official season catalog for a platform shard."""
        platform = validate_platform(platform)
        url = f"{self._config.api_base_url.rstrip('/')}/shards/{platform}/seasons"
        payload = self._request(
            url,
            params=None,
            response_kind="api",
            platform=platform,
        )
        if not isinstance(payload, dict):
            raise PubgTransientError("Expected JSON object response from seasons API")
        return payload

    def get_player_season(
        self,
        platform: str,
        account_id: str,
        season_id: str,
    ) -> dict[str, Any]:
        """Fetch one player's aggregate season stats."""
        return self._get_player_season_document(
            platform,
            account_id,
            season_id,
            ranked=False,
        )

    def get_player_ranked(
        self,
        platform: str,
        account_id: str,
        season_id: str,
    ) -> dict[str, Any]:
        """Fetch one player's aggregate ranked stats for a season."""
        return self._get_player_season_document(
            platform,
            account_id,
            season_id,
            ranked=True,
        )

    def get_player_lifetime(
        self,
        platform: str,
        account_id: str,
    ) -> dict[str, Any]:
        """Fetch one player's lifetime aggregate stats."""
        return self._get_player_season_document(
            platform,
            account_id,
            "lifetime",
            ranked=False,
        )

    def get_weapon_mastery(self, platform: str, account_id: str) -> dict[str, Any]:
        """Fetch lifetime weapon mastery (`/players/{accountId}/weapon_mastery`)."""
        return self._get_player_document(platform, account_id, "weapon_mastery")

    def get_survival_mastery(self, platform: str, account_id: str) -> dict[str, Any]:
        """Fetch survival mastery (`/players/{accountId}/survival_mastery`)."""
        return self._get_player_document(platform, account_id, "survival_mastery")

    def get_leaderboard(self, region_shard: str, season_id: str, game_mode: str) -> dict[str, Any]:
        """Fetch the top-500 ranked leaderboard (`/shards/{platform-region}/leaderboards/{season}/{mode}`).

        Leaderboards live on platform-region shards (e.g. ``pc-as``); the rate-limit bucket is the
        platform part of the shard so it shares the platform's upstream window.
        """
        if region_shard not in LEADERBOARD_SHARDS:
            raise PubgValidationError(f"Unsupported leaderboard shard {region_shard!r}")
        encoded_season = self._encode_path_segment(season_id, "Season ID")
        encoded_mode = self._encode_path_segment(game_mode, "Game mode")
        url = f"{self._config.api_base_url.rstrip('/')}/shards/{region_shard}/leaderboards/{encoded_season}/{encoded_mode}"
        payload = self._request(url, params=None, response_kind="api", platform=LEADERBOARD_SHARDS[region_shard])
        if not isinstance(payload, dict):
            raise PubgTransientError("Expected JSON object response from leaderboards API")
        return payload

    def _get_player_document(self, platform: str, account_id: str, resource: str) -> dict[str, Any]:
        platform = validate_platform(platform)
        encoded_account_id = self._encode_path_segment(account_id, "Account ID")
        url = f"{self._config.api_base_url.rstrip('/')}/shards/{platform}/players/{encoded_account_id}/{resource}"
        payload = self._request(url, params=None, response_kind="api", platform=platform)
        if not isinstance(payload, dict):
            raise PubgTransientError(f"Expected JSON object response from {resource} API")
        return payload

    def _get_player_season_document(
        self,
        platform: str,
        account_id: str,
        season_id: str,
        *,
        ranked: bool,
    ) -> dict[str, Any]:
        platform = validate_platform(platform)
        encoded_account_id = self._encode_path_segment(account_id, "Account ID")
        encoded_season_id = self._encode_path_segment(season_id, "Season ID")
        suffix = "/ranked" if ranked else ""
        url = (
            f"{self._config.api_base_url.rstrip('/')}/shards/{platform}/players/"
            f"{encoded_account_id}/seasons/{encoded_season_id}{suffix}"
        )
        payload = self._request(
            url,
            params=None,
            response_kind="api",
            platform=platform,
        )
        if not isinstance(payload, dict):
            raise PubgTransientError("Expected JSON object response from player season API")
        return payload

    @staticmethod
    def _encode_path_segment(value: str, label: str) -> str:
        if not isinstance(value, str) or not value.strip():
            raise PubgValidationError(f"{label} must be a non-empty string")
        if any(ord(char) < 32 or ord(char) == 127 for char in value):
            raise PubgValidationError(f"{label} contains control characters")
        return quote(value.strip(), safe="")

    def get_telemetry(self, url: str) -> list[dict[str, Any]]:
        """Download and parse telemetry event list from allowlisted CDN."""
        self._validate_telemetry_url(url)
        payload = self._request(
            url,
            params=None,
            response_kind="telemetry",
        )
        if not isinstance(payload, list):
            raise PubgTransientError("Expected JSON array response from telemetry asset")
        return payload

    def _validate_telemetry_url(self, url: str) -> None:
        parsed = urlparse(url)
        if parsed.scheme != "https":
            raise PubgUnsafeRedirect(f"Telemetry URL must be HTTPS: {url!r}")
        hostname = parsed.hostname or parsed.netloc
        if hostname not in self._config.telemetry_allowed_hosts:
            raise PubgUnsafeRedirect(
                f"Telemetry host {hostname!r} is not in allowed hosts: {self._config.telemetry_allowed_hosts!r}"
            )

    def _validate_api_url(self, url: str) -> None:
        parsed = urlparse(url)
        base_parsed = urlparse(self._config.api_base_url)
        if parsed.scheme != base_parsed.scheme or (parsed.hostname or parsed.netloc) != (
            base_parsed.hostname or base_parsed.netloc
        ):
            raise PubgUnsafeRedirect(
                f"API URL {url!r} does not match allowed API origin {self._config.api_base_url!r}"
            )

    def _request(
        self,
        url: str,
        params: dict[str, str] | None,
        response_kind: str,
        platform: str | None = None,
    ) -> Any:
        if self._rate_limit_store is not None and platform is not None:
            now = datetime.now(UTC)
            blocked_until = self._rate_limit_store.get_blocked_until(platform, now=now)
            if blocked_until is not None:
                wait_seconds = max(1, math.ceil((blocked_until - now).total_seconds()))
                raise PubgRateLimited(
                    f"Upstream rate limit window active for platform {platform!r}",
                    retry_after=int(wait_seconds),
                )

        # /matches and telemetry are not rate limited by PUBG; everything else under /shards is
        metered = self._budget is not None and response_kind == "api" and "/matches/" not in url
        if metered:
            assert self._budget is not None
            self._budget.acquire(self._priority, self._budget_wait_seconds)

        headers: dict[str, str] = {}
        if response_kind == "api":
            headers["Accept"] = "application/vnd.api+json"
            if self._config.api_key:
                headers["Authorization"] = f"Bearer {self._config.api_key}"
        elif response_kind == "telemetry":
            headers["Accept"] = "application/json, gzip"
            headers["Accept-Encoding"] = "gzip"

        current_url = url
        current_params = params
        redirect_count = 0

        while True:
            try:
                response = self._http_client.get(
                    current_url,
                    params=current_params,
                    headers=headers,
                )
            except httpx.TimeoutException as exc:
                raise PubgTransientError(f"HTTP timeout connecting to upstream PUBG service: {exc}") from exc
            except httpx.NetworkError as exc:
                raise PubgTransientError(f"Network error connecting to upstream PUBG service: {exc}") from exc

            # Handle manual redirect processing
            if response.status_code in (301, 302, 303, 307, 308):
                redirect_count += 1
                if redirect_count > self._config.max_redirects:
                    raise PubgRedirectLimitExceeded(
                        f"Redirect limit of {self._config.max_redirects} exceeded"
                    )
                location = response.headers.get("Location")
                if not location:
                    raise PubgTransientError("Upstream redirect missing Location header")

                next_url = urljoin(current_url, location)
                if response_kind == "api":
                    self._validate_api_url(next_url)
                elif response_kind == "telemetry":
                    self._validate_telemetry_url(next_url)

                current_url = next_url
                current_params = None
                continue

            break

        if metered:
            assert self._budget is not None
            self._budget.observe(response.status_code, response.headers)
        elif self._budget is not None:
            # unmetered downloads are only counted (admin usage panel)
            record = getattr(self._budget, "record_unmetered", None)
            if callable(record):
                record("telemetry" if response_kind == "telemetry" else "matches")

        if self._rate_limit_store is not None and platform is not None:
            self._rate_limit_store.apply_response(
                platform,
                response.status_code,
                response.headers,
            )

        # Check response size before decoding
        max_bytes = (
            self._config.api_max_bytes if response_kind == "api" else self._config.telemetry_max_bytes
        )
        content_bytes = response.content
        if len(content_bytes) > max_bytes:
            raise PubgResponseTooLarge(
                f"Response body of {len(content_bytes)} bytes exceeds limit of {max_bytes} bytes"
            )

        if response.status_code == 200:
            try:
                return response.json()
            except ValueError as exc:
                raise PubgTransientError(f"Malformed JSON returned from upstream: {exc}") from exc

        if response.status_code == 404:
            raise PubgNotFoundError(f"Upstream resource not found (404): {response.text[:200]}")

        if response.status_code in (401, 403):
            raise PubgAuthenticationError(
                f"Upstream authentication error ({response.status_code}): {response.text[:200]}"
            )

        if response.status_code == 429:
            # X-RateLimit-Reset is a unix timestamp (not seconds): see pubg.budget.reset_wait_seconds
            wait = reset_wait_seconds(response.headers)
            retry_after: int | None = max(1, math.ceil(wait)) if wait is not None else None
            raise PubgRateLimited(
                f"Upstream rate limit exceeded (429): {response.text[:200]}",
                retry_after=retry_after,
            )

        if 500 <= response.status_code < 600:
            raise PubgTransientError(
                f"Upstream server error ({response.status_code}): {response.text[:200]}"
            )

        if 400 <= response.status_code < 500:
            raise PubgPermanentError(
                f"Upstream client error ({response.status_code}): {response.text[:200]}"
            )

        raise PubgTransientError(f"Unexpected upstream response status: {response.status_code}")
