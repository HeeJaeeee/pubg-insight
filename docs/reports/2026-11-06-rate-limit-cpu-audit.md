# PUBG API 예산 고갈 시 워커·PostgreSQL CPU 진단 및 수정 초안

기준: 2026-11-06 KST, 로컬 `main`의 제품 소스 `2518ea9`. 사용자가 제공한 CPU 수치와 스택트레이스를 출발점으로 실제 코드, 고정 RQ 2.12.0 소스, 테스트 및 오프라인 진단을 확인했다. 제품 코드·Compose·DB·운영 서비스는 변경하지 않았다. 이 문서는 구현 전 검토용이다.

## 1. 결론과 증거 수준

**`budget.py`의 sleep 누락에 따른 busy-wait는 확인되지 않았다.** 확인된 문제는 예산 고갈의 빠른 실패, 공유 큐에서의 실패 처리 비용 증폭 가능성, 외부 호출 동안 열린 트랜잭션, 이벤트별 SQL 실행, 이름 검색의 표현식 인덱스 누락이다. 이것만으로 운영 CPU 100%나 특정 SELECT의 CPU 62% 원인을 확정하지 않는다.

가능한 장애 연쇄:

```text
공유 키 예산 고갈
→ 다음 슬롯이 8초보다 멀면 작업이 즉시 PubgRateLimited
→ 해당 작업은 예약 재시도하지만 워커는 다음 대기 작업을 가져감
→ 혼합 큐 적체가 크면 3개 워커에서 fork/import/client 생성/예외·로그 비용 반복
→ 동시에 경기 저장의 다수 SQL·집계와 장기 트랜잭션이 DB 부하를 악화할 수 있음
```

위 연쇄 중 빠른 실패와 트랜잭션 유지, SQL 실행 패턴은 로컬에서 확인했다. 운영 fork 빈도·CPU 프로파일·실행 중 SELECT 원문/계획은 수집하지 않았다.

## 2. 항목별 실제 코드

### 2.1 예산 대기 루프

- `backend/src/pubg_insight/pubg/budget.py:108–120`: `_Waiter.run()`은 한 번 슬롯을 조회하고 `wait > left`이면 즉시 예외, 아니면 `self._sleep(wait)`를 호출한다. deadline까지 짧게 반복 폴링하는 구조가 아니다.
- `budget.py:157`: 메모리 구현의 최소 1ms는 창 만료 경계에서의 최소값이다. 정상적인 예산 고갈에서는 잔여 창 전체를 반환한다. Redis Lua도 대기 시간을 ms로 반환하고 Python에서 초로 변환한다(`budget.py:338–350`).
- `backend/src/pubg_insight/jobs/ingestion.py:27`: 워커의 `budget_wait_seconds=8.0`은 **최대 허용 대기 시간**이며, 실패 전 반드시 8초 쉬겠다는 뜻이 아니다.
- 오프라인 재현: 10/min, reserve 3에서 background 7회 사용 후 8초 한도로 재시도하면 `retry_after=61`, sleep 0회, 약 0.01ms에 예외. 90초 한도면 가상 시계에서 61초 sleep 1회 후 성공했다.

판정: 이 스택은 빠른 예외 경로의 증거이며 루프가 CPU를 태운다는 증거는 아니다. 일괄 `sleep(0.1)` 추가는 권장하지 않는다.

### 2.2 RQ 재시도와 fork

