# 변경 이력과 커밋 전체 색인

검토 기준: **2026-11-05**, `975f151`까지 이 체크아웃에 존재하는 **206개 커밋**. 이번 동기화는 이 기준점 이후의 문서·검사 기대값 메타데이터 정정이며 애플리케이션 릴리스가 아니다. 승인된 dc87060의 Next16.4.1에 맞춰 남아 있던 검사 기대값만 바로잡고 라이브러리·lock·검사 정책은 바꾸지 않았다. 현재 구현·운영 상태는 [CURRENT_STATUS.md](CURRENT_STATUS.md), 문서별 성격은 [DOCUMENTATION_INDEX.md](DOCUMENTATION_INDEX.md)를 따른다.

이력은 `5f00ad6`(2026-10-06 복구 체크아웃)에서 시작한다. 최초 커밋은 당시 운영 릴리스 `952b834`에서 복구한 스냅샷이다. 9월 문서에 기록된 이전 단계·SHA는 이 Git 그래프에 모두 존재하는 것이 아니므로, 아래 목록으로 복구 이전의 전체 원본 Git 이력을 재구성했다고 주장하지 않는다. 날짜가 붙은 과거 결과는 당시 증거이며 현재 재검증을 대신하지 않는다.

## 기능·운영 변화 요약

| 기간 | 반영된 주요 변화 | 대표 커밋 |
|---|---|---|
| 10-06 | 운영 소스로 체크아웃 복구, 수업용 정의서·스프린트 보고서 보관 | `5f00ad6`, `28d7fb1`, `51ff27e`, `6769cc9`, `8e46daf` |
| 10-08 | B1 로고·아이콘, v2를 루트 경로로 전환, 기존 `/v2` 리다이렉트, 비교/저장 비교 연동, Windows 자산 해시·SWC 캐시 원인 규명, 공통 웹 릴리스 스크립트 | `382960d`, `3b970f1`, `f58a3fe`, `ce7aa2e`, `868aee5` |
| 10-09 ~ 10-27 | 오류/문구/장식/글꼴 fallback 정리, SEO·사이트명·canonical/robots 정책, 수업 보고서 갱신 | `eb86181`, `29b8363`, `5909a48`, `11049f8`, `2026ac5`, `8371161` |
| 10-30 | 분석 로딩 게이트·배경·ETA, 리플레이 확대·마커, 홈 리플레이/파츠 시연과 앵커 카드, 포트폴리오 README | `e2eff9a`, `492f88f`, `414f696`, `bacc1ab`, `10501f8`, `a3aa624` |
| 10-31 | 규칙 기반 공식 패치노트 추출·검토·공개 및 관리 화면, 보안 의존성 정비, 패치 배지·이미지, 공간 파서 v3와 재배치/사망/시간축 보정 | `7205b2e`, `d7bce49`, `d371351`, `e83bcec`, `dc87060`, `7d6b9c8`, `38f1e95`, `01d413e`, `c1b7070` |
| 11-01 | 무기별 패치노트, 홈 시연 도구·전환, 맵 착지/사망 분포·무기 통계, 로딩·지도 조작, 보호 플레이어 403, 회원 경기 자동 보관·무기 패치 알림·랭크 이력과 타이머 | `eb0cbf2`, `109a42f`, `64e0894`, `90b52ff`, `097345b`, `af90a8c`, `5c46309` |
| 11-02 | 모바일/빈 상태·배지, 파츠·맵·비교·경기 공유 카드, 실제 매치 404/프록시 헤더/이미지 저장·메모리 문제 수리, 홈 맵 시연, 패치 영문 사전과 추출기 수정, 즐겨찾기 비교·기기 목록·대기/가로 스크롤 개선 | `5a47ebd`, `0bd5ebf`, `aa1ded0`, `4b5cce0`, `2d94225`, `8ea44cc`, `b9f97cc`, `dd3233e`, `fcbe080`, `39974a1`, `1c61675`, `2e2b2af`, `fbe973d`, `ac0e5a0`, `d6289a8` |
| 11-03 | 비교 재시도·최근 경기 표시, 전체 맵 무기 랭킹과 라이트 테마, API 메모리 상향, 수업 보고서 10주차 | `d79d550`, `527eee9`, `737a756`, `68941c1`, `8bcd6c5`, `3d0d7bb`, `546d764` |
| 11-04 | 로고 표기·공유 카드 재시도, 데이터 원천 오류·시즌 전환·랭크 미확인 구분, 빈 랭킹의 짧은 캐시, 기본 다크/흰 라이트 테마, 비회원 버튼 로그인 유도, 첫 방문 튜토리얼 | `a649bcd`, `87b582b`, `064db01`, `102cea2`, `895cd2e`, `b916484`, `6b2f728`, `3167be8`, `6cdba67` |
| 11-05 | 패치노트 관리자 링크·44.1 fixture, 튜토리얼 문구/스크롤/클릭 차단/위치 보정, 파츠 OG 장애의 503과 이미지 URL 버전, 한글 Neo/기존 영문 분리 및 정확한 대기 문구 | `0fa4149`, `3c7cfbb`, `e1c8250`, `bd2d91f`, `bdb082a`, `1c4868a`, `725323e`, `35db219`, `975f151` |

커밋은 구현의 근거다. 배포 여부는 별도 릴리스 증거와 실제 이미지 조회로 확인한다. 현재 웹과 API가 서로 다른 SHA를 사용하는 것은 의도된 웹 단독 릴리스 결과다. 당시 `미배포`·`승인 대기`라고 적힌 계획이 이후 완료된 경우에도 과거 결과를 오늘의 통과로 바꾸지 않는다.

## 전체 206개 커밋

시간순이며 문서·릴리스 증거·체크포인트 커밋도 생략하지 않았다. 링크는 이 저장소의 실제 전체 SHA를 가리킨다.

### 2026-10-06

