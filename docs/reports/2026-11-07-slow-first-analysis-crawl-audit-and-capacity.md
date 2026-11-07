# 2026-11-07 — Slow first analysis, crawl audit, web OOM and disk capacity

Scope of this record: what was measured on production (read-only unless stated), what was changed, what is still unknown, and which decisions belong to the owner. Secrets and the owner's address are deliberately absent. Times are KST unless marked UTC.

## 1. Summary

| Question | Finding | Evidence level |
|---|---|---|
| Was a new-player search slow because of Cloudflare? | No. The wait was the Turnstile solve (2.3-4.9 s measured in Chrome), 428 round trip about 0.5 s, verify 70-120 ms, grant retry 0.3-0.7 s. | Measured live |
| Why did first analysis take ~30 minutes? | A stack of causes, in order of measured weight: (1) root disk 100% (both match workers unhealthy, `pg_dump` and health probes failed with `no space left on device`); (2) per-job overhead of about 1.5 s (fork plus module import) paid by every job, including 15,585 header-backfill jobs and no-op jobs in 3.6 h; (3) CPU spent re-serializing telemetry three times; (4) PostgreSQL persist 2.6-4.2 s per match; (5) structure: each new player queues 32 full matches. | (1)(2)(4) measured on the host, (3) measured locally on synthetic data, (5) from code and counts |
| Did the 24 h crawl leak data or change anything? | No leak, no write and no acquisition within the tested surface. See section 3. | Log analysis plus live probes; not a penetration test |
| Did the crawl cause damage? | One availability incident: the Next.js web server exited with `JavaScript heap out of memory` at 07:17 (restart count 1, no kernel OOM). Cause of the heap growth is not yet found. | Measured |
| Is capacity safe? | No. The database grows about 5.2 MB per fully analysed match (48 GB for 9,316 full matches). Free space of 22 GB is roughly 4,200 more matches, about 130 new players at 32 matches each. | Computed from counts |

Verified facts, assumptions and open items are separated in each section. Anything marked **unverified** was not proven.

## 2. First-analysis latency: root causes

### 2.1 Measured

* Live stage timings of a full match job after the telemetry fix (37-45 k events per match): match document 0.3-0.6 s, telemetry download plus parse 1.1-1.9 s, normalize 0.8-1.1 s, persist 2.6-4.2 s, job 8-9 s with both consumers busy.
* In the 3.6 h after the last backend release the workers completed 15,585 `ingest_match_header_job` (median 1.85 s, 28,733 s in total, almost all worker capacity) and 168 `ingest_match_job`, of which 166 finished in under 3 s (already complete, no real work, median 1.56 s).
* A header job needs one HTTP call and a no-op match job needs no HTTP call, yet both cost about 1.5 s. Importing the job modules takes 1.56-1.8 s on a desktop (`python -X importtime`), so the first explanation tried was that RQ forks a work horse per job and the horse imports the job modules every time. **This was not confirmed** (see section 9): after the preload release the no-op jobs still took a median of 1.6 s.
* PostgreSQL: 48 GB; `damage_evidence` 22 GB (54.9 M rows), `weapon_use_evidence` 16 GB (37.2 M), `attachment_transitions` 6.7 GB (14.8 M). Only primary keys `(match_id, event_fingerprint)` exist on them. 9,316 matches are `complete`, 38,898 `header`. Per full match: about 5,900 damage, 4,000 weapon-use and 1,600 attachment rows, 11.5 k rows in total.
* Settings: `shared_buffers` 160 MB (container `mem_limit` 1 GB), `work_mem` 4 MB, lifetime temp spill 43 GB over 307 files, cache hit 88.6% (the 12 GB OS page cache absorbs many "reads").
* Indicative only: a rolled-back insert of 15 k rows into a populated `damage_evidence` match range took 2.8 s, 8 k rows into `weapon_use_evidence` 5.0 s; into an empty temporary table with the same primary key 15 k rows took 0.42 s. This was not the real insert path (it used an existing match prefix) and must not be quoted as a persist number. No more write experiments are to be run on production.

### 2.2 Changes made