- `backend/src/pubg_insight/jobs/queue.py:34–35,138,174,202,228`: 이미 `Retry(max=3, interval=[10,30,60])`가 적용되어 있다. 최초 실행을 포함해 한 enqueue당 최대 4회다.
- `queue.py:79–100`: `PubgRateLimited`는 retryable이다. job 함수는 예외를 기록한 뒤 다시 던진다.
- `infra/compose.production.yaml:112`: `--with-scheduler`도 이미 있다. 즉, 같은 작업을 무제한 즉시 재시도하는 설정은 아니다.
- **불일치:** 예외의 `retry_after`를 RQ 간격에 반영하지 않는다. 예를 들어 61초 후 슬롯이 생기는데 10초·30초 뒤 재실행하면 다시 실패할 수 있다.
- `queue.py:122,151,185`: player discovery, summary refresh, full match가 모두 `pubg-insight` 큐를 공유한다. header-only만 `pubg-insight-backfill`로 분리되어 있다.
- RQ의 fork 워커는 작업 실행마다 workhorse를 만든다. 한 작업의 예약 재시도는 큐 전체를 멈추지 않으므로, 다른 대기 작업을 빠르게 꺼내 실패하는 현상은 가능하다. 다만 큐 적체가 없으면 이 설명만으로 지속 CPU 100%를 설명할 수 없다.
- `queue.py:125–128,154–162`: dedupe는 queued/started/deferred/scheduled만 막는다. 실패가 끝난 job은 이후 stale 요청으로 새 enqueue될 수 있고, 이때 3회 retry 예산도 새로 시작한다. `ProductService._resolve_player_identity()`의 stale 자동 enqueue는 수동 갱신 cooldown과 별개다. 운영에서 재등록 빈도를 확인해야 한다.

권장: 작업별 reset-aware 지수 백오프 + metered 전용 큐 + 부모 워커의 예산 확인/휴면을 함께 적용한다. 재시도 간격만 늘리는 것은 새로운 작업들의 빠른 실패를 막지 못한다.

### 2.3 트랜잭션과 SELECT

`session_scope()`는 session을 생성하고 끝에서 commit/rollback/close한다(`repositories/database.py:28–40`). SQLAlchemy는 세션 생성만으로 실제 DB 트랜잭션을 열지 않으며, SQL 실행 등 첫 DB 작업에서 트랜잭션이 시작된다.

| 경로 | 실제 호출 순서 | 판정 |
|---|---|---|
| `pubg/ingestion.py:92–104` discovery | get_player → DB upsert | 첫 get_player에서 DB 트랜잭션 없음. 사용자 스택의 player 경로를 idle 원인으로 직접 지목하면 부정확 |
| `pubg/ingestion.py:123–130` header | DB 상태 SELECT → get_match | 외부 대기 동안 읽기 트랜잭션 유지 |
| `pubg/ingestion.py:148–175` full/backfill | DB SELECT 및 pending flush → get_match/get_telemetry | 네트워크·파싱 동안 트랜잭션/잠금 유지. stats backfill 분기는 쓰기 후 telemetry도 호출 |
| `jobs/ingestion.py:133`, `services/product.py:692–721` summary | 플레이어/캐시 SELECT → get_player_lifetime 등 | API·rate-limit 대기 동안 트랜잭션 유지 |
| `api/dependencies.py:34–45`, ProductService cold read | 요청 세션의 DB 조회 → single-flight/API | 동일 문제가 API 요청에도 존재. 워커 세션만 수정하면 일부가 남음 |

실제 repository + SQLite session과 mocked upstream을 연결한 진단에서 외부 호출 순간의 `session.in_transaction()`은 discovery=false, match=true, telemetry=true, lifetime=true였다. PostgreSQL의 실제 idle 지속 시간/세션 수를 측정한 결과는 아니다. context manager의 close/rollback은 존재하므로 영구 누수와 장시간 유지도 구분해야 한다.

SELECT 점검:

1. **명확한 인덱스 공백:** `repositories/ingestion.py:230–243`는 `platform = ? AND lower(player_name) = ?`를 검색한다. `PlayerModel`과 모든 Alembic migration에 `(platform, lower(player_name))` 인덱스가 없다. PK `(platform, account_id)`는 platform 범위는 좁힐 수 있어도 lower(name) 검색을 직접 지원하지 않는다. 실제 운영에 수동 생성 인덱스가 있는지는 `pg_indexes`로 확인해야 한다.
2. `load_player_match_refs():488–496`의 platform/account 범위는 PK가 지원한다. source_order 정렬용 `(platform,account_id,source_order)`는 데이터량·계획 확인 후 검토한다. 무조건 추가할 대상은 아니다.
3. `persist_normalized_match():566–663`는 각 weapon/damage/kill/attachment/issue마다 existence SELECT를 보낸다. 각 조건 `(match_id,event_fingerprint)`에는 이미 PK가 있으므로 인덱스 누락이 아니라 **O(이벤트 수) SQL 왕복 및 autoflush** 문제다. 12개 evidence fixture의 idempotent 재저장에서도 SELECT 12회가 확인됐다. PostgreSQL bulk INSERT ON CONFLICT DO NOTHING + chunking으로 줄일 수 있다.
4. `services/weapon_ranking.py:31–63`의 전체 저장 표본 CTE와 공격 연결 JOIN은 무거운 SELECT 후보이며, `:121`은 statement timeout을 20분으로 둔다. match_id PK prefix는 있지만 `(match_id, attack_id, attacker_account_id)` 또는 killer equivalent에 맞춘 인덱스는 없다. 전체 표본 hash join에는 인덱스 추가가 이득이 아닐 수도 있어 실행 계획부터 확인해야 한다. **이 쿼리는 API 배경 스레드 작업이며 RQ 작업으로 단정하지 않는다.**
5. `services/map_overview.py`도 전체 표본 집계를 수행한다. 운영의 CPU 62% SELECT 원문을 받지 못했으므로 이름 검색/저장/전역 집계 중 어느 것인지 확정하지 않았다.

