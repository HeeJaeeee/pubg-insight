# PUBG Insight P18 UI/UX Contract

**Status:** Binding for Phase 18 implementation and Phase 19 promotion  
**Issued:** 2026-09-24 KST  
**Design thesis:** **Object-first analytical interface**

This file is the durable visual/interaction Source of Truth for P18. It is not a mood board. Every P18 implementation step and every later P19 production acceptance must preserve it unless a new evidence-backed contract amendment is explicitly recorded.

**Current scope — 2026-11-05:** original P18/P19 phase and production-boundary statements are historical; the current root-routed Armory uses the accepted scoped exceptions in [ADR 0003](../adr/0003-frontend-v2-armory-track.md), [ART_DIRECTION.md](v2/ART_DIRECTION.md) and the dated amendments below. Current deployment/verification status is [CURRENT_STATUS.md](../CURRENT_STATUS.md); continuation authority is `.agent/task.yaml` / `.agent/workplan.json` / `.agent/handoff.md`. No current whole-product or physical-device acceptance is inferred from the original phase results. Official-source assets remain the default with only the existing manifest-backed flare/insignia exceptions documented in ART_DIRECTION.

## 1. Product hierarchy

PUBG Insight must look like PUBG data being inspected, not like a generic SaaS site describing a PUBG analytics product.

Primary path:

**Player → Match → Weapon → Attachment**

Baseline player stats are expected context. Telemetry-backed weapon/attachment evidence is the differentiator.

Dense Statistics is a deliberate secondary layer.

## 2. Anti-slop prohibitions

Do not use the following as automatic/default composition:

- oversized centered marketing hero as the dominant Home object;
- three equal feature cards/columns explaining the product;
- generic KPI-card walls;
- repeated bordered rectangles for every information unit;
- nested card-inside-card hierarchy;
- pill/badge proliferation;
- small uppercase eyebrow labels as the default heading pattern;
- generic abstract/stock decoration in place of PUBG subject imagery;
- decorative gradient/glow/glass/blobs without state meaning;
- safe narrow centered max-width as the default desktop composition;
- sidebar + metric-card dashboard merely because the page contains statistics;
- blanket fade-up/reveal, hover lift/scale, bouncy spring, parallax or looping ambient motion;
- generated/fabricated PUBG weapon or attachment imagery.

A component library, color, radius, or font is not prohibited by itself. Failure is the unconsidered combination of generic defaults that erases product-specific hierarchy.

## 3. Home — Search / Object Canvas

