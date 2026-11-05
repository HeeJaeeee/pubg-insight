# 문서 지도와 최신화 점검 범위

기준일: **2026-11-05**. `975f151` 시점의 추적 Markdown **86개 전부**를 분류·점검하고, 필요 시 현재 사실을 수정하거나 역사적 범위/후속 안내를 추가했다. 코드·매니페스트·검사 진입점과 [206개 커밋 전체](CHANGELOG.md)를 대조했다. 아래 표의 '유지'는 검토를 생략했다는 뜻이 아니라 현재도 유효하거나 이미 날짜·범위가 충분히 드러나 원문을 유지했다는 뜻이다.

## 먼저 볼 문서

1. [현재 구현·운영·검증과 남은 작업](CURRENT_STATUS.md)
2. [전체 변경 이력과 커밋 색인](CHANGELOG.md)
3. [README](../README.md), [작업 로드맵](ROADMAP.md)
4. [제품](PRODUCT.md), [아키텍처](ARCHITECTURE.md), [API](API_CONTRACT.md), [데이터 정의](DATA_DEFINITIONS.md), [환경](ENVIRONMENT.md), [의존성](DEPENDENCY_BASELINE.md)
5. 실제 다음 작업/승인/완료 여부는 `.agent/task.yaml`, `.agent/workplan.json`, `.agent/handoff.md`, `.agent/checkpoint.json`과 `projectctl context`를 따른다.

## 읽는 규칙

- **현재 계약·절차**는 코드와 충돌한 사실을 바로잡았다. 이전 사용자 결정을 바꾸는 경우에는 새로운 결정을 만들어내지 않고 이미 커밋된 후속 개정을 명시했다.
- **계획·단계 결과·조사**는 작성 당시 시점의 기록이다. 오래된 '미배포', 'P21 운영 중', 'ACTIVE', 체크박스, 테스트 수치와 외부 관측은 현재 상태를 뜻하지 않는다. 적용된 후속 작업과 현재 문서 링크를 앞에 붙였다.
- **실행 프로토콜** 본문과 고정 해시는 그대로 둔다. 새 기능·배포 사실은 CURRENT_STATUS/ADR/계약 개정으로 설명하고, 과거 프로토콜을 조용히 다시 쓰지 않는다.
- **수업 제출 HWP/PDF/DOCX·템플릿**은 해당 제출물의 역사적 기록이다. 최신 운영 문서를 핑계로 원본 제출물·저자·주차·날짜를 바꾸지 않는다. 전체 정의서 Markdown에는 운영 문서로 이어지는 안내와 확정 저장소 URL을 덧붙였다.
- `.agent/evidence`는 기본적으로 로컬 제외이고 선택적으로 검토한 증거만 커밋된다. 원문에 적힌 옛 로컬 증거·호스트 `.before-*` 파일이 모두 이 체크아웃에 있는 것은 아니다. 없다는 사실을 현재 통과로 대체하지 않는다.
- 복구 전 9월 SHA는 현재 Git 객체로 확인되지 않을 수 있다. CHANGELOG는 확인 가능한 `5f00ad6`~`975f151`의 206개만 완전 색인한다.

## 기존 86개 Markdown 점검표

