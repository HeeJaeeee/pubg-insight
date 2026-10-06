from __future__ import annotations

import base64
import time
from typing import Any

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ed25519
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from pubg_insight.authz.dependencies import require_principal
from pubg_insight.authz.jwks import JwksClient
from pubg_insight.authz.jwt import AuthPrincipal, JwtVerifier, TokenVerificationError


def _generate_key_pair(kid: str) -> tuple[ed25519.Ed25519PrivateKey, dict[str, Any]]:
    private_key = ed25519.Ed25519PrivateKey.generate()
    public_key = private_key.public_key()
    raw_bytes = public_key.public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    x_b64 = base64.urlsafe_b64encode(raw_bytes).rstrip(b"=").decode("ascii")
    jwk = {
        "kty": "OKP",
        "crv": "Ed25519",
        "x": x_b64,
        "kid": kid,
        "alg": "EdDSA",
        "use": "sig",
    }
    return private_key, jwk


def _create_token(
    private_key: ed25519.Ed25519PrivateKey,
    kid: str,
    *,
    sub: str = "user-123",
    iss: str = "http://localhost:3000",
    aud: str = "pubg-insight-api",
    exp_delta: int = 900,
    extra_claims: dict[str, Any] | None = None,
    algorithm: str = "EdDSA",
) -> str:
    now = int(time.time())
    payload: dict[str, Any] = {
        "sub": sub,
        "iss": iss,
        "aud": aud,
        "exp": now + exp_delta,
        "iat": now,
    }
    if extra_claims:
        payload.update(extra_claims)
    headers = {"kid": kid, "alg": algorithm}
    return jwt.encode(payload, private_key, algorithm=algorithm, headers=headers)


@pytest.fixture
def key_pair_1() -> tuple[ed25519.Ed25519PrivateKey, dict[str, Any]]:
    return _generate_key_pair("key-1")


@pytest.fixture
def key_pair_2() -> tuple[ed25519.Ed25519PrivateKey, dict[str, Any]]:
    return _generate_key_pair("key-2")


def test_valid_token_verification(key_pair_1: tuple[ed25519.Ed25519PrivateKey, dict[str, Any]]) -> None:
    priv1, jwk1 = key_pair_1
    jwks_url = "http://auth.test/api/auth/jwks"

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"keys": [jwk1]})

    transport = httpx.MockTransport(handler)
    http_client = httpx.Client(transport=transport)
    jwks_client = JwksClient(jwks_url=jwks_url, http_client=http_client)
    verifier = JwtVerifier(
        jwks_client=jwks_client,
        issuer="http://localhost:3000",
        audience="pubg-insight-api",
    )

    token = _create_token(priv1, "key-1", sub="usr_abc456")
    principal = verifier.verify(token)

    assert isinstance(principal, AuthPrincipal)
    assert principal.sub == "usr_abc456"
    assert principal.claims["iss"] == "http://localhost:3000"
    assert principal.claims["aud"] == "pubg-insight-api"


def test_expired_token_rejected(key_pair_1: tuple[ed25519.Ed25519PrivateKey, dict[str, Any]]) -> None:
    priv1, jwk1 = key_pair_1
    transport = httpx.MockTransport(lambda req: httpx.Response(200, json={"keys": [jwk1]}))
    jwks_client = JwksClient(jwks_url="http://auth.test/jwks", http_client=httpx.Client(transport=transport))
    verifier = JwtVerifier(jwks_client=jwks_client, issuer="http://localhost:3000", audience="pubg-insight-api")

    expired_token = _create_token(priv1, "key-1", exp_delta=-60)
    with pytest.raises(TokenVerificationError, match="expired|exp"):
        verifier.verify(expired_token)


def test_wrong_issuer_rejected(key_pair_1: tuple[ed25519.Ed25519PrivateKey, dict[str, Any]]) -> None:
    priv1, jwk1 = key_pair_1
    transport = httpx.MockTransport(lambda req: httpx.Response(200, json={"keys": [jwk1]}))
    jwks_client = JwksClient(jwks_url="http://auth.test/jwks", http_client=httpx.Client(transport=transport))
    verifier = JwtVerifier(jwks_client=jwks_client, issuer="http://localhost:3000", audience="pubg-insight-api")

    wrong_iss_token = _create_token(priv1, "key-1", iss="http://evil.issuer.com")
    with pytest.raises(TokenVerificationError, match="issuer|iss"):
        verifier.verify(wrong_iss_token)


