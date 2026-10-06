from __future__ import annotations

from pubg_insight.pubg.errors import PubgValidationError

SUPPORTED_PLATFORMS: tuple[str, ...] = ("steam", "kakao", "psn", "xbox")
MAX_PLAYER_NAME_LENGTH: int = 50


def validate_platform(platform: str) -> str:
    """Validate that the platform/shard is explicitly supported.

    Supported values: 'steam', 'kakao', 'psn', 'xbox'.
    """
    if not isinstance(platform, str) or platform not in SUPPORTED_PLATFORMS:
        raise PubgValidationError(
            f"Unsupported platform {platform!r}. Supported platforms: {', '.join(SUPPORTED_PLATFORMS)}"
        )
    return platform


def validate_player_name(player_name: str) -> str:
    """Validate player nickname input.

    Must be non-empty, free of control characters / NUL bytes, and bounded in length.
    """
    if not isinstance(player_name, str):
        raise PubgValidationError("Player name must be a string")

    stripped = player_name.strip()
    if not stripped:
        raise PubgValidationError("Player name must not be empty or whitespace-only")

    # Reject control characters (NUL, newline, carriage return, tabs, etc.)
    for ch in player_name:
        code = ord(ch)
        if code < 32 or code == 127:
            raise PubgValidationError(f"Player name contains forbidden control character (code {code})")

    if len(player_name) > MAX_PLAYER_NAME_LENGTH:
        raise PubgValidationError(
            f"Player name exceeds maximum length of {MAX_PLAYER_NAME_LENGTH} characters"
        )

    return stripped
