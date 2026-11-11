from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

FROZEN_CSP = (
    "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; "
    "form-action 'self'; img-src 'self' data:; font-src 'self'; "
    "style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'"
)
TURNSTILE_ORIGIN = "https://challenges.cloudflare.com"
INSIGHTS_SCRIPT_ORIGIN = "https://static.cloudflareinsights.com"
INSIGHTS_BEACON_ORIGIN = "https://cloudflareinsights.com"
PRODUCTION_CSP = (
    "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; "
    "form-action 'self'; img-src 'self' data:; font-src 'self'; "
    "style-src 'self' 'unsafe-inline'; "
    f"script-src 'self' 'unsafe-inline' {TURNSTILE_ORIGIN} {INSIGHTS_SCRIPT_ORIGIN}; "
    f"connect-src 'self' {TURNSTILE_ORIGIN} {INSIGHTS_BEACON_ORIGIN}; frame-src {TURNSTILE_ORIGIN}"
)


def _read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def _service_block(compose_text: str, service: str) -> str:
    match = re.search(
        rf"(?ms)^  {re.escape(service)}:\n(?P<body>.*?)(?=^  [A-Za-z0-9_-]+:\n|\Z)",
        compose_text,
    )
    assert match is not None, f"service {service!r} missing from compose file"
    return match.group("body")


def _runtime_stage(dockerfile: str) -> str:
    positions = [m.start() for m in re.finditer(r"(?m)^FROM\s+", dockerfile)]
    assert positions, "Dockerfile must contain FROM"
    return dockerfile[positions[-1] :]


def test_apache_parity_and_production_own_the_frozen_security_headers() -> None:
    for path in ("infra/apache/parity.conf", "infra/apache/pubg-insight.conf"):
        text = _read(path)
        expected_csp = FROZEN_CSP if path.endswith("parity.conf") else PRODUCTION_CSP
        assert f'Header always set Content-Security-Policy "{expected_csp}"' in text
        assert 'Header always set X-Content-Type-Options "nosniff"' in text
        assert 'Header always set Referrer-Policy "strict-origin-when-cross-origin"' in text
        assert (
            'Header always set Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=()"'
            in text
        )
        assert 'Header always set X-Frame-Options "DENY"' in text
        if path.endswith("parity.conf"):
            assert "Strict-Transport-Security" not in text


def test_production_apache_uses_only_bounded_hsts_after_tls_acceptance() -> None:
    apache = _read("infra/apache/pubg-insight.conf")
    hsts = 'Header always set Strict-Transport-Security "max-age=15552000"'
    assert apache.count(hsts) == 2
    assert "includeSubDomains" not in apache
    assert "preload" not in apache


def test_apache_suppresses_version_disclosure() -> None:
    for path in ("infra/apache/parity.conf", "infra/apache/pubg-insight.conf"):
        text = _read(path)
        assert re.search(r"(?m)^ServerTokens\s+Prod\s*$", text)
        assert re.search(r"(?m)^ServerSignature\s+Off\s*$", text)


def test_web_and_backend_runtime_stages_are_non_root() -> None:
    for path in ("apps/web/Dockerfile", "backend/Dockerfile"):
        runtime = _runtime_stage(_read(path))
        users = re.findall(r"(?m)^USER\s+(\S+)\s*$", runtime)
        assert users, f"{path} runtime stage must declare a non-root USER"
        assert users[-1].lower() not in {"root", "0", "0:0"}


def test_web_and_backend_runtime_images_are_bound_to_git_revision() -> None:
    for path in ("apps/web/Dockerfile", "backend/Dockerfile"):
        runtime = _runtime_stage(_read(path))
        assert re.search(r"(?m)^ARG VCS_REF\s*$", runtime), f"{path} runtime stage must accept VCS_REF"
        assert re.search(
            r"(?m)^LABEL org\.opencontainers\.image\.revision=\$VCS_REF\s*$",
            runtime,
        ), f"{path} runtime stage must expose the exact VCS_REF as OCI revision metadata"


