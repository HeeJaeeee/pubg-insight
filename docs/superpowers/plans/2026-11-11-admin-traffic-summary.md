# Admin Traffic Summary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An administrator sees 24 h / 7 d request, visitor, status, bandwidth, top-path, referrer and bot/human figures for pubginsight.com in the Admin user page, replacing the Cloudflare Traffic tab lost to the DNS-only switch (ADR 0012).

**Architecture:** A host systemd timer runs a stdlib Python aggregator over the Apache access log every 5 minutes and stores one JSON document in Redis (`traffic:summary`, TTL 1800 s). A FastAPI admin route reads and validates it; a web panel under `PubgUsagePanel` renders it.

**Tech Stack:** Python 3.12 stdlib (host), FastAPI/Pydantic + `backend/.venv` pytest, Next.js + TanStack Query + vitest, systemd, Redis.

**Spec:** `docs/superpowers/specs/2026-11-11-admin-traffic-summary-design.md` (read it first; this plan only records decisions the spec leaves to the implementer).

## Global Constraints

- Aggregator imports the Python standard library only (no new dependency anywhere; `AGENTS.md`).
- Redis key `traffic:summary`, written with `SETEX ... 1800`; API sets `stale: true` when `generated_at` is older than 900 s.
- Windows: `24h` and `7d`, identical shape; each carries `covered_since` and `visitors_since` (unix seconds). Visitor cutover constant `2026-11-11T23:45+09:00`.
- Self-traffic dropped: `127.0.0.0/8`, `::1`, `158.179.173.213`, `172.16.0.0/12`. Referrer hosts `pubginsight.com` / `www.pubginsight.com` excluded.
- Path normalization is an allow-list: query dropped, leading `/en` stripped, every segment not in `NORMALIZE_WORDS` becomes `:id`. No nickname, match id, account id or IP may appear in the output JSON or the API response.
- The Redis password never appears on a command line: `EnvironmentFile=` + `docker exec -e REDISCLI_AUTH` (name only) + `redis-cli -x SETEX`.
- API gate identical to `/api/v1/admin/pubg-usage` (`Depends(require_admin)`: role admin + 2FA).
- Web: Korean source text is the i18n key (`apps/web/src/messages/ko.json` and `en.json`); no decorative boxes, pills or helper sentences (`docs/adr/0004-ai-tell-polish.md`); v2 tokens and `admin.module.css` only; Astryx/Motion imports stay behind their project boundaries; REST types come from generated OpenAPI (`contracts/generated/api.d.ts`), never hand-written.
- `.sh`, `.service`, `.timer`, `.py` under `infra/ops/` are LF (`.gitattributes`).
- Backend and web releases and the host timer install are each ask-first (owner rule); never run them without a fresh confirmation.
- Repo protocol: record the task in `.agent/workplan.json` before implementing; `python tools/projectctl.py checkpoint --summary "..."` after each durable task; `verify-state` must report `CHECKPOINT_MATCH` before handoff. Do not stage `.agent/` changes made by other workers, `docs/reports/2026-11-09-crawler-api-budget-trace.md` or `tools/week6_lab.db`: stage files by explicit path only.

## Review Focus

1. Nickname with non-ASCII, spaces, `%`-escapes or a dot in the path → never in output (Task 1 test).
2. Log line with `-` bytes, `-` referrer, empty User-Agent, IPv6 client, or a malformed line → counted or skipped without raising (Task 1).
3. Rotated file missing, truncated gzip, or no log at all → zeros with fresh `generated_at`, exit code 0 (Task 1).
4. Cached JSON that is huge, non-JSON or schema-invalid, or Redis down → `available: false`, never a 500 (Task 3).
5. `+0900` log offsets vs the UTC window edges, and the 7 d window straddling the DNS cutover → correct window membership and `visitors_since` (Task 1).

---

### Task 0: Ledger entry

**Files:** Modify `.agent/workplan.json` (add task `admin-traffic-summary-20261111` with steps `at-aggregator`, `at-publisher`, `at-api`, `at-web`, `at-release-backend`, `at-release-web`, `at-host-timer`, all `pending`; do not change `current_task_id`/`current_step_id`, which belong to another worker).

- [ ] **Step 1:** Add the task and steps; run `python tools/projectctl.py context` and confirm it still prints and exits 0.
- [ ] **Step 2:** Commit only that file: `git add .agent/workplan.json` would also stage the other worker's hunks. Use `git add -p .agent/workplan.json` and stage only the new task block, or leave it unstaged and include it in the next `projectctl checkpoint`.

### Task 1: Aggregator