| 커밋 | 기록 |
|---|---|
| [`5f00ad6`](https://github.com/HeeJaeeee/pubg-insight/commit/5f00ad636c3d299c01d1360e21ffc97770c8435b) | chore: restore clean checkout from production release 952b834 |
| [`28d7fb1`](https://github.com/HeeJaeeee/pubg-insight/commit/28d7fb1dd0d7220a6a35c26119c9c6c5906db872) | docs: backup university lab-scale reports and specifications |
| [`51ff27e`](https://github.com/HeeJaeeee/pubg-insight/commit/51ff27ed3c94c677af742525c7917592c4409040) | docs: complete 5th-week Sprint 2 report with verification outcome |
| [`6769cc9`](https://github.com/HeeJaeeee/pubg-insight/commit/6769cc92d6da13be28a96f43fbb31bbb13574a41) | docs: complete 6th-week Sprint 3 report with JOIN and status transition API |
| [`8e46daf`](https://github.com/HeeJaeeee/pubg-insight/commit/8e46daf58d8b18abe9bf5c2e60bfab77dee339fb) | docs: rewrite 6th-week Sprint 3 with PUBG Insight domain-specific comparison and status transition |

### 2026-10-08

| 커밋 | 기록 |
|---|---|
| [`382960d`](https://github.com/HeeJaeeee/pubg-insight/commit/382960d4a9859585d6bcd32eb229c92ad93b031f) | feat(brand): apply B1 Insignia logo, favicon and web icons |
| [`a6ce193`](https://github.com/HeeJaeeee/pubg-insight/commit/a6ce1931fd8a432367321c90e173bf4f855aacd8) | chore(release): record B1 logo web deployment evidence |
| [`57dea5e`](https://github.com/HeeJaeeee/pubg-insight/commit/57dea5e74258fe1f4752eb8b1ff3c466e6c10c92) | chore(agent): close brand-logo-b1 ledger |
| [`3b970f1`](https://github.com/HeeJaeeee/pubg-insight/commit/3b970f19f6e5873ea1e7c077c30aee04bd6f46a5) | feat(web): serve v2 Armory at site root, redirect /v2 and drop legacy routes |
| [`312b438`](https://github.com/HeeJaeeee/pubg-insight/commit/312b438e88b5480d7e34d7ed9be797fee36b54f5) | chore(release): record v2 root un-prefix deployment evidence |
| [`6b6e731`](https://github.com/HeeJaeeee/pubg-insight/commit/6b6e731a5b5d837a4de2cc9b54c02ed1c9d1b3e6) | docs: close route un-prefix task, record follow-up proposal and v2 progress |
| [`f58a3fe`](https://github.com/HeeJaeeee/pubg-insight/commit/f58a3fe41c85f66f696bbf019f634d67e1ca2d97) | fix(test): byte-exact asset data via .gitattributes; document SWC cache gate; v2 matrix re-audit |
| [`ce7aa2e`](https://github.com/HeeJaeeee/pubg-insight/commit/ce7aa2e032cbbc2d56743949bf9f36e137f77d21) | chore: remove one-off scripts, add checked-in web release script, correct roadmap, log follow-up execution |
| [`868aee5`](https://github.com/HeeJaeeee/pubg-insight/commit/868aee5086de2c0c8107bf333326811e63cde2a5) | feat(web): v2 weapon/attachment comparison with saved comparisons in detail view |
| [`0a31f7d`](https://github.com/HeeJaeeee/pubg-insight/commit/0a31f7df895d0377f51f0ea335820c5b098d0d94) | chore(web): remove verified-orphan css; document dead-code cross-verification |
| [`51ab3bd`](https://github.com/HeeJaeeee/pubg-insight/commit/51ab3bd98b94980e590a2bb79dbda5a4aeabc7bb) | chore(release): record comparison release evidence and close task |

### 2026-10-09

| 커밋 | 기록 |
|---|---|
| [`eb86181`](https://github.com/HeeJaeeee/pubg-insight/commit/eb86181ffd1d7a14c3386fe65d46907a72df6be0) | fix(web): AI-tell polish - v2 404, duration rounding, Hangul font fallback, mastery zeros, demo label, calmer decoration, comparison panel primitives |
| [`29b8363`](https://github.com/HeeJaeeee/pubg-insight/commit/29b83637b357103bba37df95fc7b612191edb61b) | fix(web): Barlow display text falls back to Pretendard for Hangul; drop Ctrl K chip (hover shifted the field) |
| [`62e9388`](https://github.com/HeeJaeeee/pubg-insight/commit/62e938886956d5233b185223efd27419b9b209d6) | chore(release): record polish release evidence and close task |

### 2026-10-12

| 커밋 | 기록 |
|---|---|
| [`5909a48`](https://github.com/HeeJaeeee/pubg-insight/commit/5909a4888d9e4b9946337dc0e755626f6c77999a) | fix(web): SEO indexing - robots/sitemap, https canonical+hreflang via proxy, noindex for auth/match/?view, WebSite site name |
| [`d581438`](https://github.com/HeeJaeeee/pubg-insight/commit/d581438a99c36483e775986f01b9c6ef1c0a2dda) | chore(release): record SEO release evidence and close task |

### 2026-10-13

| 커밋 | 기록 |
|---|---|
| [`11049f8`](https://github.com/HeeJaeeee/pubg-insight/commit/11049f8c984772d1a4fbd077e327e7db5125ab27) | docs: complete 7th-week Sprint 4 report on pagination, filtering, and search optimization |
| [`0e33a85`](https://github.com/HeeJaeeee/pubg-insight/commit/0e33a855d7a1040436c180ccbbc3bed0689c052a) | docs(univ_lab_scale): update 7th-week Sprint 4 HWP & PDF report |

### 2026-10-27

| 커밋 | 기록 |
|---|---|
| [`2026ac5`](https://github.com/HeeJaeeee/pubg-insight/commit/2026ac5012badadd226e15a17d136414d50b35b9) | docs(univ_lab_scale): add 9th-week Sprint 5 HWP, PDF & DOCX report |
| [`8371161`](https://github.com/HeeJaeeee/pubg-insight/commit/83711613b886684498ed2b0b20587fed50f2d036) | docs(univ_lab_scale): align 9th-week Sprint 5 report with actual PUBG Insight architecture |

### 2026-10-30

| 커밋 | 기록 |
|---|---|
| [`e2eff9a`](https://github.com/HeeJaeeee/pubg-insight/commit/e2eff9a5ce1ab098d127f99822af9132c8029b34) | fix(web): gate parts step on analysis, add load-screen art, fade in ETA |
| [`492f88f`](https://github.com/HeeJaeeee/pubg-insight/commit/492f88f96a507292a3de537b6aed25341e335b8e) | feat(web): deeper replay zoom, larger own-player marker and name |
| [`f29aff4`](https://github.com/HeeJaeeee/pubg-insight/commit/f29aff4a9bf85efb3aea05a95777ed0b021c8a0d) | chore(release): record replay zoom and load screen release evidence |
| [`414f696`](https://github.com/HeeJaeeee/pubg-insight/commit/414f696fcf0b780e12edefb820dd1847a68fe976) | fix(web): tone down own replay marker, slightly enlarge team markers |
| [`bacc1ab`](https://github.com/HeeJaeeee/pubg-insight/commit/bacc1ab998eb5103d35ac99f253300339e68de19) | feat(web): home preview carousel with 2D replay demo and part analysis dialog |
| [`a3aa624`](https://github.com/HeeJaeeee/pubg-insight/commit/a3aa6240dddc93a126ad31c7bc870986ad46458b) | docs: portfolio README with architecture, design decisions and live screenshots |
| [`bbd2b40`](https://github.com/HeeJaeeee/pubg-insight/commit/bbd2b409445e5239d48f10f5548a33e39f3e9979) | chore(agent): close home-preview-release ledger |
| [`10501f8`](https://github.com/HeeJaeeee/pubg-insight/commit/10501f8022ffacd5c8655b14a5f883c6da6e9de0) | feat(web): anchored part card, map-width replay demo, drop demo hint copy |
| [`73b13f0`](https://github.com/HeeJaeeee/pubg-insight/commit/73b13f0704ab0542747284070a1274340e18db90) | docs: refresh home screenshots, record patch-note decisions |
| [`4d5373b`](https://github.com/HeeJaeeee/pubg-insight/commit/4d5373b8d29732a1774f871e784a90ed586a5bd4) | chore(agent): checkpoint after home preview polish release |

### 2026-10-31

| 커밋 | 기록 |
|---|---|
| [`8cf1517`](https://github.com/HeeJaeeee/pubg-insight/commit/8cf1517860fa8ba6e0379e626e8926abc9d8f1a1) | feat(web): align replay-slide arrows to the map width |
| [`7205b2e`](https://github.com/HeeJaeeee/pubg-insight/commit/7205b2e6d60383c5fe980a57e6a3c32341581e3f) | feat(backend): rules-only patch-note extractor with golden fixtures |
| [`d7bce49`](https://github.com/HeeJaeeee/pubg-insight/commit/d7bce4949d6a9925075472fc01240bf06f315d7d) | feat(backend): patch-note sync, storage and API with admin review |
| [`d371351`](https://github.com/HeeJaeeee/pubg-insight/commit/d3713516dd10d4f7b6ccc9b0fcc97422575f9052) | feat(web): patch-notes page, admin review, home strip; backend release script |
| [`e83bcec`](https://github.com/HeeJaeeee/pubg-insight/commit/e83bcec9dc605a83502a1d6d95dc432990e5b7d3) | fix(backend): safer patch-note attribution, duplicate-safe player lookup, release checks |
| [`e214da8`](https://github.com/HeeJaeeee/pubg-insight/commit/e214da84ef7f8492e236fa178b14ae1e16f0c8e4) | chore(release): record patch-notes release (e83bcec, migration 0009, sync timer) |
| [`1cf0c19`](https://github.com/HeeJaeeee/pubg-insight/commit/1cf0c19c01a8a84e36822090fb1f41be4e7e6f30) | chore(agent): checkpoint after patch-notes release |
| [`03696d7`](https://github.com/HeeJaeeee/pubg-insight/commit/03696d7b7577d16acacee371dc6b00ddf4547e2a) | chore(agent): record follow-up blocker |
| [`dc87060`](https://github.com/HeeJaeeee/pubg-insight/commit/dc87060d12fd028a4e4c8d4f495ff95b9e48a5b9) | fix(deps): security update for Trivy findings |
| [`d539fbf`](https://github.com/HeeJaeeee/pubg-insight/commit/d539fbf9929806619cf05593d0db4f9e5728f684) | chore(release): record security release dc87060 (Trivy 0/0) |
| [`7d6b9c8`](https://github.com/HeeJaeeee/pubg-insight/commit/7d6b9c87170360e998bf013fef72df1fa99a0b67) | feat(web): loadout patch badge and weapon art on patch notes |
| [`2a4aac1`](https://github.com/HeeJaeeee/pubg-insight/commit/2a4aac13b6fa0bc23e079c7df9709ad41c105f71) | fix(web): neutral patch changes no longer turn a nerf badge into adjusted |
| [`e12e7c9`](https://github.com/HeeJaeeee/pubg-insight/commit/e12e7c9fd7cf08533f7bd347f9e3d64befd97358) | chore(agent): record badge and weapon-art release |
| [`38f1e95`](https://github.com/HeeJaeeee/pubg-insight/commit/38f1e958af515e646d52c893660678bfee8b2765) | fix(replay): respawn flights, clock drift and sample gate no longer move markers abnormally |
| [`86dfc06`](https://github.com/HeeJaeeee/pubg-insight/commit/86dfc064625c0566808e43b7ce44aa83eb362f7f) | chore(agent): record replay accuracy release |
| [`01d413e`](https://github.com/HeeJaeeee/pubg-insight/commit/01d413eb52ebc7919a716b1ffed83052c1d62e2f) | fix(web): home demo replay dies at the first death and revives at the re-deploy |
| [`25ea0e4`](https://github.com/HeeJaeeee/pubg-insight/commit/25ea0e47685970e3bdcd8734abcd649f8e9bfd77) | chore(agent): record demo replay repair release |
| [`c1b7070`](https://github.com/HeeJaeeee/pubg-insight/commit/c1b70703056c70faa085f26fca25c2ff94aaeb8e) | fix(web): interpolate sample gaps of living players in v3 replays |

### 2026-11-01

| 커밋 | 기록 |
|---|---|
| [`8f2a1f1`](https://github.com/HeeJaeeee/pubg-insight/commit/8f2a1f1692eb05280c96c7952914910f3bb258a4) | chore(agent): record replay gap interpolation release |
| [`eb0cbf2`](https://github.com/HeeJaeeee/pubg-insight/commit/eb0cbf2e85d1bdd517fbf6b6ba73c4308c6f78f8) | feat(web): patch notes grouped per weapon with buff/nerf arrows on the weapon art |
| [`7c62699`](https://github.com/HeeJaeeee/pubg-insight/commit/7c626990152c5d60bb9b3a255d3478ab4819a4b2) | chore(agent): checkpoint patch-notes-by-weapon UI |
| [`bcfa811`](https://github.com/HeeJaeeee/pubg-insight/commit/bcfa811244b978f7da8a2ce56f482aebb87b1a3a) | chore(agent): record per-weapon patch notes release |
| [`109a42f`](https://github.com/HeeJaeeee/pubg-insight/commit/109a42feb9e2e8d73c0df6e42fa3a694b19d0435) | feat(web): home demo with replay tools, unified carousel title and animated slide change |
| [`5273c44`](https://github.com/HeeJaeeee/pubg-insight/commit/5273c440e489aaee85d7de6a646b411da0321051) | chore(agent): record home demo release |
| [`a88e001`](https://github.com/HeeJaeeee/pubg-insight/commit/a88e0012e86b4a07efc12a333950f7060cfa8d61) | fix(web): signed-in shortcuts and strips on Home no longer stay invisible; wider hub gap |
| [`b5d0932`](https://github.com/HeeJaeeee/pubg-insight/commit/b5d0932b8b36ac023cb8df24bec1cf92e780f3fa) | chore(agent): record home polish release, start map-hotdrop |
| [`64e0894`](https://github.com/HeeJaeeee/pubg-insight/commit/64e089412b043ba218c190ab24ffa9150304b4d1) | feat: per-map landing and death density page behind the Home map strip |
| [`b607588`](https://github.com/HeeJaeeee/pubg-insight/commit/b607588b2a2b9e52f3e2b15b9f005d5aa82a40b8) | chore(agent): record map hot-drop release |
| [`1ea7716`](https://github.com/HeeJaeeee/pubg-insight/commit/1ea77160473aead17e29025363445ded46908144) | feat(web): notices in the top bar, strip gaps, map page subtitle and weapon icon fallback |
| [`25538c2`](https://github.com/HeeJaeeee/pubg-insight/commit/25538c233c4cfda614eaac1698621bac67fa667a) | chore(agent): checkpoint home polish 3 |
| [`06db4c7`](https://github.com/HeeJaeeee/pubg-insight/commit/06db4c77964884268d51afea78f012536ab63d26) | chore(agent): record home polish 3 release |
| [`e2ed9f5`](https://github.com/HeeJaeeee/pubg-insight/commit/e2ed9f5f217c0959f14e8191d8fda8773079e0e9) | feat(web): list item gaps, smooth loading-screen reveal, sharper Crystal/Survivor insignia |
| [`35778b2`](https://github.com/HeeJaeeee/pubg-insight/commit/35778b2a5fece08ddf5c05111381851f61469fd8) | feat(web): 512px Crystal and Survivor insignias |
| [`a378b18`](https://github.com/HeeJaeeee/pubg-insight/commit/a378b188a1cf278a2881a20021035cf5f498f954) | chore(agent): record home polish 4 release |
| [`934e0c3`](https://github.com/HeeJaeeee/pubg-insight/commit/934e0c301fe20c95ae637f96b98306dca0e14db1) | feat(web): smooth reveal for late-arriving blocks (strips, shortcuts, sync line, details, map layer) |
| [`8ad83ac`](https://github.com/HeeJaeeee/pubg-insight/commit/8ad83ac2c8e5f1fb34c081e8751e21345031306a) | chore(agent): record home polish 5 release |
| [`90b52ff`](https://github.com/HeeJaeeee/pubg-insight/commit/90b52ff8f27b6ff6d499989c5b16ce540d7444c6) | fix(web): map page drag and wheel zoom, loadout heading, parts-loading status on the stage |
| [`d094727`](https://github.com/HeeJaeeee/pubg-insight/commit/d094727e02d00182932f66e482e56d15b48dbb7d) | chore(agent): record map drag and loadout UX release |
| [`b334afb`](https://github.com/HeeJaeeee/pubg-insight/commit/b334afb6bb0fa491289df91f26721edc7ffce032) | fix(web): keep the sync ring spinning as long as the loading status shows |
| [`113faea`](https://github.com/HeeJaeeee/pubg-insight/commit/113faeae7c34c758cd4bbe47a0f4b87df27f6e0b) | feat(web): rename 리더보드 to 랭킹 across the UI copy |
| [`bd2ddb4`](https://github.com/HeeJaeeee/pubg-insight/commit/bd2ddb4cb927fc2a1a7316686da33d893a540763) | chore(agent): record sync ring fix and ranking rename release |
| [`097345b`](https://github.com/HeeJaeeee/pubg-insight/commit/097345bec8ee7ae2a6a9d7c4d73c74cee3206c54) | fix(api): privacy-protected players answer 403 PLAYER_PRIVACY_PROTECTED instead of a 500 |
| [`ef84b9a`](https://github.com/HeeJaeeee/pubg-insight/commit/ef84b9ad965451a1b7f9df9bbe2b147702ab8e35) | chore(agent): record privacy-protected player fix (release pending) |
| [`94dc1e6`](https://github.com/HeeJaeeee/pubg-insight/commit/94dc1e647a7c6fbe62d7717b26c73d050fca7195) | chore(agent): mark privacy-protected release blocked |
| [`f6670de`](https://github.com/HeeJaeeee/pubg-insight/commit/f6670dee498200d480c786a533ababaa6d8a12b3) | chore(agent): record release blocker |
| [`e9b69ab`](https://github.com/HeeJaeeee/pubg-insight/commit/e9b69ab2f71372b4ad0f9a2e6eff6d8a773f4eb9) | chore(agent): record privacy-protected player fix release |
| [`4ad168d`](https://github.com/HeeJaeeee/pubg-insight/commit/4ad168ddc5419dd63c311c11063dd0fa2903f33a) | fix(web): reserve the scrollbar gutter so the layout stops shifting sideways; member feature plan |
| [`af90a8c`](https://github.com/HeeJaeeee/pubg-insight/commit/af90a8c86be1682574698fefdceeb377feba7e56) | feat: member archive, rank history graph and weapon patch alert |
| [`b4c384c`](https://github.com/HeeJaeeee/pubg-insight/commit/b4c384c615314f7dcd26955a495966dbc70cd903) | chore(agent): record member features release; timer install pending |
| [`c534854`](https://github.com/HeeJaeeee/pubg-insight/commit/c534854b607bf7a56926a447d4d2219956c0d475) | feat(web): notice leads the home page, 내 무기 strip above the patch strip |
| [`ddb1332`](https://github.com/HeeJaeeee/pubg-insight/commit/ddb1332bf5df047ba13684060fc6ef3bb53844ee) | chore(agent): continuation target stays on the archive timer install |
| [`0d18cee`](https://github.com/HeeJaeeee/pubg-insight/commit/0d18cee2caa958a61020bcaa8f5fa2079f2cda75) | chore(agent): record home strip order release |
| [`5c46309`](https://github.com/HeeJaeeee/pubg-insight/commit/5c46309debd8adb073cec464746f4f14ad0899c7) | chore(agent): archive timer installed, first sweep recorded |

### 2026-11-02

| 커밋 | 기록 |
|---|---|
| [`dedebf4`](https://github.com/HeeJaeeee/pubg-insight/commit/dedebf4537ded55dfc05fc466254bd7363390e26) | fix(web): mobile map line scale, account header and archive overlap, copy changes |
| [`d032756`](https://github.com/HeeJaeeee/pubg-insight/commit/d0327567936de5998b81350cbd65af7197a04c5c) | chore(agent): record mobile-copy-polish release |
| [`5a47ebd`](https://github.com/HeeJaeeee/pubg-insight/commit/5a47ebdde09c53dabeb2f5ac97f1a088b948ece7) | feat(web): shared link-preview image renderer and derived OG assets |
| [`0bd5ebf`](https://github.com/HeeJaeeee/pubg-insight/commit/0bd5ebf19fc2f5b502aeb05b25fea5f870899404) | feat(web): loadout link preview and share actions on the player page |
| [`aa1ded0`](https://github.com/HeeJaeeee/pubg-insight/commit/aa1ded066101b87ed553995b2ff82605ba004173) | feat(web): map distribution link preview and share actions |
| [`4b5cce0`](https://github.com/HeeJaeeee/pubg-insight/commit/4b5cce0f8c9c38501df7329c534e4768d14a0ed5) | feat(web): comparison link preview and share actions |
| [`3553225`](https://github.com/HeeJaeeee/pubg-insight/commit/35532258ce06b564c90507dba6e4ad65f72c43e2) | feat(web): badge from newest weapon patch only, map and player error screens keep the page filled |
| [`2d94225`](https://github.com/HeeJaeeee/pubg-insight/commit/2d942257bdb574528c53d2afa8ed20540c6e0409) | feat(web): match link preview and share actions |
| [`24cd7e5`](https://github.com/HeeJaeeee/pubg-insight/commit/24cd7e55c9a15ea47b3d77576db7f72a9ee2affa) | chore(agent): record share-cards handoff |
| [`ccd5afc`](https://github.com/HeeJaeeee/pubg-insight/commit/ccd5afc58c8f092c7d0c91d1fc8fb0c9cf672c0f) | chore(agent): checkpoint after share-cards |
| [`bf89c4b`](https://github.com/HeeJaeeee/pubg-insight/commit/bf89c4b1d7b27f7e2896b437000138a48aa84050) | chore(agent): record badge and empty-state release |
| [`39c9e34`](https://github.com/HeeJaeeee/pubg-insight/commit/39c9e342e61affedb2e5ea4e286f5113bd5b057d) | refactor(web): page shells import light OG helpers; fonts load lazily |
| [`2ef87f9`](https://github.com/HeeJaeeee/pubg-insight/commit/2ef87f98fcdcfaa8996757d36004e951f97e8f97) | chore(agent): checkpoint after share-cards review fixes |
| [`75ae4bb`](https://github.com/HeeJaeeee/pubg-insight/commit/75ae4bb2749748fe1ed5919129832f1f570790c7) | chore(agent): record live match page 404 from the 3553225 web release |
| [`4474a39`](https://github.com/HeeJaeeee/pubg-insight/commit/4474a39b4fda2fa8923f07da3f300e16da6df4dd) | chore(agent): checkpoint |
| [`8ea44cc`](https://github.com/HeeJaeeee/pubg-insight/commit/8ea44cc829078512b41110feaa28ae65125d27dd) | fix(web): link-preview cards forward the proxy-set X-Real-IP to the API |
| [`de87be7`](https://github.com/HeeJaeeee/pubg-insight/commit/de87be764d86a5cd7d40ed6559286aaafcae81c7) | chore(agent): record match page recovery and web 8ea44cc release |
| [`92f5f18`](https://github.com/HeeJaeeee/pubg-insight/commit/92f5f18cfd7236af15ab22c85c964bee103a03fb) | chore(agent): checkpoint after web 8ea44cc release |
| [`18378fb`](https://github.com/HeeJaeeee/pubg-insight/commit/18378fb110f9bbc3bae766b0b50cdab9d4e30426) | feat(web): lighter whole-map view, ease-in map content, pending states keep their structure |
| [`f6f25bc`](https://github.com/HeeJaeeee/pubg-insight/commit/f6f25bc43fe28e735704c02fb39ec01ae8059e74) | fix(web): part icons for every attachment, save-image never saves busy JSON, web memory 768m |
| [`c2a2cce`](https://github.com/HeeJaeeee/pubg-insight/commit/c2a2ccec59269d0389381d5daf660d7d20dee2ed) | fix(web): map card draws its density layer as one PNG |
| [`b9f97cc`](https://github.com/HeeJaeeee/pubg-insight/commit/b9f97ccf9d6526aafe31b1d7542e5a0975122873) | fix(web): one route handler for all link-preview cards |
| [`dd3233e`](https://github.com/HeeJaeeee/pubg-insight/commit/dd3233e88def0468dff5165064263426fde58aaa) | chore(infra): web mem_limit 1536m for link-preview rendering |
| [`06d7878`](https://github.com/HeeJaeeee/pubg-insight/commit/06d7878a1d7b4c05dcce0a46056c57dc5f800921) | chore(agent): record share-cards follow-up release (web b9f97cc, 1536m) |
| [`eb988a5`](https://github.com/HeeJaeeee/pubg-insight/commit/eb988a58b0f9410d2031f49da8e99f5639c7493c) | chore(agent): checkpoint after web b9f97cc release |
| [`fcbe080`](https://github.com/HeeJaeeee/pubg-insight/commit/fcbe080ce66c0859f54657affc374aeb1db6a213) | fix(web): dark ink on yellow link buttons; home preview map-analysis slide |
| [`3c366a3`](https://github.com/HeeJaeeee/pubg-insight/commit/3c366a326a134137870157c831625d8e29cda9c6) | chore(agent): checkpoint yellow-ink-map-slide |
| [`097c3d0`](https://github.com/HeeJaeeee/pubg-insight/commit/097c3d0510b61b58804d5cfe95c248970dcc6bc3) | fix(web): map slide flicker hash varies per salt; title 맵 분석 |
| [`cf15e13`](https://github.com/HeeJaeeee/pubg-insight/commit/cf15e137c6e5ad09da9965b9a1fcb416de392a0d) | chore(agent): checkpoint map slide fix |
| [`26872d5`](https://github.com/HeeJaeeee/pubg-insight/commit/26872d554925d7685de6effbb1e832e47b3f50bb) | chore(agent): record yellow-ink-map-slide release (web cf15e137) |
| [`7522838`](https://github.com/HeeJaeeee/pubg-insight/commit/75228384aa117b7237a6622cf4f99040ffd1722c) | chore(agent): checkpoint after web cf15e137 release |
| [`1e4da12`](https://github.com/HeeJaeeee/pubg-insight/commit/1e4da123f4b4f1a1171d15e3f44eac9064b82dd8) | feat(web): transparent Emergency Cover Flare render (namu.wiki) |
| [`6a69dd3`](https://github.com/HeeJaeeee/pubg-insight/commit/6a69dd3e502a636cdf1b7536be3ffc61cee67601) | chore(agent): checkpoint flare-art |
| [`ca72cac`](https://github.com/HeeJaeeee/pubg-insight/commit/ca72cac399865ebc8fbf05fd7ed36cb2e53c6534) | feat(web): English patch-note stat labels and units |
| [`812fc6a`](https://github.com/HeeJaeeee/pubg-insight/commit/812fc6ac52a8aca0b67bdbf4cade9fd7749b7beb) | chore(agent): record web ca72cac3 release |
| [`6fb2521`](https://github.com/HeeJaeeee/pubg-insight/commit/6fb2521789bef0bc1253c6c0e5eb8ccd660e8208) | chore(agent): checkpoint after web ca72cac3 |
| [`39974a1`](https://github.com/HeeJaeeee/pubg-insight/commit/39974a174ff62cb73d31aeba0ccdeb16a5bc4e5e) | feat(web): English patch-note dictionary from notes 31.1-43.2, all-or-nothing fallback |
| [`cf571c8`](https://github.com/HeeJaeeee/pubg-insight/commit/cf571c8f122c41743e255c73f90b9771afd5e1b1) | chore(agent): ledger for patch dictionary and extractor swap bug |
| [`72957f6`](https://github.com/HeeJaeeee/pubg-insight/commit/72957f694c7a6fadb5936a60493ecf229f68050c) | chore(agent): checkpoint |
| [`1c61675`](https://github.com/HeeJaeeee/pubg-insight/commit/1c616752d5fd55c9da80374a521c5a7c36a309ca) | fix(patchnotes): weapon heading + 'stat: a -> b' no longer swaps stat and item |
| [`87a9d86`](https://github.com/HeeJaeeee/pubg-insight/commit/87a9d86fbaac06d2e1fa56703d3f491cb5cef54e) | chore(agent): record web 1c616752 release |
| [`e688733`](https://github.com/HeeJaeeee/pubg-insight/commit/e6887333c7dc57f7bd84499446da2b786e8bddc2) | chore(agent): checkpoint after web 1c616752 |
| [`496bcf0`](https://github.com/HeeJaeeee/pubg-insight/commit/496bcf097c431fea897b77a3848531581cecd523) | fix(web): no photo frame on transparent news-art renders (flare, insignias) |
| [`c5c4a60`](https://github.com/HeeJaeeee/pubg-insight/commit/c5c4a60b9314ace77e2623353daa4ab6138d975a) | chore(agent): record web+backend 496bcf09 release |
| [`450c250`](https://github.com/HeeJaeeee/pubg-insight/commit/450c250dcc85673daf4f357122d14b1ae71039a1) | chore(agent): checkpoint after 496bcf09 |
| [`2e2b2af`](https://github.com/HeeJaeeee/pubg-insight/commit/2e2b2af479da26f517e10d1bdd9b035e3d48e86d) | feat(web): favorite chips in compare, recent searches on own line, current device always listed |
| [`ea76510`](https://github.com/HeeJaeeee/pubg-insight/commit/ea76510e884a0b43161f44a1aa2978fe550aae2b) | chore(agent): checkpoint favorites-compare-devices |
| [`8ea3f78`](https://github.com/HeeJaeeee/pubg-insight/commit/8ea3f787c100bf4d2d13f80262882c195677280b) | chore(agent): record web ea76510e release |
| [`46b95c6`](https://github.com/HeeJaeeee/pubg-insight/commit/46b95c6470aded0a5fadf403b821a93e16b1be63) | chore(agent): checkpoint after ea76510e |
| [`fbe973d`](https://github.com/HeeJaeeee/pubg-insight/commit/fbe973db2ab38c13d1d0ad8bfaf7dd23e582e852) | fix(web): failed polls no longer flash the load-failure screen; queue-delay notice on long ETA |
| [`c2b06f5`](https://github.com/HeeJaeeee/pubg-insight/commit/c2b06f56a705519193b13a244bf347839ca88b1e) | chore(agent): record web fbe973db release |
| [`ac0e5a0`](https://github.com/HeeJaeeee/pubg-insight/commit/ac0e5a0d9310e36b61279d32f4b91238babaac05) | fix(web): clip the reveal slot's 3px side overflow (horizontal scrollbar on home) |
| [`fc9443e`](https://github.com/HeeJaeeee/pubg-insight/commit/fc9443ee33640771d1d2ff675f13c61ab4611199) | chore(agent): record web ac0e5a0d release |
| [`d6289a8`](https://github.com/HeeJaeeee/pubg-insight/commit/d6289a84f898b10bb435e4272e84b6f91178e6c5) | feat(web): equal-width home hub, compare weapon race fix, single-weapon compare |
| [`106ad78`](https://github.com/HeeJaeeee/pubg-insight/commit/106ad7824404f2bec4756cfedac31de722246420) | chore(agent): record web d6289a84 release |

### 2026-11-03

| 커밋 | 기록 |
|---|---|
| [`d79d550`](https://github.com/HeeJaeeee/pubg-insight/commit/d79d55018065454afafc689da0e6e998907bc956) | fix(web): compare keeps data across failed polls, retries 429s; weapon compare gets its own visible section |
| [`980a3a1`](https://github.com/HeeJaeeee/pubg-insight/commit/980a3a1a00d5c355a3af55d3d025dab10f1b5fb7) | chore(agent): record web d79d5501 release |
| [`527eee9`](https://github.com/HeeJaeeee/pubg-insight/commit/527eee9c6dc2e4223cd29aa202b3d1995d963b77) | fix(web): pinned-only home notice, match picker thumbs/height, drop redundant copy and usage rate, iOS dark canvas; plan light mode + weapon ranking |
| [`741f2fa`](https://github.com/HeeJaeeee/pubg-insight/commit/741f2facecd56ee1d509d5ee40d7dc4fb5247881) | chore(agent): record web 527eee9c release |
| [`edd21f9`](https://github.com/HeeJaeeee/pubg-insight/commit/edd21f933c53d859bdcaa38a721ed51418438372) | feat(web): match picker meta line slides sideways on hover to reveal clipped text |
| [`93b6bef`](https://github.com/HeeJaeeee/pubg-insight/commit/93b6bef5659375c6148d8088449c56dfe89281c2) | chore(agent): record web edd21f93 release |
| [`546d764`](https://github.com/HeeJaeeee/pubg-insight/commit/546d76469a7af3be99ccb0c33d269f04708025c1) | docs(univ_lab_scale): add 10th-week Sprint 6 HWP, PDF & DOCX report |
| [`70896bd`](https://github.com/HeeJaeeee/pubg-insight/commit/70896bd5c0e2342b81450c013f7dc611e2a3c52a) | fix(web): faster match-picker slide, yellow/black compare checkboxes with spacing |
| [`737a756`](https://github.com/HeeJaeeee/pubg-insight/commit/737a756c1d38b8d8cc63662cf7eebecbde668603) | feat: all-map weapon ranking page + API, light theme with header toggle |
| [`68941c1`](https://github.com/HeeJaeeee/pubg-insight/commit/68941c185c615f31ae53210655f641a294f7b470) | fix: light theme review fixes (focus ring, glass panel, map islands, theme-color sync), ranking single-flight marker |
| [`2676782`](https://github.com/HeeJaeeee/pubg-insight/commit/2676782cf9249d6cf01b85004d014c68596b42c7) | chore(agent): record api+web 68941c18 release |
| [`3cc62ce`](https://github.com/HeeJaeeee/pubg-insight/commit/3cc62ce5e3c36ee2f6f82310c1ef6d84d60cbc5b) | fix(web): light mode - stage goes light without spotlight, vivid bars and HS/knock badges, dark logo cut-outs, white match-row text over art |
| [`c0335c7`](https://github.com/HeeJaeeee/pubg-insight/commit/c0335c721e5ff6147263a0f937256e47011b240d) | chore(agent): record web 3cc62ce5 release |
| [`8bcd6c5`](https://github.com/HeeJaeeee/pubg-insight/commit/8bcd6c5dece36ed4411e2e201f8c972d25ce65c3) | feat(web): leaderboard-style weapon ranking (hero, top-3 podium), vivid light-mode form bars |
| [`99755b4`](https://github.com/HeeJaeeee/pubg-insight/commit/99755b4a70e967a8619aebff06ae0682feed6c24) | chore(agent): record web 8bcd6c5d release |
| [`3d0d7bb`](https://github.com/HeeJaeeee/pubg-insight/commit/3d0d7bb24dedb554327c93e8931928cba76f7bf3) | fix: drop decorative all-maps box from weapon ranking, api mem_limit 1024m, record small-box AI tell |
| [`df5eb7f`](https://github.com/HeeJaeeee/pubg-insight/commit/df5eb7f381afeef88fbc16bb7ced3a60bd20a6d9) | chore(agent): record web 3d0d7bb2 release and api mem_limit |
| [`11e3cda`](https://github.com/HeeJaeeee/pubg-insight/commit/11e3cdabad36c938771c7bb7b86fc145198936a2) | feat(web): nav label 무기 랭킹, spinner while compare primary weapon loads |
| [`945cd9c`](https://github.com/HeeJaeeee/pubg-insight/commit/945cd9caded7c1fadbb75904ef0f5c576d5fba02) | chore(agent): record web 11e3cdab release |

### 2026-11-04

| 커밋 | 기록 |
|---|---|
| [`5f27767`](https://github.com/HeeJaeeee/pubg-insight/commit/5f27767e50ac2d2cffd64d6f6a1843e166fad234) | fix(web): light replay scrub bar, weapon ranking footnote, bigger combat icons, search outline, 분석 tab label, bigger % unit |
| [`78f784e`](https://github.com/HeeJaeeee/pubg-insight/commit/78f784e5c1f8e1a9cff5d3b85a6dbdc98386c1fe) | chore(agent): record web 5f27767e release |
| [`a649bcd`](https://github.com/HeeJaeeee/pubg-insight/commit/a649bcd2e11b696e0f1a2f865eabac4f2ae32eec) | fix(web): one wordmark everywhere - PUBG quiet, INSIGHT strong (home title, share cards, error page, legacy shell) |
| [`8cf1f79`](https://github.com/HeeJaeeee/pubg-insight/commit/8cf1f7948fd3ed1e56c11e300b56f6271d12cc27) | chore(agent): record web a649bcd2 release |
| [`aae221e`](https://github.com/HeeJaeeee/pubg-insight/commit/aae221e92129ae830664580dca98ce28f707b7b2) | fix(web): logo text always uppercase (header, share card footer and default title, legacy shell) |
| [`e5e09c9`](https://github.com/HeeJaeeee/pubg-insight/commit/e5e09c9dfa5da8b8322c112dccf0f40f13fde742) | chore(agent): record uppercase logo web release |
| [`87b582b`](https://github.com/HeeJaeeee/pubg-insight/commit/87b582b714a87eed2300c9f8c5d7249fff5a4e0d) | fix(web): link cards keep the last good image and retry the API, so a restart no longer replaces a card with the empty fallback |
| [`da284cf`](https://github.com/HeeJaeeee/pubg-insight/commit/da284cf507d409730f52c05ccc209cdb2a2ba113) | chore(agent): record og last-good web release |
| [`064db01`](https://github.com/HeeJaeeee/pubg-insight/commit/064db01d21c455efc77a2345739cf8a028714595) | feat(web): PUBG data-source states (season label, rank fallback, busy cause, compare failures) and short cache for 404-empty leaderboards |
| [`102cea2`](https://github.com/HeeJaeeee/pubg-insight/commit/102cea2b7b9ed8a69c3d100061fb75f1c81f77d2) | fix(web,api): rank failure shows no guessed insignia; empty leaderboards cache briefly; identity state tests |
| [`8e929c2`](https://github.com/HeeJaeeee/pubg-insight/commit/8e929c23773c4d7ad99d48044f478aad5411539a) | chore(agent): record api-health-states checkpoint |
| [`5c98bd0`](https://github.com/HeeJaeeee/pubg-insight/commit/5c98bd0da2dd9a7f41d7a115b7a2d6690f673b1a) | fix(web): busy screen default title no longer claims overload |
| [`41d493e`](https://github.com/HeeJaeeee/pubg-insight/commit/41d493e2e8adfc93edcc5cb33561df665a395e34) | fix(web): light theme system, auth and loading screens use a pale wash instead of the dark photo so dark ink stays readable |
| [`688afa0`](https://github.com/HeeJaeeee/pubg-insight/commit/688afa0f6cb50b5e754ccb6d4869677358d7d28e) | fix(web): leaderboard season line has no dot separator in ko |
| [`3a0fa6d`](https://github.com/HeeJaeeee/pubg-insight/commit/3a0fa6d2b1859bdc8c20261d972c139ff2646701) | chore(agent): record api-health-states release |
| [`895cd2e`](https://github.com/HeeJaeeee/pubg-insight/commit/895cd2e9f30aab9a42678acd0b0b2200222a2cc1) | fix(web): compare rank-lookup failure state; mobile search header keeps mark only; light inactive mode strip readable |
| [`860d6e3`](https://github.com/HeeJaeeee/pubg-insight/commit/860d6e3569d1c3d5fc16bd63f5e07e4c9827f8c1) | fix(web): light theme match hero map wash lighter so meta text stays readable |
| [`5113f8e`](https://github.com/HeeJaeeee/pubg-insight/commit/5113f8e72a53df20a43d7148785be851409ebc6b) | chore(agent): record pre-season decision and web 860d6e35 release |
| [`8209e7d`](https://github.com/HeeJaeeee/pubg-insight/commit/8209e7d827e89ee8890fcd28a4ccda7b5e6a0341) | fix(web): light theme keeps photos and heroes dark, yellow stays a bright fill (no brown text) |
| [`b916484`](https://github.com/HeeJaeeee/pubg-insight/commit/b91648461810f2fac8676d452215717154c935dd) | feat(web): default theme is dark; system follows the OS only when chosen |
| [`436db44`](https://github.com/HeeJaeeee/pubg-insight/commit/436db448f428c37785ae3c90d97e7c7f78216142) | chore(agent): record light-mode rework release |
| [`e9862eb`](https://github.com/HeeJaeeee/pubg-insight/commit/e9862eb198457a28e429f427196ffc07699a7d10) | fix(web): recent-match row map art dimmed so the light date text stays readable |
| [`7885e2e`](https://github.com/HeeJaeeee/pubg-insight/commit/7885e2eaf6bc49f7067455c48127ee9e499d577b) | chore(agent): record light-mode screen sweep |
| [`7a3a97b`](https://github.com/HeeJaeeee/pubg-insight/commit/7a3a97b4791ea566ea4e19b6534d0265195c348b) | fix(web): light theme: recent-matches band is a dark island; weapon and attachment analysis sits on white |
| [`68eb7d7`](https://github.com/HeeJaeeee/pubg-insight/commit/68eb7d7209a70c49d147f0020628c03e629017b0) | fix(web): white paper token for the light loadout section |
| [`08ef66b`](https://github.com/HeeJaeeee/pubg-insight/commit/08ef66b85510ce673e8d0cde388e89b0ebdb1bfe) | chore(agent): record light-mode sweep |
| [`6b2f728`](https://github.com/HeeJaeeee/pubg-insight/commit/6b2f7283f3d3b6a8a4ac2b16268f454d04f14e01) | fix(web): light theme is white paper; plain heroes and bars band on white with recoloured bars; dark loading rings |
| [`a7438ed`](https://github.com/HeeJaeeee/pubg-insight/commit/a7438edabc55f0f3dc1c7224886774afdc4bd272) | chore(agent): record light white paper release |
| [`3167be8`](https://github.com/HeeJaeeee/pubg-insight/commit/3167be8756372772f28eccfd962a93f15ea66516) | feat(web): member-only buttons stay visible and lead guests to login; auth lead lines removed; privacy chevron; compare launcher keeps its full border |
| [`d9df0fd`](https://github.com/HeeJaeeee/pubg-insight/commit/d9df0fd094534495d459d6d0ebb3315b57120efe) | docs: first-visit player tour draft; record guest-button release |
| [`6cdba67`](https://github.com/HeeJaeeee/pubg-insight/commit/6cdba67a1dd9b55418508a36e090d7765475ee4a) | feat(web): first-visit player tour (cookie pi_tour), ADR 0006, contract 12c |
| [`a9de8cc`](https://github.com/HeeJaeeee/pubg-insight/commit/a9de8cc737299dda47c66e68180181403e0fb7d0) | chore(agent): record player tour release |

### 2026-11-05

| 커밋 | 기록 |
|---|---|
| [`0fa4149`](https://github.com/HeeJaeeee/pubg-insight/commit/0fa41497cb3c2d1dfc6285e4668a420793b6d8d8) | feat(web): patch-note admin link in account menu; 44.1 extractor golden test |
| [`980bc24`](https://github.com/HeeJaeeee/pubg-insight/commit/980bc247e350d789ddfd5ca970513e04c207a306) | chore(agent): record patch 44.1 admin link release |
| [`3c7cfbb`](https://github.com/HeeJaeeee/pubg-insight/commit/3c7cfbbc81d3293688e497b438a27ff427cc92c9) | feat(web): tour copy rewrite with bold/line breaks, smooth step scroll, dark area blocks clicks, Account tutorial replay |
| [`7ede8b4`](https://github.com/HeeJaeeee/pubg-insight/commit/7ede8b4696d512787553f9b85487ccb40cc55767) | chore(agent): record tour copy v2 release |
| [`e1c8250`](https://github.com/HeeJaeeee/pubg-insight/commit/e1c82509a699e89a2d4964729d227b3842100e34) | fix(web): tour hole follows swapped target and scroll; weapon-swap flyer follows page scroll |
| [`5444d63`](https://github.com/HeeJaeeee/pubg-insight/commit/5444d630e05e6d2f17760d2c1b9928cd4106de88) | fix(web): render tour layer in a body portal so fixed panes never depend on ancestors |
| [`bd2d91f`](https://github.com/HeeJaeeee/pubg-insight/commit/bd2d91f8e1767f10a7e05e329d511261aeb90f4b) | fix(web): tour layer portals into the v2 root (theme tokens back); outside clicks blocked by capture listener, not geometry |
| [`bdb082a`](https://github.com/HeeJaeeee/pubg-insight/commit/bdb082a94feb0c438a8fc9772c2de9b67fdc4872) | fix(web): tour hole no longer grows when the target scrolls past the top (per-edge clamp) |
| [`1c4868a`](https://github.com/HeeJaeeee/pubg-insight/commit/1c4868a33ce5d3057996149809945b0f8a0ce0ce) | fix(web): parts link preview answers 503 on API outage instead of a cacheable branded stand-in |
| [`725323e`](https://github.com/HeeJaeeee/pubg-insight/commit/725323e29abe913c72f43cced7d856dbc509d4ca) | fix(web): version og:image URL so unfurl bots drop a cached stand-in card |
| [`35db219`](https://github.com/HeeJaeeee/pubg-insight/commit/35db219b7c8b47bed052a31e0be5aa3461296850) | feat(web): use NanumSquare Neo for Korean and refine queue notice |
| [`975f151`](https://github.com/HeeJaeeee/pubg-insight/commit/975f1519610687c365b3528a5e1ed278d0d25c24) | docs: record verified typography release and continuation state |

## 2026-11-05 문서 동기화 후속 기록

위206개 이력 기준점 이후 `4066cc801c7036ec80bee7e2b6a4fb4c9a833918`에서 전체 문서 감사, 현재 상태/문서 지도/전체 커밋 색인,84파일 갱신,README운영 이미지4개와 승인된Next pin메타데이터를 반영하고 원격main일치를 확인했다. 애플리케이션·의존성 업그레이드나 운영 배포는 없다. 종료 기록 자체는 이후 메타데이터 커밋으로 남긴다.
