# Crawler budget / rate-limit release COMPLETE — 2026-11-06 KST

Web/API/both worker services run 1c61afa3a047fcd2cc1ad135802a6e5a2dd10073. Canonical backend+web release exited0 with new successful OCI daily backup, additive0011 valid/ready index, health/smokes/admin401 and unchanged production PG/Redis identities. Web rollback2a9b89c; backend rollback41d493e; retain both consumers on rollback. Dedicated noninteractive acquisition widget/keypair live; login key preserved. Production image tag persisted in root-only env.

Live anonymous/forged acquisition428/no-store, coldHTML200, zero cold-player rows, foreignOrigin403, malformed400; ordinary/GPTBot/l9scan origin probes allHTML200/API428 after temporary UA deny retired(configtest/reloadPASS). Keypair matches running Web; public acquisition key built. Four services healthy/restarts0 at acceptance. Actual live home desktop1440/mobile390 has no pageerrors/overflow; screenshots inspected. Actual successful production Turnstile token exchange was not exercised by this worker; fixture browser flow and real configured pair verified. Long-term520/521/OOM eradication is not claimed.

Fresh fullbackend430PASS; ops/inventory233PASS; fullParity23PASS; Trivy0HIGH/CRITICAL+secret; ordinaryRQsingle0.123s,batch0.685s,failures0;65s budget actual61s wait CPU0.000058s. Quiet capacityPASS(total403.4MiB,authp9575.8ms). First capacity auth123.99ms failure during concurrent scan/tests retained. Exact old split-image rollback/return in isolatedQA preserved manifests+dependencyIDs.

Compose assigned match consumer worker-2, so both archive/patch-note systemd units now resolve Compose service names; RED2/GREEN233, systemd verify/import probesPASS, no sync triggered. API/Web candidate image IDs remained exact pre-scanned images. Temporary secret staging removed. OwnedQA namespace containers/network stopped after label verification; volumes retained. User-operated preview3100 untouched.


--- Historical implementation evidence ---

# Rate-limit CPU recovery — implementation and verification

기준일: 2026-11-06 KST. 사용자 승인에 따라 실제 소스·테스트·인프라 설정을 수정했다. 운영 배포, 마이그레이션 적용, Git commit/push는 수행하지 않았다. 저장소 원장 기준 구현 단계는 완료했으며 PostgreSQL/Redis/Linux RQ 통합 검증은 환경 제약으로 PARTIAL이다.

## 반영한 동작

