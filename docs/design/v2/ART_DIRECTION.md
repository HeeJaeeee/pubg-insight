# PUBG Insight v2 — Art Direction ("Armory")

## Current scope and approved amendments — 2026-11-05

Armory is the current root-routed UI on `main`; the original branch/worktree/draft/dark-only labels below describe its September inception. Keep the original mockups and approval process as historical design evidence. Current release and remaining verification limits are in [CURRENT_STATUS.md](../../CURRENT_STATUS.md); [CHANGELOG.md](../../CHANGELOG.md) records available commits, and `.agent` is the continuation ledger.

- Root routes and optional `/en` replaced `/v2` (`3b970f1`); the old prefixes redirect 307. Presentation remains `src/v2`; lab files now live in `apps/web/src/app/[locale]/lab`.
- Home now uses a manual **three-slide** replay → parts → map-analysis preview (`bacc1ab`, `109a42f`, `fcbe080`, `097c3d0`). The real visible replay may autoplay under the [P18 §3 exception](../P18_UI_UX_CONTRACT.md); the carousel never auto-rotates. Map tiles link to `/maps/{slug}` (`64e0894`). Combat, 2D replay, mastery, ranking, comparison and member flows reserved by original mockups are implemented; see [PRODUCT.md](../../PRODUCT.md).
- Dark remains the default, with an independently tuned white-paper light theme. Browser storage `v2-theme` is unset=dark, and system preference applies only when explicitly chosen (`737a756`, `b916484`, `6b2f728`; P18 §12a–12a-3). Plain heroes, bars and loadout use paper in light; photo/map heroes remain dark islands. The initial “dark only” restriction is superseded by those approved amendments.
- Typography §4 already records the latest decision: Korean NanumSquare Neo, Latin UI Pretendard, Latin display/numerals Barlow; OG retains its independent fonts (ADR 0007).
- First-visit tutorial is a scoped helper-copy exception. The 2026-11-05 user amendment blocks outside-target clicks, supports bold/line breaks and smooth step scroll, and adds Account replay; see [ADR 0006](../../adr/0006-first-visit-player-tour.md) and P18 §12c-2.

### Bounded existing third-party asset provenance exceptions

Official images remain the default under §8 and the product contract. Existing user-directed replacements in `apps/web/src/v2/assets/news-art.generated.json` are explicitly **community-sourced**, not official-source assets:

| Item | Recorded source | Change / local materialization |
|---|---|---|
| Emergency Cover Flare (`Item_Weapon_CoverStructDropHandFlare_C`) | namu.wiki item page and `i.namu.wiki` transparent image | `1e4da12` (2026-11-02); replaces the earlier sand-background official screenshot crop; local 512×512 WebP |
| Crystal and Survivor ranked insignias | pubg.op.gg leaderboard and `s-pubg.op.gg/images/tier/competitive/` | `35778b2` (2026-11-01); replaces the small official screenshot crops with locally stored 512×512 renders |

The manifest retains source/local URLs, source hash and output hash; `tools/import_news_item_art.mjs` records the import logic. There is no runtime hotlink. This bounded record does not approve other community sources, fabricate official provenance, settle a new license determination or permit generated PUBG imagery. The existing approved Kakao platform mark also has its separate public-domain source record in `platform-icons.generated.json`.

## Original track header and design baseline

**Status:** 초안 — 사용자 승인 대기 (Task 1)
**Track:** `redesign/frontend-v2` (P30/P31과 분리된 별도 트랙, ADR 0003)
**Theme:** 다크 단일

이 문서는 "하지 말 것" 목록이 아니라 **무엇을 만들 것인지**를 정의한다. v2 화면은 모두 이 문서를 기준으로 판정하며, 최종 판정은 사용자의 스크린샷 승인이다.

---

## 1. 한 문장 콘셉트

> **조명이 떨어지는 무기고에서, 한 번에 하나의 물체를 들어 올려 살펴본다.**