**Files:**
- Create: `infra/ops/traffic_summary.py`, `tests/ops/test_traffic_summary.py`, `tests/fixtures/apache_vhost_access.log`

**Interfaces:**
- Produces:
  - `NORMALIZE_WORDS: frozenset[str]` (static route words from `apps/web/src/app` directory names and the static segments of the FastAPI routes under `backend/src/pubg_insight/api`; include platform words `steam`, `kakao`, `psn`, `xbox`).
  - `normalize_path(raw: str) -> str`
  - `parse_line(line: str) -> LogEntry | None`, `LogEntry` a frozen dataclass `(ts: int, client: str, path: str, status: int, size: int, referrer_host: str, bot: bool)`; vhost-combined format `%v:%p %h %l %u %t "%r" %>s %O "%{Referer}i" "%{User-Agent}i"`, `%t` parsed with its `%z` offset, `-` size = 0.
  - `summarize(lines: Iterable[str], now: int) -> dict` returning the spec's data contract (`generated_at`, `windows["24h"|"7d"]`), top-10 lists sorted by count then key.
  - `iter_log_lines(log_dir: Path) -> Iterator[str]`: `other_vhosts_access.log`, `.1`, then `*.gz`, skipping unreadable or truncated files.
  - `main(argv: list[str] | None = None) -> int`: prints the JSON to stdout, always returns 0 if the log dir is readable or absent.

- [ ] **Step 1: Write failing tests** in `tests/ops/test_traffic_summary.py` against `tests/fixtures/apache_vhost_access.log` (one line per case: locale-prefixed player page with a Hangul+space nickname, un-prefixed player page, `/api/v1/players/steam/<nick>/seasons/current`, `/api/og/<kind>`, an unknown route, a loopback line, a `158.179.173.213` line, a `172.18.0.5` line, another vhost, an IPv6 client, `-` size, `-` referrer, a Googlebot UA, a malformed line, one line before and one after the visitor cutover, one 8 days old, one `+0900` line exactly on the 24 h edge):
  - `test_no_nickname_survives` asserts none of the fixture nicknames occurs in `json.dumps(summarize(...))`.
  - `test_paths_normalized` asserts `normalize_path("/en/players/steam/Nick/matches/abc") == "/players/steam/:id/matches/:id"` and `normalize_path("/api/v1/players/steam/Nick/seasons/current") == "/api/v1/players/steam/:id/seasons/current"`.
  - `test_self_traffic_dropped`, `test_internal_referrer_excluded`, `test_status_buckets`, `test_bots_vs_humans`, `test_window_edges_respect_offset`, `test_visitors_only_after_cutover`, `test_both_windows_same_shape`, `test_malformed_and_missing_inputs_yield_zeros` (empty iterator and a nonexistent dir), `test_stdlib_only` (parse the module with `ast`, assert every import is in `sys.stdlib_module_names`).
- [ ] **Step 2:** Run `backend/.venv/Scripts/python.exe -m pytest tests/ops/test_traffic_summary.py -q`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement the functions above in `infra/ops/traffic_summary.py`. Visitors = distinct client strings among entries with `ts >= visitors_since`; static asset prefixes (`/_next/`, `/assets/`, `/fonts/`, `/demo/`, `/favicon.ico`) count toward requests/bytes but are skipped for `top_paths`.
- [ ] **Step 4:** Re-run the test file. Expected: all pass.
- [ ] **Step 5:** Commit `infra/ops/traffic_summary.py tests/ops/test_traffic_summary.py tests/fixtures/apache_vhost_access.log`; then `python tools/projectctl.py checkpoint --summary "traffic aggregator"` and mark `at-aggregator` done.

### Task 2: Publisher and systemd units

**Files:**
- Create: `infra/ops/pubg-traffic-publish.sh`, `infra/ops/pubg-traffic.service`, `infra/ops/pubg-traffic.timer`, `tests/ops/test_traffic_units.py`

**Interfaces:**
- Consumes: Task 1 CLI (`python3 infra/ops/traffic_summary.py` prints JSON).
- Produces: unit `pubg-traffic.service` (`Type=oneshot`, `EnvironmentFile=/etc/pubg-insight/production.env`, `ExecStart=/opt/pubg-insight/infra/ops/pubg-traffic-publish.sh`) and `pubg-traffic.timer` (`OnCalendar=*:0/5`, `Persistent=false`).

