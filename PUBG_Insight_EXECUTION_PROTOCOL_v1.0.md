# PUBG Insight — Execution Protocol v1.1

**Status:** FROZEN / Approved First-Production Amendment
**Protocol Version:** 1.1
**Prior Baseline:** v1.0 (bootstrap baseline; legacy filename retained for repository/tool compatibility)
**Research Baseline Date:** 2026-09-08 (KST)  
**Project:** PUBG Insight — 배틀그라운드 상세 전적·총기·파츠 통계 웹 서비스  
**Operating Model:** ChatGPT Orchestrator + quota-switched interchangeable implementation agents + minimal user intervention  
**Primary Quality Priority:** UI/UX → interaction/motion → data correctness → security/operability → maintainability → implementation speed  
**Deployment Target:** Local-first → OCI Compute single-VM production, Apache2 reverse proxy

---

## 0. 문서 목적

이 문서는 PUBG Insight의 **구현·검증·인수인계·배포·운영 과정 전체를 고정하는 실행 프로토콜**이다.

이 프로젝트는 구현 에이전트를 하나로 고정하지 않는다. 사용 가능한 quota에 따라 Gemini, GLM, Codex Desktop, ChatGPT/Codex 등 구현 에이전트가 순차적으로 교체될 수 있다. 따라서 제품 품질은 특정 모델의 기억·취향·역량이 아니라 다음 요소로 보장한다.

1. Repository-owned Source of Truth
2. 고정된 Architecture / Data / UI / Motion Contract
3. Machine-readable Task Contract
4. Deterministic Fixture 및 Local Test Environment
5. Executable Quality Gates
6. Fresh Verification Evidence
7. Orchestrator Acceptance
8. 동일한 Handoff Protocol

구현 에이전트가 바뀌더라도 제품 구조, 데이터 정의, 시각 언어, 모션 언어, 보안 수준, 완료 기준이 바뀌어서는 안 된다.

이 문서는 구현 중 “새로운 절차가 생각나서” 임의로 체크리스트를 늘리는 상황을 방지하기 위해 **정상 작업, 예외, 장애, 보안 사고, upstream 변화, dependency 문제, quota 전환, 배포 실패까지 사전에 포함**한다.

---

# 1. 규범 용어

본 문서에서:

- **MUST**: 반드시 준수
- **MUST NOT**: 절대 금지
- **SHOULD**: 특별한 근거가 없는 한 준수
- **MAY**: 필요 시 선택 가능
- **BLOCKED**: 구현을 계속하면 안 되는 상태
- **PARTIAL**: 일부 구현됐으나 완료 조건 미충족
- **DONE**: 모든 적용 가능한 Gate가 fresh evidence와 함께 통과

구현 에이전트는 `DONE`이라는 단어를 코드 작성 완료와 동일시해서는 안 된다.

---

# 2. 불변 원칙 (Project Invariants)

## 2.1 제품 품질

- UI/UX는 프로젝트의 최상위 품질 요구사항이다.
- “AI-generated dashboard”처럼 보이는 결과를 허용하지 않는다.
- Anti-AI를 이유로 접근성, 사용성, 시각 완성도, 상호작용 품질을 낮추지 않는다.
- 첫 production UI부터 최종 visual language로 구현한다.
- 임시 generic dashboard → 추후 redesign 방식은 금지한다.
- 기본 화면은 **적은 정보 + 강한 visual anchor + 의미 있는 interaction/motion**을 우선한다.
- 많은 통계를 원하는 사용자를 위해 **별도의 Dense Statistics Layer**를 제공한다.
- 총기·파츠 UI는 공식 PUBG 자산의 전체 실루엣과 원본 비율을 유지한다.
- 장식보다 실제 데이터 객체(플레이어, 경기, 총기, 파츠)가 화면 구조를 결정한다.
- 설명할 필요가 없는 내용을 문장으로 다시 설명하지 않는다.

## 2.2 구현 품질

- Architecture를 작업 중 임의 변경하지 않는다.
- 데이터 산식을 임의 재해석하지 않는다.
- API contract를 frontend/backend에서 각각 중복 정의하지 않는다.
- unrelated refactor를 기능 구현과 섞지 않는다.
- dependency 추가/교체는 Task Contract가 명시적으로 허용한 경우만 가능하다.
- test/verifier를 약화해 GREEN으로 만들지 않는다.
- 기존 사용자 파일·dirty worktree를 임의 reset/revert/clean하지 않는다.
- fresh verification evidence 없이 완료를 주장하지 않는다.
- 한 번에 하나의 명시된 task/hypothesis/change set을 우선한다.

## 2.3 멀티에이전트

- 모든 구현 모델은 **교환 가능한 worker**로 취급한다.
- 모델별 별도 architecture나 별도 품질 기준을 두지 않는다.
- 이전 worker의 자연어 완료 보고를 증거로 간주하지 않는다.
- 새로운 worker는 실제 checkout과 fresh state를 먼저 읽는다.
- quota 전환은 코드나 설계가 바뀌는 이유가 될 수 없다.
- 동일 task에서 기본적으로 구현 에이전트를 병렬 실행하지 않는다.
- 코드는 agent가 아니라 **task branch**가 소유한다.

---

# 3. Source of Truth 계층

서로 충돌할 경우 아래 순서를 적용한다.

1. **최신 사용자 승인 Product/PRD (`docs/PRODUCT.md`)**
2. **Execution Protocol invariants (`docs/quality/EXECUTION_PROTOCOL.md`)**
3. **Accepted ADR (`docs/adr/`)**
4. **Architecture / Data / API Contracts**
5. **UI/UX / Motion / Copy / Responsive Contracts**
6. **현재 `.agent/task.yaml`**
7. **현재 테스트와 실제 구현**
8. **검토 후 pinned 된 외부 guideline/skill**
9. **구현 모델의 사전 학습 지식**

외부 문서가 보안상 긴급한 변경을 요구하는 경우에는 본 문서의 **Security / Upstream Exception Protocol**을 사용한다. 구현자가 임의로 상위 Source of Truth를 덮어쓰지 않는다.

---

# 4. Repository 표준 구조

```text
pubg-insight/
├─ AGENTS.md
├─ README.md
├─ .gitignore
├─ .editorconfig
├─ .node-version
├─ .python-version
├─ package.json
├─ pnpm-lock.yaml
│
├─ .agent/
│  ├─ task.yaml
│  ├─ handoff.md
│  └─ evidence/
│
├─ apps/
│  └─ web/
│     ├─ src/
│     ├─ public/
│     ├─ stories/
│     └─ tests/
│
├─ backend/
│  ├─ pyproject.toml
│  ├─ uv.lock
│  ├─ alembic/
│  ├─ src/pubg_insight/
│  │  ├─ api/
│  │  ├─ authz/
│  │  ├─ domain/
│  │  ├─ pubg/
│  │  ├─ telemetry/
│  │  ├─ analytics/
│  │  ├─ repositories/
│  │  ├─ jobs/
│  │  └─ settings.py
│  └─ tests/
│
├─ contracts/
│  ├─ openapi.json
│  └─ generated/
│
├─ tests/
│  └─ fixtures/pubg/
│
├─ infra/
│  ├─ compose.yaml
│  ├─ compose.local.yaml
│  ├─ compose.parity.yaml
│  ├─ compose.production.yaml
│  ├─ apache/
│  └─ backup/
│
├─ tools/
│  └─ projectctl.py
│
└─ docs/
   ├─ PRODUCT.md
   ├─ ARCHITECTURE.md
   ├─ DATA_DEFINITIONS.md
   ├─ API_CONTRACT.md
   ├─ DEPENDENCY_BASELINE.md
   │
   ├─ design/
   │  ├─ UI_UX_SYSTEM.md
   │  ├─ MOTION_SYSTEM.md
   │  ├─ UX_COPY.md
   │  ├─ ANTI_GENERIC_RULES.md
   │  ├─ STATE_MATRIX.md
   │  ├─ RESPONSIVE_RULES.md
   │  └─ VISUAL_REFERENCES.md
   │
   ├─ quality/
   │  ├─ EXECUTION_PROTOCOL.md
   │  ├─ QUALITY_GATES.md
   │  ├─ VISUAL_QA.md
   │  ├─ ACCESSIBILITY_QA.md
   │  ├─ SECURITY_QA.md
   │  ├─ HANDOFF_PROTOCOL.md
   │  ├─ UPSTREAM_COMPATIBILITY.md
   │  └─ RELEASE_RUNBOOK.md
   │
   └─ adr/
```