- 전적 사이트가 "숫자의 벽"이라면, PUBG Insight는 **인게임 무기 검사(Inspect) 화면**이다.
- 화면마다 주인공은 하나다: 휘장, 경기 리본, 무기, 맵 중 하나.
- 숫자는 적게, 크게, 위계 있게 보여준다. 나머지는 인터랙션(선택, 호버, 전환)과 세부 모드(`?view=detail`)로 넘긴다.

## 2. 분위기 레퍼런스 (시각 문법만 차용, 복제 금지)

| 레퍼런스 | 가져올 것 |
|---|---|
| PUBG 로비 / 인벤토리 / 무기 검사 화면 | 거의 검은 강철 배경, 스포트라이트, 따뜻한 오프화이트 텍스트, 노란 선택 표시, 모서리가 잘린(chamfer) 패널 |
| PUBG 킬피드 / HUD | 흑백 아이콘, 얇은 라인, 좁은 대문자 라벨 |
| PUBG 맵 선택 화면 | 맵 아트가 화면 전체의 배경 역할을 하는 구도 |
| 치킨 디너 결과 화면 | 1위의 금색 순간 연출 (1위일 때만) |

## 3. 팔레트 (다크 단일)

| 토큰 | 값 | 용도 |
|---|---|---|
| `--v2-void` | `#060809` | 가장 깊은 배경, 스테이지 바닥 |
| `--v2-canvas` | `#0b0e10` | 페이지 배경 |
| `--v2-steel-1` | `#12161a` | 기본 패널 |
| `--v2-steel-2` | `#191e23` | 떠 있는 패널, 호버 |
| `--v2-steel-3` | `#232a30` | 선택된 패널 배경 |
| `--v2-edge` | `rgb(255 255 255 / 7%)` | 헤어라인 |
| `--v2-edge-strong` | `rgb(255 255 255 / 16%)` | 강조 헤어라인, 베벨 하이라이트 |
| `--v2-ink` | `#eceae4` | 본문, 수치 |
| `--v2-ink-2` | `#a7a9a4` | 보조 텍스트 (canvas 대비 ≥ 7:1) |
| `--v2-ink-3` | `#878b86` | 라벨, 단위 (canvas 대비 ≥ 4.5:1) |
| `--v2-signal` | `#f2c230` | PUBG 노랑. 선택, 주요 행동, 핵심 수치 1개 |
| `--v2-signal-hot` | `#ffd95a` | 호버, 조명 코어 |
| `--v2-signal-ink` | `#14110a` | 노란 면 위의 텍스트 |
| `--v2-win` | `#e7a93c` | 치킨 디너, 1위. 1위일 때만 쓴다 |
| `--v2-top10` | `#c9b98f` | Top 10 순위 (웜 그레이 골드) |
| `--v2-zone` | `#4a8cff` | 블루존 파랑. 대기, 수집 중 상태 |
| `--v2-danger` | `#ef5350` | 레드존. 오류, 사망 |

규칙:
- 채도 있는 색은 **의미가 있을 때만** 쓴다(선택, 1위, 상태). 장식용 채도는 쓰지 않는다.
- 노랑은 한 화면 안에서 "지금 선택된 것"과 "주요 행동 1개"에만 쓴다.
- 그라디언트는 **빛**으로만 쓴다(스포트라이트, 비네트, 바닥 반사). 무지개나 브랜드 그라디언트는 쓰지 않는다.

## 4. 타이포그래피

2026-11-05 사용자 선택으로 나눔스퀘어 네오를 적용한다(ADR 0007).

| 역할 | 폰트 | 규칙 |
|---|---|---|
| 한글 본문/라벨 | **NanumSquare Neo** (NAVER OFL, 자체 호스팅) | 한글 범위만 적용, 공식 정적 Light 300 / Regular 400 / Bold 700 / ExtraBold 800 / Heavy 900 |
| 영문 본문 | **Pretendard** | 기존 영문 유지 |
| 디스플레이 영문 라벨, 큰 수치 | **Barlow Condensed** | 기존 영문·수치 유지 |

