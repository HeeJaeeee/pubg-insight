# PUBG Insight Product Requirements

**Status:** Phase 0 frozen product baseline
**Date:** 2026-09-08 KST

## Current implementation supplement — 2026-11-05

The numbered requirements below remain the frozen product baseline, including the whole-product acceptance rule. Their phase dates are historical, not current implementation or release status. See [CURRENT_STATUS.md](CURRENT_STATUS.md) for current release/verification limits and [CHANGELOG.md](CHANGELOG.md) for the available recovered commit history.

The current Armory UI is served at the site root (`apps/web/src/app/[locale]/(armory)`), not a `/v2` prefix. Korean is the default unprefixed locale; English uses `/en`. Old `/v2/*` and `/en/v2/*` links redirect temporarily (307) to the corresponding root routes (`3b970f1`).

| Surface | Implemented behavior / source |
|---|---|
| Home `/` | Player search, favorites/recent/default-player utilities, ranking/compare entry, notice/patch/weapon-alert strips, linked map strip, manual replay → parts → map-analysis preview carousel (`v2/scenes/home`, `bacc1ab`, `109a42f`, `fcbe080`) |
| Player and nested match pages | Season/ranked/lifetime, recent and stored per-mode history, weapon/attachment analysis and saved recipes in detail mode, combat map/feed, mastery, 2D replay/follow/pan/zoom, manual refresh with real progress/ETA (`v2/scenes/player`, `detail`, `combat`, `loadout`; `868aee5`, `38f1e95`, `c1b7070`) |
| `/leaderboards`, `/compare` | Regional ranked board, player comparison and selected-weapon comparison; Korean navigation calls the board 랭킹 (`113faea`, `d6289a8`) |
| `/maps/{slug}`, `/weapons` | Collected-match landing/death distributions and top weapons; all-map weapon ranking by AR/SMG/SR/DMR/SG, with explicit sample limitations (`64e0894`, `737a756`) |
| `/patch-notes`, `/notices` | Official patch changes extracted by fixed rules, per-weapon changes, English stat dictionary, administrator review; notices and administrator CRUD (`7205b2e`, `d7bce49`, `d371351`, `eb0cbf2`, `39974a1`) |
| Account/member flows | Favorites, history, default player, saved comparison recipes, automatic match archive, rank-history graph, weapon patch alerts, devices/security/connections/export/delete; role + 2FA administrator surfaces (`af90a8c`, `2e2b2af`) |
| Share and onboarding | Parts/map/compare/match OG cards and share actions; visible member actions lead guests to login; first-visit player/match tour, Account replay, and outside-target click blocking (`5a47ebd`–`2d94225`, `3167be8`, `6cdba67`, `3c7cfbb`) |

Current theme selection is per browser through `localStorage["v2-theme"]`: unset means dark; choosing `system` follows the OS; the toggle cycles dark → light → system (`b916484`). The account preference API separately retains its theme field. Korean product text uses NanumSquare Neo; Latin UI uses Pretendard and Latin display/numerals use Barlow Condensed (ADR 0007). These features and selected release checks do not assert a fresh P31 whole-product certification; authenticated and physical-device verification limits remain explicit.

Official imagery remains the default rule in §5. Existing bounded provenance exceptions are the transparent Emergency Cover Flare from namu.wiki (`1e4da12`) and Crystal/Survivor insignias from pubg.op.gg (`35778b2`), stored locally with source URLs/hashes in `apps/web/src/v2/assets/news-art.generated.json`. They are community-sourced, not official-source assets; this is not authorization to import other unofficial art. See [ART_DIRECTION.md](design/v2/ART_DIRECTION.md) for the dated exception record.

## 1. Product goal
PUBG Insight is a PUBG detailed record, weapon, attachment, and match analytics web service. It converts PUBG Game Data Service responses and match telemetry into understandable player-centric analysis without presenting recent-sample statistics as population-wide truth.

The product must prioritize UI/UX quality first, then interaction/motion, then data correctness, security/operability, maintainability, and implementation speed.

## 2. Approved core product scope
### Public / unauthenticated
- Search by PUBG platform and nickname.
- Player summary.
- Season, Ranked, and Lifetime summary where the upstream API supports them.
- Recent-match collection, with the primary analysis window bounded to the most recent 32 matches.
- Match detail.
- Weapon analysis including at minimum usage-match count, usage rate, kills, damage, and placement-oriented performance.
- Attachment analysis including usage rate and placement-oriented performance where the telemetry evidence is sufficient.
- Recent-match distribution and performance-change visualization.
- Partial/cached/stale states while telemetry ingestion is incomplete or upstream is unavailable.

### Account / persistence
Account capability is an approved product requirement and is not optional scope:
- Email/password signup and signin.
- Email verification and password reset.
- Google OAuth.
- Discord OAuth.
- Kakao OAuth only after Biz App and required email-scope conditions are confirmed.
- Explicit social account linking only; implicit same-email linking disabled.
- Session list and revoke.
- Optional TOTP 2FA for normal users.
- Mandatory TOTP 2FA for admins.
- Backup codes.
- Account deletion flow.
- User/admin management with user and admin roles; no impersonation.
- Persisted recent searches, favorites, default PUBG player, user settings, theme setting, and saved analysis/comparison where implemented by the relevant feature phase.

Authentication implementation begins in Phase 3. Phase 0 freezes the contract only.

