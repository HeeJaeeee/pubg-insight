# Frontend v2 ("Armory") — Progress

## Current reading — 2026-11-05

This is a chronological record of the original Armory rounds. Its old E: worktree, `/v2` links, IN REVIEW states, “not deployed” findings and prospective feature slots describe the round where they were written. They are not the current task or release status. The recovered checkout is now `main`; durable continuation is `.agent`, and current release/limits are [CURRENT_STATUS.md](../../CURRENT_STATUS.md). [CHANGELOG.md](../../CHANGELOG.md) covers all available recovered history, without claiming the older original hashes are present locally.

Current source-backed changes since the original rounds:

- Root route swap (`3b970f1`, 2026-10-08): `/players`, nested matches, `/compare`, `/leaderboards`, auth/account/admin/legal routes; `/v2/*` and `/en/v2/*` are 307 compatibility redirects. Match fields and ranked tier fixes are included in the recovered implementation; old Task 8/Findings “not deployed” labels below are historical, not a release request.
- Home preview now has replay, parts and map analysis, with no automatic carousel rotation; replay supports follow/zoom/drag, and map tiles navigate to map density pages (`bacc1ab`, `109a42f`, `64e0894`, `fcbe080`). The old dialog/auto-M416-demo descriptions below are superseded.
- Spatial replay parser is v3, distinct from frozen weapon parser/metrics `1.0.0`; old v2 rows remain servable with bounded reparsing (`38f1e95`, `c1b7070`). See [DATA_DEFINITIONS.md](../../DATA_DEFINITIONS.md) for evidence/window/cadence limits.
- Weapon/attachment comparison recipes have save/apply in detail mode (`868aee5`). Member archive, rank history, patch alerts, patch-note extraction/review and per-weapon display, map analysis, share cards, and all-map weapon ranking were added later (`af90a8c`, `d7bce49`, `eb0cbf2`, `64e0894`, `5a47ebd`–`2d94225`, `737a756`).
- Light theme is implemented; unset preference is dark, `system` is explicit. Korean uses NanumSquare Neo; Latin retains Pretendard/Barlow. Public-route typography checks do not close the existing authenticated/physical-device light-mode verification limits.
- Tutorial supports Account replay, bold/line-break copy, smooth target scrolling and blocks outside-target clicks (`6cdba67`, `3c7cfbb`, `bd2d91f`, `bdb082a`). Parts OG outage behavior and image URL versioning were corrected (`1c4868a`, `725323e`).
- Original official screenshot crops for the flare and Crystal/Survivor insignias were replaced with the bounded community-sourced transparent renders recorded in [ART_DIRECTION.md](ART_DIRECTION.md) (`1e4da12`, `35778b2`). The old crop-size/source statements below are historical.

No original round's test count, approval, date or unverified result below is promoted to fresh acceptance by this reconciliation.

## Historical track and rounds

Single tracker for the v2 track (ADR 0003). Branch `redesign/frontend-v2`, worktree `E:\Dev\PUBG Insight-v2`.
Since round 17 the track is registered in the main-checkout ledger (`E:\Dev\PUBG Insight\.agent`, task `V2-armory-production`); P30 there is blocked as superseded by this track.

Status legend: DONE · IN REVIEW (awaiting user screenshot approval) · TODO · BLOCKED