- 500 요청은 Regular, 600 요청은 Bold로 표준 폰트 매칭한다. 별도의 Medium/SemiBold 파일을 가정하지 않는다.
- 큰 수치, 플레이어 이름, 무기 이름의 크기·행간·대문자 규칙은 유지하되 실제 모바일 넘침이 확인되는 곳만 조정한다.
- 기존 영문 모양을 위해 Pretendard ss06 설정을 유지한다. Neo에는 ss06이 없어 한글에 영향을 주지 않는다. 공식 원본 WOFF2와 라이선스를 보존한다.
- 전체 한글 파일 다섯 개를 선로딩하지 않고 실제 사용 굵기만 swap 방식으로 로드한다.
- OG 이미지의 별도 TTF 렌더러는 이 화면 폰트 변경의 범위 밖이다.

## 5. 형태, 재질, 조명

### 형태
- **Chamfer(잘린 모서리)**가 시그니처 형태다. 주요 패널은 오른쪽 위 또는 왼쪽 아래 모서리를 8–12px 잘라낸다(`clip-path`).
- 반경: 0 / 2px(입력, 작은 칩) / 6px(모바일 시트)만 쓴다. 둥근 SaaS 카드는 만들지 않는다.
- 카드 안에 카드를 넣지 않는다. 위계는 크기, 밝기, 여백으로 만든다.

### 재질
- **Steel**: 패널 위쪽 1px 하이라이트(`--v2-edge-strong`)와 아래쪽 1px 그림자로 베벨을 만든다.
- **Grain**: 전체 화면에 SVG 노이즈를 3–4% 불투명도로 깔아 디지털 평면감을 없앤다.
- **Grid floor**: 스테이지 바닥에 원근 그리드를 아주 약하게(4–6%) 깐다.
- **Scanline**: 무기 스테이지 안에서만 2–3%로 쓴다.

### 조명 (`Stage` 프리미티브)
- 위에서 떨어지는 따뜻한 스포트라이트: 타원형 radial, 코어 `rgb(255 236 190 / 14%)`.
- 물체 아래의 바닥 반사: 흐린 타원 그림자와 약한 반사광.
- 가장자리 비네트: `--v2-void`로.
- 무기를 바꾸면 **빛이 한 번 스윕**한다(좌→우, 700ms, 1회). 계속 반복하지 않는다.

## 6. 장면별 구도

정보 예산은 "첫 화면에 동시에 보이는 수치"의 최대 개수다.

### 6.1 Home — 로비 (정보 예산: 0)
```
1440
┌──────────────────────────────────────────────────────────────┐
│ PUBG INSIGHT                              로그인 · 회원가입    │
│                                                              │
│  최근 32경기,                         ╲  spotlight  ╱         │
│  실제로 쓴 총과 파츠.                    [  M416 render  ]      │
│                                        ═══ floor reflect ══   │
│  ┌ STEAM ▾ ┬──────────── 닉네임 ────────────┬ 검색 ┐          │
│  └─────────┴──────────────────────────────────┴──────┘          │
│  즐겨찾기 · 최근 검색 (작게)                                   │
│                                                              │
│ ▔▔ ERANGEL ▔▔ MIRAMAR ▔▔ TAEGO ▔▔ VIKENDI ▔▔ DESTON ▔▔ (맵 스트립) │
└──────────────────────────────────────────────────────────────┘
390: 무기 스테이지를 위(40vh), 검색을 아래 중앙에 둔다. 맵 스트립은 가로 스크롤.
```