- Player search is the dominant first action and visible without scrolling.
- Primary search controls are at least 44 CSS px in both dimensions where applicable.
- A real locally stored official PUBG subject image is visible above the fold.
- The visual counterweight to search is a truthful PUBG object, not decoration.
- Copy is minimal: search scope, recent-32 telemetry context, weapon/attachment meaning.
- Default Player / Favorites / Recent Search remain compact task-oriented utilities.
- No giant slogan, three-column marketing explainer, autoplay carousel, parallax, decorative looping motion or glass showcase panel.
- Amendment 2026-10-30 (user decision): the Home preview is a manual two-slide carousel (never auto-rotates). Slide 1 is the 2D replay demo, the product's differentiator; slide 2 is the M416 attachment stage. The replay demo is the one permitted autoplay: it plays a real (trimmed, name-anonymized) match at fixed speed while visible, pauses off-screen, stops autoplaying once the visitor presses pause, and does not autoplay under reduced motion (it shows a still frame of a live fight instead). Its map art counts as the official PUBG subject image above the fold. Demo names never link to player pages.
- Amendment 2026-11-01 (user decision): both carousel slides share the bar title "PUBG INSIGHT 단독 제공" (no "예시" sample box). The replay slide offers follow, zoom (+/−/fit, double-click, pinch, Ctrl/⌘ + wheel) and drag; a plain wheel and an unzoomed touch swipe still scroll the page. The parts slide is titled "무기와 파츠 분석". Switching slides glides the bar width and stage height (≤ 280 ms, none under reduced motion).
- Amendment 2026-11-02 (user decision): the carousel gains a third slide, "맵 분석": Erangel landing/death density cells (the /maps data) over the map art, with a 착지 지점/사망 위치 toggle. As a demo the cells flicker: each one runs its own opacity keyframes (hash-derived delay 0-0.9 s, duration 1.5-2.6 s, 5 opacity changes per cell, ≥ 1.5 s, i.e. under 3 per second, never a synchronized full-grid flash) and settles on its real density step; replayed on every layer switch; under reduced motion the final state shows with no flicker. Yellow (signal) backgrounds always carry dark signal-ink text, links included (the link reset is :where() specificity 0).
- Amendment 2026-11-02 (user decision): pending states render the structure already known (map art or the square stage frame, page title and nav, column headers) with the status as an overlay or inline line, never a bare one-line page. Arriving content eases in with opacity on the existing ease tokens (map tiles, density cells, side panel); no shimmer or skeleton; reduced motion means no transition. The whole-map view fetches at most 16 tiles.
- Amendment 2026-11-01 (user decision, map strip): each Home map tile links to `/maps/<slug>` and shows the number of matches this site collected. The map page makes the official map the dominant object with one density layer at a time (landing spots / death locations, single hue per layer, log-scaled steps with a legend listing the thresholds), a 100 m cell note, the sample basis ("이 사이트가 수집한 N경기 기준", "표본 부족" below 30 matches), median and top-10% kill distance and one table of top weapons. No KPI cards, no invented place names, bots and non-matchmaking modes excluded.
- Desktop composition deliberately uses available canvas; it must not collapse into the current narrow centered document pattern.

## 4. Player Overview — TL;DR competitive state

Above-fold order:

1. player identity / platform / freshness;
2. meaningful current ranked/season state;
3. at most 4–6 familiar core values;
4. one concise recent-form cue;
5. visible continuation toward Match / Weapon analysis.

Rules:

- prioritize the mode with meaningful/non-zero current activity;
- zero-match modes do not receive equal primary visual weight;
- unavailable rank is a compact state, never a large empty fixed-height panel;
- no generic KPI-card wall;
- Season / Ranked / Lifetime are baseline context, not the signature visual language;
- account actions use coherent Korean labels;
- pending / partial / stale remain explicit without blocking already available content.

## 5. Weapon / Attachment — signature surface

- One selected weapon is the dominant non-text visual object.
- Prefer the locally materialized rich official PUBG render when available.
- Preserve natural weapon silhouette with `object-fit: contain`; no crop/stretch.
- Weapon selector uses real weapon imagery + concise identity while preserving semantic accessibility.
- Selector must not visually resemble native radio controls.
- Only 3–4 high-value weapon metrics are visible at once in the primary scene.
- Attachment imagery belongs spatially to weapon slots/categories rather than generic equal cards.
- Selected attachment receives concise co-performance evidence.
- Provenance/sample/freshness stays truthful but visually secondary.
- Unknown telemetry IDs remain UNKNOWN; never substitute a visually similar known object.

## 6. Motion — object continuity, not ambient animation

Motion exists to preserve context and lower simultaneous information density.

Required patterns:

- selector thumbnail → dominant weapon render continuity;
- weapon A → B localized image transition with stable stage geometry;
- attachment selection → slot/detail image continuity;
- match/weapon context changes that preserve spatial anchor;
- localized numeric interpolation only when values actually change.

Timing envelope:

- feedback: 120–180 ms;
- selection: 160–220 ms;
- attachment/object continuity: 180–260 ms;
- weapon/shared-object: 240–320 ms;
- route/context: <=320 ms;
- ordinary spatial offset: generally <=20 CSS px.

Use the project-owned Motion boundary. Native View Transition may be used only as progressive enhancement. Unsupported/reduced-motion paths must reach the same final functional state immediately.

Forbidden:

- blanket scroll reveal/fade-up;
- hover lift/scale everywhere;
- ornamental bounce/spring;
- parallax/scroll-jacking;
- autoplay hero animation (exception: the Home replay demo, §3 amendment 2026-10-30);
- looping decoration;
- animated gradient/glow;
- fake progress;
- blocking transitions;
- motion as the only information channel.

## 7. Dense Statistics

- Remains a separate deliberate route/layer.
- One clear return path to Primary Experience.
- No duplicate primary summaries.
- Tables, comparisons, methodology, sample/valid/partial counts and provenance remain available.
- Reduce decorative surface nesting.
- Keep progressive loading/content-visibility behavior.
- Do not force image/motion treatment onto inherently dense tables.

## 8. Responsive / accessibility / performance

Canonical review matrix:

- 390×844 × Dark/Light;
- 1024×768 × Dark/Light;
- 1440×900 × Dark/Light;
- 200% zoom/reflow;
- motion enabled + forced reduced motion.

Existing Phase 8 budgets remain ceilings.

- primary interactive targets >=44 CSS px;
- keyboard/focus/semantic behavior preserved;
- no horizontal overflow;
- responsive image geometry reserves space and avoids CLS;
- do not eager-load every rich weapon render;
- reduced-motion final-state equivalence is mandatory;
- no flashing/oscillating motion.

## 9. Perceptual acceptance — mandatory

P18/P19 may not pass from DOM presence alone.

Browser acceptance must record and assert bounding boxes/viewport ratios for critical objects. At 1440 desktop:

- search is above fold;
- primary search input/action meets >=44 CSS px target;
- official PUBG subject imagery is above fold on Home;
- Home uses canvas deliberately rather than a narrow centered document;
- Player first viewport has no dominant empty rank rectangle;
- core Player state is readable in first viewport;
- zero-match modes do not form an equal-weight wall;
- selected rich weapon render is materially larger/more dominant than selector thumbnails and secondary surfaces.

Thresholds are frozen before GREEN from deliberate target geometry. They may not be reverse-engineered after implementation merely to pass.

## 10. Copy and information budget

- Prefer concise Korean primary UI copy.
- Avoid mixed English/Korean CTA labels such as “Add to favorites (즐겨찾기 추가)”.
- English may remain where it is canonical domain terminology or weapon/mode identity.
- Product explanation should not repeat what the interface itself visibly demonstrates.
- Primary surfaces show the minimum information required for the next decision; detail remains progressively disclosed.

## 11. Permanent evidence / update discipline

After **every durable P18 step**:

1. create/update the step evidence under `.agent/evidence/`;
2. update `.agent/workplan.json` status/evidence/current pointer;
3. update `docs/design/P18_PROGRESS.md`;
4. update `.agent/handoff.md`;
5. update `.ai-bridge/current-plan.md` / `.ai-bridge/agent-status.md` when the continuation target changes;
6. checkpoint with `projectctl checkpoint`;
7. require `projectctl verify-state => CHECKPOINT_MATCH`.

Continuation transport clarification (2026-11-05): step 5's `.ai-bridge/current-plan.md` / `.ai-bridge/agent-status.md` are legacy paths absent from the recovered checkout. Do not recreate them or infer a missing shared state from their absence. The current AGENTS contract uses `.agent/task.yaml`, `.agent/workplan.json`, `.agent/checkpoint.json` and `.agent/handoff.md`; this P18 progress file remains synchronized when a task changes P18 state.

Any new visual decision that changes this contract must be written here **before** implementation and justified by evidence. Silent drift is not allowed.

## 12a. Light theme (amendment 2026-11-03)

The v2 surface has a second, independently tuned theme; dark remains the brand default and the design reference.