`idle in transaction` 세션 자체는 그 순간 쿼리를 실행하지 않는다. CPU 62%를 쓰는 active SELECT와 별도로 구분해야 한다. 오래 열린 트랜잭션은 잠금·vacuum 지연 등을 통해 부하를 간접 악화할 수 있다.

### 2.4 Compose 스케일

- `infra/compose.production.yaml:108–112`: worker 각 2048MiB, scale 3, 모두 같은 두 큐를 소비한다. CPU 제한은 없다.
- API 기본값은 10 requests/min, interactive reserve 3(`settings.py:70–71`). Redis가 정상이고 override/header 변경이 없으면 background ceiling은 같은 창의 총 사용량 기준 7이다. API 사용량도 이 창에 합산되므로 background 전용 7회가 보장되는 것은 아니다.
- 워커 3개가 같은 Redis/API key 예산을 공유하므로 upstream 허용량을 3배로 늘리지는 않는다. rate-limited 작업 경쟁과 동시에 수행되는 파싱·SQL 부하는 늘린다.
- `/matches/`와 telemetry는 client의 metered budget에서 제외된다(`pubg/client.py:347`). 따라서 모든 작업을 영구적으로 1개 워커에 묶는 것도 비효율적이다.
- 권장 초기값: metered 전용 1개 + match/backfill 1개, 총 2개. 장애 중 임시 완화는 기존 worker scale 1. 측정 후 match 쪽만 2개로 늘려 총 3개를 검토한다. 메모리 상한은 예약량이 아니며, 동시 peak·API/PG 여유를 함께 측정한다.
- production Compose는 `PUBG_RATE_LIMIT_PER_MINUTE`와 reserve 변수를 container environment에 전달하지 않는다. host `.env`에 해당 값만 써도 자동 전달되지 않는다. API/모든 worker에 동일 값을 명시적으로 전달해야 한다.

## 3. 수정 계획 및 Diff 초안 — 아직 미적용

아래는 검토용 부분 Diff다. 새 helper/메서드 이름은 구현 계약 초안이며, 전체 적용 가능한 patch가 아니다. API 응답 계약·데이터 산식·의존성 변경은 필요 없다. 큐 소비 토폴로지 변경은 Architecture 문서/ADR에 기록한 뒤 구현한다.

### A. sleep 루프 유지, rate-limit 예외만 지수 백오프

`_Waiter`의 동작과 대화형 API의 짧은 대기 한도는 유지한다. 장시간 sleep을 모든 job에 추가하거나 일반 오류의 retry 횟수를 늘리지 않는다.

```diff
--- backend/src/pubg_insight/jobs/ingestion.py
+++ backend/src/pubg_insight/jobs/ingestion.py
+from random import randint
+from pubg_insight.pubg.errors import PubgRateLimited
+from pubg_insight.jobs.queue import RETRY_ATTEMPTS
+
+def _set_rate_limit_retry(job: Job | None, exc: Exception) -> None:
+    if not isinstance(exc, PubgRateLimited) or job is None or not job.retries_left:
+        return
+    attempt = max(0, RETRY_ATTEMPTS - job.retries_left)
+    delay = max(exc.retry_after or 60, 60 * (2 ** attempt)) + randint(0, 5)
+    job.retry_intervals = [delay] * RETRY_ATTEMPTS
@@ 각 job의 기존 except Exception as exc
+    _set_rate_limit_retry(cur_job, exc)
     # existing retryability classification, logging, raise
```

