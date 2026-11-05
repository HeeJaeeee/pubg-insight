# PUBG Insight 프로젝트 전체 정의서

> **2026-11-05 현재 상태 안내:** 아래는 2026-09-08 수업용 v1.0 정의서와 당시 조사·팀·일정의 원문이다. 현재 구현 전체의 유일한 운영 기준 문서로 사용하지 않는다. 실제 서비스는 [현재 구현·운영 상태](../CURRENT_STATUS.md), [전체 변경 이력](../CHANGELOG.md), 저장소의 제품/아키텍처/데이터/API 계약과 후속 ADR을 따른다. 수업 제출 HWP/PDF/DOCX와 이전 스프린트 보고서는 해당 제출일의 기록으로 보존하며 이번 운영 문서 감사에서 내용을 다시 작성하거나 새로 검증하지 않았다.

> 문서 목적: 이 파일은 **PUBG Insight 프로젝트에 관해 지금까지 확정·논의·검증한 모든 정보, 구현 범위, 데이터 정의, 아키텍처, UI/UX 원칙, 기술 스택 선정 이유, 대안 검토, AI/Vibe Coding 운영 규칙, 위험요소, 일정, 인수 기준, 외부 근거와 결정 이력**을 하나의 기준 문서로 보존한다. 요약본이 아니라 프로젝트의 단일 기준점(Single Source of Truth)이다.
>
> 조사 기준일: **2026-09-08**
>
> 프로젝트 성격: 학사 과정 Lab-scale 실무 프로젝트 / 2인 팀 / 실제 시중 웹 서비스와 비교해도 어색하지 않은 품질을 목표로 하되, 내부 구조는 12주 내 구현 가능한 수준으로 통제한다.

---

# 0. 문서 정보

