# Crawler budget / rate-limit release COMPLETE — 2026-11-06 KST

Web/API/both worker services run 1c61afa3a047fcd2cc1ad135802a6e5a2dd10073. Canonical backend+web release exited0 with new successful OCI daily backup, additive0011 valid/ready index, health/smokes/admin401 and unchanged production PG/Redis identities. Web rollback2a9b89c; backend rollback41d493e; retain both consumers on rollback. Dedicated noninteractive acquisition widget/keypair live; login key preserved. Production image tag persisted in root-only env.

Live anonymous/forged acquisition428/no-store, coldHTML200, zero cold-player rows, foreignOrigin403, malformed400; ordinary/GPTBot/l9scan origin probes allHTML200/API428 after temporary UA deny retired(configtest/reloadPASS). Keypair matches running Web; public acquisition key built. Four services healthy/restarts0 at acceptance. Actual live home desktop1440/mobile390 has no pageerrors/overflow; screenshots inspected. Actual successful production Turnstile token exchange was not exercised by this worker; fixture browser flow and real configured pair verified. Long-term520/521/OOM eradication is not claimed.

Fresh fullbackend430PASS; ops/inventory233PASS; fullParity23PASS; Trivy0HIGH/CRITICAL+secret; ordinaryRQsingle0.123s,batch0.685s,failures0;65s budget actual61s wait CPU0.000058s. Quiet capacityPASS(total403.4MiB,authp9575.8ms). First capacity auth123.99ms failure during concurrent scan/tests retained. Exact old split-image rollback/return in isolatedQA preserved manifests+dependencyIDs.

Compose assigned match consumer worker-2, so both archive/patch-note systemd units now resolve Compose service names; RED2/GREEN233, systemd verify/import probesPASS, no sync triggered. API/Web candidate image IDs remained exact pre-scanned images. Temporary secret staging removed. OwnedQA namespace containers/network stopped after label verification; volumes retained. User-operated preview3100 untouched.


--- Historical implementation evidence ---

# 봇의 PUBG API 예산 소모와 원본 서버 오류 — 2026-11-06

## 현재 결과

운영 Apache의 임시 제한은 적용했다. GPTBot/l9scan의 전적·비교·product API·OG API 접근은 프록시 앞에서403으로 종료한다. 일반 브라우저의 같은 전적 페이지와 robots.txt는200이었다. 이후 실제 GPTBot 트래픽의 최근5분 집계에서 전적 경로는198건 모두403이었다. 허용된200은 로그인/가입/정적 파일이었다. User-Agent를 위장하면 이 임시 제한을 피할 수 있으므로 최종 보안 경계로 간주하지 않는다.

앱의 근본 수정은 소스에 구현했고 아직 Web/API 이미지 배포·운영 마이그레이션·Git commit/push는 하지 않았다. 기존 미커밋 rate-limit recovery 변경과 tools/week6_lab.db를 보존했으며 작업 브랜치는 codex/crawler-budget-protection이다.

## 확인한 원인과 한계

- 원본 로그의11:20:18–12:22:35 KST GPTBot 요청2,799건, 최대98/min. 대부분 한·영 플레이어 페이지였다. SSR이 player/season/ranked/lifetime/mastery 등을 읽으면서 cold lookup이나 stale refresh를 일으킬 수 있었다. 기존 대화형 PUBG 예산은 사람 확인 없이 이 읽기 경로에도 사용됐다.
- API 프로세스는11:08:20,11:46:49 KST에1GiB cgroup OOM으로 종료됐다. Apache에는11:46경 UI/API 응답 지연·연결 reset이 기록됐다. 당시 정상 브라우저 요청도 영향을 받았다.
- Cloudflare 실제 UI에서520 10건과521 8건을 각각 필터링했다. 모두158.69.117.45, Chrome124 표시, pubginsight.com의 서로 다른 플레이어 경로였다. 이18건을8443 포트 스캔으로 해석할 근거는 없었다. 개별 RayID/정확한 발생 시각을 확보하지 않아 OOM이18건 모두의 원인이라고 단정하지 않는다. 조회 후 필터는 전체 보기로 복원했다.
- player analytics는32경기 전체 참가자의 evidence를 로드했다. 다른 참가자100개의 weapon event가 실제 ORM 객체로 로드되는 회귀를 재현했다. 수정은 SQL에서 해당 플레이어의 공격·가한 피해·킬·부착물·순위만 읽는다. Full match detail은 그대로다. 모든 무기/부착물 metric의 fixture 결과가 필터 전과 일치했다.
- 운영 DB에서 제한된 읽기 전용 행 수 비교를 시도했으나3초 statement timeout에 걸렸다. 재시도하지 않았으며 실제 운영 행 수·메모리 절감률·향후 OOM 해소를 인증하지 않는다. 임시 제한 이후 API CPU0.16%,357MiB의 한 시점 관측은 장기 성능 인수가 아니다.

