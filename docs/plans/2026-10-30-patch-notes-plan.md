# 패치노트 자동 반영 · 요약 · 버프/너프 감지 — 계획

**상태:** 계획만 있음 (구현 전). D1~D3 결정 후 착수.
**작성:** 2026-10-30, advisor 설계 + Step 0 실측 결과 반영.

## 0. Step 0 실측 결과 (2026-10-30)

| 확인 항목 | 결과 |
|---|---|
| 발견 경로 | Steam `ISteamNews/GetNewsForApp` (appid 578080, `feeds=steam_community_announcements`)에는 본문 없이 `pubg.com/news/{id}` 링크만 있는 스텁이 온다. 제목을 `^Patch Notes - Update \d+\.\d+$`로 엄격히 거르면 상점 안내, 맵 서비스 리포트, 제재 공지, e스포츠 글이 빠진다. |
| 최근 패치노트 | 43.2=11136 (10-13), 43.1=11057 (09-09), 42.3=10885 (08-11), 42.2=10459, 42.1=10179, 41.2=10080. 약 월 1회. |
| 본문 | `pubg.com/{en,ko}/news/{id}` 서버 렌더 HTML. 영어 약 25k자, 한국어 약 13k자. 별도 JSON API는 없다. |
| `robots.txt` | `User-agent: * / Allow: /` |
| 건플레이 섹션 빈도 | 최근 6개 중 2개 (43.1 LMG 밸런스, 42.3 LMG 리밸런스 + RPD 신규). 나머지는 무기 변경 없음. |
| 변경 표기 형식 | **혼합.** ① `0.30 sec → 0.37 sec`, `M249, RPD: 1.1x → 1.0x` 같은 숫자 화살표 ② `Recoil control while prone reduced by 27%`, `Reload times ... reduced by approximately 25%` 같은 산문 퍼센트 ③ 신규 무기 스펙 블록 (`Damage: 43`, `Rate of fire: 750 RPM`) ④ Before/After 표 ⑤ 숫자 없는 서술 ("recoil pattern has been refined") |

**함의:** 규칙만으로도 ①②③은 상당 부분 잡히지만 ④⑤와 "어떤 무기·무기군에 적용되는지"(제목이 "LMG Balance Adjustments"이고 항목 줄에 개별 무기명이 나오는 구조)는 문맥 해석이 필요하다. 요약 품질까지 원하면 LLM이 유리하다.

## 1. 사용자 결정 사항

- **D1. 추출 방식**
  - (a) 규칙만 사용: 의존성 추가 없음, 비용 $0. 산문형 일부와 요약 문장은 제한적이다.
  - (b) 규칙 + Claude API: `anthropic` Python SDK와 API 키를 추가한다. ADR과 `DEPENDENCY_BASELINE.md` 갱신이 필요하다. httpx로 우회 호출하지 않는다.
- **D2. 게시 방식:** 권장안은 검증을 통과한 변경을 자동 게시하고 실패분은 관리자 검토 대기로 보내는 것. 대안은 전부 관리자 승인.
- **D3. v1 범위:** 권장안은 무기·파츠만 버프/너프 판정하는 것. 차량, 맵, 시스템 변경은 요약에만 포함한다.

## 2. 아키텍처 (먼저 ADR-0005: 새 외부 소스, 새 데이터 정의)

1. **발견:** RQ 주기 잡(또는 백업과 같은 systemd 타이머)이 몇 시간마다 Steam 뉴스를 폴링한다. 뉴스 id 기준으로 멱등 처리한다.
2. **수집**
   - httpx를 쓰고 허용 호스트는 `api.steampowered.com`, `pubg.com`만 둔다.
   - 교차 호스트 리다이렉트는 금지하고, 타임아웃과 크기 상한을 둔다(PubgClient와 같은 방어 수준). 식별 가능한 User-Agent를 쓴다.
   - en/ko 원문을 비공개로 저장하고 콘텐츠 해시를 남긴다.
   - PUBG가 게시 후 수정하므로 약 7일간 매일 재확인한다. 해시, 추출기 버전, 프롬프트 버전이 바뀌었을 때만 재추출한다.
