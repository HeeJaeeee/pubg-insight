# Player search load stall / red weapon-parts steps fixed - 2026-11-24 KST

Web f7e3e59 released (prev 9534fb4, smoke 200, evidence `.agent/evidence/2026-11-24-web-release-player-load.log`). Causes (live-verified): for a first search the summary waits for the security check (428) while `/weapons` and `/matches` were read in parallel and answered 404 PLAYER_NOT_FOUND (final, not retried) -> red steps; a stale player was seeded by grant-less SSR as fresh for 5 min, so the browser never re-read it and no refresh was queued -> old data until manual refresh; SSR section reads held the timer-less route loading screen. Fixes: sections enabled after the summary answers; grant-less stale/pending SSR seeds marked outdated (player page only, compare unchanged); stale summary re-read every 3 s (max 20), sections re-read with the grant once and again when updated_at moves; SSR reads capped at 2.5 s.

Open: a stale player now always triggers the (normally silent) security check on open - that is the only way the refresh can be queued (ADR 0009). The page opens with stored data and updates in place (gate hold removed: partial reveal opens fully analysed players anyway). The live grant path could not be completed in the automated browser (Turnstile refuses automation); owner check in a real browser: open a stale player, confirm "최근 갱신" moves without pressing 전적 갱신. Unverified residual: per-IP poll fan-out vs `general` 120/min and `player-summary` 30/min (pending poll 1.5 s = 40/min) may still 429 during long analyses.

Current task/step unchanged: `turnstile-prewarm-20261106` / `tp-live-verify`.

---

# Host security upgrade, event MPM, reboot, Redis rotation done - 2026-11-12 KST

apt upgraded, kernel 7.0.0-1013-oracle running, Apache on event MPM + php-fpm + HTTP/2 (pubginsight only), Minecraft and the systemd Discord bot restored, Redis password rotated, 7 containers healthy. Evidence: `.agent/evidence/2026-11-12-apache-event-mpm-reboot.md`. CVE-2026-98432 patched status is unconfirmed (kernel advisory, no Ubuntu mapping found).

Open: owner rotates Discord bot token and RCON password (both printed during the session); Redis password no longer appears in any process argv or docker Cmd (compose edits in repo + host, evidence file); container Env still holds it (root-only); production.env PUBG_INSIGHT_IMAGE_TAG now 4c2b70c (stale 1c61afa broke workers once); `ss-dns-switch` still needs a fresh-client check.

---

# Admin traffic summary released - 2026-11-12 KST

Slow-site investigation: the Cloudflare proxy path was the bottleneck; DNS-only done by the owner 2026-11-11 (ADR 0012), Web Analytics beacon live (token in layout.tsx), prefork spare servers raised, `*.sh`/`infra/ops/**` forced LF. Admin traffic panel released: backend and web 4c2b70c, host timer `pubg-traffic.timer` enabled. Evidence: `.agent/evidence/2026-11-12-admin-traffic-rollout.md`.

Open: owner visual check of the panel on /admin/users; Apache 2.4.58-1ubuntu8.18 update + reboot-required + event MPM/php-fpm (owner wants these last, needs approval); Redis password is exposed in `ps` via `rq` worker URLs and in `docker inspect` of the redis container (rotate, move to env); this PC still resolved the old Cloudflare IP (verify on a fresh client); top_paths lists `/:id` for robots.txt/sitemap.xml (add words), minors deferred in the SDD ledger (.superpowers, ignored): empty-window 1970 label, 403 parity tests, per-poll Redis client.

---

# Read-only crawler budget trace — 2026-11-09 KST

User-requested `tp-crawler-budget-trace-20261109` investigation complete; application code/config/deployment unchanged. See `docs/reports/2026-11-09-crawler-api-budget-trace.md`. SSR/OG forward only trusted IP, no grant; all HTTP ProductService instances default acquisition off and check an IP/resource/expiry-bound Redis grant. All upstream sites and enqueue paths are guarded. Ordinary grantless page crawling does not acquire PUBG data, but still costs database/analytics/render CPU. A client that solves Turnstile and obtains a grant can acquire; scheduled trusted jobs are independent.

Fresh: verify-data 6 PASS, web acquisition/SSR/browser helper suites 28 PASS, backend non-HTTP acquisition 4 PASS. Full HTTP case blocked at Windows asyncio socketpair initialization before API dispatch (faulthandler evidence); not marked passing. Workspace-local ignored temp/cache resolved uv/Vitest filesystem errors. Source matches the user-supplied deployed backend `f616fa3` and web `0b0fe0a` tag commits (full src diffs empty), but no live SSH or before/after PUBG counters were available. No exact historical zero-call claim.

Current task/step unchanged: `turnstile-prewarm-20261106` / `tp-live-verify`. NEXT EXACT STEP: resume its existing real-browser acceptance when available; the crawler source audit does not complete those UI checks. Preserve unrelated `tools/week6_lab.db`.

---

# Current state 2026-11-07 18:20 KST

Production: web `c0c3c33`, backend `bdfd198` (api, 2 match workers, metered worker), all healthy; maintenance mode (ADR 0011) is implemented and OFF; operator commands: `docker exec pubg-insight-api-1 /app/.venv/bin/python -m pubg_insight.serving.maintenance status|on --minutes N --message "..."|off`. Disk 75% (50 GB free) after back-fill and `VACUUM FULL` (database 32 GB). Details: `docs/reports/2026-11-07-slow-first-analysis-crawl-audit-and-capacity.md` sections 9-12.

Open: Cloudflare ECH is the likely cause of `ERR_ECH_FALLBACK_CERTIFICATE_INVALID` (owner must switch it off in the dashboard; check DoH for `ech=`); web heap growth undiagnosed; weapon-ranking query spills 13 GB temp; Redis password rotation recommended; crawler policy (robots, Cloudflare rules) offered not applied; short-job 1.5 s overhead (read `job setup` log lines).