- [ ] **Step 1: Write failing tests** `test_unit_files_exist_and_are_lf`, `test_no_password_on_any_command_line` (no `-a ` and no `REDISCLI_AUTH=` in the script; `-e REDISCLI_AUTH` present without `=`), `test_publisher_uses_setex_with_stdin` (`redis-cli -x SETEX traffic:summary 1800`), `test_service_loads_env_file_and_is_oneshot`, `test_git_archive_has_no_cr_in_infra_ops` (`git archive HEAD infra/ops`, assert no `\r`).
- [ ] **Step 2:** Run the file; expected FAIL.
- [ ] **Step 3:** Write the script: `set -euo pipefail`, `export REDISCLI_AUTH="$REDIS_PASSWORD"`, `python3 "$(dirname "$0")/traffic_summary.py" | docker exec -i -e REDISCLI_AUTH pubg-insight-redis-1 redis-cli -x SETEX traffic:summary 1800`, nothing echoed. Aggregator and publisher both live in `infra/ops/`.
- [ ] **Step 4:** Run tests; expected pass.
- [ ] **Step 5:** Commit the four files; checkpoint; mark `at-publisher` done. (Host install is Task 7.)

### Task 3: API route and contract

**Files:**
- Modify: `backend/src/pubg_insight/api/contract.py` (add after `PubgUsageResponse`), `backend/src/pubg_insight/api/app.py` (`include_router` next to line 268)
- Create: `backend/src/pubg_insight/api/traffic_routes.py`, `backend/tests/test_admin_traffic.py`
- Regenerate: `contracts/openapi.json`, `contracts/generated/api.d.ts`

**Interfaces:**
- Produces in `contract.py`: `TrafficPathCount(path: str, count: int)`, `TrafficReferrerCount(host: str, count: int)`, `TrafficWindow(covered_since: int, visitors_since: int, requests: int, visitors: int, bytes: int, status: dict[str, int], bots: int, humans: int, top_paths: list[TrafficPathCount], top_referrers: list[TrafficReferrerCount])`, `TrafficSummaryResponse(available: bool, stale: bool = False, generated_at: int | None = None, windows: dict[str, TrafficWindow] | None = None)`.
- Produces in `traffic_routes.py`: `admin_traffic_router = APIRouter(prefix="/api/v1/admin/traffic", tags=["admin"])`; `read_traffic_summary(client: Redis, now: float) -> TrafficSummaryResponse` (pure of FastAPI, GET key `traffic:summary`, `json.loads`, validate, `stale = now - generated_at > 900`; any absence, error or validation failure → `TrafficSummaryResponse(available=False)`); route `GET ""` obtaining the client from `pubg_insight.jobs.queue.get_redis_client()` and gated by `Depends(require_admin)` from `notice_routes`.

- [ ] **Step 1: Write failing tests** (style of `backend/tests/test_pubg_usage.py`, `FakeRedis` from `tests.test_pubg_request_budget`): `test_fresh_summary_is_available_not_stale`, `test_old_summary_is_stale` (generated_at = now − 901), `test_absent_key_unavailable`, `test_invalid_json_unavailable`, `test_schema_invalid_unavailable`, `test_oversized_payload_unavailable` (> 256 KiB rejected before parsing), `test_redis_error_unavailable`, `test_route_requires_admin` (anonymous → 401, same assertion as the `/api/v1/admin/pubg-usage` case in `tests/test_api_contract.py`).
- [ ] **Step 2:** `backend/.venv/Scripts/python.exe -m pytest backend/tests/test_admin_traffic.py -q`; expected FAIL.
- [ ] **Step 3:** Implement contract models, `read_traffic_summary`, route, `include_router`.
- [ ] **Step 4:** Run the new tests and `backend/.venv/Scripts/python.exe -m pytest backend/tests/test_api_contract.py -q`; expected pass.
- [ ] **Step 5:** `python tools/projectctl.py generate-contract` then `python tools/projectctl.py verify-contract`; expected PASS with only the new schemas added to `contracts/generated/api.d.ts`.
- [ ] **Step 6:** Commit by explicit paths; checkpoint; mark `at-api` done.

### Task 4: Web client and panel

**Files:**
- Create: `apps/web/src/api/traffic.ts`, `apps/web/src/v2/scenes/admin/TrafficPanel.tsx`, `apps/web/tests/v2/traffic-panel.test.ts`
- Modify: `apps/web/src/v2/scenes/admin/UserAdmin.tsx` (render `<TrafficPanel />` directly after `<PubgUsagePanel />`, line ~211), `apps/web/src/messages/ko.json`, `apps/web/src/messages/en.json`, `apps/web/src/v2/scenes/admin/admin.module.css` only if a class is missing