- `pubg-insight-metered`: player discovery/summary 전용 일반 RQ 워커 1개. `pubg-insight` + `pubg-insight-backfill`: 경기 분석/백필 워커 1개. production/parity 모두 같은 분리 구성이다.
- 부모 dequeue/heartbeat 개조 없이 background 요청 예산 대기를 8초에서 65초로 변경했다. 61초 창을 가상 시계에서 한 번에 기다리는 실제 client 경로를 검증했다. 다른 요청과 경합하면 65초가 지나도 슬롯을 얻지 못할 수 있으므로 이후 재시도도 유한하게 유지한다.
- rate-limit 오류만 `max(retry_after or 60, 60 * 2**attempt) + randint(0,5)`로 지연한다. 최대 재시도 3회와 일반 transient 오류의 기존 정책은 유지한다. 마지막 실패에도 job ID별 Redis cooldown을 남기고 새 요청은 그 기간 뒤로 예약한다.
- metered producer의 기존 상태 조회·cooldown 확인·enqueue를 하나의 Redis admission lock 안에서 수행한다. Redis 연결/lock 대기 시간은 제한하며 실패 시 새 작업을 넣지 않는다. 이미 queued/started/scheduled인 작업의 retry 예산은 재설정하지 않는다.
- 65초 대기가 한 작업에서 여러 번 생길 수 있어 새 player job은 180초, summary job은 600초 timeout을 사용한다. 기존 큐의 job 객체는 원래 timeout/retry 설정을 유지한다.
- SQLAlchemy 세션의 짧은 조회/pending 단위를 commit·close하여 연결을 반환한 뒤 HTTP/Telemetry/정규화를 수행한다. 재사용 가능한 가벼운 Session 객체는 결과 저장 때 새 트랜잭션을 시작한다. 작업 전체에 걸쳐 DB 연결이나 트랜잭션을 붙잡지 않는다.
- discovery는 DB commit 후 fan-out하며, 기존 경기의 stats/spatial backfill은 모든 fetch/parse가 끝난 후 함께 저장한다. 예외 시 쓰기 트랜잭션을 rollback한다. 네 종류의 job 모두 client 종료를 보장한다.
- pending은 짧은 독립 트랜잭션으로 기록하며 600초 후 복구 대상이다. 조건부 upsert와 pending timestamp 비교로 늦은 실패가 다른 시도의 fresh pending/complete를 덮어쓰지 못하도록 했다. header 저장도 complete/fresh pending을 원자적으로 보호한다.
- 이벤트별 존재 확인 SELECT를 제거하고 500행 단위 conflict-ignore INSERT로 변경했다. PostgreSQL과 SQLite 경로 모두 같은 PK/fingerprint를 사용한다. 1,002개 weapon 입력을 두 번 저장한 회귀에서 존재 확인 SELECT 0회, weapon INSERT 6회, 저장 행 1,001개를 확인했다.
- `ix_players_platform_lower_name` 비고유 표현식 인덱스를 ORM metadata와 `20261106_0011` additive migration에 추가했다. PostgreSQL은 CONCURRENTLY로 생성하며 autocommit 경계를 명시했다. 인덱스 SQL/metadata는 검증했으나 실제 PostgreSQL 적용·실행 계획은 미검증이다.

## 인프라 및 롤백

두 worker 모두 같은 pinned backend image, budget/reserve 환경 변수, private network 및 보안 설정을 사용한다. 컨테이너별 RQ hostname/queue/state 등록을 확인하는 health check를 추가했다. 기존 보안 검사가 worker를 누락하지 않도록 서비스 정의를 명시적으로 유지하고 metered 서비스도 보안 검사 대상에 포함했다.

backend release는 두 서비스가 host Compose에 존재하는지 변경 전에 확인하고, API + 두 worker를 활성화한다. 명시적 scale=1, 정확히 하나의 컨테이너, 각각의 image tag/health를 검사한다. 후속 `compose ps`에도 대상 image tag를 전달하므로 환경 변수 누락으로 정상 배포가 잘못 실패하지 않는다. rollback도 이전 backend image로 두 큐 소비자를 유지한다. 기존 job 함수 경로와 일반 RQ CLI는 이전 이미지에 이미 존재한다. Web release는 두 worker를 포함한 기존 worker container ID 보존도 확인한다.

배포 전 운영 host의 worker 정의를 후보 설정과 동기화해야 한다. Web의 별도 고정 image tag, 다른 host 설정, PostgreSQL/Redis는 보존한다. archive timer unit도 metered 컨테이너 대상으로 갱신하고 정의를 reload해야 한다. 절차는 RELEASE_RUNBOOK과 ADR 0008에 기록했다. 이 준비나 실제 활성화를 이번 로컬 작업에서 실행했다고 주장하지 않는다.

## 변경 파일 목록

### 애플리케이션 및 migration

| 파일 | 목적 |
|---|---|
| `backend/src/pubg_insight/pubg/budget.py` | background 대기 한도 65초 상수 |
| `backend/src/pubg_insight/jobs/queue.py` | metered 큐, timeout, reset-aware retry/cooldown, 원자적 producer admission |
| `backend/src/pubg_insight/jobs/ingestion.py` | 대기 정책·백오프 연결, 모든 job의 client 정리 |
| `backend/src/pubg_insight/pubg/ingestion.py` | 외부 호출 전 DB 자원 반환, commit/fan-out/atomic backfill, pending 소유 시각 |
| `backend/src/pubg_insight/repositories/ingestion.py` | DB 경계, stale pending 조회, 조건부 상태 전이, bulk evidence INSERT |
| `backend/src/pubg_insight/repositories/models.py` | 이름 검색 표현식 인덱스 metadata |
| `backend/src/pubg_insight/services/product.py` | 요약·cold read·single-flight 전 세션 종료, stale pending orphan 복구 |
| `backend/alembic/versions/20261106_0011_player_name_lookup.py` | concurrent additive expression-index migration |