## 승인된 보호 방식

사용자는 비회원 유지+사람 확인을 선택했다. ADR0009가 계약이다.

- 모든 HTTP product service는 유효한 grant가 없으면 PUBG 호출·RQ 신규 작업 등록을 하지 않는다. User-Agent를 사람 판별에 사용하지 않는다. SSR과 OG는 grant를 전달하지 않는다.
- 신규 수집이 필요한 cold read는428 HUMAN_VERIFICATION_REQUIRED이며404를 꾸며내지 않는다. 이미 저장된 pending/stale 응답은 공개로 유지하되 브라우저가 사람 확인 후 처리를 이어간다.
- Next.js의 /api/pubg/verify는 Origin·최대4KiB body·scope·trusted IP를 검사하고 Turnstile action/hostname을 서버 검증한다. IP당10분10회 제한과Redis atomic counter를 사용한다.
- 256-bit random grant는SHA256 key로Redis에600초 보관하며 IP와한 player/match/leaderboard scope에만 유효하다. 계정 인증으로 사용하지 않는다. 브라우저 메모리에만 보관한다. 위조·다른 IP·다른 scope·실제Redis 만료는 모두 acquisition을 허용하지 않는다.
- 병렬 요청은 인증을 공유하고 늦게 도착한428은 더 새 grant를 재사용한다. 취소·90초 만료·페이지 이동은 대기 요청과 해당 dialog만 종료한다. 재시도는1회다.
- 신규 성공 응답 형태나 parser/metric version, dependencies는 변경하지 않았다. Grant는 Next.js 소유 조정 경계이며 기존 생성형 product REST types를 중복 정의하지 않았다.

## 검증

- 새 backend6개 회귀와 관련 service/security/repository/metrics 검증 통과. 새 web14개 회귀 통과. 독립 리뷰의 pending deadlock, 만료 dialog, 취소 후 늦은 응답, 병렬428 경합을 재현하고 수정했다. 별도 탐색에서 발견한 cold-match false404와 페이지 이동 취소도 RED→GREEN.
- canonical verify-ui PASS; optimized Next build+TypeScript PASS. 로컬 build의 공개 Turnstile 키는 QA용 공식 test key이며 이 산출물을 운영 이미지로 배포하지 않았다.
- verify-data6/6, verify-contract3/3, verify-security7/7(인증47tests), verify-ingestion4/4 PASS. 변경 backend Ruff PASS; acquisition/API dependency/app mypy3files PASS.
- 격리된 OCI PostgreSQL18.6/Redis8.10.1을 사용했고 운영 volume·환경 파일·데이터는 mount하지 않았다. SSH tunnel만으로 접근했으며 app migration0011의실제 실행이 통과했다. PostgreSQL 연결 전체 backend는428PASS/2FAIL이었다. 잔여는 test_api_contract.py::TestEndpointInventory::test_summary_routes_bind_typed_200_contracts (전체 실행에서 기존 admin403; 단독PASS), test_phase9_worker_capacity.py::test_isolated_fixture_worker_capacity_meets_frozen_rq_budgets (Windows Local Parity Docker 미실행)다. 새 skip나 gate 완화는 없다.
- 실제 Redis/PG+localhost FastAPI fixture transport로 anonymous/forged/wrong-IP/wrong-scope/만료 grant428 및 player write/queue 증가0을 확인했다. 유효 grant만200+fixture 데이터 저장, 이후 cached anonymous200과 cold summary428을 확인했다. 실제 PUBG를 호출하지 않았다.
- 추가 격리 Linux 실행에서 기존 capacity probe가 idempotent ingest의정상 None 반환을 처리하지 못해8batch 실패하는 것을 재현했다. HEAD에도 같은 None 계약이 있었다. 검사 코드는 None일 때 complete persisted result를 반드시 확인하도록 수정했으며 실패/시간/중복 점유 임계값은 유지했다. 재실행 single0.082s,batch0.305s,failed0,duplicate occupancy1,queue0,live network0; 관련 ops22PASS. 이는 전체 Local Parity topology나 실제 forked RQ timing 인수가 아니다.

## 운영 변경과 복구

