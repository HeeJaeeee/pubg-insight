# NanumSquare Neo and queue notice — 2026-11-05

User decision: Korean uses NanumSquare Neo; existing English is preferred and retained. Latin UI/body remains Pretendard, Latin display/numerals remains Barlow Condensed. Queue copy is exactly `현재 대기열이 많아 분석이 평소보다 오래 걸리고 있습니다.`.

Implementation: five unchanged official NAVER static WOFF2 faces, NAVER copyright/OFL and source hashes. Korean-only unicode ranges at the existing local-font boundary; no synthetic Medium/SemiBold claim and no preload of all five complete Korean faces. Existing Latin ss06 retained; Neo defines no ss06. No npm/pip/lockfile/backend/API/database/motion changes. OG renderer keeps its previous fonts.

Fresh checks:
- Official WOFF2 decoded with Next's already-bundled fontkit: each face has **11,172 nonempty modern Hangul outlines**. No new tool dependency installed.
- Fresh baseline **690 UI tests / 138 files PASS** after setting the repository's documented SWC cache environment. Initial default-cache invocation failed; the gate was not changed.
- Post-amendment `projectctl verify-ui`: PASS. An intermediate i18n test caught a period interpreted as a message-path separator; corrected the key while preserving the exact displayed punctuation. No assertions weakened.
- Final production Next build including TypeScript: PASS. Existing OG broad-file-pattern warnings and host Node 24.19 versus frozen 24.14 engine warning remain; runtime Dockerfile still pins Node 24.14.0. No dependency upgrade.
- `git diff --check`: PASS.
- Native Edge through installed Playwright: **24 product views**, six routes (home, leaderboard, compare, patch notes, login, player) × 1400/375px × dark/light. Meaningful content, 200 responses, no page errors, no document horizontal overflow. Three separate CDP glyph probes on every view prove Korean=NanumSquareNeo, Latin UI=Pretendard, Latin display=BarlowCondensed. Local public API reads proxy to production; guest auth session is stubbed null, so signed-in behavior is not certified.
- Search submission → expected player URL: PASS at all four viewport/theme combinations. Actual mobile theme-button click → light: PASS. Representative console check: zero errors. Mobile home brand/theme control have an 8px gap after restoring Barlow.
- Additional fixture-player KO/EN at 1400/375: 4 views, full statistics and rare Hangul name, no page errors/document overflow. Fixture only, not a live player-data assertion.
- Exact Korean queue sentence resolved using the actual next-intl translator: PASS. Existing English translation retained. The ETA activation condition is unchanged.

Browser plugin/skill is absent. Playwright's bundled Chromium executable is missing; the installed Edge channel was used without installing browser dependencies. Visual artifacts and temporary scripts are outside the repo at `C:/Users/JaeHee/.codex/visualizations/2026/11/05/01a1a9dd-4f94-7711-8fa2-f992e24fbd7f/nanum-square-neo/`. Raw local acceptance: `.agent/evidence/2026-11-05-nanum-square-neo-local.json`.

Element-bound diagnostics also list intentional scrollable mode/table contents and the clipped header-search interior beyond the viewport; document width remains contained. These diagnostics are not represented as every descendant fitting inside the viewport.

Release: pending web-only release. Pre-release live web is `725323e29abe913c72f43cced7d856dbc509d4ca`; backend is `41d493e2e8adfc93edcc5cb33561df665a395e34`. User supplied the existing SSH key path; key contents were never read or included in evidence.