| Change | Where | State |
|---|---|---|
| Match consumers 1 to 2 (`scale: 2`), release script expects two `worker` and one `worker-metered` | `infra/compose.production.yaml`, `infra/release/backend-release.sh`, host compose | Released |
| No re-parse or re-serialize of telemetry events (about 5.5 s to 2.1 s CPU on synthetic data, results asserted identical) | `telemetry/events.py`, `pubg/normalizer.py`, `tests/test_telemetry_fast_path.py` | Released (`fc36fb2`) |
| Per-stage job timers (`match stages <id> {...}` in the worker log) | `pubg/ingestion.py`, `jobs/ingestion.py` | Released (`fc36fb2`) |
| Preload job modules in the worker parent (`rq worker -c pubg_insight.jobs.preload`) | `jobs/preload.py`, both compose files | **Committed, not released** |
| Per-step persist timers (header, participants, one entry per evidence table with row count, flush, combat) in the same log line | `repositories/ingestion.py`, `pubg/ingestion.py` | **Committed, not released** |
| Busy notice shortened to "접속자가 많아 평소보다 오래 걸리고 있습니다." | `PlayerLoading.tsx`, `messages/ko.json`, `messages/en.json` | Web release |

### 2.3 Why the queue still builds with few users

* Every new player enqueues 32 full match jobs (about 6.5-9 s each on the current code, 2 consumers): roughly 2 minutes for one player. Five players clicked from the leaderboard are about 10 minutes, because the queue is first in, first out.
* Background producers (member archive sweep every 6 h, patch-note sync) enter the same queues but are small: the last archive run tracked 4 players. The large producer is header backfill (up to 1,000 older matches per player) in its own lane; workers drain `pubg-insight` before `pubg-insight-backfill`, so it delays a full job by at most one header job.
* The remaining structural levers are decisions, not bugs (see section 6): the 32-match window, which participants' evidence is stored, and showing partial results earlier. They need an ADR because they change data definitions.

## 3. Crawl audit (24 h to 2026-11-07 14:54)

Source: Apache vhost access log for `pubginsight.com` (23,954 requests in the window), plus live anonymous probes. The log shows requests as Apache received them; Apache restores the client address from `CF-Connecting-IP` (`mod_remoteip` enabled, Cloudflare ranges trusted).

### 3.1 Who

| Actor | Requests | Notes |
|---|---|---|
| ClaudeBot from `216.73.216-217.*` (`whois`: AWS-ANTHROPIC) | 17,290 | 5,243 distinct player pages, `/login` and `/signup` (about 7,200, 42% of its load), `/robots.txt` (14), `/sitemap.xml` (14). 0 requests matching `.env`, `.git`, admin, config, backup or `wp-` patterns; 0 non-GET. Concentrated between 05:00 and 09:00. |
| Impostors on Google Cloud (`34.118.184.239`, `34.48.104.11`) | 293 and 542 | Rotating user agents (ClaudeBot, Googlebot, KimiBot, YouBot, DuckAssistBot, Meta, browsers). Not Anthropic's range. These produced the `.env`, `.git/config`, `wp-admin`, `/graphql`, `.github/copilot-instructions.md` style probes. |
| Other scanners | few | For example `216.36.112.159` cgi-bin traversal, rejected by Apache (`AH10244 invalid URI path`). |
| The site owner | 108 admin requests with 200, 11 acquisition verifies | Authenticated admin use. |

If the "Anthropic agent" the owner saw is the 17 k stream, it is the declared ClaudeBot crawler. The `.env`-style probing came from the Google-Cloud impostor addresses, not from the Anthropic range. **Unverified:** who operates the Google-Cloud scanners.

### 3.2 Outcome