def test_wrong_audience_rejected(key_pair_1: tuple[ed25519.Ed25519PrivateKey, dict[str, Any]]) -> None:
    priv1, jwk1 = key_pair_1
    transport = httpx.MockTransport(lambda req: httpx.Response(200, json={"keys": [jwk1]}))
    jwks_client = JwksClient(jwks_url="http://auth.test/jwks", http_client=httpx.Client(transport=transport))
    verifier = JwtVerifier(jwks_client=jwks_client, issuer="http://localhost:3000", audience="pubg-insight-api")

    wrong_aud_token = _create_token(priv1, "key-1", aud="wrong-audience")
    with pytest.raises(TokenVerificationError, match=r"(?i)audience|aud"):
        verifier.verify(wrong_aud_token)


def test_missing_sub_rejected(key_pair_1: tuple[ed25519.Ed25519PrivateKey, dict[str, Any]]) -> None:
    priv1, jwk1 = key_pair_1
    transport = httpx.MockTransport(lambda req: httpx.Response(200, json={"keys": [jwk1]}))
    jwks_client = JwksClient(jwks_url="http://auth.test/jwks", http_client=httpx.Client(transport=transport))
    verifier = JwtVerifier(jwks_client=jwks_client, issuer="http://localhost:3000", audience="pubg-insight-api")

    now = int(time.time())
    payload = {"iss": "http://localhost:3000", "aud": "pubg-insight-api", "exp": now + 900}
    token = jwt.encode(payload, priv1, algorithm="EdDSA", headers={"kid": "key-1", "alg": "EdDSA"})

    with pytest.raises(TokenVerificationError, match="sub"):
        verifier.verify(token)


def test_bad_signature_rejected(
    key_pair_1: tuple[ed25519.Ed25519PrivateKey, dict[str, Any]],
    key_pair_2: tuple[ed25519.Ed25519PrivateKey, dict[str, Any]],
) -> None:
    _, jwk1 = key_pair_1
    priv2, _ = key_pair_2
    transport = httpx.MockTransport(lambda req: httpx.Response(200, json={"keys": [jwk1]}))
    jwks_client = JwksClient(jwks_url="http://auth.test/jwks", http_client=httpx.Client(transport=transport))
    verifier = JwtVerifier(jwks_client=jwks_client, issuer="http://localhost:3000", audience="pubg-insight-api")

    token_signed_by_key2_but_tagged_key1 = _create_token(priv2, "key-1")
    with pytest.raises(TokenVerificationError, match="signature|Signature"):
        verifier.verify(token_signed_by_key2_but_tagged_key1)


def test_unsupported_algorithm_rejected(key_pair_1: tuple[ed25519.Ed25519PrivateKey, dict[str, Any]]) -> None:
    _, jwk1 = key_pair_1
    transport = httpx.MockTransport(lambda req: httpx.Response(200, json={"keys": [jwk1]}))
    jwks_client = JwksClient(jwks_url="http://auth.test/jwks", http_client=httpx.Client(transport=transport))
    verifier = JwtVerifier(jwks_client=jwks_client, issuer="http://localhost:3000", audience="pubg-insight-api")

    unsecured = "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiIxMjMifQ."
    with pytest.raises(TokenVerificationError, match="algorithm|alg"):
        verifier.verify(unsecured)


def test_jwks_cache_reuse(key_pair_1: tuple[ed25519.Ed25519PrivateKey, dict[str, Any]]) -> None:
    priv1, jwk1 = key_pair_1
    call_count = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal call_count
        call_count += 1
        return httpx.Response(200, json={"keys": [jwk1]})

    transport = httpx.MockTransport(handler)
    jwks_client = JwksClient(jwks_url="http://auth.test/jwks", http_client=httpx.Client(transport=transport))
    verifier = JwtVerifier(jwks_client=jwks_client, issuer="http://localhost:3000", audience="pubg-insight-api")

    token1 = _create_token(priv1, "key-1", sub="u1")
    token2 = _create_token(priv1, "key-1", sub="u2")

    p1 = verifier.verify(token1)
    p2 = verifier.verify(token2)

    assert p1.sub == "u1"
    assert p2.sub == "u2"
    assert call_count == 1, "JWKS should be cached on the first fetch and reused"