def test_parity_and_production_app_services_drop_privileges() -> None:
    for path in ("infra/compose.parity.yaml", "infra/compose.production.yaml"):
        text = _read(path)
        for service in ("web", "api", "worker", "worker-metered"):
            block = _service_block(text, service)
            assert "no-new-privileges:true" in block
            assert re.search(r"(?ms)cap_drop:\s*\n\s*-\s*ALL\s*$", block)


def test_production_runtime_config_requires_secrets_without_defaults() -> None:
    text = _read("infra/compose.production.yaml")
    assert "BETTER_AUTH_SECRET: ${BETTER_AUTH_SECRET:?BETTER_AUTH_SECRET is required}" in text
    assert "DATABASE_URL: ${DATABASE_URL:?DATABASE_URL is required}" in text
    assert "REDIS_URL: ${REDIS_URL:?REDIS_URL is required}" in text
    assert "test-secret" not in text
    assert "change-me-local-only" not in text
    assert "-----BEGIN PRIVATE KEY-----" not in text


def test_production_services_use_frozen_loopback_ports_and_private_dependencies() -> None:
    text = _read("infra/compose.production.yaml")
    web = _service_block(text, "web")
    api = _service_block(text, "api")
    assert '"127.0.0.1:${WEB_PORT:-15000}:3000"' in web
    assert '"127.0.0.1:${API_PORT:-15001}:8000"' in api
    for service in ("postgres", "redis", "worker", "worker-metered"):
        assert "ports:" not in _service_block(text, service)


def test_production_api_receives_auth_verification_boundary() -> None:
    api = _service_block(_read("infra/compose.production.yaml"), "api")
    assert "BETTER_AUTH_JWKS_URL: http://web:3000/api/auth/jwks" in api
    assert (
        "BETTER_AUTH_JWT_ISSUER: ${BETTER_AUTH_JWT_ISSUER:?BETTER_AUTH_JWT_ISSUER is required}"
        in api
    )
    assert (
        "BETTER_AUTH_JWT_AUDIENCE: ${BETTER_AUTH_JWT_AUDIENCE:?BETTER_AUTH_JWT_AUDIENCE is required}"
        in api
    )


def test_production_services_enforce_frozen_memory_budgets() -> None:
    text = _read("infra/compose.production.yaml")
    expected = {
        "postgres": "1024m",
        "redis": "256m",
        # raised from 384m (2026-11-02): link-preview rendering (Satori/resvg wasm) needs ~330 MB on top of the server
        "web": "1536m",
        # Approved production baseline since 3d0d7bb (2026-11-03), docs/ENVIRONMENT.md.
        "api": "1024m",
        # raised from 512m (2026-09-29): production OOM kills while parsing large telemetry
        "worker": "2048m",
        "worker-metered": "2048m",
    }
    for service, memory in expected.items():
        block = _service_block(text, service)
        assert re.search(rf"(?m)^    mem_limit:\s*{re.escape(memory)}\s*$", block), (
            f"{service} must enforce mem_limit={memory}"
        )


def test_production_mailpit_remains_disabled() -> None:
    mailpit = _service_block(_read("infra/compose.production.yaml"), "mailpit")
    assert 'profiles: ["never-production"]' in mailpit


def test_production_web_receives_oauth_provider_credentials_by_reference_only() -> None:
    web = _service_block(_read("infra/compose.production.yaml"), "web")
    for name in (
        "GOOGLE_CLIENT_ID",
        "GOOGLE_CLIENT_SECRET",
        "DISCORD_CLIENT_ID",
        "DISCORD_CLIENT_SECRET",
        "KAKAO_CLIENT_ID",
        "KAKAO_CLIENT_SECRET",
    ):
        assert name + ": ${" + name + ":?" + name + " is required}" in web


def test_production_web_receives_kakao_prerequisite_flags_by_reference_only() -> None:
    web = _service_block(_read("infra/compose.production.yaml"), "web")
    for name in (
        "KAKAO_ENABLED",
        "KAKAO_BIZ_APP_VERIFIED",
        "KAKAO_EMAIL_SCOPE_APPROVED",
        "KAKAO_LOGIN_ENABLED_CONFIRMED",
        "KAKAO_REDIRECT_URI_CONFIRMED",
        "KAKAO_PRIVACY_REQUIREMENTS_CONFIRMED",
    ):
        assert name + ": ${" + name + ":?" + name + " is required}" in web