최소한 reset/retry_after까지 기다리고 60/120/240초 + jitter를 기본으로 한다. 고정 RQ 2.12.0의 `get_retry_interval()`과 failure 처리 경로를 확인했지만, 실제 Redis의 scheduled registry 저장과 실행 시각 검증은 필요하다. producer 변경만으로 기존 scheduled job의 retry 값까지 바뀐다고 간주하지 않는다. 최종 rate-limit 실패에는 player/summary job ID별 cooldown TTL을 남기고 producer가 이를 확인하도록 하여, stale 요청이 새 retry 예산을 즉시 시작하는 것도 막는다. 정상 실패·사용자 입력 오류와 이 cooldown을 섞지 않는다.

### B. metered 큐와 fork 전 대기

```diff
--- backend/src/pubg_insight/jobs/queue.py
+++ backend/src/pubg_insight/jobs/queue.py
 DEFAULT_QUEUE_NAME = "pubg-insight"
+METERED_QUEUE_NAME = "pubg-insight-metered"
@@ enqueue_player_ingestion
-    q = queue or get_queue()
+    q = queue or get_queue(name=METERED_QUEUE_NAME)
@@ enqueue_summary_refresh
-    q = queue or get_queue()
+    q = queue or get_queue(name=METERED_QUEUE_NAME)
```

metered 전용 Worker subclass를 RQ의 `--worker-class`로 등록한다. **dequeue/fork 전에** `peek_wait_seconds("background")`로 확인하고, 예산이 없으면 부모 프로세스에서 sleep한다. 5초 이하의 heartbeat 가능한 간격으로 재확인하고 graceful shutdown/maintenance를 유지한다. 그동안 DB 세션은 만들지 않는다. peek는 토큰 예약이 아니므로 실제 client acquire를 남겨 API와의 경쟁을 계속 원자적으로 제한한다. Redis 오류를 가용 예산으로 간주하며 빠르게 재실행하는 경로도 막아야 한다.

단순히 큐만 나누거나 scale만 줄이면 단일 워커의 빠른 실패는 남는다. 반대로 기존 혼합 큐 앞에서 전역 sleep하면 허용된 match/telemetry까지 막으므로 전용 metered 워커에만 적용한다.

```diff
--- infra/compose.production.yaml
+++ infra/compose.production.yaml
@@ services.worker
-    scale: 3
+    scale: 1
     # existing command: pubg-insight, pubg-insight-backfill
+  worker-metered:
+    # same pinned backend image, env, dependency/network/security/log settings
+    scale: 1
+    command: ["rq", "worker", "--with-scheduler", "--worker-class", "pubg_insight.jobs.worker.MeteredWorker", "--url", "${REDIS_URL}", "--serializer", "json", "pubg-insight-metered"]
@@ API and both worker environments
+      PUBG_RATE_LIMIT_PER_MINUTE: ${PUBG_RATE_LIMIT_PER_MINUTE:-10}
+      PUBG_RATE_LIMIT_INTERACTIVE_RESERVE: ${PUBG_RATE_LIMIT_INTERACTIVE_RESERVE:-3}
```

같은 소비 설정을 Local Parity에도 반영하고, `infra/release/backend-release.sh`의 activate/rollback/worker identity 확인에 새 서비스를 포함한다. 기존 큐에 남은 metered 작업은 함수명으로 확인해 정해진 전환 절차로 drain/이동하고 job ID·scheduled retry·실행 중 작업을 보존한다. 큐 flush/전체 재등록은 하지 않는다. ETA는 기존 match 큐·실제 match worker 수를 계속 기준으로 삼고 metered 대기 표시는 별도로 회귀 확인한다.

### C. DB read / 외부 fetch / atomic write 분리

