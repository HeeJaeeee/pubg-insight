from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import jwt

from pubg_insight.authz.jwks import JwksClient, KeyNotFoundError


class TokenVerificationError(Exception):
    """Base exception for JWT verification errors."""


@dataclass(frozen=True)
class AuthPrincipal:
    """Authenticated caller identity verified via public JWKS."""

    sub: str
    claims: dict[str, Any]


class JwtVerifier:
    """Deterministic, public-key-only verifier for service JWTs."""

    def __init__(
        self,
        jwks_client: JwksClient,
        issuer: str,
        audience: str,
        allowed_algorithms: tuple[str, ...] = ("EdDSA",),
    ) -> None:
        self.jwks_client = jwks_client
        self.issuer = issuer
        self.audience = audience
        self.allowed_algorithms = allowed_algorithms

    def verify(self, token: str) -> AuthPrincipal:
        token = token.strip()
        parts = token.split(".")
        if len(parts) != 3:
            raise TokenVerificationError("Malformed JWT: must contain exactly three parts")

        try:
            unverified_header = jwt.get_unverified_header(token)
        except Exception as exc:
            raise TokenVerificationError(f"Failed to read token header: {exc}") from exc

        alg = unverified_header.get("alg")
        if not alg or alg not in self.allowed_algorithms:
            raise TokenVerificationError(
                f"Unsupported or forbidden algorithm '{alg}'; expected one of {self.allowed_algorithms}"
            )

        kid = unverified_header.get("kid")
        if not kid or not isinstance(kid, str):
            raise TokenVerificationError("Missing 'kid' in token header")

        try:
            signing_key = self.jwks_client.get_signing_key(kid)
        except KeyNotFoundError as exc:
            raise TokenVerificationError(f"Unknown signing key '{kid}': {exc}") from exc

        try:
            payload: dict[str, Any] = jwt.decode(
                token,
                signing_key.key,
                algorithms=list(self.allowed_algorithms),
                audience=self.audience,
                issuer=self.issuer,
                options={"require": ["exp", "iss", "aud", "sub"]},
            )
        except jwt.ExpiredSignatureError as exc:
            raise TokenVerificationError(f"Token expired: {exc}") from exc
        except jwt.InvalidTokenError as exc:
            raise TokenVerificationError(f"Invalid token: {exc}") from exc
        except Exception as exc:
            raise TokenVerificationError(f"Token verification failed: {exc}") from exc

        sub = payload.get("sub")
        if not sub or not isinstance(sub, str):
            raise TokenVerificationError("Missing or invalid 'sub' in token payload")

        return AuthPrincipal(sub=sub, claims=payload)
