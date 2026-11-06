# PUBG Insight

> PUBG 전적을 **경기 텔레메트리 단위로 분석**하는 전적 웹 서비스입니다. 무기·파츠별 성과, 교전 지도, 그리고 다른 전적 사이트에 없는 **2D 경기 리플레이**를 제공합니다.

**Live:** https://pubginsight.com  ·  **운영:** OCI ARM64 단일 호스트 (Docker Compose + Apache2)  ·  **언어:** 한국어 / English

**현재 상태(2026-11-05):** 웹 `35db219`, API/워커 `41d493e`, DB 마이그레이션 `20261101_0010`. [현재 구현·검증·남은 작업](docs/CURRENT_STATUS.md), [전체 206개 커밋 기준 이력](docs/CHANGELOG.md), [문서 지도와 역사적 기록 구분](docs/DOCUMENTATION_INDEX.md)을 참조하세요. 이후 문서 커밋의 푸시는 애플리케이션 배포와 별개입니다.

<p align="center">
  <img src="docs/readme/home-replay.png" alt="홈 화면: 검색과 2D 리플레이 미리보기" width="900">
</p>

| 무기·파츠 분석 미리보기 | 파츠 분석 카드 | 모바일 |
|---|---|---|
| <img src="docs/readme/home-parts.png" alt="M416 파츠 스테이지" width="320"> | <img src="docs/readme/home-part-card.png" alt="파츠를 누르면 그 자리에서 뜨는 분석 카드" width="320"> | <img src="docs/readme/mobile-home.png" alt="모바일 홈" width="150"> |

> 2026-11-05 운영 화면입니다. 홈 리플레이는 실제 경기를 **익명화**한 데이터, 파츠 시연은 예시 수치입니다. 시연 슬라이드는 리플레이·파츠·맵 분석의 3개이며 수동으로 전환합니다.

---