---

# Crawler budget / rate-limit release COMPLETE — 2026-11-06 KST

Web/API/both worker services run 1c61afa3a047fcd2cc1ad135802a6e5a2dd10073. Canonical backend+web release exited0 with new successful OCI daily backup, additive0011 valid/ready index, health/smokes/admin401 and unchanged production PG/Redis identities. Web rollback2a9b89c; backend rollback41d493e; retain both consumers on rollback. Dedicated noninteractive acquisition widget/keypair live; login key preserved. Production image tag persisted in root-only env.

Live anonymous/forged acquisition428/no-store, coldHTML200, zero cold-player rows, foreignOrigin403, malformed400; ordinary/GPTBot/l9scan origin probes allHTML200/API428 after temporary UA deny retired(configtest/reloadPASS). Keypair matches running Web; public acquisition key built. Four services healthy/restarts0 at acceptance. Actual live home desktop1440/mobile390 has no pageerrors/overflow; screenshots inspected. Actual successful production Turnstile token exchange was not exercised by this worker; fixture browser flow and real configured pair verified. Long-term520/521/OOM eradication is not claimed.

Fresh fullbackend430PASS; ops/inventory233PASS; fullParity23PASS; Trivy0HIGH/CRITICAL+secret; ordinaryRQsingle0.123s,batch0.685s,failures0;65s budget actual61s wait CPU0.000058s. Quiet capacityPASS(total403.4MiB,authp9575.8ms). First capacity auth123.99ms failure during concurrent scan/tests retained. Exact old split-image rollback/return in isolatedQA preserved manifests+dependencyIDs.

Compose assigned match consumer worker-2, so both archive/patch-note systemd units now resolve Compose service names; RED2/GREEN233, systemd verify/import probesPASS, no sync triggered. API/Web candidate image IDs remained exact pre-scanned images. Temporary secret staging removed. OwnedQA namespace containers/network stopped after label verification; volumes retained. User-operated preview3100 untouched.

CONCURRENT FOLLOW-UP: Another worker added user-approved turnstile-prewarm-20261106 and changed HumanVerification/HomeScene/HeaderSearch/human-dialog test/ADR0009 while this release ran. These changes are NOT in deployed1c61afa; preserved and excluded from this worker's commit. Current pointer now tp-release. NEXT EXACT STEP: follow-up owner must finish its fresh UI/build/browser gates, then archive/commit its own new source and run canonical web-only release. The in-flight crawler release has settled. QA source/env retained at /tmp/pubg-insight-parity-20261106 (services stopped); accepted release source/logs /tmp/pubg-insight-release-1c61afa. Do not re-deploy backend or rerun migration for Web-only follow-up.

Evidence: .agent/evidence/2026-11-06-production-acceptance.json, live-boundary-keys.log, release-final-state.log, full-parity.log, backend-linux-full.log, split-rollback.json, capacity-final.json, ordinary-wait.log, release-cleanup.log (same date prefixes).

--- Earlier snapshots below are historical ---



## Release acceptance and activation started

Quiet capacityPASS: webp9532.2ms,API37.0ms,auth75.8ms,PG0.292ms,Redis0.171ms,total403.4MiB,combined workers101.2MiB; allHTTP errors0. Exact existing production split Web2a9b89c/backend41d493e rollback and return to candidate passed in QA; database manifests and PG/Redis identities remained equal. Parity23PASS after return. Production Compose worker definitions synchronized preserving Web pin and other settings; dedicated secret env added, archive unit updated. First config precheck found absent inherited image-tag env and restored its own file change before any activation; explicit candidate tag config passed. Canonical backend release now running, taking required fresh backup before migration/activation.


## Fresh Linux acceptance

Exact1c61afa ARM64 images built, SHA256 archive matched. FullParity23PASS on isolated project/network/volumes; BetterAuth CLI owns QA auth migration and Alembic0011PASS. Fullbackend430PASS after repairing endpoint inventory assumptions (precise428/no-store, valid map key, absent data404 and refresh-unavailable503). Both images Trivy ignore-unfixed HIGH/CRITICAL+secret zero. Ordinary forkedRQ fixture single0.123s/batch0.685s,zero failures and live calls. Ordinary child budget wait61.000s CPU0.000058s against65s budget. First capacity run overlapped scans/tests, authp95123.99ms exceeded100ms; allothermetrics passed, no threshold relaxed. Quiet rerun pending. Application release still not activated.
# Current continuation 2026-11-06

## Continuation update — dedicated automatic verification and isolated acceptance

Created a dedicated Non-interactive Turnstile widget for pubginsight.com, without pre-clearance. Acquisition uses NEXT_PUBLIC_PUBG_ACQUISITION_TURNSTILE_SITE_KEY and PUBG_ACQUISITION_TURNSTILE_SECRET_KEY; existing login keys remain independent. Secret stored root-only and production.env backed up before merge. Images have not yet been activated.

The user manually started the preview after automatic launch was rejected. Actual Edge browser1440/390 automatic fixture flow passed: SSR200, one grant,6 proof retries each, zero runtime errors/overflow. This is not a live Turnstile token acceptance claim. Dedicated-key regressions, canonical UI and optimized build passed.

Fresh ops/projectctl220PASS. Corrected obsolete384m test expectation to the approved1024m baseline; both384m and1536m negative controls still fail. Account-route principal overrides now restore between tests (combined41PASS).

Full Parity on the shared OCI host must use a separate COMPOSE_PROJECT_NAME, network and both named volumes; no production volumes/environment are mounted. Compose namespace overrides retain production defaults. verify-parity --network checks exact expected network membership; wrong-network negative control fails. Remaining: isolated fullParity/ordinaryRQ and release gates, then authorized canonical deployment.