Turborepo/Nx 같은 별도 monorepo orchestrator는 P0에서 사용하지 않는다.

---

# 5. 2026-09-08 기술 Baseline

아래는 **문서 작성 시점의 검토 baseline**이다. 구현 bootstrap 시 exact install/build compatibility를 한 번 검증하고 `docs/DEPENDENCY_BASELINE.md`와 lockfile에 고정한다.

## Web/Auth

- Next.js **16.3.4 stable**
- React **19.2**
- TypeScript **6.0 stable**
- Node.js **24 LTS** 계열
- Better Auth **1.7.3**
- TanStack Query **5.x**
- `openapi-typescript`
- `openapi-fetch`
- Astryx **0.5.2 exact**
- Motion **13.2.0**
- Storybook **10.5.x stable**
- Playwright **1.63**
- Vitest
- axe

## Backend

- Python **3.13.15**
- FastAPI **0.141.1**
- Pydantic **2.13.5**
- SQLAlchemy **2.0.52**
- Alembic **1.19.2**
- httpx **0.28.1 stable**
- RQ **2.12.0**

## Data/Infra

- PostgreSQL **18.6**
- Redis Open Source **8.10.1 security-patched**
- Docker Compose
- OCI Compute
- Apache2
- Certbot / Let's Encrypt
- Resend (production transactional email)
- Mailpit (local development email only)
- Cloudflare Turnstile
- OCI Object Storage (production backup target, free quota 범위 우선)

## Version 정책

- runtime dependency는 exact pin 또는 lockfile로 고정한다.
- `latest`, `canary`, `alpha`, `beta`, `rc`를 production baseline으로 사용하지 않는다.
- `npx ...@latest`, floating Docker `latest`, mutable GitHub Action tag를 CI/production에서 금지한다.
- GitHub Actions는 full commit SHA pin을 기본으로 한다.
- dependency update는 일상 기능 구현과 분리된 Maintenance Task로만 수행한다.
- Critical/High security release는 Security Exception Protocol로 즉시 처리할 수 있다.

### TypeScript 6 예외

TypeScript 6은 문서 작성 직전 stable이므로 Phase 0 compatibility gate에서 Next.js/Astryx/Storybook/build/typecheck를 반드시 확인한다. 실패하는 경우 **사전에 허용된 유일 fallback은 최신 안정 TypeScript 5.9**이며 ADR과 Dependency Baseline에 기록한다. 새 절차를 추가하는 것이 아니라 본 예외 경로를 사용한다.

---

# 6. 최종 Architecture 경계

```text
Internet
   │
   ▼
Apache2 :80/:443
   │
   ├── /api/auth/* ───────────────► Next.js / Better Auth
   ├── /api/v1/* ─────────────────► FastAPI
   └── /* ─────────────────────────► Next.js
                                      │
                                      ├─ UI
                                      ├─ Better Auth
                                      └─ Account management
                                            │
                           ┌────────────────┴──────────────┐
                           ▼                               ▼
                     PostgreSQL                         Redis
                     auth schema                 auth/cache/RQ namespaces
                     app schema                          │
                                                       RQ Worker
                                                          │
                                                          ▼
                                              PUBG Game Data Service
                                                + Match Telemetry
```

## 6.1 Ownership

### Next.js / Better Auth 소유

- UI shell / routing
- 회원가입/로그인/로그아웃
- 이메일 인증
- 비밀번호 변경/복구
- social OAuth
- account linking/unlinking
- session management
- TOTP 2FA
- user/admin account management UI
- JWT 발급/JWKS endpoint

### FastAPI 소유

- PUBG API Client
- Telemetry ingestion
- 통계 계산
- 플레이어/경기/총기/파츠 분석
- 즐겨찾기/저장된 플레이어/사용자 제품 데이터
- user-scoped product API
- analytics domain
- background job orchestration

### PostgreSQL ownership

- `auth` schema: Better Auth만 migration/쓰기 소유
- `app` schema: FastAPI + Alembic 소유

FastAPI는 Better Auth의 auth table을 ORM으로 재정의하지 않는다.

App tables는 `auth_subject`를 opaque external identity key로 사용한다. auth schema와 application schema 사이에 구현 편의를 위한 직접 write coupling을 만들지 않는다.

---

# 7. Authentication & Account Security Contract

## 7.1 기본 인증

P0:

- Email + password
- Google OAuth
- Discord OAuth

Kakao:

- Biz App 및 필요한 email scope 조건이 확인되면 활성화
- 해당 조건 충족 전에는 P1/conditional provider

## 7.2 비회원 접근

전적 검색·기본 분석은 비회원도 가능하게 유지한다.

회원 기능은 다음과 같은 지속성 가치를 제공한다.

- 최근 검색 동기화
- 즐겨찾기
- 기본 PUBG 플레이어 저장
- 사용자 설정 동기화
- Dark/Light 설정 동기화
- 분석/비교 저장
- 장기적인 사용자 개인 데이터 저장

로그인을 제품 첫 화면의 강제 gate로 만들지 않는다.

## 7.3 Password 정책

- 단일-factor password 최소 15자
- 최소 64자 이상을 허용해야 하며 기본 max 128 사용 가능
- Unicode/space/passphrase 허용
- 대문자/숫자/특수문자 조합 규칙 금지
- 정기적 비밀번호 강제 변경 금지
- paste/autofill/password manager 차단 금지
- Have I Been Pwned Pwned Passwords k-anonymity 검사
- HIBP 장애 시 local blocklist를 유지하고 HIBP만 fail-open, 장애 기록
- Better Auth의 검증된 password hashing 사용
- 비밀번호/원문 hash/token은 log에 기록 금지

## 7.4 Email

Email/password 가입자는 이메일 인증을 요구한다.

Password reset 시:

- generic response
- token expiration
- reset 성공 시 다른 session revoke
- 실패한 email send는 사용자에게 성공했다고 거짓 표시하지 않는다.
- retry path를 제공한다.

Development:
- Mailpit SMTP
- 실제 외부 이메일 발송 없음

Production:
- Resend `MailProvider` adapter
- SPF/DKIM/DMARC
- Free quota 우선 사용
- quota/서비스 장애 시 retry 가능한 state 유지

Mail provider는 abstraction 뒤에 두어 교체 가능하게 한다.

## 7.5 Social Account Linking

- implicit same-email linking: **disabled**
- 다른 email의 계정 연결: **disabled**
- 사용자가 로그인한 상태에서 명시적으로 `linkSocial()` 하는 방식만 허용
- 마지막 인증수단 unlink 금지
- provider token 저장 시 Better Auth의 `account.encryptOAuthTokens: true`
- 최소 OAuth scope만 요청
- provider access token은 product API가 필요하지 않으면 사용하지 않는다.

