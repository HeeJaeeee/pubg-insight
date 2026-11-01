from __future__ import annotations


class PubgError(Exception):
    """Base exception for all PUBG client and upstream errors."""


class PubgValidationError(PubgError):
    """Raised when client input validation (platform, player name) fails."""


class PubgNotFoundError(PubgError):
    """Raised when upstream returns HTTP 404 (e.g. player or match not found)."""


class PubgAuthenticationError(PubgError):
    """Raised when upstream returns HTTP 401 or 403 authorization failures."""


class PubgRateLimited(PubgError):
    """Raised when upstream returns HTTP 429 or when a known block window is active."""

    def __init__(self, message: str, retry_after: int | None = None) -> None:
        super().__init__(message)
        self.retry_after = retry_after


PubgRateLimitError = PubgRateLimited


class PubgTransientError(PubgError):
    """Raised on upstream 5xx, gateway timeouts, or connection failures that may succeed on retry."""


class PubgPermanentError(PubgError):
    """Raised on non-retryable 4xx client errors other than 401/404/429."""


class PubgPrivacyProtectedError(PubgPermanentError):
    """Upstream knows the player but hides the account (no id, no matches): `isPrivacyProtected` is set."""


class PubgNormalizationError(PubgPermanentError):
    """Raised when upstream JSON document is missing required identity fields or malformed."""


class PubgUnsafeRedirect(PubgError):
    """Raised when an upstream redirect attempts to route to an untrusted or non-HTTPS destination."""


class PubgRedirectLimitExceeded(PubgError):
    """Raised when upstream redirects exceed the configured maximum."""


class PubgResponseTooLarge(PubgError):
    """Raised when upstream response content exceeds configured byte limit."""