| 항목 | 내용 |
|---|---|
| 프로젝트명 | **PUBG Insight : 배틀그라운드 게임 상세 전적 분석 및 무기·파츠 통계 웹 서비스** |
| 팀원 | **권현근 (202195004), 김재희 (202295008)** |
| 성과목표 | **프로그램등록** |
| 문서 버전 | v1.0 |
| 작성 기준일 | 2026-09-08 |
| GitHub Repository | [HeeJaeeee/pubg-insight](https://github.com/HeeJaeeee/pubg-insight) — 저장소 확정 정보는 2026-11-05 갱신; 아래 원문 기준일은 유지한다. |
| 주요 외부 데이터 | PUBG Game Data Service API, Match, Season/Ranked/Lifetime Stats, Weapon Mastery, Match Telemetry |
| 배포 목표 | Oracle Cloud Infrastructure(OCI) 기반 단일 소규모 프로덕션 배포 |
| 프론트엔드 품질 원칙 | AI 양산형/템플릿형 UI 금지, 실제 브라우저 구현 기반, 시각 회귀 테스트 필수 |

---

# 1. 프로젝트의 출발점과 문제 정의

## 1.1 기존 서비스에서 해결되지 않는 문제

현재 배틀그라운드 전적 서비스는 OP.GG, DAK.GG, Tracker Network 등 이미 완성도가 높은 상용/대규모 서비스가 존재한다. 이들은 플레이어 검색, 시즌/경쟁전 기록, 순위표, 최근 경기, K/D, 승률, 평균 딜량 등 일반적인 전적 탐색에는 충분히 강하다. 따라서 단순히 "배틀그라운드 전적검색 사이트"를 만드는 것은 차별성이 약하고 학사 프로젝트로서도 데이터 조회 화면을 복제하는 수준에 머물 위험이 있다.

PUBG Insight의 핵심 문제 정의는 다음과 같다.

1. 기존 서비스의 핵심 전적은 **결과 중심**이다. 사용자가 어떤 총기를 실제로 발사했는지, 어떤 부착물이 발사 시점에 장착되어 있었는지, 해당 선택이 어떤 경기 결과와 함께 나타났는지를 한 화면에서 일관된 기준으로 보기 어렵다.
2. PUBG 공식 데이터는 이러한 분석의 원재료를 상당 부분 제공하지만 Match Telemetry는 방대한 이벤트 배열이며 `LogItemAttach`, `LogItemDetach`, `LogItemEquip`, `LogPlayerAttack`, `LogPlayerTakeDamage`, `LogPlayerKillV2` 등의 이벤트를 조합해야 의미 있는 파생 통계가 된다.
3. 단순 UI 대시보드는 AI로 빠르게 생성할 수 있으나, 사용자의 요구는 그러한 **AI 양산형 SaaS 대시보드**가 아니다. 실제 시중 서비스처럼 데이터 우선순위, 타이포그래피, 이미지 처리, 빈 상태/오류 상태, 반응형 동작까지 일관된 제품 품질을 가져야 한다.
4. 반대로 학사 프로젝트에서 모든 Telemetry 이벤트를 데이터 레이크로 축적하거나 실시간 리플레이 엔진, 머신러닝 추천, 마이크로서비스/Kubernetes를 도입하면 본질보다 인프라·리버스 엔지니어링 난도가 과도하게 높아진다.

따라서 본 프로젝트는 **"공식 데이터에서 직접 계산 가능한 개인 단위 무기·부착물 사용 패턴을 정확히 정의하고, 필요한 이벤트만 처리하는 가벼운 분석 파이프라인 + 고품질 웹 UX"**에 집중한다.

## 1.2 해결 방안

- 닉네임과 플랫폼으로 플레이어를 검색한다.
- 공식 PUBG API에서 플레이어, 시즌, 경쟁전, Lifetime, 최근 Match ID를 가져온다.
- 최근 경기 Match/Telemetry를 비동기로 수집한다.
- Telemetry 전체를 영구 보관하는 대신 프로젝트가 필요한 이벤트만 파싱하여 정규화된 파생 레코드로 저장한다.
- 총기 "사용"을 단순 획득/장착이 아니라 **실제 발사 이벤트(`LogPlayerAttack`)가 한 번 이상 존재한 경우**로 정의한다.
- 부착물 "사용"은 총기 획득 시점이 아니라 **그 총기를 실제 발사한 시점의 `Item.attachedItems` 및 attach/detach 상태**를 기준으로 계산한다.
- 개인의 최근 분석 경기 범위 내 총기 사용률, 킬, 피해량, 평균 순위, 부착물 사용률을 제공한다.
- 장기간 상세 전적은 서비스가 사전에 수집해 둔 경기만 제공한다. 공식 Match 보존 기간보다 오래된 데이터를 사후 복원할 수 있다고 표현하지 않는다.
- UI는 실제 코드로 구현하며 공식 PUBG 이미지 리소스를 사용한다. UI 자체를 이미지 생성 모델로 생성하지 않는다.

## 1.3 제품 가치

- **개인화된 장비 분석:** 사용자가 실제로 발사한 총기와 발사 시점 파츠를 기준으로 사용 패턴을 볼 수 있다.
- **통계 정의의 투명성:** "사용률"의 분모/분자를 화면 도움말에서 명시해 오해를 줄인다.
- **시각적 완성도:** 데이터 사이트 특성에 맞는 고밀도이면서도 과도하게 카드화되지 않은 정보 구조를 제공한다.
- **학사 프로젝트 현실성:** Match/Telemetry에서 필요한 이벤트만 추출하고 단일 서버 + 단일 DB + 경량 작업 큐로 운영한다.

---

# 2. 공식 PUBG API 지원 가능성 검증

## 2.1 실제 존재하는 데이터 경로

공식 문서 기준으로 다음 항목은 실제 존재한다.

| 개요서 표현 | 실제 형태 | 프로젝트 사용 |
|---|---|---|
| PUBG Official Game Data API | PUBG Game Data Service/API 전체 | 기반 |
| Players | `/shards/{platform}/players?...` | 닉네임→accountId, 최근 Match ID |
| Seasons | `/shards/{platform}/seasons` | 현재 시즌 식별 |
| Season Stats | `/players/{playerId}/seasons/{seasonId}` | 시즌 일반 전적 |
| Ranked Stats | `/players/{playerId}/seasons/{seasonId}/ranked` | 경쟁전 전적 |
| Lifetime Stats | `/players/{playerId}/seasons/lifetime` | 장기 집계 전적 |
| Match | `/shards/{platform}/matches/{matchId}` | 참가자/결과/Telemetry Asset 획득 |
| Weapon Mastery | `/players/{playerId}/weapon_mastery` | 개인 무기 숙련/보조 정보 |
| Telemetry | Match Asset에 포함된 CDN URL의 gzip JSON | 무기/파츠/피해/킬 이벤트 분석 |
| Samples | 일 단위 무작위 Match reference 집합 | P1/P2 표본 메타 분석에만 사용 |

중요하게, Telemetry는 일반 REST `/telemetry` 엔드포인트를 API Key로 직접 호출하는 구조가 아니다. Player → Match ID → Match → Asset URL → Telemetry CDN JSON 순서로 접근한다.

## 2.2 공식 데이터 제약

1. **Match 보존 기간 14일**: 공식 Match 데이터는 14일 이후 조회할 수 없다.
2. **플레이어 응답의 Match ID 최대 32개**: 시즌 응답에서 14일 이내 Match ID를 최대 32개 받을 수 있다.
3. **개발용 기본 Rate Limit 10 requests/minute**: Player/Season 등 rate-limited API에 적용된다.
4. **Match와 Telemetry는 rate limit 비대상**: 공식 문서가 명시한다. 따라서 사용자 검색 1건에 필요한 Player/Stats 조회를 캐시하고, 그 후 Match/Telemetry 수집은 별도 작업으로 처리하는 것이 적합하다.
5. **Samples는 모집단 추정용이 아님**: 샘플 비율이 플랫폼/시간에 대해 균일하지 않으므로 전체 플레이어 수, 전체 Match 수, 플랫폼 비교 등을 추정해서는 안 된다.
6. **API 데이터 저장 자체는 허용**: 공식 FAQ는 필요한 만큼 저장할 수 있다고 안내하지만, PUBG 공식 API와 경쟁하는 별도 API를 만들거나 공식 API를 사칭하면 안 된다.
7. **오해를 유발하는 데이터 표현 금지**: 통계의 범위와 표본을 명시한다.
8. **PUBG Mobile 데이터는 해당 API 범위에 포함되지 않음**: 프로젝트 대상은 PC/Console 공식 API 지원 플랫폼이다.

## 2.3 총기/파츠 분석이 가능한 이유

Telemetry에는 다음 핵심 이벤트가 존재한다.

- `LogItemAttach`: parentItem(무기)과 childItem(부착물) 관계
- `LogItemDetach`: 부착물 해제
- `LogItemEquip`: 장비 착용
- `LogPlayerAttack`: attacker와 weapon(Item) 제공
- `LogPlayerTakeDamage`: attacker, damage, damageCauserName 제공
- `LogPlayerKillV2`: killer/finisher, DamageInfo, victimGameResult 제공

또한 Telemetry `Item` 객체에는 `itemId`, `category`, `subCategory`, `attachedItems` 배열이 존재한다. 따라서 **발사 시점의 무기 Item에 기록된 부착물 목록을 1차 진실 원천으로 사용하고 attach/detach 이벤트를 보조적으로 사용**할 수 있다.

## 2.4 절대 하지 않을 과장

- "PUBG 전체 사용자의 정확한 M416 점유율"을 제공한다고 표현하지 않는다.
- Samples로 전체 PUBG 플레이어 수나 전체 Match 수를 추정하지 않는다.
- `Weapon Mastery`가 부착물 사용률을 직접 제공한다고 표현하지 않는다.
- 사전에 수집하지 않은 14일 이전 Match의 상세 Telemetry를 언제든 복원할 수 있다고 표현하지 않는다.
- 총기별 "K/D"를 핵심 지표로 사용하지 않는다. 플레이어의 한 번의 death를 특정 보유 무기 하나에 귀속하는 정의가 불명확하기 때문이다.

---

# 3. 경쟁 서비스 기준선과 차별화

## 3.1 기준선

- **OP.GG PUBG**: 플레이어 검색, 최근 검색/즐겨찾기, 경쟁전 시즌, 리더보드, 플랫폼 선택 등의 대형 전적 UX를 이미 제공한다.
- **DAK.GG PUBG**: Steam/Kakao/PSN/Xbox 등의 플랫폼 선택, 전적/통계/랭킹/즐겨찾기 체계를 제공한다.
- **PUBG Tracker**: 상세 전적, 리더보드, 친구 비교, 경기별 상세 정보를 제공한다.

따라서 PUBG Insight는 기존 서비스를 기능 수로 압도하려 하지 않는다. **"Telemetry에서 직접 계산한 개인 무기/부착물 사용 분석 + 지표 정의 투명성 + 고급 UI 품질"**에 집중한다.

## 3.2 차별화 포인트

1. 총기 사용을 "획득"이 아닌 "실제 발사"로 정의.
2. 부착물 사용을 "인벤토리에 소지"가 아닌 "실제 발사 순간 장착"으로 정의.
3. 무기별 사용 경기 수, 사용 경기 비율, 킬, 피해량, 평균 순위를 한 흐름에서 비교.
4. 총기별 파츠 사용률 및 가장 빈번한 파츠 조합 제공(P1).
5. 데이터 범위(최근 32경기/수집된 경기/표본)를 모든 통계에 표시.
6. 광고·프로모션형 설명 문구보다 데이터 자체가 중심이 되는 UI.

---

# 4. 대상 사용자 및 핵심 사용 시나리오

## 4.1 Persona A - 자신의 플레이를 개선하려는 일반/경쟁전 플레이어

- 닉네임을 검색해 최근 경기 흐름을 본다.
- 주력 총기와 총기별 성과를 확인한다.
- M416을 많이 사용하지만 어떤 그립/총구에서 결과가 좋았는지 살핀다.
- 최근 경기에서 자신의 실제 장비 조합을 확인한다.

## 4.2 Persona B - 팀원/친구와 플레이 스타일을 비교하려는 사용자

- 두 플레이어를 나란히 비교한다(P1).
- 평균 딜량/순위와 주력 총기 사용 패턴을 비교한다.
- 특정 총기에서 서로 다른 파츠 선호도를 비교한다.

## 4.3 비대상

- PUBG Mobile 전적 검색 사용자
- 실시간 오버레이/치트/인게임 보조를 원하는 사용자
- 모든 플레이어의 모집단 통계를 요구하는 연구 목적 사용자
- eSports 전문 대규모 데이터 웨어하우스 사용자

---

# 5. 범위 설계: 학사 과정 현실성과 제품 품질의 균형

## 5.1 P0 - 반드시 구현

1. Steam/Kakao 플레이어 닉네임 검색.
2. 현재 시즌/경쟁전/Lifetime 핵심 통계 표시.
3. 최근 Match 목록과 Match 상세.
4. 최근 Match ID(최대 32개) 수집 및 Match/Telemetry 비동기 ingestion.
5. Telemetry parser와 필요한 이벤트만 정규화.
6. 총기 실제 사용 여부/사용 경기 수/사용률 계산.
7. 총기별 킬, 피해량, 평균 순위 계산.
8. 발사 시점 파츠 상태 복원.
9. 파츠 사용 경기 수/사용률/평균 순위 계산.
10. Overview / Weapons / Attachments / Match Detail UI.
11. 공식 PUBG API Assets 기반 총기·파츠 이미지.
12. Dark/Light 모드, OS 초기값 + localStorage 사용자 선택.
13. 최근 검색/즐겨찾기 로컬 저장(계정 없이 브라우저 localStorage).
14. 캐싱, Refresh cooldown, 중복 ingestion 방지.
15. Docker Compose 로컬 실행 + OCI 배포.
16. 테스트/CI/시각 회귀 테스트.

## 5.2 P1 - P0 안정화 후 구현

1. 두 플레이어 비교.
2. 총기별 가장 자주 사용된 부착물 조합.
3. 표본 기반 메타 통계(Samples API) - 반드시 "수집 표본 기준"으로 표시.
4. Xbox/PSN 플랫폼 확대.
5. 무기별 세부 피해 분석 고도화(피격 부위/거리 등은 필요성 검토 후 제한).
6. 유저가 특정 기간/최근 N경기 범위를 선택하는 필터.

## 5.3 P2 - 시간이 충분할 때

1. 간단한 경기 이벤트 타임라인.
2. 맵별/모드별 무기 패턴.
3. 공유 가능한 전적 카드(공식 로고를 임의 변형하지 않음).
4. 표본 메타 추세 차트.

## 5.4 P3 / Out-of-Scope

- 자체 회원가입/소셜 로그인/결제.
- 네이티브 모바일 앱.
- AI/LLM 추천, 플레이스타일 자동 코칭, 챗봇.
- 실시간 인게임 오버레이.
- 2D/3D 리플레이 엔진 전체 구현.
- 모든 Telemetry 이벤트 영구 저장 및 빅데이터 레이크.
- Kafka, Kubernetes, 서비스 메시, 마이크로서비스.
- GraphQL 도입.
- PUBG 전체 플레이어/전체 매치 수 추정.
- 외부 사이트 크롤링을 통한 전적 보강.
- 비공식 이미지/위키 에셋/AI 생성 총기 이미지 사용.

---

# 6. 통계 및 분석 지표의 정확한 정의

> 이 절은 구현과 UI가 모두 따라야 하는 데이터 계약이다. 수치가 화면마다 달라지지 않도록 백엔드에서 한 번 계산한 정의를 API로 제공한다.

## 6.1 분석 범위(Analysis Scope)

기본 범위: 해당 플레이어에 대해 현재 서비스가 확보한 **최근 최대 32개 Match** 중 정상적으로 Match/Telemetry ingestion이 끝난 경기.

화면에는 항상 다음을 표시한다.

- 분석 경기 수
- 가장 오래된/최신 경기 시각
- 데이터 상태: 완료 / 일부 경기 누락 / 수집 중

## 6.2 총기 사용(Weapon Used)

`LogPlayerAttack`에서 attacker.accountId가 대상 플레이어이고 `weapon.itemId`가 총기 사전에 매핑되는 이벤트가 1회 이상이면 해당 Match에서 그 총기를 "사용"으로 본다.

단순 Pickup/Equip만 발생하고 발사하지 않은 총기는 사용 통계에서 제외한다.

## 6.3 총기 사용 경기 수

`weapon_used_matches(W) = W를 1회 이상 발사한 분석 Match의 수`

## 6.4 총기 경기 사용률

`weapon_match_usage_rate(W) = weapon_used_matches(W) / analyzed_matches * 100`

주의: 한 Match에서 여러 총기를 사용할 수 있으므로 모든 총기의 사용률 합은 100%를 초과할 수 있다. 따라서 UI에서 파이 차트처럼 "전체 중 배타적 점유율"로 오해하게 만들지 않는다. 명칭은 **경기 사용률** 또는 **사용 경기 비율**로 통일한다.

## 6.5 총기 킬

`LogPlayerKillV2`의 killer/finisher와 `DamageInfo.damageCauserName`을 사용해 대상 플레이어가 해당 무기로 확정한 킬을 집계한다. 이벤트 버전/예외는 fixture로 검증한다.

## 6.6 총기 피해량

`LogPlayerTakeDamage`에서 `attacker.accountId`가 대상 플레이어이며 `damageCauserName`이 총기 사전에 매핑되는 경우의 `damage` 합계를 사용한다. `damage`는 공식 스키마상 방어구 반영 후 health 피해량이다.

표시값:
- 총 피해량
- 사용 경기당 평균 피해량 = 총 피해량 / 해당 총기 사용 경기 수

## 6.7 총기 평균 순위

`avg_rank(W) = W를 사용한 Match의 최종 team/player rank 평균`

모드에 따라 순위 의미가 다를 수 있으므로 Solo/Duo/Squad 혼합 시 필터 또는 모드 라벨을 표시한다.

## 6.8 부착물 사용(Attachment Used)

핵심 정의: 특정 총기 W의 `LogPlayerAttack` 이벤트가 발생했을 때 해당 `weapon.attachedItems` 안에 A가 포함되어 있으면 그 발사 시점에서 A가 사용 중인 것으로 본다.

보조 검증:
- `LogItemAttach` / `LogItemDetach` 상태 머신으로 Item 상태를 추적.
- 공격 이벤트의 snapshot과 상태 머신이 충돌하면 원시 fixture를 보존하여 사전 규칙을 수정한다.

## 6.9 부착물 사용 경기 수/사용률

`attachment_used_matches(W,A) = W가 실제 사용된 Match 중 A가 W의 발사 시점에 1회 이상 장착된 Match 수`

`attachment_usage_rate(W,A) = attachment_used_matches(W,A) / weapon_used_matches(W) * 100`

발사 횟수 자체를 분모로 삼지 않는 이유: 자동소총의 연사량이 통계를 과도하게 왜곡하는 것을 막고, "이 무기를 쓴 경기 중 이 파츠를 쓴 비율"이라는 사용자 친화적 의미를 유지하기 위함이다.

## 6.10 부착물 평균 순위

A가 W의 발사 시점에 사용된 Match들의 최종 순위 평균.

## 6.11 부착물 조합(P1)

각 W 사용 Match에서 발사 이벤트에 나타난 부착물 set을 canonical sort하여 `loadout_signature`를 만든다. 한 Match에서 조합이 바뀌면 가장 많은 공격 이벤트에서 관찰된 조합을 대표 조합으로 선택하거나 "복수 조합"으로 분리한다. P1 구현 전에 실제 fixture 분포를 보고 선택한다.

## 6.12 사용하지 않을 지표

- **총기 K/D**: death의 귀속이 불명확하므로 핵심 지표에서 제외.
- **정확한 글로벌 총기 점유율**: 공식 Samples가 모집단 추정용이 아니므로 금지.
- **AI 점수/임의 종합점수**: 설명 가능성이 낮고 학사 범위에서 불필요.

---

# 7. 데이터 수집·처리 아키텍처

## 7.1 기본 흐름

```text
Browser
  -> Next.js Web
  -> FastAPI /api/v1
      -> Redis cache
      -> PostgreSQL
      -> PUBG API (rate-limited endpoints)
      -> RQ enqueue
             -> Worker
                -> Match endpoint (not rate limited)
                -> Telemetry CDN (not rate limited)
                -> parser/state reducer
                -> normalized aggregates -> PostgreSQL
```

## 7.2 검색 흐름

1. 사용자가 platform + nickname 입력.
2. Web이 `/api/v1/players/search` 호출.
3. API가 Redis/DB nickname mapping 확인.
4. 미존재/만료 시 PUBG Players API 조회.
5. accountId 확보 후 현재 시즌/랭크/Lifetime 통계 조회.
6. 최근 Match ID를 DB와 대조.
7. 신규 Match만 RQ에 enqueue.
8. UI는 즉시 기존 집계 결과를 보여주고, 신규 ingestion은 "업데이트 중" 상태로 비동기 갱신.
9. ingestion 완료 후 사용자가 새로고침하거나 짧은 polling으로 최신 분석 반영.

## 7.3 Telemetry 처리 원칙

- gzip JSON 전체를 다운로드하되 영구 raw event table에 삽입하지 않는다.
- 한 번의 streaming/순차 pass에서 대상 플레이어 이벤트만 추출한다.
- 필요한 이벤트: ItemAttach/Detach/Equip/Unequip, PlayerAttack, PlayerTakeDamage, PlayerKillV2, MatchEnd(필요 시).
- 파서가 만들어내는 결과는 `weapon_usage`, `attachment_usage`, `match_player` 같은 정규화 테이블에 저장한다.
- 원시 telemetry는 개발/디버깅 fixture 외에는 장기 보관하지 않는다. 운영에서는 실패 시 재현을 위해 선택적으로 gzip 원본을 짧은 TTL(예: 24시간)로 캐시할 수 있으나 P0 필수는 아니다.

## 7.4 Idempotency

- `matches.match_id` unique.
- 동일 Match ingestion job은 deterministic job key로 중복 enqueue 방지.
- `weapon_usage`는 `(match_id, player_id, weapon_id)` unique.
- 재처리는 transaction 내 UPSERT로 안전하게 수행.
- parser_version을 저장하여 규칙 변경 시 선택적 재계산 가능.

---

# 8. 데이터 모델

## 8.1 주요 엔티티

### `players`
- `id` internal PK
- `account_id` PUBG accountId, unique per platform
- `platform`
- `nickname`
- `nickname_normalized`
- `last_profile_sync_at`
- `created_at`, `updated_at`

### `seasons`
- `season_id`
- `platform`
- `is_current`
- `last_synced_at`

### `player_stats_snapshot`
- `player_id`
- `season_id`
- `scope` (`season`, `ranked`, `lifetime`)
- `game_mode`
- kills, wins, losses/games, damage, top10, rank points 등 공식 응답에서 필요한 항목
- `source_updated_at`

### `matches`
- `match_id` PK/unique
- `platform`
- `map_name`
- `game_mode`
- `created_at`
- `duration`
- `is_custom`
- `telemetry_url`(외부 공개 API로 노출하지 않음)
- `ingestion_status`
- `parser_version`
- `ingested_at`

### `match_players`
- `match_id`, `player_id`
- `team_id`
- `rank`
- `kills`
- `damage_dealt`(Match participant 공식 값)
- `survival_time`
- 이동거리 등 필요한 핵심 값

### `weapon_usages`
- `match_id`, `player_id`, `weapon_id`
- `attack_event_count`
- `fire_stack_delta_sum`(선택)
- `kill_count`
- `damage_sum`
- `first_attack_at`
- `last_attack_at`

### `attachment_usages`
- `match_id`, `player_id`, `weapon_id`, `attachment_id`
- `slot`
- `observed_during_attack` true
- `attack_snapshot_count` (보조 정보)

### `loadout_usages` (P1)
- `match_id`, `player_id`, `weapon_id`
- `signature`
- `attachment_ids`
- `representative_attack_count`

## 8.2 저장하지 않는 것

- 모든 플레이어의 모든 raw telemetry event row
- API Key
- Steam ID ↔ IGN 사설 매핑 (공식 API도 privacy 사유로 직접 제공하지 않음)
- 불필요한 개인정보

---

# 9. 내부 API 계약

외부 공개 "PUBG 대체 API"를 만들지 않는다. 웹 클라이언트가 필요한 view model만 제공한다.

| Method | Path | 목적 | 우선순위 |
|---|---|---|---|
| GET | `/api/v1/players/search?platform=&name=` | 플레이어 검색 | P0 |
| GET | `/api/v1/players/{id}/summary` | 시즌/경쟁전/Lifetime 요약 | P0 |
| POST | `/api/v1/players/{id}/refresh` | cooldown 적용 수동 갱신 | P0 |
| GET | `/api/v1/players/{id}/matches` | 최근/수집 Match 목록 | P0 |
| GET | `/api/v1/matches/{matchId}` | Match 상세 | P0 |
| GET | `/api/v1/players/{id}/weapons` | 개인 무기 파생 통계 | P0 |
| GET | `/api/v1/players/{id}/weapons/{weaponId}/attachments` | 총기별 파츠 통계 | P0 |
| GET | `/api/v1/compare?players=` | 플레이어 비교 | P1 |
| GET | `/api/v1/meta/weapons?...` | 수집 표본 메타 | P1/P2 |
| GET | `/health/live`, `/health/ready` | 운영 health | P0 |

응답에는 `analysis_scope`, `analyzed_match_count`, `data_freshness`, `partial` 상태를 포함한다.

---

# 10. 최종 기술 스택

## 10.1 선택 결과

### Frontend
- **Next.js 16.3.4 (2026-09-08 기준 최신 패치 버전, exact pin)**
- **React 19.2.x**
- **TypeScript 6.0.x (stable baseline, exact pin)**
- **Astryx Core 0.5.2 - exact pin**
- **Custom Astryx theme + CSS Modules / CSS Custom Properties**
- **Recharts 3.x**: 차트 시각화. Astryx Core의 인터랙션/아이콘 규칙과 분리된 데이터 시각화 예외.
- **Storybook**: 컴포넌트 카탈로그/상태/접근성 검증.
- **Playwright**: E2E + visual regression.
- **Vitest**: 순수 프론트 로직/컴포넌트 테스트에 한정.
- 패키지 매니저: **pnpm**.

### Backend
- **Python 3.13.15**: 3.14가 최신 feature series이지만 3.13은 2026년에도 정기 bugfix를 받고 있고 라이브러리/ARM 컨테이너 호환 안정성을 우선한다.
- **FastAPI 0.141.1 (exact pin)**
- **Pydantic v2**
- **SQLAlchemy 2.0.52 stable**, 2.1은 RC가 끝나고 충분히 안정화될 때까지 채택하지 않음.
- **Alembic 1.19.2**
- **httpx**
- **RQ 2.12.0 + Redis 8.10.1** background ingestion
- 패키지/환경: **uv**.

### Data
- **PostgreSQL 18.6 stable**
- **Redis 8.10.1 stable/security patched**

### Infra/DevOps
- **Docker / Docker Compose**
- **OCI Compute** (사용자 기존 계획 유지)
- **Caddy 또는 Nginx 중 하나만 채택**: 구현 시 팀 경험이 없으면 Caddy 자동 HTTPS를 우선 검토. 도메인 없이 학내 시연만 하면 Nginx/직접 포트도 가능. PRD 기준은 **Caddy**를 기본으로 한다.
- **GitHub Actions**: lint/typecheck/test/build + E2E smoke.
- 단일 VM, 단일 PostgreSQL, 단일 Redis, API 1개, Worker 1개. Kubernetes 없음.

## 10.2 왜 FastAPI인가

NestJS도 좋은 선택이지만 이 프로젝트의 핵심 난점은 웹 CRUD보다 **gzip Telemetry JSON 파싱, 이벤트 상태 축약, 데이터 집계**다. Python은 JSON/data processing 생태계가 풍부하고 FastAPI가 type hint/Pydantic/OpenAPI를 자연스럽게 제공한다. React/Next와 언어가 달라지는 비용은 있으나 2인 학사 범위에서는 Python 분석 로직을 별도 서비스로 명확하게 유지하는 편이 더 단순하다.

## 10.3 왜 Next.js인가

- 검색 결과/플레이어 페이지는 URL 공유와 초기 렌더링이 중요하다.
- App Router 기반 서버 렌더링으로 초기 데이터 접근과 SEO 구조를 만들기 쉽다.
- 2026-09-08 기준 Next.js 16.3.4를 exact pin하며 AI 개발용 version-matched 문서/skill 방향도 개선되고 있다.
- 단, Next의 실험적 기능을 프로젝트 핵심에 넣지 않는다. Cache Components/Partial Prefetching 등은 P0 안정화 후 필요할 때만 도입한다.

## 10.4 왜 TypeScript 6.0을 기본선으로 선택하는가

TypeScript 7은 native Go 기반 컴파일러로 큰 성능 향상을 제공하지만, 이 프로젝트는 2인 학사 프로젝트이며 Next.js 16.3.4, Astryx 0.5.2, 각종 타입 선언과의 생태계 호환성이 빌드 속도보다 중요하다. 따라서 **TypeScript 6.0.x를 안정 기본선으로 exact pin**한다. TypeScript 7은 학기 중 필수 업그레이드가 아니며, 별도 브랜치의 1일 compatibility spike에서 전체 typecheck/build/E2E가 모두 통과할 때만 선택적으로 검토한다. 기본 계획에는 포함하지 않는다.

## 10.5 왜 Astryx Core인가

사용자 요구에 따라 아이콘과 인터랙티브 UI 요소는 Astryx를 기준으로 한다. 그러나 Astryx의 기본 internal-tool 시각 언어를 그대로 사용하면 PUBG 사이트가 일반 관리도구처럼 보일 수 있으므로 다음 원칙을 적용한다.

- Astryx는 **접근성/인터랙션 primitive** 역할.
- `Button`, `Icon`, `TextInput`, `TopNav`, `Tabs`, `Divider`, `Dialog`, `Tooltip` 등 행동/접근성 컴포넌트를 사용.
- 색상, 레이아웃, 타이포그래피, 섹션 구성, 데이터 행은 프로젝트 커스텀 theme/CSS로 구현.
- Astryx 0.x는 아직 API 변화 가능성이 있으므로 caret(`^`) 범위를 쓰지 않고 **exact version pin**.
- 매 스프린트 의존성 업데이트를 하지 않고, 보안/치명적 버그가 없으면 학기 중 버전을 고정.

## 10.6 Astryx Charts를 기본으로 선택하지 않는 이유

Astryx 생태계의 차트 패키지는 Core보다 성숙도/배포 안정성 확인이 더 필요하다. 사용자 요구의 "아이콘 및 요소 Astryx"는 **UI controls와 icons에 엄격 적용**하되, 차트는 데이터 시각화 엔진으로 분리하여 검증된 Recharts 3.x를 사용한다. 실제로 Astryx 자체 코드베이스도 Recharts 계열을 활용한다.

만약 팀이 "차트까지 Astryx만"을 절대 조건으로 변경하면:
1. 정확한 Astryx Charts 버전 pin.
2. Next 16.3.4 + React 19.2 + TypeScript 6.0 smoke test.
3. Pie/Bar/Line/Tooltip/Responsive test를 모두 통과한 경우에만 사용.
4. 실패하면 Recharts로 되돌린다.

## 10.7 TailwindCSS를 P0에서 제외하는 이유

Tailwind 4는 충분히 현대적이고 성능도 좋지만 이 프로젝트는 이미 Astryx theme + custom editorial design system이 있다. Tailwind까지 추가하면 스타일 시스템이 중복되고, AI가 흔히 생성하는 `rounded-xl shadow bg-card grid` 패턴이 쉽게 유입된다. 따라서 CSS Modules + tokens가 더 강한 가드레일이다.

## 10.8 shadcn/ui를 사용하지 않는 이유

- 사용자 요구가 Astryx 전용 아이콘/인터랙션과 충돌.
- 대량의 AI 생성 프론트가 shadcn 기본 조합을 사용해 시각적 획일성이 발생하기 쉬움.
- 기존 디자인 철학(0px surface, editorial spacing, 제한된 red accent)과 맞지 않음.

## 10.9 RQ를 Celery보다 선택하는 이유

Match/Telemetry ingestion은 긴 워크플로 오케스트레이션이 아니라 "match_id 하나를 가져와 파싱하고 저장"하는 단순 독립 job의 반복이다. Redis 기반 RQ는 Python 함수 enqueue/worker 모델이 단순하고 Celery보다 운영 항목이 적다. 학사 프로젝트에 적합하다.

## 10.10 PostgreSQL + Redis

- PostgreSQL: 관계형 정합성, 복합 인덱스, JSONB 보조 저장, 집계 query.
- Redis: PUBG rate-limited 응답 캐시, refresh cooldown, RQ queue.
- Redis를 영구 데이터 원본으로 사용하지 않는다.

---

# 11. 고려했으나 채택하지 않은 구조

| 대안 | 장점 | 제외 이유 |
|---|---|---|
| React SPA + Vite만 사용 | 단순 | 공유 URL/SSR/route data 경계가 Next보다 수동 작업 증가 |
| NestJS | TS 단일언어 | Telemetry/data processing에서 Python을 별도 사용하게 될 가능성이 높아 서비스가 두 개로 늘어남 |
| Django | batteries-included | admin/auth가 필요 없는 프로젝트에는 과함 |
| Celery | 강력한 queue | broker/result backend/설정이 RQ보다 과함 |
| Kafka | 대용량 event streaming | 데이터 규모와 학사 범위에 비해 비정상적 |
| ClickHouse | 분석 성능 | 최근 최대 수십 경기 개인 분석에는 PostgreSQL로 충분 |
| Elasticsearch | 검색 기능 | 플레이어 검색은 PUBG API/정확 닉네임 중심, 불필요 |
| Kubernetes | 운영 표준화 | 단일 OCI VM 학사 프로젝트에 과도함 |
| Turborepo/Nx | monorepo tooling | web+python 두 앱에 추가 orchestration 비용만 증가 |
| GraphQL | 유연한 query | view model이 정해져 있어 REST가 더 단순 |
| Next.js Route Handler 하나로 전부 처리 | 배포 단순 | Telemetry Python parser/worker와 결합이 불편; API key/job 책임 분리가 더 명확 |
| 모든 raw telemetry DB 저장 | 재분석 용이 | 저장량/스키마/개인정보/쿼리 복잡도 증가; 필요한 파생값만 저장하는 편이 목표에 적합 |

---

# 12. 저장소/모노레포 구조

```text
pubg-insight/
├─ AGENTS.md
├─ README.md
├─ pnpm-workspace.yaml
├─ apps/
│  ├─ web/                    # Next.js 16.3.4 + React 19.2 + TypeScript 6.0
│  │  ├─ app/
│  │  ├─ components/
│  │  ├─ features/
│  │  ├─ lib/
│  │  ├─ styles/
│  │  ├─ stories/
│  │  └─ tests/
│  ├─ api/                    # FastAPI
│  │  └─ src/pubg_insight/
│  │     ├─ api/
│  │     ├─ domain/
│  │     ├─ db/
│  │     ├─ pubg_client/
│  │     ├─ telemetry/
│  │     └─ services/
│  └─ worker/                 # 실제 코드는 api package를 import, worker entry만 분리 가능
├─ migrations/                # Alembic
├─ infra/
│  ├─ docker-compose.yml
│  ├─ Caddyfile
│  └─ scripts/
├─ fixtures/
│  └─ telemetry/              # 테스트용 최소/익명 fixture
├─ docs/
│  ├─ PRD.md
│  ├─ architecture/
│  │  └─ ADR-*.md
│  ├─ metrics.md
│  ├─ design-system.md
│  ├─ api-contract.md
│  └─ runbook.md
└─ .github/
   └─ workflows/
```

Node/Python을 하나의 거대 build system으로 강제 통합하지 않는다. 루트 `Makefile` 또는 단순 스크립트만 제공한다.

---

# 13. 캐싱/성능 전략

## 13.1 캐시 TTL 권장

- seasons list: 30일(공식 문서도 매우 자주 조회하지 말 것을 권장)
- player nickname → accountId: 24시간 이상
- season/ranked/lifetime summary: 5~10분
- refresh cooldown: 60초/player
- Match: immutable 성격이므로 DB 영구 저장
- Telemetry 파생 결과: DB 영구 저장

## 13.2 Cold refresh UX

사용자 요청을 Telemetry 32개 완료까지 블로킹하지 않는다.

- 요약 API: 캐시/공식 stats를 먼저 응답.
- 신규 Match는 background ingestion.
- UI: `최근 18/23경기 분석 완료` 같은 정량 상태.
- 완료된 데이터만 집계하고 `partial=true` 표시.

## 13.3 인덱스

- `players(platform, nickname_normalized)` unique/index
- `match_players(player_id, match_id)`
- `weapon_usages(player_id, weapon_id)`
- `attachment_usages(player_id, weapon_id, attachment_id)`
- `matches(created_at)`

불필요한 인덱스는 실제 EXPLAIN 후 추가.

---

# 14. UI/UX 설계 원칙 - AI 티 금지 규칙

## 14.1 절대 원칙

1. UI 전체 화면을 이미지 생성 모델로 만들지 않는다.
2. 실제 HTML/CSS/React 컴포넌트로 구현한다.
3. 숫자와 통계는 하나의 mock/domain 데이터 원본에서 렌더링한다.
4. 총기/파츠 이미지는 PUBG 공식 API Assets 또는 공식 PUBG 출처만 사용한다.
5. 직접 만든 SVG, Lucide, Heroicons, Font Awesome을 섞지 않는다. 아이콘/인터랙션은 Astryx.
6. 일반적인 "왼쪽 사이드바 + 둥근 카드 12개 + 그라데이션 + pill everywhere" 구성을 금지한다.
7. 화면에 "이 사이트는 ~를 분석합니다"와 같은 불필요한 홍보/부연 설명을 반복하지 않는다. 데이터 라벨, 필요한 정의 도움말, 오류 해결 안내만 둔다.
8. 실제 서비스처럼 loading/empty/error/partial state를 디자인한다.

## 14.2 확정 시각 언어

이 프로젝트에서 이미 합의한 editorial/cinematic 방향을 유지한다.

### Dark mode
- canvas: `#181818`
- text: `#ffffff`
- body secondary: `#969696`
- hairline: `#303030`
- accent: `#da291c`

### Light mode
- canvas: `#ffffff`
- text: `#181818`
- hairline: `#d2d2d2`
- subtle surface: `#f7f7f7`
- accent: `#da291c`

### Surface
- 기본 border-radius 0px.
- input에만 최대 4px 허용.
- status badge는 pill 가능.
- drop shadow를 기본 depth 수단으로 사용하지 않음.
- 깊이감은 섹션 밝기 차, hairline, 이미지 스케일, 공간으로 표현.

### Spacing
`4 / 8 / 16 / 24 / 32 / 48 / 64 / 96 / 128px` 스케일.

### Grid
- desktop content max width 약 1280px.
- 12-column editorial grid.
- Top navigation 중심, persistent left admin sidebar 금지.

### Typography
- 한국어/body: **Pretendard Variable** 후보(라이선스 확인 후 저장소에 NOTICE).
- Latin/numeral/display: **Inter Tight** 또는 동등한 OFL 폰트 후보.
- 구현 spike에서 한글/숫자 조화와 Windows/macOS 렌더링을 비교한 뒤 최종 고정.
- 모든 통계 숫자는 tabular numerals 사용 가능한 경우 적용.
- 대표 KPI는 48~80px 범위까지 허용하되 모바일에서 clamp.

## 14.3 화면 IA

### `/` 또는 `/player/[platform]/[name]` Overview
- TopNav + global player search
- Player identity / current season / refresh status
- large KPI strip: K/D, 평균 딜량, 승률, Top10, 평균 순위
- recent trend chart
- recent match rows
- 주력 총기 요약

### `/player/.../weapons`
- weapon rank/list row
- 공식 총기 이미지 전체 실루엣
- 사용 경기 수/경기 사용률/킬/사용 경기당 피해/평균 순위
- 정렬/모드 필터

### `/player/.../weapons/[weaponId]`
- Weapon Hero
- 공식 총기 이미지 `object-fit: contain`
- 파츠 category tabs
- Attachment editorial rows
- 사용 경기 비율, 사용 경기 수, 평균 순위
- P1: loadout combinations

### `/match/[matchId]`
- 경기 순위/맵/모드/생존시간/킬/딜량
- 실제 사용 무기
- 각 무기의 발사 시점 파츠
- P2 event timeline

### `/compare` (P1)
- 좌/우 player identity
- 동일 metric 행 비교
- weapon preference matrix
- attachment preference 차이

## 14.4 이미지 처리

- `object-fit: contain`
- 원본 aspect ratio 유지
- 임의 crop 금지
- `mix-blend-mode`로 총기 디테일을 잃게 하지 않음
- 로딩 중 skeleton은 이미지 박스 비율을 유지해 CLS 방지
- 공식 asset이 없는 경우 임의 생성하지 않고 placeholder + 텍스트를 사용

## 14.5 라이트/다크 테마

- 첫 방문: `prefers-color-scheme` 따라감.
- 사용자가 TopNav의 Astryx theme toggle을 선택하면 localStorage 저장.
- 다음 방문부터 사용자 선택 우선.
- 두 테마 모두 색 대비/차트 palette를 별도 visual regression으로 검증.

---

# 15. 프론트엔드 품질 시스템

## 15.1 Storybook

다음 컴포넌트는 story를 만든다.

- PlayerSearch
- PlayerHeader
- MetricBlock
- MatchRow
- WeaponRow
- WeaponHero
- AttachmentRow
- TrendChart
- UsageBar/Chart
- ThemeToggle
- EmptyState
- ErrorState
- PartialDataNotice
- Loading/Skeleton

각 story에는 default/dark/light/long-text/no-image/loading/empty/partial 상태를 포함한다.

## 15.2 Playwright visual regression

- 대표 viewport: **1440x1000, 1024x768, 390x844**.
- Dark/Light 각각 golden screenshot.
- `toHaveScreenshot()` 기반 pixel diff.
- baseline 생성과 CI 실행은 동일 Docker/OS 환경으로 고정한다. Playwright 공식 문서도 환경 차이로 스크린샷이 달라질 수 있음을 경고한다.
- snapshot 변경은 자동 승인하지 않고 PR에서 사람이 비교한다.

## 15.3 AI-slop Review Checklist

PR마다 아래 항목을 확인한다.

- 이유 없는 rounded card가 추가되었는가?
- 모든 영역이 동일 크기 카드로 획일화되었는가?
- purple/blue gradient 또는 glow가 임의로 추가되었는가?
- icon library가 Astryx 외에 추가되었는가?
- 버튼/배지/탭이 불필요하게 pill화되었는가?
- UI 설명 문장이 데이터보다 더 큰 비중을 차지하는가?
- official weapon image가 crop 되었는가?
- 동일 metric이 화면마다 다른 이름/소수점 기준을 사용하는가?
- light/dark 중 한쪽만 정상인가?
- 모바일에서 desktop card stack처럼 길게 늘어져 정보 우선순위가 무너지는가?

하나라도 해당하면 UI PR은 merge하지 않는다.

## 15.4 접근성

- Storybook a11y addon(axe-core) 사용.
- critical/serious 자동 위반 0 목표.
- 키보드로 검색/탭/필터/테마 전환 가능.
- focus-visible 보장.
- 차트 색상만으로 의미 전달하지 않고 숫자/label 함께 제공.
- `prefers-reduced-motion` 반영.

---

# 16. AI/Vibe Coding 운영 규칙

## 16.1 AI는 구현 가속 도구이지 제품 설계의 단일 의사결정자가 아님

- PRD와 metric definition이 코드보다 우선한다.
- 에이전트가 임의로 기능/의존성을 추가하지 못하게 한다.
- "더 유연하게", "향후 확장 가능하게"라는 이유만으로 추상화를 선행하지 않는다.
- 1 feature = 1 issue/spec = 작은 diff.
- 기존 디자인 시스템을 존중하고 주변 코드를 임의 리팩터링하지 않는다.

## 16.2 AGENTS.md 필수 규칙

루트 AGENTS.md에 다음을 명시한다.

1. 공식 PUBG 데이터 정의는 `docs/metrics.md`가 source of truth.
2. UI controls/icons는 Astryx만 사용.
3. shadcn/Lucide/Font Awesome/Tailwind 도입 금지(ADR 승인 없이는).
4. 공식 PUBG asset 외 게임 이미지 금지.
5. `object-fit: cover`를 weapon/attachment asset에 사용 금지.
6. 디자인 토큰 외 임의 색상 금지.
7. 새로운 dependency는 이유와 대안 비교를 PR에 기록.
8. telemetry parser 변경은 fixture test를 먼저 추가.
9. raw API response shape를 UI까지 직접 전달하지 말고 domain DTO/view model 사용.
10. 테스트/visual baseline 없이 "완료" 주장 금지.

## 16.3 코드 생성 단계

1. 요구사항/AC 작성.
2. fixture 또는 test에서 RED.
3. 최소 구현.
4. unit/integration PASS.
5. Storybook 상태 확인.
6. Playwright E2E/visual PASS.
7. human screenshot review.
8. merge.

---

# 17. GitHub/Agent Skills 선정 및 노후화 관리

## 17.1 기본 원칙

Skills는 "있으면 무조건 좋다"가 아니다. 특정 시점 모델/프레임워크에 맞춘 prompt가 오래되면 오히려 최신 모델의 기본 능력보다 나쁜 규칙을 강제할 수 있다. 따라서 모든 Skill은 다음 5개를 평가한다.

1. **출처 권위**: 프레임워크/벤더 공식 또는 널리 검증된 maintainer인가?
2. **최근 유지보수**: 최근 3~6개월 commit/release/issue 대응이 있는가?
3. **버전 정합성**: React 19.2 / Next 16.3.4.4 / TypeScript 6.0 같은 현재 stack을 알고 있는가?
4. **scope 명확성**: 언제 적용하고 언제 적용하지 않는지가 쓰여 있는가?
5. **충돌 면적**: 다른 skill/AGENTS.md와 상충하거나 과도한 프로세스를 강제하지 않는가?

Skill은 package와 마찬가지로 **버전/commit을 기록하고 학기 중 무작정 최신화하지 않는다.**

## 17.2 채택 권장 - Vercel Agent Skills

### `react-best-practices`
- Vercel Engineering의 React/Next 성능 규칙.
- waterfall 제거, bundle, server-side, client fetching, rerender, rendering 등 영향도별 규칙.
- **채택: YES.** React/Next 코드 리뷰와 새 data fetching 구현 시 사용.

### `web-design-guidelines`
- 접근성, focus, forms, typography, images, performance 등 100+ interface rule audit.
- skill 자체가 최신 guideline source를 fetch하도록 설계되어 decay resistance가 비교적 좋다.
- **채택: YES.** UI 완료 단계 lint/review용. 미적 방향을 만드는 용도가 아니라 결함 검출용.

### `composition-patterns`
- React 19를 고려한 compound components/state lifting 등.
- **채택: CONDITIONAL.** 컴포넌트 API가 boolean prop으로 비대해질 때만 사용. 처음부터 모든 컴포넌트를 compound component로 만드는 과설계 금지.

## 17.3 채택 권장 - Anthropic `frontend-design`

- 최근 공식 repo에 존재하며 "templated defaults로 보이지 않는 의도적 디자인"을 직접 목표로 한다.
- **채택: YES, 디자인 방향/리뷰 전용.**
- 단, 이 Skill은 blank-canvas에서 독창성을 강조하는 성향이 있으므로, 프로젝트의 이미 확정된 Astryx/디자인 토큰/정보구조를 우선하는 AGENTS.md 규칙과 함께 사용한다. 임의 팔레트/폰트 재창조를 허용하지 않는다.

## 17.4 채택 권장 - Superpowers 일부

- brainstorming: 큰 기능/UX 결정 전.
- writing-plans: 멀티스텝 구현 전.
- test-driven-development: parser/metric 계산/버그 수정.
- systematic-debugging: 원인 미확정 오류.
- verification-before-completion: 완료 주장 전.

**주의:** 단순 3줄 CSS 수정에도 전체 프로세스를 강제하면 속도가 떨어진다. 비사소한 작업/버그에만 적용한다.

## 17.5 Next.js Skill 정책

Next.js 16.3.4 기준는 first-party, version-matched AI 문서/Skill 방향이 강화되었다. 이전 `vercel-labs/next-skills`의 오래된 `next-best-practices`를 그대로 설치하지 않는다. 오래된 저장소가 이동/대체된 경우 현재 Next.js repo/설치 버전의 문서를 우선한다.

- `next-dev-loop`: 개발 루프 관련 현재 버전 Skill이 있으면 유용.
- cache components 관련 adoption/optimizer: P0에서 cache components를 실제 채택할 때만 사용.
- partial prefetching 관련 skill: 기능을 실제 채택할 때만 사용.
- **원칙: framework 실험 기능을 Skill이 권한다고 도입하지 않는다.**

## 17.6 사용하지 않을 Skill/팩

- 오래된 React 18/Next 14 기준 frontend mega-pack.
- shadcn/Tailwind을 기본 stack으로 강제하는 artifact builder.
- "한 번에 전체 앱 생성"을 목표로 하는 website factory형 Skill.
- provenance가 불명확하고 maintenance가 끊긴 prompt collection.
- 디자인 규칙이 프로젝트 디자인 시스템보다 우선한다고 가정하는 Skill.

## 17.7 Skill audit 기록 형식

`docs/agent-skills.md`에 기록:

```text
Skill: react-best-practices
Source: vercel-labs/agent-skills
Pinned ref: <commit/tag>
Reviewed: YYYY-MM-DD
Stack compatibility: React 19.2 / Next 16.3.4
Allowed use: implementation review/perf
Disallowed use: product visual direction
```

---

# 18. 보안

1. PUBG API Key는 FastAPI server 환경변수에만 둔다. `NEXT_PUBLIC_*` 금지.
2. 클라이언트가 PUBG API를 직접 호출하지 않는다.
3. 로그에 Authorization header/API Key를 남기지 않는다.
4. input nickname/platform allowlist 및 길이 제한.
5. refresh endpoint에 IP/player 단위 cooldown.
6. 외부 telemetry URL은 Match API에서 얻은 PUBG CDN host만 허용하여 SSRF 위험을 줄인다.
7. DB connection/Redis는 public internet에 노출하지 않는다.
8. CORS는 운영 도메인만 허용.
9. production docs(`/docs`) 공개 여부는 제한하거나 read-only로 관리.
10. dependency security update는 월 1회 또는 critical advisory 즉시.

로그인 기능이 없으므로 JWT/password/auth DB를 P0에 만들지 않는다. 이것 자체가 보안 범위를 크게 줄이는 의도적 결정이다.

---

# 19. 법적/IP/데이터 표현 규칙

1. PUBG API Terms와 Developer FAQ 준수.
2. 공식 API 데이터를 저장할 수 있으나 공식 API와 경쟁하는 별도 API 서비스로 제공하지 않는다.
3. 데이터가 의도적으로 부정확하거나 misleading하지 않도록 scope/분모를 명시한다.
4. 전체 플레이어 수/플랫폼별 플레이어 수 추정 금지.
5. PUBG Mobile 전적을 지원한다고 표현하지 않는다.
6. PUBG 공식 API Assets repo의 art asset을 사용하고 각 asset 출처를 manifest에 기록한다.
7. PUBG logo를 임의 제작/변형하지 않는다.
8. "PUBG Insight"는 학사 프로젝트 working title로 사용하되, 외부 공개/상업 배포 전에 PUBG trademark guideline을 다시 검토한다. "PUBG"가 서비스명에 포함된 것이 자동 승인되었다고 간주하지 않는다.
9. 서비스 footer에 비공식 팬/분석 서비스이며 PUBG/KRAFTON의 공식 후원/승인을 암시하지 않는 고지를 둔다.
10. Trademark를 실제 표시할 경우 공식 지침의 attribution 문구 요구를 검토한다.

---

# 20. 배포 구조

## 20.1 Local

Docker Compose:
- web
- api
- worker
- postgres
- redis

개발 중 web/api hot reload는 로컬 프로세스로 돌리고 DB/Redis만 Docker로 돌리는 옵션도 제공한다.

## 20.2 Production

OCI 단일 VM:

```text
Internet
 -> Caddy :80/:443
    -> Next.js standalone :3000
    -> FastAPI :8000 (only /api proxy)
Internal Docker network
    -> PostgreSQL
    -> Redis
    -> RQ Worker
```

- block volume에 PostgreSQL persistent volume.
- 일 1회 pg_dump 또는 주기 backup.
- ARM A1 사용 시 모든 이미지가 `linux/arm64`에서 실행되는지 CI/build에서 확인.
- Always Free 용량은 Oracle 정책/리전/계정에 따라 달라질 수 있으므로 문서에 고정 자원량을 계약처럼 쓰지 않는다. 배포 시 Console의 Always Free eligible 표기를 확인한다.
- OCI free capacity 부족 시 학교 서버/저비용 VM으로 이동할 수 있도록 Docker Compose portability 유지.

## 20.3 CI

Pull Request:
1. frontend lint/typecheck/unit.
2. backend lint/typecheck(optional mypy/pyright)/pytest.
3. telemetry fixture tests.
4. build.
5. Playwright smoke.
6. visual test는 안정된 CI image에서 핵심 화면만 실행.

main/tag:
- container image build.
- 수동 승인 후 OCI deploy. 자동 무중단 배포까지 P0에서 만들지 않음.

---

# 21. 테스트 전략

## 21.1 Backend Unit

- itemId → weapon/attachment dictionary mapping.
- LogPlayerAttack 기반 weapon used.
- same match same weapon dedupe.
- attachment snapshot 계산.
- damage attribution.
- kill attribution.
- average rank.
- partial telemetry.

## 21.2 Parser Fixture

실제 공식 스키마를 따르는 최소 JSON fixtures:
- 한 무기 발사.
- 무기 두 개 발사.
- pickup했으나 미발사.
- grip attach 후 발사.
- grip 변경 전/후 발사.
- 파츠 없이 발사.
- vehicle/throwable event 혼재.
- killer null/suicide/team kill.
- damageCauser unknown.
- duplicate ingestion.

원본 실제 match fixture를 저장할 경우 계정 ID/닉네임을 test-safe 값으로 치환한다.

## 21.3 API Integration

- DB transaction/UPSERT.
- Redis cache hit/miss.
- RQ job dedupe.
- PUBG client는 recorded fixture/mock transport로 429/404/timeout 재현.

## 21.4 Frontend

- metric formatter.
- percentage/rank missing values.
- partial/loading/empty.
- theme preference persistence.
- official image fallback.

## 21.5 E2E 최소 12개

1. Steam nickname search 성공.
2. Kakao nickname search 성공.
3. nonexistent player 오류.
4. player overview 렌더.
5. refresh 후 collecting state.
6. weapon list 이동.
7. weapon detail/attachment 이동.
8. match detail 이동.
9. dark→light→reload persistence.
10. mobile search/navigation.
11. partial telemetry 표시.
12. image load failure fallback.

## 21.6 Visual Regression

대표 화면 4종 × dark/light × desktop/mobile 최소 16 golden을 관리한다.

---

# 22. 성공 지표

## 22.1 기능

- P0 user flow E2E 12개 100% PASS.
- 동일 fixture에 대해 parser 결과 deterministic 100%.
- duplicate Match refresh에서 통계 중복 0건.

## 22.2 데이터 정확성

- `weapon usage rate`, `attachment usage rate`, `avg rank`, `damage` fixture expected result 100%.
- 모든 파생 API 응답에 analysis scope 포함.
- Samples 기반 통계가 있을 경우 UI에 표본 표시 100%.

## 22.3 성능

- cache-hit API P95 < 300ms (학내/OCI 테스트 환경 기준).
- 일반 summary API P95 < 800ms.
- Telemetry ingestion은 사용자 HTTP 요청을 장시간 blocking하지 않음.
- Lighthouse: Desktop Performance >= 90, Mobile >= 85를 목표.
- Core Web Vitals: CLS <= 0.1, INP <= 200ms 목표.

## 22.4 UI 품질

- Playwright 핵심 visual baseline의 **미승인 diff 0개**.
- desktop/mobile/dark/light 모두 horizontal overflow 0.
- weapon/attachment 이미지 crop 0.
- Astryx 외 아이콘 라이브러리 0.
- Storybook a11y critical/serious 위반 0.

## 22.5 운영

- PUBG key 정상 환경에서 일반 테스트가 429를 유발하지 않음.
- health/readiness endpoint 제공.
- DB backup 복원 smoke 1회 이상 수행.

---

# 23. 위험요소와 대응

| Risk | 영향 | 대응 |
|---|---|---|
| PUBG 10 RPM 제한 | 사용자 검색 증가 시 429 | Redis cache, batch, refresh cooldown, 필요 시 공식 상향 신청 |
| Match 14일 보존 | 과거 상세 재수집 불가 | 검색 시 즉시 ingestion, 서비스가 이미 수집한 derived data 장기 저장 |
| Telemetry schema 변화 | parser 오류 | parser_version, unknown-event tolerance, fixture regression |
| 공식 asset 파일명 변화 | 이미지 누락 | local asset manifest, fallback, 정기 asset sync는 수동 |
| Astryx 0.x breaking | frontend 영향 | exact pin, 학기 중 불필요한 upgrade 금지 |
| Astryx가 internal-tool 느낌 | AI/admin UI처럼 보임 | primitive만 사용, custom theme/editorial CSS, visual review |
| AI coding이 dependency를 남발 | 구조 복잡도 증가 | dependency ADR gate |
| AI coding UI drift | 화면 불일치 | Storybook + Playwright golden + AGENTS.md anti-slop |
| OCI Always Free capacity | 배포 지연 | Docker portable, 다른 VM 대체 가능 |
| ARM image compatibility | 배포 실패 | multi-arch/base image 검증 |
| Scope creep | 12주 내 미완성 | P0/P1 gate 엄격 적용, AI/Replay/ML 제외 |
| PUBG trademark | 공개 서비스 브랜딩 리스크 | working title 유지, 공개 전 guideline 재검토/필요 시 명칭 변경 |

---

# 24. 일정(15주 학기, 실개발 약 12주)

## 1~2주차 - 요구/Spike
- PRD 확정.
- PUBG key/API smoke.
- 3~5개 실제 telemetry fixture 분석.
- Next 16.3.4 + Astryx 0.5.2 + TypeScript 6.0 compatibility spike.
- design tokens/IA 확정.

## 3~4주차 - 데이터 기반
- PostgreSQL schema/Alembic.
- PUBG client.
- player/season/ranked/lifetime.
- Match ingestion 기본.
- parser RED/GREEN fixture.

## 5~6주차 - 핵심 분석
- weapon usage/damage/kill/rank.
- attachment state/usage.
- RQ/Redis cache/dedupe.
- API view models.

## 7~8주차 - 프론트 핵심
- player search/overview.
- weapons.
- attachment detail.
- match detail.
- official asset manifest.

## 9주차 - UX 품질
- dark/light.
- responsive.
- Storybook state coverage.
- error/partial/loading.

## 10주차 - 통합/비기능
- caching/performance.
- security.
- Playwright E2E.
- visual baseline.

## 11주차 - OCI 배포
- Docker Compose production.
- Caddy/TLS.
- backup/health.
- ARM compatibility.

## 12주차 - P0 Freeze/QA
- P0 bug only.
- 12 E2E 100%.
- visual/a11y/performance gate.

## 13~14주차 - P1 선택
- player compare 또는 loadout combination 중 우선순위 1~2개.
- P0 회귀가 생기면 P1 즉시 중단.

## 15주차 - 문서/발표/프로그램등록 준비
- 최종 보고서.
- 시연 데이터.
- 설치/운영 Runbook.
- known limitations.

---

# 25. 기능 요구사항(전체 목록)

| ID | 기능 | 우선순위 | 핵심 AC |
|---|---|---:|---|
| FR-01 | 플랫폼+닉네임 플레이어 검색 | P0 | Steam/Kakao 정상검색, 잘못된 닉네임 오류, API key client 노출 없음 |
| FR-02 | 플레이어/시즌 식별 | P0 | current season 캐시, accountId DB 저장 |
| FR-03 | 시즌/랭크/Lifetime 요약 | P0 | 공식 응답 기준 KPI, 갱신시각 표시 |
| FR-04 | 최근 Match 수집 | P0 | 최대 32 IDs, 이미 저장된 match 재job 없음 |
| FR-05 | Match 상세 | P0 | rank/kills/damage/survival/map/mode 표시 |
| FR-06 | Telemetry ingestion | P0 | gzip 다운로드, 실패 retry, partial 상태 |
| FR-07 | 총기 실사용 계산 | P0 | attack 없는 pickup 제외 |
| FR-08 | 총기 피해/킬/순위 | P0 | fixture expected와 일치 |
| FR-09 | 파츠 상태 복원 | P0 | attack snapshot attachedItems 기준 |
| FR-10 | 파츠 사용률 | P0 | denominator=weapon-used matches |
| FR-11 | 총기/파츠 시각화 | P0 | official assets only, crop 0 |
| FR-12 | 분석 scope/freshness | P0 | 모든 파생 화면에 범위/상태 |
| FR-13 | Refresh/cache | P0 | 60s cooldown, cache hit, 429 회피 |
| FR-14 | Dark/Light | P0 | OS initial, localStorage persistence |
| FR-15 | 최근검색/즐겨찾기 | P0 | browser local only, account 불필요 |
| FR-16 | 반응형 | P0 | 390/1024/1440 no overflow |
| FR-17 | 두 플레이어 비교 | P1 | 동일 scope 기준 비교 |
| FR-18 | 파츠 조합 | P1 | canonical signature, 사용 경기 수 |
| FR-19 | Samples 메타 | P1/P2 | 수집 표본 표시, 모집단 추정 금지 |
| FR-20 | Xbox/PSN | P1 | platform routing/QA |
| FR-21 | 이벤트 타임라인 | P2 | 핵심 공격/킬만, full replay 아님 |

---

# 26. 비기능 요구사항

## 26.1 Correctness
- metric formulas는 `docs/metrics.md`에 고정.
- parser fixture regression 필수.
- unknown event는 parser 전체 실패가 아니라 ignore+log.

## 26.2 Performance
- 앞선 성공지표 준수.
- N+1 DB query 금지.
- Next image/layout에서 CLS 방지.

## 26.3 Reliability
- background job retry는 제한 횟수 + exponential-ish delay.
- 영구 실패 Match는 failed 상태로 남기고 UI는 partial.
- one bad telemetry가 전체 player refresh를 실패시키지 않음.

## 26.4 Compatibility
- 최신 Chrome/Edge/Firefox/Safari 2개 major 범위를 목표.
- viewport 390px 이상 핵심 기능 지원.

## 26.5 Accessibility
- WCAG 2.2 AA 핵심 원칙.
- keyboard/focus/contrast.

## 26.6 Maintainability
- 복잡한 추상화보다 domain module 경계.
- parser가 UI에 의존하지 않음.
- 외부 PUBG schema와 내부 domain schema를 분리.

---

# 27. Definition of Done

기능 하나가 완료되었다고 말하려면:

1. 요구사항/AC가 존재.
2. 구현이 AC를 충족.
3. 관련 unit/integration test PASS.
4. parser이면 fixture regression PASS.
5. UI면 Storybook 상태 + dark/light + mobile 확인.
6. 핵심 UI 변경이면 Playwright screenshot diff 검토.
7. lint/typecheck/build PASS.
8. docs/metric/API 변경 시 문서 갱신.
9. 새 dependency면 ADR/선정 이유 존재.
10. 사람이 실제 화면을 보고 AI-template drift가 없음을 승인.

---

# 28. 결정 이력

## D-001 UI를 AI 이미지 생성으로 만들지 않음
초기 예상 결과물 UI를 이미지 생성으로 만들 경우 한글 글자, 숫자, 컴포넌트 일관성이 깨지는 문제가 예상되므로 실제 React/HTML 프로토타입을 만들고 캡처하는 방식으로 변경했다.

## D-002 총기/파츠 이미지는 공식 PUBG 이미지
AI 생성/위키/비공식 asset을 사용하지 않는다.

## D-003 최초 generic dark dashboard 폐기
초기 프로토타입의 left sidebar, yellow accent, 둥근 카드, crop된 이미지가 "AI UI"처럼 보인다는 사용자 피드백에 따라 디자인 시스템을 완전히 폐기하고 editorial top-nav 구조로 재설계했다.

## D-004 Astryx 전용 인터랙션/아이콘
직접 SVG 및 외부 icon library 혼용을 금지했다.

## D-005 Ferrari 분석 문서 기반 시각 원칙
near-black/white/red, 0px surface, hairline, 넓은 spacing, 대형 숫자 중심의 디자인 문법을 프로젝트에 맞게 적용하되 Ferrari 브랜드/자산 자체를 복제하지 않는다.

## D-006 Light mode 추가
dark only에서 light/dark 양면 디자인으로 변경. OS 초기값 + localStorage.

## D-007 홍보/부연설명 문구 제거
"최근 수집 경기에서..." 같은 설명 문구를 화면에서 제거하고 필요한 metric label과 도움말만 남긴다.

## D-008 파츠 사용률 정의를 실제 발사 기준으로 확정
Inventory 보유/attach만으로 사용으로 보지 않는다.

## D-009 학사 범위 통제
회원시스템, AI추천, replay engine, microservices/K8s를 배제한다.

---

# 29. 구현 시작 전 반드시 수행할 기술 Spike

## Spike A - PUBG API
- 실제 Steam/Kakao 플레이어 2~3개.
- players/season/ranked/lifetime/match.
- 5개 telemetry 다운로드.
- LogPlayerAttack.weapon.attachedItems 존재 빈도 확인.
- attach/detach vs attack snapshot 일관성 확인.
- damageCauserName mapping 확인.

## Spike B - Frontend compatibility
- Next 16.3.4 + React 19.2 + TypeScript 6.0.
- Astryx Core exact current version.
- TopNav/TextInput/Button/Icon/theme dark/light.
- Recharts 1개.
- Storybook + Playwright.
- build/SSR/hydration warnings 0.

**Spike 중 compatibility가 깨지면 최신을 고집하지 않고 바로 한 단계 안정 버전으로 고정한다.** 이것이 "최신 기술을 쓰는 것"보다 중요하다.

---

# 30. 외부 근거/참고 자료 (2026-09-08 확인)

## PUBG 공식
- PUBG Developer Portal: https://developer.pubg.com/
- Getting Started: https://documentation.pubg.com/en/getting-started.html
- Rate Limits: https://documentation.pubg.com/en/rate-limits.html
- Telemetry: https://documentation.pubg.com/en/telemetry.html
- Telemetry Events: https://documentation.pubg.com/en/telemetry-events.html
- Telemetry Objects: https://documentation.pubg.com/en/telemetry-objects.html
- Developer FAQ: https://developer.pubg.com/faq
- Terms of Use / Trademark Guidelines: https://developer.pubg.com/tos?locale=en
- Official API Assets: https://github.com/pubg/api-assets

## 경쟁 서비스
- OP.GG PUBG: https://op.gg/ko/pubg
- DAK.GG PUBG: https://dak.gg/pubg
- PUBG Tracker: https://tracker.gg/pubg/

## Frontend/AI Coding
- Next.js: https://nextjs.org/
- React 19.2: https://react.dev/blog/2025/10/01/react-19-2
- TypeScript 7 announcement: https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/
- Astryx: https://github.com/facebook/astryx
- Vercel Agent Skills: https://github.com/vercel-labs/agent-skills
- Vercel Web Interface Guidelines: https://github.com/vercel-labs/web-interface-guidelines
- Anthropic frontend-design skill: https://github.com/anthropics/skills/tree/main/skills/frontend-design
- Playwright Visual Comparisons: https://playwright.dev/docs/test-snapshots
- Storybook Accessibility: https://storybook.js.org/docs/writing-tests/accessibility-testing

## Backend/Data/Infra
- FastAPI 0.141.1: https://pypi.org/project/fastapi/0.141.1/
- SQLAlchemy 2.0: https://docs.sqlalchemy.org/en/20/
- PostgreSQL 18: https://www.postgresql.org/docs/release/18.6/
- Redis 8.10: https://redis.io/docs/latest/develop/whats-new/8-10/
- RQ: https://python-rq.org/docs/
- Python 3.13 lifecycle: https://peps.python.org/pep-0719/
- OCI Always Free: https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm

---

# 31. 최종 결론

PUBG Insight는 공식 API가 실제로 지원하는 범위 안에서 **충분히 구현 가능**하다. 프로젝트의 난이도는 "전적 API 호출" 자체보다 Telemetry에서 무기/부착물 사용 상태를 일관된 지표로 축약하는 데 있으나, 모든 이벤트를 처리하지 않고 필요한 이벤트만 대상으로 하면 2인/학사 12주 범위에서 현실적이다.

최종 제품 품질의 핵심은 기능 수가 아니라 다음 네 가지다.

1. **정확한 데이터 정의:** 발사 기반 총기/파츠 사용률.
2. **범위의 정직한 표현:** 최근/수집된 경기, Samples 표본을 모집단으로 오인시키지 않음.
3. **통제된 아키텍처:** Next.js + FastAPI + PostgreSQL + Redis/RQ + 단일 OCI VM.
4. **AI 양산형 UI를 막는 프로세스:** Astryx primitive, 커스텀 editorial design, Storybook, Playwright visual regression, 사람의 screenshot review.

이 네 가지를 지키면 "AI가 빠르게 만든 캡스톤 데모"가 아니라 **실제 전적 사이트로 공개해도 구조적으로 납득 가능한 제품**이면서도, 프로젝트 내부 구현은 학사 실무 프로젝트 수준을 벗어나지 않는다.
