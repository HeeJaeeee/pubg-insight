# 관리자 화면 정보 구조 개편 계획

상태: 계획만 작성됨(구현 없음). 사용자 요청 2026-11-12: "관리자의 회원 관리에 모든 것이 모여 있어 난잡하다. 가독성, 가시성, 편의성을 높이는 계획을 세워라."

## 1. 현재 문제 (코드로 확인한 사실)

1. 관리자 전용 셸이 없다. `admin/users`, `notices`, `patch-notes`, `maintenance` 네 페이지가 각자 `SiteHeader`/`SiteFooter`를 그리고, 각 Admin 컴포넌트(`UserAdmin`, `NoticeAdmin`, `MaintenanceAdmin`, `PatchNoteAdmin`)가 로그인/관리자/2FA 확인을 복사해서 갖고 있다. 로그인 링크의 `next=` 값도 컴포넌트마다 하드코딩이다.
2. 메뉴가 흩어져 있다. 회원 관리 부제 문장 안에 공지·점검 링크만 있고 패치노트 링크는 없다. `AccountScene`에는 관리자 링크 4개가 따로 놓여 있다.
3. `UserAdmin`이 회원 도구가 아닌 것까지 품고 있다. `PubgUsagePanel`(PUBG API 호출량, 한도 직접 설정 mutation)과 `TrafficPanel`(사이트 트래픽)은 사이트 운영 도구인데 회원 통계와 회원 목록 사이에 끼어 있다.
4. 회원 통계 4칸(전체/관리자/이용 정지/2단계 인증)이 바로 아래 필터 탭(전체/관리자/이용 정지)과 같은 수치를 반복한다.
5. 회원 목록의 필터·정렬·검색·페이지 상태가 URL에 없어 새로고침하거나 뒤로 가면 사라진다.
6. 부제의 "관리자 권한을 받은 회원은 ... 2단계 인증을 켜야 ..." 문장은 ADR 0004가 금지한 설명용 보조 문장이다.

## 2. 확인된 제약

- 점검 모드: `proxy.ts`는 경로가 아니라 "관리자+2FA 세션인가"로 통과시킨다. 새 `/admin/*` 경로는 별도 허용 작업이 필요 없다.
- 관리자 TOTP 규칙(`auth/admin.ts`)은 경로 기반이 아니라 함수(`isAdminActionPermitted`)이고, 실제 권한 검사는 Better Auth와 FastAPI(`require_admin`)가 다시 한다. 새 셸의 게이트는 화면 표시용이고 보안 경계가 아니다.
- `robots.ts`는 `admin` 접두 전체를 막고, `seo.ts`의 `NOINDEX`는 `/admin(/.*)?`를 이미 덮는다. 다만 `UTILITY_COPY`에는 라우트별 제목/설명이 있어서 새 경로마다 항목이 필요하다.
- ADR 0004 "Recurring tells": 제목이나 보이는 필터를 되풀이하는 작은 박스, 컨트롤 설명 문장 금지. `docs/design/P18_UI_UX_CONTRACT.md`에는 관리자 항목이 없다(검색 결과 없음). 구현 전에 ART_DIRECTION과 기존 `admin.module.css` 토큰만 쓰고, 계약 문서에 관리자 영역이 없음을 진행 문서에 한 줄 남긴다.
- 새 의존성 없음. 모든 `t()` 키는 한국어 원문이 키이며 `ko.json`/`en.json` 양쪽에 항목을 추가한다.
- 웹 배포는 사전 승인되어 있지만 api/infra는 사전 질문이 필요하다. 이 계획은 웹만 건드린다.

## 3. 목표 구조

| 메뉴 | 경로 | 내용 |
|---|---|---|
| 개요 | `/admin` | 운영 현황: PUBG API 호출량(`PubgUsagePanel`), 사이트 트래픽(`TrafficPanel`), 점검 상태 한 줄 |
| 회원 | `/admin/users` (기존 북마크 유지) | 탭에 개수를 붙인 필터, 검색, 정렬, 목록, 행 확장 |
| 콘텐츠 | `/admin/notices`, `/admin/patch-notes` | 공지사항, 패치노트 검토. 하위 탭이 아니라 좌측/상단 메뉴의 개별 항목 |
| 점검 | `/admin/maintenance` | 기존 페이지 그대로 |

공통 셸은 `app/[locale]/(armory)/admin/layout.tsx` 하나다. 이 레이아웃이 헤더·푸터, 관리자 메뉴(현재 경로 강조, `aria-current="page"`), 단일 게이트를 맡는다. 데스크톱은 좌측 세로 메뉴, 모바일은 상단 가로 스크롤 메뉴.

## 4. 단계 (각 단계는 따로 배포 가능)