운영은 /etc/apache2/sites-available/pubginsight.conf만 제한 규칙을 추가했다. 원래 파일은 /etc/apache2/sites-available/pubginsight.conf.before-crawler-20261106에 보존했다. apache2ctl configtest Syntax OK 후 reload했고7개 응답 probe를 확인했다. 근거 .agent/evidence/2026-11-06-crawler-containment.log. Web/API/PG/Redis 이미지나 운영 DB schema는 변경하지 않았다.

복구는 원래 파일을 되돌린 후 configtest와reload를 수행하는 절차다. 보안 완화가 되므로 자동으로 되돌리지 않는다. 앱 보호를 검증·배포한 후 임시 제한 제거 여부를 결정한다.

## 아직 남은 인수

실제 브라우저 QA용 127.0.0.1:3100 Next server 실행은 자동 승인 검토에서 blocked by policy로 거부됐다. 사용자가 명시적으로 실행을 허용한 뒤에도 같은 거부가 반복됐다. 이를 다른 방식으로 우회하지 않았으며 실제 브라우저의 modal/focus/mobile·실제 production Turnstile 성공을 검증했다고 주장하지 않는다. DOM/서버 연동 회귀와 빌드만 통과했다.

다음은 허용된 실행 경로에서 실제 브라우저 QA, full Local Parity/release acceptance, 두 worker topology/배포 호환성 확인이다. 이전 rate-limit 후보와파일이 겹치므로 그 변경의 인수도 함께 확인해야 한다. 그 전에는 새 앱 경계를운영 적용 완료 또는 모든520/521/OOM 해결이라고 보고하지 않는다.

격리 QA 컨테이너2개와 task label을 확인한 network는 검증 종료 후 제거했다. SSH tunnel과 localhost fixture API도 종료했다. 운영 컨테이너/volume은 변경하지 않았다. 최종 PG suite 재실행도428PASS/2동일실패였다. .agent/evidence/2026-11-06-crawler-backend-pg-final.{log,xml}, 2026-11-06-crawler-qa-cleanup.log 참조.

## Continuation update — dedicated automatic verification and isolated acceptance

Created a dedicated Non-interactive Turnstile widget for pubginsight.com, without pre-clearance. Acquisition uses NEXT_PUBLIC_PUBG_ACQUISITION_TURNSTILE_SITE_KEY and PUBG_ACQUISITION_TURNSTILE_SECRET_KEY; existing login keys remain independent. Secret stored root-only and production.env backed up before merge. Images have not yet been activated.

The user manually started the preview after automatic launch was rejected. Actual Edge browser1440/390 automatic fixture flow passed: SSR200, one grant,6 proof retries each, zero runtime errors/overflow. This is not a live Turnstile token acceptance claim. Dedicated-key regressions, canonical UI and optimized build passed.

Fresh ops/projectctl220PASS. Corrected obsolete384m test expectation to the approved1024m baseline; both384m and1536m negative controls still fail. Account-route principal overrides now restore between tests (combined41PASS).

Full Parity on the shared OCI host must use a separate COMPOSE_PROJECT_NAME, network and both named volumes; no production volumes/environment are mounted. Compose namespace overrides retain production defaults. verify-parity --network checks exact expected network membership; wrong-network negative control fails. Remaining: isolated fullParity/ordinaryRQ and release gates, then authorized canonical deployment.


## Fresh Linux acceptance

Exact1c61afa ARM64 images built, SHA256 archive matched. FullParity23PASS on isolated project/network/volumes; BetterAuth CLI owns QA auth migration and Alembic0011PASS. Fullbackend430PASS after repairing endpoint inventory assumptions (precise428/no-store, valid map key, absent data404 and refresh-unavailable503). Both images Trivy ignore-unfixed HIGH/CRITICAL+secret zero. Ordinary forkedRQ fixture single0.123s/batch0.685s,zero failures and live calls. Ordinary child budget wait61.000s CPU0.000058s against65s budget. First capacity run overlapped scans/tests, authp95123.99ms exceeded100ms; allothermetrics passed, no threshold relaxed. Quiet rerun pending. Application release still not activated.


## Release acceptance and activation started

Quiet capacityPASS: webp9532.2ms,API37.0ms,auth75.8ms,PG0.292ms,Redis0.171ms,total403.4MiB,combined workers101.2MiB; allHTTP errors0. Exact existing production split Web2a9b89c/backend41d493e rollback and return to candidate passed in QA; database manifests and PG/Redis identities remained equal. Parity23PASS after return. Production Compose worker definitions synchronized preserving Web pin and other settings; dedicated secret env added, archive unit updated. First config precheck found absent inherited image-tag env and restored its own file change before any activation; explicit candidate tag config passed. Canonical backend release now running, taking required fresh backup before migration/activation.