| # | Task | Status | Notes |
|---|---|---|---|
| 1 | Track setup + Art Direction contract | DONE | `ART_DIRECTION.md`, ADR 0003 |
| 2 | Asset pipeline + registry | DONE | api-assets @32b13b5 (630 files) + official pubg.com catalog (`tools/import_pubg_catalog.mjs`: 41 attachment renders, Korean names for 59 weapons / 41 parts). Coverage gate `tests/v2/coverage.test.ts` |
| 3 | Visual foundation | IN REVIEW | |
| 4 | Motion foundation | IN REVIEW | weapon-masked light sweep, top-layer fly-over, entrance, number roll |
| 5 | App shell v2 | IN REVIEW | header, view toggle (`?view=detail`), Ctrl/⌘+K search dialog with favorites/recent |
| 6 | Home scene | IN REVIEW | interactive M416 demo stage, auto demo (pause on hover/focus, reduced motion starts paused) |
| 7 | Identity + Recent Form | IN REVIEW | real data at `/v2/players/{platform}/{name}` |
| 8 | Match API field exposure | DONE (not deployed) | approved 2026-09-27. Migration `20260927_0005` (additive nullable columns + `stats_version`), layered serving: Redis response cache (fail-open) → Postgres header reads → PUBG API only via RQ. Old matches backfill lazily (match document only, telemetry not refetched). Ranked tier fix (`currentTier{tier,subTier}`). Production migration needs separate approval |
| 9 | Loadout scene | IN REVIEW | 5 anchors for all 53 firearm renders; fixed geometry |
| 10 | Match scene | IN REVIEW | map art backdrop, map/mode/duration, roster team (`team_id`), official kills/damage; falls back to telemetry sums / same placement until a match is backfilled |
| 11 | Detail mode | IN REVIEW | season/lifetime mode tables, ranked, 32-match list, weapon table, part table, 분석 기준 |
| 12 | Secondary surfaces | DONE | account, admin, compare, leaderboards, notices, legal pages live |
| 13 | Route swap | DONE | v2 served at site root (2026-10-08, `.agent/evidence/2026-10-08-unprefix-release.md`); `/v2/*` 307 to `/*`. Responsive/a11y/perf hardening not re-audited, see `docs/plans/2026-10-08-post-unprefix-proposal.md` |
| 14 | Final approval + deploy prep | DONE | deployed to production |

## Findings

- **Ranked tier (fixed in backend, not deployed).** The live payload nests `currentTier.{tier, subTier}`; the normalizer now reads it (flat keys kept as fallback). Cached ranked payloads without `sub_tier` are treated as a miss.
- **Match fields (fixed via Task 8).** Lab fixtures were captured before the migration, so map/mode/kills columns show "—" in lab screenshots until fixtures are recaptured from a deployed backend.
- **Item decisions (round 3, user)** — see `tests/v2/coverage.test.ts`:
  - `Item_Weapon_Julies_Kar98k_C` → Kar98k (merged into the Kar98k entry when both appear);
  - `Item_Weapon_PackageFlare_C` / `_nonDest_C` → 플레어건 (Flare Gun art; utility, never the lead gun);
  - `Item_Weapon_Juju_C` (Mysterious Orb) excluded from every weapon surface;
  - 긴급 엄폐 신호탄, 집라인 건, 열화상 스코프: official KRAFTON image crops (`tools/import_news_item_art.mjs`, sha256 in `news-art.generated.json`). Sources: pubg.com news 6996 (27.2), 7369 (29.2), official PUBG Steam announcement 3942305442243618603 (LABS: Thermal Scope). These are in-game scene crops, not transparent renders.

- **Platform select (round 4, user).** Stadia removed (service ended 2023-01-18). Home and Ctrl+K search use `shell/PlatformSelect.tsx` (APG select-only combobox, popover top layer) with the marks pubg.com uses in its own platform list (`tools/import_platform_icons.mjs`, sha256 in `platform-icons.generated.json`).
- **Crystal/Survivor insignias.** Not in api-assets; cropped from the official ranked-tier screen in Dev Letter: Ranked Revamp (pubg.com news 8722) via `tools/import_news_item_art.mjs`. Small source (~170px), so shown at ≤180px.
- **Screenshots** live in this worktree: `E:\Dev\PUBG Insight-v2\apps\web\test-results\v2-approval` (the main checkout is intentionally untouched). `scripts/v2-preview.mjs` writes ≤1400px previews for review.