### 1단계: 셸과 메뉴
- 구현 전에 `apps/web/node_modules/next/dist/docs/01-app/01-getting-started/03-layouts-and-pages.md`를 읽고 이 Next 버전의 레이아웃/라우트 그룹 규칙을 확인한다(`apps/web/AGENTS.md` 지시).
- `admin/layout.tsx`와 `AdminShell`(메뉴 + 게이트)을 만든다. 게이트는 세션 확인 중 / 비로그인(`next=`는 현재 경로에서 계산) / 관리자 아님·2FA 없음 세 상태를 한 곳에서 처리한다.
- 네 페이지의 `page.tsx`에서 `SiteHeader`/`SiteFooter`를 빼고, 네 Admin 컴포넌트에서 중복 게이트를 제거한다. 컴포넌트는 `isAdmin`이 참인 상태에서만 렌더되므로 `enabled: isAdmin` 쿼리 옵션은 그대로 두거나 더 단순하게 한다.
- `AccountScene`의 관리자 링크 4개를 "관리자" 링크 1개(`/admin`)로 줄인다.
- `UserAdmin` 부제의 설명 문장과 공지·점검 링크를 삭제한다.
- `V2_ROUTES`에 `admin` 추가, `seo.ts`에 `/admin` 항목(한/영) 추가.
- 영향 테스트: 관리자 라우트 경로 테스트(있다면), `seo` 메타데이터 테스트, `AccountScene` 관련 테스트. 새 키: "개요", "회원", "콘텐츠", "관리자 메뉴" 등.
- 이 단계 끝에서 `/admin`은 임시로 `/admin/users`로 보내거나 빈 개요를 보이지 않고, 2단계가 끝나기 전에는 배포하지 않는다(빈 개요 금지, "생성형 대시보드 플레이스홀더 금지" 규칙).

### 2단계: 운영 패널 이동
- `/admin` 개요 페이지를 만들고 `PubgUsagePanel`, `TrafficPanel`을 `UserAdmin`에서 옮긴다. 점검 상태는 `maintenance` API의 기존 값을 한 줄로 읽어 보여 준다(새 API 없음).
- `TrafficPanel`은 `enabled: true`로 호출하므로 반드시 셸 게이트 안에서만 렌더되게 하거나 `enabled: isAdmin`으로 바꾼다.
- 영향 테스트: `usageFigures`, `trafficFigures`(순수 export, 변경 없음). 패널 렌더 테스트가 있으면 위치만 조정.
- 이 단계부터 1+2단계를 함께 배포한다.

### 3단계: 회원 화면 정리
- 통계 `dl`을 없애고 개수를 탭에 붙인다: 전체 12 / 관리자 2 / 이용 정지 0. 2단계 인증 사용 수는 탭 옆 텍스트 한 줄 또는 `2단계 인증` 필터 탭으로 흡수한다(구현 시 택일, 개수 계산 `loadCounts`는 재사용).
- 필터, 검색어, 정렬, 페이지를 URL 쿼리(`?filter=&q=&sort=&page=`)에 담아 새로고침과 뒤로 가기가 유지되게 한다. `UserAdmin`은 이미 클라이언트 컴포넌트이므로 `useSearchParams`를 사용한다.
- 행 배지("관리자", "이용 정지", "2단계 인증", "이메일 미인증", "내 계정")는 행마다 다른 데이터를 전달하므로 ADR 0004 허용 범위(데이터를 담은 작은 박스)다. 단 "이용 정지" 필터를 보는 중에는 모든 행에 "이용 정지"가 반복되므로 그 경우 배지 대신 정지 기한만 표시하는 것을 검토한다.
- 영향 테스트: 개수 표시와 URL 상태 동기화(순수 함수로 분리해서 테스트). 새 키는 필터 개수 라벨 정도.

## 5. 하지 않는 것
- 새 백엔드 API, 마이그레이션, 의존성 추가 없음.
- 회원 행 확장 패널(권한/정지/기기/삭제)의 동작 변경 없음.
- 공지/패치노트/점검 화면 내부 개편은 이 계획 범위 밖.

## 6. 위험과 검증
- 게이트 중복 제거 시 비로그인/비관리자/2FA 없음 세 상태가 모두 기존과 같은 문구와 `next=` 값을 보이는지 단계 1에서 브라우저로 확인한다.
- 점검 모드가 켜진 상태에서 관리자가 `/admin`과 `/admin/users`에 들어가는지 확인한다(기존 `isMaintenanceAdmin` 경로 그대로).
- 기존 `/admin/users`, `/admin/notices`, `/admin/patch-notes`, `/admin/maintenance` 북마크가 그대로 열린다.
- 한/영 양쪽(`/en/admin/...`)에서 메뉴 라벨이 번역된다.
- 각 단계 완료 전 `projectctl` 게이트, 웹 타입체크/린트/vitest, `ko.json`·`en.json` 키 일치를 확인한다.