NEXT EXACT STEP: isolated fullParity using separate project/network/volumes; then canonical backend/web release. User preview3100 remains running; do not stop it.

--- Historical snapshots below ---
PREDEPLOY SETTINGS AUDIT 2026-11-06: Cloudflare account UI lists only2Managed widgets for other sites; no PUBG Insight widget. Unsaved Add Widget form prepared: name PUBG Insight acquisition,hostname pubginsight.com,Non-interactive,no pre-clearance. Widget NOT created,keys NOT issued/configured. Production web reports secret nonempty/not officialtestsecret/testModefalse/internalAPIconfigured; validity/pairing unknown. Required next: dedicated widget and secure key pairing, then outstanding actual browser/Parity acceptance and authorized release. No deployment performed.

USER UPDATE 2026-11-06: Explicit authorization to deploy using automatic Turnstile verification. Do not ask deployment permission again. Official docs support non-interactive widgets (no clicks), unlike managed; inspect active widget configuration and select non-interactive for acquisition while preserving auth configuration. Actual browser/fullParity release gates remain unresolved; do not bypass prior automatic-review rejection. No deployment performed in this continuation.

# Crawler budget protection IMPLEMENTED / acceptance PARTIAL — 2026-11-06 KST

Current crawler-budget-errors-20261106/cbe-verify, BLOCKED on actual browser + fullParity/release acceptance. Branch codex/crawler-budget-protection; previous uncommitted rate-limit changes and tools/week6_lab.db preserved. User selected guest+human verification. ADR0009/plan/report are authoritative. Do not restart completed implementation.

LIVE: Apache temporary GPTBot/l9scan restriction on player/compare/product/OG API routes, configtest+reload+7probesPASS. Actual recent5min GPTBot player requests198all403; ordinary browser player200. Host backup /etc/apache2/sites-available/pubginsight.conf.before-crawler-20261106. NO Web/API image, production schema, commit or push activation. Do not remove containment until application boundary is accepted/deployed.

SOURCE: real HTTP ProductService read-only absent IP/resource-bound600s randomRedis grant; Next verifies Origin/Turnstile action+host and issues grant; browser-only challenge on428 or pending/stale stored response; bounded retry, parallel grant reuse, expiry/cancel/navigation lifecycle. SSR/OG no grants, coldmatch does not falsely404 before human-gated identity discovery. SQL-scoped player evidence preserves metrics; fullmatch unchanged.

EVIDENCE: new6backend+14web regressionsPASS, independent4material findings addressed RED/GREEN; UI/data6/contract3/security7(auth47)/ingestion4/build+TS PASS; changedbackendRuff and3filemypyPASS. IsolatedPG18.6/Redis8.10.1 migration0011 and realHTTP grant/no-write/no-queue validationPASS. Fullbackend428PASS2existingFAIL(admin403 in whole run; alonePASS; WindowsLocalParityDocker unavailable). Exact isolated Linux capacity probe initially8None.matchFAIL: existingHEAD idempotent contract isNone; testharness now requires complete persisted result without relaxing thresholds. GREENsingle0.082s,batch0.305s,failed0/duplicate1/queue0/liveNetwork0; ops22PASS. Not fullParity/ordinary forkedRQ acceptance. Production count diagnostic timed out3s read-only, no measured memory reduction claim.

BLOCKER: localhost Next preview server127.0.0.1:3100 was rejected by automatic approval review ('blocked by policy'), including AFTER user explicitly authorized it. Do not re-ask permission or bypass that rejection. Actual browser focus/mobile and productionTurnstile success remain unverified. DOM/server integration tests are not a browser acceptance claim.

NEXT EXACT STEP: use an allowed/user-operated preview execution path, recreate isolated QA dependencies if cleaned up, then validate actual challenge/cached/cancel/expiry/navigation/coldmatch screens and screenshot desktop/mobile. Obtain full LocalParity/ordinary forkedRQ/two-worker release evidence for the overlapping earlier rate-limit candidate; only then prepare canonical combined Web/API release with backup/rollback. Preserve outstanding failures honestly. QA containers/network/tunnel/localhostAPI cleaned up. Final fullPGsuite428PASS2sameFAIL. Final durable checkpoint written; fresh python tools/projectctl.py verify-state returned CHECKPOINT_MATCH. Summary .agent/evidence/2026-11-06-crawler-summary.json.

--- Earlier handoff snapshots (historical evidence) ---

# Crawler budget protection PARTIAL — 2026-11-06

Current crawler-budget-errors-20261106/cbe-fix, branch codex/crawler-budget-protection. User selected guest+human verification. ADR0009/plan binding. Server read-only acquisition boundary + scoped Redis grant validation tests44PASS; player evidence SQL filtering metrics equivalence suite52PASS. Web endpoint/Turnstile action+host/browser challenge tests8PASS; typecheck/build/browser pending. No production activation. Prior rate-limit recovery remains blocked on runtime acceptance; all existing uncommitted edits preserved. NEXT EXACT STEP: finish UI validation, challenge lifecycle regressions, full gates and independent review.

# Rate-limit recovery IMPLEMENTED / verification PARTIAL — 2026-11-06

Current rate-limit-cpu-fix-20261106 / rlf-verify (BLOCKED on runtime prerequisites; implementation complete). User approved changes; source/report docs/reports/2026-11-06-rate-limit-recovery-implementation.md, ADR0008 and plan. Ordinary RQ workers: metered1+match/backfill1,65s wait, bounded reset-aware retry+jitter and job cooldown with atomic admission. SQLAlchemy commit/close before HTTP/parse, atomic backfill writes; conditional pending/header/failure upserts with timestamp ownership and600s stale recovery. Bulk500 conflict-ignore evidence inserts; nonunique concurrent lower-name index20261106_0011. Production/parity/release/rollback/health/archive definitions synchronized. Host Compose sync preserving its Web pin is a release prerequisite; old image rollback retains both consumers. No deployment/migration execution/commit/push; original audit/user files and tools/week6_lab.db preserved.