**Interfaces:**
- Consumes: generated `components["schemas"]["TrafficSummaryResponse"]`.
- Produces: `fetchTraffic(): Promise<TrafficSummary>` (pattern of `pubgUsage.ts` with `withServiceToken`; HTTP 404 or any non-OK from a not-yet-released API resolves to `{ available: false }`), `trafficQueryOptions(options: { enabled: boolean })` polling every `TRAFFIC_POLL_MS = 60_000`; `trafficFigures(w: TrafficWindow)` → `{ errorRate: number; botShare: number; megabytes: number }` (pure); `TrafficPanel()` component showing 24 h / 7 d, `visitors_since` next to the visitor figure, "no recent data" when unavailable, and a stale marker when `stale`; footer link to the Cloudflare Web Analytics dashboard.

- [ ] **Step 1: Write failing tests** in `traffic-panel.test.ts`: `trafficFigures` on a fixed window (e.g. 1000 requests, 50 `4xx`, 10 `5xx`, 200 bots, 5_242_880 bytes → errorRate 0.06, botShare 0.2, megabytes 5); `fetchTraffic` mapping of a 404 to `{ available: false }`.
- [ ] **Step 2:** From `apps/web`: `npx vitest run --config vitest.config.ts tests/v2/traffic-panel.test.ts`; expected FAIL.
- [ ] **Step 3:** Implement the client, helper and panel; add every new Korean string as a key in `ko.json` (value = same text) and `en.json` (English value); no helper sentences or decorative boxes.
- [ ] **Step 4:** Run the new test, `npx tsc --noEmit`, and the full `npx vitest run --config vitest.config.ts`; expected: only the known pre-existing `asset-cache-policy.test.ts` native-binding failure.
- [ ] **Step 5:** Open `/admin/users` in the built-in browser against a local build or the released site as an administrator and confirm all three states (data, unavailable, stale) render; record a screenshot path in `.agent/evidence/`.
- [ ] **Step 6:** Commit by explicit paths; checkpoint; mark `at-web` done.

### Task 5: Backend release (ask-first)

**Files:** none (operations). Use `infra/release/backend-release.sh` and `docs/quality/RELEASE_RUNBOOK.md` ("Current checked-in release adapters").

- [ ] **Step 1:** Ask the owner for approval to release the backend; state the SHA, that no migration is included, and the rollback image (`pubg-insight-backend:f616fa3df229bf98ac1479166e1ea4876204c244` unless changed).
- [ ] **Step 2:** Prepare `REL` inputs as in the script header (`sha`, `alembic_before` and `alembic_head` both equal to the current head, `src/` from `git archive`, `smoke.txt`, `anon401.txt` with `ADMIN_TRAFFIC https://pubginsight.com/api/v1/admin/traffic`); all input files LF. If the script cannot run with equal heads, stop and ask.
- [ ] **Step 3:** Run the script on the host; expected: health and smoke pass, anonymous admin URL answers 401, the daily backup unit succeeded.
- [ ] **Step 4:** Save evidence under `.agent/evidence/`, checkpoint, mark `at-release-backend` done.

### Task 6: Web release (ask-first)

- [ ] **Step 1:** Ask the owner; the web-only autonomy memory does not cover a release that depends on a new API.
- [ ] **Step 2:** Same flow as `infra/release/web-release.sh` (inputs `sha`, `turnstile`, `turnstile-acquisition` copied from the host's `production.env` public site keys without printing them, `src/`, `smoke.txt`); verify `git archive` output has no CR.
- [ ] **Step 3:** After release, as administrator the panel shows "no recent data" until Task 7 (the web and backend releases may run in either order). Mark `at-release-web` done.

### Task 7: Host timer (ask-first)

- [ ] **Step 1:** Ask the owner for approval to install the timer on the shared host.
- [ ] **Step 2:** Copy the two units to `/etc/systemd/system/`, `sudo systemctl daemon-reload`, start the service once (`sudo systemctl start pubg-traffic.service`), check `docker exec -e REDISCLI_AUTH pubg-insight-redis-1 redis-cli TTL traffic:summary` is between 1 and 1800 and that `ps aux` during a run shows no password.
- [ ] **Step 3:** `sudo systemctl enable --now pubg-traffic.timer`; confirm `systemctl list-timers` shows it and the panel shows data.
- [ ] **Step 4:** Compare the panel's 24 h requests with `infra/ops/pubg-traffic-report.sh` output (within a few percent; self-traffic filtering explains the gap). Rollback: `sudo systemctl disable --now pubg-traffic.timer`.
- [ ] **Step 5:** Mark `at-host-timer` done; set the ledger task `done`; run `python tools/projectctl.py verify-state` and require `CHECKPOINT_MATCH`; update `.agent/handoff.md` with the evidence.
