# PUBG Insight Dependency Baseline

**Status:** Repository dependency baseline reconciled 2026-11-05; historical compatibility results retain their original scope
**Probe date:** 2026-09-08 KST

The pins below originate in Phase 0 and subsequent approved changes. Current manifests and lockfiles are authoritative; the dated install/build results below are historical evidence, not a fresh install certification. See [current status](CURRENT_STATUS.md) and [available history](CHANGELOG.md).

## Toolchain
- Node.js: `24.14.0`
- pnpm: `10.18.0`
- Corepack: `0.34.6`
- Python: `3.13.15`
- uv: `0.10.9`
- Git: `2.53.0.windows.1`
- Docker CLI: `29.7.2`
- Docker Compose: `5.5.1`
- Docker Linux daemon: `29.7.2`, responding on `desktop-linux`; fresh 2026-09-09 continuation probe confirms Linux/WSL2 runtime readiness.

`.node-version` and `.python-version` must match the Node/Python pins above. The September host probe found a stale WinGet Node 24.13.1 `pnpm` shim and verified `corepack pnpm` under Node 24.14.0. That machine inventory is historical: the November font acceptance recorded host Node 24.19, while both Dockerfile stages still pin 24.14.0. Verify the actual host pairing before a local gate; do not infer it from the pins or the old probe.

The 2026-11-05 documentation audit's fresh `doctor` returned 9 passing/5 failing checks: host Node 24.19 versus 24.14.0, uv 0.12.23 versus 0.10.9, pnpm 10.18.0 running under that host Node, Docker CLI 29.8.1 with no available Linux daemon, and the raw-CRLF frozen-protocol hash mismatch. These are current host limitations; the doctor runtime/protocol checks, dependency declarations and frozen pins were not changed to make those failures pass.

## Frontend/runtime pins
- `next`: `16.4.1` (security update 2026-10-31, was 16.3.4)
- `react`: `19.2.0`
- `react-dom`: `19.2.0`
- `typescript`: `5.9.3` — protocol-approved fallback; see ADR 0001
- `better-auth`: `1.7.3`
- `pg`: `8.23.0`
- `@tanstack/react-query`: `5.102.8`
- `motion`: `13.2.0`
- `@astryxdesign/core`: `0.5.2`
- `@astryxdesign/theme-neutral`: `0.5.2`
- `@astryxdesign/cli`: `0.5.2`
- `@stylexjs/stylex`: `0.19.0`
- `storybook`: `10.5.10`
- `@storybook/nextjs-vite`: `10.5.10`
- `vite-plugin-storybook-nextjs`: `3.3.1` via workspace override (prevents the 3.3.2 prerelease `@next/env` transitive)
- `@playwright/test`: `1.63.0`
- `vitest`: `4.1.11`
- `openapi-typescript`: `7.13.0`
- `openapi-fetch`: `0.17.0`
- `eslint`: `10.10.0`
- `prettier`: `3.9.6`
- `stylelint`: `17.15.0`
- `@types/node`: `24.13.3`
- `@types/react`: `19.2.18`
- `@types/react-dom`: `19.2.7`

## Backend/runtime pins
- `fastapi`: `0.141.1`
- `pydantic`: `2.13.5`
- `sqlalchemy`: `2.0.52`
- `alembic`: `1.19.2`
- `httpx`: `0.28.1`
- `rq`: `2.12.0`
- `uvicorn`: `0.52.4`
- `psycopg[binary]`: `3.3.6` (already present in the recovered 2026-10-06 baseline)
- `redis` (Python client): `8.1.0`
- `pytest`: `9.1.1`
- `ruff`: `0.16.6`
- `mypy`: `2.3.1`
- `hatchling`: `1.32.0`

## Data/infra pins
- PostgreSQL: `18.6`
- Redis Open Source: `8.10.1`
- Apache HTTP Server production family: `2.4`; current Phase 0 external review observed `2.4.68` as the current stable upstream release, but OCI host pinning is deferred until deployment inventory.
- Mailpit local-only candidate: `1.30.6`; must remain local/private and must not be exposed publicly.