Fresh evidence: focused226PASS; verify-data6/6PASS, contract3/3PASS, actual Compose render/Bash syntax+controlled activation/rollbackPASS; new tests+changed production RuffPASS. Independent review Important2 fixed with5RED->GREEN races; separate release env-tag regressionRED->GREEN. Fullbackend376PASS/2FAIL/31missingPGERROR/15existingSKIP (logs/XML .agent/evidence/2026-11-06-recovery-backend-final.*); failures capacityDocker missing and APIinventory403 in whole run (alonePASS). rootops218PASS/1FAIL: pre-existingHEAD api1024m vs securityexpect384m (baseline proof saved, unchanged). Existing7typing errors in jobs/product verified also in HEAD; core3 modules mypyPASS. Canonical verify-ingestion2PASS2FAIL due absentPG. Structural verify15PASS5knownhost/protocolFAIL, checkpoint freshnessPASS. No gates weakened and no newskip.

NEXT EXACT STEP: provision/access an isolated PostgreSQL18 + Redis8/Linux RQ/Parity test runtime, then apply additive migration and run DB concurrency/bulk/idempotence,65s/reset/cooldown timing,two-consumer health/drain, canonical ingestion/parity/capacity. Resolve/report existing suite expectation/type drift separately. Do not call this production CPU improvement or deployment acceptance. Prior blocked light-mode remains intact; do not restart DONE audit/implementation. Checkpoint and verify-state follow this record.

--- Historical handoffs ---

# Rate-limit recovery PARTIAL — infrastructure verified

Current rlf-verify. Actual production/parity Compose rendered with2workers. Release and rollback run both consumers, explicitscale1 and image/health checks; missingconsumer rejected; paritygate114testsPASS. ADR0008/runbook updated; operator must synchronize host worker definitions preserving Web pin before release. No deployment. First full backend369PASS15skip,31missingPGerrors,capacityDockerFAIL,2legacy doubles missing new repository methods(now corrected),APIinventory failed in whole run but passes alone (ordering/integration evidence pending). Ruff changedproductionPASS. Final full suite, baseline typing comparison and independent final review next.

# Rate-limit recovery PARTIAL — bulk SQL verified

Current rlf-infra. 53 targeted testsPASS; no per-event existence SELECT, chunk500 conflict-ignore inserts and nonunique lower(name) concurrent migration20261106_0011. Pending600s + upstream release and client cleanup verified. Source not deployed. Plan and ledger authoritative.

# Rate-limit recovery PARTIAL — 2026-11-06

User authorized implementation. Queue/wait/backoff/cooldown step verified; current rlf-db. 65s job wait; finite retries and terminal cooldown. No custom Worker/dequeue. Tests and remaining exact plan: docs/superpowers/plans/2026-11-06-rate-limit-recovery.md. Preserve old audit and tools/week6_lab.db. No production release/push.

# Rate-limit CPU audit — 2026-11-06 COMPLETE (report only)

User requested findings and proposed diff BEFORE code changes. Report: docs/reports/2026-11-06-rate-limit-cpu-audit.md. Product source/infra/DB/deployment untouched; tools/week6_lab.db preserved. _Waiter sleeps returned wait; >8s wait fails immediately, no demonstrated busy-spin. Existing RQ max3 retries at10/30/60 with scheduler; retry_after ignored, mixed queue may churn, terminal jobs can be newly enqueued. SQLite probe: discovery upstream transaction=false; match/telemetry/lifetime=true. lower(name) expression index absent from source migrations; evidence per-event SELECT exists despite indexed PK; global ranking aggregate separate API thread candidate, production62%SQL unidentified. Proposed metered1+match1, parent pre-fork cooldown, reset-aware backoff, transaction split, targeted index/bulk writes. Plans only, no bug-fix or production improvement claim.

Fresh verification: projectctl verify-data6PASS0FAIL. Targeted budget/RQ/service/capacity22PASS1FAIL (Docker engine absent). Diagnostic .agent/evidence/2026-11-06-rate-limit-cpu-probe.py assertionsPASS. verify-ingestion integration wait stopped after missing local PostgreSQL confirmed; BLOCKED, not passed. Existing hardcoded old migration head noted, gates unchanged. NEXT EXACT STEP: prior blocked light-mode/lm-verify with required real sign-in/device access. Incident implementation is a future user-directed task; do not apply the draft as an executable patch or silently deploy. Checkpoint and verify-state follow this record.

--- Historical handoffs ---

# Site fixes and expanded SEO COMPLETE

Web2a9b89c healthy;9smokeURLs200;API/PGidentitiesunchanged. Final58routevariants/34sitemapURLs and8browsercontexts/20checksPASS, UI/buildPASS. Original404/Englishnotice/history20 plus publicnoindex/canonical/SSR/true404 fixed. Apachefallbackupdated; timezonehydrationregression corrected. Codepushed2a9b89c; closeoutmetadata commit/push follows. Evidence docs/reports/2026-11-05-search-indexing-audit.md. NEXT EXACT STEP: previous blockedlight-mode/lm-verify requires real signed-in/physicaldevice access. GSCrecrawl remains external, no inventedindex acceptance. tools/week6_lab.db preserved.

# Expanded SEO ready for release PARTIAL

