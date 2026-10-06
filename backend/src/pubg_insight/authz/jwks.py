from __future__ import annotations

import time
from typing import Any

import httpx
from jwt import PyJWK, PyJWKSet


class KeyNotFoundError(Exception):
    """Raised when a public key cannot be found in JWKS."""


class JwksClient:
    """Bounded, cached client for fetching public JWKS from an auth service."""

    def __init__(
        self,
        jwks_url: str,
        *,
        http_client: httpx.Client | None = None,
        cache_ttl_seconds: float = 300.0,
        cooldown_seconds: float = 5.0,
    ) -> None:
        self.jwks_url = jwks_url
        self._http_client = http_client
        self.cache_ttl_seconds = cache_ttl_seconds
        self.cooldown_seconds = cooldown_seconds
        self._keys: dict[str, PyJWK] = {}
        self._last_fetch: float = 0.0
        self._last_failed_refresh: float = 0.0

    def _fetch_keys(self) -> dict[str, PyJWK]:
        client = self._http_client or httpx.Client(timeout=5.0)
        try:
            response = client.get(self.jwks_url)
            response.raise_for_status()
            data: dict[str, Any] = response.json()
            jwk_set = PyJWKSet.from_dict(data)
            new_keys: dict[str, PyJWK] = {}
            for key in jwk_set.keys:
                if key.key_id:
                    new_keys[key.key_id] = key
            self._last_fetch = time.monotonic()
            return new_keys
        finally:
            if self._http_client is None:
                client.close()

    def get_signing_key(self, kid: str) -> PyJWK:
        now = time.monotonic()

        # 1. Cache hit
        if kid in self._keys and (now - self._last_fetch) < self.cache_ttl_seconds:
            return self._keys[kid]

        # 2. Unknown kid cooldown protection
        if (
            kid not in self._keys
            and self._last_failed_refresh > 0
            and (now - self._last_failed_refresh) < self.cooldown_seconds
        ):
            raise KeyNotFoundError(f"Key with kid '{kid}' not found in JWKS (cooldown active)")

        # 3. Refresh from JWKS
        try:
            new_keys = self._fetch_keys()
            self._keys.update(new_keys)
        except Exception as exc:
            self._last_failed_refresh = now
            raise KeyNotFoundError(f"Failed to fetch JWKS: {exc}") from exc

        if kid in self._keys:
            return self._keys[kid]

        self._last_failed_refresh = now
        raise KeyNotFoundError(f"Key with kid '{kid}' not found in JWKS")