def test_unknown_kid_refreshes_once_and_succeeds_after_rotation(
    key_pair_1: tuple[ed25519.Ed25519PrivateKey, dict[str, Any]],
    key_pair_2: tuple[ed25519.Ed25519PrivateKey, dict[str, Any]],
) -> None:
    priv1, jwk1 = key_pair_1
    priv2, jwk2 = key_pair_2
    current_keys = [jwk1]
    call_count = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal call_count
        call_count += 1
        return httpx.Response(200, json={"keys": current_keys})

    transport = httpx.MockTransport(handler)
    jwks_client = JwksClient(jwks_url="http://auth.test/jwks", http_client=httpx.Client(transport=transport))
    verifier = JwtVerifier(jwks_client=jwks_client, issuer="http://localhost:3000", audience="pubg-insight-api")

    # First token with key-1: fetches once
    t1 = _create_token(priv1, "key-1", sub="u1")
    assert verifier.verify(t1).sub == "u1"
    assert call_count == 1

    # Key rotation occurs: key-2 added to server JWKS
    current_keys = [jwk1, jwk2]

    # Second token with unknown kid "key-2": triggers exactly one refresh and succeeds
    t2 = _create_token(priv2, "key-2", sub="u2")
    assert verifier.verify(t2).sub == "u2"
    assert call_count == 2


def test_unknown_kid_refreshes_once_and_fails(
    key_pair_1: tuple[ed25519.Ed25519PrivateKey, dict[str, Any]],
) -> None:
    priv1, jwk1 = key_pair_1
    call_count = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal call_count
        call_count += 1
        return httpx.Response(200, json={"keys": [jwk1]})

    transport = httpx.MockTransport(handler)
    jwks_client = JwksClient(
        jwks_url="http://auth.test/jwks",
        http_client=httpx.Client(transport=transport),
        cooldown_seconds=10.0,
    )
    verifier = JwtVerifier(jwks_client=jwks_client, issuer="http://localhost:3000", audience="pubg-insight-api")

    bad_token = _create_token(priv1, "nonexistent-kid")

    with pytest.raises(TokenVerificationError, match="key|kid"):
        verifier.verify(bad_token)
    assert call_count == 1

    # Subsequent verification with the same nonexistent kid within cooldown must not flood the JWKS endpoint
    with pytest.raises(TokenVerificationError, match="key|kid"):
        verifier.verify(bad_token)
    assert call_count == 1


def test_fastapi_dependency_require_auth(key_pair_1: tuple[ed25519.Ed25519PrivateKey, dict[str, Any]]) -> None:
    priv1, jwk1 = key_pair_1
    transport = httpx.MockTransport(lambda req: httpx.Response(200, json={"keys": [jwk1]}))
    jwks_client = JwksClient(jwks_url="http://auth.test/jwks", http_client=httpx.Client(transport=transport))
    verifier = JwtVerifier(jwks_client=jwks_client, issuer="http://localhost:3000", audience="pubg-insight-api")

    app = FastAPI()

    @app.get("/test-protected")
    def protected_route(
        principal: AuthPrincipal = Depends(require_principal(verifier)),  # noqa: B008
    ) -> dict[str, str]:
        return {"sub": principal.sub}

    client = TestClient(app)

    # 1. Missing Authorization header -> 401
    res_no_auth = client.get("/test-protected")
    assert res_no_auth.status_code == 401
    assert "Bearer" in res_no_auth.headers.get("WWW-Authenticate", "")

    # 2. Invalid Bearer token -> 401
    res_invalid = client.get("/test-protected", headers={"Authorization": "Bearer invalid.jwt.token"})
    assert res_invalid.status_code == 401
    assert "Bearer" in res_invalid.headers.get("WWW-Authenticate", "")

    # 3. Valid Bearer token -> 200 with principal sub
    token = _create_token(priv1, "key-1", sub="usr_verified_789")
    res_valid = client.get("/test-protected", headers={"Authorization": f"Bearer {token}"})
    assert res_valid.status_code == 200
    assert res_valid.json() == {"sub": "usr_verified_789"}