Current sf-seo-release. FinalUIgate/buildPASS, actualcurl true404+public200SSR/canonical/noindex checksPASS, sitemap34URLs200, browser8contexts/20routechecksPASS. Commit then canonicalwebrelease; also copy updated fallbackbusy.html on host (webimage alone insufficient). Thenlivecurl/sitemap/browser andpush. Report docs/reports/2026-11-05-search-indexing-audit.md.

# Expanded SEO implementation PARTIAL

User findings table delivered before code. Current site-fixes-20261105/sf-seo-fix: policy/canonical and typedSSRhydration corrections. Contract12f records semanticqueryretention (user says remove only if harmlessness fully proven). Original268b318livehealthy; no expanded SEO code yet. Preserve blocked light-mode anduntrackedDB; auditreport docs/reports/2026-11-05-search-indexing-audit.md.

# Expanded SEO audit PARTIAL

Original web268b318live verificationPASS. User supplied GSC duplicates34/redirect30/noindex19/soft4047/crawled-notindexed11. Current site-fixes-20261105/sf-seo-audit: inventory ALL noindex/robots, routecanonical/redirect/sitemap and GooglebotSSR/status; MUST report file:line/currentbehavior/fixplan table BEFORE source changes. Commit/deploy/push authorization persists. No further SEO product changes yet.

# Site fixes deployed; live verification PARTIAL

Web268b318healthy and9smokeURLs200;API/PGidentitiesunchanged;rollbacka62b027. Current site-fixes-20261105/sf-live: finish livebrowserchecks then sf-push. Source already committed; push user-authorized. SearchConsole actual exclusion reason unknown, never claim indexed.

# Site fixes ready for release PARTIAL

Current site-fixes-20261105/sf-release. FinalUIgate/build/typecheckPASS;8frontendfixturecontexts and20routechecksPASS; sticky-header overlap fixed, review accessibility finding corrected. Commit scoped source, run canonicalwebrelease to158.179.173.213, verify live thenpush (user-authorized). Evidence `.agent/evidence/2026-11-05-site-fixes.md`. Priorweb/rollbacka62b027;API41d493e2 untouched. SearchConsole exclusion reason unavailable; no indexing certification.

# Site fixes verification PARTIAL

Current site-fixes-20261105/sf-verify. Targeted11tests and build/typecheckPASS; full UI gate failed and must be diagnosed. Browser acceptance pending. User authorizes commit/deploy/push. Existing evidence `.agent/evidence/2026-11-05-site-fixes.md`.

# Site fixes 2026-11-05 PARTIAL

Baseline UI PASS, dotted404 and repeated generic metadata diagnosed; contract12e updated. Current site-fixes-20261105/sf-fix: write failing regressions then implement. User authorizes commit, web deploy, push. Preserve blocked light-mode and tools/week6_lab.db. Evidence `.agent/evidence/2026-11-05-site-fixes.md`.

# Account copy update — 2026-11-05 COMPLETE

Web a62b027 deployed healthy; seven smoke URLs 200, production build and TypeScript PASS, UI suite PASS. Account copy, line breaks and profile dates updated in Korean and English. Authenticated live screen not verified. API and PostgreSQL container identities unchanged. Rollback web 35db219. NEXT EXACT STEP: light-mode / lm-verify remains blocked on signed-in session and physical device.

--- Historical handoffs ---

# Repository-wide docs/history synchronization — 2026-11-05 COMPLETE AND PUSHED

DONE: user-requested full available206-commit history and all86baselineMarkdown audit,91currentMarkdown link/control validation, feature/design/API/operations/dependency corrections, explicit historical scope,4freshREADMEscreenshots. Content commit `4066cc801c7036ec80bee7e2b6a4fb4c9a833918` and preceding typography commits were pushed without force; `git ls-remote origin refs/heads/main` exactly matched localHEAD. Final closeout metadata is kept in the following commit and remote equality is verified again after its push.

Fresh checks: UIgatePASS, APIcontract3/3PASS, exact206commit index/86doc inventory/91Markdown linksPASS, independent final review no blockers, staged secret-pattern checkPASS. Strict Next expected metadata alone aligned with already-approveddc87060 pin16.4.1; oldNext/otherReact negative controls still fail. Whole verify15PASS/5FAIL retains existing hostNode/uv/pnpmNode/Docker/protocolCRLF issues, documented without weakening. No app/lock/dependency/test/infra/frozen-protocol change, no deployment. Existing tools/week6_lab.db untouched.

NEXT EXACT STEP: prior `light-mode / lm-verify`, BLOCKED as recorded on real signed-in account/admin/welcome and physical-device access. Do not restart completed docs/typography/research or invent credentials/device evidence. The pending patch before/after observation still waits on the next weapon patch. Current-status entrypoint: docs/CURRENT_STATUS.md; full available history: docs/CHANGELOG.md; baseline86document audit map: docs/DOCUMENTATION_INDEX.md; audit evidence: docs/reports/2026-11-05-repository-documentation-audit.md.

--- Historical handoffs ---

# Typography + queue notice — 2026-11-05 COMPLETE

DONE and deployed: web `35db219b7c8b47bed052a31e0be5aa3461296850`; previous/rollback `725323e29abe913c72f43cced7d856dbc509d4ca`; API/workers unchanged `41d493e2e8adfc93edcc5cb33561df665a395e34`. Korean=NanumSquare Neo, Latin UI=Pretendard, Latin display/numerals=Barlow Condensed. Queue sentence: 현재 대기열이 많아 분석이 평소보다 오래 걸리고 있습니다.

Fresh continuation: UI gate PASS; canonical release 7x200 and healthy; 36 live public views (1440/1024/390, dark/light), actual CDP font selection, no page errors/document overflow; search and mobile theme click PASS; English home and clean console PASS. One CRLF smoke-input rejection safely rolled back; server-side copied input normalized to LF, canonical rerun passed. No gate/source changes in continuation. No git push. Evidence `.agent/evidence/2026-11-05-nanum-square-neo.md`, raw local/live JSON and release log. Fonts and requested copy task complete; do not restart.