```diff
--- backend/src/pubg_insight/pubg/ingestion.py
+++ backend/src/pubg_insight/pubg/ingestion.py
@@ full/header/backfill 흐름 (구조 초안)
-    state = repository.match_ingestion_state(match_id)
-    repository.mark_match_pending(...)
-    match_doc = client.get_match(...)
-    telemetry = client.get_telemetry(...)
-    repository.persist_normalized_match(...)
+    # 1. 짧은 읽기 scope에서 상태를 값으로 복사하고 scope 종료
+    # 2. session/transaction 없이 match·telemetry fetch 및 normalize
+    # 3. 새 쓰기 scope에서 상태 재확인 후 결과 전체를 atomic persist
```

scope 소유자인 job/service 경계를 함께 수정한다. 기존 session 안에 `commit()` 한 줄을 임의 추가하는 방식은 피한다. 특히 stats write 후 telemetry를 호출하는 backfill도 fetch를 먼저 완료해야 한다. 필요하면 pending 표시를 짧은 독립 트랜잭션으로 기록하되 attempt ownership·stale recovery를 명시해야 하며, 단순히 pending만 조기 commit해서 영구 pending을 만들면 안 된다.

요약 갱신도 DB에서 player/cache/season 값을 읽은 scope를 끝낸 뒤 upstream/single-flight를 실행하고 새 scope에서 cache를 저장한다. 시즌 카탈로그를 새로 가져와야 한다면 그 결과를 저장하는 짧은 scope를 별도로 사용한다. discovery는 이미 fetch-first지만 match enqueue가 commit보다 앞서므로, 저장 commit 후 fan-out하고 기존 orphan 복구를 보존한다. player/full job도 기존 summary/header처럼 finally에서 client.close를 보장한다.

### D. 인덱스와 SQL 왕복

```diff
--- backend/alembic/versions/<new>_player_name_lookup.py
+++ backend/alembic/versions/<new>_player_name_lookup.py
+# 앱 소유의 additive migration; 실제 운영 index inventory와 충돌 여부 확인
+CREATE INDEX ix_players_platform_lower_name
+ON app.players (platform, lower(player_name));
```

비고: 위 SQL은 Alembic migration의 목적을 보여주는 초안이다. 실제 파일은 Python upgrade/downgrade와 ORM metadata 동기화를 포함한다. 기존 case-variant 행을 허용하는 조회 계약 때문에 UNIQUE로 만들지 않는다. 운영 크기에 따라 concurrent 생성 및 Alembic autocommit 경계를 선택하고, canonical backend release의 backup/forward migration 절차를 따른다.

```diff
--- backend/src/pubg_insight/repositories/ingestion.py
+++ backend/src/pubg_insight/repositories/ingestion.py
@@ 각 evidence 종류 저장 루프
-    for event in events:
-        if session.execute(select(Model).where(existing_pk)).scalar_one_or_none() is None:
-            session.add(Model(...))
+    # 기존 fingerprint 산식 그대로 rows 작성
+    # bounded chunk마다 pg_insert(Model).values(rows).on_conflict_do_nothing(
+    #     index_elements=[Model.match_id, Model.event_fingerprint]) 실행
```

5개 evidence 종류를 같은 최종 transaction에서 저장한다(issue는 issue_fingerprint). SQLite 테스트 경로는 기존 모델/관측 가능한 동작을 유지하는 대체 경로가 필요하며 PostgreSQL 통합 테스트로 실제 bulk 경로를 검증한다. 전역 집계 JOIN 인덱스는 실행계획을 확인하기 전 migration에 포함하지 않는다.

## 4. 구현 후 검증 기준

1. 가상 시계로 정상/고갈/reset 경계의 sleep·Lua 호출 횟수 확인. 예산 고갈 중 부모가 fork하지 않고 heartbeat/종료/Redis 재연결을 유지하는지 Linux RQ + Redis 통합 검증.
2. `retry_after=61`이면 그보다 빠르게 재실행되지 않을 것. 지수 증가·jitter 범위·최대 재시도·scheduled dedupe·최종 실패 후 producer cooldown 검증. 종료된 실패 작업의 새 enqueue 폭주도 TTL 기반 제한 여부를 명시한다.
3. 모든 upstream 호출과 single-flight 대기 순간 `session.in_transaction()==False`, DB connection 미점유를 확인. 정상·오류·타임아웃·stats/telemetry backfill·동시 중복·최종 failure mark·pending 회복을 포함.
4. replay/idempotence 결과와 fingerprint·metric/parser 버전 불변. PostgreSQL evidence 수 증가에 따라 SELECT 수가 증가하지 않고 chunk 수만 증가할 것. SQL 수·저장 시간·전체 transaction 시간을 비교.
5. 신규 lower(name) 인덱스 존재 확인 및 실제 매개변수로 EXPLAIN 확인. 큰 표본에서 실행 통계를 비교하되 작은 테이블의 정상 Seq Scan을 무조건 실패로 처리하지 않음.
6. 두 큐 구성에서 metered 차단 중 match 작업이 진행되고, API interactive reserve가 유지될 것. parity/prod Compose 렌더와 release/rollback/service identity 검사.
7. 적용 후 운영에서 worker CPU·workhorse starts/sec·실패율·queue/scheduled 수·upstream calls/min·idle transaction age·PG active query/lock wait를 동일 부하로 비교. 정적 코드나 SQLite 결과만으로 운영 개선을 완료 처리하지 않음.