- Selection: `<html data-v2-theme="light|dark">`, set before first paint from `localStorage["v2-theme"]` (`system` follows `prefers-color-scheme`; unset = dark, decided by the user 2026-11-04). Header toggle cycles system, light, dark. `theme-color` meta follows.
- Tokens: the dark palette lives on `.v2-root, .v2-root [data-v2-dark]`; the light set overrides `html[data-v2-theme="light"] .v2-root`. Components use tokens only (no new literal colours outside art and scrims).
- Yellow is a fill with dark ink in both themes. As text it uses `--v2-signal-text` (light: `#7a5800`, at least 4.5:1 on every light surface).
- Weapon stages, map tiles, hero art and OG/share cards stay dark in both themes: those surfaces carry `data-v2-dark` so text inside keeps dark-theme tokens.
- Canvas/SVG drawn over map art (replay, density) is not themed; only the chrome around it flips.
- Acceptance: every v2 route screenshotted in both themes at 1400 and 375 px, text contrast at least 4.5:1, no unthemed dark island or light-on-light text.

## 12a-2. Light theme correction (2026-11-04, user feedback)

User feedback: light mode had too much white (photos washed to paper), lower readability, and the brand yellow disappeared. Rules:

- Photo / hero surfaces are dark islands in light mode too (`data-v2-dark`): Stage, system/404, auth and loading screens. No pale-wash overrides of photos.
- On paper, yellow is only a fill, underline marker or bar. No yellow text on paper: `--v2-signal-text` resolves to ink in light. `--v2-signal-hot` stays a bright fill hover.
- Verification: settled screenshots (reduced motion) dark vs light at 1400 and 375.

## 12a-3. Light theme: white paper (2026-11-04, user feedback)

Light mode canvas is white (`--v2-canvas: #fff`). Plain Stage heroes (leaderboard, weapon ranking, compare) and the recent-matches band and loadout section are white. Only photo heroes (match hero, identity insignia, 404/auth/loading screens) stay dark islands. Win/top-10/other bars use amber, brand yellow and grey on white. Loading rings are dark ink in light.

## 12c. First-visit tour (amendment 2026-11-04, ADR 0006)

The only place helper copy is allowed: a dismissible tour on the player and match pages, once per browser (cookie `pi_tour`). Dim layer with a 2px yellow outline on the target, a dark card with step count, title, one line, Next/Done and Skip. Never blocks the page; docks to the bottom at 720px and below; Esc skips; reduced motion respected (no animation).

### 12c-2. User-requested tour correction (2026-11-05)

The user amended the initial nonblocking wording in `3c7cfbb`: while the tour runs, clicks outside the highlighted target and tour card are blocked. Target interactions, Next/Done, Skip and Esc remain available. The card copy supports explicit bold spans and line breaks rather than a mandatory single line. Step changes smoothly scroll the target into view; reduced motion uses an immediate scroll. Account's 튜토리얼 action clears the seen cookie/session progress and opens an available default/favorite/recent player to replay the tour. `e1c8250`, `5444d63`, `bd2d91f` and `bdb082a` repair target replacement, portal/theme, event capture and clipped-hole geometry. This amendment records shipped user direction; it does not claim the authenticated Account action or physical mobile experience has received fresh verification.

## 12b. Data-source states (amendment 2026-11-04)

Evidence: `docs/reports/2026-11-04-pubg-api-season-health-analysis.md`, cross-checked against code and prod. No end time or maintenance window is ever shown (no reliable signal exists); an empty list or a 404 never proves maintenance or a pre-season.