## 7.6 Session

- HttpOnly
- Secure(production)
- host-only cookie
- SameSite 정책 명시
- cross-subdomain cookie 기본 비활성
- session list/revoke 지원
- password reset 시 모든 session revoke
- password change 시 다른 session revoke 선택을 기본적으로 활성
- 민감 작업은 fresh-session 또는 재인증 요구

## 7.7 2FA

- 일반 사용자: optional TOTP
- Admin: mandatory TOTP
- backup codes 제공
- backup code 확인/보관 안내
- 반복된 2FA 실패에 temporary lockout 사용
- Passkey는 P1이며 P0 필수 아님

## 7.8 Admin

P0 role:

- `user`
- `admin`

Admin 가능:

- 사용자 조회
- ban/unban
- session revoke
- 제한된 계정 관리

금지:

- impersonation 기능
- 관리자 2FA 우회
- production에서 test admin 자동 생성

## 7.9 Brute Force / Credential Stuffing / Enumeration

방어는 한 가지 수단에 의존하지 않는다.

- Better Auth built-in rate limiting
- Redis secondary storage
- IP bucket
- account identifier(HMAC/비식별 key) bucket
- endpoint-specific limit
- progressive backoff
- suspicious threshold에서 Turnstile
- 영구 account lock 금지
- 계정 존재 여부를 드러내지 않는 generic auth response
- HTTP status/timing 차이에 의한 enumeration 최소화
- 반복 실패/security event structured logging
- CAPTCHA는 첫 정상 로그인부터 강제하지 않는다.

Apache는 production에서 `X-Real-IP`를 overwrite하여 Next에 전달하고, Better Auth는 해당 trusted header만 client IP로 사용한다. 외부 사용자가 forwarded IP header를 조작하여 rate-limit을 우회할 수 없어야 한다.

## 7.10 Better Auth Origin

각 환경은 `BETTER_AUTH_URL`을 **명시적으로 설정**한다.

Production에서는 request inference에 의존하지 않는다.

- local: `http://localhost:<WEB_PORT>`
- production: `https://<canonical-domain>`

`trustedOrigins`는 명시적 allowlist다.

Proxy header trust는 꼭 필요한 경우만 활성화한다. Production에서 Next.js public port는 loopback으로만 bind하고 Apache를 우회할 수 없게 한다.

---

# 8. Next.js ↔ FastAPI Authentication Contract

Web session의 Source of Truth는 Better Auth session cookie이다.

FastAPI의 authenticated endpoints는 Better Auth JWT plugin이 발급하는 **short-lived JWKS-verifiable JWT**를 사용한다.

```text
Browser
  │
  ├─ HttpOnly Better Auth Session → Next.js
  │
  └─ Short-lived Bearer JWT ─────→ FastAPI
                                     │
                                     └─ JWKS verification
```

- JWT를 localStorage/sessionStorage에 저장하지 않는다.
- 브라우저 memory보다 장기적인 persistence를 하지 않는다.
- FastAPI는 `iss`, `aud`, `exp`, `sub`, `kid/signature`를 검증한다.
- JWKS는 cache하며 unknown `kid`에서 bounded refresh 한다.
- Production FastAPI는 auth DB를 직접 조회하지 않는다.
- JWT signing secret/private key를 FastAPI와 공유하지 않는다.
- JWKS verification만 사용한다.

Container 환경에서는 FastAPI가 Next container의 internal JWKS endpoint를 조회할 수 있고, issuer는 public canonical origin을 검증한다.

---

# 9. Account/Application Data Lifecycle

Application DB는 auth user ID를 opaque `auth_subject`로 사용한다.

## 9.1 User creation

FastAPI user profile은 첫 authenticated product API 호출에서 idempotent lazy-upsert 가능하다. Signup과 application row 생성 사이에 distributed transaction을 만들지 않는다.

## 9.2 Account deletion

- 사용자는 fresh-session/password/email verification 조건을 충족해야 한다.
- auth user deletion과 application data purge는 idempotent한 삭제 흐름으로 구성한다.
- application purge 실패가 있으면 retryable cleanup record를 남긴다.
- auth가 삭제된 후 남아 있는 application data는 재인증으로 접근 불가능해야 한다.
- cleanup은 bounded retry 후 운영 경고를 발생시킨다.
- 계정 삭제 경로를 테스트 없이 production에 배포하지 않는다.

## 9.3 Data minimization

필요한 것만 저장한다.

- email
- auth provider identity
- display name/profile image(필요 시)
- preferences
- saved players/favorites
- analytics linkage

불필요한 OAuth profile 전체 payload, raw token, password, 민감 로그는 저장하지 않는다.

---

# 10. PUBG Data Contract

PUBG raw API/Telemetry JSON을 UI 또는 aggregation 코드가 직접 사용하지 않는다.

```text
PUBG API
  ↓
PubgClient
  ↓
Normalizer
  ↓
Internal Domain Model
  ↓
Telemetry Parser
  ↓
Aggregator
  ↓
Repository/API
```

## 10.1 Fixture

```text
tests/fixtures/pubg/
├─ player.json
├─ season.json
├─ ranked.json
├─ match/
└─ telemetry/
   ├─ attack.json
   ├─ attach.json
   ├─ detach.json
   ├─ damage.json
   └─ kill.json
```

실제 전체 telemetry 파일을 repository에 그대로 쌓는 것이 아니라 핵심 event를 deterministic representative fixture로 보관한다.

## 10.2 통계 provenance

집계 결과는 내부적으로 최소 다음 정보를 보존한다.

- sample_size
- valid_match_count
- partial_match_count
- window_start
- window_end
- updated_at
- parser_version
- metric_definition_version

Focus UI에 모두 노출할 필요는 없지만 Detailed Stats/Methodology에서 필요한 정보는 제공한다.

## 10.3 Unknown IDs

새 PUBG weapon/attachment ID가 들어와도 ingestion 전체 실패 금지.

- raw ID 보존
- UNKNOWN category
- aggregation 지속
- mapping update 후 재분류 가능

## 10.4 공식 자산

PUBG 공식/API asset만 사용한다.

`pubg-assets-manifest.json`에:

- item ID
- display name
- official source
- source version/commit
- local curated asset path

를 기록한다.

runtime에서 GitHub raw hotlink에 의존하지 않고 production용 curated local subset을 관리한다.

---

# 11. API Contract

FastAPI의 Pydantic schema가 product REST API의 Source of Truth다.

```text
Pydantic
  ↓
OpenAPI
  ↓
openapi-typescript
  ↓
generated TypeScript
  ↓
openapi-fetch
  ↓
TanStack Query
```

- frontend가 API response interface를 수동 중복 정의하는 것을 금지한다.
- component에서 raw `fetch()` 금지
- API access는 `src/api/` boundary를 통해서만 한다.
- CI에서 generated contract drift가 있으면 실패한다.
- breaking API 변경은 ADR 또는 versioned endpoint가 필요하다.

---

# 12. Frontend Architecture Contract

Next.js App Router를 사용한다.

## 12.1 역할

- Server Component: layout, static shell, server-side session check 등 필요한 범위
- Client Component: interactive analytics, Motion, TanStack Query, 사용자 interaction
- product analytics data는 임의의 Next fetch cache 전략을 여러 개 만들지 않는다.
- browser server-state는 TanStack Query를 표준으로 사용한다.

## 12.2 Import Boundaries

