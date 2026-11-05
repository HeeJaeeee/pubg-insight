# Plan: light mode + all-map weapon ranking (not implemented)

**상태 갱신 — 2026-11-05:** 라이트 테마와 `/weapons`는 `737a756`·`68941c1` 이후 배포됐다. 기본 테마는 후속 사용자 결정 `b916484`에 따라 **다크**, OS 연동은 system 선택 시에만 적용한다. 실제 저장 경계는 `localStorage["v2-theme"]`와 `data-v2-theme`이며 아래의 초기 cookie/속성/자동 시스템 기본안과 다르다. 무기 랭킹은 전체 맵의 서비스 수집 경기 표본으로 현재 계약을 따른다. 로그인 전용/실기기 라이트 검증은 남았다. 아래는 초기 설계와 예상 작업량 기록이며 [현재 상태](../CURRENT_STATUS.md), [P18 후속 개정](../design/P18_UI_UX_CONTRACT.md)을 우선한다.

---

Status: PLAN ONLY (user 2026-11-03: record, do not implement yet). Decisions below were made by the advisor role.

## 1. Light mode

Decision: ship a real light theme, opt-in by a header toggle, default = follow `prefers-color-scheme`. Dark stays the brand default for first paint when no preference is stored.

Why this shape
- The v2 palette (`apps/web/src/v2/foundation/tokens.css`) is hard-coded dark (`--v2-canvas #0b0e10`, ink `#eceae4`, signal `#f2c230`). Legacy `src/ui/tokens.css` already has a light set, but v2 surfaces ignore it. So the work is a second v2 token set, not new components.
- Yellow signal `#f2c230` fails contrast as text on light surfaces (about 1.6:1 on white). Light mode needs a darker amber for text/links (about `#8a6500`, check >= 4.5:1) and keeps the bright yellow only as fill with dark ink (already the button pattern).
- Map art, weapon renders, OG cards, load screen art are dark-tuned photos/PNGs with transparency. They keep their dark "stage" tiles in both themes (panels around imagery stay dark) instead of recolouring art.

Steps
1. Token audit: grep hard-coded colours (`#`, `rgb(`) in `apps/web/src/v2/**/*.css|tsx`; move each into a `--v2-*` token. Gate: zero literal colours outside tokens/art.
2. Add `[data-theme="light"]` and `@media (prefers-color-scheme: light) :root:not([data-theme])` token blocks (canvas, steel-1..3, edge, ink 1-3, signal-text, win/top10/loss, bar, map/overlay scrims).
3. Toggle (system / dark / light) in the header account area; persist via existing theme cookie + `THEME_INIT_SCRIPT` (already in layout; `resolvePersistedThemeMode` exists).
4. Replace `color-scheme: dark` pins (html/body `:has(.v2-root)`, `viewport.colorScheme`, `themeColor`) with theme-aware values (two `themeColor` entries with media queries).
5. Charts/SVG (replay, map density, rank history, placement bars): colours via CSS vars so they flip; verify contrast of every series on both canvases.
6. Verification: Playwright visual snapshots for every route in both themes (existing `playwright.visual.config.ts`), axe contrast, manual iOS Safari + Android Chrome. OG cards stay dark.
Risks: ~hundreds of literal colours; flicker on first paint (mitigated by init script); screenshots/visual baselines double.
Size: large (multi-day). Do it as its own task with a P18 contract update first.

## 2. All-map weapon ranking (AR / SMG / SR / DMR / SG)

Decision: new page `/weapons` (top-bar link), one tab per class, ranked table + usage bars. Map-independent, with an optional map filter chip (default "all maps") because the map pages already show per-map weapons.

Data
- Class comes from `WEAPON_CLASS_BY_ID` in `apps/web/src/v2/assets/registry.ts` (AR, SMG, SR, DMR, SG; LMG/HG excluded as asked).
- Backend: new cached aggregate endpoint next to `backend/src/pubg_insight/api/map_routes.py` (same pattern and cache as `/api/v1/maps`): `GET /api/v1/weapons/ranking?class=AR&map=` returning per weapon: matches used, usage share within class (of class users), kills, kills per match, damage per match, avg placement when used, top-10 rate. Source = stored per-match weapon stats already collected; no PUBG API calls, no ingestion trigger.
- "Usage rate" must be defined as share of weapon-use matches in the class (sums to 100% across the class), NOT per-player usage (always 100%, see user note 2026-11-03).
- Minimum sample: hide weapons below N uses (start N=30) and show "n" next to each row; label the sample window (recent matches only, same as compare).
- Ranking default sort = usage share; sortable by kills/match, damage/match, top-10 rate.

Steps
1. ADR/data-definition entry for the metric (docs/DATA_DEFINITIONS.md), then OpenAPI + generated types.
2. Backend service + cache + pytest (DB-backed, throwaway Postgres).
3. Web page, class tabs, weapon renders (registry), ko/en strings, OG card (reuse the share-card route).
4. Smoke + live check; link from home strip only after data volume is verified.
Risks: sample bias (collected matches are from tracked players, not the whole population) so state it on the page; thin data for new patches.
Size: medium.