* Sensitive-path probes: 605 requests, 590 answered 404, 12 redirects (308) and 3 (307); **none answered 2xx**. Anonymous re-test now: `/.env`, `/.env.example`, `/.git/config`, `/.git/HEAD`, `/backend/.env`, `/docker-compose.yml`, `/infra/compose.production.yaml`, `/apps/web/package.json`, `/openapi.json`, `/docs` all 404; JavaScript source maps 404.
* Admin surface: all authenticated 200s came from the owner's address. Anonymous `/api/auth/admin/list-users` 401, `/api/v1/admin/*` 401, `/api/v1/me/*` 401. The anonymous `/admin/users` page returns 200, but it is only the client-gated shell: no e-mail address, token or secret in the HTML or in an `RSC: 1` fetch.
* Writes by outsiders: none. Non-GET requests from non-owner addresses were four `POST` probes (`/`, `/graphql`) that returned 404; no sign-up, no verification grant (all 11 `/api/pubg/verify` calls were the owner's).
* PUBG budget: player pages served stored data only, as designed in ADR 0009; no outsider obtained an acquisition grant.
* Security headers present: CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS. `robots.txt` allows everything except `/api/`.

### 3.3 Damage that did occur

* **Web OOM (availability).** `pubg-insight-web-1` logged `FATAL ERROR: ... JavaScript heap out of memory` at 07:17:13 (heap about 770 MB after 5.9 h), `RestartCount=1`, `OOMKilled=false`, Apache proxy errors at the same second. Apache also logged 17 5xx for 07:00-08:00. Docker restarted the container; the outage was seconds. Right now (15:09) the replacement is at 764 MiB and is climbing, so another exit is likely. The growth is **not diagnosed**. Checked and ruled out as the cause: the Open Graph "last good" map is bounded to 300 entries.
* Stopgap in the next web image: `NODE_OPTIONS=--max-old-space-size=1024` (container limit is 1536 MiB). This delays the exit, it does not fix the growth.
* No kernel OOM, no API or database restart (restart counts 0). The API container logged 3 5xx lines between 06:30 and 08:00.

### 3.4 Limits of this audit

This covers the access log of two days, live anonymous probes and container state. It is not a penetration test. It did not review application logs for authentication events, nor the Cloudflare edge logs.

### 3.5 Offered, not applied

* `robots.txt`: `Disallow` for `/login`, `/signup` and their `/en` forms (42% of ClaudeBot's requests), and a `Crawl-delay`.
* `rel="nofollow"` on login and sign-up links.
* A Cloudflare rate-limit or AI-crawler rule for the three Anthropic ranges and the Google-Cloud impostors.

## 4. Disk and capacity

State at 2026-11-07 15:00: root `/dev/sda1` 193 GB, 172 GB used, 22 GB free (90%). The shared host also runs other projects.

* **Incident.** At 02:10 the root file system was 100% (210 MB free): `pg_dump` for the pre-release backup failed (`exit=1`), health probes could not create `/tmp/runc-process*`, and both match workers were `unhealthy`. The operator pruned the Docker build cache; free space rose to 25 GB. A disk-full condition is a plausible contributor to the long analysis queue, but its share was **not quantified**.
* **Growth.** `pubg-insight-postgres-data` is 51.7 GB (database 48 GB plus WAL; 123 GB of WAL written in total). It was 48.7 GB at 02:12 and 51.7 GB at 15:00 (includes the post-release backlog). A one-hour re-measure after the backlog drained is still needed to state a steady rate.
* **Cost per match.** 48 GB / 9,316 full matches is 5.2 MB, so a 32-match player is about 165 MB. At 22 GB free, about 130 new players fill the disk even if nothing else grows.
* The dominant cost is storing every participant's damage and weapon rows (11.5 k rows per match), which the product reads mostly for one player. Reducing it is a data-definition decision (section 6).

### 4.1 Cleanup candidates

Primary signal is the newest modification time inside each directory. Access times are unreliable here: most home directories show the same 2026-07-21/23 access dates, which looks like one bulk read. Nothing below was deleted by the agent.

**Tier A — owned by this project (low risk).**

| Item | Size | Evidence | Command or note |
|---|---|---|---|
| Old web images: 20 tags other than `2bb19a3` (running) and `2840bb4` (previous) | up to about 13 GB (layers are shared, so the real gain is smaller) | `docker system df`: 20.4 GB of 21.5 GB images reclaimable | `docker rmi pubg-insight-web:<tag>` for explicit tags only |
| Old backend images `41d493e`, `68941c1`, `496bcf0`, `af90a8c`, `f6670de` (keep `fc36fb2` running and `1c61afa` rollback) | about 1.2 GB | created 2-5 days ago | `docker rmi pubg-insight-backend:<tag>` |
| `pubg-insight-web-build:1c61afa`, `pubg-insight-backend-build:1c61afa` | 2.0 GB | build leftovers | `docker rmi` |
| Exited trivy containers `p15p-trivy-backend`, `p15p-trivy-backend-json` | small | exited 6 weeks ago | `docker rm` |
| Unused parity and test volumes (`pubg-insight-crawler-parity-*`, `infra_postgres_data`, `infra_redis_data`, anonymous 0-byte volumes) | about 0.2 GB | link count 0 | `docker volume rm` after listing |
| `/tmp` release and QA directories, `pubg-insight-crawler-qa-*`, `pubg-font-*`, `seo-*`, `site-fixes-*`, `web-release-*`, `backend-release-*` | about 5.7 GB | all older than the running release | `rm -rf` of the named directories |
| `/home/ubuntu/pubg-release-i18n-20260930`, `pubg-release-display-20260930` | 1.2 GB | modified 2026-09-30 | after confirming no rollback uses them |
| `/opt/pubg-insight/migrations/release-3c2e955`, `release-6711ac8`, `web`, `web-linux` | about 1.7 GB | old release sources; **keep `release-ac6f47f`**, the runbook cites it for the Better Auth CLI | check the runbook first |

Never run `docker image prune -a` or `docker system prune -a`: they remove the rollback images.

**Tier B — other projects on the same host (owner decision).**

| Path | Size | Newest modification | Note |
|---|---|---|---|
| `/home/ubuntu/앙야생` | 17 GB | 2026-02-12 | not the running game server's directory (`/opt/heefarm` is); archive candidate |
| `/home/ubuntu/server` | 5.2 GB | 2025-01-11 | oldest data on the host |
| `/home/ubuntu/야생` | 3.1 GB | 2025-11-13 | |
| `/home/ubuntu/cross` | 3.0 GB | 2026-01-27 | |
| `/home/ubuntu/inmaek`, `Farm`, `ability`, `점프맵`, `play`, `cobbleverse` | 2.6, 2.6, 0.4, 0.4, 2.1, 0.6 GB | 2025-05 to 2026-07 | |
| `/srv/pukimun` | 3.0 GB | 2026-05-28 | |
| `/opt/vanillatalk-upload` | 8.5 GB | 2026-09-29 | a systemd service uses it; check retention inside |
| `/home/ubuntu/heefarm-backups` | 7.0 GB | today | needs a rotation policy, not deletion |
| Caches: `~/.cache` 2.6 GB, `~/.npm` 1.4 GB, `/root/.cache` 1.6 GB, `~/snap` 2.4 GB, journal 268 MB | about 8 GB | | normally safe to clear |

Running services and their working directories (do not touch): `/opt/heefarm` (game server, 10 GB heap), `/opt/heefarm/community-site`, `jhblog-src`, `/opt/vanillatalk-upload`, `/opt/persole`, `/opt/winkku`, `pubg-insight`.

Reclaim if Tier A is done: roughly 12-20 GB. Tier A alone buys about 75-120 players of headroom; it does not solve the growth rate.

## 5. Security notes

* The `docker top` command run during the investigation printed the Redis password from the worker's command line into the local transcript. It was not sent anywhere, but the transcript should be treated as containing it. **Recommendation: rotate the Redis password** and avoid process-argument listing in future checks. The value is not recorded here.
* Anonymous admin shell, source maps and dotfiles were re-tested clean (section 3.2).
* The earlier suspicion of a wedged worker was ruled out (the work horse was alive and progressing); it is not a finding.

## 6. Decisions for the owner

1. **Evidence scope and retention** (largest lever for both speed and disk): store damage/weapon/attachment rows only for the analysed player and teammates, or prune evidence of matches older than N days. Changes data definitions, needs an ADR.
2. **First-analysis window**: 32 matches queued per new player; analyse the newest 8-10 first and the rest lazily.
3. **PostgreSQL tuning** (`mem_limit` 1 GB, `shared_buffers` 160 MB, `work_mem` 4 MB): needs a container recreate and a backup; benefit uncertain because the OS cache is already 12 GB. Decide after the per-step persist timers are read.
4. **Crawler policy**: robots rules, rate limits, Cloudflare bot controls (section 3.5).
5. **Disk**: approve Tier A cleanup, and decide what to do with Tier B.

## 7. Releases and approvals

| Release | State |
|---|---|
| Web `2840bb4`, `2bb19a3` | Done (prewarm, login prompt, dialog fixes) |
| Backend `fc36fb2` | Done (2026-11-07 02:28): scale 2, telemetry fix, stage timers; new backup, no migration, smoke 200, admin 401 |
| Next backend release (preload, persist timers, two-consumer script) | Needs explicit approval; requires at least 15 GB free disk for backup and image build |
| Next web release (notice copy, Node heap stopgap) | Pre-authorized web-only release |

To confirm after the next backend release: no-op match jobs should drop from about 1.5 s to well under 0.5 s, header jobs from about 1.85 s to about 0.3-0.5 s; the `match stages` line then names which evidence table dominates persist.

## 8. Open items

* Find the web heap growth (diagnosis plan: capture a heap snapshot while the server is large, or run `--heap-prof` locally under a crawl replay).
* Re-measure database growth per hour once the backlog is drained.
* Read the per-step persist timers and decide on tuning.
* Live browser checks still pending from earlier work (warm-token latency, login prompt visuals, late-notice slide).

## 9. After the 2026-11-07 15:30 backend release (`592cbd9`)

Released: module preload (`rq worker -c pubg_insight.jobs.preload`), per-step persist timers, two match consumers. Backup done, no migration, smoke 200, admin 401, all containers healthy, 38 GB free after the owner-approved removal of two unused directories (`앙야생` 17 GB, `야생` 3.1 GB; checked for open files, links and service references first; nothing else was deleted).

Measured on the new workers (30 full jobs):

* **Persist cost is linear in rows, about 0.25-0.3 ms per row, in every table.** Example: `weapon_use_evidence` 5,038 rows 1.2 s, `damage_evidence` 9,758 rows 2.7 s, `attachment_transitions` 1,837 rows 0.42 s; `damage_evidence` is the largest share (2.9-9.8 k rows per match, 0.7-2.7 s). Telemetry download plus parse 0.9-2.2 s, normalize 0.7-1.4 s, match document 0.02-0.03 s.
* **The preload did not shorten short jobs.** Median of `ingest_match_job` stayed 1.6 s (mostly already-complete matches), and a fresh process needs 2.65-2.77 s to import the same modules on the host, so per-job import is not the whole 1.5 s. Candidates still open: per-job settings, PubgClient/httpx and SSL context (0.11 s), a new SQLAlchemy engine and connection per job (`get_engine()` builds a new engine on every call; 0.19 s to create), Redis round trips. Not measured further because an in-container probe was refused by the permission classifier. Sampled `job setup <kind> <match_id> setup=..s work=..s` log lines added in the next backend build will show the split.
* Because persist is per-row, ADR 0010 (attacker-less damage compacted per victim and category: 74% of damage rows) shrinks both storage and the largest persist step: about 1.7 s of a typical 3.8 s persist, estimated, not yet measured.

State: ADR 0010 and the setup timers are committed but not released.

## 10. ADR 0010 released (`3192206`, 2026-11-07 16:15)

New backup, no migration, smoke 200, admin 401, all containers healthy, 38 GB free. Eight live full jobs after release (both consumers), new player loaded through the real flow:

* `damage_evidence` rows per match 1,442-2,118 (before: 2,896-9,758); its persist step 0.37-0.59 s (before 0.73-2.71 s).
* Persist total 2.5-2.9 s (before 2.6-4.4 s); full job about 6.5-7 s (before 8-9 s) with two consumers busy.
* `weapon_use_evidence` is now the largest step (5.2-6.9 k rows, 1.3-1.6 s). Its rows cannot be compacted the same way: the ranking and linked damage use per-attack rows.
* The sampled `job setup` lines had not appeared yet (they come from header and no-op jobs only); read them when the next header backfill runs.
* Database growth after release is to be re-measured from the table sizes after a day; stored rows (about 16 GB of attacker-less damage) are not back-filled yet.

## 11. Back-fill of stored attacker-less damage rows (2026-11-07 16:45-17:15, owner-approved)

* Method: one SQL `DO` block run in the PostgreSQL container, per match (complete matches only): aggregate the match's rows with an empty attacker per `(victim, damage_type_category)`, delete them, insert one row per group with the ADR 0010 fingerprint (`sha256('dmgenv-<victim>-<category>')`, checked equal to the Python value), then compare row count and damage sum; any mismatch raises and rolls back that match. Commit every 20 matches, `synchronous_commit=off`, idempotent (a compacted match is skipped). A first attempt that joined through a temporary table did a full-table scan (37-74 s per statement on 5 matches) and was only a rolled-back dry run; the loop uses the primary-key prefix (about 0.17 s per match).
* Dry run on 5 matches (rolled back): 17,481 rows to 107, damage sum 14,688.301 before and after.
* Result: 9,343 matches seen, 9,101 changed, 39,648,685 rows replaced by 246,826 (-99.4%) in 20 min 46 s; no verification failure. `damage_evidence` now has 15.66 M rows (15.41 M with an attacker, untouched; 247 k attacker-less).
* `VACUUM (ANALYZE)` ran 4 min 42 s, 0 dead tuples. The table file is still 22 GB because plain vacuum keeps the pages; the space is reusable by new inserts, so growth of this table stops until it fills, but the disk is not given back.
* Not done: `VACUUM FULL app.damage_evidence` (expected to return about 15 GB; takes an `ACCESS EXCLUSIVE` lock on the table for the whole rewrite, so reads and ingestion writes of that table wait; duration unmeasured, estimated 10-25 min; needs about 7 GB of temporary space, 37 GB free). Needs its own approval and a time window.
* Side finding: the weapon-ranking aggregate (`services/weapon_ranking.py`) ran for more than 5 minutes and spilled 13 GB of temporary files while it was active (lifetime temp spill 43 GB with `work_mem` 4 MB). It is the cause of the disk dip from 37 GB to 24 GB during this work and a risk of its own; it needs a cached or incremental form, or a bounded `work_mem`.

## 12. Maintenance mode and VACUUM FULL (2026-11-07 17:45-18:20, owner-approved)

* Maintenance mode (ADR 0011) released: backend `bdfd198`, web `bdfd198` and then `c0c3c33` (Armory-style screen, richer control page, "점검 관리" in the admin list). Live matrix with maintenance on: anonymous pages 503 with the maintenance document, anonymous `/api/v1/*` 503 `MAINTENANCE_MODE`; `/health/ready`, `/api/health`, `/login`, `/api/auth/get-session`, `/_next/static`, `/fonts/maintenance/*`, `GET /api/v1/maintenance` 200. Administrator session (owner's browser): home and player pages load with data, the yellow strip shows, `/admin/maintenance` works; in the same session `/api/v1/*` without token 503, with the service token 200, with a garbage bearer 401. Operator `status|on|off` through the API container worked.
* `VACUUM FULL app.damage_evidence` (workers stopped, no readers, lock_timeout 15 s with retry): 2 min 0 s. Before: total 22 GB (heap 13 GB, indexes 9.2 GB); after: 6,084 MB (heap 4,102 MB, indexes 1,983 MB), 15.67 M rows. Database 48 GB to 32 GB; root disk 160 GB to 144 GB used, 33 GB to 50 GB free (75%).
* Recovery: `ANALYZE`, workers started, maintenance off; anonymous `/`, player page, `/en`, `/login`, `/health/ready`, `/api/v1/*` all 200 within seconds.
* Not verified: the visitor-side maintenance screen on the live server in a browser (the owner's browser is an administrator); layout and a 390 px render were checked locally. The patch-note (18:20) and archive (18:45) timers exec into worker services that were stopped for about 2 minutes; they run again at the next period.

## 13. Weapon-ranking temp files and standalone-page fonts (2026-11-07 evening)

* **Cause of the 13 GB temp spill:** the whole-table aggregate (`weapon_use_evidence` 37 M rows `DISTINCT`, joined to `kill_evidence` and `damage_evidence`) sorted and hashed far above `work_mem` (4 MB). The 5.5 minute run and the 43 GB lifetime temp spill were this query, refreshed in the background every 6 h.
* **Change (committed `7e2f185`, backend not yet released):** `services/weapon_ranking.py` now lists the qualifying matches and aggregates them in chunks of 100 matches (`_CHUNK_SQL`), merging sums and counts in Python (the averages are carried as placement sum, placement count and top-10 count). Every group is keyed by match, so chunk results add up exactly. Session settings per refresh: `work_mem` 48 MB, no parallel workers (the database container has 1 GB). The kill and damage joins repeat the match filter on purpose: without it the planner scanned and sorted all 15.6 M damage rows per chunk (62 s, 2 GB temp per 100 matches); with it 11 s and about 100 MB of transient temp.
* **Equivalence, measured on production data (read-only, rolled back):** old query restricted to 200 matches against the new chunk query run as two chunks and merged: 72 weapons each, 40,969 uses each, 0 mismatching weapons (uses, attacks, kills, damage, average placement, top-10 rate). `backend/tests/test_weapon_ranking_chunks.py` (no database) covers chunking, merge, ordering, minimum uses, missing placements and the join filters.
* **Expected cost:** about 93 chunks of 11 s, roughly 15-20 minutes in the background every 6 hours, with a few hundred MB of transient temp instead of 13 GB. Not yet measured end to end.
* **Fonts:** the security-check dialog and the login prompt sit outside `V2Root`, where the font variables are defined, so they fell back to the default face; they now carry the same font classes (verified live: computed family `nanumSquareNeo, Pretendard Variable...`). The fatal-error page (`global-error.tsx`) loads `/fonts/maintenance/fonts.css` and `pretendard.css`. The Apache fallback page (`infra/apache/fallback/busy.html`) has its own `@font-face` rules pointing at `/_fallback/fonts/*`; the font files and the page still have to be copied to `/var/www/pubginsight-fallback/` on the host (the write was refused by the permission classifier, so it is not deployed).

## 14. Ranking duration, web memory, short-job overhead, crawler policy, fallback page (2026-11-07 night)

* **Ranking refresh (backend `f616fa3`):** one full background refresh took about 19 minutes (8,685 matches, 74 weapons), chunk queries 9-13 s each, transient temp files 99-296 MB, 0 bytes afterwards. Before: 5.5 minutes and 13 GB of temp.
* **Short-job overhead found:** after three releases the workers were still started without `-c pubg_insight.jobs.preload`. `backend-release.sh` never ships `infra/compose.production.yaml`; the host file is edited by hand and only carried `scale: 2`. Evidence: `docker inspect` showed the command `rq worker --with-scheduler --url ...`; the worker parent process was 50 MB resident (no application modules, no libpq mapped) while importing the preload module in a fresh process gives 71 MB; sampled `job setup match-noop` lines read `setup=0.37s work=0.06s` against RQ's `job in 1.96 s`, so about 1.5 s was spent outside the job body (the import per forked horse). The release PRECHECK now exits 3 if the rendered host Compose lacks the preload. **Not yet applied on the host:** editing the host Compose file and recreating the workers was refused by the permission classifier and needs approval.
* **Web memory:** SSR is not leaking. After warm-up 700 repeated player-page requests, 400 distinct player pages and 1,200 login/sign-up requests settle at about 0.37-0.45 GiB (increments 89, 35, 17, 0 MB per round, released when idle). The growth comes from card rendering: 60 distinct `/api/og/parts` requests took the container from 0.27 to 1.26 GiB (limit 1.5 GiB) and it stayed there when idle (native satori/resvg memory, not the JS heap). Hypothesis, not verified: fonts are handed to every render and copied into the native renderer. Changes (web `7f7f5dd`): data-backed cards are reused for 10 minutes, the last-good store is 120 entries, and past 1 GiB resident the server exits once the render queue is empty so the container restarts clean instead of being OOM-killed. Live test: a 60-card burst caused two clean restarts (restart count 0 to 2) and `/` answered 200 afterwards. The structural fix (render in a recyclable worker or with subset fonts) and a Cloudflare cache rule for `/api/og/*` remain open.
* **Crawler policy (web `7f7f5dd`):** `robots.txt` now has a rule for 15 AI crawlers (ClaudeBot, GPTBot, CCBot, PerplexityBot and others): `Crawl-delay: 10`, no `/api/`, no account pages (`/login`, `/signup`, `/reset-password`, `/verified`, `/welcome`, `/account`, `/admin` and their `/en` forms). Search engines keep the plain rule, so indexing is unchanged. The sign-in and sign-up links are `rel="nofollow"`. A crawl delay is honoured only by crawlers that choose to; the enforcement layer, a Cloudflare rate-limit or bot rule for the ClaudeBot ranges, is the owner's to add.
* **Fallback page:** `/_fallback/busy.html` and `busy.json` return 403 when requested directly; Apache's own `ErrorDocument` path still serves them (tested with a temporary route that returned 404 with the page body, then removed). Fonts under `/_fallback/fonts/` stay public. Config backups: `/etc/apache2/pubginsight.conf.before-busyblock-*` and `.good-busyblock`.

## 15. Host Compose synced, worker preload active (2026-11-07 20:35, owner-approved)

Host `infra/compose.production.yaml` backed up (`.before-preload-*`), both worker commands now start with `-c pubg_insight.jobs.preload`, workers recreated (`up -d --no-build --no-deps worker worker-metered`), all healthy. Worker parent process 50 MB to 75 MB resident. Full match jobs after the change (15 jobs, new player loaded through the real flow): median 4.4 s, p90 5.1 s (8-9 s before ADR 0010, about 6.5-7 s after it); stage lines show telemetry 1.0-1.2 s, normalize 0.7-0.9 s, persist 1.7-2.1 s, so the per-job overhead of about 1.5-1.7 s is gone. Short no-op and header jobs have not run since, so their new median is still to be read from the log.

## 16. Maintenance screen fixes and full route audit (2026-11-07 22:20-22:40, web `313392f`)

* **Fonts did not apply:** the plain dark fallback `<style>` sat after the linked stylesheets and overrode `body { font-family }` (computed h1 family `system-ui`). It now comes first; live check on the visitor document: h1 `"Nanum Square Neo", "Pretendard Variable"...`, faces loaded Barlow Condensed 600/700, Nanum Square Neo 400/700.
* **Sign-in page reachable during maintenance:** it was exempt on purpose (administrators must sign in) but it let anyone open the form. Now `/login` and `/en/login` answer the maintenance screen unless the request carries `?mk=<key>`. The key is an HMAC of the auth secret (stable, nothing stored, 24 hex), shown only to signed-in administrators with two-factor on the maintenance control page (`GET /api/admin/maintenance-login`, anonymous 401) with a copy button. It opens the sign-in form only (`/signup?mk=` stays 503).
* **API routes outside the page proxy now gated** for non-administrators: `/api/og/*`, `/api/pubg/verify`, `/api/account/*`, and the account-creating and mail-sending auth routes (`sign-up`, `request-password-reset`, `reset-password`, `send-verification-email`, `verify-email`, `change-email`). Sign-in, two-factor, session, token, JWKS, sign-out and callback stay open so administrators can sign in.
* **Anonymous audit with maintenance on (57 requests):** all 28 page routes (including `/login?next=%2F`, signup, account, admin pages, players, matches, an unknown path, an `_rsc` request) 503; `/api/v1/*` 503 except `GET /api/v1/maintenance`; the gated Next API routes 503 JSON. Still reachable by design: `/api/health`, `/health/*`, `/api/auth/get-session|token|jwks` (200/401), `POST /api/auth/sign-in/email` (400 for an empty body: sign-in is how administrators get in; it only yields a session, and a non-administrator session sees the same maintenance screen), static files (`/_next/static`, `/fonts`, `/assets`, `/demo`, icons, `robots.txt`, `sitemap.xml`). `/_fallback/busy.html` 403.
* Administrator checks from a signed-in browser: the key API returns the link, `/login?mk=<key>` 200, wrong key 503.

## 17. Redis password rotated (2026-11-07 23:08-23:16, owner-approved)

* Why: the old password was printed once into a local transcript by a `docker top` listing (section 5). It was also found in three places on the host: `production.env`, `production.env.before-acquisition-20261106` and `/home/ubuntu/.bash_history`.
* Method: a script that never prints either value. All consumers (web, API, three workers) stopped, so the Apache fallback page served visitors; a new 48-hex password was generated on the host and written into `REDIS_PASSWORD` and `REDIS_URL` of `/etc/pubg-insight/production.env` (backup `production.env.before-redis-rotate-*`, root-only 600); Redis recreated with the same data volume; the API was started and the maintenance flag set before the web container and workers came up; maintenance turned off after the checks.
* Checks: old password refused (`WRONGPASS`), new accepted; 724 keys survived the restart (sessions, queues, caches); API, web and all workers healthy with 0 authentication errors in their logs; the administrator session survived and its token still reaches `/api/v1`; queues empty; site 200 after maintenance off.
* Two script slips, no data effect: the first run used CRLF line endings (aborted at line 4 before any change), and the second stopped at its own old-value check because `sudo` does not pass process-substitution file descriptors; by then the env file already held the new password and the consumers were stopped (about 6 minutes of Apache fallback page). The third run resumed from the Redis recreate step using the password already in the env file.
* Left over: `production.env.before-acquisition-20261106` and `production.env.before-redis-rotate-20261107T140809Z` still hold the old (now dead) Redis password and the other, unrotated secrets; they are root-only. `/home/ubuntu/.bash_history` still has the old password in a command line (now harmless). Consider removing the two old env copies when no longer needed as rollback points.