- Leaderboard: show the season number from `season_id`; an empty board reads "시즌 N 랭킹이 아직 없습니다", not "this region has none". A 404-empty board is cached 5 min, not the full TTL.
- Player identity: no active mode (season reset) still shows the Unranked insignia. A failed rank query shows "랭크 정보를 불러오지 못했습니다" and keeps the rest of the page.
- Busy screen branches on cause: `UPSTREAM_*` = "PUBG 공식 데이터를 받지 못하고 있습니다"; status 0 = "서버에 연결하지 못했습니다"; otherwise the overload wording.
- Compare: only 404 / PLAYER_NOT_FOUND / PLAYER_PRIVACY_PROTECTED is "플레이어를 찾을 수 없습니다"; any other failure is "플레이어 정보를 불러오지 못했습니다".
- Pre-season decision (2026-11-04): no pre-season or maintenance-only screen and no `is_offseason` API field. Sources: patch note 44.1 (https://pubg.com/ko/news/11338) starts the season and resets the leaderboard with the live update and mentions no placement/pre-season; the PUBG API docs only list `isOffseason` as a season attribute (example false). During the 09:00-17:30 maintenance our own calls still got season 44 with empty boards, so users see "new season, no data yet", never an unreachable API. A real upstream failure already shows the UPSTREAM screen.
- Deferred (needs backend/api deploy approval): `is_offseason` and an upstream-empty flag on the API, regenerated OpenAPI types.

## 12d. Typography selection (2026-11-05, user decision, ADR 0007)

User amendment: product-screen Korean uses self-hosted NanumSquare Neo with Korean-only unicode ranges. Latin UI/body remains Pretendard and Latin display labels/numerals remain Barlow Condensed. Use official static Light/Regular/Bold/ExtraBold/Heavy faces with complete modern Hangul; Regular=400 and Bold=700 remain explicit. Existing 500/600 Korean requests use standard nearest-face matching. Preserve the existing hierarchy, color and motion language; verify actual Latin/Korean font selection and desktop/mobile wrapping in both themes. The queue notice is exactly "현재 대기열이 많아 분석이 평소보다 오래 걸리고 있습니다.". The independent OG renderer is outside this screen-font change.

## 12. Scope boundary

P18 is frontend/product-experience corrective work.

By default:

- no backend schema/API/parser/metric change;
- no database migration/reset;
- no dependency upgrade;
- no generated PUBG subject imagery;
- no competitor visual cloning;
- no reset/revert/clean/stash-all;
- no test/gate weakening;
- no visual-golden rewrite merely to hide a mismatch;
- no production mutation.

Historical P18 boundary: production remained P17 until P19. This sentence does not describe the current Armory deployment; use the current status and ledger links above.

## 12e. Home shortcuts and notice-language availability (2026-11-05, user decision)

Home shows default player on its own first row and favorites on the following row. Recent searches leave these rows and open below the focused nickname input, newest first, up to 20 account-history entries including default/favorite players. The menu uses existing theme tokens, >=44px links, bounded scroll height based on the visible viewport, keyboard arrows/Escape and outside-focus dismissal. No new decorative pills, guest history store or motion language. The English notices page plainly states that notices are available only in Korean, using existing note typography; Korean notice text is retained. Dotted page URLs use the same localized branded HTTP404 as other unmatched pages, while existing assets and machine endpoints remain excluded from locale routing.

## 12f. Public search indexing and SSR correction (2026-11-05, user direction)

Public player, match, detail statistics, map and comparison pages must remain crawlable/indexable across valid empty/pending states. No hand-authored noindex on public API delay/outage HTML. Private account/admin, authentication/token utility and fixture lab exclusions must be individually inventoried and tested. Real missing entities use server404; upstream delay/failure must never become false404. All valid pages share consistent HTTPS/apex/locale canonical and hreflang in HTML and headers. Content identity parameters (normalized compare p, player view=detail, valid leaderboard shard) are retained because user authorizes removing them only after complete proof of harmlessness; tracking/irrelevant selectors are dropped. Existing temporary legacy redirects stay compatible with rollback; sitemap lists final200 routes including valid lowercase map slugs. Public API data uses existing generated types, bounded internal requests with validated Apache X-Real-IP and request-scoped React Query hydration. Completed existing data may render the same full UI server-side; unfinished analysis keeps the existing honest loading gate (no fabricated zero/ready). No bot-only content, private data hydration, new dependency/schema/API change, decorative or motion-language changes. Explicit user asks full code/response audit and file:line table before product changes; that table was delivered before this amendment/implementation.
