# Site fixes 2026-11-05

## Diagnosis and baseline
- context CHECKPOINT_MATCH, main a503613, only pre-existing untracked tools/week6_lab.db; preserved.
- Fresh projectctl verify-ui PASS (SWC_NATIVE_BINDING_CACHE=C:/Users/JaeHee/.cache/next-swc).
- Live web a62b027 healthy; SSH ubuntu@158.179.173.213 with existing key authenticated; key contents never read.
- Dotted URLs bypass proxy matcher `.*\..*`, so unlocalized invalid locale reaches stock 404. Ordinary unmatched path reaches branded catch-all.
- Search tool site/domain queries returned no results. This is not proof of Google's complete index. Google site operator limitations: https://developers.google.com/search/docs/monitor-debug/search-operators/all-search-site
- Public / and /en return 200 with SSR h1, WebSite JSON-LD, valid HTTPS canonical/hreflang Link headers, no noindex. robots allows public routes and sitemap returns 200.
- Four browser/bot UA probes return 200. UA substitution is not authentic Googlebot proof.
- Actual Apache logs show Googlebot UA at Google IP 192.178.4.5 fetching JS today 15:22 KST, robots 200 at 16:03; Google IP 192.178.4.192 fetched home 200 on Oct27 19:27. Log UA alone is not authenticated crawler identity; reverse/forward DNS pending.
- Concrete SEO weakness: same generic English title/description across main public routes, no HTML canonical (valid header already exists). Improve locale-specific public metadata without claiming index inclusion or changing existing share cards/noindex rules. Search Console status unavailable.
- Home currently merges default/favorite then five recent; history default/favorite names are filtered out upstream. Keep complete history independently so all twenty recent entries remain eligible.
- Browser plugin not available; use installed Playwright with Edge, no new dependencies.

## Approved user behavior / scoped design
Keep existing React/Next, typography, token colors, surfaces and motion. Home shortcuts: default row then favorite row. History is a separate latest-20 list (including default/favorite), opened on input focus, scrollable within available viewport, keyboard arrows/Escape and ordinary links. Preserve account-owned history (no new guest storage). English notice warning uses existing note typography, Korean remains original content. Unknown .html remains HTTP404 with branded localized page; assets and machine routes keep bypassing locale handling. Improve five public route metadata using server wrappers, preserving custom player/map/compare OG paths. No API/schema/dependency change.

## Implementation checkpoint
- Regressions observed failing for missing separate rows, missing history keyboard focus, missing English warning and dotted matcher bypass. Corrected Next16 test API name (actual installed API unstable_doesMiddlewareMatch) before obtaining the meaningful matcher failure. Metadata test failed before helper was added.
- Targeted regression11/11PASS; production build including TypeScriptPASS. Existing OG broad-pattern warnings and host Node24.19 vs pinned24.14 warning retained.
- Added localized public metadata on five routes, same canonical policy as existing headers. Home client moved unchanged except history filtering removed, server metadata wrapper added. No API/schema/dependency change.
- Full UI gate failed; diagnosis pending, do not claim full verification.
- Forward/reverse DNS for crawl-192-178-4-2.googlebot.com and crawl-192-178-4-5.googlebot.com exactly matched192.178.4.2/5. Log shows real crawler home200 today15:22KST plus JS200 at15:22:58. No robots/noindex technical blocker found; Search Console needed for actual exclusion reason.

## Final local verification
- Final production build/typecheckPASS after header-clearance fix; final projectctl verify-uiPASS. No gates weakened.
- Initial full gate found static main-landmark check still pointing at old route source. Retargeted to the moved HomePage and added checks that the metadata shell imports/default-exports it, preserving landmark coverage. Previous full run had695pass/1fail; final aggregate gatePASS.
- Independent read-only code review found unsupported aria-expanded on textbox; removed. No other concrete findings.
- Edge/Playwright local production build:8contexts =1440x900/1024x768/390x844/844x390 x dark/light. Default and favorite rows separated; all20history links including those two players; keyboard down/down/Escape, reopen, scroll and click20th(Kakao), manual typed Steam searchPASS. No page errors, no notice-page document overflow. Account/session/history are frontend fixtures, not real authenticated acceptance. Public local API reads forwarded to live; intended player fixture404 resource logs recorded separately.
- Actual screenshots manually inspected desktop dark, mobile light and landscape dark; English notice mobile light. First landscape screenshot exposed upward menu behind sticky header. Fresh assertion failed y4.625<header64; fix computes available top from header bottom. Final same assertionPASS, first item now visible below header, scroll retained.
-20HTTP/browser checksPASS:5ordinary/dotted404routes with brandedSystemScreen;10localized main page metadata URLs200/canonical/no-noindex;5machine/static resources200. Stock404 string may exist inside serialized framework payloads on normal pages, so checks target visible body and actual branded heading rather than whole-HTML substring.
- Local Next start requires HOSTNAME=127.0.0.1 in this environment to keep locale rewrite internal; first invocation without it looped. No product source workaround or gate change.
- Test fixture first lacked current consent version and correctly hit existing consent gate. Fixed only fixture to2026-10-01; no auth bypass or server auth mutation. SystemScreen intentionally does not render numeric code; QA checks HTTP404 + actual branded heading.
- Source/browser scripts and screenshots outside repo; raw acceptance `.agent/evidence/2026-11-05-site-fixes-local.json`. Search Console answer still unavailable; do not assert indexing fixed.

## Release pending
User-authorized source commit, canonical web-only ARM64 release, live checks and push next. Prior live/rollback web a62b0271b85e4f8b736dea4c892fb6ae2f542704; backend41d493e2 unchanged.

## Deployment verified
Source commit268b318bf2580119dcfd47ef0df01957dd8e9921. Source tar187566080bytes, local/remoteSHA256c360e04a3eacbf8fb2c9b82c60c69cf4b58f4424f6886f50b82531f104ceea0b matched. Canonical infra/release/web-release.sh on host, same-source ARM64 revision verified and healthy,9smoke URLs200. Web image sha256:f17001e03a482f401e865d8e884ef6c8ea9dc17b27595a939fb1f21fd18f3475. Rollbacka62b0271b85e4f8b736dea4c892fb6ae2f542704. API andPG identities asserted unchanged; worker/Redis uptime preserved. Release log kept outside repo at task visualization/site-fixes/release.log and on host/tmp/site-fixes-20261105-268b318/release.log.
First attempt rejected SHA input with CR before build or activation (Python Windows newline translation). Normalized only copied sha/smoke inputs toLF and reran canonical script; no gate or source changed. Second runPASS. Live browser verification and push pending.