def test_production_web_receives_resend_configuration_by_reference_only() -> None:
    web = _service_block(_read("infra/compose.production.yaml"), "web")
    for name in ("RESEND_API_KEY", "RESEND_FROM"):
        assert name + ": ${" + name + ":?" + name + " is required}" in web


def test_production_web_receives_turnstile_secret_by_reference_only() -> None:
    web = _service_block(_read("infra/compose.production.yaml"), "web")
    name = "TURNSTILE_SECRET_KEY"
    assert name + ": ${" + name + ":?" + name + " is required}" in web
    assert "NEXT_PUBLIC_TURNSTILE_SITE_KEY" not in web


def test_web_dockerfile_exposes_only_public_client_configuration_at_build_time() -> None:
    dockerfile = _read("apps/web/Dockerfile")
    assert "ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY" in dockerfile
    assert "ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY" in dockerfile
    assert "ARG NEXT_PUBLIC_KAKAO_ENABLED=false" in dockerfile
    assert "ENV NEXT_PUBLIC_KAKAO_ENABLED=$NEXT_PUBLIC_KAKAO_ENABLED" in dockerfile
    assert "TURNSTILE_SECRET_KEY" not in dockerfile
    assert "KAKAO_CLIENT_ID" not in dockerfile
    assert "KAKAO_CLIENT_SECRET" not in dockerfile


def test_apache_csp_allows_cloudflare_turnstile_on_script_connect_and_frame_only() -> None:
    apache = _read("infra/apache/pubg-insight.conf")
    csp_line = next(line for line in apache.splitlines() if "Content-Security-Policy" in line)
    assert f"script-src 'self' 'unsafe-inline' {TURNSTILE_ORIGIN}" in csp_line
    assert f"connect-src 'self' {TURNSTILE_ORIGIN}" in csp_line
    assert f"frame-src {TURNSTILE_ORIGIN}" in csp_line


def test_production_apache_owns_canonical_root_www_and_frozen_loopback_routes() -> None:
    apache = _read("infra/apache/pubg-insight.conf")

    assert "ServerName pubginsight.com" in apache
    assert "ServerAlias www.pubginsight.com" in apache
    assert "ServerName www.pubginsight.com" in apache

    assert "http://127.0.0.1:15000/api/auth/" in apache
    assert "http://127.0.0.1:15001/api/v1/" in apache
    assert "http://127.0.0.1:15001/health/" in apache
    assert "http://127.0.0.1:15000/" in apache

    health_proxy_index = apache.index(
        "ProxyPass        /health/ http://127.0.0.1:15001/health/"
    )
    web_catchall_index = apache.index("ProxyPass        / http://127.0.0.1:15000/")
    assert health_proxy_index < web_catchall_index
    assert "127.0.0.1:3000" not in apache
    assert "127.0.0.1:8000" not in apache

    assert "RequestHeader unset X-Real-IP" in apache
    assert 'RequestHeader set X-Real-IP "expr=%{REMOTE_ADDR}"' in apache


def test_production_apache_separates_http_https_and_canonical_redirects() -> None:
    apache = _read("infra/apache/pubg-insight.conf")

    assert apache.count("<VirtualHost *:80>") == 1
    assert apache.count("<VirtualHost *:443>") == 2
    assert (
        "Alias /.well-known/acme-challenge/ "
        "/var/www/pubginsight-acme/.well-known/acme-challenge/"
    ) in apache
    assert r"RewriteCond %{REQUEST_URI} !^/\.well-known/acme-challenge/" in apache
    assert "https://pubginsight.com%{REQUEST_URI}" in apache
    assert "SSLCertificateFile /etc/letsencrypt/live/pubginsight.com/fullchain.pem" in apache
    assert "SSLCertificateKeyFile /etc/letsencrypt/live/pubginsight.com/privkey.pem" in apache
