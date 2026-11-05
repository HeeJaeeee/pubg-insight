# PUBG Insight Security QA

**Status:** Phase 12 production-release security acceptance baseline (2026-09-20 KST)

2026-11-05 reconciliation: the requirements below remain the security acceptance boundary; dated phase acceptance does not certify today's artifacts or a fresh vulnerability scan. See [current status](../CURRENT_STATUS.md) and [available history](../CHANGELOG.md) for later dependency releases, live identity and verification limits.

Applicable security gates include:
- server-only PUBG API key and other secrets
- no client secret exposure
- validated PUBG platform/nickname input
- telemetry/upstream host allowlist and redirect revalidation
- Better Auth rate limiting plus Redis-backed abuse controls
- risk-based Turnstile integration
- HIBP compromised-password check with defined outage behavior
- private PostgreSQL/Redis network boundary
- explicit trusted proxy/origin behavior
- session and JWKS/JWT validation
- admin TOTP requirement
- social account linking/unlinking policy tests
- account deletion tests
- structured audit/security logging without sensitive values
- dependency, image, configuration, and secret scans
- backup/restore evidence before release requirements that need it

## Phase 4 PUBG data-foundation security checks

Phase 4 data ingestion additionally requires:
- `PUBG_API_KEY` only in the server-side Authorization header; never URL/query/log/evidence/client bundle/fixture output;
- exact platform allowlist and bounded control-character-free player names;
- automatic redirect following disabled with every API/telemetry redirect destination revalidated;
- HTTPS telemetry host allowlist and bounded response sizes;
- no hidden client retry loop; RQ is the only bounded retry owner;
- Redis ingestion/rate-limit namespaces remain separate from auth/abuse namespaces;
- PostgreSQL writes remain in schema `app`; Better Auth schema `auth` remains untouched;
- full raw PUBG/telemetry payloads are not persisted as the product database model;
- deterministic match/evidence identity prevents duplicate ingestion from multiplying data;
- deterministic Phase 4 acceptance does not require a live PUBG key/network.

`verify-data` and `verify-ingestion` are security-relevant required gates because they enforce these data-boundary and runtime invariants; their checks may not be weakened or replaced by live-smoke success.

Security controls must not be bypassed to obtain test GREEN. Production test adapters or bypass configuration are release-gate failures.

## Phase 9 release security gate
`release-check` is fail-closed and accepts explicit backup/restore and rollback proof paths. It aggregates the frozen security/security-ops checks with contract, auth-schema, data, observability, capacity, rollback, and Local Parity verification rather than creating new security policy.

The gate must expose missing scanner/image/proof/runtime prerequisites as failures. It must not install Trivy or dependencies, start/rebuild Docker, perform active-database restore/migration/reset, weaken HIGH/CRITICAL scan policy or capacity budgets, fetch production secrets, or call live PUBG/public services to obtain GREEN.

## Phase 10 production security acceptance
The accepted production boundary additionally requires:
- Apache-only public ingress on 80/443 with Web/API loopback-only and PostgreSQL/Redis/worker private;
- valid canonical TLS, bounded HSTS, restrictive CSP/Permissions-Policy, nosniff, frame denial, and canonical root/www redirects;
- exact Git-SHA runtime-image identity with HIGH/CRITICAL Trivy findings either absent or matched only by exact reviewed immutable fingerprints;
- Google/Discord OAuth, Resend, PUBG upstream, and Turnstile production smoke without recording credentials, tokens, cookies, recipient addresses, or provider response bodies;
- real OCI PostgreSQL backup upload, checksum/sidecar verification, isolated restore, row/schema/Alembic equality, active-state preservation, and enabled backup timers;
- real Git-SHA rollback proof that switches only Web/API/worker, preserves PostgreSQL/Redis volumes, and forbids schema/data rollback;
- Phase 10 evidence secret/PII review before terminal handoff.

## Phase 11 final security acceptance
Phase 11 reruns security against the **accepted production candidate identity**, not an arbitrary local `:dev` rebuild.

Required final checks include:
- `verify-auth-schema`, `verify-auth`, and `verify-security` fresh deterministic GREEN;
- `verify-security-ops` with `PUBG_INSIGHT_IMAGE_TAG` explicitly set to the accepted candidate Git SHA, preserving fail-closed Trivy and exact reviewed immutable-fingerprint policy;
- final repository/evidence/handoff scan for credentials, private keys, bearer/session tokens, cookies, recipient addresses, and real-user PII;
- fresh public TLS validation with normal certificate verification, canonical root/www redirects, CSP, bounded HSTS, nosniff, frame denial, referrer policy, and restrictive Permissions-Policy;
- read-only production verification of exact live image IDs and authoritative volume/database state where recovery acceptance requires it.

Production read access does not authorize production mutation. SSH full mode may be used only with explicit user authorization and must not be treated as permission to deploy, restore, reseed, truncate, downgrade, replace volumes, or print secrets. Phase 11 production diagnosis defaults to status/inspect/SELECT/public-GET operations.

A current checkout correction that has not been released must not be confused with the live accepted production artifact. Security conclusions about production use the live immutable image IDs; source conclusions use the current checkout and its deterministic gates.

## Phase 12 release security acceptance

Phase 12 promotes an exact Git-SHA candidate and keeps production ARM64 identity separate from native amd64 Local Parity validation identity.

Required additions are:
- bind Trivy review to the exact ARM64 production Web/Backend artifact IDs and fail on any CVE/package/version/severity/status/secret drift;
- run Local Parity/capacity on same-source native amd64 images without substituting them as production artifacts;
- set `PUBG_INSIGHT_IMAGE_TAG` to the ARM64 production tag when running aggregate security/release gates and pass the separate native parity tag through `--parity-image-tag`;
- provide `NEXT_PUBLIC_TURNSTILE_SITE_KEY` explicitly when building the Web production image and verify the compiled Turnstile client bundle contains a non-empty public site key before activation;
- never record `TURNSTILE_SECRET_KEY`, OAuth client secrets, Resend credentials, PUBG API keys, cookies, tokens, or real-user PII while performing provider/runtime presence checks;
- preserve PostgreSQL/Redis container and named-volume identity during application-only deployment and rollback drills.