Astryx 직접 import:
- `src/ui/` 내부만 기본 허용

Motion 직접 import:
- `src/motion/` 내부만 기본 허용

기능 component는 project wrapper/token을 우선한다.

ESLint `no-restricted-imports`로 강제 가능한 부분을 자동화한다.

---

# 13. UI/UX Contract

## 13.1 두 개의 UX Layer

### Primary Experience

- 적은 핵심 정보
- 큰 official PUBG visual anchor
- interaction 중심
- responsive motion
- 일반 사용자가 즉시 이해

### Detailed Statistics Layer

- 높은 정보 밀도
- compact table/chart
- 빠른 스캔
- sample/window/provenance
- 선수/고급 사용자에게 적합

한 화면에 모든 통계를 기본적으로 밀어 넣지 않는다.

## 13.2 Anti-Generic Tests

모든 주요 화면은 다음 검사를 적용한다.

### Subject Substitution Test

`M416 / 파츠 / 킬`을 `Revenue / Campaign / Customers`로 바꿔도 화면이 자연스럽다면 FAIL 후보.

### Logo Removal Test

브랜드를 가려도 총기/경기/장비 분석 제품처럼 보여야 한다.

### Card Necessity Test

border/background를 제거하면 의미 구조가 무너지는지 확인. 아니면 container 제거 후보.

### Copy Necessity Test

문장을 삭제했을 때 사용자가 기능을 이해할 수 있으면 삭제 후보.

### Icon Necessity Test

아이콘이 없어도 행동 의미가 명확하면 장식용 아이콘 사용 금지.

### Decoration Necessity Test

다른 SaaS로 옮겨도 그대로 통하는 gradient/blob/random line/번호 장식은 제거 후보.

### Blur/Hierarchy Test

축소/blur 상태에서도 중요한 정보가 먼저 인지돼야 한다.

---

# 14. UX Copy Contract

허용 copy는 기본적으로 네 범주다.

1. Data Label
2. Action
3. State
4. Methodology/Definition

금지 경향:

- “당신의 플레이를 한 단계 업그레이드”
- “새로운 인사이트를 발견”
- “Powerful Insights”
- “At a glance”
- “Explore”
- “Discover”
- “Get started”
- “Oops!”
- 기능을 화면 아래에서 다시 설명하는 홍보성 subtitle

Action label은 결과를 구체적으로 표현한다.

예:

- 전적 조회
- 경기 상세 보기
- 비교에 추가
- 다시 수집

오류 메시지는 문제와 복구 방법을 명확하게 표현하되 account enumeration을 유발하지 않는다.

---

# 15. Motion System Contract

Animation은 optional polish가 아니라 architecture 일부다.

허용하는 motion category:

1. Selection Motion
2. Spatial Continuity
3. Data Transition
4. Expansion
5. Navigation Continuity
6. Progress
7. Feedback

## 15.1 CSS vs Motion

CSS:
- hover
- focus
- color
- opacity
- 간단한 short transition

Motion:
- shared/layout transition
- weapon-to-weapon continuity
- selection movement
- meaningful data transition
- complex expansion
- 필요한 scroll-linked interaction

## 15.2 금지

- 모든 section fade-up
- 모든 card hover lift
- page-load 전체 숫자 count-up
- 의미 없는 parallax
- scroll reveal 남발
- random scale(1.02)
- 가짜 진행률
- 실제 상태와 무관한 animation

## 15.3 Reduced Motion

전역 Motion configuration과 CSS 모두 `prefers-reduced-motion`을 존중한다.

Reduced motion에서:
- long spatial transform 제거
- parallax 제거
- data count interpolation 즉시 전환
- 기능/정보 손실 없음

---

# 16. Responsive Contract

Canonical viewport:

- 390px mobile
- 1024px tablet
- 1440px desktop

Desktop 화면을 단순 축소하지 않는다.

예:

Desktop:
```text
weapon visual | primary metrics
```

Mobile:
```text
weapon visual
↓
primary metric
↓
interaction rail
↓
detail
```

Dark와 Light는 모두 독립적으로 품질 검증한다.

---

# 17. State Matrix

모든 핵심 화면/컴포넌트는 적용 가능한 다음 state를 구현 전에 정의한다.

- Initial
- Loading
- Cached + Refreshing
- Partial
- Empty
- Sparse
- Normal
- Dense
- Error
- Stale
- Unknown Item
- Long Name
- Authenticated
- Unauthenticated
- Unauthorized

Storybook은 edge state isolation 및 visual state catalogue에 사용한다.

---

# 18. Loading / Async UX

전체 페이지가 32 Telemetry 완료까지 skeleton으로 잠기면 안 된다.

가능한 경우:

```text
기본 전적       READY
최근 경기       READY
총기 분석       18 / 32
파츠 분석       18 / 32
```

처럼 incremental progress를 표현한다.

실제 진행률을 알 수 없으면 fake percentage를 만들지 않는다.

기존 cached 데이터가 있으면 이를 유지한 상태로 background refresh 한다.

---

# 19. Local → OCI Environment Strategy

## 19.1 목표

Local과 production은 **동일한 application code, 동일한 DB major, 동일한 Redis major, 동일한 migration, 동일한 container build**를 사용한다.

환경에 따라 바뀌는 것은:

- hostname
- port binding
- secret
- mail provider
- OAuth callback URL
- TLS
- logging verbosity
- volume/bind strategy
- restart/resource policy

뿐이다.

## 19.2 환경 4단계

### A. Fast Local Development

목적: 빠른 HMR과 개발 속도

- Next.js: host `pnpm dev`
- FastAPI: host `uv run ...`
- PostgreSQL: Docker
- Redis: Docker
- Mailpit: Docker
- RQ worker: host 또는 Docker
- Apache: 생략 가능

Next.js 공식 권장에 따라 Windows/macOS에서 일상 개발은 application server를 host에서 실행할 수 있다.

### B. Local Parity Mode

목적: production topology 사전 검증

- production Dockerfile 사용
- Next standalone container
- FastAPI container
- RQ worker container
- PostgreSQL/Redis 동일 version
- local Apache container 또는 production Apache config-compatible proxy
- healthcheck
- migration
- auth proxy/header behavior
- production-like build

### C. CI

- deterministic fixture
- ephemeral PostgreSQL/Redis
- no real PUBG dependency for core gate
- no real email
- no real social provider requirement
- production build
- test matrix

### D. Production (OCI)

- Apache2 host :80/:443
- Next.js container bound loopback only
- FastAPI container bound loopback only
- PostgreSQL/Redis host port 공개 금지
- RQ worker private network
- Resend
- real OAuth credentials
- Certbot TLS

## 19.3 Compose

- `compose.yaml`: 공통 service topology
- `compose.local.yaml`: local-only ports/watch/mailpit
- `compose.parity.yaml`: production image/Apache parity
- `compose.production.yaml`: restart/resource/log/volume/production overrides

Docker Compose `service_healthy`를 사용한다.

PostgreSQL: `pg_isready`  
Redis: authenticated ping  
FastAPI: `/health/live`, `/health/ready`  
Next: application health endpoint

## 19.4 Cross-platform

필수 개발 명령은 bash-only script에 의존하지 않는다.

Windows/Linux/macOS에서 공통 사용 가능한:

```text
python tools/projectctl.py ...
```

를 표준 command entrypoint로 한다.

---

# 20. Local Authentication Parity

## 20.1 Email

Local:
- Mailpit
- SMTP는 Docker 내부 또는 localhost만
- 실제 사용자에게 메일 발송하지 않음
- verification/reset/delete email을 E2E 검증 가능