### 인프라 및 검사 도구

| 파일 | 목적 |
|---|---|
| `infra/compose.production.yaml` | metered1 + match/backfill1, health·budget env |
| `infra/compose.parity.yaml` | 동일 worker topology와 health |
| `infra/release/backend-release.sh` | 두 소비자의 활성화·image/health/scale 검사와 rollback |
| `infra/release/web-release.sh` | 기존 worker ID 보존 검사 |
| `infra/systemd/pubg-insight-archive.service` | archive의 metered 컨테이너 대상 |
| `tools/projectctl.py` | 두 worker/큐/health/image 검증 및 현행 migration head |

### 테스트

- 추가: `backend/tests/test_rate_limit_recovery.py`, `backend/tests/test_ingestion_transaction_boundaries.py`, `backend/tests/test_ingestion_bulk_sql.py`, `tests/ops/test_worker_topology.py`.
- 수정: `backend/tests/test_rq_ingestion.py` (timeout·Redis TTL 입력), `backend/tests/test_v2_match_stats_and_ranked.py` (새 repository 경계의 in-memory test double), `tests/test_projectctl.py` (두 worker/current migration 기대값), `tests/ops/test_security_contract.py` (metered 보안 경계도 검사; 기존 API 메모리 기대값은 변경하지 않음).

### 문서·이어받기 상태

- `README.md`, `docs/ARCHITECTURE.md`, `docs/ENVIRONMENT.md`, `docs/quality/QUALITY_GATES.md`, `docs/quality/RELEASE_RUNBOOK.md`.
- 추가: `docs/adr/0008-metered-worker-recovery.md`, `docs/superpowers/plans/2026-11-06-rate-limit-recovery.md`, 이 보고서.
- `.agent/task.yaml`, `.agent/workplan.json`, `.agent/handoff.md`, `.agent/checkpoint.json`에 승인·진행·검증 제한을 기록했다.
- 기존 감사 보고서 `2026-11-06-rate-limit-cpu-audit.md`, 이전 evidence 및 `tools/week6_lab.db`는 보존했다. 기존 미추적 감사 파일을 이번에 새로 만든 구현 파일로 집계하지 않았다.

## Fresh 검증 결과

| 검사 | 결과 및 범위 |
|---|---|
| 집중 regression (queue/DB/bulk/product/cache/history + topology/projectctl) | **226 PASS** |
| `projectctl verify-data` | **6 PASS / 0 FAIL**; parser/metric/fixture/security/model 경계 |
| `projectctl verify-contract` | **3 PASS / 0 FAIL**; OpenAPI 및 생성 TypeScript 불변 |
| 실제 Docker Compose config render | production/parity **PASS**. Docker daemon은 필요 없는 구성 검사이며 실제 기동 아님 |
| Bash 구문 및 controlled activation/rollback | **PASS**. missing worker 거부, 두 소비자 유지, image-tag 환경 전달 확인; 실제 Docker 배포 아님 |
| 수정한 production/migration 파일 Ruff | **PASS** |
| 핵심 queue/pubg-ingestion/repository mypy | **PASS**. 수정 범위 7파일 검사에는 기존 7개 타입 오류가 남음(아래 참조) |
| 전체 backend suite | **376 PASS / 2 FAIL / 31 ERROR / 15 SKIP**, 78.73초. skip은 기존 suite 조건이며 새 skip 추가 없음 |
| root ops + projectctl suite | **218 PASS / 1 FAIL** |
| `projectctl verify-ingestion` | **2 PASS / 2 FAIL**: repository replay/RQ orchestration PASS, 실제 PG head/pipeline 연결 FAIL |
| `projectctl verify` | **15 PASS / 5 FAIL**: 기존 frozen protocol 바이트 해시, Node/uv/pnpm의 Node 버전 불일치, Docker daemon 부재. 검사/pin/protocol을 완화하지 않았으며 checkpoint freshness는 PASS |