NEXT EXACT STEP: existing `light-mode / lm-verify`, BLOCKED as previously recorded: sign-in-only account/admin/welcome and physical-device checks need appropriate access. Do not invent credentials or claim those covered by the font/public-route QA. `tools/week6_lab.db` untouched.

--- Historical handoffs ---

# NanumSquare Neo final user amendment — 2026-11-05
IMPLEMENTED + VERIFIED, release next. Korean-only Neo; Latin UI Pretendard, display/numerals Barlow. Queue: 현재 대기열이 많아 분석이 평소보다 오래 걸리고 있습니다. Evidence .agent/evidence/2026-11-05-nanum-square-neo.md (24 local product views, actual CDP font selection, 4 fixture views, UI gate/build PASS). NEXT EXACT STEP: nanum-square-neo / nsn-release: commit reviewed source, existing web-only release script with automatic rollback, then live font/copy smoke. User supplied working SSH key location; no key contents read. API/push not authorized.

# NanumSquare Neo — 2026-11-05
User selected previously researched Neo. Implementation complete (UI/body/display/numerals via original static WOFF2; no OG font change). ADR 0007 and P18 12d updated; all five webfonts have 11,172 real modern Hangul outlines. Baseline UI 690 pass with documented SWC cache env, post-change UI/build/typecheck pass. NEXT EXACT STEP: nanum-square-neo / nsn-verify: actual desktop/mobile dark/light rendered review, then existing web-only release. User supplied deployment SSH key location during this chat; authentication confirmed, key contents never read. API/push not in scope.

# Font anti-slop research — 2026-11-05
DONE (research only, user-directed). Deliverable: docs/reports/2026-11-05-font-anti-slop-research.md. Community findings separate direct Korean opinions from overseas translations/reposts. Official 55-file audit across 8 font families: 6 families have all 11,172 modern Hangul outlines plus English/digits/51 compatibility jamo; SUIT=2,668 and Paperlogy=2,780, excluded. Evidence: .agent/evidence/2026-11-05-font-coverage.{py,json}, .agent/evidence/2026-11-05-font-licenses.json. Fresh consistency check PASS for all 55 files. WOFF2, browser shaping, actual app typography and italic not certified. First comparison: IBM Plex Sans KR; Gothic A1 if full 100-900 weights required; NanumSquare Neo for different Hangul shapes. No approved font choice or application/font/dependency/deployment change.

NEXT EXACT STEP: existing light-mode / lm-verify (blocked as previously recorded; sign-in-only routes/real-device checks need access). Do not restart DONE research or implement a font change without a user instruction. Existing tools/week6_lab.db untouched. Legacy .ai-bridge/current-plan.md and agent-status.md do not exist in this checkout; durable state uses .agent and P18_PROGRESS.

# tour copy v2 - 2026-11-05
Live web 3c7cfbbc (rollback 0fa41497). Tour copy w/ **bold** + line break (translation key carries markup), smooth step scroll (rAF-followed highlight, reduced-motion = instant), 4 click-swallowing panes around the hole, Account side menu Tutorial button (resetTour -> default/favorite/recent player). Verified live on prod player page (copy, mid-scroll frame, dark-area click blocked). Unchecked: Account button (sign-in), mobile.

# patch 44.1 admin link - 2026-11-05
Live web 0fa41497 (rollback 6cdba67a), pushed. Prod DB: 44.1 (11338) status=review (prose-only LMG revert, 0 numeric changes, correct); owner must approve at /admin/patch-notes (new Account menu link). 42.3 also still review. Verified from fixtures: 42.3/43.1/43.2/44.1 golden tests.

# player tour released - 2026-11-04
Live web 6cdba67a (rollback 3167be87). First-visit tour (cookie pi_tour=v1), ADR 0006, contract 12c. Privacy policy has no cookie line: owner decision pending, text not changed. Hard-to-verify: mobile dock layout, light theme card.

# guest buttons + auth cleanup - 2026-11-04
Live web 3167be87 (rollback 6b2f7283). Member-only buttons (favorite, save image, save comparison) visible to guests, click -> login?next=<current path+query> (useLoginGate; no-op while session pending). Tutorial draft waits for approval: docs/plans/2026-11-04-player-tour.md (task player-tour, blocked).

# light white paper - 2026-11-04
Live web 6b2f7283 (rollback 68eb7d72): light canvas white, plain Stage heroes + bars band + loadout white, bars amber/yellow/grey, dark loading rings; only photo heroes stay dark (Stage `dark` prop). Unchecked: account/admin/welcome (sign-in).

# light-mode sweep - 2026-11-04
Live web 68eb7d72 (rollback e9862eb1): recent-matches band dark island, loadout section white (--v2-white). Unchecked: account, admin, welcome (sign-in).

# light-mode remaining screens - 2026-11-04
Live web e9862eb1 (rollback b9164846): recent-match row art dimmed. Remaining unverified: account/admin (sign-in), privacy/terms.

# light-mode rework + default dark - 2026-11-04
Live: web b9164846 (rollback 860d6e35), api unchanged 41d493e2. Photos/heroes are dark islands in light, yellow only as fill (signal-text = ink on paper), default theme dark (unset = dark, "system" explicit). lm-verify still partial (see workplan blocker).

# api-health-states closed - 2026-11-04
Live: api 41d493e2 (rollback 68941c18), web 860d6e35 (rollback 688afa0f). Compare rank-failed state, mobile search header mark-only (<=480px), light inactive mode strip, light match hero wash shipped. Pre-season: decided no API change (contract 12b). Current = light-mode lm-verify (PARTIAL, see workplan blocker). Kakao/NA empty boards: refresh jobs run (11:09 UTC), PUBG returns nothing for them yet.