Production:
- Resend

두 환경은 동일 `MailProvider` interface를 사용한다.

## 20.2 OAuth

Local callback:
```text
http://localhost:<WEB_PORT>/api/auth/callback/<provider>
```

Production callback:
```text
https://<domain>/api/auth/callback/<provider>
```

callback URL은 provider console에 각각 등록한다.

CI는 real Google/Discord/Kakao에 의존하지 않는다.

Provider integration은:
- config test
- mock/fixture flow
- production 전 1회 live smoke

로 분리한다.

## 20.3 Turnstile

Local/CI:
- Cloudflare official test key 또는 explicit test adapter

Production:
- real Turnstile key

Production에서 test bypass가 켜지면 startup/build gate를 실패시킨다.

---

# 21. Environment/Secret Contract

Tracked:

- `.env.example`
- environment variable 이름과 설명

Untracked:

- `.env.local`
- production secret
- OAuth secret
- API key
- DB password
- Redis password
- Better Auth secret
- JWT/private secret
- Resend key
- Turnstile secret

Production runtime secret은 repo에 저장하지 않는다.

서버 secret file 사용 시:
- `/etc/pubg-insight/...`
- root 또는 service owner
- 최소 파일 권한
- backup/log에 포함 금지

GitHub Actions secret을 runtime application secret DB처럼 사용하지 않는다.

---

# 22. RQ / Redis Contract

## 22.1 RQ

- JSONSerializer 사용
- pickle serializer 금지
- idempotent job
- bounded retry
- explicit timeout
- failed registry
- duplicate ingestion protection

API와 worker는 같은 Python package/image를 사용하고 command만 다르게 실행한다.

## 22.2 Redis

- 외부 port 공개 금지
- project-specific network
- auth/ACL
- key prefix 분리

예:

- `auth:*`
- `cache:*`
- `rq:*`
- `abuse:*`

다른 서버 서비스와 Redis namespace를 공유하지 않는다.

---

# 23. PostgreSQL Contract

- local/production 동일 major/minor baseline
- Better Auth: `auth` schema
- FastAPI/Alembic: `app` schema
- migration owner 혼합 금지
- schema validation
- destructive migration은 명시적 Release Gate 필요
- N+1 방지
- index는 실제 query/EXPLAIN 근거로 추가
- 동일 match 중복 ingestion 금지

Better Auth CLI는 pinned local package를 사용한다.

금지:
```text
npx auth@latest migrate
```

허용:
```text
pnpm exec auth migrate
```

---

# 24. Backup / Restore

Production PostgreSQL:

- 자동 `pg_dump`
- private OCI Object Storage bucket
- Always Free quota 우선
- retention policy로 quota 초과 방지
- backup 성공 여부 log
- 정기 restore smoke test
- restore test는 production DB에 덮어쓰지 않고 disposable DB/container에서 수행

Backup 파일에 secret을 포함하지 않는다.

Release 직전 destructive migration이 있으면 fresh backup과 restore verification이 필수다.

---

# 25. Apache2 / Network Contract

Production 외부 공개:

- 80
- 443
- SSH(가능하면 source 제한)
- Minecraft 등 기존 서비스가 별도 필요로 하는 port

PUBG Insight 내부:

- Next.js: loopback host bind
- FastAPI: loopback host bind
- PostgreSQL: Docker internal
- Redis: Docker internal
- RQ: Docker internal

Apache routing:

```text
/api/auth/* → Next.js
/api/v1/*   → FastAPI
/*          → Next.js
```

Apache는 client IP header를 sanitize/overwrite한다.

Next.js public port 또는 FastAPI public port를 OCI NSG/Security List에서 직접 노출하지 않는다.

---

# 26. Existing Services Coexistence

OCI에 기존:

- Apache2
- Node
- WebSocket
- Minecraft Java server
- 기타 웹 서비스

가 병렬 동작할 수 있다.

조건:

- port collision 없음
- dedicated VirtualHost
- project Docker network/volume 이름 분리
- resource budget 분리
- existing Apache config regression 검증
- existing user service를 reset/clean하지 않음

Production 전 1회 Capacity Gate:

- idle CPU
- peak CPU
- available RAM
- disk
- network
- 기존 Java/Minecraft memory pressure

측정 후 RQ worker concurrency와 container resource budget을 정한다.

이는 architecture 변경이 아니라 deployment parameter 결정이다.

---

# 27. Toolchain Reproducibility

- Node LTS 고정
- `.node-version`
- Python 고정
- `.python-version`
- `pnpm-lock.yaml`
- `uv.lock`
- CI frozen lock
- Docker production build
- no mutable `latest`
- no unreviewed canary/pre-release

CI:

```text
pnpm install --frozen-lockfile
uv sync --locked
```

dependency가 코드 구현 중 암묵적으로 바뀌면 실패한다.

---

# 28. Agent Skill / Guideline Provenance

외부 Skill/Guideline은 항상 다음을 기록한다.

- name
- repository/source
- reviewed commit SHA/version
- review date
- purpose

Mutable `main`을 매 실행마다 실시간 기준으로 사용하지 않는다.

Skill은 architecture Source of Truth보다 우선하지 않는다.

특정 MCP/Skill이 없어도 모든 필수 작업은 shell/repository/test/browser 기반으로 완료 가능해야 한다.

---

# 29. Task Contract

각 작업 시작 전 `.agent/task.yaml`을 Orchestrator가 만든다.

예:

```yaml
task_id: FR-03-weapon-analysis
title: Weapon analysis
baseline_commit: abc123

type: cross-cutting

goal:
  - 총기 실사용 기반 사용률 및 성과 분석

allowed_paths:
  - backend/src/pubg_insight/telemetry/**
  - backend/src/pubg_insight/analytics/**
  - backend/tests/**
  - apps/web/src/features/weapons/**
  - apps/web/src/api/**

allow_architecture_change: false
allow_dependency_change: false
allow_database_reset: false
allow_visual_golden_update: false

required_docs:
  - docs/DATA_DEFINITIONS.md
  - docs/API_CONTRACT.md
  - docs/design/UI_UX_SYSTEM.md
  - docs/quality/QUALITY_GATES.md

acceptance:
  - canonical weapon formula 사용
  - backend tests GREEN
  - OpenAPI contract verified
  - affected visual routes verified
```

Implementation worker는 `.agent/task.yaml`을 read-only contract로 취급한다.

---

# 30. Universal Task Lifecycle

## Stage A — Preflight

코드 수정 전 MUST:

- actual checkout 확인
- current branch 확인
- `git status`
- `git log` 최근 상태
- existing dirty files 파악
- task.yaml 읽기
- required docs 읽기
- relevant implementation 읽기
- relevant tests 읽기
- fresh baseline 실행
- allowed/forbidden paths 확인

## Stage B — Problem Definition

- 해결할 단 하나의 task를 문장으로 정의
- 현재 실제 실패 증거 확인
- 기존 abstraction 재사용 가능 여부 확인
- architecture/data/UI contract 영향 확인
- dependency 필요 여부 확인

## Stage C — Implementation

- bounded change
- unrelated refactor 금지
- 허용 path 외 변경 금지
- raw visual token 임의 추가 금지
- raw API interface 임의 추가 금지
- verifier 약화 금지

## Stage D — Verification

적용 가능한 gate 실행:

- format
- lint
- typecheck
- unit
- integration
- contract
- build
- E2E
- visual
- accessibility
- security
- runtime
- console/network
- local parity

## Stage E — Handoff / Acceptance