전체 backend 실패/오류:

1. `test_api_contract.py::TestEndpointInventory::test_summary_routes_bind_typed_200_contracts`: 전체 실행에서는 `/api/v1/admin/notices`가 403인데 기존 inventory 기대값이 200/401/503이다. 단독 실행은 PASS였다. 인증 동작/허용 status 기대값을 이번 변경에서 완화하지 않았다.
2. `test_phase9_worker_capacity.py::test_isolated_fixture_worker_capacity_meets_frozen_rq_budgets`: Docker engine 없음.
3. PostgreSQL 부재로 31개 setup ERROR: account repository/service 19개, ingestion pipeline 5개, phase5 vertical slice 4개, phase7 saved-comparison repository 3개. 개별 이름·traceback은 `.agent/evidence/2026-11-06-recovery-backend-final.log`와 XML에 모두 기록했다. PGCONNECT_TIMEOUT=2로 연결 대기만 제한했으며 test를 skip하거나 DB 결과를 mock하지 않았다.

root ops의 잔여 실패는 `test_security_contract.py::test_production_services_enforce_frozen_memory_budgets`다. HEAD에서도 API 실제 제한이 1024m인데 검사 기대값이 384m이었다. 이번 작업은 해당 API 메모리나 기대값을 변경하지 않았다. 증거: `.agent/evidence/2026-11-06-security-baseline.txt`.

7파일 mypy 잔여 7건은 기존 ProductService의 Any 반환 2건, summary job의 서로 다른 response 모델 대입 4건, `_is_final_attempt`의 BaseException/Exception annotation 1건이다. HEAD 별도 복사본에서도 같은 오류들을 확인했다. 추가로 baseline transitive-import 오류도 있었으므로 전체 mypy 개선율을 주장하지 않는다. 로그는 `.agent/evidence/2026-11-06-recovery-mypy-{baseline,current}.log`에 보존했다.

## 독립 리뷰 및 수정

독립 reviewer는 Critical/Minor 없이 Important 2건을 발견했다. 동시 producer의 중복 enqueue 및 retry 상태 덮어쓰기, 그리고 DB 상태 조회와 갱신 사이의 경합이다. 두 항목 모두 실패 재현을 먼저 확인하고 Redis admission lock과 조건부 upsert/pending timestamp로 수정했다. 새 5개 regression과 집중 suite가 통과했다. 이후 자체 배포 검토에서 `compose ps`의 image-tag 환경 전달 누락도 RED→GREEN으로 보완했다. 수정 후 재리뷰를 중복 수행하지 않고 회귀 검증으로 확인했다.

Reviewer가 판단을 보류한 두 범위에 대한 결정:

- 실제 PostgreSQL 동시성·query plan·migration 실행: 로컬 실행 환경이 없으므로 **미검증**으로 유지한다. SQLite 경합/SQL 생성 결과만으로 DB 운영 인수를 주장하지 않는다. 잘못 가정할 경우 PG 특유의 잠금·마이그레이션 오류가 남을 수 있어 배포 전 통합 검증이 필요하다.
- Linux forked RQ timing 및 실제 activate/rollback: **미검증**으로 유지한다. controlled shell/RQ 경계 검사만 통과했다. 잘못 가정할 경우 운영 queue drain·등록·롤백 문제가 남을 수 있어 실행 환경에서 별도 확인한다.

## 다음 검증 경계

실행 가능한 PostgreSQL 18/Redis 8 및 Linux RQ/Parity 환경에서 additive migration, bulk insert/idempotence, pending 동시성, 65초 대기·scheduled retry/cooldown, 두 worker health/queue drain, canonical ingestion/parity/capacity gate를 확인한다. 실제 운영 CPU·fork 빈도·idle transaction age·문제 SELECT 계획의 개선은 이 로컬 검증으로 확정하지 않았다. 저장소 handoff는 새 checkpoint와 CHECKPOINT_MATCH로 보존한다.