# api-health-states released - 2026-11-04
Live: api 41d493e2 (rollback 68941c18), web 688afa0f (rollback 41d493e2 / 87b582b7). Evidence .agent/evidence/2026-11-04-api-health-states.md. Open: ahs-offseason (is_offseason flag + OpenAPI), ahs-compare-ranked. Another session has uncommitted weapon-modding entries in workplan.json/checkpoint.json: do not sweep them.

# api-health-states implemented - 2026-11-04
Committed locally, NOT released. Next: ahs-perceptual screenshots, then web release. Live check: kwonyeoungeun seasons/current = season 44 all modes 0 rounds, ranked game_modes [] (reset path confirmed). Web: leaderboard season label + empty copy, identity Unranked fallback and rank-failed line, busy-screen cause (UPSTREAM/network/crowded), compare failed vs missing. Backend: 404-empty leaderboard cached 5 min (api deploy needs fresh approval). vitest 666 pass (asset-cache-policy baseline fail), tsc clean, pytest new test pass. light-mode lm-verify is PAUSED, not done. Open: is_offseason/upstream flag (ahs-offseason). Live check 2026-11-04: pc-as/pc-kakao/pc-na all season 44, 0 entries (Kakao stale 43 in report is gone).

# compare-weapon released - 2026-11-02
Live web d6289a84 (rollback ac0e5a0d). Not pushed. Hub 1:1, compare weapon race fix, weapon chips. Fresh-name race not live-reproduced.

# favorites-compare-devices released - 2026-11-02
Live web ea76510e (rollback 496bcf09). Pushed. Signed-in checks (favorite chips, recent line, 기기 count) still need the user's eyes.

# favorites chips + recent line + devices fix - 2026-11-02
Committed, NOT deployed/pushed (needs approval). Web only. Visual check needed after deploy: home compare box + compare page favorite chips, recent line, 로그인한 기기 count.

# flare frame fix + backend release - 2026-11-02
Live: web 496bcf09 (rollback 1c616752), backend api/workers 496bcf09 (rollback af90a8c8, no schema change, alembic 20261101_0010 unchanged, fresh OCI backup taken by the script). Extractor swap fix is now live; flare frame came from a global news-art box-shadow rule, fixed.

# patch dictionary + extractor swap fix - 2026-11-02
Live web 1c616752 (rollback ca72cac3): English patch-note dictionary from notes 31.1-43.2 (all-or-nothing, tests/v2/fixtures-patch-corpus.json). Extractor swap bug fixed in backend (extract.py) and committed, but the BACKEND IS NOT RELEASED (api/workers still af90a8c8); it only matters for notes ingested later. Flare icon frame the user reported: not reproducible (see ledger), waiting for the page URL.

# flare-art + patch-text-en - 2026-11-02
Live web ca72cac3 (rollback cf15e137): transparent Emergency Cover Flare render (namu.wiki, unofficial), English patch-note stat labels/units (v2/model/patchText.ts; unknown phrases stay Korean, extend PHRASES when new stats appear). Pushed.

# yellow-ink-map-slide - 2026-11-02
Status: implemented + committed, pushed; DEPLOYED 2026-11-02: live web cf15e137 (rollback b9f97cc), smoke 7x200. Live-checked: yellow link ink dark, mobile map slide renders. Still open: phone smoothness of the flicker (~1900 rects) needs a real device. :where() link reset fixes dark ink on all yellow link buttons (blast radius: single-class color/underline rules on anchors, e.g. .more, .source, .rowLink, now apply - intended styles). Home preview slide 3 "맵 분석" (apps/web/src/v2/scenes/home/HomeMapDemo.tsx, key Baltic_Main). vitest 654 pass (asset-cache-policy baseline fail). Open check: ~2000 animated rects (fill-opacity) on a phone; if janky use fewer groups or canvas. Slide title is "맵 분석", subline Erangel. Visual check pending: Docker build/production.