- **Round 5 (user).**
  - Kakao mark → KakaoTalk speech-bubble symbol (Wikimedia Commons PD rendition; provenance in `platform-icons.generated.json`).
  - Match → "LOADOUT →" keeps `?view=detail` and lands with the loadout area at the top (`shell/useAnchorLanding.ts`); detail weapon selection keeps scroll.
  - Weapon/part tables sort by any column (`scenes/detail/sortable.tsx`), independent per table, kept across weapon changes (component state + sessionStorage).
  - Spatial combat telemetry: `telemetry/combat.py` (TELEMETRY_VERSION 3 since 2026-10-31: routes/zones on the event clock, living ground movement only, `death_times`; v2 rows stay servable), migration `20260928_0006` (combat_events, player_tracks, matches.telemetry_version; additive), lazy re-parse (match doc + telemetry; weapon/attachment evidence untouched). Endpoints `GET /api/v1/matches/{platform}/{match_id}/combat?account_id=` and `GET /api/v1/players/{platform}/{player_name}/combat`. Only requested by the match page and detail mode, so plain lists never trigger telemetry downloads.
  - UI: match combat map (route, landing, kills/knocks with lines, deaths, team, all fights; zoom), kill feed, fight facts; detail "교전 분석" (kill/knock/death, headshot rate, kill distance bands, death causes, rivals, first-kill/death timing, per-map landing/kill/death heatmap) and weapon columns (헤드샷 킬 비율, 평균/최장 킬 거리).
  - Map coordinates use the PUBG docs world sizes; unknown maps show no positions.
  - Lab combat data is synthetic (`v2/lab/syntheticCombat.ts`) because captured fixtures predate the endpoints.
  - Not yet built (other trackers have them): 2D replay/timeline scrubber, leaderboards, v2 player comparison (backend saved comparisons exist), mastery/survival level.

- **Round 6 (user).**
  - Detail weapon/part tables show 5 rows, then scroll inside the box with a sticky header (row heights are measured).
  - Detail "교전 분석" defaults to per-match analysis: a picker lists the recent matches, and each one opens that match's combat map, kill feed and stats. "최근 N경기 누적" keeps the aggregate view.
  - Sign-in buttons: provider logo on the left, labelled "Google로 / Discord로 / 카카오톡으로 계속하기". Brand colours are `--brand-*` tokens in `ui/tokens.css`.
  - Mastery: `GET /api/v1/players/{platform}/{name}/mastery` (weapon + survival mastery; snapshot cache first, then the PUBG API, with background refresh when stale).
    - Detail "마스터리" shows the survival level with its api-assets nameplate, the survival stats, and a sortable weapon mastery table.
    - A "마스터리 Lv" column was added to the weapon table.
    - Weapon tier emblems are not shown, because api-assets does not publish the tier→emblem order.
  - Leaderboard: `GET /api/v1/leaderboards/{shard}/{mode}` (top 500 on platform-region shards; 30-minute snapshot).
    - `/v2/leaderboards` has region and mode pickers, a top-3 podium, name search, sortable columns and paging in steps of 100.
  - Compare: `/v2/compare?p=platform:name` (up to 4 players).
    - It compares this season, ranked, recent matches and survival mastery side by side and highlights the best value.
    - Player pages have a "비교하기" link.
    - Saving comparisons to an account is not wired into v2 yet (the backend `saved comparisons` API exists).
  - 2D replay: `GET /api/v1/matches/{platform}/{id}/replay` returns every player's route (10 s cadence, ≤ 240 points), the fights and the zone timeline (`LogGameStatePeriodic`: blue = safetyZone, white = poisonGasWarning).
    - Zone data is stored in `match_zone_timelines`, added to the unreleased migration 0006.
    - The match page shows "2D 리플레이", loaded on request, with play/pause, a scrubber, 1–16× speed, player follow, a live feed and a legend.
  - Header nav: 리더보드 · 비교 (real `/v2` routes).
