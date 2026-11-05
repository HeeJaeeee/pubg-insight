# Search indexing audit and correction — 2026-11-05

Source HEAD 268b318; bootstrap context and final verify-state both CHECKPOINT_MATCH. No checkout file changes, dependencies, refresh requests, database fixtures, deployment or ingestion jobs created by this audit. HTTP requests use a Googlebot User-Agent string; this is crawler-response testing, not proof of an actual authenticated Google crawl or index inclusion.

Evidence is in this directory: `http-evidence.json` (34 probes, 17 live and same17 local production3100), per-response raw HTML and headers, `api-evidence.json` (7 public API reads), `state-fixtures.json` (13 local browser fixture contexts). Browser fixtures intercepted ALL /api/* calls, use existing Edge/Playwright, and never sent simulated errors/pending/empty state to the real API. No page JavaScript errors in those13 contexts. The native Browser plugin was unavailable; installed Playwright was used. Fixture state after hydration does not change the already-sent document HTTP status.

## Actual HTTP baseline

| Live route / state | Document HTTP / initial HTML | API fact |
|---|---|---|
| `/players/steam/kwonyeoungeun` |200; h1 nickname; ONLY 0/8 loading checklist; no stats |identity200 stale,16 discovered/16 ready|
| `/players/steam/WiskyNINJA` |200; same loading checklist; no robots restriction |identity404 PLAYER_NOT_FOUND, confirmed actual absent data|
| `/players/invalid-platform/THIS_PLAYER_NAME_IS_DEFINITELY_TOO_LONG_TO_BE_VALID_123456789` |200; arbitrary name/title and loading, canonical self |API400 VALIDATION_ERROR unsupported platform|
| same existing player `?view=detail` |200; same title/loading shell; X-Robots-Tag:noindex; header canonical to base |detail is selected only in client from view query|
| `/players/steam/kwonyeoungeun/matches/37495b2e-b564-4c72-9292-4a95870a942e` |200; no h1; main only 경기 기록을 불러오는 중; same title as player; X-Robots:noindex |match200 ready with participants, Savage_Main,1391s|
| same match route `/not-a-valid-match-id` |200; identical loading main/title; X-Robots:noindex |API404 MATCH_NOT_FOUND|
| `/maps/erangel` |200; map h1 + loading map; no aggregate counts; no HTML OR HTTP canonical |API200,564 collected matches,36,763 landings,34,459 deaths|
| `/maps/not-a-map` |404; framework robots meta noindex; correct HTTP failure |API404 MAP_NOT_FOUND|
| `/compare` |200; comparison form + add two players message; header canonical /compare |valid empty comparison tool|
| `/compare?p=steam:kwonyeoungeun&p=steam:WiskyNINJA` |200; both player names, loading labels, all em-dash table; title names vs; header canonical strips all p |one current existing, one actual missing|
| `/compare?p=invalid-platform:...` |200; empty comparison tool, invalid platform ignored |parser deliberately ignores unsupported platform|
| `/patch-notes`, `/weapons`, `/leaderboards` |all200; distinct localized title/h1 + loading text; no real list/ranking rows in initial HTML |client-only query hooks|

English player/map/compare probes behave equivalently with English body copy. Every local3100 equivalent had the same status/content semantics as live. All probes completed within0.3s, showing the shell does not wait for product API data. Known ready-match/map API data disproves the idea that these observed initial loading shells were caused by a temporary upstream outage.

## Findings and proposed implementation boundaries (no implementation performed)

| Priority | Exact source locations | Current behavior / impact | Proposed correction and required verification |
|---|---|---|---|
| P1 |`apps/web/src/app/[locale]/(armory)/players/[platform]/[playerName]/page.tsx:13-23`; `PlayerPage.tsx:272-303`; `apps/web/src/v2/data/usePlayerData.ts:30-40` |Server only builds metadata/client component. Definitive API404 eventually becomes a client SystemScreen inside document200. Invalid platform/name also200. Actual WiskyNINJA illustrates soft404, beyond inference.|Validate route shape before emitting metadata; resolve identity before response/stream; known true absence -> notFound404. Do not turn UPSTREAM errors, rate limits, protected data, or pending into missing. Check live/local Googlebot raw HTTP and hydrated screens.|
| P1 |`.../matches/[matchId]/page.tsx:10-18`; `MatchPage.tsx:35-40,62-90`|Existing and absent matches both initial loading200. Client404 message cannot retroactively change document status.|Fetch minimal stored match detail on server and emit true404 for MATCH_NOT_FOUND before streaming. Existing ready/pending/partial matches remain valid. Only classify authoritative missing response as404; upstream failures use temporary availability response.|
| P1 |`.../players/[platform]/[playerName]/page.tsx:21-22`; `usePlayerData.ts:35-40`; `PlayerPage.tsx:305-329`|Even cached known player initial HTML is loading checklist and no gameplay stats; detail identical. Crawlers require JS to get actual content.|Bounded server data loading + React Query dehydration/initial data; render minimum useful identity/season/recent-match summary in HTML without waiting for expensive weapon/telemetry jobs. Existing loading gate must not hide all server-resolved summary from initial response. Do not merely add more metadata to unchanged shell.|
| P1 |`.../maps/[map]/MapPage.tsx:12-14`; `.../compare/ComparePage.tsx:34-42,64-71`; `.../patch-notes/page.tsx:12-13`; `.../weapons/page.tsx:11-16`; `.../leaderboards/page.tsx:23-27`|Map ready564 sample omitted from HTML; compare table placeholders; public list pages only loading. API requests begin in browser.|Seed lightweight already-available map/list/compare data on server and hydrate same query keys. Keep original UI. Genuine empty new-season rankings or zero-sample map are valid200 and must render truthful empty context; not404.|
| P1 |`.../maps/[map]/page.tsx:12-18`; `apps/web/src/og/metadata.ts:18-23`; `apps/web/src/seo.ts:7,65-72`|Valid map has no canonical/hreflang in metadata and not covered by header allowlist. Incoming raw map variants may duplicate.|Add validated map path canonical/hreflang consistently in HTML and headers; canonical valid slug only. Retain unknown-map404 behavior.|
| P2 |`.../players/[platform]/[playerName]/page.tsx:18`; `.../matches/[matchId]/page.tsx:14`; `og/metadata.ts:14-22`|All matches for same player, player main and detail share exact `${name} | PUBG Insight` title; description does not identify match.|Descriptive match title with player + replay/match + date/map (stable ID fallback when pending). Keep base/detail canonical agreement according to selected indexing policy, and unique match identity when matches become indexable.|
| P2 |`.../compare/page.tsx:18-21`; `seo.ts:65-72`|Meaningfully different player comparisons get unique names-vs-title but canonical always generic /compare.|If public comparisons are intended to index, canonicalize normalized valid p tokens consistently in metadata/header/hreflang, excluding tracking/irrelevant params; if tool-only policy is deliberate, generic canonical is expected and GSC duplicates must not be called a bug. Parent owns this product-policy decision.|
| P2 |`.../players/.../PlayerPage.tsx:260-303`; `.../matches/.../MatchPage.tsx:62-90`; `.../maps/.../MapPage.tsx:14`; `.../compare/ComparePage.tsx:69-71,81-83`|Client distinguishes missing vs errors well in player/compare copy, but HTTP remains200 for both; no dynamic temporary failure status at document layer.|Preserve client distinctions and add server status handling: authoritative missing404; temporary API outage with no useful cached content503 + Retry-After + no-store; existing useful stale content may remain200 with honest freshness. Do not use noindex/404 to hide temporary service trouble.|

Path ellipses above expand under `apps/web/src/app/[locale]/(armory)`. Parent handles exhaustive noindex/robots removal inventory separately.

## Hydrated browser fixture results

All13 document statuses remained200, exactly as the initial server response. Missing player displayed '플레이어를 찾을 수 없습니다'; upstream503 displayed 'PUBG 공식 데이터를 받지 못하고 있습니다', with automatic retry wording. Missing match displayed '경기를 찾을 수 없습니다'; upstream503 displayed '경기 기록을 불러오지 못했습니다'. Compare404 and503 produced different per-player messages ('찾을 수 없습니다' vs '불러오지 못했습니다') and em-dash metric table. Delayed player/map/compare retained loading states. Valid empty map displayed '아직 수집된 경기가 없습니다' as200. Pending match (valid shape, participants empty) displayed '경기 분석 중',0participants and analysis-pending spatial message as200. Pending player fixture intentionally supplied pending identity while other datasets were unavailable; it showed1/8 complete, failed secondary rows and0/16 analysis, so it validates state/copy mechanics, not a fully realistic queued production snapshot.

No fixture proves a real prolonged production queue, actual Google renderer wait behavior, or eventual Google indexing. Query parameter robots state was recorded, not changed.

## Status/rendering guidance sources

Google explicitly separates crawling/rendering/indexing, notes app-shell content requires JavaScript, recommends server/pre-rendering and unique titles: https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics . Google documents200 error/empty content as possible soft404,4xx as absent and5xx as temporary server failure/crawl slowdown: https://developers.google.com/crawling/docs/troubleshooting/http-status-codes . These support the distinction above; they do not establish which exact GSC excluded URLs are these cases without the URL export.

## SSR implementation caution

`apps/web/src/api/client.ts:13-16` uses localhost3000/NEXT_PUBLIC_APP_URL on the server, while production product API is internal separate container. Existing `apps/web/src/og/render.tsx:40-64` demonstrates generated OpenAPI client with API_INTERNAL_URL and forwarding validated Apache X-Real-IP. SSR must preserve this trust/rate-limit boundary and bounded timeouts. Do not blindly reuse public browser-relative API fetches from server or start slow ingestion/weapon/combat jobs just to generate metadata. The OG helper itself has render-specific retries and should not become a casual cross-boundary dependency.

## Complete own-code robots inventory and correction

| Original location | Behavior | Result |
|---|---|---|
| apps/web/src/seo.ts:11,64 | auth/account/admin plus every match and player ?view noindex | public match/detail exclusions removed; named auth forms/private/token utilities retained and individually tested |
| apps/web/src/proxy.ts:23 | emits X-Robots-Tag from above policy | public content no longer excluded |
| apps/web/src/app/[locale]/lab/layout.tsx:9,18 | index:false,follow:false; production notFound unless lab enabled | fixture-only exclusion retained, verified separately |
| infra/apache/fallback/busy.html:6 | noindex on transient outage | removed; separate Apache document deployment required |
| apps/web/src/app/robots.ts:8-9 | allow /, disallow /api/, sitemap | public crawling remains allowed |

Other literal references are comments/type declarations in seo.ts:1,10,57,61,63,65; robots.ts:5-6; proxy matcher:30; policy regression tests. No executable robots directive found elsewhere in tracked backend/tools/.github/Next/parity config. Framework-generated noindex remains on genuine404 or server errors: installed Next app-render.js279-287 and make-get-server-inserted-html.js43-46. Own notFound sites: i18n.ts10, locale layout34, lab18, catchall8, map validation, and new confirmed-absence server guards. No temporary API error is converted to notFound. This is deliberately not removal of correct error-page exclusions.

Retained utility exclusions audited individually in both locales: login,signup (authentication forms); reset-password,verified (token flows); welcome (signed-in consent/setup); account; admin/users,admin/notices,admin/patch-notes. They are not player/match/statistics ancestors. Semantic p/view=detail/shard remain because user allows removal only with full harmlessness proof and they change content; tracking/control/token query values are not canonical identity.

## Implemented local verification

Final production build/typecheck and projectctl verify-ui PASS. Policy11tests and SSRdata6tests, existing OG/accessibility coverage pass. Existing static landmark check follows moved client root and verifies shell delegation; no assertion weakening. Public SSR uses request-scoped generated client, validated X-Real-IP, no cookies/tokens, bounded8second per-request deadline, React Query hydration with existing query keys and analysis gate. Existing ready content renders; pending/empty content remains honest. API network/503 failure is never classified missing. Auth data is not hydrated.

Actual curl.exe -A Googlebot -D headers -o initial.html: valid player/detail/match/map/compare/notices/weapons/leaderboard200, public noindex absent, HTML canonical present; absent WiskyNINJA, invalid platform and absent match404 with framework error exclusion. Match/detail titles now distinct. Expanded sitemap34URLs all200/no redirects. Desktop/mobile+landscape8contexts and20routechecksPASS after expanded changes. Raw initial HTML/headers remain outside repo under seo-fixed; initial34probe/7API/13fixture baseline under seo-ssr.

Limits: Googlebot UA is response testing, not actual crawl/index proof. GSC category counts lack URL exports, so cannot map each count to a specific fix. Cold ready-player full SSR took11.3seconds locally via production public API; warm detail0.63s/match1.15s; hydration trades initial response latency for initial content, and optional slow data can retain the existing loading gate. Temporary unavailable primary data still uses the existing retry/loading page rather than false404. Physical devices/real signed-in flows remain unverified. Independent final review retry was unavailable due model capacity; parent reviewed typed boundaries and exercised executable gates/curl/browser regressions.

## First production acceptance and correction

Webcfb345b deployed healthy with9smokeURLs200 andAPI/PGidentitiesunchanged; fallbackdocument copied with backup. Live58routevariants and34sitemapURLsPASS; liveGooglebotcurl12cases confirms true404 and public200/canonical/noindex behavior. Browser caught React418 from UTCserver/KSTbrowser date text after introducing SSR. Public notice/ranking/player/detail/combat/match date formatters now explicitly Asia/Seoul, matching existing service/date convention; midnight-boundary regression added. This corrective release requires fresh live browser acceptance.

## Final live acceptance

Web2a9b89c3f9536be2d79833ed4e464fa99f1c555a healthy, canonicalARM64release9URLs200, API/PGcontainer identities unchanged. Rollbackcfb345b; prior originalUIrollbacka62b027. Updated Apachebusy document has0noindex occurrences; apachectlconfigtestSyntaxOK. Final production Edge8contexts at1440/1024/390/844landscape in dark/light +20HTTProutechecksPASS with0pageerrors after datefix. History account data uses isolated frontend fixtures, not real session certification. Final58routevariants +34sitemapURLsPASS. Code pushed toorigin/main2a9b89c; closeoutmetadata commit follows.

| Googlebot curl case | Before | After |
|---|---|---|
| Existing player |200loadingonly|200realSSR,canonical,no publicnoindex|
| Detailview |200noindex,same title|200indexable,view=detailcanonical,distincttitle|
| Existing match |200loadingonly,noindex,same title|200realmatchSSR,selfcanonical,unique title|
| Missing player WiskyNINJA |200|404|
| Invalidplatform |200|404|
| Missingmatch |200|404|
| Map |200no canonical/loading|200realaggregateSSR,canonical|
| Regionalranking |200clientloading|200realSSR,shardcanonical|
| Comparison |200loading,canonicaldropsp|200SSR,normalizedpidentitycanonical|
| Sitemap |16URLs|34URLs,all200,noredirect|

Production measured player0.62s/detail0.94s/match0.28s on initial postdeployprobe; coldlocal11.3s remains a recorded latency limitation rather than a guarantee for arbitrary players. True404/frameworkerrors retain automaticnoindex; auth/private/token utilities and lab exclusion remain individually audited. Pending/empty public successfuldata stays200/indexable; temporary API failure is not made404. GSC exact exampleURLmapping and eventual recrawl/indexing are not certified by these tests. Owner can re-inspect affected canonical URLs and resubmit sitemap in SearchConsole.