### 6.2 Identity — 플레이어 (정보 예산: 히어로 1 + 보조 3)
```
┌──────────────────────────────────────────────────────────────┐
│  [ 휘장 insignia ]   WiskyNINJA                     ★ 즐겨찾기 │
│   (조명 받은 큰 휘장)   STEAM · 시즌 34 · 방금 갱신              │
│                                                              │
│   DIAMOND III        2,845 RP          K/D 3.12  TOP10 41%  AVG DMG 402 │
│                                                              │
│  [ 스쿼드 ][ 스쿼드 1인칭 ][ 듀오 ] … (활동 없는 모드는 흐리게)       │
└──────────────────────────────────────────────────────────────┘
```
- 랭크 정보가 없으면 휘장 자리에 **Unranked 휘장을 흐리게** 두고, RP 대신 해당 시즌에 가장 많이 플레이한 모드의 K/D를 히어로로 올린다.
- 모드를 바꾸면 숫자가 롤링되고 휘장이 교차 페이드된다.

### 6.3 Recent Form — 경기 리본 (정보 예산: 리본 1 + 요약 2)
```
 최근 32경기                                 평균 순위 #11 · TOP10 44%
 ▁▃█▂▅▇▁▃▅▂█▆▁▂▃▅▇█▁▃▅▂▁▃▅▇▂▃▅▁▂█   ← 막대 높이 = 순위(1위가 가장 높음)
 ▲ 1위는 금색, TOP10은 웜 골드, 나머지는 steel. 호버하면 맵 썸네일, 킬, 딜량 툴팁. 클릭하면 매치로 이동.
```

### 6.4 Loadout — 시그니처 (정보 예산: 무기 1 + 수치 3–4)
```
┌──────────────────────────────────────────────────────────────┐
│ ▸ LOADOUT                                                    │
│                 ╲        spotlight         ╱                  │
│      [SCOPE]─────┐                                            │
│                  ▼                                            │
│   [MUZZLE]──▶ ━━━━━━━  M416 rich render  ━━━━━  ◀──[STOCK]     │
│                  ▲            ▲                               │
│        [GRIP]────┘       [MAG]┘                               │
│  ═══════════════ floor grid / reflection ═══════════════      │
│                                                              │
│  M416            사용 18/32경기   킬 41   딜량 5,210   평균 #9  │
│ ──────────────────────────────────────────────────────────── │
│ [M416][BERYL][MINI14][SLR][UMP]…  ← 필름 스트립(렌더 썸네일)     │
└──────────────────────────────────────────────────────────────┘
```
- 부착물은 무기 렌더 위의 **실제 슬롯 좌표**에 앵커를 두고, 리더 라인으로 라벨과 연결한다.
- 부착물을 누르면 해당 부착물의 **동시 사용 성과**(장착 경기 수, 장착률, 평균 순위, Top10)가 스테이지 오른쪽 패널로 Flip 전개된다.
- 앵커 좌표가 없는 무기는 스테이지 아래에 슬롯 레일로 대체한다.
- **향후 데이터 자리**: 부위별 피격, 교전 거리, 명중률은 스테이지 오른쪽 "BALLISTICS" 패널 슬롯으로 예약해 둔다(현재는 렌더하지 않음).

### 6.5 Match — 맵 (정보 예산: 순위 1 + 수치 4)
```
┌──────────────────────────────────────────────────────────────┐
│  (배경: 해당 맵 No_Text 아트, 비네트, 20–30% 밝기)                │
│   #1  WINNER WINNER CHICKEN DINNER (1위일 때만 금색)            │
│   ERANGEL · 스쿼드 · 31분                                      │
│   킬 7    딜량 912    생존 31:02    어시스트 2                   │
│                                                              │
│   팀: [나] [팀원] [팀원] [팀원]          사용 무기: [M416][SLR] → Loadout │
│   ─── 매치 리더보드 (세부 모드에서 전체 보기) ───                    │
└──────────────────────────────────────────────────────────────┘
```
- **향후 데이터 자리**: 맵 위의 킬 위치와 동선 레이어, 킬 트리.