## Dev-only test dependencies (Phase 2 addition, user-approved 2026-09-10)
- `jsdom`: `26.1.0` — vitest DOM environment required for accessible-primitive behavior tests (keyboard/focus/label/disabled semantics). Production bundles are unaffected.
- `@testing-library/react`: `16.3.0`, `@testing-library/user-event`: `14.6.7` — DOM-level accessibility testing. (dom/user-event already existed as transitive deps; pinned as direct devDependencies.)
- Rationale: the Phase 2 contract requires executable primitive accessibility tests; no DOM environment existed in the frozen graph. The user/orchestrator explicitly approved this dev-only dependency relaxation; runtime dependency pins remain unchanged.

## Verified compatibility facts
- Phase 3 approved dependency delta materialized 2026-09-12 KST without other dependency drift:
  - frontend runtime: `@better-auth/redis-storage@1.7.3`, `ioredis@5.11.1`, `nodemailer@10.0.7`;
  - frontend dev: `auth@1.7.3` (Better Auth CLI identity; binaries `auth`/`better-auth`);
  - backend runtime: `PyJWT[crypto]==2.14.0` (security update 2026-10-31, was 2.13.0);
  - historical Phase 3 `pnpm-lock.yaml` SHA-256: `20ee76278ce48d575951ec14a46849625f0f7b36d1d944b50bdb108e42b2b8ac`;
  - historical Phase 3 `backend/uv.lock` SHA-256: `d86fe9dae0d2b9082c02136dd049fd9afb1a1ecf2a79a0374ebb7cf18df18f22`.
- Historical Phase 3 delta compatibility gates passed: frozen pnpm/uv installs, frontend typecheck/build, backend pytest/Ruff/strict-mypy, and Better Auth CLI help.
- Next.js 16.4.1 declares Node `>=20.9.0`; local Node 24.14.0 satisfies it.
- Next.js 16.4.1 accepts React 19.
- Better Auth 1.7.3 declares Next `^14 || ^15 || ^16`, React `^18 || ^19`, and optional Vitest peer `^2 || ^3 || ^4`; Phase 0 therefore pins Vitest 4.1.11 rather than incompatible Vitest 5.
- Astryx `@astryxdesign/core@0.5.2` requires React/ReactDOM `>=19.0.0` and StyleX `^0.19.0`.
- Motion 13.2.0 accepts React/ReactDOM 18 or 19.
- Storybook Next.js Vite 10.5.10 accepts Next 16 and React 19. Its dependency range `vite-plugin-storybook-nextjs@^3.3.0` would otherwise resolve to 3.3.2, which depends on prerelease `@next/env@16.3.0-preview.5`; the workspace therefore overrides that transitive to stable-compatible 3.3.1, whose `@next/env` dependency is stable 16.0.0.
- Playwright 1.63.0 accepts Node >=20.
- Node type definitions are pinned to the Node 24 line (`@types/node@24.13.3`) instead of a newer runtime-major type surface.
- Python registry probes confirmed the backend versions above are available.

## TypeScript 6 compatibility result
The initial protocol candidate specified TypeScript 6.0 stable, with stable TypeScript 5.9 as the only pre-approved fallback if the Phase 0 compatibility gate failed.

Fresh registry probe:

```text
pnpm view typescript@6.0.0 version engines --json
-> npm E404 / No match found for version 6.0.0
```

Because the requested package cannot be installed, the install/build compatibility gate fails before compilation. The baseline therefore follows the pre-approved fallback and pins `typescript@5.9.3`. See `docs/adr/0001-typescript-5-9-fallback.md`.

## Astryx package identity correction
The protocol uses the product name "Astryx 0.5.2". The actual package identity is scoped:

- correct: `@astryxdesign/core@0.5.2`
- incorrect/unrelated lookup: `astryx@0.5.2`

The approved Astryx stack also requires the matching theme and StyleX peer dependency listed above.

## Current lockfile identity (2026-11-05)

The checked-in files and current worktree bytes agree at these SHA-256 values (last changed by security update `dc87060`):