| 문서 | 성격 | 조치 |
|---|---|---|
| [.agent/evidence/2026-11-05-nanum-square-neo.md](<../.agent/evidence/2026-11-05-nanum-square-neo.md>) | 날짜별 릴리스 증거 | 유지; 해당 날짜의 검증 범위 |
| [.agent/handoff.md](<../.agent/handoff.md>) | 현재 인계 + 이전 기록 | 현재 작업/승인과 역사 구분 갱신 |
| [.ai-bridge/logo/kit/GUIDE.md](<../.ai-bridge/logo/kit/GUIDE.md>) | 현재 기준/안내 | 대조 후 유지 |
| [AGENTS.md](<../AGENTS.md>) | 현재 기준/안내 | 대조 후 유지 |
| [PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md](<../PUBG_Insight_EXECUTION_PROTOCOL_v1.0.md>) | 고정 프로토콜 | 원문·해시 보존; 현재 적용 범위는 이 문서에서 설명 |
| [README.md](<../README.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [apps/web/AGENTS.md](<../apps/web/AGENTS.md>) | 현재 기준/안내 | 대조 후 유지 |
| [apps/web/CLAUDE.md](<../apps/web/CLAUDE.md>) | 현재 기준/안내 | 대조 후 유지 |
| [contracts/README.md](<../contracts/README.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/API_CONTRACT.md](<API_CONTRACT.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/ARCHITECTURE.md](<ARCHITECTURE.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/DATA_DEFINITIONS.md](<DATA_DEFINITIONS.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/DEPENDENCY_BASELINE.md](<DEPENDENCY_BASELINE.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/ENVIRONMENT.md](<ENVIRONMENT.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/PRODUCT.md](<PRODUCT.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/PRODUCT_COMPLETENESS_RECOVERY.md](<PRODUCT_COMPLETENESS_RECOVERY.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/ROADMAP.md](<ROADMAP.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/adr/0001-typescript-5-9-fallback.md](<adr/0001-typescript-5-9-fallback.md>) | 결정 기록/후속 개정 | 유지; 후속 ADR와 함께 적용 |
| [docs/adr/0002-season-ranked-lifetime-contract.md](<adr/0002-season-ranked-lifetime-contract.md>) | 결정 기록/후속 개정 | 유지; 후속 ADR와 함께 적용 |
| [docs/adr/0003-frontend-v2-armory-track.md](<adr/0003-frontend-v2-armory-track.md>) | 결정 기록/후속 개정 | 후속 개정·범위 안내 |
| [docs/adr/0004-ai-tell-polish.md](<adr/0004-ai-tell-polish.md>) | 결정 기록/후속 개정 | 후속 개정·범위 안내 |
| [docs/adr/0005-patch-notes-ingest.md](<adr/0005-patch-notes-ingest.md>) | 결정 기록/후속 개정 | 유지; 후속 ADR와 함께 적용 |
| [docs/adr/0006-first-visit-player-tour.md](<adr/0006-first-visit-player-tour.md>) | 결정 기록/후속 개정 | 후속 개정·범위 안내 |
| [docs/adr/0007-nanum-square-neo.md](<adr/0007-nanum-square-neo.md>) | 결정 기록/후속 개정 | 유지; 후속 ADR와 함께 적용 |
| [docs/design/ANTI_GENERIC_RULES.md](<design/ANTI_GENERIC_RULES.md>) | 현재 기준/안내 | 대조 후 유지 |
| [docs/design/MOTION_SYSTEM.md](<design/MOTION_SYSTEM.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/design/P18_PROGRESS.md](<design/P18_PROGRESS.md>) | 현재 안내 + 단계별 이력 | 현재 헤더/연결 갱신; 원래 수치·순서 보존 |
| [docs/design/P18_UI_UX_CONTRACT.md](<design/P18_UI_UX_CONTRACT.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/design/RESPONSIVE_RULES.md](<design/RESPONSIVE_RULES.md>) | 현재 기준/안내 | 대조 후 유지 |
| [docs/design/STATE_MATRIX.md](<design/STATE_MATRIX.md>) | 현재 기준/안내 | 대조 후 유지 |
| [docs/design/UI_UX_SYSTEM.md](<design/UI_UX_SYSTEM.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/design/UX_COPY.md](<design/UX_COPY.md>) | 현재 기준/안내 | 대조 후 유지 |
| [docs/design/VISUAL_REFERENCES.md](<design/VISUAL_REFERENCES.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/design/v2/ART_DIRECTION.md](<design/v2/ART_DIRECTION.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/design/v2/PROGRESS.md](<design/v2/PROGRESS.md>) | 현재 안내 + 단계별 이력 | 현재 헤더/연결 갱신; 원래 수치·순서 보존 |
| [docs/plans/2026-10-08-post-unprefix-proposal.md](<plans/2026-10-08-post-unprefix-proposal.md>) | 날짜별 제안/설계 | 이후 구현/배포/미구현 구분 안내 추가 |
| [docs/plans/2026-10-30-patch-notes-plan.md](<plans/2026-10-30-patch-notes-plan.md>) | 날짜별 제안/설계 | 이후 구현/배포/미구현 구분 안내 추가 |
| [docs/plans/2026-11-01-member-features.md](<plans/2026-11-01-member-features.md>) | 날짜별 제안/설계 | 이후 구현/배포/미구현 구분 안내 추가 |
| [docs/plans/2026-11-03-light-mode-and-weapon-ranking.md](<plans/2026-11-03-light-mode-and-weapon-ranking.md>) | 날짜별 제안/설계 | 이후 구현/배포/미구현 구분 안내 추가 |
| [docs/plans/2026-11-04-player-tour.md](<plans/2026-11-04-player-tour.md>) | 날짜별 제안/설계 | 이후 구현/배포/미구현 구분 안내 추가 |
| [docs/plans/2026-11-04-weapon-modding-feasibility.md](<plans/2026-11-04-weapon-modding-feasibility.md>) | 날짜별 제안/설계 | 이후 구현/배포/미구현 구분 안내 추가 |
| [docs/quality/ACCESSIBILITY_QA.md](<quality/ACCESSIBILITY_QA.md>) | 품질 기준/날짜별 검증 | 기존 결과의 범위·후속 연결 갱신 |
| [docs/quality/DEAD_CODE_XVERIFY.md](<quality/DEAD_CODE_XVERIFY.md>) | 품질 기준/날짜별 검증 | 기존 결과의 범위·후속 연결 갱신 |
| [docs/quality/EXECUTION_PROTOCOL.md](<quality/EXECUTION_PROTOCOL.md>) | 품질 기준/날짜별 검증 | 기존 결과의 범위·후속 연결 갱신 |
| [docs/quality/HANDOFF_PROTOCOL.md](<quality/HANDOFF_PROTOCOL.md>) | 현재 기준/안내 | 대조 후 유지 |
| [docs/quality/PRODUCT_COMPLETENESS_MATRIX.md](<quality/PRODUCT_COMPLETENESS_MATRIX.md>) | 품질 기준/날짜별 검증 | 기존 결과의 범위·후속 연결 갱신 |
| [docs/quality/QUALITY_GATES.md](<quality/QUALITY_GATES.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/quality/RELEASE_RUNBOOK.md](<quality/RELEASE_RUNBOOK.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [docs/quality/SECURITY_QA.md](<quality/SECURITY_QA.md>) | 품질 기준/날짜별 검증 | 기존 결과의 범위·후속 연결 갱신 |
| [docs/quality/UPSTREAM_COMPATIBILITY.md](<quality/UPSTREAM_COMPATIBILITY.md>) | 품질 기준/날짜별 검증 | 기존 결과의 범위·후속 연결 갱신 |
| [docs/quality/V2_I18N_RECOVERY.md](<quality/V2_I18N_RECOVERY.md>) | 품질 기준/날짜별 검증 | 기존 결과의 범위·후속 연결 갱신 |
| [docs/quality/V2_MATRIX_REAUDIT.md](<quality/V2_MATRIX_REAUDIT.md>) | 품질 기준/날짜별 검증 | 기존 결과의 범위·후속 연결 갱신 |
| [docs/quality/VISUAL_QA.md](<quality/VISUAL_QA.md>) | 품질 기준/날짜별 검증 | 기존 결과의 범위·후속 연결 갱신 |
| [docs/reports/2026-11-04-pubg-api-season-health-analysis.md](<reports/2026-11-04-pubg-api-season-health-analysis.md>) | 날짜별 조사 관측 | 후속 구현/결정 안내; 당시 관측 보존 |
| [docs/reports/2026-11-05-font-anti-slop-research.md](<reports/2026-11-05-font-anti-slop-research.md>) | 날짜별 조사 관측 | 후속 구현/결정 안내; 당시 관측 보존 |
| [docs/superpowers/plans/2026-09-09-persistent-agent-continuation.md](<superpowers/plans/2026-09-09-persistent-agent-continuation.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-09-phase1-architecture-data-api-freeze.md](<superpowers/plans/2026-09-09-phase1-architecture-data-api-freeze.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-10-phase2-ui-motion-foundation.md](<superpowers/plans/2026-09-10-phase2-ui-motion-foundation.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-12-phase3-auth-account-foundation.md](<superpowers/plans/2026-09-12-phase3-auth-account-foundation.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-12-phase4-pubg-data-foundation.md](<superpowers/plans/2026-09-12-phase4-pubg-data-foundation.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-12-phase5-first-production-vertical-slice.md](<superpowers/plans/2026-09-12-phase5-first-production-vertical-slice.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-13-phase6-core-feature-expansion.md](<superpowers/plans/2026-09-13-phase6-core-feature-expansion.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-13-phase7-detailed-statistics.md](<superpowers/plans/2026-09-13-phase7-detailed-statistics.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-13-phase8-responsive-motion-a11y.md](<superpowers/plans/2026-09-13-phase8-responsive-motion-a11y.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-15-phase9-security-performance-operations.md](<superpowers/plans/2026-09-15-phase9-security-performance-operations.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-16-phase10-oci-production-deployment.md](<superpowers/plans/2026-09-16-phase10-oci-production-deployment.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-20-phase12-production-promotion.md](<superpowers/plans/2026-09-20-phase12-production-promotion.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-21-phase13-production-data-stabilization.md](<superpowers/plans/2026-09-21-phase13-production-data-stabilization.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-21-phase14-upstream-drift-maintenance.md](<superpowers/plans/2026-09-21-phase14-upstream-drift-maintenance.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-21-phase15a-kakao-oauth.md](<superpowers/plans/2026-09-21-phase15a-kakao-oauth.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-22-phase16-ui-ux-rearchitecture.md](<superpowers/plans/2026-09-22-phase16-ui-ux-rearchitecture.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-22-phase17-p16-production-promotion.md](<superpowers/plans/2026-09-22-phase17-p16-production-promotion.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-22-serving-cache-performance.md](<superpowers/plans/2026-09-22-serving-cache-performance.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-09-24-phase18-anti-slop-image-motion-rearchitecture.md](<superpowers/plans/2026-09-24-phase18-anti-slop-image-motion-rearchitecture.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/plans/2026-11-05-nanum-square-neo.md](<superpowers/plans/2026-11-05-nanum-square-neo.md>) | 현재 기준/안내 | 대조 후 유지 |
| [docs/superpowers/specs/2026-09-09-persistent-agent-continuation-design.md](<superpowers/specs/2026-09-09-persistent-agent-continuation-design.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/specs/2026-09-12-phase4-pubg-data-foundation-design.md](<superpowers/specs/2026-09-12-phase4-pubg-data-foundation-design.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/specs/2026-09-12-phase5-first-production-vertical-slice-design.md](<superpowers/specs/2026-09-12-phase5-first-production-vertical-slice-design.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/specs/2026-09-13-phase6-core-feature-expansion-design.md](<superpowers/specs/2026-09-13-phase6-core-feature-expansion-design.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/specs/2026-09-13-phase7-detailed-statistics-design.md](<superpowers/specs/2026-09-13-phase7-detailed-statistics-design.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/specs/2026-09-13-phase8-responsive-motion-a11y-design.md](<superpowers/specs/2026-09-13-phase8-responsive-motion-a11y-design.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/specs/2026-09-15-phase9-security-performance-operations-design.md](<superpowers/specs/2026-09-15-phase9-security-performance-operations-design.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/superpowers/specs/2026-09-16-phase10-oci-production-deployment-design.md](<superpowers/specs/2026-09-16-phase10-oci-production-deployment-design.md>) | 9월 단계 계획/사양 | 과거 단계 범위·현재 안내 추가; 결과/체크박스 보존 |
| [docs/univ_lab_scale/PUBG_Insight_프로젝트_전체_정의서.md](<univ_lab_scale/PUBG_Insight_프로젝트_전체_정의서.md>) | 수업용 원본 정의서 | 현재 운영 범위 안내·확정 저장소 URL; 원문 기준일 유지 |
| [infra/backup/README.md](<../infra/backup/README.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |
| [tests/fixtures/pubg/README.md](<../tests/fixtures/pubg/README.md>) | 현재 기준/안내 | 코드·이력 대조 후 갱신 |

## 이번에 추가한 문서

- [CURRENT_STATUS.md](CURRENT_STATUS.md): 현재 제품·운영 SHA/스키마/작업·검증 범위.
- [CHANGELOG.md](CHANGELOG.md): 변화 요약과 기준점까지 모든 커밋의 날짜·전체 SHA 링크.
- [이 문서](DOCUMENTATION_INDEX.md): 86개 기존 문서 분류와 현재/역사적 기록의 적용 규칙.
- [문서 감사 결과](reports/2026-11-05-repository-documentation-audit.md): 검증 결과·제한·보호된 파일 범위.
- [작업 계획](superpowers/plans/2026-11-05-repository-docs-sync.md): 사용자 승인 범위와 검증/푸시 절차.

README의 운영 스크린샷 4개도 2026-11-05 실제 사이트에서 새로 캡처했다. 이미지 자체는 라이브 데이터/시연 데이터의 그 시점이며 이후 모든 동작을 인증하는 테스트는 아니다.

## 저장소 검사 메타데이터 정정

문서 외 유일한 도구 소스 변경은 `tools/projectctl.py`의 Next 기대값16.3.4→16.4.1 한 줄이다. 이미 승인·배포된 보안 업데이트dc87060과 실제 manifest/lock에 맞췄다. 엄격한 동등 비교와 다른 버전 기준은 유지하며 이전 Next/별도 React 불일치의 실패도 확인했다. 앱·의존성·인프라·고정 프로토콜을 수정한 작업이 아니다.