# Share cards (task share-cards) - 2026-11-02
Status: implemented and committed (5a47ebd, 0bd5ebf, aa1ded0, 4b5cce0, 2d94225); NOT pushed, NOT deployed (needs approval). Evidence: .agent/evidence/2026-11-02-share-cards.md.
Release needs: web image rebuild (next build runs only in Docker) AND compose change (web env API_INTERNAL_URL=http://api:8000) applied on the host. After deploy: curl og: tags, real Discord/Kakao paste, click 링크 복사 / 이미지 저장.
Concurrency note: another session committed in parallel today (3553225 swept in this task's staged match page rename; 2d94225 restores page.tsx).
RECOVERED + RELEASED (user-approved 2026-11-02): the 3553225 web release had left /players/<p>/<n>/matches/<id> at 404 for every id. Host compose web env got API_INTERNAL_URL=http://api:8000 (backup infra/compose.production.yaml.before-api-internal). Web 4474a39 released (smoke incl. MATCH/MAP/COMPARE/OG 200), then 8ea44cc (cards forward the Apache-set X-Real-IP; without it the API abuse control answered 503 ABUSE_CONTROL_UNAVAILABLE and every card was the fallback). Live now: web 8ea44cc, match page 200, og:image + twitter summary_large_image on player/map/compare/match pages, parts/map/match cards data-backed (max-age=600). The other session's badge + empty-screen changes are included. Rollback: web 35532258ce06b564c90507dba6e4ad65f72c43e2 (old compose kept). Release note: git archive from this Windows checkout carries CRLF; run web-release.sh through tr -d '
'. Known gap: some attachments (e.g. muzzle brake) have no PNG in /assets/attachments, so their card tile is empty.
share-cards-followups (2026-11-02, user-approved release): live web b9f97cc (also ships 18378fb map-lag/pending states). parts.json downloads were Apache busy.json during web OOM restarts; fixed by save-only-PNG button, raster map density layer, one /api/og/[kind] route, web mem_limit 1536m (prod plateau 750-850 MiB over 8x15-card bursts, 0 restarts). Part icons: public/og/icons PNG copies of registry webp art. Rollback: web 8ea44cc + mem_limit 768m backup (infra/compose.production.yaml.before-web-1536m) - 768m alone OOMs under bursts.
Resume after release: patch-notes-followups / pnf-beforeafter (blocked on the next weapon patch).

# 2D replay accuracy (task replay-accuracy)
Status: DONE and live. Commit 38f1e958 on main; backend + web deployed; 80/80 recent v2 matches re-parsed to v3. Acceptance numbers in .agent/evidence/2026-10-31-replay-accuracy.md.
Known limits: matches older than ~13 days (95% of v2) keep v2 routes (re-deploy flights still draw as a fast line; gaps over 60 s no longer slide). DB-backed pytest (7 tests incl. 2 new) never ran - no Docker; run them when Postgres is available.
Resume: patch-notes-followups / pnf-beforeafter (blocked on the next weapon patch). User action pending: approve 42.3 in /admin/patch-notes.

Demo repair: web 01d413eb live (demo replay dies at first death, revives ~542 s). Backend stays 38f1e958.

replay-verify: web c1b70703 live (living-player gaps interpolated). DB tests green on a throwaway Postgres.

patch-notes-by-weapon: UI done and committed, awaiting web release approval. Replay maps: Deston verified; Paramo/Haven/event modes unverifiable (no matches in retention).

patch-notes-by-weapon: web 7c626990 live (per-weapon cards with arrows).

home-demo-unify: web 109a42fe live (user confirmed smooth slide switch). Note: the built-in browser pane renders no frames when hidden, so timing/animation checks there are unreliable.

map-hotdrop: backend + web 64e08941 live (/maps/<slug>, /api/v1/maps). Open: weapon icons missing for some weapons in the map table; Paramo/Karakin thin.

home-polish-3: web 25538c23 live (notices in top bar, strip gaps, map subtitle, RPD/JS9/Stun Gun icon fallback). Strip gap and mobile menu width not visually checked.

# load-gate-flash - 2026-11-02
DEPLOYED (user-approved, deploys always approved): live web fbe973db, smoke 7x200, healthy. Failed polls with data no longer flash the failure screen; ETA >= 60 s shows "대기열 때문에 분석이 평소보다 오래 걸립니다". Not visually checked in browser.

# home-hscroll - 2026-11-02
DEPLOYED web ac0e5a0d, smoke 7x200. Cause: .v2-reveal > * has margin:-3px, so the full-width notice/patch strip wrappers poked 3px past the right edge on home. Fix: .v2-root overflow-x: clip (tokens.css). Live: scrollWidth == clientWidth.

# feedback-2026-11-03 released - web 527eee9c live (rollback d79d5501), smoke 7x200. 7 fixes + plan docs/plans/2026-11-03-light-mode-and-weapon-ranking.md. iOS white strip fix (theme-color + dark html/body) needs the user's phone check.

# match-picker marquee released - web edd21f93 live (rollback 527eee9c), smoke 7x200. Hover slide not visually checked.

# weapon-ranking + light-mode implemented 2026-11-03 - committed, NOT deployed. Needs BOTH web and api release. See .agent/evidence/2026-11-03-weapon-ranking-light-mode.md. After api deploy the first /weapons view shows a ~5 min 'compiling' state.

# NEXT EXACT STEP (light-mode / lm-verify): remaining checks = Korean render, replay/combat/map page/account/admin routes in light, dark sweep, real iOS device. Then deploy api then web (needs user approval).

# weapon-ranking + light-mode RELEASED 2026-11-03: api/workers 68941c18 (rollback 496bcf09, no schema change), web 68941c18 (rollback edd21f93), smoke 7x200 both. /api/v1/weapons/ranking answers ready=false until the ~5 min first aggregate finishes (verify it flips to ready). lm-verify items still open (Korean, replay/map/account/admin light, iOS device).

# light-mode feedback fixes 2026-11-03 (committed, not deployed): logo cut-outs dark, stage light (no spotlight/vignette/floor), vivid win/top10 bars, white match-row text on art, vivid HS/knock badges. Web-only release.

# web 3cc62ce5 live (rollback 68941c18), smoke 7x200. Light-mode feedback fixes.

# web 8bcd6c5d live (rollback 3cc62ce5), smoke 7x200: leaderboard-style /weapons, vivid light bars. NOTE: api container (384m limit) was OOM-killed 3x at 05:58Z and 2x earlier today 04:30Z (pre-existing, heavy player weapon analytics requests); consider raising api mem_limit.

# web 3d0d7bb2 live (rollback 8bcd6c5d); api mem_limit 384m -> 1024m applied on host (compose backup infra/compose.production.yaml.before-api-mem-*), api image unchanged 68941c18. Root cause of the OOMs not found (player weapon analytics loads full match events in memory); watch dmesg for oom-kill.

# web 11e3cdab live (rollback 3d0d7bb2): nav 무기 랭킹, compare primary-weapon spinner. smoke 7x200.

# web 5f27767e live (rollback 11e3cdab): light scrub bar, ranking footnote, bigger combat icons, search outline, 분석 tab, bigger %. smoke 7x200.

# web a649bcd2 live (rollback 5f27767e): unified wordmark emphasis. smoke 7x200.

# web aae221e9 live (rollback a649bcd2): logo text uppercase. smoke ok.

# web 87b582b7 live (rollback aae221e9): OG cards retry API (10s) and keep last good image. registry sha test flaked once in full run, passes alone.