- fresh evidence
- changed files
- tests
- remaining issue
- exact next step
- no hidden workaround

Orchestrator가 evidence를 검토하기 전에는 merge-ready라고 주장할 수 있으나 최종 accepted DONE으로 보지 않는다.

---

# 31. `projectctl.py`

`tools/projectctl.py`는 LLM orchestrator가 아니다.

역할:

```text
doctor
preflight
verify
verify-ui
verify-auth
verify-backend
verify-contract
verify-parity
visual
security
handoff
release-check
```

금지 기능:

- agent spawning
- model routing
- custom prompt engine
- task DB
- 독자 CI platform

목적은 사람이/모델이 테스트 명령을 매번 기억하지 않게 하는 것이다.

---

# 32. Test Layers

## Unit
offline

## Contract
offline fixture

## Backend Integration
local PostgreSQL/Redis

## Frontend Component
Vitest/Storybook fixture

## E2E
deterministic fixture backend

## Visual
pinned browser/container + deterministic fixture

## Accessibility
axe + keyboard/manual critical flow

## Live PUBG
manual/scheduled diagnostic only  
PR gate로 사용하지 않음

## Live OAuth
provider별 release smoke only  
일상 PR gate로 사용하지 않음

---

# 33. Visual Golden Governance

Golden screenshot은 **pinned Playwright environment**에서만 생성한다.

Implementation agent:

- visual failure 해결 목적으로 snapshot update 금지
- `--update-snapshots` 임의 실행 금지

Golden update:

1. intentional design change 확인
2. fresh screenshot
3. orchestrator visual review
4. explicit approval
5. baseline update

주요 화면 acceptance:

- 390 dark
- 390 light
- 1024 dark
- 1024 light
- 1440 dark
- 1440 light

Animation 중간 frame을 pixel golden으로 잡지 않는다.

Visual regression:
- deterministic/reduced motion
- final state

Motion behavior:
- 실제 motion enabled
- interaction outcome test

---

# 34. Frontend Static Quality

ESLint:
- architecture/import rules
- restricted direct Astryx/Motion imports
- forbidden raw fetch 위치

Stylelint:
- raw arbitrary color
- forbidden radius
- forbidden shadow
- token bypass

Prettier:
- formatting only

TypeScript:
- strict type gate

정적 도구는 design judgment를 대체하지 않고 저수준 drift만 막는다.

---

# 35. Anti-Generic Automated Guard

CI에서 가능한 범위:

- 금지된 icon package
- 비공식 PUBG asset host
- arbitrary new color
- arbitrary radius
- arbitrary shadow
- known generic AI marketing copy
- placeholder text
- unauthorized dependency

자동화되지 않는 판단은 Orchestrator visual/copy review에서 처리한다.

---

# 36. Accessibility Gate

- semantic HTML
- keyboard navigation
- visible focus
- icon-only accessible label
- status를 color만으로 표현 금지
- contrast
- 200% zoom
- touch target
- reduced motion
- no hover-only functionality
- screen-reader relevant state
- auth form label/autocomplete
- password manager/autofill 지원

Automated axe는 floor이며 수동 검증을 대체하지 않는다.

---

# 37. Performance Gate

## Web UX

목표 Core Web Vitals:

- LCP ≤ 2.5s
- INP ≤ 200ms
- CLS ≤ 0.1

초기에는 synthetic proxy gate를 사용하고 실제 traffic이 생긴 후 field p75를 사용한다.

Motion은 INP를 악화시키거나 layout shift를 만들어서는 안 된다.

## API

Canonical performance target은 `QUALITY_GATES.md`에서 하나만 관리한다.

PRD/NFR에 서로 다른 숫자가 있으면 Phase 0 Spec Reconciliation에서 한 번 통일하고 이후 구현자가 임의 변경하지 않는다.

## Telemetry

- user request에서 32 telemetry 직렬 대기 금지
- async RQ ingestion
- cached/partial UI
- bounded HTTP concurrency
- bounded worker count

---

# 38. Security Gate

필수:

- API key server-only
- no client secret exposure
- telemetry host allowlist
- redirect destination revalidation
- nickname/platform validation
- auth rate limiting
- Turnstile risk challenge
- Redis/Postgres private
- CSP
- security headers
- trusted proxy boundary
- session/JWT validation
- dependency scan
- secret scan
- backup/restore
- structured audit log
- admin 2FA
- account enumeration tests
- OAuth linking tests
- account deletion tests

GitHub Actions:
- full SHA pin
- least permissions
- untrusted PR secret exposure 금지

Trivy:
- dependency/image/misconfiguration/secret

---

# 39. CSP / Header Policy

Production에서 project-specific CSP를 적용한다.

기본 방향:

- `default-src 'self'`
- `object-src 'none'`
- `base-uri 'self'`
- `frame-ancestors 'none'`
- 필요한 `connect-src`
- 필요한 `img-src`
- 필요한 font/style/script 범위

Strict nonce CSP가 Next static optimization과 rendering model을 불필요하게 깨뜨리면 기본 선택으로 강제하지 않는다.

Dev CSP는 HMR을 위해 production보다 완화될 수 있다. Production config와 섞이지 않아야 한다.

---

# 40. Observability

최소 structured log fields:

- timestamp
- environment
- request_id
- job_id
- auth_subject(민감하지 않은 opaque id)
- match_id
- endpoint
- upstream_status
- duration_ms
- cache_hit
- retry_count
- parser_version
- error_code

금지:

- password
- raw auth token
- OAuth token
- Better Auth secret
- PUBG API key
- full sensitive payload

사용자 문제 진단은 모델 추측보다 log/evidence를 우선한다.

---

# 41. Release / Rollback

Artifact/image는 Git SHA를 version으로 사용한다.

Release:

1. frozen dependency 확인
2. full tests
3. security scan
4. production build
5. backup 필요성 판단
6. migration check
7. deploy
8. health/readiness
9. smoke
10. auth smoke
11. main product smoke

실패:

- traffic 확대 중단
- previous Git-SHA artifact/image로 rollback
- DB migration 호환성 확인
- fresh health check

DB migration은 가능한 additive/backward-compatible 순서를 우선한다.

---

# 42. OCI Deployment Gate

OCI 배포 전 MUST:

- current server port inventory
- Apache VirtualHost backup
- OCI NSG/Security List 확인
- CPU/RAM/disk/network capacity 확인
- Docker project namespace 확정
- production secret 준비
- DNS
- OAuth production callback
- Resend domain verification
- Turnstile production key
- DB backup destination
- local parity GREEN
- production image GREEN
- rollback target 존재

Apache/Caddy 교체를 하지 않는다. 기존 Apache2를 재사용한다.

---

# 43. User Intervention Boundary

사용자만 필요한 작업:

- PUBG Developer API key 발급
- Google/Discord/Kakao developer console credential/redirect 등록
- Resend/Turnstile account 초기 credential
- DNS/도메인 권한
- OCI/root 권한
- GitHub secret 초기 등록
- quota 소진 시 다음 implementation agent 실행
- major visual milestone에서 필요 시 montage 전달

사용자에게 요구하지 않는 것:

- 매번 테스트 명령 결정
- agent별 prompt 새로 작성
- architecture 반복 설명
- API type 수동 동기화
- viewport별 screenshot 수동 생성
- handoff 수동 작성
- dependency 선택
- deploy command 암기

---

# 44. Agent Switch Protocol

Quota 소진 시:

1. 현재 worker는 코드 덮어쓰기를 중단
2. 실제 `git status` 기록
3. fresh test evidence 기록
4. `.agent/handoff.md` 갱신
5. uncommitted 변경 설명
6. exact next step 기록
7. 새 worker 실행

새 worker:

1. `AGENTS.md`
2. `task.yaml`
3. required docs
4. `git status`
5. `git log`
6. current diff
7. source/tests
8. fresh baseline
9. handoff

순서로 읽는다.

이전 worker가 말한 “DONE”을 그대로 수용하지 않는다.

---

# 45. Handoff Format

```text
STATUS
DONE / PARTIAL / BLOCKED

TASK
...

BASELINE
commit:
branch:

CHANGED FILES
...

IMPLEMENTED
...

NOT IMPLEMENTED
...

TESTS RUN
command:
result:

VISUAL QA
viewport:
theme:
result:

AUTH/SECURITY QA
...

KNOWN ISSUES
...

CURRENT HYPOTHESIS
...

NEXT EXACT STEP
...

FILES NOT TO TOUCH
...

FRESH EVIDENCE
...
```

---

# 46. Branch Policy

Branch는 agent가 아니라 task를 기준으로 한다.

좋음:
```text
feature/weapon-analysis
feature/auth-account-management
fix/telemetry-attachment-state
```

금지:
```text
gemini-work
glm-work
codex-work
```

Quota가 바뀌어도 같은 task branch를 이어간다.

---

# 47. Task Gate Matrix

| Task Type | Backend | FE Unit | Contract | E2E | Visual | Security |
|---|---:|---:|---:|---:|---:|---:|
| backend-only | ✓ | - | relevant | relevant | - | relevant |
| data-formula | ✓ | relevant | ✓ | ✓ | - | relevant |
| UI-only | - | ✓ | relevant | ✓ | ✓ | a11y |
| auth | relevant | ✓ | ✓ | ✓ | ✓ | ✓ |
| cross-cutting | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| infra | smoke | build | - | deploy smoke | - | ✓ |

---

# 48. Definition of Done

## 모든 Task

- Requirement satisfied
- Implementation complete
- Applicable tests GREEN
- Regression GREEN
- Build GREEN
- Runtime verification
- No unauthorized dependency/architecture change
- Fresh evidence
- Handoff current

## UI 포함

추가:

- 390/1024/1440
- Dark/Light
- responsive
- motion behavior
- reduced motion
- copy review
- anti-generic audit
- accessibility
- state matrix
- no clipping/overflow
- official asset integrity
- fresh screenshot
- orchestrator/human visual review

## Auth 포함

추가:

- signup
- verification
- signin
- invalid signin
- enumeration behavior
- rate limit
- password reset
- session revoke
- social account linking
- unlink guard
- 2FA
- account deletion
- admin restriction
- proxy/origin behavior
- local mail
- production config validation

하나라도 필요한 Gate가 빠지면 `PARTIAL`.

---

# 49. Exception Protocol

예상하지 못한 문제 발생 시 새로운 임시 workflow를 만들지 않는다.

```text
STOP
 ↓
Fresh Evidence
 ↓
Invariant/Contract 영향 확인
 ↓
A. 기존 contract 안에서 해결
B. Architecture/Data/UI contract 영향 → ADR
C. 외부 blocker → BLOCKED handoff
D. Security incident → Security Incident Protocol
```

---

# 50. Security Incident Protocol

대상:

- secret 노출
- auth bypass
- session/JWT 문제
- public DB/Redis 노출
- dependency Critical vulnerability
- data corruption
- unauthorized access
- supply-chain compromise 의심

순서:

1. 추가 deploy 중지
2. 증거/log 보존
3. 영향 범위 판단
4. secret rotation/session revoke 등 containment
5. 취약 endpoint 제한/비활성 가능
6. known-good release rollback 필요성 판단
7. patch
8. security tests
9. regression
10. production re-enable
11. incident note/ADR

보안 bypass를 “임시 fix”로 허용하지 않는다.

---

# 51. Upstream/External Failure Protocol

## PUBG API/Telemetry

- cached/stale data 표시 가능
- partial result
- upstream error 명확히 분리
- existing data 삭제 금지
- 429 reset/rate-limit header 존중

## Social Provider

- 해당 provider unavailable 안내
- 다른 인증수단 유지
- 계정 자동 생성/병합 workaround 금지

## Resend

- unverified 상태 유지
- retry
- false-success 금지

## Turnstile

- 정상 established session flow는 불필요하게 차단하지 않음
- signup/reset/high-risk login 정책은 security config에 따라 fail-safe 처리
- production에서 challenge bypass 금지

## HIBP

- local compromised-password blocklist 유지
- HIBP availability 문제는 log
- password raw/hash 전체 외부 전송 금지

---

# 52. Test Flake Protocol

Test가 flaky하면:

금지:
- retry count를 무작정 늘려 GREEN 처리
- assertion 약화
- test skip
- golden update

허용 순서:

1. 재현
2. deterministic source 확인
3. clock/network/animation/randomness 격리
4. root cause 수정
5. 동일 환경 반복 GREEN
6. evidence 기록

Playwright 1.63의 test lock 같은 기능은 진짜 shared resource가 있을 때만 사용한다.

---

# 53. Dependency Maintenance Protocol

정상 기능 구현 중 dependency upgrade 금지.

Maintenance Task에서:

1. changelog/security advisory
2. peer compatibility
3. migration
4. lock update
5. build
6. full relevant tests
7. visual if frontend
8. security scan
9. release notes/ADR if meaningful

Critical security patch는 Security Exception Protocol로 우선 처리.

---

# 54. Protocol Modification Policy

Execution Protocol은 승인된 version 단위로 freeze한다. v1.0은 구현 시작 baseline이었고, v1.1은 2026-09-19 user/orchestrator가 승인한 first-production deployment ordering amendment를 포함한 현재 frozen version이다.

구현 중 절차가 부족해 보인다는 이유만으로 worker가 checklist를 추가하지 않는다.

Protocol 자체 변경이 필요한 경우:

- 실제로 기존 Exception Protocol로 처리 불가능
- 보안/법적/외부 mandatory change
- user/orchestrator 승인

조건을 충족해야 하며 `v1.1`처럼 명시적 version bump를 한다.

일반 bug, quota 전환, dependency failure, upstream outage, test flake, visual regression, deployment failure는 이미 본 v1.0에 정의된 경로로 처리한다.

---

# 55. Phase Plan

## Phase 0 — Requirements / Dependency / Environment Freeze

Entry:
- latest PRD available
- protocol approved

Tasks:
- PRD contradiction reconciliation
- exact dependency compatibility
- local port inventory
- environment variable contract
- repository skeleton
- toolchain lock
- Task/Agent infrastructure

Exit:
- `projectctl doctor` GREEN
- dependency baseline GREEN
- Source of Truth docs 존재
- no unresolved P0 spec contradiction

## Phase 1 — Architecture / Data / API Freeze

- DB ownership
- telemetry domain
- metric formulas
- OpenAPI baseline
- auth boundary
- fixture

Exit:
- architecture review
- contract tests skeleton
- fixture replay

## Phase 2 — UI / Motion Foundation

- tokens
- typography
- Astryx boundary
- Motion system
- responsive foundation
- Storybook states
- anti-generic baseline
- first visual golden

Exit:
- production-quality foundation accepted

## Phase 3 — Auth / Account Foundation

- Better Auth
- auth schema
- email/password
- local Mailpit
- session
- Google/Discord
- rate limit
- Turnstile integration
- account linking policy
- 2FA
- admin baseline

Exit:
- auth E2E/security GREEN