## 목차
1. [프로젝트 개요](#1-프로젝트-개요)
2. [주요 기능](#2-주요-기능)
3. [기술 스택](#3-기술-스택)
4. [아키텍처](#4-아키텍처)
5. [핵심 설계와 문제 해결](#5-핵심-설계와-문제-해결)
6. [품질 게이트와 테스트](#6-품질-게이트와-테스트)
7. [배포와 운영](#7-배포와-운영)
8. [AI 에이전트 협업 개발 방식](#8-ai-에이전트-협업-개발-방식)
9. [저장소 구조](#9-저장소-구조)
10. [로컬 실행](#10-로컬-실행)
11. [문서 지도](#11-문서-지도)

---

## 1. 프로젝트 개요

| 항목 | 내용 |
|---|---|
| 목적 | PUBG Game Data Service API와 경기 텔레메트리(수십 MB의 이벤트 로그)를 해석해 플레이어 중심의 분석으로 바꿉니다. 최근 표본의 통계를 전체 진실처럼 보이게 하지 않습니다. |
| 분석 범위 | 플레이어별 최근 **32경기**. 시즌·랭크·누적(Lifetime) 요약, 무기·파츠 장착 시 순위·TOP10 비율, 교전(킬·기절) 위치, 이동 경로, 자기장 |
| 차별점 | ① 모든 플레이어의 이동·자기장·교전을 재생하는 **2D 리플레이** ② 총기 렌더 위에 파츠를 배치하고 장착 시 성과를 보여 주는 **로드아웃 벤치** ③ 내 킬·기절·사망 위치를 보여 주는 **교전 지도** |
| 기간 | 2026-09 ~ 진행 중 (Phase 0 제품 기준 동결 → P25 이후 지속 개선 라운드) |
| 형태 | 1인 프로젝트. 설계와 검증은 직접 하고, 구현은 여러 AI 코딩 에이전트와 협업했습니다 ([8장](#8-ai-에이전트-협업-개발-방식)). |

### 우선순위 원칙
`UI/UX 품질 > 인터랙션·모션 > 데이터 정확성 > 보안·운영성 > 유지보수성 > 구현 속도`
([docs/PRODUCT.md](docs/PRODUCT.md)). "AI가 만든 듯한 대시보드"를 명시적으로 금지하는 UI 계약([P18](docs/design/P18_UI_UX_CONTRACT.md))이 있고, 브라우저 지오메트리 테스트로 강제합니다.

---

## 2. 주요 기능

### 전적·분석 (비로그인)
- **플레이어 검색:** Steam / Kakao / PSN / Xbox 플랫폼과 닉네임으로 검색합니다.
- **개요:** K/D, 승률, TOP10, 평균 딜량을 보여 주고, 모드별(솔로·듀오·스쿼드 × TPP/FPP) 최근 경기를 순위 분포 차트로 표시합니다.
- **무기·파츠 분석:** 실제로 쓴 총을 공식 렌더 위에 놓고, 총구·손잡이·탄창·조준경·개머리판 슬롯 앵커에 파츠 칩을 리더선으로 연결합니다. 파츠를 누르면 장착 경기 수, 장착률, 장착 시 평균 순위, TOP10 비율, 무기 평균 대비 차이를 보여 줍니다.
- **경기 상세 + 교전 지도:** 이동 경로·착지, 내 킬·기절, 사망 위치, 팀원 동선, 전체 교전을 레이어로 켜고 끕니다. 킬 피드, 헤드샷, 최장 킬, 받은·가한 피해를 함께 보여 줍니다.
- **2D 리플레이:** 공식 맵 아트(타일 피라미드) 위에서 100명 전원의 경로, 화이트·블루 존, 교전선을 시간축으로 재생합니다.
  - 1×/4×/8×/16× 배속, 특정 플레이어 따라가기, 휠·핀치·드래그·키보드 줌(최대 24배)을 지원합니다.
- **랭킹** (지역 샤드별 랭크 TOP 500), **플레이어 비교** (최대 4명), **무기·생존 마스터리**를 제공합니다.
- **분석 대기 상태:** 수집·분석 상태와 예상 시간을 표시하고, 일부 실패 시 재시도 또는 분석된 기록 먼저 보기를 제공합니다. 예상 대기가 60초 이상이면 “현재 대기열이 많아 분석이 평소보다 오래 걸리고 있습니다.”를 표시합니다.
- **맵 분석:** `/maps/{slug}`에서 수집된 경기의 100m 착지·사망 분포, 교전 거리, 주요 무기를 확인합니다.
- **무기 랭킹:** `/weapons`에서 AR/SMG/SR/DMR/SG별 서비스 수집 표본의 사용·성과를 봅니다.
- **패치노트:** `/patch-notes`에 공식 한국어 원문을 규칙으로 추출한 무기별 변경과 버프/너프를 제공합니다. 확신할 수 없는 항목은 관리자 검토로 보내며 생성형 요약 모델을 쓰지 않습니다.
- **공유 카드:** 파츠·맵·비교·경기 링크 미리보기와 링크 복사/PNG 저장을 지원합니다. 경기 공유는 경기 링크를 사용합니다.

### 계정 (Better Auth)
- 이메일·비밀번호 가입, 이메일 인증, 비밀번호 재설정을 지원합니다.
  - 15자 이상 패스프레이즈를 허용하고, 유출 비밀번호(HIBP k-익명성)를 검사합니다.
- Google·Discord·Kakao OAuth를 지원합니다. 같은 이메일로 자동 연결하지 않고 명시적으로 연결합니다.
- TOTP 2FA와 백업 코드를 지원합니다(관리자는 필수). 세션 목록과 강제 종료, 계정 삭제도 제공합니다.
- 즐겨찾기, 최근 검색, 기본 플레이어, 저장된 비교를 지원합니다. 기본 플레이어·즐겨찾기 경기 보관, 랭크 이력 그래프, 주무기 패치 알림도 제공합니다.
- 회원 전용 버튼은 비회원에게도 보이며 누르면 로그인으로 이어집니다. 기존 공개 전적 조회는 유지합니다.
- 첫 방문 플레이어·경기 튜토리얼과 계정 메뉴의 튜토리얼 다시 보기를 제공합니다. 테마는 헤더에서 다크·라이트·시스템을 선택하고 브라우저에 저장하며, 기본은 다크입니다.
- 관리자 기능: 공지사항 CRUD, 사용자 관리(제재·세션), PUBG API 사용량 패널(분당 한도 오버라이드), 패치노트 검토·게시

### 국제화·SEO
- next-intl 기반 한국어(기본)·영어 라우팅(`/`, `/en/...`)을 제공합니다.
- 사이트맵·hreflang, 정규 URL, `noindex` 정책, WebSite JSON-LD를 적용했습니다.
- 한글은 **NanumSquare Neo**, 영문 본문/UI는 **Pretendard**, 영문 제목·수치는 **Barlow Condensed**를 사용합니다. 모두 라이선스를 포함해 자체 제공하며, 독립된 공유 이미지 렌더러의 글꼴은 별도입니다.

---

## 3. 기술 스택

| 영역 | 사용 기술 |
|---|---|
| Web | **Next.js 16** (App Router, Turbopack), **React 19**, TypeScript 5.9, TanStack Query 5, next-intl 4, CSS Modules + 디자인 토큰, Motion / GSAP (모션은 경계 모듈로만 import), Astryx Design System |
| 인증 | **Better Auth 1.7**: Next.js에서 실행합니다. JWT 플러그인으로 JWKS를 발행하고, Redis 세컨더리 스토리지를 씁니다. Cloudflare Turnstile(위험 기반), Resend 메일을 사용합니다. |
| API | **FastAPI** (Python 3.13), **Pydantic 2**, SQLAlchemy 2, Alembic, httpx, PyJWT |
| 비동기 | **RQ** (Redis Queue) 소스 구성: metered 1개 + 경기/백필 1개. 운영 관측 시점은 상태 문서 참조 |
| 데이터 | **PostgreSQL 18** (`auth` / `app` 스키마 분리), **Redis 8** (캐시·큐·레이트리밋·세션 네임스페이스 분리) |
| 계약 | Pydantic → OpenAPI → `openapi-typescript` 생성 클라이언트(`openapi-fetch`). 프론트엔드에서 타입을 손으로 작성하지 않습니다. |
| 테스트 | Vitest + Testing Library, Playwright (E2E, 시각, 지오메트리, 모션), pytest, mypy `strict`, ruff, ESLint, Stylelint, Storybook |
| 인프라 | OCI Ampere(ARM64), Docker Buildx `linux/arm64`, Docker Compose, Apache2 리버스 프록시, systemd 타이머 백업 |

---

## 4. 아키텍처

### 런타임 토폴로지

```mermaid
flowchart LR
  U[Browser] -->|HTTPS| A[Apache2 :443]
  A -->|/api/auth/*| W[Next.js + Better Auth]
  A -->|/api/v1/*| F[FastAPI]
  A -->|/*| W
  W -->|auth schema| PG[(PostgreSQL 18)]
  W --> R[(Redis 8)]
  F -->|app schema| PG
  F -->|cache / budget / enqueue| R
  R --> Q[RQ workers: metered + match/backfill]
  Q -->|app schema| PG
  F -->|rate-limited| P[PUBG API]
  Q -->|matches + telemetry CDN| P
  W -.->|Bearer JWT| F
  F -.->|JWKS 검증| W
```

- **라우팅 소유권 고정:** `/api/auth/*`는 Next.js, `/api/v1/*`는 FastAPI, 나머지는 Next.js가 맡습니다. 어떤 환경에서도 이 분할을 우회하지 않습니다.
- **DB 소유권 고정:** `auth` 스키마는 Better Auth만, `app` 스키마는 Alembic만 마이그레이션하고 씁니다. 앱 테이블은 사용자를 불투명 키 `auth_subject`로만 참조하며, 스키마 사이의 FK나 교차 쓰기는 없습니다.
- **인증 경계:** 브라우저 세션은 Better Auth의 HttpOnly 쿠키입니다. FastAPI는 쿠키를 읽지 않습니다.
  - 짧은 수명의 Bearer JWT를 JWKS로 검증합니다 (`iss`, `aud`, `exp`, `sub`, `kid`, 서명).
  - 모르는 `kid`가 오면 검증 1회당 JWKS 새로고침을 최대 1번만 합니다.

### 데이터 흐름

```text
PUBG API ─► PubgClient ─► Normalizer ─► 도메인 모델 ─► Telemetry parser ─► Aggregator
        ─► Repository / Read model ─► FastAPI (Pydantic) ─► OpenAPI ─► 생성 클라이언트 ─► TanStack Query ─► UI
```

PUBG 원본 페이로드는 React 컴포넌트나 집계 공식으로 직접 넘어가지 않습니다. 정규화 계층을 반드시 거칩니다.

### 환경 패리티
**Local Fast**(호스트 프로세스 + Docker DB), **Local Parity**(운영 이미지 + Apache 호환 프록시), **OCI Production**은 모두 같은 애플리케이션 코드와 같은 PostgreSQL·Redis 메이저 버전을 씁니다. 운영 전용 차이(Resend, 실제 OAuth, Turnstile, TLS, 백업)는 대체 코드가 아니라 어댑터·설정으로만 처리합니다.

---

## 5. 핵심 설계와 문제 해결

### 5.1 분당 10회 PUBG API 한도 안에서 서비스하기
PUBG 개발자 키는 플레이어·시즌·마스터리·랭킹 엔드포인트를 **분당 10회**로 제한합니다. 처음 검색되는 플레이어 한 명이 이 한도를 다 쓸 수 있습니다.

- **프로세스 간 공유 예산** ([`pubg/budget.py`](backend/src/pubg_insight/pubg/budget.py))
  - Redis Sorted Set과 Lua 스크립트로 원자적인 60초 슬라이딩 윈도우를 만들었습니다. api와 워커 프로세스가 같은 예산을 나눠 씁니다.
  - **우선순위 예약:** 화면을 기다리는 방문자(interactive)는 예산 전체를 쓸 수 있고, 백그라운드 새로고침은 `reserve`만큼 덜 씁니다.
  - **헤더 우선:** `X-RateLimit-Remaining: 0`이나 429를 받으면 `X-RateLimit-Reset`(유닉스 시각)까지 모든 프로세스를 차단합니다.
  - 한도가 상향되면 `X-RateLimit-Limit`에서 자동으로 반영합니다. 관리자는 패널에서 수동 오버라이드할 수 있습니다.
  - **장애 시 축소 운영:** Redis가 죽으면 프로세스별로 한도의 1/3만 쓰는 로컬 윈도우로 전환해 PUBG를 과호출하지 않습니다.
- **단일 비행(single-flight)** ([`serving/single_flight.py`](backend/src/pubg_insight/serving/single_flight.py)): 같은 플레이어를 동시에 요청해도 업스트림 호출은 1번만 나갑니다.
- **2단 캐시** ([`serving/response_cache.py`](backend/src/pubg_insight/serving/response_cache.py)): Redis 응답 캐시 → PostgreSQL 정규화 스냅샷 → PUBG 순서입니다. `/matches`와 텔레메트리 CDN은 rate limit이 없으므로 예산을 쓰지 않습니다.
- **수동 갱신 쿨다운 + ETA** ([`serving/refresh.py`](backend/src/pubg_insight/serving/refresh.py), [`serving/eta.py`](backend/src/pubg_insight/serving/eta.py))
  - "전적 갱신"은 플레이어별 쿨다운으로 묶습니다.
  - 첫 분석 대기 시간은 큐 길이, 경기당 처리 시간 EWMA, 워커 수, 예산 대기 시간으로 추정합니다.
- **관리자 사용량 패널:** 시간대별(UTC) 호출 수, 429 횟수, 현재 윈도우 사용량을 보여 줍니다.

### 5.2 텔레메트리 수집 파이프라인 (RQ)
- 경기당 수십 MB의 텔레메트리를 워커가 내려받습니다. 이를 파싱해 킬·기절 이벤트(좌표, 무기, 거리, 헤드샷), 착지, 이동 경로, 자기장 단계를 만듭니다 ([`telemetry/combat.py`](backend/src/pubg_insight/telemetry/combat.py)).
- 잡 처리 원칙: 멱등, 중복 수집 방지, 제한된 재시도, 명시적 타임아웃, 실패 레지스트리, JSON 직렬화만 사용(pickle 없음)
- **SSRF·자원 방어**
  - 텔레메트리 URL은 HTTPS 허용 호스트만 받습니다. 리다이렉트는 수동으로 따라가며 매 홉마다 다시 검증합니다(최대 3회).
  - 응답 크기 상한은 API 8 MB, 텔레메트리 128 MB입니다.
- 실패 분류는 일시(Transient), 영구(Permanent), 레이트리밋(retry_after 포함)으로 나눠 재시도 정책을 다르게 적용합니다.

### 5.3 2D 리플레이 렌더링
- **공간 파서 v3:** 이벤트 시간축과 살아 있는 지상 이동을 사용해 리스폰 비행·시계 어긋남을 제거하고 사망 시점을 저장합니다. 경로 샘플을 이진 탐색·보간(`positionAt`)하되 사망/재배치 상태를 반영합니다. 이전 v2도 제공하므로 오래된 데이터의 제약이 남습니다. 무기 증거 파서·지표 버전 `1.0.0`과는 별개입니다.
- **재생 루프:** `requestAnimationFrame`으로 돌리되 상태 갱신은 초당 약 20회로 묶었습니다. 100명 SVG 마커의 렌더 비용을 낮추기 위해서입니다.
- **지도 뷰포트 훅** ([`mapViewport.tsx`](apps/web/src/v2/scenes/combat/mapViewport.tsx))
  - 포인터 기준 휠 줌, 두 손가락 핀치, 드래그 팬, `+ − 0`·방향키 조작을 지원하고 모두 지도 경계 안으로 고정됩니다.
  - 줌 단계에 맞춰 고해상도 타일 피라미드로 바꿉니다.
- **마커 크기:** 화면 픽셀 기준으로 크기를 잡고, 줌에 따라 내 마커와 팀원 마커만 조금 키워 가독성을 유지합니다.
- **홈 데모:** 실제 경기 1판을 줄인 데이터입니다. 경로를 솎고 좌표를 반올림했으며, 모든 닉네임·계정 ID를 바꿨고 생성 스크립트가 익명화를 assert로 검증합니다.
  - 화면에 보일 때만 자동 재생합니다(IntersectionObserver).
  - `prefers-reduced-motion`이면 교전 장면의 정지 화면을 보여 줍니다.

### 5.4 계약 우선(Contract-first) API
- FastAPI의 Pydantic 모델이 REST 계약의 유일한 원천입니다. OpenAPI를 생성해 `openapi-typescript`로 프론트 타입을 만듭니다.
- `projectctl generate-contract-check`가 생성물과 소스의 불일치를 게이트로 막습니다.

### 5.5 UI 품질을 테스트로 강제
- **P18 Anti-slop 계약:** 마케팅 히어로, 3단 설명 카드, 자동 회전 캐러셀, 장식용 반복 모션, 글래스 패널을 금지합니다.
  - Playwright가 1440×900에서 검색창 폭 비율(≥34%), 주 캔버스 폭(≥88%), 공식 PUBG 이미지의 첫 화면 노출(≥28% 폭)을 **바운딩 박스로 측정**합니다.
- **모션 감소 동등성:** reduced-motion 경로도 같은 최종 상태에 즉시 도달해야 합니다.
- **카피 테스트:** "API", "캐시", "파서", "텔레메트리" 같은 구현 용어가 사용자 문구에 들어가면 실패합니다.
- **i18n 카탈로그 테스트:** 모든 메시지를 ICU로 포맷해 보고, 누락된 키나 인자를 잡아냅니다.

### 5.6 보안
- 로그 직렬화 전에 비밀(`password`, `token`, `api_key`, DSN, URI userinfo)을 재귀적으로 가립니다 ([`observability.py`](backend/src/pubg_insight/observability.py)).
- 레이트리밋·남용 방지는 Redis 네임스페이스를 분리해 처리합니다. Turnstile은 위험 신호가 있을 때만 요구합니다.
- PostgreSQL·Redis·RQ는 공개 포트가 없습니다. 웹과 API는 루프백이나 사설 네트워크에만 바인딩합니다.

---

## 6. 품질 게이트와 테스트

| 구분 | 규모 |
|---|---|
| Web 단위·컴포넌트 (Vitest) | 138개 파일. 2026-11-05 글꼴 릴리스에서 690개 테스트 PASS; 이번 문서 작업에서도 `verify-ui` PASS |
| Web E2E·시각·지오메트리·모션 (Playwright) | 스펙 50개 (인증 흐름, P18 지각 계약, 반응형, reduced-motion, Web Vitals 등) |
| Backend (pytest) | 테스트 파일 51개: PUBG 클라이언트·예산·레이트리밋, 수집 파이프라인, 시즌 요약, 전투 텔레메트리, 스키마, 관측성 |
| 운영 (pytest) | 테스트 파일 8개: 백업·복원, systemd, 보안 계약 |
| 정적 분석 | mypy `strict`, ruff, tsc, ESLint, Stylelint |

모든 게이트는 단일 진입점으로 실행합니다. 이 저장소에는 Turborepo나 Nx를 쓰지 않습니다.

```bash
python tools/projectctl.py doctor      # 런타임 버전 고정 확인 (Node 24.14 + pnpm 10.18, Python 3.13)
python tools/projectctl.py verify      # 실행 프로토콜의 집계 검사; 아래 기능별 검사를 대체하지 않음
python tools/projectctl.py verify-contract
python tools/projectctl.py verify-security
python tools/projectctl.py verify-ui
```

---

검사 파일 수는 소스 목록이며 전체 실행 통과 수와 다릅니다. 현재 호스트의 `doctor`는 버전·Docker·줄바꿈 해시 문제로 9 PASS / 5 FAIL입니다. `verify-backend`와 `handoff`는 현재 BLOCKED placeholder이며, 실제 제공 명령과 검증 한계는 [품질 게이트](docs/quality/QUALITY_GATES.md), [현재 상태](docs/CURRENT_STATUS.md)에 기록합니다.

## 7. 배포와 운영

- **웹 릴리스** ([`infra/release/web-release.sh`](infra/release/web-release.sh))
  1. 커밋 SHA의 소스로 ARM64 이미지를 빌드합니다.
  2. 이미지 아키텍처와 revision 라벨을 검증합니다.
  3. compose 파일을 백업한 뒤 웹 컨테이너만 교체합니다.
  4. 헬스 체크와 스모크 URL을 확인합니다. 하나라도 실패하면 **이전 이미지로 자동 롤백**합니다.
  5. 스크립트가 API와 PostgreSQL 컨테이너 ID 유지를 검증합니다. 워커·Redis까지 ID 단언을 한다고 일반화하지 않으며, 별도 운영 목록으로 상태를 확인합니다.
- **백업** ([`infra/backup`](infra/backup/README.md))
  - PostgreSQL 18 커스텀 포맷 덤프에 SHA-256과 스키마·테이블 수 매니페스트를 붙입니다.
  - 복원 스모크는 일회용 DB에만 복원해 검증하고 삭제합니다.
  - 보존 정책은 일간 7개, 주간 4개입니다 (systemd 타이머).
- **백엔드 릴리스** ([`infra/release/backend-release.sh`](infra/release/backend-release.sh)): API·워커의 같은 SHA, 사전 백업과 additive 마이그레이션, 애플리케이션 롤백을 별도로 처리합니다. 웹 푸시로 백엔드가 배포되지는 않습니다.
- **증거 기반 릴리스:** SHA·롤백·검증을 `.agent/evidence/`에 남깁니다. 기본적으로 Git에서 제외하되, 비밀을 검토한 선택적 증거는 명시적으로 버전 관리할 수 있습니다. 민감한 로컬 원본과 커밋된 공개 증거를 구분합니다.
- Windows 체크아웃에서 릴리스 입력을 복사하면 **스크립트와 smoke 목록 모두 LF**인지 확인합니다. CRLF URL 검사 실패와 자동 복구 기록을 현재 릴리스 문서에 남겼습니다.
- **장애 대응:** Apache 폴백 페이지(`busy.html` / `busy.json`)를 두고, PUBG 한도를 소진하면 정직한 대기 상태를 보여 줍니다.

---

## 8. AI 에이전트 협업 개발 방식

이 프로젝트는 여러 AI 코딩 에이전트(서로 다른 도구·세션)가 **같은 작업 트리를 이어받아** 개발했습니다. 대화 기록 대신 저장소 자체를 진실의 원천(Source of Truth)으로 삼도록 프로토콜을 설계했습니다.

| 파일 | 역할 |
|---|---|
| [`AGENTS.md`](AGENTS.md) | 모든 에이전트가 따라야 할 계약: 부트스트랩 순서, 불변 조건, 게이트 약화 금지 |
| `.agent/task.yaml` | 현재 작업의 범위, 사용자 승인 문구, 제약 |
| `.agent/workplan.json` | 작업·하위 단계 원장 (DONE / 현재 / 예정과 증거) |
| `.agent/checkpoint.json` | 마지막 검증 시점의 소스 매니페스트 다이제스트 |
| `.agent/handoff.md`, `.agent/evidence/` | 인계 메모, 배포·검증 증거 (기본 로컬 제외, 선택적 공개 증거는 커밋) |

- `python tools/projectctl.py context`는 원장과 체크포인트를 실제 Git 상태와 대조합니다.
  - 체크포인트 이후 바뀐 파일은 `UNCHECKPOINTED_CHANGES`로 보여 줍니다. 앞선 에이전트가 할당량 소진 등으로 중단되어도 다음 에이전트가 정확히 복구할 수 있습니다.
- 인계 전에는 `verify-state`가 `CHECKPOINT_MATCH`를 보고해야 합니다.
- 아키텍처, 데이터 정의, UI 언어, 모션 언어를 바꾸려면 ADR이나 계약 개정을 거쳐야 합니다 ([`docs/adr`](docs/adr), [P18 개정 사례](docs/design/P18_UI_UX_CONTRACT.md)).

> **에이전트 필독:** 이 저장소를 연 AI·작업자는 상태를 주장하거나 파일을 수정하기 전에 반드시 `python tools/projectctl.py context`를 실행하고 [`AGENTS.md`](AGENTS.md)를 따라야 합니다.

---

## 9. 저장소 구조

```text
apps/web/                  Next.js 16 웹 (UI, Better Auth, i18n)
  src/app/[locale]/        App Router 라우트 (홈, 플레이어, 경기, 랭킹, 비교, 계정, 관리자)
  src/v2/scenes/           화면 단위 컴포넌트 (home, player, match, combat, leaderboard, compare ...)
  src/v2/foundation/       디자인 토큰과 프리미티브
  src/api/                 OpenAPI 생성 클라이언트 경계
  src/motion/  src/ui/     모션 / 디자인 시스템 import 경계
  tests/                   Vitest, Playwright (phase별 E2E, visual, motion-review)
backend/                   FastAPI + RQ 워커 (같은 이미지, 다른 커맨드)
  src/pubg_insight/
    pubg/                  PUBG 클라이언트, 공유 예산, 정규화, 검증
    telemetry/             텔레메트리 이벤트·전투 파서
    serving/               캐시, single-flight, 갱신 쿨다운, ETA
    services/ repositories/ 리드 모델, 영속화 (SQLAlchemy)
    api/ authz/ jobs/      라우트, JWT/JWKS 검증, RQ 잡
  alembic/                 app 스키마 마이그레이션
contracts/                 OpenAPI 산출물
infra/                     compose (local / parity / production), apache, release, backup, systemd
tools/                     projectctl (게이트·컨텍스트·체크포인트), 데이터 캡처·데모 생성 스크립트
docs/                      제품·아키텍처·데이터·API 계약, ADR, 디자인 계약, 품질 문서
.agent/                    에이전트 원장, 체크포인트, 인계, 증거
```

---

## 10. 로컬 실행

필요한 런타임: Node 24.14 + `corepack pnpm` 10.18, Python 3.13 (+ [uv](https://docs.astral.sh/uv/)), Docker.

```bash
cp .env.example .env                       # 로컬 전용 값 작성; 비밀은 커밋 금지
corepack pnpm install --frozen-lockfile
uv --directory backend sync --locked
docker compose --env-file .env -f infra/compose.yaml -f infra/compose.local.yaml up -d postgres redis mailpit
python tools/projectctl.py doctor
```

호스트 API·워커를 실행하기 전에 `.env`의 변수를 해당 프로세스 환경에 전달합니다. 웹은 실행 디렉터리인 `apps/web`에서 Next가 읽는 로컬 환경 파일을 별도로 준비합니다. PostgreSQL `app` 스키마는 `backend/alembic`, `auth` 스키마는 Better Auth의 계획·적용 경계가 각각 소유합니다. `alembic upgrade head`만으로 인증 스키마까지 준비되지는 않습니다.

환경 변수를 불러온 뒤 저장소 루트의 별도 터미널에서 API는 `uv --directory backend run uvicorn pubg_insight.api.app:app --reload --port 8000`, 워커는 `uv --directory backend run rq worker --with-scheduler --url "$REDIS_URL" --serializer json pubg-insight pubg-insight-backfill`, 웹은 `corepack pnpm --dir apps/web dev`로 실행합니다. 별도 터미널에서 metered 워커도 `uv --directory backend run rq worker --with-scheduler --url "$REDIS_URL" --serializer json pubg-insight-metered`로 실행합니다. 워커 예시의 `$REDIS_URL`은 POSIX 셸 표기이며 PowerShell에서는 `$env:REDIS_URL`을 사용합니다. 로컬 주소·리다이렉트·메일/Turnstile 설정은 아래 환경 문서를 따릅니다. 위 설치 예시는 이 문서 작업에서 새 로컬 DB를 만들거나 실행해 검증한 절차가 아닙니다.

환경 변수 전체 목록과 모드별 차이는 [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md)와 [`.env.example`](.env.example)에 있습니다.

---

## 11. 문서 지도

| 문서 | 내용 |
|---|---|
| [docs/CURRENT_STATUS.md](docs/CURRENT_STATUS.md) | 현재 소스·운영 이미지·검증 결과·미검증 범위 |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | 복구 기준점부터 206개 커밋 전체와 변화 요약 |
| [docs/DOCUMENTATION_INDEX.md](docs/DOCUMENTATION_INDEX.md) | 전체 문서 분류와 과거 기록의 적용 범위 |
| [docs/PRODUCT.md](docs/PRODUCT.md) | 제품 범위, 보안 기준, UX 모델 (Primary / Dense 2계층) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 런타임 토폴로지, 스키마·인증·라우팅 소유권 |
| [docs/DATA_DEFINITIONS.md](docs/DATA_DEFINITIONS.md) | 지표 정의와 표본·부분 데이터 규칙 |
| [docs/API_CONTRACT.md](docs/API_CONTRACT.md) | REST 계약 원칙 |
| [docs/design/P18_UI_UX_CONTRACT.md](docs/design/P18_UI_UX_CONTRACT.md) | Anti-slop UI·모션 계약과 지각(perceptual) 수용 기준 |
| [docs/adr/](docs/adr) | 아키텍처 결정 기록 |
| [docs/ROADMAP.md](docs/ROADMAP.md) | 페이즈별 진행 |
| [PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md](PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md) | 실행 프로토콜 (게이트, 예외 절차, 릴리스 규칙) |

---

<sub>PUBG Insight는 PUBG: BATTLEGROUNDS 플레이어를 위한 비공식 팬 서비스입니다. KRAFTON, Inc. 및 PUBG Corporation과 제휴하거나 후원·보증을 받지 않았습니다. 게임 이미지와 데이터의 권리는 KRAFTON에 있으며 PUBG API를 통해 제공됩니다.</sub>