## 5. 추가 운영 관측 (읽기 전용)

사건 시각의 pg_stat_activity에서 application_name/client_addr/state/xact_start/query_start/wait_event_type/wait_event/query를 함께 수집한다. idle 세션의 query는 마지막 쿼리일 수 있으므로 active SELECT로 해석하지 않는다. pg_stat_statements가 이미 활성화된 경우 total_exec_time/calls/mean_exec_time/rows와 block/temp 통계를 조회한다. 활성화되어 있지 않으면 이번 진단 중 임의 extension/restart를 수행하지 않는다.

```sql
SELECT pid, application_name, client_addr, state,
       now() - xact_start AS transaction_age,
       now() - query_start AS query_age,
       wait_event_type, wait_event, left(query, 1500) AS query
FROM pg_stat_activity
WHERE datname = current_database() AND pid <> pg_backend_pid()
ORDER BY xact_start NULLS LAST;

SELECT tablename, indexname, indexdef
FROM pg_indexes WHERE schemaname = 'app'
  AND tablename IN ('players', 'player_match_refs', 'matches',
                   'weapon_use_evidence', 'damage_evidence', 'kill_evidence');
```

문제 SQL을 식별한 뒤 우선 EXPLAIN으로 확인하고, EXPLAIN ANALYZE는 실제 쿼리를 실행하므로 격리된 복제 데이터/제한된 부하에서 수행한다. worker job_id별 시작·실패 시각, RQ scheduled registry score, 같은 PID 수명과 starts/sec를 비교해야 fork 폭주를 입증할 수 있다.

## 6. 이번 검증 결과와 제한

- `python tools/projectctl.py context`: 초기 CHECKPOINT_MATCH. 기존 `tools/week6_lab.db` 보존.
- `python tools/projectctl.py verify-data`: 6 PASS / 0 FAIL.
- budget/RQ/service/capacity 묶음: 22 PASS / 1 FAIL. 실패는 Docker 엔진 부재로 Local Parity fixture worker에 연결하지 못한 것. 검사 약화/skip 없음.
- `.agent/evidence/2026-11-06-rate-limit-cpu-probe.py`: fake clock + 실제 SQLite repository로 위 대기/트랜잭션/SELECT 횟수 재현, assertions PASS. 운영 PostgreSQL·Linux fork·실 API 호출 없음.
- `python tools/projectctl.py verify-ingestion`: 로컬 PostgreSQL 127.0.0.1:55432 연결 부재로 integration test 대기가 길어져 이번에 시작한 검사 프로세스만 중단했다. 따라서 BLOCKED/미완료이며 PASS가 아니다. 별도 2초 TCP 연결 시도도 TimeoutError였다. 해당 gate의 migration probe에는 과거 head `20260922_0004`가 남아 있어 현행 `20261101_0010`과도 불일치한다. 이번 진단에서 gate를 변경하지 않는다.

공식 동작 참고: [RQ retry](https://python-rq.org/docs/exceptions/), [RQ worker lifecycle](https://python-rq.org/docs/workers/), [SQLAlchemy 2.0 Session/autobegin](https://docs.sqlalchemy.org/en/20/orm/session_basics.html#auto-begin), [PostgreSQL activity state](https://www.postgresql.org/docs/18/monitoring-stats.html), [expression index](https://www.postgresql.org/docs/18/indexes-expressional.html).
