from __future__ import annotations

from collections.abc import Callable

from fastapi import Header, HTTPException, status

from pubg_insight.authz.jwt import AuthPrincipal, JwtVerifier, TokenVerificationError


def require_principal(
    verifier: JwtVerifier,
) -> Callable[[str | None], AuthPrincipal]:
    """Factory creating a FastAPI dependency that extracts and verifies Bearer tokens."""

    def _dependency(
        authorization: str | None = Header(default=None, alias="Authorization"),
    ) -> AuthPrincipal:
        if not authorization:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing Authorization header",
                headers={"WWW-Authenticate": "Bearer"},
            )

        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token.strip():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authorization scheme; expected Bearer",
                headers={"WWW-Authenticate": "Bearer"},
            )

        try:
            return verifier.verify(token.strip())
        except TokenVerificationError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Invalid token: {exc}",
                headers={"WWW-Authenticate": 'Bearer error="invalid_token"'},
            ) from exc

    return _dependency