## Phase 4 — PUBG Data Foundation

- PUBG client
- rate limit
- match/telemetry normalizer
- RQ
- parser
- data storage

Exit:
- deterministic fixture pipeline GREEN

## Phase 5 — First Production Vertical Slice

```text
Player Search
→ Match
→ Weapon
→ Attachment
→ Visual UI
```

한 흐름을 실제 production quality로 끝낸다.

Exit:
- end-to-end functional
- visual/motion accepted
- no generic placeholder UI

## Phase 6 — Core Feature Expansion

- remaining weapon/attachment analysis
- account persistence features
- favorites/history
- error/partial states

## Phase 7 — Detailed Statistics Layer

- dense table/chart
- sample/provenance
- advanced comparison

## Phase 8 — Responsive / Motion / A11y Hardening

- all canonical viewport/theme
- reduced motion
- keyboard
- Web Vitals

## Phase 9 — Security / Performance / Operations Hardening

- security tests
- abuse defense
- backup/restore
- observability
- local parity
- capacity
- rollback

## Phase 10 — OCI Production Deployment

- Apache
- TLS
- DNS
- production OAuth
- Resend
- Turnstile
- backup
- smoke

### Phase 10 first-production bootstrap exception (v1.1)

이 예외는 **PUBG Insight authoritative production PostgreSQL state가 아직 존재하지 않는 최초 production deployment에만** 적용한다.

- 기존 production PostgreSQL container/volume이 존재하면 기존 backup-before-migration 순서를 그대로 사용한다.
- 최초 배포에서 보호할 기존 authoritative state가 존재하지 않으면 이를 `ABSENT`로 evidence에 기록하며, 존재하지 않는 production backup을 fabricated prerequisite로 만들지 않는다.
- P10-07의 final SHA build/scan/transfer/Compose render까지는 진행할 수 있다.
- 이후 private PostgreSQL/Redis dependency만 시작하고, accepted Better Auth/app forward migrations를 적용한다. 이 시점에는 web/API/worker를 public-ready 상태로 확장하지 않는다.
- migration 직후 즉시 P10-06으로 돌아가 최초 authoritative PostgreSQL backup → OCI upload/remote verification → isolated restore → active-state preservation proof를 완료한다.
- P10-06이 GREEN이 되기 전에는 web/API/worker startup, public product smoke, provider smoke, traffic expansion을 진행하지 않는다.
- 다른 서비스 DB를 대체 source로 사용하거나 임의 schema를 fabricated backup용으로 만들거나 destructive reset/downgrade를 수행하는 것은 금지한다.
- 이 exception은 최초 production bootstrap 완료 후 소멸한다. 이후 모든 state-changing production deployment는 기존 backup-before-migration 규칙을 따른다.

## Phase 11 — Final Acceptance

- PRD acceptance
- full E2E
- visual suite
- security
- restore/rollback proof
- documentation/handoff

---

# 56. 구현 시작 승인 조건

실제 기능 코딩은 다음이 완료된 뒤 시작한다.

- 승인된 current Execution Protocol version 적용
- latest PRD 반영
- PRODUCT.md 생성
- Architecture/Data/UI/Motion contract skeleton 생성
- Dependency compatibility gate
- Local fast + parity environment skeleton
- `.agent/task.yaml`
- `projectctl.py` 최소 preflight/verify
- fixture strategy

이렇게 하면 구현 시작 이후 새로운 품질 절차를 즉석에서 발명할 가능성을 최소화한다.

---

# 57. 최종 기준

이 프로젝트의 성공은 “기능이 많다”가 아니다.

성공 기준은:

> **적은 핵심 정보를 매우 높은 시각적·상호작용 품질로 제공하고, 원하는 사용자는 별도의 상세 통계 레이어에서 깊은 데이터를 확인할 수 있으며, 데이터 정의·회원 보안·배포·유지보수가 명확하고, 구현 에이전트가 quota 때문에 바뀌어도 제품 품질과 코드 구조가 흔들리지 않는 것.**

기능 범위와 일정이 충돌하면:

1. P2 제거
2. P1 축소
3. 비핵심 화면 축소

순으로 범위를 줄인다.

UI/UX baseline, 핵심 데이터 정확성, 보안 baseline을 깎아서 일정을 맞추지 않는다.

---

# Appendix A — 구현 Worker Quick Rules

1. 실제 checkout부터 읽는다.
2. `task.yaml`을 변경하지 않는다.
3. required docs를 읽는다.
4. fresh baseline 없이 수정하지 않는다.
5. allowed path만 변경한다.
6. architecture/dependency를 임의 변경하지 않는다.
7. generic AI UI를 임시로도 만들지 않는다.
8. UI task는 motion/state/responsive를 동시에 고려한다.
9. verifier를 약화하지 않는다.
10. golden snapshot을 임의 갱신하지 않는다.
11. `projectctl verify` 없이 DONE 금지.
12. fresh evidence를 handoff에 남긴다.

---

# Appendix B — Orchestrator Quick Rules

1. 한 번에 bounded task를 발급한다.
2. Task Contract에 allowed/forbidden scope를 명확히 한다.
3. worker 성능에 따라 품질 기준을 낮추지 않는다.
4. worker가 바뀌면 checkout evidence를 다시 확인한다.
5. UI 결과는 코드보다 screenshot/interaction evidence로 최종 판단한다.
6. architecture change는 ADR 없이는 승인하지 않는다.
7. protocol v1.0에 이미 정의된 Exception 경로를 우선한다.
8. user 개입은 credential/권한/major visual decision 수준으로 제한한다.

---

# Appendix C — Local/Production Parity 핵심

```text
LOCAL FAST
Next(host)
FastAPI(host)
Postgres(Docker)
Redis(Docker)
Mailpit(Docker)

LOCAL PARITY
Apache(local container/proxy)
Next(production container)
FastAPI(production container)
Worker(production container)
Postgres(same version)
Redis(same version)
Mailpit

PRODUCTION OCI
Apache(host)
Next(production container)
FastAPI(production container)
Worker(production container)
Postgres(same version)
Redis(same version)
Resend
Real OAuth
Turnstile
```

Application code는 동일하다.

환경 차이는 adapter/config로만 처리한다.

---

# Appendix D — Research Baseline Notes (2026-09-08)

본 프로토콜 작성 전 다음 최신 공식 자료 범주를 재검토하였다.

- Next.js 16.3 self-hosting/deployment/security/release 자료
- Next.js 16.3.4 stable release
- React 19.2
- TypeScript 6.0 stable release
- Better Auth 1.7.3 changelog, Next.js integration, PostgreSQL, JWT/JWKS, sessions, users/accounts, token encryption, rate limits, 2FA, CAPTCHA, proxy/origin security
- Docker Compose production, merge/override, Watch, health dependencies
- Node 24 LTS lifecycle
- PostgreSQL 18.6
- Redis 8.10.1 security release
- FastAPI/Pydantic/SQLAlchemy/Alembic/RQ current stable release data
- Playwright 1.63
- Storybook 10.5 stable line
- Motion 13.2
- NIST SP 800-63B Rev.4 password guidance
- OWASP Authentication guidance
- Cloudflare Turnstile Free plan
- Resend Free transactional email limits
- Have I Been Pwned Pwned Passwords k-anonymity API
- Mailpit local SMTP/testing documentation
- OCI Always Free Object Storage/Vault/Compute documentation
- GitHub Actions secure-use guidance

이 문서 이후 최신 버전을 자동 추종하지 않는다. 변경은 Dependency/Security Maintenance Protocol에 따른다.