3. **파싱:** stdlib `html.parser`로 "헤딩 경로가 붙은 줄" 목록을 만든다. 새 파서 라이브러리는 쓰지 않는다.
4. **추출 → `PatchChange{category, item_key, item_label, stat, before, after, unit, direction, scope, confidence, source_line}`**
   - **규칙**
     - 건플레이·무기 헤딩 아래의 `a → b` 줄과 `reduced/increased by N%` 줄, 스펙 블록을 추출한다.
     - 무기명은 영어 원문에서 레지스트리 id로 매핑하고, 한국어 이름은 레지스트리에서 가져온다.
   - **방향 판정:** DATA_DEFINITIONS에 정의할 결정적 "스탯 극성 표"를 쓴다(예: 데미지↑=버프, 반동↑=너프, ADS 시간↑=너프). 표에 없는 스탯은 `adjusted`로 둔다. 추측하지 않는다.
   - **LLM (D1=b일 때)**
     - `claude-opus-5-5`에 structured outputs를 쓴다(`output_config.format`, `messages.parse`). forced `tool_choice`는 400을 반환하므로 쓰지 않는다.
     - effort는 `high`로 명시한다. 서버 측 fallbacks를 켜고 `stop_reason`을 확인한다.
     - 구현 전에 claude-api 스킬의 `python/claude-api/README.md`를 읽는다.
   - **검증 게이트** (LLM 결과 모두): `source_line`이 저장 원문에 그대로 있고, 숫자가 그 줄에 있고, 아이템이 레지스트리에 매핑되어야 한다. 하나라도 어긋나면 `needs_review`로 보낸다. 페이지 텍스트는 신뢰하지 않는 입력으로 다룬다.
5. **DB:** `app` 스키마에 Alembic 추가형 테이블 `patch_notes`, `patch_note_changes`를 만든다.
6. **API:** `GET /api/v1/patch-notes[/{version}]`. Pydantic → OpenAPI → 생성 클라이언트 경로를 따른다. 요약, 변경 목록, 공식 링크만 제공하고 **원문 전체는 재게시하지 않는다**(KRAFTON 저작권).

## 3. UI (P18 계약 적용)

- `/patch-notes` 목록과 상세: 변경된 무기의 렌더와 `a → b` 행을 보여 준다. 버프/너프는 색만이 아니라 텍스트와 아이콘으로도 구분한다.
- 홈: 최신 패치 한 줄 띠 (`NoticeStrip` 패턴 재사용)
- 플레이어 로드아웃: 무기에 "43.2 너프" 배지
- 카피 테스트 금지어("API", "공식 정보", "파서" 등)와 i18n 키 마침표 규칙("．")을 지킨다.

## 4. 3단계 — 차별점: 패치 전후 실제 데이터

- 변경된 무기별 사용 점유율, 사용당 딜량, 킬 점유율을 `live_at` 전후로 비교한다. 출처는 우리가 수집한 경기다.
- 항상 표본 수와 "수집된 경기 기준"을 함께 표시한다 (PRODUCT.md 원칙).
- 이후 플레이어 개인의 패치 전후 비교로 확장한다.

## 5. 운영

- 이 기능은 백엔드, 마이그레이션, 웹이 함께 바뀌는 릴리스다. `web-release.sh`는 웹 전용이므로 **백엔드 릴리스·롤백 절차를 먼저** 작성한다.
- `ANTHROPIC_API_KEY`(D1=b)는 `production.env`에만, worker에만 둔다.
- **비용 (D1=b):** 새 노트나 변경된 노트당 1회 호출. Opus 5.5 기준 영어 입력으로 약 $0.05~0.15/노트, **월 $1 미만**이다. 이 규모에서는 프롬프트 캐싱이나 Batch API가 의미 없다. 첫 실행의 `usage`로 실측 확인한다.

## 6. 테스트

- 저장된 HTML 픽스처: 43.1, 42.3 (변경 있음), 43.2 (변경 없음)
- 규칙, 극성, 매핑 단위 테스트. 조작된 인용을 거부하는지 확인하는 검증기 테스트
- LLM 응답 녹화 재생 테스트 (D1=b)
- 골든셋: 실제 노트 2개의 무기·파츠 변경을 손으로 라벨링한다. 정밀도·재현율 스크립트로 이 값을 측정하기 전에는 "버프/너프 정확"이라고 주장하지 않는다.

## 7. 다음 단계 순서

1. D1~D3 결정
2. ADR-0005, DATA_DEFINITIONS(PatchChange, 극성 표) 갱신
3. 골든셋 라벨링, HTML 픽스처 저장
4. 수집 → 파싱 → 규칙 추출 (→ LLM) → 검증 → DB → API
5. UI, 백엔드 릴리스 절차, 배포
6. 3단계 전후 비교