## 3. Security baseline
- Better Auth owns web authentication and account-management behavior.
- Cloudflare Turnstile is risk-triggered, not forced on every normal login.
- HIBP Pwned Passwords k-anonymity check with local compromised-password fallback behavior.
- Redis-backed abuse/rate-limit protection.
- Password minimum 15 characters for single-factor password use; passphrases, Unicode, spaces, paste, autofill, and password managers remain supported.
- PostgreSQL schemas are separated: `auth` for Better Auth and `app` for FastAPI/Alembic.
- FastAPI authenticates product requests using short-lived Better Auth JWTs verified through JWKS; it does not read or rewrite Better Auth auth tables.

## 4. UX product model
There are two deliberately separate information-density layers.

### Primary Experience
- Low information density.
- Strong PUBG visual anchor.
- Clear player/match/weapon/attachment object hierarchy.
- Meaningful interaction and motion that explains state/object continuity.
- Directly visible controls for meaningful mode changes; do not hide primary choices behind count-only disclosure such as "other modes N".
- Developer/operational vocabulary, raw season/item/match IDs, parser/metric versions, cache state names, and raw error codes are not normal user-facing copy.
- Secondary analysis context is progressive disclosure: default views lead with player value, and at most one clearly labeled detail disclosure exposes methodology/context when needed.
- No generic AI-dashboard appearance.

### Dense Statistics Layer
- Compact, high-density tables/charts for users who explicitly request deeper inspection.
- Analytical depth remains available, but provenance/debug context is not a permanent wall of labels.
- Analysis window, usable match count, freshness, and relevant methodology appear behind a single user-facing "분석 기준" disclosure.
- Internal parser/metric versions and raw identifiers remain implementation data, not product copy.

## 5. Visual requirements
- Bespoke analytical UI rather than generic SaaS cards and dashboards.
- Official PUBG assets only for PUBG subject imagery; no AI-generated replacement imagery.
- Official rich PUBG weapon renders are preferred whenever the current official catalog publishes one; silhouette/legacy imagery is only a fallback for items without a verified rich render.
- All local official imagery preserves source aspect ratio; no generated/fake replacement imagery is allowed.
- Canonical viewports: 390, 1024, 1440.
- Dark and Light are independently verified.
- Motion is part of interaction architecture, not optional post-polish.
- Reduced-motion behavior must preserve function and information.

## 6. Data interpretation constraints
- Raw PUBG API/Telemetry payloads are never a UI contract.
- Raw telemetry is normalized into internal domain models before aggregation.
- Recent 32-match statistics are sample statistics and must not be described as representative of the entire PUBG population.
- Unknown item IDs must not fail ingestion; preserve the raw ID internally for mapping/diagnostics, but normal user UI uses a human fallback such as "알 수 없는 무기/파츠" rather than exposing the raw ID or the literal label UNKNOWN.
- Do not store full raw telemetry indefinitely as the product database model. Store normalized/derived data required for product behavior and deterministic representative fixtures in the repository.

## 7. Deployment and environment
Final stack:
- Web: Next.js + React + TypeScript + Better Auth + TanStack Query + Astryx + Motion.
- Backend: FastAPI + Pydantic + SQLAlchemy + Alembic.
- Data/jobs: PostgreSQL + Redis + RQ.
- Environment: Docker Compose, OCI Compute single VM, Apache2 reverse proxy.

Before OCI deployment, Local Fast and Local Parity must exercise the same application code, PostgreSQL major, Redis major, migrations, and production container build paths used by production.

## 8. Phase 0 reconciliation decisions
The latest user-approved requirements supersede older draft contradictions:
- Authentication/account management is in approved product scope. Older draft language that excluded auth from the product baseline is obsolete.
- Apache2 is the production reverse proxy. Older Caddy deployment drafts are obsolete.
- Auth implementation remains scheduled for Phase 3; this does not make auth optional.
- TypeScript follows the Execution Protocol compatibility gate. TypeScript 6 is preferred only if install/build-compatible; the only pre-approved fallback is stable TypeScript 5.9 with the decision recorded in `docs/DEPENDENCY_BASELINE.md` and an ADR if needed.

## 9. Explicit non-goals for bootstrap
Phase 0 does not implement product screens, auth flows, PUBG live ingestion, production secrets, production OAuth credentials, or OCI deployment. It creates and verifies the frozen contracts and deterministic execution structure required before those phases begin.

## 10. Whole-product completion and terminal acceptance rule

The original product scope in this document remains the final product baseline even when later phase-scoped tasks are marked DONE.

A historical phase completion proves only that phase's accepted contract at that time. It does not prove that the capability is still reachable, visually coherent, integrated, or complete in the current build.

Whole-product completeness is governed by:

- `docs/PRODUCT_COMPLETENESS_RECOVERY.md`;
- `docs/quality/PRODUCT_COMPLETENESS_MATRIX.md`.

The required recovery sequence is P22 through P31.

Key closure rules:

- P22 must audit every frozen product requirement and current user-facing surface.
- P23–P28 repair all evidence-backed gaps.
- P29 must make every completeness-matrix row `COMPLETE` in the development/Local Parity candidate.
- P30 may deploy that candidate but may not call the product final or terminal.
- P31 must rerun the full P29 matrix against the live production origin.
- only P31 may declare PUBG Insight `FINAL / PRODUCT-COMPLETE / TERMINAL`.

Deployment health, backup/rollback success, security gates, selected responsive/browser checks, or a subset of routes are necessary evidence but can never substitute for the whole-product matrix.

A required capability that exists only in backend/API code without an accepted user-facing flow is not a COMPLETE product requirement.