- `pnpm-lock.yaml`: `30508ac1888d0663f35ae495c3aef9eb61fe87c6fb6bf1ecf3a122bf56e73dfa`.
- `backend/uv.lock`: `c4094ab35bd05218d61fcb45f88a94228fbce5d597cdac32fe27e590feae44ec`.

This identity check does not claim that a frozen install ran during the documentation audit.

## Historical Phase 0 lockfile gate
The dependency lock/install gate was GREEN on 2026-09-09 KST:
- `pnpm-lock.yaml` is canonical at SHA-256 `ef6d479cb498297e4b84350f7cc9fed1055939d3c086bb0745f59944eef8d4db` and `corepack pnpm install --frozen-lockfile` succeeds.
- `backend/uv.lock` is canonical at SHA-256 `b927cbf864c01afbdede34bb02c4e12ef4c8872d96dbb3914f881552e9472630` and `uv sync --locked` succeeds with 42 packages.
- frontend `tsc --noEmit` and Next production build pass from the locked graph.
- backend pytest, Ruff, and strict mypy pass from the locked graph.

At that September checkpoint, Phase 0 was PARTIAL pending Docker-backed Local Fast and Parity verification; its continuation probe passed all 14 doctor checks and confirmed Docker Linux daemon 29.7.2 on WSL2. This is not the current ledger pointer. No `latest`, canary, prerelease, or floating production tag may be substituted to bypass any gate.

## Existing localization and tooling additions

Both root and Web manifests declare runtime `next-intl` as `^4.14.8` (locked to `4.14.8`) and dev-only `ts-morph` as `^28.0.0` (locked to `28.0.0`). These ranges already exist in the recovered checkout; this audit neither converts them to exact declarations nor upgrades them. The lockfile remains required for reproducible installation.

## Frontend v2 track additions (ADR 0003, branch `redesign/frontend-v2`)

| Package | Version | Scope | Reason |
|---|---|---|---|
| `gsap` | 3.15.0 (exact) | apps/web dependency | v2 choreography (entrance, number roll, object swap, light sweep). 100% free license since Webflow acquisition; imported only under `apps/web/src/motion/` |
| `@gsap/react` | 2.1.2 (exact) | apps/web dependency | `useGSAP` scoped cleanup for React 19 |

Vendored fonts (not npm): Pretendard 1.3.9 variable dynamic subset (`apps/web/public/fonts/pretendard/`, SIL OFL 1.1) and Barlow Condensed 500/600/700 latin (`apps/web/src/v2/fonts/`, SIL OFL 1.1, via fontsource 5.2.5 files).

## Security update 2026-10-31

Trivy 0.76.1 (`--ignore-unfixed`, HIGH/CRITICAL) on the live images flagged advisories published after the 2026-09-27 review:
- PyJWT 2.13.0 → 2.14.0 (direct).
- certifi → 2026.10.23 (lock, via httpx).
- next 16.3.4 → 16.4.1.
- sharp 0.35.4 → 0.35.5 (lock).
- The runtime backend image no longer keeps the base image's own `pip`. Its vendored certifi, msgpack and urllib3 were the remaining findings, and the app runs only from `/app/.venv`.
- Lock side effect: dev-only `rolldown` under `vite` re-resolved 1.2.7 → 1.2.16. It is test and Storybook tooling and is not in the runtime image.

## Typography selection 2026-11-05 (ADR 0007)

Active Korean product-screen font: official NAVER NanumSquare Neo static WOFF2 Light/Regular/Bold/ExtraBold/Heavy under `apps/web/src/v2/fonts/nanum-square-neo/`, with NAVER copyright and SIL OFL 1.1. No npm/pip dependency change. Pretendard remains active for Latin UI/body; Barlow Condensed remains active for Latin display/numerals. Neo is limited to Korean unicode ranges. Separate OG TTFs remain active.

## Approved pin metadata reconciliation (2026-11-05)

`dc87060` already changed Next to16.4.1 in the manifest and lock; `tools/projectctl.py` structural checks still expected16.3.4. This audit corrected only that exact expected value to16.4.1. The equality check remains strict: injected16.3.4 and unrelated React19.2.1 drift both fail. No dependency was upgraded and no doctor failure or gate policy was waived.