- **Round 7 (user).**
  - Recent-form graph follows the selected mode card. Ranked = `competitive` + that game mode; normal = `official` + that game mode. Casual (`airoyale`) and custom games belong to neither.
    - Backend: `match_type` (Match API `matchType`) is stored on `matches` (migration 0006, unreleased) and returned in `RecentMatchSummary`. `MATCH_STATS_VERSION=2` backfills it lazily from the match document.
    - It filters within the 32 discovered matches ("최근 32경기 중 이 모드 N경기"). Fetching 32 matches per mode is not done; it needs wider discovery and more ingestion.
  - Detail recent-match rows show official in-game map art (pubg.com map-page gallery via `tools/import_map_theme_art.mjs`, recorded in `map-theme.generated.json`). The art sits under the merged "# · 종료 시각" cell and fades 100→0% from the left. There is none for Haven (its page reuses Erangel's gallery). The Home map strip uses the same art and never the flat minimap.
  - Recent matches show 10 rows, then scroll. The replay and combat maps are capped by viewport height.
  - Route alignment was verified with real public telemetry: 0.1–0.2% of route points fall on water pixels, and routes follow roads and towns. The lab had been showing synthetic random walks. It now uses real captures (`tools/capture_lab_combat.py`, `v2/lab/combatFixtures.ts`), and uncaptured matches show the pending state.
  - Home adds a leaderboard TOP 5 panel (PC 아시아, mode switch, link to the full board) and a compare form (2–4 players → `/v2/compare`). The header nav (리더보드 · 플레이어 비교) is on every product and lab page, including mobile.
  - Player pages: "비교하기" opens an inline opponent field and goes to compare with both players (an empty field compares only this player).
  - The header search is now inline in the middle of the header on every page except Home: platform + nickname + 검색, Ctrl/⌘+K focuses it, and favorites/recent searches are suggested. At ≤1180px it moves to a second row; at ≤720px it shares that row with the nav and shows only the platform mark. This replaces the Ctrl+K dialog.
  - Checks: `scripts/v2-round7-shots.mjs` (1440/1024/390, all pass).
- **Round 8 (user).**
  - **Per-mode 32 matches from stored history.** The user approved the wider download range.
    - Discovery keeps every id PUBG lists (≤ 1000) and merges it into `player_match_refs`, so older matches are never forgotten.
    - The newest 32 get the full pipeline (match document + telemetry). Every older id that was never stored gets a header-only job (`ingest-match-header-v1-*`, match document only, status `header`). Anything already stored is never requested again.
    - Opening detail, combat or replay of a header-only match upgrades it to the full pipeline.
    - `GET /players/{p}/{n}/matches?match_type=competitive|official&game_mode=…` serves up to 32 of that mode from the stored history, with `stored_match_count` and `unresolved_match_count`. The frontend polls at most 60 times while older history is still being collected.
    - The mode card drives this query. The ribbon shows "저장된 N경기 중 이 모드 최근 M경기 · 이전 경기 K개 수집 중".
  - **Auth, account and system screens (v2):**
    - `/v2/login`: providers, email, TOTP / backup code, Turnstile, resend verification.
    - `/v2/signup`: required terms + 14+ checkboxes, privacy notice summary, verification-pending state.
    - `/v2/reset-password`: request / requested / confirm / expired / done.
    - `/v2/verified`.
    - `/v2/welcome`: consent gate for social sign-ups and outdated terms.
    - `/v2/account`: profile, default player, favorites, recent searches, saved comparisons, password, 2FA, devices, connections, JSON data export, delete account.
    - `app/v2/not-found`, `app/v2/error`, `app/not-found`, `app/global-error`.
    - Header account links now point to the v2 routes. Auth mails are in Korean.
  - **Legal:** `/v2/privacy` and `/v2/terms`, linked from every footer (privacy emphasised).
    - The privacy policy was written against 개인정보 보호법 제30조 and 시행령 제31조 (as amended 2026. 9. 10.): 국외 이전 disclosure under 제28조의8 ①3 for Resend and Cloudflare, under-14 handling, 권리 행사, and 안전성 조치. Every row matches what the code does. `tests/v2/round8.test.ts` checks the required items.
    - The terms follow 약관규제법 (no immunity for 고의·중과실, 관할 per 민사소송법).
    - Operator identity comes from `NEXT_PUBLIC_LEGAL_*` (see ENVIRONMENT.md). An unconfigured build shows a visible warning.
  - **Consent record:** `auth.user.termsVersion`, `ageConfirmed` and `termsAcceptedAt` (Better Auth additionalFields; the server stamps the time).
    - Email sign-up without a valid consent is rejected on the server (`TERMS_CONSENT_REQUIRED`, `TERMS_VERSION_MISMATCH`, `AGE_CONFIRMATION_REQUIRED`).
    - The legacy `/signup` form got the same checkboxes, and the e2e helpers were updated.
    - The Better Auth migration plan adds 3 nullable user columns (verified on a throwaway DB; re-plan clean).
  - Checks: `scripts/v2-round8-shots.mjs` (1440/390, all pass). Vitest 520. pytest 311 + 2 known environment failures.
- **Round 9 (user) — production release.**
  - Kakao is always offered next to Google and Discord. It had been gated by the build flag, whose default is `false`.
  - The operator identity (김재희 · gogoomandoo1@gmail.com) is published through `PUBLISHED_OPERATOR`.
  - Legal re-check:
    - Cookie disclosure now includes the 30-day 2FA trusted-device cookie.
    - Session retention is described as sliding (7 days after last use).
  - Defect sweep: `scripts/v2-defect-sweep.mjs` covered 34 page views and 191 internal links, with no defects.
  - Production: live on `3c2e955` (see `docs/quality/RELEASE_RUNBOOK.md` → "v2 Armory product release").
- **Round 10 (user).**
  - "전적 갱신" button: `POST /api/v1/players/{p}/{n}/refresh` queues player re-discovery plus the season/ranked/lifetime/mastery refresh jobs.
    - A per-player Redis cooldown (SET NX EX, `PUBG_PLAYER_MANUAL_REFRESH_SECONDS`, default 120s) is shared by every user.
    - A per-IP bucket allows 6 POSTs per minute.
    - It fails closed and never calls the PUBG API on the request path.
    - `GET …/refresh` returns the remaining cooldown (no-store).
    - The UI counts down, then watches `updated_at` for up to 60s.
  - First-load gate: the player page shows "전적 불러오는 중" with per-section progress until profile, season, ranked, lifetime, recent matches and weapons have all answered.
    - A first-time player also waits for the first match analysis, at most 45s.
    - Follow-up data (parts, combat, mastery, per-mode history) loads in place, and the page never falls back to the loading screen.
  - Hardening:
    - Refresh responses are no-store.
    - The browser HTTP cache no longer answers ingestion polling (`cache: "no-cache"`).
    - Refresh invalidates every per-mode list key.
    - The leaderboard now reacts to an expired current-season catalog.
    - Bounded json-file logs (5 × 20 MB) for web/api/worker in `compose.production.yaml`.
  - Checks: `scripts/v2-refresh-gate-check.mjs` (1440/390, all pass). pytest 320 plus the 2 known environment failures. Vitest 522.

- **Round 11 (user), shipped as `e1987bd` with round 10.**
  - Always-100% ratios removed: weapon "사용 경기 N/N" and "사용률" (usage/valid over the same matches) are replaced by counts: 사용 경기 (N경기), 공격 횟수 (distinct attacks), 명중 횟수 (linked damage events). Backend `WeaponMetrics.attack_count/hit_count`.
  - Loadout film strip: renders use `contain` without zoom, so no image leaves its tile.
  - Lag / missing parts root cause (measured live): matches whose telemetry had issues stay `partial` for good, and every `partial` query re-polled every 3 s forever; `/weapons` and `/attachments` did 32 full match loads per request (~2 s). Fixes: set-based header read + `pending_match_count`, Redis L1 keyed by an ingestion-status fingerprint (15 min TTL), polling only while work is in flight (max 60 polls), in-request 429/5xx backoff honouring Retry-After.
  - No incomplete statistics: the loading screen also waits for the selected weapon's parts and for server-side match analysis (max 180 s), shows "경기 분석 n/m · 예상 완료 약 N초 (clock)", and on a failed section offers 다시 시도 / 불러온 기록만 보기 instead of opening a page with holes (`v2/data/loadGate.ts`).
  - Maps: wheel/drag/pinch/double-click/keyboard pan-zoom with +/−/⤢ controls in the combat map and 2D replay (follow keeps the chosen zoom). Official high-res maps (Git LFS originals, sha256-verified) cut into 256 px WebP pyramids, z5 (8192 px) for 8 km maps and z4 for smaller ones, loaded per zoom level (`tools/build_map_tiles.mjs`, `mapViewport.tsx`).
  - Leaderboard: PUBG's endpoint returns the same 500 players for every mode (verified live), so one "랭크 스쿼드" board with a note replaces the mode tabs (home + page).
  - Account: 로그아웃 sits to the right of the nickname heading.
  - Checks: vitest 536, pytest 320 (+3 environment-only), tests/ops 105, contract drift clean, build ok, defect sweep clean, `v2-map-zoom-check.mjs` and `v2-refresh-gate-check.mjs` ALL PASS, production acceptance ALL PASS.- **Round 12 (user), committed, not deployed** (deploy together with the host reboot and rescan).
  - Leaderboard: PUBG sends `kda`/`killDeathRatio` as 0 for every ranked player (no deaths field; verified live), so a 0 with kills is treated as "not provided" and the board shows 평균 킬 (`averageKill`) instead. Regions answering 404 live (pc-krjp, pc-jp, pc-oc, psn-as, psn-oc, xbox-as, xbox-oc) were removed from the API and the picker. Snapshot key bumped to `leaderboard:v2:`.
  - User-facing copy: every explanation of internals (API, servers, coordinates, refresh cadence) was removed. `tests/v2/ui-copy.test.ts` and the steering rule `pubg-insight-ui-copy` keep it out.
  - Player header, loading screen and compare cards show the platform mark (`PlatformBadge`) instead of "STEAM".
  - PUBG rate limit (10/min per key), root fix:
    - `pubg/budget.py`: one Redis sliding-window budget shared by api and worker. Visitors may use all 10; background refreshes stop at 7. PUBG's `X-RateLimit-*`/429 block every process until reset. Requests are never sent over budget.
    - Single-flight (`serving/single_flight.py`) makes parallel first-visit requests share one player lookup and one season-catalog read.
    - A manual refresh no longer re-reads an unexpired season catalog (8 → 6 calls).
    - Automatic refresh was stretched: player 5 → 15 min, summaries 10 → 30 min. The 전적 갱신 button covers "now".
    - Fixed: `X-RateLimit-Reset` was read as seconds instead of an epoch. API 429s now carry `Retry-After`. The worker runs `--with-scheduler`; without it, RQ's delayed retries never ran.
  - Notices: `app.notices` (Alembic `20260929_0008`, additive). Public `GET /api/v1/notices`, admin CRUD under `/api/v1/admin/notices`. The API checks the JWT `role == "admin"` and `twoFactorEnabled`; the JWT payload is now explicitly `{role, twoFactorEnabled}`, with no email or name. Pages: `/v2/notices`, a home strip, a footer link, and the `/v2/admin/notices` editor (linked from the account menu for admins).
  - Checks: pytest 333 (+3 environment-only, which pass in their own environments), tests/ops 105, contract drift clean, vitest 541, build ok, `v2-round12-shots.mjs` ALL PASS (1440/390).
- **Round 13 (user), shipped as `6711ac8` together with round 12** (Alembic 0008 applied in production).
  - Admin: bigbookstore12@gmail.com has `role = 'admin'`. The account signs in with Google only, and Better Auth's two-factor plugin needs a password, so the role + 2FA gate stays closed until a password is added or passwordless 2FA is chosen.
  - 최근 갱신 sits under the 전적 갱신 button.
  - The 기본 플레이어 toggle on the player page is gone; the 내 계정 page has a platform + nickname form (looks up the account, then saves the preference).
  - Loading screen: a right-hand panel says "분석 완료까지 / n분 n초 남았습니다". The server estimate (`serving/eta.py`) is max(remaining matches × measured per-match EWMA, queued jobs × per-job EWMA) + the shared budget's wait for the next PUBG call, capped at 30 min. It is returned as `analysis_eta_seconds`, counted down on the client and resynced on every poll; past zero it shows "마무리하는 중".
  - Loadout: parts, leader lines and dots fade in together; the per-part readout fits one screen; the film strip is taller and the renders larger without leaving their tiles.
  - Copy: every English eyebrow with the yellow marker and every ` · ` description was removed; "나란히 … 봅니다" was deleted. `tests/v2/ui-copy.test.ts` bans them.
  - Checks: pytest 336 (+3 environment-only), tests/ops 105, contract drift clean, vitest 541, build ok; gate, round12, zoom, detail-scroll, defect-sweep, interact and `v2-round13-loadout-check.mjs` ALL PASS; production acceptance ALL PASS.
- **Round 14 (user), shipped as `5c63615`.**
  - Admin (option 가): social-only accounts can set a first password on 내 계정 → 보안 (`POST /api/account/set-password`: own session, same-origin only, 15–128 chars, Have I Been Pwned, never overwrites an existing password). The existing TOTP enrollment then opens, which satisfies the role + 2FA admin gate.
  - Trademark: the footer carries the verbatim PUBG attribution sentence plus the unofficial / not affiliated statement; terms 제5조 explains the name use, no PUBG logo, asset rights and a takedown path.
  - Player page: the orange "갱신 대기 중" chip is gone. Under the name a text-only status line shows yellow "분석 완료. (spinner) / 과거 게임 전적은 계속 불러오는 중이며, 실시간으로 업데이트됩니다.", green "전적을 전부 불러왔습니다.", or red "일부 전적을 불러오지 못했습니다." (a section errored, or polling stopped with work left). `v2/data/syncStatus.ts`.
  - Overload fallbacks: product requests time out after 25 s (→ 504, retried with backoff); a busy/unreachable first answer shows "지금 접속자가 많습니다" with an automatic retry countdown; a slow first answer shows a notice on the loading screen; Apache serves a static busy page / JSON when a container is down or too slow.
  - `psycopg[binary]` 3.3.6.
  - Logo: four INSIGHT-based concepts delivered for selection (not applied yet).
  - Checks: vitest 554, typecheck, build, pytest 336 (+3 environment-only), tests/ops 105, `v2-round14-check.mjs` ALL PASS (1440/390), refresh-gate, round12, round13-loadout ALL PASS, defect sweep clean, production acceptance ALL PASS.## Approval log

| Date | Screen | Viewports | Decision |
|---|---|---|---|
| 2026-09-27 | Home / Player / Loadout (round 1) | 1440, 390 | changes requested → applied |
| 2026-09-27 | Round 2 | 1440, 390 | attachment-mounted render dropped; demo captions removed; missing items resolved via official catalog → re-review |
| 2026-09-27 | Round 3 | 1440, 390 | Home readout removed; Juju excluded; Julies_Kar98k/PackageFlare aliased; news-art for 3 items; Task 8 approved → re-review |
- **Round 15 (user), shipped as `2a5de9c`.**
  - Admin: `/v2/admin/users` replaces the legacy `/account` admin section (member list, email search, grant/revoke admin; same role + 2FA gate). The account menu links "회원 관리"; `/account` now forwards to `/v2/account`.
  - Home: the auto-demo button and tour are gone; the loadout only reacts to part clicks.
  - Leaderboard: the podium stayed invisible because the scene entrance ran before the data mounted it. `useSceneEntrance(scope, ...deps)` now animates late-mounted blocks.
  - Loading: the countdown never moves back up without progress (`nextEtaDeadline`), so a server repeating "23 s" counts down once. After 45 s without progress the panel switches to "분석이 평소보다 오래 걸리고 있습니다" with "분석된 전적 먼저 보기" / "계속 기다리기".
  - Loading steps: "파츠 분석" stays pending until the weapon list answers, and the default weapon is pinned so a weapons poll cannot restart the parts query.
  - Refresh button: the progress ring only shows while a refresh runs.
  - Capacity: 3 RQ workers (match analysis in parallel; the ETA divides by the live worker count); the serving-cache upsert is one `INSERT … ON CONFLICT`.
  - Checks: vitest 557, typecheck, build, pytest 337 (+3 environment-only), `v2-round15-check.mjs` ALL PASS, round14/refresh-gate/round12/round13-loadout ALL PASS, defect sweep clean, production acceptance ALL PASS.
  - Legacy demo: `E:\Dev\PUBG Insight-legacy-demo\Start-LegacyDemo.bat` serves commit 07775e6 offline on http://localhost:18080 with sample data (separate Docker project, no internet on app containers).
  - Logo: second set of four concepts (lens, owl, rising i, aperture) delivered for selection.
- **Round 16 (user), shipped as `e21bd92` → `f471379` → `8c9f122`.**
  - Stuck analysis: large telemetry OOM-killed the 512 MB worker, so one match never got a row and the page waited forever. Worker memory 2 GB; final job failures are committed as `failed`; orphaned matches are re-queued (max 3, then failed); older-history backfill has its own queue behind visitors' matches.
  - Loading gate: once a player page has been opened in a tab (finished or "분석된 전적 먼저 보기"), coming back opens it directly from cached data (`sessionStorage`), including the detail view and back navigation.
  - Match detail: "일부 교전 기록만 분석됨" only for real problems. Duplicate telemetry events (dropped during normalisation) are informational; header-only matches read "경기 분석 중" while their full analysis runs.
  - ETA: × 1.5 + 10 s, own matches in ceil(n / workers) rounds, and only the jobs ahead of the player's own last job count.
  - Loadout: leader lines end just outside the measured chips and run across below/above them; captions sit on a plate.
  - Member admin: stats, role/suspended filters, name/email search, sort, per-member panel with devices (log out one or all), suspension with reason and length, lift suspension, remove account (app data removed by a `user.delete` database hook). Own account and other admins are protected.
  - Checks: vitest 557, build, pytest 343 (+3 environment-only), tests/ops 105, `v2-round16-check.mjs` ALL PASS, round15/14/refresh-gate/round12/round13-loadout ALL PASS, defect sweep clean, production acceptance ALL PASS.
- **Round 17 (user), shipped as `c6e24ef`.**
  - Loading ETA: after 5 s on the loading screen a time is always shown, whatever it waits for. When the matches are analysed and the wait is on 무기/파츠 분석 (no server estimate), `fallbackRemainingSeconds` gives 10 s + 5 s per unfinished section + 2.5 s × 1.5 per match still feeding weapon analysis; any finished section counts as progress for the countdown (`v2/data/loadGate.ts`, `useFirstLoadGate`).
  - Banned sign-in: a `ban-notice` Better Auth plugin listed before `admin` refuses a banned member's session with `BANNED_USER` and a signed notice (`BAN1.<payload>.<HMAC>`, 1 h) carrying the reason and end date. The login page shows "이용이 정지된 계정입니다" with 정지 사유 / 정지 기한 (KST, time left) and the operator's contact, for the social redirect (`?error=BANNED_USER&error_description=…`) and email/TOTP sign-in. `/api/account/ban-notice` verifies the signature first, so a crafted link shows no details. Expired bans are still lifted by the admin plugin.
  - PUBG usage (admin, `/v2/admin/users`): panel "PUBG 호출 사용량" polled every 10 s — per-minute limit in force and its source (administrator override → PUBG's `X-RateLimit-Limit` → `PUBG_RATE_LIMIT_PER_MINUTE`), current 60 s window, PUBG's last remaining count, this hour, 24 h hourly bars (throttled hours red), busiest-hour per-minute average, and a per-minute override (set / clear). Backend `GET /api/v1/admin/pubg-usage`, `PUT /api/v1/admin/pubg-usage/limit` (role admin + 2FA). Redis keys: `cache:pubg-usage:{key-id}:{YYYYMMDDHH}` (metered/matches/telemetry/throttled, 49 h), `cache:pubg-budget:{key-id}:observed`, `config:pubg-rate-limit:{key-id}`. Every api/worker process re-reads the limit within 10 s; the visitor reserve scales 3/10.
  - Checks: vitest 571, typecheck, build, pytest 351 (+3 environment-only), tests/ops 105, `v2-round17-check.mjs` ALL PASS, round16/15/14/refresh-gate/round12/round13-loadout ALL PASS, defect sweep clean, production acceptance ALL PASS. Live: forged notice 400, genuine notice verified, admin usage 401 without a token, PUBG limit 10 auto-detected.
  - Unified ledger: the v2 track is registered in the main checkout ledger (`E:\Dev\PUBG Insight\.agent`) as task `V2-armory-production`; P30 is recorded as blocked/superseded there.

- **Logo (user, 2026-10-08).** B1 Insignia approved and applied: header Wordmark uses the small-size cut, favicon/app icons/manifest in `apps/web/src/app`. Kit and usage/trademark guide in `.ai-bridge/logo/kit/GUIDE.md`. "PUBG" is set lighter than "INSIGHT" and never on a yellow field (PUBG trademark guidelines).