### 6.6 세부 모드 (`?view=detail`)
- 같은 페이지, 같은 데이터를 표로 보여준다. 헤더 토글(`장면 ⇄ 세부`)로 전환한다.
- 장면의 수치와 무기 썸네일이 표의 해당 셀로 **모핑**된다(View Transition 공유 요소).
- 조명과 텍스처는 끄고 steel 패널과 헤어라인만 남긴다. 밀도가 우선이다.

## 7. 모션 안무

| 패턴 | 시간 | 이징 | 규칙 |
|---|---|---|---|
| 장면 진입 | 총 ≤ 700ms, stagger 50ms | `power3.out` | 라우트당 1회. 스크롤할 때마다 반복하지 않는다 |
| 숫자 롤 | 500–700ms | `power2.out` | 값이 실제로 바뀔 때, 그리고 최초 1회 |
| 무기 교체 (Flip) | 380–450ms | `power3.inOut` | 썸네일에서 스테이지로, 스테이지 크기는 고정 |
| 빛 스윕 | 700ms | `sine.inOut` | 무기 교체 시 1회 |
| 부착물 전개 | 240–300ms | `power2.out` | 슬롯에서 패널로 Flip |
| 라우트 전환 | 240–320ms | CSS | View Transition, 헤더 고정 |
| 장면⇄세부 모핑 | 320–400ms | CSS | View Transition 공유 요소 |
| 호버 | 120–160ms | ease-out | 밝기와 엣지 강조. 썸네일만 scale 1.04 허용 |

- 반복되는 장식 모션은 쓰지 않는다. 예외는 실제 로딩 상태의 인디케이터뿐이다.
- `prefers-reduced-motion`이면 위치 이동, 롤, 스윕을 제거하고 최종 상태를 즉시 보여준다. 정보와 기능은 동일하다.

## 8. 에셋 규칙

- 출처는 `pubg/api-assets`(커밋 고정)와 이미 검증된 pubg.com 무기 뷰어 렌더(`weapons/rich`, 기존 provenance)만 쓴다.
- pubg.com 키아트와 트레일러 이미지는 쓰지 않는다(§9).
- 모르는 ID를 비슷한 에셋으로 대체하지 않는다. "알 수 없는 무기/파츠"와 흑백 HUD 실루엣을 표시한다.
- 이미지는 원본 비율을 유지한다(`object-fit: contain`).

## 9. 법적 조건 요약 (2026-09-27 확인)

- `pubg/api-assets` README: 저장소 내 모든 것은 PUBG Terms of Use와 Player-created Content 정책에 따라 사용해야 한다.
- PUBG Content Creation Guideline(2024-02-16 시행)의 요점:
  - 팬 사이트는 Game Content에 포함된다.
  - **공식 콘텐츠로 오인될 수 있는 사용은 금지**한다.
  - 공식 콘텐츠를 단순 재게시하는 것은 권장하지 않는다.
  - 유료 구독 뒤에 두는 것은 금지한다.
  - 개인 웹사이트의 광고 수익은 허용한다.
- 결정:
  - PUBG 로고는 헤더에 쓰지 않는다. "PUBG Insight"는 자체 워드마크로만 표기한다.
  - 푸터에 "비공식 팬 서비스, KRAFTON과 무관" 문구를 넣는다.
  - pubg.com 키아트는 쓰지 않는다.
  - `Assets/Logos`와 `Assets/Teams`는 가져오지 않는다.

## 10. 판정 방법

- 각 장면은 `/lab/*`에서 fixture로 먼저 완성한다.
- 1440과 390 스크린샷을 사용자에게 제시하고, 사용자 승인 후에 실제 API를 연결한다.
- 자동 게이트는 typecheck, build, 단위/a11y 테스트, 시각 회귀, 모션 경계, 대비 기준이다.
- "로고를 가려도 PUBG 서비스로 보이는가?"는 사람이 판정한다.
