# ADR 0007: NanumSquare Neo product typography

Status: Accepted — user selection, 2026-11-05 ("나눔스퀘어 먼저 적용해줘").

The preceding comparison concerned NanumSquare Neo, whose original files contain all 11,172 modern Hangul syllables. User amendment during implementation: use that family only for Korean. Restore Pretendard for Latin UI/body and Barlow Condensed for Latin display/numerals. Constrain the Neo @font-face descriptors to modern Hangul syllables and jamo; keep automatic fallback faces disabled so they cannot intercept Latin. Product hierarchy, sizes, colors and motion remain unchanged unless a measured overflow requires a local correction.

Use the five original static WOFF2 faces from NAVER's official archive, self-hosted through the existing Next local-font boundary. Map Light=300, Regular=400, Bold=700, ExtraBold=800 and Heavy=900. Standard browser matching uses Regular for 500 and Bold for 600; do not claim separate Medium/SemiBold designs. This avoids the original variable font's nonstandard named coordinates (Regular=300, Bold=500). Retain the existing ss06 setting for Pretendard Latin; Neo defines no ss06 feature, so it has no effect on Korean. Disable font preloading of all five full-Hangul faces; load the weights actually rendered with font-display swap. Preserve NAVER's copyright notice and license with the assets.

Scope is Korean on product screens, including titles and controls. Replace the Korean queue notice exactly with "현재 대기열이 많아 분석이 평소보다 오래 걸리고 있습니다."; retain its existing English translation. The separate TTF-based OG/link-preview renderer retains its existing fonts. Previously shipped inactive font assets are not removed in this bounded change.

Validation: fresh UI suite and typecheck/build, original WOFF2 versus audited TTF identity/coverage, actual browser font usage, representative home/ranking/player/compare/patch/auth screens in Korean/English, dark/light at desktop/mobile widths, no new overflow or framework errors, and interaction smoke. Browser plugin skill is unavailable; use the installed project Playwright runtime. Existing unrelated baseline failures must be reported, not weakened.

Evidence basis: `docs/reports/2026-11-05-font-anti-slop-research.md` and `.agent/evidence/2026-11-05-font-coverage.json`. Web-only release follows the existing task authorization after perceptual verification; no API/DB release or git push.
